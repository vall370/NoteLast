import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { Provider } from 'react-redux';
import { store } from './src/store';
import { useDispatch } from 'react-redux';
import { loadNotes } from './src/store/notesSlice';
import { loadNotebooks } from './src/store/notebooksSlice';
import { loadTasks } from './src/store/tasksSlice';
import { loadEvents } from './src/store/eventsSlice';
import { loadFiles } from './src/store/filesSlice';
import { loadForms } from './src/store/formsSlice';
import { loadShortcuts } from './src/store/shortcutsSlice';
import { loadProjects } from './src/store/projectsSlice';
import { StorageService } from './src/services/storage';
import { subscriptionService } from './src/services/subscriptionService';
import RootNavigator from './src/navigation/RootNavigator';
import { AppDispatch } from './src/store';

const AppContent: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();

  useEffect(() => {
    const initializeApp = async () => {
      try {
        // Initialize RevenueCat first
        console.log('🚀 Initializing RevenueCat...');
        await subscriptionService.initialize();
        console.log('✅ RevenueCat initialized');
        
        await dispatch(loadNotes());
        await dispatch(loadNotebooks());
        await dispatch(loadTasks());
        await dispatch(loadEvents());
        await dispatch(loadFiles());
        await dispatch(loadForms());
        await dispatch(loadShortcuts());
        await dispatch(loadProjects());
        
        // Create default notebook if none exists
        const notebooks = await StorageService.getNotebooks();
        if (notebooks.length === 0) {
          const defaultNotebook = {
            id: 'notebook_default',
            name: 'My Notes',
            color: '#2e7d32',
            createdAt: new Date(),
            updatedAt: new Date(),
            noteCount: 0,
          };
          await StorageService.saveNotebooks([defaultNotebook]);
          await dispatch(loadNotebooks());
        }
      } catch (error) {
        console.error('Failed to initialize app:', error);
        // Continue with app initialization even if RevenueCat fails
        try {
          await dispatch(loadNotes());
          await dispatch(loadNotebooks());
          await dispatch(loadTasks());
          await dispatch(loadEvents());
          await dispatch(loadFiles());
          await dispatch(loadForms());
          await dispatch(loadShortcuts());
          await dispatch(loadProjects());
        } catch (fallbackError) {
          console.error('Fallback initialization also failed:', fallbackError);
        }
      }
    };

    initializeApp();
  }, [dispatch]);

  return (
    <NavigationContainer>
      <RootNavigator />
      <StatusBar style="auto" />
    </NavigationContainer>
  );
};

export default function App() {
  return (
    <Provider store={store}>
      <AppContent />
    </Provider>
  );
}
