# EvernoteClone Backend API

A comprehensive, production-ready REST API backend for the EvernoteClone application with real-time synchronization, file storage, collaboration features, and subscription management.

## 🚀 Features

### Core Functionality
- **Authentication & Authorization** - JWT-based auth with refresh tokens, email verification
- **Real-time Synchronization** - WebSocket-based sync with conflict resolution
- **File Storage** - Support for AWS S3 or local storage with image optimization
- **Full-text Search** - Advanced search capabilities across all content
- **Collaboration** - Real-time sharing and collaboration on notes, notebooks, and projects
- **Subscription Management** - Integration with RevenueCat for premium features

### Data Management
- **Notes & Notebooks** - Rich text notes with attachments, organized in notebooks
- **Tasks & Events** - Full task management and calendar functionality
- **Files & Projects** - File management with categorization and project organization
- **Tags & Shortcuts** - Advanced organization and quick access features

### Advanced Features
- **Offline-first Architecture** - Conflict resolution for offline edits
- **Premium Features** - Tiered subscription system with feature gating
- **Comprehensive Logging** - Structured logging with user action tracking
- **Error Handling** - Robust error handling with detailed error responses
- **Rate Limiting** - Protection against abuse and spam
- **Data Validation** - Comprehensive input validation and sanitization

## 🛠 Tech Stack

- **Runtime**: Node.js 18+
- **Framework**: Express.js with TypeScript
- **Database**: PostgreSQL with Prisma ORM
- **Cache**: Redis for session management and caching
- **Real-time**: Socket.IO for WebSocket communication
- **Storage**: AWS S3 or local file storage
- **Image Processing**: Sharp for image optimization
- **Authentication**: JWT with bcrypt for password hashing
- **Validation**: Joi for request validation
- **Logging**: Winston for structured logging
- **Testing**: Jest for unit and integration tests

## 📋 Prerequisites

- Node.js 18.0.0 or higher
- npm 8.0.0 or higher
- PostgreSQL 13+ database
- Redis server
- AWS S3 bucket (optional, for cloud storage)

## 🔧 Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd backend-design
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Database Setup**
   ```bash
   # Generate Prisma client
   npm run db:generate
   
   # Run database migrations
   npm run db:migrate
   
   # (Optional) Seed database with sample data
   npm run db:seed
   ```

5. **Start the server**
   ```bash
   # Development mode
   npm run dev
   
   # Production mode
   npm run build
   npm start
   ```

## ⚙️ Configuration

### Required Environment Variables

```env
# Database
DATABASE_URL="postgresql://user:pass@localhost:5432/evernote_clone"

# Redis
REDIS_URL="redis://localhost:6379"

# JWT
JWT_SECRET="your-super-secret-jwt-key"

# Basic Configuration
NODE_ENV=production
PORT=3000
```

### Optional Configuration

```env
# File Storage (AWS S3)
STORAGE_PROVIDER=aws
AWS_REGION=us-east-1
AWS_S3_BUCKET=your-bucket-name
AWS_ACCESS_KEY_ID=your-access-key
AWS_SECRET_ACCESS_KEY=your-secret-key

# Email (SMTP or SendGrid)
EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.gmail.com
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-password

# RevenueCat Integration
REVENUE_CAT_API_KEY=your-api-key
REVENUE_CAT_WEBHOOK_SECRET=your-webhook-secret
```

## 📚 API Documentation

### Authentication Endpoints
- `POST /api/v1/auth/register` - User registration
- `POST /api/v1/auth/login` - User login
- `POST /api/v1/auth/refresh` - Refresh access token
- `POST /api/v1/auth/logout` - Logout user
- `POST /api/v1/auth/forgot-password` - Request password reset
- `POST /api/v1/auth/reset-password` - Reset password
- `GET /api/v1/auth/profile` - Get user profile

### Core Data Endpoints
- `GET /api/v1/notes` - List notes with pagination
- `POST /api/v1/notes` - Create a new note
- `GET /api/v1/notes/:id` - Get specific note
- `PUT /api/v1/notes/:id` - Update note
- `DELETE /api/v1/notes/:id` - Delete note

### File Management
- `POST /api/v1/files/upload` - Upload single file
- `POST /api/v1/files/upload-multiple` - Upload multiple files
- `GET /api/v1/files` - List files with filtering
- `GET /api/v1/files/:id/download` - Get download URL
- `DELETE /api/v1/files/:id` - Delete file

### Sharing & Collaboration
- `POST /api/v1/shares/share` - Share an entity
- `GET /api/v1/shares/:entityType/:entityId` - Get entity shares
- `PUT /api/v1/shares/:shareId` - Update share permissions
- `DELETE /api/v1/shares/:shareId` - Remove share
- `GET /api/v1/shares/shared-with-me` - Get items shared with user

