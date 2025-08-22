import winston from 'winston';
import { config } from '../config/environment';

// Custom format for console output
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ level, message, timestamp, stack }) => {
    return `${timestamp} [${level}]: ${stack || message}`;
  })
);

// Custom format for file output
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Create the logger
export const logger = winston.createLogger({
  level: config.nodeEnv === 'development' ? 'debug' : 'info',
  format: fileFormat,
  defaultMeta: { service: 'evernote-clone-api' },
  transports: [
    // Console transport for development
    new winston.transports.Console({
      format: consoleFormat,
      silent: config.nodeEnv === 'test',
    }),
    
    // File transports for production
    ...(config.nodeEnv === 'production' ? [
      new winston.transports.File({
        filename: 'logs/error.log',
        level: 'error',
        maxsize: 5242880, // 5MB
        maxFiles: 5,
      }),
      new winston.transports.File({
        filename: 'logs/combined.log',
        maxsize: 5242880, // 5MB
        maxFiles: 5,
      }),
    ] : []),
  ],
  
  // Handle exceptions and rejections
  exceptionHandlers: [
    new winston.transports.File({ filename: 'logs/exceptions.log' })
  ],
  rejectionHandlers: [
    new winston.transports.File({ filename: 'logs/rejections.log' })
  ],
});

// Stream interface for Morgan HTTP request logging
export const httpLogStream = {
  write: (message: string) => {
    logger.info(message.trim());
  },
};

// Utility functions for structured logging
export const logWithContext = {
  info: (message: string, context?: any) => {
    logger.info(message, { context });
  },
  
  error: (message: string, error?: Error, context?: any) => {
    logger.error(message, { 
      error: error ? {
        name: error.name,
        message: error.message,
        stack: error.stack,
      } : undefined,
      context 
    });
  },
  
  warn: (message: string, context?: any) => {
    logger.warn(message, { context });
  },
  
  debug: (message: string, context?: any) => {
    logger.debug(message, { context });
  },
  
  // User action logging
  userAction: (userId: string, action: string, resource?: string, resourceId?: string, metadata?: any) => {
    logger.info('User action', {
      userId,
      action,
      resource,
      resourceId,
      metadata,
      timestamp: new Date().toISOString(),
    });
  },
  
  // Security events
  security: (event: string, userId?: string, ip?: string, userAgent?: string, metadata?: any) => {
    logger.warn('Security event', {
      event,
      userId,
      ip,
      userAgent,
      metadata,
      timestamp: new Date().toISOString(),
    });
  },
  
  // Performance logging
  performance: (operation: string, duration: number, metadata?: any) => {
    logger.info('Performance metric', {
      operation,
      duration,
      metadata,
      timestamp: new Date().toISOString(),
    });
  },
  
  // API request logging
  apiRequest: (method: string, path: string, userId?: string, duration?: number, statusCode?: number) => {
    logger.info('API request', {
      method,
      path,
      userId,
      duration,
      statusCode,
      timestamp: new Date().toISOString(),
    });
  },
  
  // Database query logging
  dbQuery: (query: string, duration: number, params?: any) => {
    if (config.nodeEnv === 'development') {
      logger.debug('Database query', {
        query,
        duration,
        params,
        timestamp: new Date().toISOString(),
      });
    }
  },
  
  // Sync events
  sync: (userId: string, entityType: string, entityId: string, action: 'create' | 'update' | 'delete', source: 'client' | 'server') => {
    logger.info('Sync event', {
      userId,
      entityType,
      entityId,
      action,
      source,
      timestamp: new Date().toISOString(),
    });
  },
};