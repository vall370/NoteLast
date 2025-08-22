import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { RootState, AppDispatch } from '../store';
import { loadEvents, deleteEvent } from '../store/eventsSlice';
import { Event } from '../types';

const EventsScreen: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation();
  const { events, loading } = useSelector((state: RootState) => state.events);
  const [filter, setFilter] = useState<'upcoming' | 'all' | 'past'>('upcoming');

  useEffect(() => {
    dispatch(loadEvents());
  }, [dispatch]);

  const now = new Date();
  const filteredEvents = events.filter(event => {
    if (event.isDeleted) return false;
    
    const eventDate = new Date(event.startDate);
    if (filter === 'upcoming') return eventDate >= now;
    if (filter === 'past') return eventDate < now;
    return true;
  }).sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());

  const handleDeleteEvent = (eventId: string, title: string) => {
    Alert.alert(
      'Delete Event',
      `Are you sure you want to delete "${title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => dispatch(deleteEvent(eventId)),
        },
      ]
    );
  };

  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  };

  const formatTime = (date: Date) => {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  };

  const renderEventItem = ({ item }: { item: Event }) => {
    const eventDate = new Date(item.startDate);
    const isPast = eventDate < now;
    
    return (
      <TouchableOpacity
        style={[styles.eventItem, isPast && styles.pastEvent]}
        onPress={() => navigation.navigate('EventEditor' as never, { eventId: item.id } as never)}
      >
        <View style={styles.dateContainer}>
          <Text style={[styles.dayText, isPast && styles.pastText]}>
            {eventDate.getDate()}
          </Text>
          <Text style={[styles.monthText, isPast && styles.pastText]}>
            {eventDate.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}
          </Text>
        </View>

        <View style={styles.eventContent}>
          <Text style={[styles.eventTitle, isPast && styles.pastText]}>
            {item.title}
          </Text>
          
          {item.description && (
            <Text style={[styles.eventDescription, isPast && styles.pastText]}>
              {item.description}
            </Text>
          )}

          <View style={styles.eventMeta}>
            <View style={styles.timeContainer}>
              <Ionicons name="time-outline" size={14} color={isPast ? '#999' : '#666'} />
              <Text style={[styles.timeText, isPast && styles.pastText]}>
                {item.isAllDay ? 'All Day' : formatTime(eventDate)}
                {item.endDate && !item.isAllDay && ` - ${formatTime(new Date(item.endDate))}`}
              </Text>
            </View>

            {item.location && (
              <View style={styles.locationContainer}>
                <Ionicons name="location-outline" size={14} color={isPast ? '#999' : '#666'} />
                <Text style={[styles.locationText, isPast && styles.pastText]}>
                  {item.location}
                </Text>
              </View>
            )}
          </View>

          {item.tags.length > 0 && (
            <View style={styles.tagsContainer}>
              {item.tags.map((tag, index) => (
                <View key={index} style={styles.tag}>
                  <Text style={styles.tagText}>{tag}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={styles.actionContainer}>
          <View style={[styles.colorIndicator, { backgroundColor: item.color }]} />
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={() => handleDeleteEvent(item.id, item.title)}
          >
            <Ionicons name="trash-outline" size={20} color="#f44336" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Events</Text>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => navigation.navigate('EventEditor' as never, {} as never)}
        >
          <Ionicons name="add" size={24} color="white" />
        </TouchableOpacity>
      </View>

      <View style={styles.filterContainer}>
        {['upcoming', 'all', 'past'].map((filterType) => (
          <TouchableOpacity
            key={filterType}
            style={[
              styles.filterButton,
              filter === filterType && styles.activeFilterButton
            ]}
            onPress={() => setFilter(filterType as any)}
          >
            <Text style={[
              styles.filterText,
              filter === filterType && styles.activeFilterText
            ]}>
              {filterType.charAt(0).toUpperCase() + filterType.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <Text>Loading events...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredEvents}
          renderItem={renderEventItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="calendar-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No events found</Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2e7d32',
  },
  addButton: {
    backgroundColor: '#2e7d32',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterContainer: {
    flexDirection: 'row',
    padding: 15,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
    backgroundColor: '#f0f0f0',
  },
  activeFilterButton: {
    backgroundColor: '#2e7d32',
  },
  filterText: {
    color: '#757575',
    fontWeight: '500',
  },
  activeFilterText: {
    color: 'white',
  },
  list: {
    padding: 15,
  },
  eventItem: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  pastEvent: {
    opacity: 0.7,
  },
  dateContainer: {
    width: 50,
    alignItems: 'center',
    marginRight: 15,
  },
  dayText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2e7d32',
  },
  monthText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#2e7d32',
  },
  pastText: {
    color: '#999',
  },
  eventContent: {
    flex: 1,
  },
  eventTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    marginBottom: 4,
  },
  eventDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  eventMeta: {
    marginBottom: 8,
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  timeText: {
    fontSize: 12,
    color: '#666',
    marginLeft: 4,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationText: {
    fontSize: 12,
    color: '#666',
    marginLeft: 4,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tag: {
    backgroundColor: '#e8f5e8',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    marginRight: 6,
    marginBottom: 4,
  },
  tagText: {
    fontSize: 10,
    color: '#2e7d32',
    fontWeight: '500',
  },
  actionContainer: {
    alignItems: 'center',
    marginLeft: 10,
  },
  colorIndicator: {
    width: 4,
    height: 40,
    borderRadius: 2,
    marginBottom: 10,
  },
  deleteButton: {
    padding: 5,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 50,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    marginTop: 10,
  },
});

export default EventsScreen;