import { Router } from 'express';
import { authenticateToken, requireSubscription } from '../middleware/auth';
import { validateRequest, validateQuery, validateParams } from '../middleware/validation';
import { uploadAttachment, uploadAttachments, requirePremiumForLargeFiles } from '../middleware/upload';
import { prisma } from '../config/database';
import { getStorageProvider, getFileCategory, formatFileSize } from '../config/storage';
import { AppError, NotFoundError } from '../utils/errors';
import { logWithContext } from '../utils/logger';
import Joi from 'joi';

const router = Router();

// Validation schemas
const fileQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  category: Joi.string().valid('image', 'audio', 'video', 'document', 'other').optional(),
  projectId: Joi.string().optional(),
  search: Joi.string().min(1).max(100).optional(),
  sortBy: Joi.string().valid('name', 'size', 'createdAt', 'updatedAt').default('createdAt'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
});

const fileIdSchema = Joi.object({
  fileId: Joi.string().required(),
});

const updateFileSchema = Joi.object({
  name: Joi.string().min(1).max(255).optional(),
  category: Joi.string().valid('image', 'audio', 'video', 'document', 'other').optional(),
  projectId: Joi.string().allow(null).optional(),
  metadata: Joi.object().optional(),
}).min(1);

const bulkActionSchema = Joi.object({
  fileIds: Joi.array().items(Joi.string()).min(1).max(100).required(),
  action: Joi.string().valid('delete', 'move').required(),
  projectId: Joi.string().when('action', {
    is: 'move',
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),
});

// Upload single file
router.post('/upload',
  authenticateToken,
  uploadAttachment,
  requirePremiumForLargeFiles,
  async (req, res, next) => {
    try {
      if (!req.file) {
        throw new AppError('No file uploaded', 400);
      }

      const file = req.file;
      const userId = req.user!.id;
      const storage = getStorageProvider();

      // Optimize image if it's an image file
      let buffer = file.buffer;
      if (file.mimetype.startsWith('image/')) {
        buffer = await storage.optimizeImage(file.buffer, {
          width: 2048,
          height: 2048,
          quality: 85,
        });
      }

      // Upload to storage
      const { url, key } = await storage.uploadFile(
        buffer,
        file.originalname,
        file.mimetype,
        `user-files/${userId}`
      );

      // Save to database
      const savedFile = await prisma.file.create({
        data: {
          name: file.originalname,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: buffer.length,
          url,
          path: key,
          category: getFileCategory(file.mimetype),
          userId,
          projectId: req.body.projectId || null,
          metadata: {
            uploadedAt: new Date().toISOString(),
            originalSize: file.size,
            optimized: buffer.length !== file.size,
          },
        },
        include: {
          project: {
            select: { id: true, name: true },
          },
          tags: true,
        },
      });

      logWithContext.userAction(userId, 'upload', 'file', savedFile.id, {
        filename: file.originalname,
        size: buffer.length,
        category: savedFile.category,
      });

      res.status(201).json({
        message: 'File uploaded successfully',
        file: savedFile,
      });

    } catch (error) {
      next(error);
    }
  }
);

// Upload multiple files
router.post('/upload-multiple',
  authenticateToken,
  uploadAttachments(10),
  requirePremiumForLargeFiles,
  async (req, res, next) => {
    try {
      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        throw new AppError('No files uploaded', 400);
      }

      const userId = req.user!.id;
      const storage = getStorageProvider();
      const uploadedFiles = [];

      // Process each file
      for (const file of files) {
        try {
          // Optimize image if it's an image file
          let buffer = file.buffer;
          if (file.mimetype.startsWith('image/')) {
            buffer = await storage.optimizeImage(file.buffer, {
              width: 2048,
              height: 2048,
              quality: 85,
            });
          }

          // Upload to storage
          const { url, key } = await storage.uploadFile(
            buffer,
            file.originalname,
            file.mimetype,
            `user-files/${userId}`
          );

          // Save to database
          const savedFile = await prisma.file.create({
            data: {
              name: file.originalname,
              originalName: file.originalname,
              mimeType: file.mimetype,
              size: buffer.length,
              url,
              path: key,
              category: getFileCategory(file.mimetype),
              userId,
              projectId: req.body.projectId || null,
              metadata: {
                uploadedAt: new Date().toISOString(),
                originalSize: file.size,
                optimized: buffer.length !== file.size,
              },
            },
            include: {
              project: {
                select: { id: true, name: true },
              },
              tags: true,
            },
          });

          uploadedFiles.push(savedFile);

        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          logWithContext.error(`Failed to upload file: ${file.originalname}`, error, {
            userId,
            filename: file.originalname,
          });
          // Continue with other files
        }
      }

      logWithContext.userAction(userId, 'upload_multiple', 'file', 'batch', {
        totalFiles: files.length,
        successfulUploads: uploadedFiles.length,
      });

      res.status(201).json({
        message: `${uploadedFiles.length} files uploaded successfully`,
        files: uploadedFiles,
        failed: files.length - uploadedFiles.length,
      });

    } catch (error) {
      next(error);
    }
  }
);

