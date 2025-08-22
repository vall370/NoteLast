import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import { validateRequest } from '../middleware/validation';
import { syncService } from '../services/syncService';
import { logWithContext } from '../utils/logger';
import Joi from 'joi';

const router = Router();

// Sync validation schemas
const syncEntitySchema = Joi.object({
  id: Joi.string().required(),
  type: Joi.string().valid('note', 'notebook', 'task', 'event', 'file', 'form', 'project', 'shortcut', 'tag').required(),
  action: Joi.string().valid('create', 'update', 'delete').required(),
  data: Joi.object().required(),
  syncVersion: Joi.number().integer().min(1).required(),
  deviceId: Joi.string().optional(),
});

const syncRequestSchema = Joi.object({
  entities: Joi.array().items(syncEntitySchema).required(),
  clientLastSync: Joi.date().iso().optional(),
});

const resolveConflictSchema = Joi.object({
  resolution: Joi.string().valid('local', 'remote', 'merge').required(),
  mergedData: Joi.object().when('resolution', {
    is: 'merge',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
});

// Batch sync endpoint
router.post('/batch', authenticateToken, validateRequest(syncRequestSchema), async (req, res, next) => {
  try {
    const { entities, clientLastSync } = req.body;
    const userId = req.user!.id;

    // Transform entities to include user ID and timestamp
    const syncEntities = entities.map((entity: any) => ({
      ...entity,
      userId,
      lastSyncedAt: new Date(),
    }));

    const result = await syncService.syncEntities(
      userId,
      syncEntities,
      clientLastSync ? new Date(clientLastSync) : undefined
    );

    logWithContext.sync(userId, 'batch', 'multiple', 'sync' as 'create' | 'update' | 'delete', 'server');

    res.json({
      success: result.success,
      synced: result.synced,
      conflicts: result.conflicts || [],
      timestamp: new Date().toISOString(),
    });

  } catch (error) {
    next(error);
  }
});

// Get user conflicts
router.get('/conflicts', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const conflicts = await syncService.getUserConflicts(userId);

    res.json({
      conflicts,
      count: conflicts.length,
    });

  } catch (error) {
    next(error);
  }
});

// Resolve conflict
router.post('/conflicts/:conflictId/resolve', 
  authenticateToken, 
  validateRequest(resolveConflictSchema), 
  async (req, res, next) => {
    try {
      const { conflictId } = req.params;
      const { resolution, mergedData } = req.body;
      const userId = req.user!.id;

      await syncService.resolveConflict(conflictId, resolution, mergedData);

      logWithContext.userAction(userId, 'resolve_conflict', 'conflict', conflictId, { resolution });

      res.json({
        message: 'Conflict resolved successfully',
        conflictId,
        resolution,
      });

    } catch (error) {
      next(error);
    }
  }
);

// Health check for sync service
router.get('/health', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    
    // Check for any pending conflicts
    const conflicts = await syncService.getUserConflicts(userId);
    
    res.json({
      status: 'healthy',
      pendingConflicts: conflicts.length,
      lastChecked: new Date().toISOString(),
    });

  } catch (error) {
    next(error);
  }
});

export default router;