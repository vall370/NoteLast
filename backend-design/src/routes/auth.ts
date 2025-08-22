import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../config/database';
import { CacheService } from '../config/redis';
import { 
  generateTokens, 
  verifyRefreshToken, 
  blacklistToken,
  authenticateToken 
} from '../middleware/auth';
import { 
  AppError, 
  ValidationError, 
  AuthenticationError, 
  NotFoundError 
} from '../utils/errors';
import { logWithContext, logger } from '../utils/logger';
import { validateRequest } from '../middleware/validation';
import { 
  registerSchema, 
  loginSchema, 
  refreshTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  changePasswordSchema
} from '../validation/auth';

const router = Router();
const cache = CacheService.getInstance();

// Register
router.post('/register', validateRequest(registerSchema), async (req, res, next) => {
  try {
    const { email, password, firstName, lastName, username } = req.body;

    // Check if user already exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: email.toLowerCase() },
          ...(username ? [{ username }] : [])
        ]
      }
    });

    if (existingUser) {
      throw new ValidationError(
        existingUser.email === email.toLowerCase() 
          ? 'Email already registered' 
          : 'Username already taken'
      );
    }

    // Hash password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Generate email verification token
    const emailVerificationToken = uuidv4();

    // Create user
    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        username,
        firstName,
        lastName,
        password: hashedPassword,
        emailVerificationToken,
      },
      select: {
        id: true,
        email: true,
        username: true,
        firstName: true,
        lastName: true,
        emailVerified: true,
        createdAt: true,
      }
    });

    // Create default notebook
    await prisma.notebook.create({
      data: {
        title: 'My First Notebook',
        description: 'Welcome to your personal note-taking space!',
        userId: user.id,
      }
    });

    // Generate tokens (even though email is not verified, for better UX)
    const tokens = generateTokens(user.id, user.email);

    // Store refresh token
    await prisma.refreshToken.create({
      data: {
        token: tokens.refreshToken,
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      }
    });

    logWithContext.userAction(user.id, 'register', 'user', user.id);
    
    // TODO: Send verification email
    // await emailService.sendVerificationEmail(user.email, emailVerificationToken);

    res.status(201).json({
      message: 'Registration successful. Please check your email to verify your account.',
      user,
      tokens,
      requiresEmailVerification: true,
    });

  } catch (error) {
    next(error);
  }
});

// Login
router.post('/login', validateRequest(loginSchema), async (req, res, next) => {
  try {
    const { email, password, rememberMe } = req.body;

    // Find user
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        email: true,
        password: true,
        username: true,
        firstName: true,
        lastName: true,
        avatar: true,
        emailVerified: true,
        isSubscribed: true,
        subscriptionType: true,
      }
    });

    if (!user) {
      throw new AuthenticationError('Invalid email or password');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      // Log security event
      logWithContext.security(
        'failed_login_attempt',
        undefined,
        req.ip,
        req.get('User-Agent'),
        { email }
      );
      throw new AuthenticationError('Invalid email or password');
    }

    // Check rate limiting for this user
    const rateLimitKey = `login_attempts:${user.id}`;
    const rateLimit = await cache.checkRateLimit(rateLimitKey, 5, 900); // 5 attempts per 15 minutes
    
    if (!rateLimit.allowed) {
      throw new AppError('Too many login attempts. Please try again later.', 429);
    }

    // Generate tokens
    const tokens = generateTokens(user.id, user.email);

    // Store refresh token
    const refreshTokenExpiry = rememberMe 
      ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);  // 7 days

    await prisma.refreshToken.create({
      data: {
        token: tokens.refreshToken,
        userId: user.id,
        expiresAt: refreshTokenExpiry,
      }
    });

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() }
    });

    // Clear rate limiting
    await cache.del(rateLimitKey);

    logWithContext.userAction(user.id, 'login', 'user', user.id);

    const { password: _, ...userWithoutPassword } = user;

    res.json({
      message: 'Login successful',
      user: userWithoutPassword,
      tokens,
      requiresEmailVerification: !user.emailVerified,
    });

  } catch (error) {
    next(error);
  }
});

// Refresh Token
router.post('/refresh', validateRequest(refreshTokenSchema), async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    // Verify refresh token
    const payload = verifyRefreshToken(refreshToken);

    // Check if refresh token exists in database and is not expired
    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true }
    });

    if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
      throw new AuthenticationError('Invalid or expired refresh token');
    }

    // Generate new tokens
    const newTokens = generateTokens(payload.userId, payload.email);

    // Update refresh token in database
    await prisma.refreshToken.update({
      where: { token: refreshToken },
      data: {
        token: newTokens.refreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      }
    });

    logWithContext.userAction(payload.userId, 'token_refresh', 'user', payload.userId);

    res.json({
      message: 'Token refreshed successfully',
      tokens: newTokens,
    });

  } catch (error) {
    next(error);
  }
});

