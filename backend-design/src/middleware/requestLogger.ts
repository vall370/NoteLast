import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { logWithContext } from '../utils/logger';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      startTime?: number;
    }
  }
}

export const requestLogger = (req: Request, res: Response, next: NextFunction): void => {
  // Generate unique request ID
  req.requestId = uuidv4();
  req.startTime = Date.now();

  // Add request ID to response headers
  res.setHeader('X-Request-ID', req.requestId);

  // Log request start
  logWithContext.apiRequest(
    req.method,
    req.path,
    req.user?.id,
    undefined,
    undefined
  );

  // Override res.json to log response
  const originalJson = res.json;
  res.json = function(body: any) {
    const duration = req.startTime ? Date.now() - req.startTime : 0;
    
    // Log API request completion
    logWithContext.apiRequest(
      req.method,
      req.path,
      req.user?.id,
      duration,
      res.statusCode
    );

    // Log performance if slow
    if (duration > 1000) {
      logWithContext.performance(
        `${req.method} ${req.path}`,
        duration,
        {
          userId: req.user?.id,
          statusCode: res.statusCode,
          requestId: req.requestId,
        }
      );
    }

    // Log user actions for important operations
    if (req.user?.id && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const resource = extractResourceFromPath(req.path);
      const action = getActionFromMethod(req.method);
      const resourceId = req.params.id;
      
      logWithContext.userAction(
        req.user.id,
        action,
        resource,
        resourceId,
        {
          statusCode: res.statusCode,
          duration,
          requestId: req.requestId,
        }
      );
    }

    return originalJson.call(this, body);
  };

  next();
};

const extractResourceFromPath = (path: string): string => {
  const segments = path.split('/').filter(Boolean);
  
  // Extract resource from API path like /api/v1/notes/123
  if (segments.length >= 3 && segments[0] === 'api') {
    return segments[2]; // 'notes'
  }
  
  return segments[0] || 'unknown';
};

const getActionFromMethod = (method: string): string => {
  switch (method) {
    case 'POST':
      return 'create';
    case 'PUT':
    case 'PATCH':
      return 'update';
    case 'DELETE':
      return 'delete';
    case 'GET':
      return 'read';
    default:
      return 'unknown';
  }
};