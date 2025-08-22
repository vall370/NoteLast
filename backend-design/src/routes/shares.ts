import { Router } from 'express';
import { authenticateToken, requireSubscription } from '../middleware/auth';
import { validateRequest, validateParams } from '../middleware/validation';
import { prisma } from '../config/database';
import { AppError, NotFoundError, ValidationError } from '../utils/errors';
import { logWithContext } from '../utils/logger';
import Joi from 'joi';

const router = Router();

// Validation schemas
const shareEntitySchema = Joi.object({
  entityType: Joi.string().valid('notebook', 'note', 'project').required(),
  entityId: Joi.string().required(),
  userEmail: Joi.string().email().required(),
  permission: Joi.string().valid('read', 'write', 'admin').required(),
  message: Joi.string().max(500).optional(),
});

const updateShareSchema = Joi.object({
  permission: Joi.string().valid('read', 'write', 'admin').required(),
});

const shareIdSchema = Joi.object({
  shareId: Joi.string().required(),
});

const entityParamsSchema = Joi.object({
  entityType: Joi.string().valid('notebook', 'note', 'project').required(),
  entityId: Joi.string().required(),
});

// Share an entity (notebook, note, or project)
router.post('/share',
  authenticateToken,
  requireSubscription, // Sharing is a premium feature
  validateRequest(shareEntitySchema),
  async (req, res, next) => {
    try {
      const { entityType, entityId, userEmail, permission, message } = req.body;
      const ownerId = req.user!.id;

      // Check if entity exists and belongs to user
      const entity = await getEntityByTypeAndId(entityType, entityId, ownerId);
      if (!entity) {
        throw new NotFoundError(`${entityType.charAt(0).toUpperCase() + entityType.slice(1)}`);
      }

      // Find the user to share with
      const targetUser = await prisma.user.findUnique({
        where: { email: userEmail.toLowerCase() },
        select: { id: true, email: true, firstName: true, lastName: true }
      });

      if (!targetUser) {
        throw new ValidationError('User not found with this email address');
      }

      if (targetUser.id === ownerId) {
        throw new ValidationError('Cannot share with yourself');
      }

      // Check if already shared
      const existingShare = await getExistingShare(entityType, entityId, targetUser.id);
      if (existingShare) {
        throw new ValidationError('Entity is already shared with this user');
      }

      // Create share record
      const share = await createShareRecord(entityType, entityId, targetUser.id, permission);

      // Create activity record
      await prisma.activity.create({
        data: {
          type: 'shared',
          entityType,
          entityId,
          userId: ownerId,
          data: {
            sharedWith: targetUser.email,
            permission,
            message,
          },
        },
      });

      logWithContext.userAction(ownerId, 'share', entityType, entityId, {
        sharedWith: targetUser.email,
        permission,
      });

      // TODO: Send notification email to target user
      // await emailService.sendShareNotification(targetUser.email, entity, req.user, permission, message);

      res.status(201).json({
        message: `${entityType} shared successfully`,
        share: {
          id: share.id,
          entityType,
          entityId,
          user: targetUser,
          permission,
          createdAt: share.createdAt,
        },
      });

    } catch (error) {
      next(error);
    }
  }
);

// Get shares for an entity
router.get('/:entityType/:entityId',
  authenticateToken,
  validateParams(entityParamsSchema),
  async (req, res, next) => {
    try {
      const { entityType, entityId } = req.params;
      const userId = req.user!.id;

      // Verify user owns the entity or has access to it
      const hasAccess = await checkEntityAccess(entityType, entityId, userId);
      if (!hasAccess) {
        throw new NotFoundError(`${entityType.charAt(0).toUpperCase() + entityType.slice(1)}`);
      }

      const shares = await getEntityShares(entityType, entityId);

      res.json({
        shares,
        count: shares.length,
      });

    } catch (error) {
      next(error);
    }
  }
);

