import { localDB } from './local-database';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-netinfo/lib/commonjs/types';

interface SyncStatus {
  isOnline: boolean;
  lastSyncTime: Date | null;
  isSyncing: boolean;
  pendingChanges: number;
  syncErrors: string[];
}

export class SyncService {
  private static instance: SyncService;
  private syncStatus: SyncStatus = {
    isOnline: false,
    lastSyncTime: null,
    isSyncing: false,
    pendingChanges: 0,
    syncErrors: [],
  };
  private syncInterval: NodeJS.Timeout | null = null;
  private baseURL = 'https://your-api-server.com/api/v1';
  private authToken: string | null = null;

  private constructor() {
    this.initializeNetworkListener();
    this.loadSyncStatus();
  }

  public static getInstance(): SyncService {
    if (!SyncService.instance) {
      SyncService.instance = new SyncService();
    }
    return SyncService.instance;
  }

  private async initializeNetworkListener(): Promise<void> {
    // Listen for network changes
    const unsubscribe = NetInfo.addEventListener(state => {
      const wasOnline = this.syncStatus.isOnline;
      this.syncStatus.isOnline = state.isConnected || false;
      
      // If we just came online, trigger sync
      if (!wasOnline && this.syncStatus.isOnline) {
        this.triggerSync();
      }
      
      // Update sync interval based on connectivity
      this.updateSyncInterval();
    });
  }

  private updateSyncInterval(): void {
    // Clear existing interval
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }

