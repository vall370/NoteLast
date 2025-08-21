import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import MainTabNavigator from './MainTabNavigator';
import NoteEditorScreen from '../screens/NoteEditorScreen';
import NotebookManagerScreen from '../screens/NotebookManagerScreen';
import TagManagerScreen from '../screens/TagManagerScreen';
import SettingsScreen from '../screens/SettingsScreen';
import TaskEditorScreen from '../screens/TaskEditorScreen';
import EventEditorScreen from '../screens/EventEditorScreen';
import CalendarScreen from '../screens/CalendarScreen';
import SharedWithMeScreen from '../screens/SharedWithMeScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

const RootNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: '#2e7d32',
        },
        headerTintColor: '#fff',
        headerTitleStyle: {
          fontWeight: 'bold',
        },
      }}
    >
      <Stack.Screen
        name="MainTabs"
        component={MainTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="NoteEditor"
        component={NoteEditorScreen}
        options={{ title: 'Edit Note' }}
      />
      <Stack.Screen
        name="NotebookManager"
        component={NotebookManagerScreen}
        options={{ title: 'Manage Notebooks' }}
      />
      <Stack.Screen
        name="TagManager"
        component={TagManagerScreen}
        options={{ title: 'Manage Tags' }}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: 'Settings' }}
      />
      <Stack.Screen
        name="TaskEditor"
        component={TaskEditorScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="EventEditor"
        component={EventEditorScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Calendar"
        component={CalendarScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="SharedWithMe"
        component={SharedWithMeScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
};

export default RootNavigator;