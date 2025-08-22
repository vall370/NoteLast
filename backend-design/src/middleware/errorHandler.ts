import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { AppError, ErrorResponse, isOperationalError } from '../utils/errors';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

export const errorHandler = (
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const requestId = uuidv4();
  
  // Log the error with context
  logger.error('Request error:', error, {
    requestId,
    method: req.method,
    path: req.path,
    query: req.query,
    params: req.params,
    userId: req.user?.id,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
  });

  let statusCode = 500;
  let message = 'Internal server error';
  let code = 'INTERNAL_ERROR';
  let details: any = undefined;

  // Handle different types of errors
  if (error instanceof AppError) {
    statusCode = error.statusCode;
    message = error.message;
    code = error.code || 'APP_ERROR';
    details = error.details;
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // Handle Prisma database errors
    const prismaError = handlePrismaError(error);
    statusCode = prismaError.statusCode;
    message = prismaError.message;
    code = prismaError.code;
    details = prismaError.details;
  } else if (error instanceof Prisma.PrismaClientUnknownRequestError) {
    statusCode = 500;
    message = 'Database error occurred';
    code = 'DATABASE_ERROR';
  } else if (error instanceof Prisma.PrismaClientRustPanicError) {
    statusCode = 500;
    message = 'Database connection error';
    code = 'DATABASE_CONNECTION_ERROR';
  } else if (error instanceof Prisma.PrismaClientInitializationError) {
    statusCode = 500;
    message = 'Database initialization error';
    code = 'DATABASE_INIT_ERROR';
  } else if (error instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    message = 'Invalid request data';
    code = 'VALIDATION_ERROR';
  } else if (error.name === 'ValidationError') {
    // Joi validation errors
    statusCode = 400;
    message = 'Validation failed';
    code = 'VALIDATION_ERROR';
    details = (error as any).details;
  } else if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
    code = 'INVALID_TOKEN';
  } else if (error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
    code = 'TOKEN_EXPIRED';
  } else if (error.name === 'SyntaxError' && 'body' in error) {
    // JSON parsing errors
    statusCode = 400;
    message = 'Invalid JSON format';
    code = 'INVALID_JSON';
  } else if (error.name === 'MulterError') {
    // File upload errors
    const multerError = handleMulterError(error as any);
    statusCode = multerError.statusCode;
    message = multerError.message;
    code = multerError.code;
  }

  // Create error response
  const errorResponse: ErrorResponse = {
    error: message,
    code,
    timestamp: new Date().toISOString(),
    path: req.path,
    method: req.method,
    requestId,
  };

  // Add details if available and not in production
  if (details && (process.env.NODE_ENV !== 'production' || statusCode < 500)) {
    errorResponse.details = details;
  }

  // Add stack trace in development
  if (process.env.NODE_ENV === 'development') {
    errorResponse.details = {
      ...errorResponse.details,
      stack: error.stack,
    };
  }

  res.status(statusCode).json(errorResponse);
};

const handlePrismaError = (error: Prisma.PrismaClientKnownRequestError): {
  statusCode: number;
  message: string;
  code: string;
  details?: any;
} => {
  switch (error.code) {
    case 'P2002':
      // Unique constraint violation
      const target = error.meta?.target as string[] | undefined;
      const field = target?.[0] || 'field';
      return {
        statusCode: 409,
        message: `${field} already exists`,
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
        details: { field, target },
      };

    case 'P2014':
      // Required relation violation
      return {
        statusCode: 400,
        message: 'Invalid relation data',
        code: 'INVALID_RELATION',
      };

    case 'P2003':
      // Foreign key constraint violation
      return {
        statusCode: 400,
        message: 'Invalid reference',
        code: 'FOREIGN_KEY_VIOLATION',
      };

    case 'P2025':
      // Record not found
      return {
        statusCode: 404,
        message: 'Record not found',
        code: 'RECORD_NOT_FOUND',
      };

    case 'P2016':
      // Query interpretation error
      return {
        statusCode: 400,
        message: 'Invalid query parameters',
        code: 'INVALID_QUERY',
      };

    case 'P2021':
      // Table does not exist
      return {
        statusCode: 500,
        message: 'Database schema error',
        code: 'SCHEMA_ERROR',
      };

    case 'P2022':
      // Column does not exist
      return {
        statusCode: 500,
        message: 'Database column error',
        code: 'COLUMN_ERROR',
      };

    case 'P2023':
      // Inconsistent column data
      return {
        statusCode: 400,
        message: 'Inconsistent data format',
        code: 'DATA_FORMAT_ERROR',
      };

    default:
      return {
        statusCode: 500,
        message: 'Database operation failed',
        code: 'DATABASE_ERROR',
        details: { prismaCode: error.code },
      };
  }
};

const handleMulterError = (error: any): {
  statusCode: number;
  message: string;
  code: string;
} => {
  switch (error.code) {
    case 'LIMIT_FILE_SIZE':
      return {
        statusCode: 413,
        message: 'File too large',
        code: 'FILE_TOO_LARGE',
      };

    case 'LIMIT_FILE_COUNT':
      return {
        statusCode: 400,
        message: 'Too many files',
        code: 'TOO_MANY_FILES',
      };

    case 'LIMIT_FIELD_KEY':
      return {
        statusCode: 400,
        message: 'Field name too long',
        code: 'FIELD_NAME_TOO_LONG',
      };

    case 'LIMIT_FIELD_VALUE':
      return {
        statusCode: 400,
        message: 'Field value too long',
        code: 'FIELD_VALUE_TOO_LONG',
      };

    case 'LIMIT_FIELD_COUNT':
      return {
        statusCode: 400,
        message: 'Too many fields',
        code: 'TOO_MANY_FIELDS',
      };

    case 'LIMIT_UNEXPECTED_FILE':
      return {
        statusCode: 400,
        message: 'Unexpected file field',
        code: 'UNEXPECTED_FILE',
      };

    default:
      return {
        statusCode: 400,
        message: 'File upload error',
        code: 'UPLOAD_ERROR',
      };
  }
};

export const notFoundHandler = (req: Request, res: Response): void => {
  res.status(404).json({
    error: 'Endpoint not found',
    code: 'ENDPOINT_NOT_FOUND',
    path: req.path,
    method: req.method,
    timestamp: new Date().toISOString(),
  });
};