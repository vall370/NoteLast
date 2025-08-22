import { Request, Response, NextFunction } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { config } from '../config/environment';
import { CacheService } from '../config/redis';
import { prisma } from '../config/database';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';

interface JwtPayload {
  userId: string;
  email: string;
  iat: number;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        isSubscribed: boolean;
        subscriptionType?: string;
      };
    }
  }
}

export const authenticateToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      throw new AppError('Access token required', 401);
    }

    // Verify JWT token
    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, config.jwt.secret) as JwtPayload;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new AppError('Token expired', 401);
      } else if (error instanceof jwt.JsonWebTokenError) {
        throw new AppError('Invalid token', 401);
      } else {
        throw new AppError('Token verification failed', 401);
      }
    }

    // Check if token is blacklisted (for logout functionality)
    const cache = CacheService.getInstance();
    const isBlacklisted = await cache.exists(`blacklisted_token:${token}`);
    if (isBlacklisted) {
      throw new AppError('Token has been revoked', 401);
    }

    // Check if user still exists and is active
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        email: true,
        isSubscribed: true,
        subscriptionType: true,
        emailVerified: true,
      },
    });

    if (!user) {
      throw new AppError('User not found', 401);
    }

    if (!user.emailVerified) {
      throw new AppError('Email not verified', 401);
    }

    // Add user info to request
    req.user = {
      id: user.id,
      email: user.email,
      isSubscribed: user.isSubscribed,
      subscriptionType: user.subscriptionType || undefined,
    };

    // Update last login time (throttled to avoid too many DB writes)
    const lastLoginKey = `last_login_update:${user.id}`;
    const shouldUpdateLogin = !(await cache.exists(lastLoginKey));
    
    if (shouldUpdateLogin) {
      // Update in background and cache the fact we updated (throttle to once per hour)
      prisma.user.update({
        where: { id: user.id },
        data: { lastLogin: new Date() },
      }).catch(error => {
        logger.error('Failed to update last login time:', error);
      });
      
      await cache.set(lastLoginKey, 'updated', 3600); // 1 hour
    }

    next();
  } catch (error) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({ 
        error: error.message,
        code: 'AUTHENTICATION_FAILED'
      });
    } else {
      logger.error('Authentication middleware error:', error);
      res.status(500).json({ 
        error: 'Internal server error',
        code: 'INTERNAL_ERROR'
      });
    }
  }
};

export const requireSubscription = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({ 
      error: 'Authentication required',
      code: 'AUTHENTICATION_REQUIRED'
    });
    return;
  }

  if (!req.user.isSubscribed) {
    res.status(403).json({ 
      error: 'Premium subscription required',
      code: 'SUBSCRIPTION_REQUIRED',
      details: {
        feature: 'premium_feature',
        upgradeUrl: '/api/v1/subscriptions/upgrade'
      }
    });
    return;
  }

  next();
};

export const requireSubscriptionType = (requiredType: string) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ 
        error: 'Authentication required',
        code: 'AUTHENTICATION_REQUIRED'
      });
      return;
    }

    if (!req.user.isSubscribed || req.user.subscriptionType !== requiredType) {
      res.status(403).json({ 
        error: `${requiredType} subscription required`,
        code: 'INSUFFICIENT_SUBSCRIPTION',
        details: {
          required: requiredType,
          current: req.user.subscriptionType || 'free',
          upgradeUrl: '/api/v1/subscriptions/upgrade'
        }
      });
      return;
    }

    next();
  };
};

export const generateTokens = (userId: string, email: string): { accessToken: string; refreshToken: string } => {
  const accessToken = jwt.sign(
    { userId, email },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn } as SignOptions
  );

  const refreshToken = jwt.sign(
    { userId, email, type: 'refresh' },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiresIn } as SignOptions
  );

  return { accessToken, refreshToken };
};

export const verifyRefreshToken = (token: string): { userId: string; email: string } => {
  try {
    const payload = jwt.verify(token, config.jwt.refreshSecret) as any;
    
    if (payload.type !== 'refresh') {
      throw new Error('Invalid token type');
    }
    
    return {
      userId: payload.userId,
      email: payload.email,
    };
  } catch (error) {
    throw new AppError('Invalid refresh token', 401);
  }
};

export const blacklistToken = async (token: string): Promise<void> => {
  try {
    const payload = jwt.decode(token) as JwtPayload;
    if (payload && payload.exp) {
      const cache = CacheService.getInstance();
      const expirationTime = payload.exp - Math.floor(Date.now() / 1000);
      
      if (expirationTime > 0) {
        await cache.set(`blacklisted_token:${token}`, 'true', expirationTime);
      }
    }
  } catch (error) {
    logger.error('Failed to blacklist token:', error);
  }
};

export const optionalAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (token) {
      const payload = jwt.verify(token, config.jwt.secret) as JwtPayload;
      
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: {
          id: true,
          email: true,
          isSubscribed: true,
          subscriptionType: true,
        },
      });

      if (user) {
        req.user = {
          id: user.id,
          email: user.email,
          isSubscribed: user.isSubscribed,
          subscriptionType: user.subscriptionType || undefined,
        };
      }
    }

    next();
  } catch (error) {
    // Ignore authentication errors for optional auth
    next();
  }
};