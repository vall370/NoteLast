# 🏠 Local-First Architecture (Evernote Style)

## 📱 **How Evernote Actually Works**

Evernote uses a **local-first** approach where:

1. **📱 Local Database**: SQLite stores ALL user data locally
2. **⚡ Instant Response**: App works immediately, even offline  
3. **🔄 Background Sync**: Cloud sync happens in background
4. **📍 Local Source of Truth**: Local database is primary, cloud is backup/sync
5. **🔧 Conflict Resolution**: Smart merging when conflicts occur

## 🏗️ **Architecture Overview**

```
┌─────────────────────────────────────────────┐
│                 Mobile App                   │
├─────────────────────────────────────────────┤
│           UI Layer (React Native)           │
├─────────────────────────────────────────────┤
│         Business Logic & State Mgmt        │
│              (Redux + Thunks)               │
├─────────────────────────────────────────────┤
│              Local Database                 │
│               (SQLite)                      │
│  ┌─────────┬──────────┬───────────────────┐ │
│  │ Notes   │ Files    │ Sync Queue        │ │
│  │ Table   │ Table    │ Table             │ │
│  └─────────┴──────────┴───────────────────┘ │
├─────────────────────────────────────────────┤
│           Local File System                 │
│     (Documents/attachments/*)               │
├─────────────────────────────────────────────┤
│            Sync Service                     │
│         (Background Worker)                 │
└─────────────────┬───────────────────────────┘
                  │ HTTPS/WebSocket
                  ▼
┌─────────────────────────────────────────────┐
│              Cloud Backend                  │
│   ┌─────────────┬───────────────────────┐   │
│   │ PostgreSQL  │   File Storage        │   │
│   │ Database    │   (S3/CloudFront)     │   │
│   └─────────────┴───────────────────────┘   │
└─────────────────────────────────────────────┘
```

## 📊 **SQLite Schema (Local Database)**

### Core Tables Structure:
```sql
-- Notes table (main content)
CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  notebook_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  content TEXT DEFAULT '',
  content_plain TEXT DEFAULT '', -- For search
  
  -- Metadata
  tags TEXT DEFAULT '[]',        -- JSON array
  attachments TEXT DEFAULT '[]', -- JSON array of file IDs
  
  -- Timestamps
  created_at INTEGER NOT NULL,   -- Unix timestamp
  updated_at INTEGER NOT NULL,
  
  -- Sync tracking
  needs_sync INTEGER DEFAULT 1,     -- Boolean flag
  last_synced_at INTEGER DEFAULT 0, -- Last successful sync
  local_version INTEGER DEFAULT 1,  -- Local change version
  server_version INTEGER DEFAULT 0, -- Last known server version
  
  -- Status flags
  is_favorite INTEGER DEFAULT 0,
  is_pinned INTEGER DEFAULT 0, 
  is_deleted INTEGER DEFAULT 0,
  deleted_at INTEGER DEFAULT 0,
  
  -- Conflict resolution
  has_conflict INTEGER DEFAULT 0,
  conflict_data TEXT DEFAULT NULL  -- JSON conflict details
);

-- Local files table
CREATE TABLE local_files (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  local_path TEXT NOT NULL,      -- Path in app documents
  file_size INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  needs_upload INTEGER DEFAULT 1, -- Needs cloud upload
  cloud_url TEXT DEFAULT NULL,    -- URL after upload
  FOREIGN KEY (note_id) REFERENCES notes(id)
);

-- Offline operations queue
CREATE TABLE sync_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operation TEXT NOT NULL,        -- 'create', 'update', 'delete'
  entity_type TEXT NOT NULL,      -- 'note', 'notebook', 'attachment'
  entity_id TEXT NOT NULL,
  entity_data TEXT NOT NULL,      -- JSON of the entity
  created_at INTEGER NOT NULL,
  retry_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending'   -- 'pending', 'syncing', 'completed', 'failed'
);
```

## 🔄 **Sync Strategy**

### 1. **Local-First Operations**
```typescript
// All operations work locally first
const createNote = async (noteData) => {
  // 1. Save to local SQLite immediately 
  const note = await localDB.createNote(noteData);
  
  // 2. Queue for background sync
  await localDB.queueSync('create', 'note', note.id, note);
  
  // 3. Return immediately (no waiting for server)
  return note;
};
```

### 2. **Background Sync Process**
```typescript
// Runs every 30 seconds when online
const syncProcess = async () => {
  if (!isOnline) return;
  
  // 1. Push local changes to server
  const pendingItems = await localDB.getPendingSyncItems();
  for (const item of pendingItems) {
    await pushToServer(item);
    await markSyncCompleted(item.id);
  }
  
  // 2. Pull server changes
  const serverChanges = await fetchServerChanges(lastSyncTime);
  await applyServerChanges(serverChanges);
  
  // 3. Resolve any conflicts
  await resolveConflicts();
};
```