    // Only set interval if online
    if (this.syncStatus.isOnline) {
      // Sync every 30 seconds when online
      this.syncInterval = setInterval(() => {
        this.triggerSync();
      }, 30000);
    }
  }

  public async triggerSync(): Promise<void> {
    if (this.syncStatus.isSyncing || !this.syncStatus.isOnline) {
      return;
    }

    console.log('🔄 Starting sync...');
    this.syncStatus.isSyncing = true;
    this.syncStatus.syncErrors = [];

    try {
      // Step 1: Push local changes to server
      await this.pushLocalChanges();
      
      // Step 2: Pull server changes
      await this.pullServerChanges();
      
      // Step 3: Handle conflicts
      await this.resolveConflicts();
      
      // Step 4: Update sync status
      this.syncStatus.lastSyncTime = new Date();
      await this.saveSyncStatus();
      
      console.log('✅ Sync completed successfully');
      
    } catch (error) {
      console.error('❌ Sync failed:', error);
      this.syncStatus.syncErrors.push(error.message);
    } finally {
      this.syncStatus.isSyncing = false;
    }
  }

  private async pushLocalChanges(): Promise<void> {
    const pendingItems = await localDB.getPendingSyncItems();
    console.log(`📤 Pushing ${pendingItems.length} local changes`);

    for (const item of pendingItems) {
      try {
        await this.pushSingleChange(item);
        await localDB.markSyncItemCompleted(item.id);
      } catch (error) {
        console.error(`Failed to sync ${item.entity_type} ${item.entity_id}:`, error);
        // Increment retry count or mark as failed
        await this.handleSyncFailure(item, error);
      }
    }
  }

  private async pushSingleChange(syncItem: any): Promise<void> {
    const { operation, entity_type, entity_id, entity_data } = syncItem;
    
    let endpoint = '';
    let method = 'POST';
    
    switch (entity_type) {
      case 'note':
        endpoint = `/notes${operation === 'create' ? '' : `/${entity_id}`}`;
        method = operation === 'create' ? 'POST' : 
                 operation === 'update' ? 'PUT' : 'DELETE';
        break;
      case 'notebook':
        endpoint = `/notebooks${operation === 'create' ? '' : `/${entity_id}`}`;
        method = operation === 'create' ? 'POST' : 
                 operation === 'update' ? 'PUT' : 'DELETE';
        break;
    }

    const response = await this.makeAuthenticatedRequest(endpoint, {
      method,
      body: operation !== 'delete' ? JSON.stringify(entity_data) : undefined,
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status} ${response.statusText}`);
    }

    // Update local record with server response
    if (operation !== 'delete') {
      const serverData = await response.json();
      await this.updateLocalFromServer(entity_type, entity_id, serverData);
    }
  }

  private async pullServerChanges(): Promise<void> {
    const lastSync = await AsyncStorage.getItem('lastServerSync');
    const since = lastSync ? new Date(lastSync) : new Date(0);
    
    console.log(`📥 Pulling server changes since ${since.toISOString()}`);

    const response = await this.makeAuthenticatedRequest(
      `/sync/changes?since=${since.toISOString()}`
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch server changes: ${response.status}`);
    }

    const changes = await response.json();
    
    // Process notes changes
    if (changes.notes) {
      await this.processServerNotes(changes.notes);
    }

    // Process notebooks changes
    if (changes.notebooks) {
      await this.processServerNotebooks(changes.notebooks);
    }

    // Save last sync timestamp
    await AsyncStorage.setItem('lastServerSync', new Date().toISOString());
  }

  private async processServerNotes(serverNotes: any[]): Promise<void> {
    for (const serverNote of serverNotes) {
      try {
        // Check if note exists locally
        const localNotes = await localDB.getNotes({ 
          notebookId: undefined,
          includeDeleted: true 
        });
        
        const localNote = localNotes.find(n => n.id === serverNote.id);

        if (!localNote) {
          // Note doesn't exist locally - create it
          await this.createLocalNoteFromServer(serverNote);
        } else {
          // Note exists - check for conflicts
          await this.handleNoteConflict(localNote, serverNote);
        }
      } catch (error) {
        console.error(`Failed to process server note ${serverNote.id}:`, error);
      }
    }
  }

  private async handleNoteConflict(localNote: any, serverNote: any): Promise<void> {
    const localVersion = await this.getLocalNoteVersion(localNote.id);
    const serverVersion = serverNote.version || 1;
    const localModified = new Date(localNote.updatedAt).getTime();
    const serverModified = new Date(serverNote.updated_at).getTime();

    // No conflict if versions match
    if (localVersion === serverVersion && localModified === serverModified) {
      return;
    }

    // Server is newer - check if local has unsaved changes
    const hasLocalChanges = await this.hasUnsynced Changes(localNote.id);
    
    if (!hasLocalChanges) {
      // No local changes - safe to update from server
      await this.updateLocalFromServer('note', localNote.id, serverNote);
    } else if (serverModified > localModified) {
      // Conflict! Both have changes
      await this.createConflict(localNote, serverNote);
    }
    // If local is newer and has changes, local wins (will sync up later)
  }

  private async createConflict(localNote: any, serverNote: any): Promise<void> {
    console.log(`⚠️ Conflict detected for note ${localNote.id}`);
    
    // Store conflict information
    await localDB.db.transaction((tx) => {
      tx.executeSql(
        `UPDATE notes SET 
           has_conflict = 1,
           conflict_data = ?
         WHERE id = ?`,
        [
          JSON.stringify({
            local: localNote,
            server: serverNote,
            conflictType: 'content',
            createdAt: new Date().toISOString(),
          }),
          localNote.id,
        ]
      );
    });

    // Optionally create a duplicate note with server content
    const conflictNote = {
      ...serverNote,
      id: `${localNote.id}_server_version`,
      title: `${serverNote.title} (Server Version)`,
    };
    
    await localDB.createNote(conflictNote);
  }

  private async resolveConflicts(): Promise<void> {
    // Get notes with conflicts
    const conflictedNotes = await this.getConflictedNotes();
    
    for (const note of conflictedNotes) {
      // Auto-resolve simple conflicts (like favorites, tags)
      const conflictData = JSON.parse(note.conflict_data);
      
      if (this.canAutoResolve(conflictData)) {
        await this.autoResolveConflict(note.id, conflictData);
      }
      // Complex conflicts (content changes) require user intervention
      // These will be shown in a conflict resolution UI
    }
  }

  private canAutoResolve(conflictData: any): boolean {
    const local = conflictData.local;
    const server = conflictData.server;
    
    // Auto-resolve if only metadata changed (not content)
    return local.content === server.content && local.title === server.title;
  }

  // File sync methods
  async syncAttachments(): Promise<void> {
    // Get files that need upload
    const pendingUploads = await this.getPendingFileUploads();
    
    for (const file of pendingUploads) {
      try {
        await this.uploadFile(file);
      } catch (error) {
        console.error(`Failed to upload file ${file.id}:`, error);
      }
    }
  }

  private async uploadFile(file: any): Promise<void> {
    // Get presigned upload URL from server
    const response = await this.makeAuthenticatedRequest('/attachments/upload-url', {
      method: 'POST',
      body: JSON.stringify({
        filename: file.filename,
        contentType: file.mime_type,
        size: file.file_size,
      }),
    });

    const { uploadUrl, fileUrl } = await response.json();

    // Upload file to cloud storage
    const fileData = await FileSystem.readAsStringAsync(file.local_path, {
      encoding: FileSystem.EncodingType.Base64,
    });

    const uploadResponse = await fetch(uploadUrl, {
      method: 'PUT',
      body: fileData,
      headers: {
        'Content-Type': file.mime_type,
      },
    });

    if (uploadResponse.ok) {
      // Update local record with cloud URL
      await this.updateFileCloudUrl(file.id, fileUrl);
    }
  }

  // Utility methods
  private async makeAuthenticatedRequest(endpoint: string, options: RequestInit = {}): Promise<Response> {
    const token = await this.getAuthToken();
    
    return fetch(`${this.baseURL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        ...options.headers,
      },
    });
  }

  private async getAuthToken(): Promise<string | null> {
    if (!this.authToken) {
      this.authToken = await AsyncStorage.getItem('authToken');
    }
    return this.authToken;
  }

  public getSyncStatus(): SyncStatus {
    return { ...this.syncStatus };
  }

  public async forceSyncAll(): Promise<void> {
    console.log('🔄 Starting full sync...');
    
    // Mark all local items as needing sync
    await localDB.db.transaction((tx) => {
      tx.executeSql('UPDATE notes SET needs_sync = 1 WHERE is_deleted = 0');
      tx.executeSql('UPDATE notebooks SET needs_sync = 1 WHERE is_deleted = 0');
    });

    // Trigger sync
    await this.triggerSync();
  }

  private async loadSyncStatus(): Promise<void> {
    try {
      const status = await AsyncStorage.getItem('syncStatus');
      if (status) {
        const parsed = JSON.parse(status);
        this.syncStatus = {
          ...this.syncStatus,
          lastSyncTime: parsed.lastSyncTime ? new Date(parsed.lastSyncTime) : null,
        };
      }
    } catch (error) {
      console.error('Failed to load sync status:', error);
    }
  }

  private async saveSyncStatus(): Promise<void> {
    try {
      await AsyncStorage.setItem('syncStatus', JSON.stringify({
        lastSyncTime: this.syncStatus.lastSyncTime?.toISOString(),
      }));
    } catch (error) {
      console.error('Failed to save sync status:', error);
    }
  }
}

export const syncService = SyncService.getInstance();