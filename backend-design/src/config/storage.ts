import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';
import { config } from './environment';
import { logger } from '../utils/logger';
import { AppError } from '../utils/errors';

export interface StorageProvider {
  uploadFile(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    folder?: string
  ): Promise<{ url: string; key: string }>;
  
  deleteFile(key: string): Promise<void>;
  
  getSignedDownloadUrl(key: string, expiresIn?: number): Promise<string>;
  
  optimizeImage(
    buffer: Buffer,
    options?: {
      width?: number;
      height?: number;
      quality?: number;
      format?: 'jpeg' | 'png' | 'webp';
    }
  ): Promise<Buffer>;
}

class S3StorageProvider implements StorageProvider {
  private client: S3Client;
  private bucket: string;

  constructor() {
    if (!config.storage.aws) {
      throw new Error('AWS configuration is required for S3 storage');
    }

    this.client = new S3Client({
      region: config.storage.aws.region,
      credentials: {
        accessKeyId: config.storage.aws.accessKeyId,
        secretAccessKey: config.storage.aws.secretAccessKey,
      },
    });

    this.bucket = config.storage.aws.bucket;
  }

  async uploadFile(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    folder = 'uploads'
  ): Promise<{ url: string; key: string }> {
    try {
      const key = `${folder}/${uuidv4()}-${filename}`;
      
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        ServerSideEncryption: 'AES256',
      });

      await this.client.send(command);

      const url = `https://${this.bucket}.s3.${config.storage.aws!.region}.amazonaws.com/${key}`;

      logger.info(`File uploaded to S3: ${key}`);
      
      return { url, key };
    } catch (error) {
      logger.error('S3 upload failed:', error);
      throw new AppError('File upload failed', 500);
    }
  }

  async deleteFile(key: string): Promise<void> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      await this.client.send(command);
      logger.info(`File deleted from S3: ${key}`);
    } catch (error) {
      logger.error('S3 delete failed:', error);
      throw new AppError('File deletion failed', 500);
    }
  }

  async getSignedDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      const url = await getSignedUrl(this.client, command, { expiresIn });
      return url;
    } catch (error) {
      logger.error('S3 signed URL generation failed:', error);
      throw new AppError('Failed to generate download URL', 500);
    }
  }

  async optimizeImage(
    buffer: Buffer,
    options: {
      width?: number;
      height?: number;
      quality?: number;
      format?: 'jpeg' | 'png' | 'webp';
    } = {}
  ): Promise<Buffer> {
    try {
      let image = sharp(buffer);

      // Resize if dimensions provided
      if (options.width || options.height) {
        image = image.resize(options.width, options.height, {
          fit: 'inside',
          withoutEnlargement: true,
        });
      }

      // Convert format if specified
      if (options.format) {
        switch (options.format) {
          case 'jpeg':
            image = image.jpeg({ quality: options.quality || 80 });
            break;
          case 'png':
            image = image.png({ quality: options.quality || 80 });
            break;
          case 'webp':
            image = image.webp({ quality: options.quality || 80 });
            break;
        }
      }

      return await image.toBuffer();
    } catch (error) {
      logger.error('Image optimization failed:', error);
      throw new AppError('Image processing failed', 500);
    }
  }
}

class LocalStorageProvider implements StorageProvider {
  private uploadPath: string;

  constructor() {
    this.uploadPath = config.storage.local?.uploadPath || './uploads';
    this.ensureUploadDirectory();
  }

  private async ensureUploadDirectory(): Promise<void> {
    try {
      await fs.mkdir(this.uploadPath, { recursive: true });
    } catch (error) {
      logger.error('Failed to create upload directory:', error);
      throw new AppError('Storage initialization failed', 500);
    }
  }

  async uploadFile(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    folder = 'uploads'
  ): Promise<{ url: string; key: string }> {
    try {
      const key = `${folder}/${uuidv4()}-${filename}`;
      const filePath = path.join(this.uploadPath, key);
      
      // Ensure directory exists
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      
      // Write file
      await fs.writeFile(filePath, buffer);

      // For local storage, URL is relative path
      const url = `/files/${key}`;

      logger.info(`File uploaded locally: ${key}`);
      
      return { url, key };
    } catch (error) {
      logger.error('Local storage upload failed:', error);
      throw new AppError('File upload failed', 500);
    }
  }

  async deleteFile(key: string): Promise<void> {
    try {
      const filePath = path.join(this.uploadPath, key);
      await fs.unlink(filePath);
      logger.info(`File deleted locally: ${key}`);
    } catch (error) {
      logger.error('Local storage delete failed:', error);
      throw new AppError('File deletion failed', 500);
    }
  }

  async getSignedDownloadUrl(key: string): Promise<string> {
    // For local storage, return direct URL
    return `/files/${key}`;
  }

  async optimizeImage(
    buffer: Buffer,
    options: {
      width?: number;
      height?: number;
      quality?: number;
      format?: 'jpeg' | 'png' | 'webp';
    } = {}
  ): Promise<Buffer> {
    try {
      let image = sharp(buffer);

      if (options.width || options.height) {
        image = image.resize(options.width, options.height, {
          fit: 'inside',
          withoutEnlargement: true,
        });
      }

      if (options.format) {
        switch (options.format) {
          case 'jpeg':
            image = image.jpeg({ quality: options.quality || 80 });
            break;
          case 'png':
            image = image.png({ quality: options.quality || 80 });
            break;
          case 'webp':
            image = image.webp({ quality: options.quality || 80 });
            break;
        }
      }

      return await image.toBuffer();
    } catch (error) {
      logger.error('Image optimization failed:', error);
      throw new AppError('Image processing failed', 500);
    }
  }
}

let storageProvider: StorageProvider;

export const initializeStorage = async (): Promise<void> => {
  try {
    if (config.storage.provider === 'aws') {
      storageProvider = new S3StorageProvider();
    } else {
      storageProvider = new LocalStorageProvider();
    }

    logger.info(`Storage initialized: ${config.storage.provider}`);
  } catch (error) {
    logger.error('Storage initialization failed:', error);
    throw error;
  }
};

export const getStorageProvider = (): StorageProvider => {
  if (!storageProvider) {
    throw new AppError('Storage not initialized', 500);
  }
  return storageProvider;
};

// Utility functions
export const validateFileType = (
  mimeType: string,
  allowedTypes: string[]
): boolean => {
  return allowedTypes.includes(mimeType);
};

export const getFileCategory = (mimeType: string): string => {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.includes('pdf')) return 'document';
  if (mimeType.includes('document') || mimeType.includes('sheet') || mimeType.includes('presentation')) {
    return 'document';
  }
  return 'other';
};

export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};