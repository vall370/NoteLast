import { Server as SocketServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment';
import { CacheService } from '../config/redis';
import { logWithContext } from '../utils/logger';
import { syncService } from '../services/syncService';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  userEmail?: string;
}

interface SyncPayload {
  entities: Array<{
    id: string;
    type: string;
    action: 'create' | 'update' | 'delete';
    data: any;
    syncVersion: number;
    deviceId?: string;
  }>;
  clientLastSync?: string;
}

interface CollaborationPayload {
  entityType: string;
  entityId: string;
  action: string;
  data?: any;
}

export const initializeSocketHandlers = (io: SocketServer): void => {
  // Authentication middleware
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
      
      if (!token) {
        return next(new Error('No token provided'));
      }

      const decoded = jwt.verify(token, config.jwt.secret) as any;
      
      // Check if token is blacklisted
      const cache = CacheService.getInstance();
      const isBlacklisted = await cache.exists(`blacklisted_token:${token}`);
      if (isBlacklisted) {
        return next(new Error('Token has been revoked'));
      }

      socket.userId = decoded.userId;
      socket.userEmail = decoded.email;
      
      // Join user-specific room
      socket.join(`user:${decoded.userId}`);
      
      logWithContext.info(`User ${decoded.userId} connected via WebSocket`, {
        socketId: socket.id,
        userEmail: decoded.email,
      });
      
      next();
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      logWithContext.error('Socket authentication failed', error, {
        socketId: socket.id,
      });
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    logWithContext.info(`Socket connected: ${socket.id} for user: ${socket.userId}`);

    // Handle sync requests
    socket.on('sync', async (payload: SyncPayload, callback) => {
      try {
        if (!socket.userId) {
          throw new Error('User not authenticated');
        }

        logWithContext.sync(
          socket.userId,
          'batch',
          'websocket',
          'sync_request' as 'create' | 'update' | 'delete',
          'client'
        );

        const entities = payload.entities.map(entity => ({
          ...entity,
          userId: socket.userId!,
          lastSyncedAt: new Date(),
        }));

        const clientLastSync = payload.clientLastSync ? new Date(payload.clientLastSync) : undefined;
        
        // TODO: Fix type mismatch between SyncPayload and SyncEntity
        const result = await syncService.syncEntities(
          socket.userId,
          entities as any,
          clientLastSync
        );

        // Send response back to client
        callback({
          success: true,
          data: result,
        });

        // Broadcast changes to other devices of the same user
        if (result.synced.length > 0) {
          socket.to(`user:${socket.userId}`).emit('sync_update', {
            synced: result.synced,
            conflicts: result.conflicts,
          });
        }

        // Broadcast to collaborators if entities are shared
        await broadcastToCollaborators(io, socket.userId, result.synced);

      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        logWithContext.error('Sync error', error, {
          userId: socket.userId,
          socketId: socket.id,
        });

        callback({
          success: false,
          error: error instanceof Error ? error.message : 'Sync failed',
        });
      }
    });

    // Handle real-time collaboration events
    socket.on('collaboration', async (payload: CollaborationPayload) => {
      try {
        if (!socket.userId) {
          throw new Error('User not authenticated');
        }

        logWithContext.userAction(
          socket.userId,
          `collaboration_${payload.action}`,
          payload.entityType,
          payload.entityId,
          { action: payload.action }
        );

        // Broadcast to collaborators
        await broadcastCollaborationEvent(io, socket.userId, payload);

      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        logWithContext.error('Collaboration event error', error, {
          userId: socket.userId,
          socketId: socket.id,
          payload,
        });

        socket.emit('collaboration_error', {
          error: error instanceof Error ? error.message : 'Collaboration event failed',
        });
      }
    });

    // Handle typing indicators
    socket.on('typing_start', (data: { entityType: string; entityId: string }) => {
      if (!socket.userId) return;

      socket.to(`${data.entityType}:${data.entityId}`).emit('user_typing', {
        userId: socket.userId,
        userEmail: socket.userEmail,
        entityType: data.entityType,
        entityId: data.entityId,
      });
    });

    socket.on('typing_stop', (data: { entityType: string; entityId: string }) => {
      if (!socket.userId) return;

      socket.to(`${data.entityType}:${data.entityId}`).emit('user_stopped_typing', {
        userId: socket.userId,
        entityType: data.entityType,
        entityId: data.entityId,
      });
    });

    // Handle joining entity rooms for collaboration
    socket.on('join_entity', (data: { entityType: string; entityId: string }) => {
      if (!socket.userId) return;

      const room = `${data.entityType}:${data.entityId}`;
      socket.join(room);

      logWithContext.userAction(
        socket.userId,
        'join_collaboration',
        data.entityType,
        data.entityId
      );

      // Notify other collaborators
      socket.to(room).emit('user_joined', {
        userId: socket.userId,
        userEmail: socket.userEmail,
        entityType: data.entityType,
        entityId: data.entityId,
      });
    });

    socket.on('leave_entity', (data: { entityType: string; entityId: string }) => {
      if (!socket.userId) return;

      const room = `${data.entityType}:${data.entityId}`;
      socket.leave(room);

      // Notify other collaborators
      socket.to(room).emit('user_left', {
        userId: socket.userId,
        entityType: data.entityType,
        entityId: data.entityId,
      });
    });

    // Handle conflict resolution
    socket.on('resolve_conflict', async (payload: {
      conflictId: string;
      resolution: 'local' | 'remote' | 'merge';
      mergedData?: any;
    }, callback) => {
      try {
        if (!socket.userId) {
          throw new Error('User not authenticated');
        }

        await syncService.resolveConflict(
          payload.conflictId,
          payload.resolution,
          payload.mergedData
        );

        callback({ success: true });

        logWithContext.userAction(
          socket.userId,
          'resolve_conflict',
          'conflict',
          payload.conflictId,
          { resolution: payload.resolution }
        );

      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        logWithContext.error('Conflict resolution error', error, {
          userId: socket.userId,
          socketId: socket.id,
          payload,
        });

        callback({
          success: false,
          error: error instanceof Error ? error.message : 'Conflict resolution failed',
        });
      }
    });

    // Handle getting user conflicts
    socket.on('get_conflicts', async (callback) => {
      try {
        if (!socket.userId) {
          throw new Error('User not authenticated');
        }

        const conflicts = await syncService.getUserConflicts(socket.userId);
        
        callback({
          success: true,
          conflicts,
        });

      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        logWithContext.error('Get conflicts error', error, {
          userId: socket.userId,
          socketId: socket.id,
        });

        callback({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to get conflicts',
        });
      }
    });

    // Handle presence updates
    socket.on('presence_update', (data: { status: 'online' | 'away' | 'offline' }) => {
      if (!socket.userId) return;

      // Update presence in cache
      const cache = CacheService.getInstance();
      cache.setObject(
        `presence:${socket.userId}`,
        {
          status: data.status,
          lastSeen: new Date().toISOString(),
          socketId: socket.id,
        },
        3600 // 1 hour TTL
      );

      // Broadcast to user's collaborators
      socket.broadcast.emit('user_presence', {
        userId: socket.userId,
        status: data.status,
        lastSeen: new Date().toISOString(),
      });
    });

    // Handle disconnection
    socket.on('disconnect', (reason) => {
      if (!socket.userId) return;

      logWithContext.info(`Socket disconnected: ${socket.id} for user: ${socket.userId}`, {
        reason,
      });

      // Update presence to offline
      const cache = CacheService.getInstance();
      cache.setObject(
        `presence:${socket.userId}`,
        {
          status: 'offline',
          lastSeen: new Date().toISOString(),
          socketId: socket.id,
        },
        3600
      );

      // Notify collaborators
      socket.broadcast.emit('user_presence', {
        userId: socket.userId,
        status: 'offline',
        lastSeen: new Date().toISOString(),
      });
    });
  });
};

// Helper function to broadcast to collaborators
async function broadcastToCollaborators(
  io: SocketServer,
  userId: string,
  syncedEntities: Array<{ entityType: string; entityId: string; action: string }>
): Promise<void> {
  // This would need to query the database to find collaborators
  // and send updates to their rooms
  for (const entity of syncedEntities) {
    // Simplified - in reality, you'd need to check sharing permissions
    io.to(`${entity.entityType}:${entity.entityId}`).emit('entity_updated', {
      entityType: entity.entityType,
      entityId: entity.entityId,
      action: entity.action,
      updatedBy: userId,
    });
  }
}

// Helper function to broadcast collaboration events
async function broadcastCollaborationEvent(
  io: SocketServer,
  userId: string,
  payload: CollaborationPayload
): Promise<void> {
  const room = `${payload.entityType}:${payload.entityId}`;
  
  io.to(room).emit('collaboration_event', {
    ...payload,
    userId,
    timestamp: new Date().toISOString(),
  });
}