// Update share permission
router.put('/:shareId',
  authenticateToken,
  validateParams(shareIdSchema),
  validateRequest(updateShareSchema),
  async (req, res, next) => {
    try {
      const { shareId } = req.params;
      const { permission } = req.body;
      const userId = req.user!.id;

      // Find the share and verify ownership
      const share = await findShareWithOwnership(shareId, userId);
      if (!share) {
        throw new NotFoundError('Share');
      }

      // Update permission
      const updatedShare = await updateShareRecord(share.entityType, shareId, permission);

      // Create activity record
      await prisma.activity.create({
        data: {
          type: 'share_updated',
          entityType: share.entityType,
          entityId: share.entityId,
          userId,
          data: {
            shareId,
            oldPermission: share.permission,
            newPermission: permission,
          },
        },
      });

      logWithContext.userAction(userId, 'update_share', share.entityType, share.entityId, {
        shareId,
        permission,
      });

      res.json({
        message: 'Share permission updated successfully',
        share: updatedShare,
      });

    } catch (error) {
      next(error);
    }
  }
);

// Remove share
router.delete('/:shareId',
  authenticateToken,
  validateParams(shareIdSchema),
  async (req, res, next) => {
    try {
      const { shareId } = req.params;
      const userId = req.user!.id;

      // Find the share and verify ownership
      const share = await findShareWithOwnership(shareId, userId);
      if (!share) {
        throw new NotFoundError('Share');
      }

      // Remove share
      await removeShareRecord(share.entityType, shareId);

      // Create activity record
      await prisma.activity.create({
        data: {
          type: 'share_removed',
          entityType: share.entityType,
          entityId: share.entityId,
          userId,
          data: {
            shareId,
            removedUser: share.user.email,
          },
        },
      });

      logWithContext.userAction(userId, 'remove_share', share.entityType, share.entityId, {
        shareId,
        removedUser: share.user.email,
      });

      res.json({ message: 'Share removed successfully' });

    } catch (error) {
      next(error);
    }
  }
);

// Get entities shared with me
router.get('/shared-with-me',
  authenticateToken,
  async (req, res, next) => {
    try {
      const userId = req.user!.id;

      // Get all shares for this user
      const [notebookShares, noteShares, projectShares] = await Promise.all([
        prisma.notebookShare.findMany({
          where: { userId },
          include: {
            notebook: {
              select: {
                id: true,
                title: true,
                description: true,
                color: true,
                icon: true,
                createdAt: true,
                updatedAt: true,
                user: {
                  select: { id: true, email: true, firstName: true, lastName: true }
                }
              }
            }
          }
        }),
        prisma.noteShare.findMany({
          where: { userId },
          include: {
            note: {
              select: {
                id: true,
                title: true,
                excerpt: true,
                createdAt: true,
                updatedAt: true,
                user: {
                  select: { id: true, email: true, firstName: true, lastName: true }
                }
              }
            }
          }
        }),
        prisma.projectShare.findMany({
          where: { userId },
          include: {
            project: {
              select: {
                id: true,
                name: true,
                description: true,
                color: true,
                icon: true,
                status: true,
                createdAt: true,
                updatedAt: true,
                user: {
                  select: { id: true, email: true, firstName: true, lastName: true }
                }
              }
            }
          }
        }),
      ]);

      const sharedItems = [
        ...notebookShares.map(share => ({
          id: share.id,
          entityType: 'notebook',
          entity: share.notebook,
          permission: share.permission,
          sharedAt: share.createdAt,
        })),
        ...noteShares.map(share => ({
          id: share.id,
          entityType: 'note',
          entity: share.note,
          permission: share.permission,
          sharedAt: share.createdAt,
        })),
        ...projectShares.map(share => ({
          id: share.id,
          entityType: 'project',
          entity: share.project,
          permission: share.permission,
          sharedAt: share.createdAt,
        })),
      ];

      // Sort by shared date (most recent first)
      sharedItems.sort((a, b) => new Date(b.sharedAt).getTime() - new Date(a.sharedAt).getTime());

      res.json({
        sharedItems,
        count: sharedItems.length,
      });

    } catch (error) {
      next(error);
    }
  }
);

