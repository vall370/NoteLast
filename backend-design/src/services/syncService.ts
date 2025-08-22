import { prisma } from '../config/database';
import { CacheService } from '../config/redis';
import { logWithContext } from '../utils/logger';
import { SyncConflictError, AppError } from '../utils/errors';

export interface SyncEntity {
  id: string;
  type: 'note' | 'notebook' | 'task' | 'event' | 'file' | 'form' | 'project' | 'shortcut' | 'tag';
  action: 'create' | 'update' | 'delete';
  data: any;
  userId: string;
  syncVersion: number;
  lastSyncedAt: Date;
  deviceId?: string;
}

export interface SyncResult {
  success: boolean;
  conflicts?: Array<{
    entityType: string;
    entityId: string;
    conflictFields: string[];
    localData: any;
    remoteData: any;
  }>;
  synced: Array<{
    entityType: string;
    entityId: string;
    action: string;
  }>;
}

export class SyncService {
  private cache: CacheService;

  constructor() {
    this.cache = CacheService.getInstance();
  }

  async syncEntities(
    userId: string, 
    entities: SyncEntity[], 
    clientLastSync?: Date
  ): Promise<SyncResult> {
    const result: SyncResult = {
      success: true,
      conflicts: [],
      synced: []
    };

    // Process each entity
    for (const entity of entities) {
      try {
        const syncResult = await this.syncSingleEntity(entity);
        
        if (syncResult.conflict) {
          result.conflicts?.push(syncResult.conflict);
        } else {
          result.synced.push({
            entityType: entity.type,
            entityId: entity.id,
            action: entity.action
          });
        }
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        logWithContext.error(
          `Sync failed for entity ${entity.type}:${entity.id}`,
          error,
          { userId, entity }
        );
        result.success = false;
      }
    }

    // Get updates from server for client
    if (clientLastSync) {
      const serverUpdates = await this.getServerUpdates(userId, clientLastSync);
      // Add server updates to result (implementation depends on client needs)
    }

    logWithContext.sync(
      userId,
      'batch',
      'multiple',
      'sync' as 'create' | 'update' | 'delete',
      'server'
    );

    return result;
  }

  private async syncSingleEntity(entity: SyncEntity): Promise<{
    success: boolean;
    conflict?: {
      entityType: string;
      entityId: string;
      conflictFields: string[];
      localData: any;
      remoteData: any;
    };
  }> {
    const { type, id, action, data, userId, syncVersion } = entity;

    // Check if entity exists
    const existing = await this.getExistingEntity(type, id);

    if (action === 'create') {
      if (existing) {
        // Conflict: entity already exists
        const conflictFields = this.findConflictingFields(data, existing);
        if (conflictFields.length > 0) {
          await this.createConflictRecord(type, id, userId, data, existing, conflictFields);
          return {
            success: false,
            conflict: {
              entityType: type,
              entityId: id,
              conflictFields,
              localData: data,
              remoteData: existing
            }
          };
        }
      }
      
      await this.createEntity(type, data, userId);
    } else if (action === 'update') {
      if (!existing) {
        // Entity doesn't exist, treat as create
        await this.createEntity(type, data, userId);
      } else {
        // Check for conflicts based on sync version
        if (existing.syncVersion > syncVersion) {
          const conflictFields = this.findConflictingFields(data, existing);
          if (conflictFields.length > 0) {
            await this.createConflictRecord(type, id, userId, data, existing, conflictFields);
            return {
              success: false,
              conflict: {
                entityType: type,
                entityId: id,
                conflictFields,
                localData: data,
                remoteData: existing
              }
            };
          }
        }
        
        await this.updateEntity(type, id, data, userId);
      }
    } else if (action === 'delete') {
      if (existing && !existing.isDeleted) {
        await this.deleteEntity(type, id, userId);
      }
    }

    return { success: true };
  }

