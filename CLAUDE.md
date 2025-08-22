# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a full-stack Evernote clone with a React Native + Expo frontend and a Node.js backend API. It's a comprehensive note-taking application with real-time synchronization, collaboration features, cloud storage, and subscription management.

## Development Commands

### Frontend (React Native + Expo)
- `npm start` - Start Expo development server
- `npm run android` - Run on Android device/emulator
- `npm run ios` - Run on iOS device/simulator
- `npm run web` - Run in web browser

### Backend API (Node.js + Express)
- `./start-backend.sh` - Start complete backend stack (recommended)
- `cd backend-design && npm run dev` - Start API server only
- `cd backend-design && npm run build` - Build for production
- `cd backend-design && npm run db:migrate` - Run database migrations
- `cd backend-design && npm run db:generate` - Generate Prisma client

### Full Stack
1. Start backend: `./start-backend.sh`
2. Start frontend: `npm start`
3. Open app on device/simulator

### Project Structure Notes
- Frontend: React Native app with local-first architecture + API integration
- Backend: Complete REST API with WebSocket real-time sync in `backend-design/`
- Integration: Frontend services automatically use backend when available, fallback to local storage

## Architecture

### Frontend Technology Stack
- **Framework**: React Native with Expo (~53.0.20)
- **State Management**: Redux Toolkit (@reduxjs/toolkit)
- **Navigation**: React Navigation v7
- **Local Storage**: AsyncStorage for offline-first capability
- **Subscriptions**: RevenueCat (react-native-purchases)
- **UI**: React Native Paper + custom components
- **Media**: Expo AV, Image Picker, Media Library
- **Voice**: React Native Voice (@react-native-voice/voice)
- **Real-time**: Socket.IO client for WebSocket communication

### Backend Technology Stack
- **Runtime**: Node.js 18+ with TypeScript
- **Framework**: Express.js with comprehensive middleware
- **Database**: PostgreSQL with Prisma ORM
- **Cache**: Redis for sessions and performance
- **Real-time**: Socket.IO for WebSocket communication
- **Storage**: AWS S3 or local file storage with Sharp image processing
- **Authentication**: JWT with refresh tokens and bcrypt
- **Validation**: Joi for request validation
- **Logging**: Winston with structured logging
- **Deployment**: Docker with Docker Compose

### Key Dependencies
- Voice recording: `react-native-audio-recorder-player`, `@react-native-voice/voice`
- Rich text: `react-native-markdown-display`
- File handling: `expo-document-picker`, `expo-file-system`, `expo-sharing`
- Speech: `expo-speech`
- Storage: `@react-native-async-storage/async-storage`

### Full-Stack Architecture
The application uses a hybrid local-first + cloud-sync architecture:

**Frontend Architecture (`src/`):**
1. **Store** (`src/store/`): Redux store with slices for all data types (notes, tasks, events, etc.)
2. **Services** (`src/services/`): API integration, WebSocket sync, auth, and local storage services
3. **Components** (`src/components/`): Reusable UI components including advanced editors
4. **Screens** (`src/screens/`): All app screens with responsive design (mobile + web)
5. **Navigation** (`src/navigation/`): Adaptive navigation (sidebar for web, tabs for mobile)
6. **Config** (`src/config/`): API endpoints, WebSocket configuration, and app settings

**Backend Architecture (`backend-design/src/`):**
1. **Routes** (`src/routes/`): REST API endpoints for all resources
2. **Services** (`src/services/`): Business logic, sync, and subscription management
3. **Middleware** (`src/middleware/`): Authentication, validation, file upload, error handling
4. **Config** (`src/config/`): Database, Redis, storage, and environment configuration
5. **Sockets** (`src/sockets/`): WebSocket handlers for real-time features
6. **Utils** (`src/utils/`): Logging, error handling, and utility functions