// Leave a shared entity
router.post('/leave/:shareId',
  authenticateToken,
  validateParams(shareIdSchema),
  async (req, res, next) => {
    try {
      const { shareId } = req.params;
      const userId = req.user!.id;

      // Find the share where user is the recipient
      const share = await findShareAsRecipient(shareId, userId);
      if (!share) {
        throw new NotFoundError('Share');
      }

      // Remove the share
      await removeShareRecord(share.entityType, shareId);

      // Create activity record for the owner
      await prisma.activity.create({
        data: {
          type: 'share_left',
          entityType: share.entityType,
          entityId: share.entityId,
          userId: share.ownerId,
          data: {
            shareId,
            leftUser: req.user!.email,
          },
        },
      });

      logWithContext.userAction(userId, 'leave_share', share.entityType, share.entityId, {
        shareId,
      });

      res.json({ message: 'Successfully left the shared item' });

    } catch (error) {
      next(error);
    }
  }
);

// Helper functions
async function getEntityByTypeAndId(entityType: string, entityId: string, userId: string): Promise<any> {
  switch (entityType) {
    case 'notebook':
      return await prisma.notebook.findFirst({
        where: { id: entityId, userId, isDeleted: false }
      });
    case 'note':
      return await prisma.note.findFirst({
        where: { id: entityId, userId, isDeleted: false }
      });
    case 'project':
      return await prisma.project.findFirst({
        where: { id: entityId, userId, isDeleted: false }
      });
    default:
      throw new AppError(`Invalid entity type: ${entityType}`, 400);
  }
}

async function getExistingShare(entityType: string, entityId: string, userId: string): Promise<any> {
  switch (entityType) {
    case 'notebook':
      return await prisma.notebookShare.findUnique({
        where: { notebookId_userId: { notebookId: entityId, userId } }
      });
    case 'note':
      return await prisma.noteShare.findUnique({
        where: { noteId_userId: { noteId: entityId, userId } }
      });
    case 'project':
      return await prisma.projectShare.findUnique({
        where: { projectId_userId: { projectId: entityId, userId } }
      });
    default:
      return null;
  }
}

async function createShareRecord(entityType: string, entityId: string, userId: string, permission: string): Promise<any> {
  switch (entityType) {
    case 'notebook':
      return await prisma.notebookShare.create({
        data: { notebookId: entityId, userId, permission }
      });
    case 'note':
      return await prisma.noteShare.create({
        data: { noteId: entityId, userId, permission }
      });
    case 'project':
      return await prisma.projectShare.create({
        data: { projectId: entityId, userId, permission }
      });
    default:
      throw new AppError(`Invalid entity type: ${entityType}`, 400);
  }
}

async function getEntityShares(entityType: string, entityId: string): Promise<any[]> {
  switch (entityType) {
    case 'notebook':
      const notebookShares = await prisma.notebookShare.findMany({
        where: { notebookId: entityId },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true, avatar: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      });
      return notebookShares.map(share => ({
        id: share.id,
        user: share.user,
        permission: share.permission,
        createdAt: share.createdAt,
      }));
    case 'note':
      const noteShares = await prisma.noteShare.findMany({
        where: { noteId: entityId },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true, avatar: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      });
      return noteShares.map(share => ({
        id: share.id,
        user: share.user,
        permission: share.permission,
        createdAt: share.createdAt,
      }));
    case 'project':
      const projectShares = await prisma.projectShare.findMany({
        where: { projectId: entityId },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true, avatar: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      });
      return projectShares.map(share => ({
        id: share.id,
        user: share.user,
        permission: share.permission,
        createdAt: share.createdAt,
      }));
    default:
      return [];
  }
}