// Get files
router.get('/',
  authenticateToken,
  validateQuery(fileQuerySchema),
  async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { page, limit, category, projectId, search, sortBy, sortOrder } = req.query as any;

      // Build where clause
      const where: any = {
        userId,
        isDeleted: false,
      };

      if (category) {
        where.category = category;
      }

      if (projectId) {
        where.projectId = projectId;
      }

      if (search) {
        where.OR = [
          { name: { contains: search, mode: 'insensitive' } },
          { originalName: { contains: search, mode: 'insensitive' } },
        ];
      }

      // Get files with pagination
      const [files, total] = await Promise.all([
        prisma.file.findMany({
          where,
          include: {
            project: {
              select: { id: true, name: true },
            },
            tags: true,
          },
          orderBy: { [sortBy]: sortOrder },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.file.count({ where }),
      ]);

      // Add formatted file sizes
      const filesWithFormattedSize = files.map(file => ({
        ...file,
        formattedSize: formatFileSize(file.size),
      }));

      res.json({
        files: filesWithFormattedSize,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      });

    } catch (error) {
      next(error);
    }
  }
);

// Get file by ID
router.get('/:fileId',
  authenticateToken,
  validateParams(fileIdSchema),
  async (req, res, next) => {
    try {
      const { fileId } = req.params;
      const userId = req.user!.id;

      const file = await prisma.file.findFirst({
        where: {
          id: fileId,
          userId,
          isDeleted: false,
        },
        include: {
          project: {
            select: { id: true, name: true },
          },
          tags: true,
        },
      });

      if (!file) {
        throw new NotFoundError('File');
      }

      res.json({
        file: {
          ...file,
          formattedSize: formatFileSize(file.size),
        },
      });

    } catch (error) {
      next(error);
    }
  }
);

// Update file
router.put('/:fileId',
  authenticateToken,
  validateParams(fileIdSchema),
  validateRequest(updateFileSchema),
  async (req, res, next) => {
    try {
      const { fileId } = req.params;
      const userId = req.user!.id;
      const updateData = req.body;

      // Check if file exists and belongs to user
      const existingFile = await prisma.file.findFirst({
        where: {
          id: fileId,
          userId,
          isDeleted: false,
        },
      });

      if (!existingFile) {
        throw new NotFoundError('File');
      }

      // Update file
      const updatedFile = await prisma.file.update({
        where: { id: fileId },
        data: {
          ...updateData,
          updatedAt: new Date(),
          syncVersion: { increment: 1 },
        },
        include: {
          project: {
            select: { id: true, name: true },
          },
          tags: true,
        },
      });

      logWithContext.userAction(userId, 'update', 'file', fileId);

      res.json({
        message: 'File updated successfully',
        file: {
          ...updatedFile,
          formattedSize: formatFileSize(updatedFile.size),
        },
      });

    } catch (error) {
      next(error);
    }
  }
);

