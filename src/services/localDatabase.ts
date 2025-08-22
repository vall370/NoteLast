import * as SQLite from 'expo-sqlite';
import * as FileSystem from 'expo-file-system';
import { Note, Notebook, NoteAttachment } from '../types';

export class LocalDatabaseService {
  private db: SQLite.WebSQLDatabase;
  private dbName = 'evernote_clone.db';

  constructor() {
    this.db = SQLite.openDatabase(this.dbName);
    this.initializeDatabase();
  }

  private async initializeDatabase(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          // Notes table
          tx.executeSql(`
            CREATE TABLE IF NOT EXISTS notes (
              id TEXT PRIMARY KEY,
              notebook_id TEXT NOT NULL,
              title TEXT NOT NULL DEFAULT '',
              content TEXT DEFAULT '',
              content_plain TEXT DEFAULT '',
              attachments TEXT DEFAULT '[]',
              tags TEXT DEFAULT '[]',
              
              created_at INTEGER NOT NULL,
              updated_at INTEGER NOT NULL,
              
              -- Local state management
              needs_sync INTEGER DEFAULT 1,
              last_synced_at INTEGER DEFAULT 0,
              local_version INTEGER DEFAULT 1,
              server_version INTEGER DEFAULT 0,
              
              -- Status flags
              is_favorite INTEGER DEFAULT 0,
              is_pinned INTEGER DEFAULT 0,
              is_deleted INTEGER DEFAULT 0,
              deleted_at INTEGER DEFAULT 0,
              
              -- Conflict handling
              has_conflict INTEGER DEFAULT 0,
              conflict_data TEXT DEFAULT NULL
            );
          `);

          // Notebooks table
          tx.executeSql(`
            CREATE TABLE IF NOT EXISTS notebooks (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              color TEXT DEFAULT '#2e7d32',
              created_at INTEGER NOT NULL,
              updated_at INTEGER NOT NULL,
              needs_sync INTEGER DEFAULT 1,
              last_synced_at INTEGER DEFAULT 0,
              is_deleted INTEGER DEFAULT 0
            );
          `);

          // Local files table
          tx.executeSql(`
            CREATE TABLE IF NOT EXISTS local_files (
              id TEXT PRIMARY KEY,
              note_id TEXT NOT NULL,
              filename TEXT NOT NULL,
              local_path TEXT NOT NULL,
              file_size INTEGER NOT NULL,
              mime_type TEXT NOT NULL,
              created_at INTEGER NOT NULL,
              needs_upload INTEGER DEFAULT 1,
              cloud_url TEXT DEFAULT NULL,
              FOREIGN KEY (note_id) REFERENCES notes(id)
            );
          `);

          // Sync queue for offline operations
          tx.executeSql(`
            CREATE TABLE IF NOT EXISTS sync_queue (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              operation TEXT NOT NULL,
              entity_type TEXT NOT NULL,
              entity_id TEXT NOT NULL,
              entity_data TEXT NOT NULL,
              created_at INTEGER NOT NULL,
              retry_count INTEGER DEFAULT 0,
              status TEXT DEFAULT 'pending'
            );
          `);

          // User preferences
          tx.executeSql(`
            CREATE TABLE IF NOT EXISTS user_preferences (
              key TEXT PRIMARY KEY,
              value TEXT NOT NULL,
              updated_at INTEGER NOT NULL
            );
          `);

          // Create indexes for performance
          tx.executeSql(`CREATE INDEX IF NOT EXISTS idx_notes_updated_at ON notes(updated_at DESC);`);
          tx.executeSql(`CREATE INDEX IF NOT EXISTS idx_notes_needs_sync ON notes(needs_sync) WHERE needs_sync = 1;`);
          tx.executeSql(`CREATE INDEX IF NOT EXISTS idx_sync_queue_pending ON sync_queue(status, created_at) WHERE status = 'pending';`);
          tx.executeSql(`CREATE INDEX IF NOT EXISTS idx_notes_search ON notes(title, content_plain);`);
          
          // Insert default notebook if none exists
          tx.executeSql(`
            INSERT OR IGNORE INTO notebooks (id, name, color, created_at, updated_at, needs_sync)
            VALUES ('default', 'My Notes', '#2e7d32', ?, ?, 0)
          `, [Date.now(), Date.now()]);
        },
        (error) => reject(error),
        () => resolve()
      );
    });
  }

  // CRUD Operations (all local-first)
  async createNote(noteData: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>): Promise<Note> {
    const now = Date.now();
    const note: Note = {
      id: `note_${now}_${Math.random().toString(36).substr(2, 9)}`,
      ...noteData,
      createdAt: new Date(now),
      updatedAt: new Date(now),
      isPinned: false,
      isDeleted: false,
      attachments: noteData.attachments || [],
    };

    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          // Insert note locally
          tx.executeSql(
            `INSERT INTO notes (
              id, notebook_id, title, content, content_plain, 
              attachments, tags, created_at, updated_at,
              is_favorite, needs_sync, local_version
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)`,
            [
              note.id,
              note.notebookId,
              note.title,
              note.content,
              this.extractPlainText(note.content),
              JSON.stringify(note.attachments || []),
              JSON.stringify(note.tags || []),
              now,
              now,
              note.isFavorite ? 1 : 0,
            ]
          );

          // Queue for sync
          tx.executeSql(
            `INSERT INTO sync_queue (operation, entity_type, entity_id, entity_data, created_at)
             VALUES (?, ?, ?, ?, ?)`,
            ['create', 'note', note.id, JSON.stringify(note), now]
          );
        },
        (error) => reject(error),
        () => resolve(note)
      );
    });
  }

  async updateNote(noteId: string, updates: Partial<Note>): Promise<Note> {
    const now = Date.now();
    
    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          // First get current note
          tx.executeSql(
            'SELECT * FROM notes WHERE id = ?',
            [noteId],
            (_, result) => {
              if (result.rows.length === 0) {
                reject(new Error('Note not found'));
                return;
              }

              const currentNote = this.parseNoteFromRow(result.rows.item(0));
              const updatedNote = { ...currentNote, ...updates, updatedAt: new Date(now) };

              // Update locally
              tx.executeSql(
                `UPDATE notes SET 
                   title = ?, content = ?, content_plain = ?, 
                   attachments = ?, tags = ?, updated_at = ?,
                   is_favorite = ?, is_pinned = ?, needs_sync = 1, local_version = local_version + 1
                 WHERE id = ?`,
                [
                  updatedNote.title,
                  updatedNote.content,
                  this.extractPlainText(updatedNote.content),
                  JSON.stringify(updatedNote.attachments || []),
                  JSON.stringify(updatedNote.tags || []),
                  now,
                  updatedNote.isFavorite ? 1 : 0,
                  updatedNote.isPinned ? 1 : 0,
                  noteId,
                ]
              );

              // Queue for sync
              tx.executeSql(
                `INSERT INTO sync_queue (operation, entity_type, entity_id, entity_data, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                ['update', 'note', noteId, JSON.stringify(updatedNote), now]
              );

              resolve(updatedNote);
            }
          );
        },
        (error) => reject(error)
      );
    });
  }

  async getNotes(options: {
    notebookId?: string;
    includeDeleted?: boolean;
    limit?: number;
    offset?: number;
  } = {}): Promise<Note[]> {
    return new Promise((resolve, reject) => {
      let query = 'SELECT * FROM notes WHERE 1=1';
      const params: any[] = [];

      if (!options.includeDeleted) {
        query += ' AND is_deleted = 0';
      }

      if (options.notebookId) {
        query += ' AND notebook_id = ?';
        params.push(options.notebookId);
      }

      query += ' ORDER BY is_pinned DESC, updated_at DESC';

      if (options.limit) {
        query += ' LIMIT ?';
        params.push(options.limit);
        
        if (options.offset) {
          query += ' OFFSET ?';
          params.push(options.offset);
        }
      }

      this.db.transaction(
        (tx) => {
          tx.executeSql(
            query,
            params,
            (_, result) => {
              const notes = [];
              for (let i = 0; i < result.rows.length; i++) {
                notes.push(this.parseNoteFromRow(result.rows.item(i)));
              }
              resolve(notes);
            }
          );
        },
        (error) => reject(error)
      );
    });
  }

  async deleteNote(noteId: string): Promise<void> {
    const now = Date.now();
    
    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          // Soft delete locally
          tx.executeSql(
            `UPDATE notes SET 
               is_deleted = 1, deleted_at = ?, updated_at = ?,
               needs_sync = 1, local_version = local_version + 1
             WHERE id = ?`,
            [now, now, noteId]
          );

          // Queue for sync
          tx.executeSql(
            `INSERT INTO sync_queue (operation, entity_type, entity_id, entity_data, created_at)
             VALUES (?, ?, ?, ?, ?)`,
            ['delete', 'note', noteId, JSON.stringify({ deletedAt: now }), now]
          );
        },
        (error) => reject(error),
        () => resolve()
      );
    });
  }

  // Search functionality
  async searchNotes(query: string): Promise<Note[]> {
    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          tx.executeSql(
            `SELECT * FROM notes 
             WHERE is_deleted = 0 AND (
               title LIKE ? OR 
               content_plain LIKE ? OR
               tags LIKE ?
             )
             ORDER BY is_pinned DESC, updated_at DESC`,
            [`%${query}%`, `%${query}%`, `%${query}%`],
            (_, result) => {
              const notes = [];
              for (let i = 0; i < result.rows.length; i++) {
                notes.push(this.parseNoteFromRow(result.rows.item(i)));
              }
              resolve(notes);
            }
          );
        },
        (error) => reject(error)
      );
    });
  }

  // File management (local storage)
  async saveAttachment(noteId: string, attachment: NoteAttachment): Promise<string> {
    const localDir = `${FileSystem.documentDirectory}attachments/${noteId}/`;
    
    // Ensure directory exists
    await FileSystem.makeDirectoryAsync(localDir, { intermediates: true });
    
    const localPath = `${localDir}${attachment.id}_${attachment.name}`;
    
    // Copy file to local storage
    if (attachment.uri.startsWith('file://') || attachment.uri.startsWith('content://')) {
      await FileSystem.copyAsync({
        from: attachment.uri,
        to: localPath,
      });
    }

    // Save to database
    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          tx.executeSql(
            `INSERT INTO local_files 
             (id, note_id, filename, local_path, file_size, mime_type, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              attachment.id,
              noteId,
              attachment.name,
              localPath,
              attachment.size,
              attachment.mimeType,
              Date.now(),
            ]
          );
        },
        (error) => reject(error),
        () => resolve(localPath)
      );
    });
  }

  // Sync queue management
  async getPendingSyncItems(): Promise<any[]> {
    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          tx.executeSql(
            `SELECT * FROM sync_queue 
             WHERE status = 'pending' 
             ORDER BY created_at ASC
             LIMIT 50`,
            [],
            (_, result) => {
              const items = [];
              for (let i = 0; i < result.rows.length; i++) {
                const item = result.rows.item(i);
                items.push({
                  ...item,
                  entity_data: JSON.parse(item.entity_data),
                });
              }
              resolve(items);
            }
          );
        },
        (error) => reject(error)
      );
    });
  }

  async markSyncItemCompleted(syncId: number): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          tx.executeSql(
            'UPDATE sync_queue SET status = ? WHERE id = ?',
            ['completed', syncId]
          );
        },
        (error) => reject(error),
        () => resolve()
      );
    });
  }

  // Notebook operations
  async createNotebook(notebookData: Omit<Notebook, 'id' | 'createdAt' | 'updatedAt' | 'noteCount'>): Promise<Notebook> {
    const now = Date.now();
    const notebook: Notebook = {
      id: `notebook_${now}_${Math.random().toString(36).substr(2, 9)}`,
      ...notebookData,
      createdAt: new Date(now),
      updatedAt: new Date(now),
      noteCount: 0,
    };

    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          tx.executeSql(
            `INSERT INTO notebooks (id, name, color, created_at, updated_at, needs_sync)
             VALUES (?, ?, ?, ?, ?, 1)`,
            [notebook.id, notebook.name, notebook.color, now, now]
          );

          // Queue for sync
          tx.executeSql(
            `INSERT INTO sync_queue (operation, entity_type, entity_id, entity_data, created_at)
             VALUES (?, ?, ?, ?, ?)`,
            ['create', 'notebook', notebook.id, JSON.stringify(notebook), now]
          );
        },
        (error) => reject(error),
        () => resolve(notebook)
      );
    });
  }

  async getNotebooks(): Promise<Notebook[]> {
    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx) => {
          tx.executeSql(
            `SELECT n.*, COUNT(notes.id) as note_count 
             FROM notebooks n 
             LEFT JOIN notes ON n.id = notes.notebook_id AND notes.is_deleted = 0
             WHERE n.is_deleted = 0
             GROUP BY n.id
             ORDER BY n.name ASC`,
            [],
            (_, result) => {
              const notebooks = [];
              for (let i = 0; i < result.rows.length; i++) {
                const row = result.rows.item(i);
                notebooks.push({
                  id: row.id,
                  name: row.name,
                  color: row.color,
                  createdAt: new Date(row.created_at),
                  updatedAt: new Date(row.updated_at),
                  noteCount: row.note_count || 0,
                });
              }
              resolve(notebooks);
            }
          );
        },
        (error) => reject(error)
      );
    });
  }

  // Helper methods
  private extractPlainText(content: string): string {
    // Remove markdown/HTML formatting for search
    return content
      .replace(/#{1,6}\s/g, '') // Headers
      .replace(/\*\*(.*?)\*\*/g, '$1') // Bold
      .replace(/\*(.*?)\*/g, '$1') // Italic
      .replace(/```[\s\S]*?```/g, '') // Code blocks
      .replace(/`(.*?)`/g, '$1') // Inline code
      .replace(/\n+/g, ' ') // Multiple newlines
      .trim();
  }

  private parseNoteFromRow(row: any): Note {
    return {
      id: row.id,
      title: row.title,
      content: row.content,
      notebookId: row.notebook_id,
      tags: JSON.parse(row.tags || '[]'),
      attachments: JSON.parse(row.attachments || '[]'),
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      isFavorite: row.is_favorite === 1,
      isPinned: row.is_pinned === 1,
      isDeleted: row.is_deleted === 1,
    };
  }

  // Get database instance for direct access if needed
  get database(): SQLite.WebSQLDatabase {
    return this.db;
  }
}

export const localDB = new LocalDatabaseService();