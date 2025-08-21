import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { Platform, useWindowDimensions, View } from 'react-native';
import { MainTabParamList } from '../types';
import NotesScreen from '../screens/NotesScreen';
import TasksScreen from '../screens/TasksScreen';
import EventsScreen from '../screens/EventsScreen';
import FilesScreen from '../screens/FilesScreen';
import MoreScreen from '../screens/MoreScreen';
import SidebarNavigation from '../components/SidebarNavigation';
import WebContentArea from '../components/WebContentArea';

const Tab = createBottomTabNavigator<MainTabParamList>();

const MainTabNavigator: React.FC = () => {
  const { width } = useWindowDimensions();
  const isLargeScreen = Platform.OS === 'web' && width >= 768;

  // For large screens, use custom layout with sidebar
  if (isLargeScreen) {
    const [currentRoute, setCurrentRoute] = React.useState('notes');
    const [routeParams, setRouteParams] = React.useState<any>({});

    const handleNavigate = (route: string, params?: any) => {
      setCurrentRoute(route);
      setRouteParams(params || {});
    };

    return (
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ width: 280 }}>
          <SidebarNavigation onNavigate={handleNavigate} />
        </View>
        <View style={{ flex: 1 }}>
          <WebContentArea currentRoute={currentRoute} params={routeParams} />
        </View>
      </View>
    );
  }

  // For mobile screens, use bottom tab navigation
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap;

          if (route.name === 'Notes') {
            iconName = focused ? 'document-text' : 'document-text-outline';
          } else if (route.name === 'Tasks') {
            iconName = focused ? 'checkbox' : 'checkbox-outline';
          } else if (route.name === 'Events') {
            iconName = focused ? 'calendar' : 'calendar-outline';
          } else if (route.name === 'Files') {
            iconName = focused ? 'folder' : 'folder-outline';
          } else if (route.name === 'More') {
            iconName = focused ? 'menu' : 'menu-outline';
          } else {
            iconName = 'circle';
          }

          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: '#2e7d32',
        tabBarInactiveTintColor: 'gray',
        headerShown: false,
      })}
    >
      <Tab.Screen name="Notes" component={NotesScreen} />
      <Tab.Screen name="Tasks" component={TasksScreen} />
      <Tab.Screen name="Events" component={EventsScreen} />
      <Tab.Screen name="Files" component={FilesScreen} />
      <Tab.Screen name="More" component={MoreScreen} />
    </Tab.Navigator>
  );
};

export default MainTabNavigator;