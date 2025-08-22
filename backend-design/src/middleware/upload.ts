import multer from 'multer';
import { Request } from 'express';
import { AppError } from '../utils/errors';
import { validateFileType, getFileCategory } from '../config/storage';

// File type configurations
const FILE_CONFIGS = {
  image: {
    maxSize: 10 * 1024 * 1024, // 10MB
    allowedTypes: [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'image/svg+xml'
    ]
  },
  audio: {
    maxSize: 50 * 1024 * 1024, // 50MB
    allowedTypes: [
      'audio/mpeg',
      'audio/wav',
      'audio/mp4',
      'audio/aac',
      'audio/ogg',
      'audio/webm'
    ]
  },
  video: {
    maxSize: 100 * 1024 * 1024, // 100MB
    allowedTypes: [
      'video/mp4',
      'video/mpeg',
      'video/quicktime',
      'video/webm',
      'video/ogg'
    ]
  },
  document: {
    maxSize: 25 * 1024 * 1024, // 25MB
    allowedTypes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
      'text/markdown',
      'text/rtf'
    ]
  },
  other: {
    maxSize: 25 * 1024 * 1024, // 25MB
    allowedTypes: [] // Will be validated separately
  }
};

// Memory storage for processing
const storage = multer.memoryStorage();

// File filter function
const fileFilter = (req: Request, file: Express.Multer.File, callback: multer.FileFilterCallback) => {
  try {
    const category = getFileCategory(file.mimetype);
    const config = FILE_CONFIGS[category as keyof typeof FILE_CONFIGS];
    
    // Check if file type is allowed
    if (config.allowedTypes.length > 0) {
      if (!validateFileType(file.mimetype, config.allowedTypes)) {
        return callback(new AppError(`File type ${file.mimetype} is not allowed`, 400));
      }
    }
    
    callback(null, true);
  } catch (error) {
    callback(new AppError('File validation failed', 400));
  }
};

// Base multer configuration
const createMulterConfig = (maxFileSize: number) => ({
  storage,
  fileFilter,
  limits: {
    fileSize: maxFileSize,
    files: 10, // Maximum 10 files at once
    fieldSize: 1024 * 1024, // 1MB field size limit
  },
});

// Different upload configurations
export const uploadSingle = (fieldName: string, maxSize?: number) => {
  return multer({
    ...createMulterConfig(maxSize || 25 * 1024 * 1024),
  }).single(fieldName);
};

export const uploadMultiple = (fieldName: string, maxFiles: number = 10, maxSize?: number) => {
  return multer({
    ...createMulterConfig(maxSize || 25 * 1024 * 1024),
    limits: {
      ...createMulterConfig(maxSize || 25 * 1024 * 1024).limits,
      files: maxFiles,
    }
  }).array(fieldName, maxFiles);
};

export const uploadFields = (fields: { name: string; maxCount: number }[], maxSize?: number) => {
  return multer({
    ...createMulterConfig(maxSize || 25 * 1024 * 1024),
  }).fields(fields);
};

// Specific upload middlewares
export const uploadImage = uploadSingle('image', FILE_CONFIGS.image.maxSize);
export const uploadImages = (maxCount: number = 10) => 
  uploadMultiple('images', maxCount, FILE_CONFIGS.image.maxSize);

export const uploadAudio = uploadSingle('audio', FILE_CONFIGS.audio.maxSize);
export const uploadVideo = uploadSingle('video', FILE_CONFIGS.video.maxSize);
export const uploadDocument = uploadSingle('document', FILE_CONFIGS.document.maxSize);

export const uploadAttachment = uploadSingle('attachment');
export const uploadAttachments = (maxCount: number = 5) => uploadMultiple('attachments', maxCount);

// Note attachments with multiple field support
export const uploadNoteAttachments = uploadFields([
  { name: 'images', maxCount: 10 },
  { name: 'audio', maxCount: 3 },
  { name: 'documents', maxCount: 5 },
  { name: 'files', maxCount: 10 },
]);

// Profile avatar upload
export const uploadAvatar = multer({
  storage,
  fileFilter: (req, file, callback) => {
    if (!validateFileType(file.mimetype, FILE_CONFIGS.image.allowedTypes)) {
      return callback(new AppError('Only image files are allowed for avatar', 400));
    }
    callback(null, true);
  },
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB for avatars
    files: 1,
  },
}).single('avatar');

// Utility function to validate file size based on category
export const validateFileSizeByCategory = (file: Express.Multer.File): boolean => {
  const category = getFileCategory(file.mimetype);
  const config = FILE_CONFIGS[category as keyof typeof FILE_CONFIGS];
  return file.size <= config.maxSize;
};

// Middleware to check premium features for large uploads
export const requirePremiumForLargeFiles = (req: Request, res: any, next: any) => {
  const files = req.files as Express.Multer.File[] | { [fieldname: string]: Express.Multer.File[] } | undefined;
  
  if (!files) {
    return next();
  }
  
  let totalSize = 0;
  const fileArray: Express.Multer.File[] = Array.isArray(files) 
    ? files 
    : Object.values(files).flat();
  
  for (const file of fileArray) {
    totalSize += file.size;
  }
  
  // If total upload size > 10MB, require premium
  const PREMIUM_THRESHOLD = 10 * 1024 * 1024;
  if (totalSize > PREMIUM_THRESHOLD && !req.user?.isSubscribed) {
    return res.status(402).json({
      error: 'Premium subscription required for large file uploads',
      code: 'SUBSCRIPTION_REQUIRED',
      details: {
        currentSize: totalSize,
        threshold: PREMIUM_THRESHOLD,
        upgradeUrl: '/api/v1/subscriptions/upgrade'
      }
    });
  }
  
  next();
};