import Joi from 'joi';

// Common validation patterns
const email = Joi.string().email().lowercase().required();
const password = Joi.string().min(8).max(128).pattern(
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/
).message('Password must contain at least 8 characters with at least one lowercase letter, one uppercase letter, one number, and one special character');

const username = Joi.string().alphanum().min(3).max(30);
const name = Joi.string().min(1).max(50).pattern(/^[a-zA-Z\s'-]+$/);

// Registration schema
export const registerSchema = Joi.object({
  email,
  password,
  username: username.optional(),
  firstName: name.optional(),
  lastName: name.optional(),
});

// Login schema
export const loginSchema = Joi.object({
  email,
  password: Joi.string().required(),
  rememberMe: Joi.boolean().default(false),
});

// Refresh token schema
export const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required(),
});

// Forgot password schema
export const forgotPasswordSchema = Joi.object({
  email,
});

// Reset password schema
export const resetPasswordSchema = Joi.object({
  token: Joi.string().uuid().required(),
  password,
});

// Verify email schema
export const verifyEmailSchema = Joi.object({
  token: Joi.string().uuid().required(),
});

// Change password schema
export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: password,
});

// Update profile schema
export const updateProfileSchema = Joi.object({
  username: username.optional(),
  firstName: name.optional(),
  lastName: name.optional(),
  timezone: Joi.string().optional(),
  language: Joi.string().length(2).optional(),
  preferences: Joi.object().optional(),
}).min(1);

// Common parameter schemas
export const userIdParamSchema = Joi.object({
  userId: Joi.string().required(),
});

export const tokenParamSchema = Joi.object({
  token: Joi.string().uuid().required(),
});