  private async getExistingEntity(type: string, id: string): Promise<any> {
    const modelMap: Record<string, any> = {
      note: prisma.note,
      notebook: prisma.notebook,
      task: prisma.task,
      event: prisma.event,
      file: prisma.file,
      form: prisma.form,
      project: prisma.project,
      shortcut: prisma.shortcut,
      tag: prisma.tag,
    };

    const model = modelMap[type];
    if (!model) {
      throw new AppError(`Unknown entity type: ${type}`, 400);
    }

    return await model.findUnique({ where: { id } });
  }

  private async createEntity(type: string, data: any, userId: string): Promise<any> {
    const modelMap: Record<string, any> = {
      note: prisma.note,
      notebook: prisma.notebook,
      task: prisma.task,
      event: prisma.event,
      file: prisma.file,
      form: prisma.form,
      project: prisma.project,
      shortcut: prisma.shortcut,
      tag: prisma.tag,
    };

    const model = modelMap[type];
    if (!model) {
      throw new AppError(`Unknown entity type: ${type}`, 400);
    }

    const entityData = {
      ...data,
      userId,
      syncVersion: 1,
      lastSyncedAt: new Date(),
    };

    const created = await model.create({ data: entityData });
    
    // Update search index
    await this.updateSearchIndex(type, created);
    
    return created;
  }

  private async updateEntity(type: string, id: string, data: any, userId: string): Promise<any> {
    const modelMap: Record<string, any> = {
      note: prisma.note,
      notebook: prisma.notebook,
      task: prisma.task,
      event: prisma.event,
      file: prisma.file,
      form: prisma.form,
      project: prisma.project,
      shortcut: prisma.shortcut,
      tag: prisma.tag,
    };

    const model = modelMap[type];
    if (!model) {
      throw new AppError(`Unknown entity type: ${type}`, 400);
    }

    const existing = await model.findFirst({
      where: { id, userId }
    });

    if (!existing) {
      throw new AppError(`${type} not found`, 404);
    }

    const updateData = {
      ...data,
      syncVersion: { increment: 1 },
      lastSyncedAt: new Date(),
      updatedAt: new Date(),
    };

    const updated = await model.update({
      where: { id },
      data: updateData,
    });

    // Update search index
    await this.updateSearchIndex(type, updated);
    
    return updated;
  }

