# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an Evernote clone built with React Native and Expo. It's a full-featured note-taking application with advanced capabilities including voice notes, handwriting recognition, rich text editing, and subscription management via RevenueCat.

## Development Commands

### Essential Commands
- `npm start` - Start Expo development server
- `npm run android` - Run on Android device/emulator
- `npm run ios` - Run on iOS device/simulator
- `npm run web` - Run in web browser

### Project Structure Notes
- No test scripts defined in package.json - check with user before assuming testing approach
- No lint/typecheck scripts defined - ask user for preferred commands if making changes

## Architecture

### Technology Stack
- **Framework**: React Native with Expo (~53.0.20)
- **State Management**: Redux Toolkit (@reduxjs/toolkit)
- **Navigation**: React Navigation v7
- **Database**: Expo SQLite for local storage
- **Subscriptions**: RevenueCat (react-native-purchases)
- **UI**: React Native Paper + custom components
- **Media**: Expo AV, Image Picker, Media Library
- **Voice**: React Native Voice (@react-native-voice/voice)

### Key Dependencies
- Voice recording: `react-native-audio-recorder-player`, `@react-native-voice/voice`
- Rich text: `react-native-markdown-display`
- File handling: `expo-document-picker`, `expo-file-system`, `expo-sharing`
- Speech: `expo-speech`
- Storage: `@react-native-async-storage/async-storage`

### App Architecture
The app uses a Redux-based architecture with the following key structure:

1. **Store** (`src/store/`): Redux store with slices for notes and notebooks
2. **Services** (`src/services/`): Local database, storage, speech sync, and subscription services
3. **Components** (`src/components/`): Reusable UI components including advanced editors
4. **Screens** (`src/screens/`): Main app screens (Notes, Notebooks, Editor, etc.)
5. **Navigation** (`src/navigation/`): Tab and stack navigators

### Data Models
Core interfaces defined in `src/types/index.ts`:
- `Note`: Main note entity with attachments, tags, metadata
- `Notebook`: Container for organizing notes
- `NoteAttachment`: File attachments (image, audio, file types)
- `Tag`: Note categorization system

### Key Features
- **Local-first**: Uses AsyncStorage for offline storage
- **Rich attachments**: Images, audio, files with proper metadata
- **Voice notes**: Recording and speech-to-text capabilities
- **Premium features**: Gated behind RevenueCat subscription
- **Advanced editing**: Rich text, markdown, handwriting support
- **Task management**: Complete todo system with priorities and due dates
- **Calendar integration**: Events with reminders and color coding
- **File management**: Complete file system with categorization
- **Project zones**: Organize related content together
- **Sharing system**: Collaborative features with permissions
- **Responsive design**: Adaptive UI for web and mobile

### App Initialization
The app initializes RevenueCat subscriptions on startup and creates a default notebook if none exists. Initialization is handled in `App.tsx` with proper error handling and fallbacks.

### Storage Strategy
- **Local storage**: Expo SQLite via `src/services/localDatabase.ts`
- **File attachments**: Managed through `src/services/storage.ts`
- **Settings**: AsyncStorage for user preferences

## Important Implementation Notes

### Subscription Integration
- RevenueCat is initialized on app startup
- Premium features are gated through `subscriptionService`
- Paywall and subscription status components are implemented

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
- Redux slices handle notes and notebooks state
- Async actions for loading/saving data
- Middleware configured to handle serialization of Date objects

## Development Guidelines

### File Organization
- Components are feature-organized in `src/components/`
- Screens follow the main app navigation structure
- Services provide data layer abstraction
- Types are centralized for consistency

### Key Services
- `localDatabase.ts`: SQLite operations and schema management
- `storage.ts`: File and data persistence utilities
- `subscriptionService.ts`: RevenueCat integration
- `speechSyncService.ts`: Voice-related functionality

This is a sophisticated note-taking app with enterprise-grade features and a well-structured codebase designed for offline-first operation with subscription monetization.