// Delete file
router.delete('/:fileId',
  authenticateToken,
  validateParams(fileIdSchema),
  async (req, res, next) => {
    try {
      const { fileId } = req.params;
      const userId = req.user!.id;

      // Check if file exists and belongs to user
      const file = await prisma.file.findFirst({
        where: {
          id: fileId,
          userId,
          isDeleted: false,
        },
      });

      if (!file) {
        throw new NotFoundError('File');
      }

      // Soft delete file
      await prisma.file.update({
        where: { id: fileId },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          syncVersion: { increment: 1 },
        },
      });

      // Delete from storage (in background)
      const storage = getStorageProvider();
      storage.deleteFile(file.path).catch(error => {
        logWithContext.error('Failed to delete file from storage', error, {
          fileId,
          path: file.path,
        });
      });

      logWithContext.userAction(userId, 'delete', 'file', fileId);

      res.json({ message: 'File deleted successfully' });

    } catch (error) {
      next(error);
    }
  }
);

// Get download URL
router.get('/:fileId/download',
  authenticateToken,
  validateParams(fileIdSchema),
  async (req, res, next) => {
    try {
      const { fileId } = req.params;
      const userId = req.user!.id;

      // Check if file exists and belongs to user
      const file = await prisma.file.findFirst({
        where: {
          id: fileId,
          userId,
          isDeleted: false,
        },
      });

      if (!file) {
        throw new NotFoundError('File');
      }

      // Get signed download URL
      const storage = getStorageProvider();
      const downloadUrl = await storage.getSignedDownloadUrl(file.path);

      logWithContext.userAction(userId, 'download', 'file', fileId);

      res.json({
        downloadUrl,
        filename: file.originalName,
        size: file.size,
        mimeType: file.mimeType,
      });

    } catch (error) {
      next(error);
    }
  }
);

// Bulk actions
router.post('/bulk',
  authenticateToken,
  validateRequest(bulkActionSchema),
  async (req, res, next) => {
    try {
      const { fileIds, action, projectId } = req.body;
      const userId = req.user!.id;

      // Verify all files belong to user
      const files = await prisma.file.findMany({
        where: {
          id: { in: fileIds },
          userId,
          isDeleted: false,
        },
      });

      if (files.length !== fileIds.length) {
        throw new AppError('Some files not found or access denied', 404);
      }

      let result;
      if (action === 'delete') {
        // Soft delete files
        result = await prisma.file.updateMany({
          where: {
            id: { in: fileIds },
            userId,
          },
          data: {
            isDeleted: true,
            deletedAt: new Date(),
            syncVersion: { increment: 1 },
          },
        });

        // Delete from storage (in background)
        const storage = getStorageProvider();
        for (const file of files) {
          storage.deleteFile(file.path).catch(error => {
            logWithContext.error('Failed to delete file from storage', error, {
              fileId: file.id,
              path: file.path,
            });
          });
        }

      } else if (action === 'move') {
        result = await prisma.file.updateMany({
          where: {
            id: { in: fileIds },
            userId,
          },
          data: {
            projectId,
            updatedAt: new Date(),
            syncVersion: { increment: 1 },
          },
        });
      }

      logWithContext.userAction(userId, `bulk_${action}`, 'file', 'batch', {
        fileIds,
        count: files.length,
        ...(projectId && { projectId }),
      });

      res.json({
        message: `Bulk ${action} completed successfully`,
        affectedFiles: result?.count || files.length,
      });

    } catch (error) {
      next(error);
    }
  }
);

// Get file statistics
router.get('/stats/overview',
  authenticateToken,
  async (req, res, next) => {
    try {
      const userId = req.user!.id;

      const stats = await prisma.file.groupBy({
        by: ['category'],
        where: {
          userId,
          isDeleted: false,
        },
        _count: {
          id: true,
        },
        _sum: {
          size: true,
        },
      });

      const totalStats = await prisma.file.aggregate({
        where: {
          userId,
          isDeleted: false,
        },
        _count: {
          id: true,
        },
        _sum: {
          size: true,
        },
      });

      const categoryStats = stats.map(stat => ({
        category: stat.category,
        count: stat._count.id,
        totalSize: stat._sum.size || 0,
        formattedSize: formatFileSize(stat._sum.size || 0),
      }));

      res.json({
        total: {
          files: totalStats._count.id,
          size: totalStats._sum.size || 0,
          formattedSize: formatFileSize(totalStats._sum.size || 0),
        },
        categories: categoryStats,
      });

    } catch (error) {
      next(error);
    }
  }
);

export default router;