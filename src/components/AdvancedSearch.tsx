import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Notebook } from '../types';

interface SearchFilters {
  query: string;
  notebookId?: string;
  tags: string[];
  dateRange: 'any' | 'today' | 'week' | 'month' | 'year';
  hasFavorites: boolean;
  hasAttachments: boolean;
}

interface AdvancedSearchProps {
  visible: boolean;
  onClose: () => void;
  onSearch: (filters: SearchFilters) => void;
  notebooks: Notebook[];
  allTags: string[];
}

const AdvancedSearch: React.FC<AdvancedSearchProps> = ({
  visible,
  onClose,
  onSearch,
  notebooks,
  allTags,
}) => {
  const [filters, setFilters] = useState<SearchFilters>({
    query: '',
    tags: [],
    dateRange: 'any',
    hasFavorites: false,
    hasAttachments: false,
  });

  const handleSearch = () => {
    onSearch(filters);
    onClose();
  };

  const handleReset = () => {
    setFilters({
      query: '',
      tags: [],
      dateRange: 'any',
      hasFavorites: false,
      hasAttachments: false,
    });
  };

  const toggleTag = (tag: string) => {
    setFilters(prev => ({
      ...prev,
      tags: prev.tags.includes(tag)
        ? prev.tags.filter(t => t !== tag)
        : [...prev.tags, tag],
    }));
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose}>
            <Ionicons name="close" size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.title}>Advanced Search</Text>
          <TouchableOpacity onPress={handleReset}>
            <Text style={styles.resetText}>Reset</Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Search Query */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Search Terms</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Enter search terms..."
              value={filters.query}
              onChangeText={(text) => setFilters(prev => ({ ...prev, query: text }))}
            />
          </View>

          {/* Notebook Filter */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notebook</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <TouchableOpacity
                style={[
                  styles.filterButton,
                  !filters.notebookId && styles.activeFilterButton
                ]}
                onPress={() => setFilters(prev => ({ ...prev, notebookId: undefined }))}
              >
                <Text style={[
                  styles.filterButtonText,
                  !filters.notebookId && styles.activeFilterButtonText
                ]}>
                  All Notebooks
                </Text>
              </TouchableOpacity>
              {notebooks.map((notebook) => (
                <TouchableOpacity
                  key={notebook.id}
                  style={[
                    styles.filterButton,
                    filters.notebookId === notebook.id && styles.activeFilterButton
                  ]}
                  onPress={() => setFilters(prev => ({ ...prev, notebookId: notebook.id }))}
                >
                  <Text style={[
                    styles.filterButtonText,
                    filters.notebookId === notebook.id && styles.activeFilterButtonText
                  ]}>
                    {notebook.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Tags Filter */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Tags</Text>
            <View style={styles.tagsContainer}>
              {allTags.map((tag) => (
                <TouchableOpacity
                  key={tag}
                  style={[
                    styles.tagButton,
                    filters.tags.includes(tag) && styles.activeTagButton
                  ]}
                  onPress={() => toggleTag(tag)}
                >
                  <Text style={[
                    styles.tagButtonText,
                    filters.tags.includes(tag) && styles.activeTagButtonText
                  ]}>
                    #{tag}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Date Range Filter */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Date Range</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {(['any', 'today', 'week', 'month', 'year'] as const).map((range) => (
                <TouchableOpacity
                  key={range}
                  style={[
                    styles.filterButton,
                    filters.dateRange === range && styles.activeFilterButton
                  ]}
                  onPress={() => setFilters(prev => ({ ...prev, dateRange: range }))}
                >
                  <Text style={[
                    styles.filterButtonText,
                    filters.dateRange === range && styles.activeFilterButtonText
                  ]}>
                    {range.charAt(0).toUpperCase() + range.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Additional Filters */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Additional Filters</Text>
            
            <TouchableOpacity
              style={styles.checkboxRow}
              onPress={() => setFilters(prev => ({ ...prev, hasFavorites: !prev.hasFavorites }))}
            >
              <Ionicons
                name={filters.hasFavorites ? 'checkbox' : 'checkbox-outline'}
                size={20}
                color={filters.hasFavorites ? '#2e7d32' : '#666'}
              />
              <Text style={styles.checkboxLabel}>Favorites only</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.checkboxRow}
              onPress={() => setFilters(prev => ({ ...prev, hasAttachments: !prev.hasAttachments }))}
            >
              <Ionicons
                name={filters.hasAttachments ? 'checkbox' : 'checkbox-outline'}
                size={20}
                color={filters.hasAttachments ? '#2e7d32' : '#666'}
              />
              <Text style={styles.checkboxLabel}>Has attachments</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* Search Button */}
        <View style={styles.footer}>
          <TouchableOpacity style={styles.searchButton} onPress={handleSearch}>
            <Ionicons name="search" size={20} color="#fff" />
            <Text style={styles.searchButtonText}>Search</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  resetText: {
    color: '#2e7d32',
    fontSize: 16,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#333',
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  activeFilterButton: {
    backgroundColor: '#2e7d32',
    borderColor: '#2e7d32',
  },
  filterButtonText: {
    color: '#666',
    fontSize: 14,
  },
  activeFilterButtonText: {
    color: '#fff',
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tagButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#e3f2fd',
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1976d2',
  },
  activeTagButton: {
    backgroundColor: '#1976d2',
  },
  tagButtonText: {
    color: '#1976d2',
    fontSize: 12,
  },
  activeTagButtonText: {
    color: '#fff',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  checkboxLabel: {
    marginLeft: 12,
    fontSize: 16,
    color: '#333',
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  searchButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2e7d32',
    paddingVertical: 12,
    borderRadius: 8,
  },
  searchButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
});

export default AdvancedSearch;