### 3. **Conflict Resolution**
```typescript
const handleConflict = async (localNote, serverNote) => {
  // Check modification times and versions
  const localModified = localNote.updated_at;
  const serverModified = serverNote.updated_at;
  
  if (localModified === serverModified) {
    // No conflict - same data
    return;
  }
  
  if (onlyMetadataChanged(localNote, serverNote)) {
    // Auto-resolve metadata conflicts (tags, favorites)
    const merged = mergeMetadata(localNote, serverNote);
    await localDB.updateNote(localNote.id, merged);
  } else {
    // Content conflict - requires user choice
    await createConflictCopy(localNote, serverNote);
    await showConflictResolutionUI(localNote.id);
  }
};
```

## 💾 **Local File Storage**

### File Organization:
```
Documents/
├── EvernoteClone/
│   ├── attachments/
│   │   ├── {noteId}/
│   │   │   ├── {fileId}_original.jpg
│   │   │   ├── {fileId}_thumbnail.jpg
│   │   │   └── {fileId}_compressed.pdf
│   │   └── orphaned/          # Files without notes
│   ├── exports/
│   │   ├── notes_backup.json
│   │   └── {exportId}.pdf
│   └── cache/
│       ├── thumbnails/
│       └── search_index/
```

### File Operations:
```typescript
const saveAttachment = async (noteId, file) => {
  // 1. Save to local file system
  const localPath = await copyToLocalStorage(file, noteId);
  
  // 2. Generate thumbnail if image
  const thumbnailPath = await generateThumbnail(localPath);
  
  // 3. Update local database
  await localDB.saveFileReference({
    id: generateId(),
    noteId,
    localPath,
    thumbnailPath,
    needsUpload: true
  });
  
  // 4. Queue for cloud upload
  await queueFileUpload(fileId);
};
```

## 🔍 **Local Search**

### Search Implementation:
```typescript
// SQLite FTS (Full-Text Search) setup
CREATE VIRTUAL TABLE notes_fts USING fts5(
  title, content_plain, tags,
  content='notes',
  content_rowid='id'
);

// Search query
const searchNotes = async (query) => {
  return localDB.execute(`
    SELECT notes.* FROM notes_fts 
    JOIN notes ON notes.id = notes_fts.rowid 
    WHERE notes_fts MATCH ? 
    AND notes.is_deleted = 0
    ORDER BY bm25(notes_fts) ASC
  `, [query]);
};
```

## 🚀 **Offline Capabilities**

### What Works Offline:
- ✅ Create, edit, delete notes
- ✅ Add attachments from camera/gallery
- ✅ Search through existing notes
- ✅ Organize with notebooks and tags
- ✅ Mark favorites, pin notes
- ✅ Export notes to PDF/text

### What Requires Online:
- 🌐 Initial login/registration
- 🌐 Sync with other devices
- 🌐 Share notes with others
- 🌐 Download attachments from cloud
- 🌐 Restore from cloud backup

## 📱 **React Native Integration**

### Redux Store Structure:
```typescript
interface AppState {
  notes: {
    items: Note[];
    loading: boolean;
    searchQuery: string;
    selectedNoteId: string | null;
  };
  sync: {
    isOnline: boolean;
    isSyncing: boolean;
    lastSyncTime: Date | null;
    pendingChanges: number;
    conflicts: ConflictInfo[];
  };
  app: {
    isInitialized: boolean;
    currentRoute: string;
  };
}
```

### Usage Example:
```typescript
// Component usage
const NotesScreen = () => {
  const dispatch = useDispatch();
  const { notes, loading } = useSelector(state => state.notes);
  const { isOnline, isSyncing } = useSelector(state => state.sync);
  
  const createNote = () => {
    // Works immediately, even offline
    dispatch(createNoteAction({
      title: 'New Note',
      content: '',
      notebookId: 'default'
    }));
  };
  
  return (
    <View>
      <SyncStatus online={isOnline} syncing={isSyncing} />
      <NotesList notes={notes} onCreateNote={createNote} />
    </View>
  );
};
```

## 🔒 **Security & Privacy**

### Local Encryption:
```typescript
// Optional client-side encryption for sensitive notes
const encryptedContent = await encrypt(noteContent, userMasterKey);
await localDB.saveNote({
  ...note,
  content: encryptedContent,
  isEncrypted: true
});
```

### Sync Security:
- 🔐 HTTPS for all server communication
- 🎫 JWT tokens with refresh mechanism
- 🔑 Optional end-to-end encryption
- 🛡️ Local data encrypted at rest (iOS/Android built-in)

## 📊 **Performance Optimizations**

### Database Optimizations:
- 📈 SQLite indexes on frequently queried columns
- 🗜️ Text compression for large note content
- 🧹 Background cleanup of deleted items
- 📄 Pagination for large note collections

### Sync Optimizations:
- 📦 Delta sync (only changed items)
- 🗜️ Compression for sync payloads
- 🔄 Batch operations for efficiency
- ⏰ Adaptive sync intervals based on usage

## 🔄 **Migration Strategy**

### From Cloud-First to Local-First:
1. **Initial Data Download**: Bulk sync all user data to local SQLite
2. **Gradual Migration**: Route operations through local-first layer
3. **Background Cleanup**: Remove old cloud-dependent code
4. **Performance Monitoring**: Ensure local operations are fast

This local-first architecture provides the same experience as Evernote: **instant response**, **offline functionality**, and **reliable sync** when online!