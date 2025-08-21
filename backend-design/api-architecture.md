# Backend API Architecture - Evernote Clone

## Technology Stack

### Core Backend
- **Framework:** Node.js + Express/Fastify
- **Database:** PostgreSQL (primary) + Redis (caching/sessions)
- **ORM:** Prisma or TypeORM
- **Authentication:** JWT + Refresh Tokens
- **File Storage:** AWS S3 + CloudFront CDN
- **Search:** PostgreSQL Full-Text Search + Elasticsearch (optional)
- **Real-time:** Socket.io + Redis Adapter

### Infrastructure
- **Containerization:** Docker + Docker Compose
- **Orchestration:** Kubernetes (production) or Docker Swarm
- **Load Balancer:** Nginx or AWS ALB
- **Monitoring:** Prometheus + Grafana
- **Logging:** Winston + ELK Stack
- **Security:** Helmet.js, Rate limiting, CORS

## API Design

### Authentication Endpoints
```http
POST   /api/v1/auth/register          # User registration
POST   /api/v1/auth/login             # User login
POST   /api/v1/auth/logout            # User logout
POST   /api/v1/auth/refresh           # Refresh access token
POST   /api/v1/auth/forgot-password   # Password reset request
POST   /api/v1/auth/reset-password    # Password reset confirmation
POST   /api/v1/auth/verify-email      # Email verification
POST   /api/v1/auth/resend-verification # Resend verification email
```

### User Management
```http
GET    /api/v1/users/profile          # Get user profile
PUT    /api/v1/users/profile          # Update user profile
DELETE /api/v1/users/account          # Delete user account
GET    /api/v1/users/usage            # Get storage usage stats
PUT    /api/v1/users/preferences      # Update user preferences
```

### Notes API
```http
GET    /api/v1/notes                  # List user's notes (with pagination, filters)
POST   /api/v1/notes                  # Create new note
GET    /api/v1/notes/:id              # Get specific note
PUT    /api/v1/notes/:id              # Update note
DELETE /api/v1/notes/:id              # Soft delete note
POST   /api/v1/notes/:id/restore      # Restore deleted note
DELETE /api/v1/notes/:id/permanent    # Permanently delete note

# Note operations
POST   /api/v1/notes/:id/favorite     # Toggle favorite
POST   /api/v1/notes/:id/pin          # Toggle pin
POST   /api/v1/notes/:id/archive      # Toggle archive
POST   /api/v1/notes/:id/duplicate    # Duplicate note
GET    /api/v1/notes/:id/history      # Get note revision history
POST   /api/v1/notes/:id/revert       # Revert to specific version

# Batch operations
POST   /api/v1/notes/batch/delete     # Bulk delete notes
POST   /api/v1/notes/batch/move       # Bulk move to notebook
POST   /api/v1/notes/batch/tag        # Bulk add/remove tags
```

### Notebooks API
```http
GET    /api/v1/notebooks              # List user's notebooks
POST   /api/v1/notebooks              # Create notebook
GET    /api/v1/notebooks/:id          # Get specific notebook
PUT    /api/v1/notebooks/:id          # Update notebook
DELETE /api/v1/notebooks/:id          # Delete notebook

GET    /api/v1/notebooks/:id/notes    # Get notes in notebook
POST   /api/v1/notebooks/:id/share    # Share notebook
```

### Tags API
```http
GET    /api/v1/tags                   # List user's tags
POST   /api/v1/tags                   # Create tag
PUT    /api/v1/tags/:id              # Update tag
DELETE /api/v1/tags/:id              # Delete tag
GET    /api/v1/tags/:id/notes        # Get notes with tag
```

### Attachments API
```http
POST   /api/v1/attachments            # Upload attachment
GET    /api/v1/attachments/:id        # Get attachment metadata
DELETE /api/v1/attachments/:id        # Delete attachment
GET    /api/v1/attachments/:id/download # Download attachment
POST   /api/v1/attachments/:id/process # Process attachment (thumbnails, etc.)
```

### Search API
```http
GET    /api/v1/search                 # Search across notes
GET    /api/v1/search/suggestions     # Search suggestions
POST   /api/v1/search/advanced        # Advanced search with filters
```

### Sharing & Collaboration
```http
POST   /api/v1/notes/:id/share        # Share note
GET    /api/v1/shares                 # List shared notes
PUT    /api/v1/shares/:id             # Update share permissions
DELETE /api/v1/shares/:id             # Remove share
POST   /api/v1/shares/:id/accept      # Accept shared note
```

### Sync API
```http
POST   /api/v1/sync/delta             # Get incremental changes
POST   /api/v1/sync/conflicts         # Get sync conflicts
POST   /api/v1/sync/resolve           # Resolve sync conflicts
POST   /api/v1/sync/full              # Full sync (initial or reset)
```

## Data Models (TypeScript)