### Data Models
Comprehensive interfaces defined in `src/types/index.ts` and `backend-design/prisma/schema.prisma`:
- `Note`: Rich notes with attachments, tags, sharing, and version control
- `Notebook`: Containers for organizing notes with sharing capabilities
- `Task`: Complete task management with priorities, due dates, and project organization
- `Event`: Calendar events with recurrence, reminders, and color coding
- `File`: File management with categorization, metadata, and cloud storage
- `Form`: Dynamic form builder with field definitions and response collection
- `Project`: Project zones for organizing related content across data types
- `Tag`: Universal tagging system across all content types
- `Shortcut`: Quick access shortcuts with custom targets
- `User`: Complete user profiles with subscription and preference management
- `Sharing`: Collaboration system with granular permissions

### Key Features

**Core Functionality:**
- **Hybrid Architecture**: Local-first with cloud sync for best of both worlds
- **Real-time Sync**: WebSocket-based synchronization with conflict resolution
- **Offline Support**: Full functionality without internet, syncs when connected
- **Cross-platform**: Runs on iOS, Android, and web with responsive design

**Content Management:**
- **Rich Notes**: Advanced text editor with attachments, tags, and markdown support
- **Task System**: Complete todo management with priorities and project organization
- **Calendar**: Events with recurrence, reminders, and color coding
- **File Storage**: Cloud file management with image optimization and categorization
- **Forms**: Dynamic form builder with response collection
- **Projects**: Organize related content across all data types

**Collaboration & Sharing:**
- **Real-time Collaboration**: Live editing with typing indicators and user presence
- **Granular Permissions**: Share with read, write, or admin permissions
- **Activity Tracking**: Complete audit trail for all changes
- **Conflict Resolution**: Intelligent handling of simultaneous edits

**Advanced Features:**
- **Voice Integration**: Recording, transcription, and speech-to-text
- **Search**: Full-text search across all content types with highlighting
- **Subscriptions**: Premium features gated behind RevenueCat integration
- **Multi-device**: Seamless experience across all your devices
- **Export/Import**: Multiple format support (PDF, Markdown, etc.)

### App Initialization
The app initializes with comprehensive startup sequence:
1. **Authentication**: Restores user session from secure storage
2. **WebSocket**: Connects to backend for real-time features
3. **Data Loading**: Loads all content types from API with local fallback
4. **Subscriptions**: Initializes RevenueCat for premium features
5. **Sync**: Starts background sync process for offline changes
All initialization is handled in `App.tsx` with proper error handling and graceful degradation.

### Storage Strategy

**Frontend (Local-first):**
- **Data**: AsyncStorage via `src/services/storage.ts` for all content types
- **Cache**: Local caching of API responses for performance
- **Files**: Local file system with cloud sync for attachments
- **Settings**: Secure storage for user preferences and auth tokens

**Backend (Cloud):**
- **Database**: PostgreSQL with Prisma ORM for structured data
- **Cache**: Redis for sessions, rate limiting, and performance
- **Files**: AWS S3 or local storage with image optimization
- **Search**: Full-text search indexing for fast content discovery
- **Logs**: Structured logging with Winston for monitoring and debugging

## Important Implementation Notes

### Hybrid Architecture
- **Local-first**: All data is cached locally for instant access and offline capability
- **API Integration**: Frontend services automatically use backend when available
- **Graceful Degradation**: App works fully offline, syncs when connection restored
- **Conflict Resolution**: WebSocket service handles simultaneous edits intelligently

### Authentication & Security
- **JWT Tokens**: Access and refresh tokens with automatic renewal
- **Secure Storage**: Tokens stored securely with AsyncStorage
- **Session Management**: Backend tracks active sessions with Redis
- **Rate Limiting**: Protection against abuse and spam

### Real-time Features
- **WebSocket Connection**: Socket.IO for bidirectional communication
- **Live Sync**: Instant synchronization of changes across all devices
- **Collaboration**: Real-time editing with typing indicators and presence
- **Conflict Resolution**: Intelligent merging of simultaneous changes

### Subscription Integration
- **RevenueCat**: Initialized on both frontend and backend
- **Premium Gating**: Features are gated based on subscription status
- **Webhook Integration**: Backend processes subscription changes automatically
- **Feature Flags**: Dynamic feature availability based on subscription tier

