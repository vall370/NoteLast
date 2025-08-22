import dotenv from 'dotenv';

dotenv.config();

interface Config {
  nodeEnv: string;
  port: number;
  apiVersion: string;
  
  // Database
  database: {
    url: string;
    host: string;
    port: number;
    name: string;
    username: string;
    password: string;
  };
  
  // Redis
  redis: {
    url: string;
    host: string;
    port: number;
    password?: string;
  };
  
  // JWT
  jwt: {
    secret: string;
    expiresIn: string;
    refreshSecret: string;
    refreshExpiresIn: string;
  };
  
  // CORS
  cors: {
    origin: string | string[];
  };
  
  // Rate limiting
  rateLimit: {
    windowMs: number;
    maxRequests: number;
  };
  
  // File storage
  storage: {
    provider: 'aws' | 'local';
    aws?: {
      region: string;
      bucket: string;
      accessKeyId: string;
      secretAccessKey: string;
    };
    local?: {
      uploadPath: string;
    };
  };
  
  // Email
  email: {
    provider: 'smtp' | 'sendgrid';
    smtp?: {
      host: string;
      port: number;
      secure: boolean;
      user: string;
      password: string;
    };
    sendgrid?: {
      apiKey: string;
      fromEmail: string;
    };
  };
  
  // RevenueCat
  revenueCat: {
    apiKey: string;
    webhookSecret: string;
  };
  
  // WebSocket
  websocket: {
    origins: string[];
  };
}

const requiredEnvVars = [
  'DATABASE_URL',
  'JWT_SECRET',
  'REDIS_URL'
];

// Validate required environment variables
for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    throw new Error(`Required environment variable ${envVar} is missing`);
  }
}

export const config: Config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  apiVersion: 'v1',
  
  database: {
    url: process.env.DATABASE_URL!,
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    name: process.env.DB_NAME || 'evernote_clone',
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || '',
  },
  
  redis: {
    url: process.env.REDIS_URL!,
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD,
  },
  
  jwt: {
    secret: process.env.JWT_SECRET!,
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
    refreshSecret: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET!,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  
  cors: {
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : ['http://localhost:3000', 'http://localhost:8081'],
  },
  
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  },
  
  storage: {
    provider: (process.env.STORAGE_PROVIDER as 'aws' | 'local') || 'local',
    aws: process.env.AWS_REGION ? {
      region: process.env.AWS_REGION,
      bucket: process.env.AWS_S3_BUCKET!,
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    } : undefined,
    local: {
      uploadPath: process.env.UPLOAD_PATH || './uploads',
    },
  },
  
  email: {
    provider: (process.env.EMAIL_PROVIDER as 'smtp' | 'sendgrid') || 'smtp',
    smtp: process.env.SMTP_HOST ? {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER!,
      password: process.env.SMTP_PASSWORD!,
    } : undefined,
    sendgrid: process.env.SENDGRID_API_KEY ? {
      apiKey: process.env.SENDGRID_API_KEY,
      fromEmail: process.env.SENDGRID_FROM_EMAIL || 'noreply@example.com',
    } : undefined,
  },
  
  revenueCat: {
    apiKey: process.env.REVENUE_CAT_API_KEY || '',
    webhookSecret: process.env.REVENUE_CAT_WEBHOOK_SECRET || '',
  },
  
  websocket: {
    origins: process.env.WEBSOCKET_ORIGINS ? process.env.WEBSOCKET_ORIGINS.split(',') : ['http://localhost:3000', 'http://localhost:8081'],
  },
};