```typescript
// User model
interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  subscriptionTier: 'free' | 'premium' | 'business';
  storageUsed: number;
  storageLimit: number;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  preferences: UserPreferences;
  createdAt: Date;
  updatedAt: Date;
}

interface UserPreferences {
  theme: 'light' | 'dark' | 'auto';
  defaultNotebook: string;
  fontSize: 'small' | 'medium' | 'large';
  sortBy: 'updated' | 'created' | 'title';
  sortOrder: 'asc' | 'desc';
  enableRealTimeSync: boolean;
  enableNotifications: boolean;
}

// Note model
interface Note {
  id: string;
  userId: string;
  notebookId: string;
  title: string;
  content: string;
  contentPlain: string;
  contentHtml: string;
  contentLength: number;
  wordCount: number;
  
  // Status flags
  isFavorite: boolean;
  isPinned: boolean;
  isArchived: boolean;
  isDeleted: boolean;
  isEncrypted: boolean;
  
  // Sync
  version: number;
  lastSyncAt?: Date;
  conflictResolutionNeeded: boolean;
  
  // Metadata
  reminderAt?: Date;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  
  // Relations
  tags: Tag[];
  attachments: Attachment[];
  shares: NoteShare[];
}

// Notebook model
interface Notebook {
  id: string;
  userId: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  isShared: boolean;
  isDefault: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  
  // Relations
  notes: Note[];
  stack?: NotebookStack;
}

// Attachment model
interface Attachment {
  id: string;
  noteId: string;
  userId: string;
  filename: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  fileHash: string;
  
  // Storage
  storageProvider: string;
  storagePath: string;
  storageUrl: string;
  
  // Media metadata
  duration?: number;
  width?: number;
  height?: number;
  thumbnailUrl?: string;
  
  // Processing
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  processingMetadata: any;
  
  createdAt: Date;
  updatedAt: Date;
}
```

## Sync Strategy

### Delta Sync Algorithm
```typescript
interface SyncDelta {
  lastSyncTimestamp: Date;
  changes: {
    notes: {
      created: Note[];
      updated: Note[];
      deleted: string[]; // IDs of deleted notes
    };
    notebooks: {
      created: Notebook[];
      updated: Notebook[];
      deleted: string[];
    };
    tags: {
      created: Tag[];
      updated: Tag[];
      deleted: string[];
    };
  };
  conflicts: SyncConflict[];
  nextSyncTimestamp: Date;
}

interface SyncConflict {
  entityType: 'note' | 'notebook' | 'tag';
  entityId: string;
  conflictType: 'content' | 'metadata' | 'deletion';
  clientVersion: number;
  serverVersion: number;
  clientData: any;
  serverData: any;
  suggestedResolution: 'client_wins' | 'server_wins' | 'merge';
}
```

## File Storage Strategy

### S3 Storage Structure
```
evernote-clone-storage/
├── users/
│   └── {userId}/
│       ├── attachments/
│       │   ├── {year}/{month}/
│       │   │   └── {attachmentId}/{filename}
│       │   └── thumbnails/
│       │       └── {attachmentId}/
│       │           ├── small.jpg
│       │           ├── medium.jpg
│       │           └── large.jpg
│       └── exports/
│           └── {exportId}/
│               └── export.{format}
```

### File Processing Pipeline
1. **Upload**: Multipart upload to S3 with progress tracking
2. **Virus Scan**: ClamAV or similar
3. **Metadata Extraction**: EXIF, duration, dimensions
4. **Thumbnail Generation**: For images and videos
5. **Compression**: Optimize file sizes
6. **CDN Distribution**: CloudFront for global delivery

## Security Measures

### Authentication & Authorization
- JWT access tokens (15 min expiry)
- Refresh tokens (30 days, rotating)
- Role-based access control (RBAC)
- Device tracking and management
- Two-factor authentication (TOTP)

### API Security
- Rate limiting (Redis-based)
- Request validation (Joi/Yup)
- SQL injection prevention (parameterized queries)
- XSS protection (sanitization)
- CSRF protection
- CORS configuration
- Helmet.js security headers

### Data Security
- Encryption at rest (database encryption)
- Encryption in transit (TLS 1.3)
- Optional note encryption (client-side)
- Secure file uploads
- Input sanitization
- Audit logging

## Performance Optimization

### Caching Strategy
```typescript
// Redis caching layers
interface CacheStrategy {
  userSessions: '15m';           // Active user sessions
  noteMetadata: '5m';            // Note titles, timestamps
  searchResults: '2m';           // Search query results
  sharedNotes: '10m';            // Public shared notes
  attachmentMetadata: '1h';      // File metadata
  userPreferences: '30m';        // User settings
}
```

### Database Optimization
- Connection pooling
- Read replicas for queries
- Indexed searches
- Partitioning large tables
- Query optimization
- Background cleanup jobs

### API Optimization
- Response compression (gzip)
- Pagination for large datasets
- Field selection (GraphQL-style)
- Background job processing
- CDN for static assets

This architecture provides a robust, scalable foundation for a production Evernote clone with real-time sync, collaboration features, and enterprise-grade security.