### File Management
- **Cloud Storage**: AWS S3 or local storage with automatic optimization
- **Image Processing**: Sharp library for resizing and format conversion
- **Upload Progress**: Real-time upload progress tracking
- **Security**: File type validation and size limits based on subscription

### Performance Optimization
- **Caching**: Multi-layer caching (Redis, local storage, API responses)
- **Pagination**: Efficient loading of large datasets
- **Image Optimization**: Automatic compression and format conversion
- **Background Sync**: Non-blocking synchronization of changes

### Voice Features
- Speech-to-text integration via React Native Voice
- Audio recording capabilities with level monitoring
- Speech synthesis via Expo Speech

### Advanced Note Features
The codebase includes components for:
- Advanced note editor with rich formatting
- Drawing canvas for handwritten notes
- Attachment management system
- Template selection system
- Advanced search functionality

### State Management
- Redux slices handle all data types with async thunks
- API integration with local storage fallback
- Real-time updates via WebSocket integration
- Middleware configured to handle serialization of Date objects

## Development Guidelines

### File Organization

**Frontend Structure (`src/`):**
- `components/`: Feature-organized reusable UI components
- `screens/`: Screen components with responsive design
- `services/`: API integration, authentication, WebSocket, and local storage
- `store/`: Redux slices for all data types with async thunks
- `config/`: API configuration, endpoints, and app settings
- `types/`: Centralized TypeScript interfaces
- `navigation/`: Responsive navigation (sidebar for web, tabs for mobile)

**Backend Structure (`backend-design/src/`):**
- `routes/`: REST API endpoints with comprehensive validation
- `services/`: Business logic, sync management, subscription handling
- `middleware/`: Authentication, validation, file upload, error handling
- `config/`: Database, Redis, storage, and environment configuration
- `sockets/`: WebSocket handlers for real-time collaboration
- `utils/`: Logging, error handling, and utility functions

### Key Services

**Frontend Services:**
- `httpClient.ts`: HTTP client with auth, retries, and error handling
- `authService.ts`: Authentication with JWT token management
- `websocketService.ts`: Real-time sync and collaboration
- `notesApiService.ts`: Notes API integration with local fallback
- `storage.ts`: Local data persistence with AsyncStorage

**Backend Services:**
- `syncService.ts`: Real-time synchronization with conflict resolution
- `subscriptionService.ts`: RevenueCat integration and feature gating
- `authService.ts`: JWT authentication and user management
- `storageService.ts`: File upload and cloud storage management

### Development Workflow
1. **Start Backend**: `./start-backend.sh` (sets up everything automatically)
2. **Start Frontend**: `npm start` (connects to backend automatically)
3. **Development**: Frontend works offline, syncs when backend available
4. **Testing**: Comprehensive error handling for network failures
5. **Deployment**: Docker-based deployment for backend

This is a production-ready, full-stack note-taking application with enterprise-grade features including real-time collaboration, cloud synchronization, and comprehensive subscription management.

## Quick Start Commands

**First Time Setup:**
```bash
# Start backend (one-time setup)
./start-backend.sh

# In another terminal, start frontend
npm start
```

**Daily Development:**
```bash
# Check backend status
./start-backend.sh status

# Start frontend
npm start

# View backend logs
./start-backend.sh logs
```

**Troubleshooting:**
```bash
# Restart backend services
./start-backend.sh restart

# Stop all services
./start-backend.sh stop

# Clean reset (removes all data)
./start-backend.sh clean
```

# important-instruction-reminders
Do what has been asked; nothing more, nothing less.
NEVER create files unless they're absolutely necessary for achieving your goal.
ALWAYS prefer editing an existing file to creating a new one.
NEVER proactively create documentation files (*.md) or README files. Only create documentation files if explicitly requested by the User.

**Full-Stack Context:**
This is now a complete full-stack application. When making changes:
- Frontend changes affect the React Native app in `src/`
- Backend changes affect the API server in `backend-design/src/`
- Database changes require migrations in `backend-design/prisma/`
- Always consider both local-first and cloud-sync implications