// Logout
router.post('/logout', authenticateToken, async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.slice(7); // Remove 'Bearer '

    if (token) {
      // Blacklist the access token
      await blacklistToken(token);
    }

    // Remove refresh tokens for this user
    await prisma.refreshToken.deleteMany({
      where: { userId: req.user!.id }
    });

    logWithContext.userAction(req.user!.id, 'logout', 'user', req.user!.id);

    res.json({ message: 'Logout successful' });

  } catch (error) {
    next(error);
  }
});

// Forgot Password
router.post('/forgot-password', validateRequest(forgotPasswordSchema), async (req, res, next) => {
  try {
    const { email } = req.body;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() }
    });

    // Always return success to prevent email enumeration
    if (!user) {
      res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
      return;
    }

    // Generate reset token
    const resetToken = uuidv4();
    const resetExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: resetToken,
        passwordResetExpires: resetExpiry,
      }
    });

    logWithContext.security('password_reset_requested', user.id, req.ip, req.get('User-Agent'));

    // TODO: Send password reset email
    // await emailService.sendPasswordResetEmail(user.email, resetToken);

    res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });

  } catch (error) {
    next(error);
  }
});

// Reset Password
router.post('/reset-password', validateRequest(resetPasswordSchema), async (req, res, next) => {
  try {
    const { token, password } = req.body;

    const user = await prisma.user.findFirst({
      where: {
        passwordResetToken: token,
        passwordResetExpires: {
          gt: new Date()
        }
      }
    });

    if (!user) {
      throw new AuthenticationError('Invalid or expired reset token');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Update user
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        passwordResetToken: null,
        passwordResetExpires: null,
      }
    });

    // Invalidate all refresh tokens
    await prisma.refreshToken.deleteMany({
      where: { userId: user.id }
    });

    logWithContext.security('password_reset_completed', user.id, req.ip, req.get('User-Agent'));

    res.json({ message: 'Password reset successful. Please log in with your new password.' });

  } catch (error) {
    next(error);
  }
});

// Verify Email
router.post('/verify-email', validateRequest(verifyEmailSchema), async (req, res, next) => {
  try {
    const { token } = req.body;

    const user = await prisma.user.findFirst({
      where: { emailVerificationToken: token }
    });

    if (!user) {
      throw new AuthenticationError('Invalid verification token');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationToken: null,
      }
    });

    logWithContext.userAction(user.id, 'email_verified', 'user', user.id);

    res.json({ message: 'Email verified successfully' });

  } catch (error) {
    next(error);
  }
});

// Resend Verification Email
router.post('/resend-verification', authenticateToken, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { emailVerified: true, email: true }
    });

    if (!user) {
      throw new NotFoundError('User');
    }

    if (user.emailVerified) {
      throw new ValidationError('Email is already verified');
    }

    // Generate new verification token
    const emailVerificationToken = uuidv4();

    await prisma.user.update({
      where: { id: req.user!.id },
      data: { emailVerificationToken }
    });

    // TODO: Send verification email
    // await emailService.sendVerificationEmail(user.email, emailVerificationToken);

    res.json({ message: 'Verification email sent' });

  } catch (error) {
    next(error);
  }
});

// Change Password
router.post('/change-password', authenticateToken, validateRequest(changePasswordSchema), async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { password: true }
    });

    if (!user) {
      throw new NotFoundError('User');
    }

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isCurrentPasswordValid) {
      throw new AuthenticationError('Current password is incorrect');
    }

    // Hash new password
    const hashedNewPassword = await bcrypt.hash(newPassword, 12);

    // Update password
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { password: hashedNewPassword }
    });

    logWithContext.security('password_changed', req.user!.id, req.ip, req.get('User-Agent'));

    res.json({ message: 'Password changed successfully' });

  } catch (error) {
    next(error);
  }
});

// Get Profile
router.get('/profile', authenticateToken, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        username: true,
        firstName: true,
        lastName: true,
        avatar: true,
        emailVerified: true,
        isSubscribed: true,
        subscriptionType: true,
        subscriptionExpires: true,
        preferences: true,
        timezone: true,
        language: true,
        createdAt: true,
        lastLogin: true,
      }
    });

    if (!user) {
      throw new NotFoundError('User');
    }

    res.json({ user });

  } catch (error) {
    next(error);
  }
});

export default router;