# EvernoteClone Full Stack Integration Guide

This guide will help you integrate the backend API with your existing React Native frontend to create a complete, cloud-synchronized note-taking application.

## 🚀 Quick Start

### 1. Start the Backend

```bash
# Make sure you're in the project root
cd /path/to/EvernoteClone

# Start the backend (this will set up everything automatically)
./start-backend.sh
```

This script will:
- Set up Docker containers for PostgreSQL and Redis
- Install dependencies and run database migrations
- Start the API server on port 3000
- Provide helpful status information

### 2. Install Required Frontend Packages

```bash
# Install socket.io client for real-time features
npm install socket.io-client

# Install additional networking dependencies (if not already installed)
npm install @react-native-async-storage/async-storage
```

### 3. Update Your IP Configuration

Edit `src/config/api.ts` and update the IP address on line 12:

```typescript
return 'http://192.168.1.100:3000'; // Replace with your machine's IP
```

Find your IP address:
- **macOS/Linux**: `ifconfig | grep "inet " | grep -v 127.0.0.1`
- **Windows**: `ipconfig | findstr IPv4`

## 🔧 Integration Steps

### Step 1: Update App Initialization

Update your `App.tsx` to initialize the backend services:

```typescript
import React, { useEffect } from 'react';
import { authService } from './src/services/authService';
import { websocketService } from './src/services/websocketService';

export default function App() {
  useEffect(() => {
    // Initialize authentication service
    const initializeAuth = async () => {
      try {
        // Check if user is already logged in
        const user = authService.getCurrentUser();
        if (user && authService.isAuthenticated()) {
          console.log('User already authenticated:', user.email);
          
          // Connect WebSocket for real-time sync
          await websocketService.connect();
        }
      } catch (error) {
        console.error('Auth initialization failed:', error);
      }
    };

    initializeAuth();
  }, []);

  // Rest of your app...
}
```

### Step 2: Update Redux Store Usage

Your existing screens should now work with the backend. Here's how to update a typical screen:

```typescript
// Example: NotesScreen.tsx
import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { loadNotes, createNote, selectAllNotes } from '../store/notesSlice';

export const NotesScreen = () => {
  const dispatch = useAppDispatch();
  const notes = useAppSelector(selectAllNotes);
  const loading = useAppSelector(state => state.notes.loading);

  useEffect(() => {
    // Load notes from backend
    dispatch(loadNotes());
  }, [dispatch]);

  const handleCreateNote = async () => {
    try {
      await dispatch(createNote({
        title: 'New Note',
        content: 'Start writing...',
      })).unwrap();
    } catch (error) {
      console.error('Failed to create note:', error);
    }
  };

  // Rest of component...
};
```

### Step 3: Add Authentication Screens

Create login and registration screens using the auth service:

```typescript
// LoginScreen.tsx
import { useState } from 'react';
import { authService } from '../services/authService';

export const LoginScreen = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    try {
      const response = await authService.login({ email, password });
      console.log('Login successful:', response.user);
      // Navigation will be handled automatically by auth state change
    } catch (error) {
      console.error('Login failed:', error);
      // Show error to user
    } finally {
      setLoading(false);
    }
  };

  // Rest of component...
};
```

### Step 4: Enable Real-time Sync

Update your note editor to sync changes in real-time:

```typescript
// NoteEditorScreen.tsx
import { useEffect } from 'react';
import { websocketService } from '../services/websocketService';

export const NoteEditorScreen = ({ route }) => {
  const { noteId } = route.params;

  useEffect(() => {
    // Join collaboration room for this note
    websocketService.joinEntity('note', noteId);

    // Listen for real-time updates
    const unsubscribe = websocketService.on('entity_updated', (data) => {
      if (data.entityType === 'note' && data.entityId === noteId) {
        // Update local note state
        console.log('Note updated by another user:', data);
      }
    });

    // Listen for typing indicators
    const unsubscribeTyping = websocketService.on('typing', (data) => {
      if (data.entityType === 'note' && data.entityId === noteId) {
        console.log('User is typing:', data.userEmail);
      }
    });

    return () => {
      websocketService.leaveEntity('note', noteId);
      unsubscribe();
      unsubscribeTyping();
    };
  }, [noteId]);

  const handleTextChange = (text) => {
    // Update local state
    // Debounce and sync to server
    // Show typing indicator
    websocketService.startTyping('note', noteId);
  };

  // Rest of component...
};
```

