import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { RootState, AppDispatch } from '../store';
import { loadEvents } from '../store/eventsSlice';
import { loadTasks } from '../store/tasksSlice';
import { Event, Task } from '../types';

const { width } = Dimensions.get('window');
const CELL_SIZE = (width - 60) / 7; // 7 days, accounting for padding

const CalendarScreen: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation();
  const { events } = useSelector((state: RootState) => state.events);
  const { tasks } = useSelector((state: RootState) => state.tasks);
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);

  useEffect(() => {
    dispatch(loadEvents());
    dispatch(loadTasks());
  }, [dispatch]);

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];
    
    // Previous month's trailing days
    for (let i = 0; i < startingDayOfWeek; i++) {
      const prevDate = new Date(year, month, -startingDayOfWeek + i + 1);
      days.push({ date: prevDate, isCurrentMonth: false });
    }
    
    // Current month's days
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({ date: new Date(year, month, i), isCurrentMonth: true });
    }
    
    // Next month's leading days to fill the grid
    const remainingCells = 42 - days.length; // 6 rows * 7 days
    for (let i = 1; i <= remainingCells; i++) {
      days.push({ date: new Date(year, month + 1, i), isCurrentMonth: false });
    }
    
    return days;
  };

  const getItemsForDate = (date: Date) => {
    const dateStr = date.toDateString();
    
    const dayEvents = events.filter(event => {
      if (event.isDeleted) return false;
      const eventDate = new Date(event.startDate).toDateString();
      return eventDate === dateStr;
    });
    
    const dayTasks = tasks.filter(task => {
      if (task.isDeleted || !task.dueDate) return false;
      const taskDate = new Date(task.dueDate).toDateString();
      return taskDate === dateStr;
    });
    
    return { events: dayEvents, tasks: dayTasks };
  };

  const navigateToPrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const navigateToNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const isToday = (date: Date) => {
    const today = new Date();
    return date.toDateString() === today.toDateString();
  };

  const isSelected = (date: Date) => {
    return selectedDate && date.toDateString() === selectedDate.toDateString();
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const days = getDaysInMonth(currentDate);
  const selectedDateItems = selectedDate ? getItemsForDate(selectedDate) : { events: [], tasks: [] };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>Calendar</Text>
          <Text style={styles.monthYear}>
            {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.navButton} onPress={navigateToPrevMonth}>
            <Ionicons name="chevron-back" size={24} color="#2e7d32" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.navButton} onPress={navigateToNextMonth}>
            <Ionicons name="chevron-forward" size={24} color="#2e7d32" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => navigation.navigate('EventEditor' as never, {} as never)}
          >
            <Ionicons name="add" size={24} color="white" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Calendar Grid */}
        <View style={styles.calendar}>
          {/* Week day headers */}
          <View style={styles.weekHeader}>
            {weekDays.map((day) => (
              <View key={day} style={styles.weekDayCell}>
                <Text style={styles.weekDayText}>{day}</Text>
              </View>
            ))}
          </View>

          {/* Calendar days */}
          <View style={styles.daysGrid}>
            {days.map(({ date, isCurrentMonth }, index) => {
              const { events: dayEvents, tasks: dayTasks } = getItemsForDate(date);
              const hasItems = dayEvents.length > 0 || dayTasks.length > 0;
              
              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.dayCell,
                    !isCurrentMonth && styles.otherMonthDay,
                    isToday(date) && styles.todayCell,
                    isSelected(date) && styles.selectedCell,
                  ]}
                  onPress={() => setSelectedDate(date)}
                >
                  <Text style={[
                    styles.dayText,
                    !isCurrentMonth && styles.otherMonthText,
                    isToday(date) && styles.todayText,
                    isSelected(date) && styles.selectedText,
                  ]}>
                    {date.getDate()}
                  </Text>
                  {hasItems && (
                    <View style={styles.itemIndicators}>
                      {dayEvents.length > 0 && (
                        <View style={[styles.indicator, { backgroundColor: '#2e7d32' }]} />
                      )}
                      {dayTasks.length > 0 && (
                        <View style={[styles.indicator, { backgroundColor: '#ff9800' }]} />
                      )}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Selected Date Details */}
        {selectedDate && (
          <View style={styles.selectedDateSection}>
            <Text style={styles.selectedDateTitle}>
              {selectedDate.toLocaleDateString('en-US', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}
            </Text>

            {/* Events for selected date */}
            {selectedDateItems.events.length > 0 && (
              <View style={styles.itemsSection}>
                <Text style={styles.itemsSectionTitle}>Events</Text>
                {selectedDateItems.events.map((event) => (
                  <TouchableOpacity
                    key={event.id}
                    style={styles.itemCard}
                    onPress={() => navigation.navigate('EventEditor' as never, { eventId: event.id } as never)}
                  >
                    <View style={[styles.itemColorBar, { backgroundColor: event.color }]} />
                    <View style={styles.itemContent}>
                      <Text style={styles.itemTitle}>{event.title}</Text>
                      <View style={styles.itemMeta}>
                        <Ionicons name="time-outline" size={14} color="#666" />
                        <Text style={styles.itemTime}>
                          {event.isAllDay ? 'All Day' : new Date(event.startDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </Text>
                      </View>
                      {event.location && (
                        <View style={styles.itemMeta}>
                          <Ionicons name="location-outline" size={14} color="#666" />
                          <Text style={styles.itemLocation}>{event.location}</Text>
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Tasks for selected date */}
            {selectedDateItems.tasks.length > 0 && (
              <View style={styles.itemsSection}>
                <Text style={styles.itemsSectionTitle}>Tasks Due</Text>
                {selectedDateItems.tasks.map((task) => (
                  <TouchableOpacity
                    key={task.id}
                    style={styles.itemCard}
                    onPress={() => navigation.navigate('TaskEditor' as never, { taskId: task.id } as never)}
                  >
                    <View style={[styles.itemColorBar, { backgroundColor: '#ff9800' }]} />
                    <View style={styles.itemContent}>
                      <Text style={[styles.itemTitle, task.completed && styles.completedTask]}>
                        {task.title}
                      </Text>
                      <View style={styles.itemMeta}>
                        <Ionicons 
                          name={task.completed ? 'checkbox' : 'square-outline'} 
                          size={14} 
                          color={task.completed ? '#2e7d32' : '#666'} 
                        />
                        <Text style={styles.itemPriority}>
                          {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} Priority
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {selectedDateItems.events.length === 0 && selectedDateItems.tasks.length === 0 && (
              <View style={styles.noItemsContainer}>
                <Ionicons name="calendar-outline" size={32} color="#ccc" />
                <Text style={styles.noItemsText}>No events or tasks for this date</Text>
                <TouchableOpacity
                  style={styles.createButton}
                  onPress={() => navigation.navigate('EventEditor' as never, {} as never)}
                >
                  <Text style={styles.createButtonText}>Create Event</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </ScrollView>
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
  headerLeft: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2e7d32',
  },
  monthYear: {
    fontSize: 16,
    color: '#666',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  navButton: {
    padding: 8,
    marginHorizontal: 4,
  },
  addButton: {
    backgroundColor: '#2e7d32',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  content: {
    flex: 1,
  },
  calendar: {
    backgroundColor: 'white',
    margin: 15,
    borderRadius: 8,
    padding: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  weekHeader: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  weekDayCell: {
    width: CELL_SIZE,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekDayText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 4,
    position: 'relative',
  },
  otherMonthDay: {
    opacity: 0.3,
  },
  todayCell: {
    backgroundColor: '#e8f5e8',
  },
  selectedCell: {
    backgroundColor: '#2e7d32',
  },
  dayText: {
    fontSize: 16,
    color: '#333',
  },
  otherMonthText: {
    color: '#999',
  },
  todayText: {
    color: '#2e7d32',
    fontWeight: 'bold',
  },
  selectedText: {
    color: 'white',
    fontWeight: 'bold',
  },
  itemIndicators: {
    position: 'absolute',
    bottom: 4,
    flexDirection: 'row',
  },
  indicator: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginHorizontal: 1,
  },
  selectedDateSection: {
    backgroundColor: 'white',
    margin: 15,
    marginTop: 0,
    borderRadius: 8,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  selectedDateTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  itemsSection: {
    marginBottom: 20,
  },
  itemsSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2e7d32',
    marginBottom: 10,
  },
  itemCard: {
    flexDirection: 'row',
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
    marginBottom: 8,
    overflow: 'hidden',
  },
  itemColorBar: {
    width: 4,
  },
  itemContent: {
    flex: 1,
    padding: 12,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    marginBottom: 4,
  },
  completedTask: {
    textDecorationLine: 'line-through',
    color: '#999',
  },
  itemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  itemTime: {
    fontSize: 12,
    color: '#666',
    marginLeft: 4,
  },
  itemLocation: {
    fontSize: 12,
    color: '#666',
    marginLeft: 4,
  },
  itemPriority: {
    fontSize: 12,
    color: '#666',
    marginLeft: 4,
  },
  noItemsContainer: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  noItemsText: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
    marginBottom: 16,
  },
  createButton: {
    backgroundColor: '#2e7d32',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  createButtonText: {
    color: 'white',
    fontWeight: '500',
    fontSize: 14,
  },
});

export default CalendarScreen;