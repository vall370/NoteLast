import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import NotesScreen from '../screens/NotesScreen';
import TasksScreen from '../screens/TasksScreen';
import EventsScreen from '../screens/EventsScreen';
import FilesScreen from '../screens/FilesScreen';
import NotebooksScreen from '../screens/NotebooksScreen';
import TagsScreen from '../screens/TagsScreen';
import FavoritesScreen from '../screens/FavoritesScreen';
import TrashScreen from '../screens/TrashScreen';
import CalendarScreen from '../screens/CalendarScreen';
import SharedWithMeScreen from '../screens/SharedWithMeScreen';
import MoreScreen from '../screens/MoreScreen';

interface WebContentAreaProps {
  currentRoute: string;
  params?: any;
}

const WebContentArea: React.FC<WebContentAreaProps> = ({ currentRoute, params }) => {
  const renderContent = () => {
    switch (currentRoute) {
      case 'notes':
      case 'Notes':
        return <NotesScreen />;
      case 'tasks':
      case 'Tasks':
        return <TasksScreen />;
      case 'events':
      case 'Events':
        return <EventsScreen />;
      case 'files':
      case 'Files':
        return <FilesScreen />;
      case 'notebooks':
      case 'Notebooks':
        return <NotebooksScreen />;
      case 'tags':
      case 'Tags':
        return <TagsScreen />;
      case 'favorites':
      case 'Favorites':
        return <FavoritesScreen />;
      case 'trash':
      case 'Trash':
        return <TrashScreen />;
      case 'Calendar':
        return <CalendarScreen />;
      case 'SharedWithMe':
        return <SharedWithMeScreen />;
      default:
        return <NotesScreen />; // Default to notes
    }
  };

  return (
    <View style={styles.container}>
      {renderContent()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
});

export default WebContentArea;