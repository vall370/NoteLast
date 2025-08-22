import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Platform, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { RootState } from '../src/store';
import { authService } from '../src/services/authService';
import SidebarNavigation from '../src/components/SidebarNavigation';
import NotesScreen from '../src/screens/NotesScreen';
import TasksScreen from '../src/screens/TasksScreen';
import EventsScreen from '../src/screens/EventsScreen';
import FilesScreen from '../src/screens/FilesScreen';
import NotebooksScreen from '../src/screens/NotebooksScreen';
import TagsScreen from '../src/screens/TagsScreen';
import FavoritesScreen from '../src/screens/FavoritesScreen';
import TrashScreen from '../src/screens/TrashScreen';
import SharedWithMeScreen from '../src/screens/SharedWithMeScreen';
import SettingsScreen from '../src/screens/SettingsScreen';

const { width } = Dimensions.get('window');
const isLargeScreen = Platform.OS === 'web' && width >= 768;

export default function HomeScreen() {
  const router = useRouter();
  const [selectedView, setSelectedView] = useState('notes');
  const [isAuthenticated, setIsAuthenticated] = useState(authService.isAuthenticated());
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  useEffect(() => {
    // Wait for router to be ready before attempting navigation
    const checkAuthAndNavigate = () => {
      const authenticated = authService.isAuthenticated();
      setIsAuthenticated(authenticated);

      if (!authenticated && router.canGoBack !== undefined) {
        // Router is ready, safe to navigate
        router.replace('/auth/login');
      }
      setIsCheckingAuth(false);
    };

    // Add a small delay to ensure router is fully mounted
    const timer = setTimeout(checkAuthAndNavigate, 100);

    return () => clearTimeout(timer);
  }, [router]);

  // Show loading state while checking authentication
  if (isCheckingAuth || !isAuthenticated) {
    return null;
  }

  const handleNavigate = (viewId: string, params?: any) => {
    setSelectedView(viewId);
  };

  const renderMainContent = () => {
    switch (selectedView) {
      case 'notes':
        return <NotesScreen />;
      case 'tasks':
        return <TasksScreen />;
      case 'events':
        return <EventsScreen />;
      case 'files':
        return <FilesScreen />;
      case 'notebooks':
        return <NotebooksScreen />;
      case 'tags':
        return <TagsScreen />;
      case 'favorites':
        return <FavoritesScreen />;
      case 'trash':
        return <TrashScreen />;
      case 'shared':
        return <SharedWithMeScreen />;
      case 'settings':
        return <SettingsScreen />;
      default:
        return <NotesScreen />;
    }
  };

  if (isLargeScreen) {
    return (
      <View style={styles.webContainer}>
        <View style={styles.sidebar}>
          <SidebarNavigation onNavigate={handleNavigate} />
        </View>
        <View style={styles.content}>
          {renderMainContent()}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {renderMainContent()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  webContainer: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#fff',
  },
  sidebar: {
    width: 280,
    backgroundColor: '#fafafa',
    borderRightWidth: 1,
    borderRightColor: '#e0e0e0',
  },
  content: {
    flex: 1,
    backgroundColor: '#fff',
  },
});