  private async deleteEntity(type: string, id: string, userId: string): Promise<void> {
    const modelMap: Record<string, any> = {
      note: prisma.note,
      notebook: prisma.notebook,
      task: prisma.task,
      event: prisma.event,
      file: prisma.file,
      form: prisma.form,
      project: prisma.project,
      shortcut: prisma.shortcut,
      tag: prisma.tag,
    };

    const model = modelMap[type];
    if (!model) {
      throw new AppError(`Unknown entity type: ${type}`, 400);
    }

    const existing = await model.findFirst({
      where: { id, userId }
    });

    if (!existing) {
      throw new AppError(`${type} not found`, 404);
    }

    // Soft delete
    await model.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        syncVersion: { increment: 1 },
        lastSyncedAt: new Date(),
      }
    });

    // Remove from search index
    await this.removeFromSearchIndex(type, id);
  }

  private findConflictingFields(localData: any, remoteData: any): string[] {
    const conflicts: string[] = [];
    const fieldsToCheck = ['title', 'content', 'description', 'name', 'data', 'fields'];
    
    for (const field of fieldsToCheck) {
      if (localData[field] !== undefined && remoteData[field] !== undefined) {
        if (JSON.stringify(localData[field]) !== JSON.stringify(remoteData[field])) {
          conflicts.push(field);
        }
      }
    }
    
    return conflicts;
  }

  private async createConflictRecord(
    entityType: string,
    entityId: string,
    userId: string,
    localData: any,
    remoteData: any,
    conflictFields: string[]
  ): Promise<void> {
    await prisma.syncConflict.create({
      data: {
        entityType,
        entityId,
        userId,
        localData,
        remoteData,
        conflictFields,
      }
    });
  }

  async resolveConflict(
    conflictId: string,
    resolution: 'local' | 'remote' | 'merge',
    mergedData?: any
  ): Promise<void> {
    const conflict = await prisma.syncConflict.findUnique({
      where: { id: conflictId }
    });

    if (!conflict) {
      throw new AppError('Conflict not found', 404);
    }

    let finalData: any;

    switch (resolution) {
      case 'local':
        finalData = conflict.localData;
        break;
      case 'remote':
        finalData = conflict.remoteData;
        break;
      case 'merge':
        if (!mergedData) {
          throw new AppError('Merged data required for merge resolution', 400);
        }
        finalData = mergedData;
        break;
      default:
        throw new AppError('Invalid resolution type', 400);
    }

    // Apply the resolution
    await this.updateEntity(
      conflict.entityType,
      conflict.entityId,
      finalData,
      conflict.userId
    );

    // Mark conflict as resolved
    await prisma.syncConflict.update({
      where: { id: conflictId },
      data: {
        isResolved: true,
        resolvedAt: new Date(),
        resolution: { type: resolution, data: finalData },
      }
    });

    logWithContext.sync(
      conflict.userId,
      conflict.entityType,
      conflict.entityId,
      'resolve_conflict' as 'create' | 'update' | 'delete',
      'server'
    );
  }

  private async getServerUpdates(userId: string, since: Date): Promise<SyncEntity[]> {
    // Get all entities updated after the given timestamp
    const updates: SyncEntity[] = [];

    // This is a simplified version - in reality, you'd query each entity type
    const entities = ['note', 'notebook', 'task', 'event', 'file', 'form', 'project', 'shortcut', 'tag'];
    
    for (const entityType of entities) {
      const modelMap: Record<string, any> = {
        note: prisma.note,
        notebook: prisma.notebook,
        task: prisma.task,
        event: prisma.event,
        file: prisma.file,
        form: prisma.form,
        project: prisma.project,
        shortcut: prisma.shortcut,
        tag: prisma.tag,
      };

      const model = modelMap[entityType];
      const entityUpdates = await model.findMany({
        where: {
          userId,
          OR: [
            { updatedAt: { gt: since } },
            { deletedAt: { gt: since } },
          ]
        },
        orderBy: { updatedAt: 'asc' }
      });

      for (const entity of entityUpdates) {
        updates.push({
          id: entity.id,
          type: entityType as any,
          action: entity.isDeleted ? 'delete' : 'update',
          data: entity,
          userId,
          syncVersion: entity.syncVersion,
          lastSyncedAt: entity.lastSyncedAt,
          deviceId: entity.deviceId,
        });
      }
    }

    return updates;
  }

  private async updateSearchIndex(entityType: string, entity: any): Promise<void> {
    const searchData = this.extractSearchableContent(entityType, entity);
    
    await prisma.searchIndex.upsert({
      where: {
        entityType_entityId: {
          entityType,
          entityId: entity.id
        }
      },
      update: searchData,
      create: {
        ...searchData,
        entityType,
        entityId: entity.id,
        userId: entity.userId,
      }
    });
  }

  private async removeFromSearchIndex(entityType: string, entityId: string): Promise<void> {
    await prisma.searchIndex.deleteMany({
      where: {
        entityType,
        entityId
      }
    });
  }

  private extractSearchableContent(entityType: string, entity: any): {
    title: string;
    content: string;
    tags: string[];
  } {
    switch (entityType) {
      case 'note':
        return {
          title: entity.title || '',
          content: entity.content || '',
          tags: [] // Will need to fetch tags separately
        };
      case 'task':
        return {
          title: entity.title || '',
          content: entity.description || '',
          tags: []
        };
      case 'event':
        return {
          title: entity.title || '',
          content: entity.description || '',
          tags: []
        };
      default:
        return {
          title: entity.title || entity.name || '',
          content: entity.description || entity.content || '',
          tags: []
        };
    }
  }

  async getUserConflicts(userId: string): Promise<any[]> {
    return await prisma.syncConflict.findMany({
      where: {
        userId,
        isResolved: false
      },
      orderBy: {
        createdAt: 'desc'
      }
    });
  }
}

export const syncService = new SyncService();