## 🔐 Authentication Integration

### Auth State Management

Add an auth context to manage user state across your app:

```typescript
// AuthContext.tsx
import React, { createContext, useContext, useEffect, useState } from 'react';
import { authService, User } from '../services/authService';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Listen for auth state changes
    const unsubscribe = authService.addAuthListener((currentUser) => {
      setUser(currentUser);
      setIsLoading(false);
    });

    return unsubscribe;
  }, []);

  const login = async (email: string, password: string) => {
    await authService.login({ email, password });
  };

  const logout = async () => {
    await authService.logout();
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      isLoading,
      login,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
```

### Navigation with Authentication

Update your navigation to handle authenticated/unauthenticated states:

```typescript
// RootNavigator.tsx
import { useAuth } from '../context/AuthContext';
import { AuthStack } from './AuthStack'; // Login/Register screens
import { MainTabNavigator } from './MainTabNavigator'; // Your existing app

export const RootNavigator = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer>
      {isAuthenticated ? <MainTabNavigator /> : <AuthStack />}
    </NavigationContainer>
  );
};
```

## 📱 File Upload Integration

Update your attachment handling to use the backend:

```typescript
// AttachmentManager.tsx
import { useState } from 'react';
import { httpClient } from '../services/httpClient';
import { API_ENDPOINTS } from '../config/api';

export const AttachmentManager = ({ noteId }) => {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const handleFileUpload = async (fileUri: string, fileName: string, mimeType: string) => {
    setUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append('attachment', {
        uri: fileUri,
        name: fileName,
        type: mimeType,
      } as any);
      formData.append('noteId', noteId);

      const attachment = await httpClient.uploadFile(
        API_ENDPOINTS.files.upload,
        formData,
        (progress) => setUploadProgress(progress)
      );

      console.log('File uploaded successfully:', attachment);
      return attachment;
    } catch (error) {
      console.error('File upload failed:', error);
      throw error;
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  // Rest of component...
};
```

## 🔄 Offline Support

The backend integration maintains your existing offline-first approach:

1. **Local Storage**: All data is still cached locally using AsyncStorage
2. **API Fallback**: If API requests fail, data loads from local storage
3. **Sync Queue**: Changes are queued and synced when connection is restored
4. **Conflict Resolution**: The WebSocket service handles sync conflicts

## 🧪 Testing the Integration

### 1. Test Backend Health

```bash
# Check if backend is running
curl http://localhost:3000/health

# Test user registration
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"TestPassword123!"}'
```

### 2. Test Frontend Integration

1. **Registration**: Try creating a new account
2. **Login**: Test authentication flow
3. **Sync**: Create a note and verify it appears on backend
4. **Real-time**: Open multiple devices and test real-time sync
5. **Offline**: Disconnect internet, make changes, reconnect and verify sync

### 3. Monitor Backend Logs

```bash
# View API logs
./start-backend.sh logs api

# View database logs
./start-backend.sh logs postgres

# Check service status
./start-backend.sh status
```

## 🚨 Troubleshooting

### Common Issues

1. **Connection Refused**: Check if backend is running and IP address is correct
2. **CORS Errors**: Verify CORS_ORIGIN in backend .env includes your development URL
3. **Authentication Fails**: Check JWT_SECRET is set in backend environment
4. **WebSocket Fails**: Ensure WebSocket origins are configured correctly

### Debug Steps

1. **Check Backend Status**: `./start-backend.sh status`
2. **View Logs**: `./start-backend.sh logs api`
3. **Test API Manually**: Use curl or Postman to test endpoints
4. **Check Network**: Ensure your device can reach the backend server
5. **Verify Environment**: Check .env file in backend-design directory

## 🎯 Next Steps

Once integration is complete, you can:

1. **Deploy Backend**: Use Docker to deploy to cloud providers
2. **Add Premium Features**: Integrate RevenueCat for subscriptions
3. **Enable Sharing**: Add collaboration features
4. **Optimize Performance**: Implement caching and pagination
5. **Add Analytics**: Monitor user behavior and app performance

## 📞 Support

If you encounter issues:

1. Check the logs: `./start-backend.sh logs`
2. Review the API documentation: `http://localhost:3000/api-docs`
3. Test endpoints manually with curl or Postman
4. Verify network connectivity between frontend and backend

The backend provides comprehensive error messages and logging to help diagnose issues quickly.