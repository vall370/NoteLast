import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { Event } from '../types';
import { StorageService } from '../services/storage';

interface EventsState {
  events: Event[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
}

const initialState: EventsState = {
  events: [],
  loading: false,
  error: null,
  searchQuery: '',
};

export const loadEvents = createAsyncThunk('events/load', async () => {
  return await StorageService.getEvents();
});

export const saveEvent = createAsyncThunk('events/save', async (event: Event, { getState }) => {
  const state = getState() as { events: EventsState };
  const updatedEvents = state.events.events.some(e => e.id === event.id)
    ? state.events.events.map(e => e.id === event.id ? event : e)
    : [...state.events.events, event];
  
  await StorageService.saveEvents(updatedEvents);
  return event;
});

export const deleteEvent = createAsyncThunk('events/delete', async (eventId: string, { getState }) => {
  const state = getState() as { events: EventsState };
  const updatedEvents = state.events.events.map(e => 
    e.id === eventId 
      ? { ...e, isDeleted: true, deletedAt: new Date(), updatedAt: new Date() }
      : e
  );
  await StorageService.saveEvents(updatedEvents);
  return eventId;
});

export const permanentlyDeleteEvent = createAsyncThunk('events/permanentlyDelete', async (eventId: string, { getState }) => {
  const state = getState() as { events: EventsState };
  const updatedEvents = state.events.events.filter(e => e.id !== eventId);
  await StorageService.saveEvents(updatedEvents);
  return eventId;
});

export const restoreEvent = createAsyncThunk('events/restore', async (eventId: string, { getState }) => {
  const state = getState() as { events: EventsState };
  const updatedEvents = state.events.events.map(e => 
    e.id === eventId 
      ? { ...e, isDeleted: false, deletedAt: undefined, updatedAt: new Date() }
      : e
  );
  await StorageService.saveEvents(updatedEvents);
  return eventId;
});

const eventsSlice = createSlice({
  name: 'events',
  initialState,
  reducers: {
    setSearchQuery: (state, action: PayloadAction<string>) => {
      state.searchQuery = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadEvents.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadEvents.fulfilled, (state, action) => {
        state.loading = false;
        state.events = action.payload;
      })
      .addCase(loadEvents.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to load events';
      })
      .addCase(saveEvent.fulfilled, (state, action) => {
        const existingIndex = state.events.findIndex(e => e.id === action.payload.id);
        if (existingIndex >= 0) {
          state.events[existingIndex] = action.payload;
        } else {
          state.events.push(action.payload);
        }
      })
      .addCase(deleteEvent.fulfilled, (state, action) => {
        const event = state.events.find(e => e.id === action.payload);
        if (event) {
          event.isDeleted = true;
          event.deletedAt = new Date();
          event.updatedAt = new Date();
        }
      })
      .addCase(permanentlyDeleteEvent.fulfilled, (state, action) => {
        state.events = state.events.filter(e => e.id !== action.payload);
      })
      .addCase(restoreEvent.fulfilled, (state, action) => {
        const event = state.events.find(e => e.id === action.payload);
        if (event) {
          event.isDeleted = false;
          event.deletedAt = undefined;
          event.updatedAt = new Date();
        }
      });
  },
});

export const { setSearchQuery } = eventsSlice.actions;
export default eventsSlice.reducer;