### Subscription Management
- `GET /api/v1/subscriptions/status` - Get subscription status
- `GET /api/v1/subscriptions/plans` - Get available plans
- `POST /api/v1/subscriptions/webhook/revenuecat` - RevenueCat webhook
- `GET /api/v1/subscriptions/upgrade` - Get upgrade URL

### Real-time Sync
- `POST /api/v1/sync/batch` - Batch sync entities
- `GET /api/v1/sync/conflicts` - Get sync conflicts
- `POST /api/v1/sync/conflicts/:id/resolve` - Resolve conflict

## 🔌 WebSocket Events

### Client to Server
- `sync` - Sync entities with server
- `collaboration` - Collaboration events
- `join_entity` - Join entity for collaboration
- `typing_start/stop` - Typing indicators
- `resolve_conflict` - Resolve sync conflict

### Server to Client
- `sync_update` - Sync updates from server
- `entity_updated` - Real-time entity updates
- `user_typing` - User typing notifications
- `collaboration_event` - Collaboration events
- `user_presence` - User presence updates

## 🏗 Project Structure

```
src/
├── config/           # Configuration files
│   ├── database.ts   # Prisma database connection
│   ├── redis.ts      # Redis connection and cache service
│   ├── storage.ts    # File storage abstraction
│   └── environment.ts # Environment configuration
├── middleware/       # Express middleware
│   ├── auth.ts       # Authentication middleware
│   ├── validation.ts # Request validation
│   ├── upload.ts     # File upload handling
│   └── errorHandler.ts # Global error handling
├── routes/           # API route handlers
│   ├── auth.ts       # Authentication routes
│   ├── notes.ts      # Notes CRUD operations
│   ├── files.ts      # File management
│   ├── shares.ts     # Sharing and collaboration
│   ├── sync.ts       # Synchronization endpoints
│   └── subscriptions.ts # Subscription management
├── services/         # Business logic services
│   ├── syncService.ts # Synchronization logic
│   └── subscriptionService.ts # Subscription management
├── sockets/          # WebSocket handlers
│   └── index.ts      # Socket.IO event handlers
├── utils/            # Utility functions
│   ├── logger.ts     # Logging utilities
│   └── errors.ts     # Custom error classes
├── validation/       # Joi validation schemas
└── server.ts         # Main application entry point
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run specific test file
npm test -- --testPathPattern=auth
```

## 📊 Monitoring & Logging

The API includes comprehensive logging and monitoring:

### Structured Logging
- Request/response logging
- User action tracking
- Performance metrics
- Security event logging
- Error tracking with stack traces

### Health Checks
- `GET /health` - Basic health check
- `GET /api/v1/sync/health` - Sync service health

### Metrics
- Response times
- Error rates
- User activity
- Subscription conversions
- Storage usage

## 🚀 Deployment

### Using Docker

```bash
# Build image
docker build -t evernote-clone-api .

# Run container
docker run -p 3000:3000 --env-file .env evernote-clone-api
```

### Using Docker Compose

```bash
# Start all services (API, PostgreSQL, Redis)
docker-compose up -d

# View logs
docker-compose logs -f api
```

### Environment Variables for Production

```env
NODE_ENV=production
DATABASE_URL="postgresql://..."
REDIS_URL="redis://..."
JWT_SECRET="secure-production-secret"
STORAGE_PROVIDER=aws
AWS_S3_BUCKET="production-bucket"
```

## 🔒 Security Features

- **Input Validation** - Comprehensive validation using Joi
- **SQL Injection Protection** - Prisma ORM with parameterized queries
- **XSS Protection** - Helmet.js security headers
- **Rate Limiting** - Express rate limiter
- **CORS Configuration** - Configurable CORS policies
- **JWT Security** - Secure token handling with blacklisting
- **Password Security** - bcrypt with configurable rounds
- **File Upload Security** - File type validation and size limits

## 📈 Performance Features

- **Connection Pooling** - Database connection pooling
- **Redis Caching** - User sessions and frequently accessed data
- **Image Optimization** - Automatic image compression and resizing
- **Pagination** - Efficient pagination for large datasets
- **Indexing** - Database indexes for optimal query performance
- **Compression** - Response compression middleware

## 🔧 Development

### Code Quality
```bash
# Linting
npm run lint
npm run lint:fix

# Formatting
npm run format

# Type checking
npm run type-check
```

### Database Management
```bash
# Reset database
npm run db:reset

# View database in browser
npm run db:studio

# Generate new migration
npx prisma migrate dev --name your-migration-name
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For support, email support@evernoteclone.com or join our Discord community.

## 🗺 Roadmap

- [ ] GraphQL API option
- [ ] Advanced analytics dashboard
- [ ] AI-powered content suggestions
- [ ] OCR for handwritten notes
- [ ] Advanced export formats
- [ ] Team management features
- [ ] Audit logs for enterprise
- [ ] Single Sign-On (SSO) integration