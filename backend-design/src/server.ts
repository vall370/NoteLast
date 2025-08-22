import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import 'express-async-errors';

import { config } from './config/environment';
import { connectDatabase } from './config/database';
import { connectRedis } from './config/redis';
import { initializeStorage } from './config/storage';
import { logger } from './utils/logger';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';

// Route imports
import authRoutes from './routes/auth';
// TODO: Create user routes
// import userRoutes from './routes/users';
// TODO: Create note routes
// import noteRoutes from './routes/notes';
// TODO: Create notebook routes
// import notebookRoutes from './routes/notebooks';
// TODO: Create tag routes
// import tagRoutes from './routes/tags';
// TODO: Create attachment routes
// import attachmentRoutes from './routes/attachments';
// TODO: Create search routes
// import searchRoutes from './routes/search';
import shareRoutes from './routes/shares';
import syncRoutes from './routes/sync';

// Socket.io setup
import { createServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import { initializeSocketHandlers } from './sockets';

class Application {
  private app: express.Application;
  private httpServer: any;
  private io: SocketServer;

  constructor() {
    this.app = express();
    this.httpServer = createServer(this.app);
    this.io = new SocketServer(this.httpServer, {
      cors: {
        origin: config.cors.origin,
        credentials: true,
      },
    });
  }

  private async setupDatabase(): Promise<void> {
    try {
      await connectDatabase();
      logger.info('✅ Database connected successfully');
    } catch (error) {
      logger.error('❌ Database connection failed:', error);
      process.exit(1);
    }
  }

  private async setupRedis(): Promise<void> {
    try {
      await connectRedis();
      logger.info('✅ Redis connected successfully');
    } catch (error) {
      logger.error('❌ Redis connection failed:', error);
      process.exit(1);
    }
  }

  private async setupStorage(): Promise<void> {
    try {
      await initializeStorage();
      logger.info('✅ Storage initialized successfully');
    } catch (error) {
      logger.error('❌ Storage initialization failed:', error);
      process.exit(1);
    }
  }

  private setupMiddleware(): void {
    // Security middleware
    this.app.use(helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          imgSrc: ["'self'", "data:", "https:"],
        },
      },
    }));

    // CORS
    this.app.use(cors({
      origin: config.cors.origin,
      credentials: true,
      optionsSuccessStatus: 200,
    }));

    // Rate limiting
    const limiter = rateLimit({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.maxRequests,
      message: {
        error: 'Too many requests from this IP, please try again later.',
      },
      standardHeaders: true,
      legacyHeaders: false,
    });
    this.app.use('/api/', limiter);

    // Body parsing middleware
    this.app.use(express.json({ limit: '50mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '50mb' }));

    // Compression
    this.app.use(compression());

    // Request logging
    if (config.nodeEnv !== 'test') {
      this.app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));
    }
    this.app.use(requestLogger);
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        environment: config.nodeEnv,
      });
    });

    // API routes
    this.app.use('/api/v1/auth', authRoutes);
    // this.app.use('/api/v1/users', userRoutes);
    // this.app.use('/api/v1/notes', noteRoutes);
    // this.app.use('/api/v1/notebooks', notebookRoutes);
    // this.app.use('/api/v1/tags', tagRoutes);
    // this.app.use('/api/v1/attachments', attachmentRoutes);
    // this.app.use('/api/v1/search', searchRoutes);
    this.app.use('/api/v1/shares', shareRoutes);
    this.app.use('/api/v1/sync', syncRoutes);

    // API documentation
    if (config.nodeEnv !== 'production') {
      const swaggerUi = require('swagger-ui-express');
      const swaggerSpec = require('./config/swagger');
      this.app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
    }

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        error: 'Route not found',
        path: req.originalUrl,
        method: req.method,
      });
    });
  }

  private setupErrorHandling(): void {
    this.app.use(errorHandler);
  }

  private setupSocketHandlers(): void {
    initializeSocketHandlers(this.io);
    logger.info('✅ Socket.io handlers initialized');
  }

  private setupGracefulShutdown(): void {
    const gracefulShutdown = (signal: string) => {
      logger.info(`🔄 ${signal} received, shutting down gracefully`);
      
      this.httpServer.close(() => {
        logger.info('✅ HTTP server closed');
        process.exit(0);
      });

      // Force close after 30 seconds
      setTimeout(() => {
        logger.error('❌ Could not close connections in time, forcefully shutting down');
        process.exit(1);
      }, 30000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
    });

    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      process.exit(1);
    });
  }

  public async initialize(): Promise<void> {
    try {
      // Setup connections
      await this.setupDatabase();
      await this.setupRedis();
      await this.setupStorage();

      // Setup application
      this.setupMiddleware();
      this.setupRoutes();
      this.setupErrorHandling();
      this.setupSocketHandlers();
      this.setupGracefulShutdown();

      logger.info('✅ Application initialized successfully');
    } catch (error) {
      logger.error('❌ Application initialization failed:', error);
      process.exit(1);
    }
  }

  public start(): void {
    this.httpServer.listen(config.port, () => {
      logger.info(`🚀 Server running on port ${config.port} in ${config.nodeEnv} mode`);
      logger.info(`📚 API Documentation: http://localhost:${config.port}/api-docs`);
      logger.info(`💾 Health Check: http://localhost:${config.port}/health`);
    });
  }
}

// Start the application
async function startServer() {
  try {
    const app = new Application();
    await app.initialize();
    app.start();
  } catch (error) {
    logger.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Only start if this file is run directly
if (require.main === module) {
  startServer();
}

export default Application;