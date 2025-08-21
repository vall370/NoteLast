import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { loadShortcuts } from '../store/shortcutsSlice';
import { NavigationItem, Shortcut } from '../types';

interface SidebarNavigationProps {
  onNavigate?: (route: string, params?: any) => void;
}

const SidebarNavigation: React.FC<SidebarNavigationProps> = ({ onNavigate }) => {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation();
  const route = useRoute();
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['main', 'organize']));
  
  // Get counts from Redux store
  const { notes } = useSelector((state: RootState) => state.notes);
  const { notebooks } = useSelector((state: RootState) => state.notebooks);
  const { tasks } = useSelector((state: RootState) => state.tasks);
  const { events } = useSelector((state: RootState) => state.events);
  const { files } = useSelector((state: RootState) => state.files);
  const { shortcuts } = useSelector((state: RootState) => state.shortcuts);

  useEffect(() => {
    dispatch(loadShortcuts());
  }, [dispatch]);

  const navigationItems: NavigationItem[] = [
    {
      id: 'shortcuts',
      name: 'Shortcuts',
      icon: 'star',
      type: 'section',
      children: shortcuts.map(shortcut => ({
        id: shortcut.id,
        name: shortcut.name,
        icon: shortcut.icon,
        type: 'shortcut',
        route: getRouteForShortcut(shortcut),
        params: getParamsForShortcut(shortcut),
      })),
    },
    {
      id: 'main',
      name: 'Main',
      icon: '',
      type: 'section',
      children: [
        {
          id: 'notes',
          name: 'Notes',
          icon: 'document-text',
          type: 'item',
          route: 'MainTabs',
          count: notes.filter(n => !n.isDeleted).length,
        },
        {
          id: 'tasks',
          name: 'Tasks',
          icon: 'checkbox',
          type: 'item',
          route: 'MainTabs',
          count: tasks.filter(t => !t.isDeleted && !t.completed).length,
        },
        {
          id: 'events',
          name: 'Events',
          icon: 'calendar',
          type: 'item',
          route: 'Calendar',
          count: events.filter(e => !e.isDeleted && new Date(e.startDate) >= new Date()).length,
        },
        {
          id: 'files',
          name: 'Files',
          icon: 'folder',
          type: 'item',
          route: 'MainTabs',
          count: files.filter(f => !f.isDeleted).length,
        },
        {
          id: 'forms',
          name: 'Forms',
          icon: 'list',
          type: 'item',
          route: 'MainTabs',
        },
      ],
    },
    {
      id: 'organize',
      name: 'Organize',
      icon: '',
      type: 'section',
      children: [
        {
          id: 'notebooks',
          name: 'Notebooks',
          icon: 'library',
          type: 'item',
          route: 'MainTabs',
          count: notebooks.filter(n => !n.isDeleted).length,
        },
        {
          id: 'tags',
          name: 'Tags',
          icon: 'pricetag',
          type: 'item',
          route: 'MainTabs',
        },
        {
          id: 'favorites',
          name: 'Favorites',
          icon: 'heart',
          type: 'item',
          route: 'MainTabs',
        },
        {
          id: 'projects',
          name: 'Project Zones',
          icon: 'briefcase',
          type: 'item',
          route: 'MainTabs',
        },
      ],
    },
    {
      id: 'collaborate',
      name: 'Collaborate',
      icon: '',
      type: 'section',
      children: [
        {
          id: 'shared',
          name: 'Shared with me',
          icon: 'people',
          type: 'item',
          route: 'SharedWithMe',
        },
        {
          id: 'public',
          name: 'Public gallery',
          icon: 'globe',
          type: 'item',
          route: 'MainTabs',
        },
      ],
    },
    {
      id: 'other',
      name: 'Other',
      icon: '',
      type: 'section',
      children: [
        {
          id: 'trash',
          name: 'Trash',
          icon: 'trash',
          type: 'item',
          route: 'MainTabs',
        },
        {
          id: 'settings',
          name: 'Settings',
          icon: 'settings',
          type: 'item',
          route: 'Settings',
        },
      ],
    },
  ];

  function getRouteForShortcut(shortcut: Shortcut): any {
    switch (shortcut.type) {
      case 'note':
        return 'NoteEditor';
      case 'notebook':
        return 'MainTabs';
      case 'task':
        return 'TaskEditor';
      case 'event':
        return 'EventEditor';
      case 'tag':
        return 'TagViewer';
      default:
        return 'MainTabs';
    }
  }

  function getParamsForShortcut(shortcut: Shortcut) {
    switch (shortcut.type) {
      case 'note':
        return { noteId: shortcut.targetId };
      case 'task':
        return { taskId: shortcut.targetId };
      case 'event':
        return { eventId: shortcut.targetId };
      case 'tag':
        return { tagName: shortcut.targetId };
      default:
        return {};
    }
  }

  const toggleSection = (sectionId: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(sectionId)) {
      newExpanded.delete(sectionId);
    } else {
      newExpanded.add(sectionId);
    }
    setExpandedSections(newExpanded);
  };

  const handleNavigate = (item: NavigationItem) => {
    if (onNavigate) {
      // For web sidebar navigation, use internal routing
      onNavigate(item.id, item.params);
    } else if (item.route) {
      // For mobile navigation, use React Navigation
      navigation.navigate(item.route as never, item.params as never);
    }
  };

  const isCurrentRoute = (routeName?: string) => {
    return route.name === routeName;
  };

  const renderNavigationItem = (item: NavigationItem, depth = 0) => {
    if (item.type === 'section') {
      const isExpanded = expandedSections.has(item.id);
      
      return (
        <View key={item.id} style={styles.section}>
          {item.name && (
            <TouchableOpacity
              style={styles.sectionHeader}
              onPress={() => toggleSection(item.id)}
            >
              <Text style={styles.sectionTitle}>{item.name}</Text>
              <Ionicons
                name={isExpanded ? 'chevron-down' : 'chevron-forward'}
                size={16}
                color="#999"
              />
            </TouchableOpacity>
          )}
          {isExpanded && item.children && (
            <View style={styles.sectionContent}>
              {item.children.map(child => renderNavigationItem(child, depth + 1))}
            </View>
          )}
        </View>
      );
    }

    const isActive = isCurrentRoute(item.route);
    
    return (
      <TouchableOpacity
        key={item.id}
        style={[
          styles.navItem,
          isActive && styles.activeNavItem,
          { marginLeft: depth * 16 }
        ]}
        onPress={() => handleNavigate(item)}
      >
        <View style={styles.navItemContent}>
          <Ionicons
            name={item.icon as any}
            size={20}
            color={isActive ? '#2e7d32' : '#666'}
          />
          <Text style={[
            styles.navItemText,
            isActive && styles.activeNavItemText
          ]}>
            {item.name}
          </Text>
          {item.count !== undefined && item.count > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countText}>
                {item.count > 99 ? '99+' : item.count.toString()}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>EvernoteClone</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => navigation.navigate('NoteEditor' as never, {} as never)}
        >
          <Ionicons name="add" size={20} color="white" />
        </TouchableOpacity>
      </View>
      
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {navigationItems.map(item => renderNavigationItem(item))}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.footerItem}>
          <Ionicons name="help-circle-outline" size={18} color="#999" />
          <Text style={styles.footerText}>Help</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fafafa',
    borderRightWidth: Platform.OS === 'web' ? 1 : 0,
    borderRightColor: '#e0e0e0',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2e7d32',
  },
  addButton: {
    backgroundColor: '#2e7d32',
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    paddingTop: 8,
  },
  section: {
    marginBottom: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionContent: {
    paddingTop: 4,
  },
  navItem: {
    marginHorizontal: 12,
    borderRadius: 8,
    marginBottom: 2,
  },
  activeNavItem: {
    backgroundColor: '#e8f5e8',
  },
  navItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  navItemText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 12,
    flex: 1,
  },
  activeNavItemText: {
    color: '#2e7d32',
    fontWeight: '500',
  },
  countBadge: {
    backgroundColor: '#ff4444',
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  countText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  footerItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 14,
    color: '#999',
    marginLeft: 8,
  },
});

export default SidebarNavigation;