async function checkEntityAccess(entityType: string, entityId: string, userId: string): Promise<boolean> {
  // Check if user owns the entity
  const owns = await getEntityByTypeAndId(entityType, entityId, userId);
  if (owns) return true;

  // Check if entity is shared with user
  const shared = await getExistingShare(entityType, entityId, userId);
  return !!shared;
}

async function findShareWithOwnership(shareId: string, ownerId: string): Promise<any> {
  // Try to find in each share table
  const [notebookShare, noteShare, projectShare] = await Promise.all([
    prisma.notebookShare.findUnique({
      where: { id: shareId },
      include: {
        notebook: { select: { userId: true } },
        user: { select: { id: true, email: true, firstName: true, lastName: true } }
      }
    }),
    prisma.noteShare.findUnique({
      where: { id: shareId },
      include: {
        note: { select: { userId: true } },
        user: { select: { id: true, email: true, firstName: true, lastName: true } }
      }
    }),
    prisma.projectShare.findUnique({
      where: { id: shareId },
      include: {
        project: { select: { userId: true } },
        user: { select: { id: true, email: true, firstName: true, lastName: true } }
      }
    }),
  ]);

  if (notebookShare && notebookShare.notebook.userId === ownerId) {
    return { ...notebookShare, entityType: 'notebook', entityId: notebookShare.notebookId };
  }
  if (noteShare && noteShare.note.userId === ownerId) {
    return { ...noteShare, entityType: 'note', entityId: noteShare.noteId };
  }
  if (projectShare && projectShare.project.userId === ownerId) {
    return { ...projectShare, entityType: 'project', entityId: projectShare.projectId };
  }

  return null;
}

async function findShareAsRecipient(shareId: string, userId: string): Promise<any> {
  const [notebookShare, noteShare, projectShare] = await Promise.all([
    prisma.notebookShare.findFirst({
      where: { id: shareId, userId },
      include: { notebook: { select: { userId: true } } }
    }),
    prisma.noteShare.findFirst({
      where: { id: shareId, userId },
      include: { note: { select: { userId: true } } }
    }),
    prisma.projectShare.findFirst({
      where: { id: shareId, userId },
      include: { project: { select: { userId: true } } }
    }),
  ]);

  if (notebookShare) {
    return { 
      ...notebookShare, 
      entityType: 'notebook', 
      entityId: notebookShare.notebookId,
      ownerId: notebookShare.notebook.userId 
    };
  }
  if (noteShare) {
    return { 
      ...noteShare, 
      entityType: 'note', 
      entityId: noteShare.noteId,
      ownerId: noteShare.note.userId 
    };
  }
  if (projectShare) {
    return { 
      ...projectShare, 
      entityType: 'project', 
      entityId: projectShare.projectId,
      ownerId: projectShare.project.userId 
    };
  }

  return null;
}

async function updateShareRecord(entityType: string, shareId: string, permission: string): Promise<any> {
  switch (entityType) {
    case 'notebook':
      return await prisma.notebookShare.update({
        where: { id: shareId },
        data: { permission },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true }
          }
        }
      });
    case 'note':
      return await prisma.noteShare.update({
        where: { id: shareId },
        data: { permission },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true }
          }
        }
      });
    case 'project':
      return await prisma.projectShare.update({
        where: { id: shareId },
        data: { permission },
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true }
          }
        }
      });
    default:
      throw new AppError(`Invalid entity type: ${entityType}`, 400);
  }
}

async function removeShareRecord(entityType: string, shareId: string): Promise<void> {
  switch (entityType) {
    case 'notebook':
      await prisma.notebookShare.delete({ where: { id: shareId } });
      break;
    case 'note':
      await prisma.noteShare.delete({ where: { id: shareId } });
      break;
    case 'project':
      await prisma.projectShare.delete({ where: { id: shareId } });
      break;
    default:
      throw new AppError(`Invalid entity type: ${entityType}`, 400);
  }
}

export default router;