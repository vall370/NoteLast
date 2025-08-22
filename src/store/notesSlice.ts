import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { Note } from '../types';
import { notesApiService, CreateNoteRequest, UpdateNoteRequest, NotesListQuery } from '../services/notesApiService';
import { StorageService } from '../services/storage';

interface NotesState {
  notes: Note[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  } | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncAt: Date | null;
}

const initialState: NotesState = {
  notes: [],
  loading: false,
  error: null,
  searchQuery: '',
  pagination: null,
  syncStatus: 'idle',
  lastSyncAt: null,
};

export const loadNotes = createAsyncThunk(
  'notes/load',
  async (query: NotesListQuery = {}, { rejectWithValue }) => {
    try {
      // First try to load from API
      const response = await notesApiService.getNotes(query);
      
      // Cache notes locally for offline access
      await StorageService.saveNotes(response.notes);
      
      return {
        notes: response.notes,
        pagination: response.pagination
      };
    } catch (error: any) {
      // Fallback to local storage if API fails
      console.warn('API failed, loading from local storage:', error);
      try {
        const localNotes = await StorageService.getNotes();
        return {
          notes: localNotes,
          pagination: null
        };
      } catch (localError) {
        return rejectWithValue(error.message || 'Failed to load notes');
      }
    }
  }
);

export const createNote = createAsyncThunk(
  'notes/create',
  async (noteData: CreateNoteRequest, { rejectWithValue }) => {
    try {
      const note = await notesApiService.createNote(noteData);
      
      // Update local storage
      const localNotes = await StorageService.getNotes();
      const updatedNotes = [...localNotes, note];
      await StorageService.saveNotes(updatedNotes);
      
      return note;
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to create note');
    }
  }
);

export const updateNote = createAsyncThunk(
  'notes/update',
  async ({ id, data }: { id: string; data: UpdateNoteRequest }, { rejectWithValue }) => {
    try {
      const note = await notesApiService.updateNote(id, data);
      
      // Update local storage
      const localNotes = await StorageService.getNotes();
      const updatedNotes = localNotes.map(n => n.id === id ? note : n);
      await StorageService.saveNotes(updatedNotes);
      
      return note;
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to update note');
    }
  }
);

// Legacy support - will be deprecated
export const saveNote = createAsyncThunk(
  'notes/save', 
  async (note: Note, { dispatch, rejectWithValue }) => {
    try {
      if (note.id && note.createdAt) {
        // Existing note - update
        const { title, content, notebookId, tags, isPinned, isFavorite, isArchived } = note;
        return await dispatch(updateNote({ 
          id: note.id, 
          data: { title, content, notebookId, tags, isPinned, isFavorite, isArchived }
        })).unwrap();
      } else {
        // New note - create
        const { title, content, notebookId, tags, isPinned, isFavorite } = note;
        return await dispatch(createNote({ title, content, notebookId, tags, isPinned, isFavorite })).unwrap();
      }
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to save note');
    }
  }
);

export const deleteNote = createAsyncThunk(
  'notes/delete',
  async (noteId: string, { rejectWithValue }) => {
    try {
      await notesApiService.deleteNote(noteId);
      
      // Update local storage
      const localNotes = await StorageService.getNotes();
      const updatedNotes = localNotes.map(n => 
        n.id === noteId 
          ? { ...n, isDeleted: true, deletedAt: new Date(), updatedAt: new Date() }
          : n
      );
      await StorageService.saveNotes(updatedNotes);
      
      return noteId;
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to delete note');
    }
  }
);

export const permanentlyDeleteNote = createAsyncThunk('notes/permanentlyDelete', async (noteId: string, { getState }) => {
  const state = getState() as { notes: NotesState };
  const updatedNotes = state.notes.notes.filter(n => n.id !== noteId);
  await StorageService.saveNotes(updatedNotes);
  return noteId;
});

export const restoreNote = createAsyncThunk(
  'notes/restore',
  async (noteId: string, { rejectWithValue }) => {
    try {
      const note = await notesApiService.restoreNote(noteId);
      
      // Update local storage
      const localNotes = await StorageService.getNotes();
      const updatedNotes = localNotes.map(n => n.id === noteId ? note : n);
      await StorageService.saveNotes(updatedNotes);
      
      return note;
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to restore note');
    }
  }
);

export const emptyTrash = createAsyncThunk(
  'notes/emptyTrash',
  async (_, { getState, rejectWithValue }) => {
    try {
      const state = getState() as { notes: NotesState };
      const deletedNoteIds = state.notes.notes
        .filter(n => n.isDeleted)
        .map(n => n.id);
      
      if (deletedNoteIds.length > 0) {
        await notesApiService.bulkAction({
          noteIds: deletedNoteIds,
          action: 'delete'
        });
      }
      
      // Update local storage
      const updatedNotes = state.notes.notes.filter(n => !n.isDeleted);
      await StorageService.saveNotes(updatedNotes);
      
      return deletedNoteIds;
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to empty trash');
    }
  }
);

// New async thunks for additional functionality
export const searchNotes = createAsyncThunk(
  'notes/search',
  async ({ query, options }: { query: string; options?: any }, { rejectWithValue }) => {
    try {
      return await notesApiService.searchNotes(query, options);
    } catch (error: any) {
      return rejectWithValue(error.message || 'Search failed');
    }
  }
);

export const toggleNoteFavorite = createAsyncThunk(
  'notes/toggleFavorite',
  async (noteId: string, { rejectWithValue }) => {
    try {
      const note = await notesApiService.toggleFavorite(noteId);
      
      // Update local storage
      const localNotes = await StorageService.getNotes();
      const updatedNotes = localNotes.map(n => n.id === noteId ? note : n);
      await StorageService.saveNotes(updatedNotes);
      
      return note;
    } catch (error: any) {
      return rejectWithValue(error.message || 'Failed to toggle favorite');
    }
  }
);

const notesSlice = createSlice({
  name: 'notes',
  initialState,
  reducers: {
    setSearchQuery: (state, action: PayloadAction<string>) => {
      state.searchQuery = action.payload;
    },
    setSyncStatus: (state, action: PayloadAction<'idle' | 'syncing' | 'synced' | 'error'>) => {
      state.syncStatus = action.payload;
      if (action.payload === 'synced') {
        state.lastSyncAt = new Date();
      }
    },
    clearError: (state) => {
      state.error = null;
    },
    addNote: (state, action: PayloadAction<Note>) => {
      const existingIndex = state.notes.findIndex(n => n.id === action.payload.id);
      if (existingIndex >= 0) {
        state.notes[existingIndex] = action.payload;
      } else {
        state.notes.unshift(action.payload);
      }
    },
    removeNote: (state, action: PayloadAction<string>) => {
      state.notes = state.notes.filter(n => n.id !== action.payload);
    },
    updateNoteLocal: (state, action: PayloadAction<Partial<Note> & { id: string }>) => {
      const note = state.notes.find(n => n.id === action.payload.id);
      if (note) {
        Object.assign(note, action.payload);
        note.updatedAt = new Date();
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadNotes.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.syncStatus = 'syncing';
      })
      .addCase(loadNotes.fulfilled, (state, action) => {
        state.loading = false;
        state.notes = action.payload.notes;
        state.pagination = action.payload.pagination;
        state.syncStatus = 'synced';
        state.lastSyncAt = new Date();
      })
      .addCase(loadNotes.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string || 'Failed to load notes';
        state.syncStatus = 'error';
      })
      // Create note
      .addCase(createNote.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createNote.fulfilled, (state, action) => {
        state.loading = false;
        state.notes.unshift(action.payload);
      })
      .addCase(createNote.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string || 'Failed to create note';
      })
      // Update note
      .addCase(updateNote.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateNote.fulfilled, (state, action) => {
        state.loading = false;
        const existingIndex = state.notes.findIndex(n => n.id === action.payload.id);
        if (existingIndex >= 0) {
          state.notes[existingIndex] = action.payload;
        }
      })
      .addCase(updateNote.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string || 'Failed to update note';
      })
      .addCase(saveNote.fulfilled, (state, action) => {
        const existingIndex = state.notes.findIndex(n => n.id === action.payload.id);
        if (existingIndex >= 0) {
          state.notes[existingIndex] = action.payload;
        } else {
          state.notes.unshift(action.payload);
        }
      })
      .addCase(deleteNote.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteNote.fulfilled, (state, action) => {
        state.loading = false;
        const note = state.notes.find(n => n.id === action.payload);
        if (note) {
          note.isDeleted = true;
          note.deletedAt = new Date();
          note.updatedAt = new Date();
        }
      })
      .addCase(deleteNote.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string || 'Failed to delete note';
      })
      .addCase(permanentlyDeleteNote.fulfilled, (state, action) => {
        state.notes = state.notes.filter(n => n.id !== action.payload);
      })
      .addCase(restoreNote.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(restoreNote.fulfilled, (state, action) => {
        state.loading = false;
        const existingIndex = state.notes.findIndex(n => n.id === action.payload.id);
        if (existingIndex >= 0) {
          state.notes[existingIndex] = action.payload;
        }
      })
      .addCase(restoreNote.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string || 'Failed to restore note';
      })
      .addCase(emptyTrash.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(emptyTrash.fulfilled, (state, action) => {
        state.loading = false;
        state.notes = state.notes.filter(n => !action.payload.includes(n.id));
      })
      .addCase(emptyTrash.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string || 'Failed to empty trash';
      })
      // Toggle favorite
      .addCase(toggleNoteFavorite.fulfilled, (state, action) => {
        const existingIndex = state.notes.findIndex(n => n.id === action.payload.id);
        if (existingIndex >= 0) {
          state.notes[existingIndex] = action.payload;
        }
      })
      // Search notes
      .addCase(searchNotes.fulfilled, (state, action) => {
        // Search results don't replace the main notes list
        // Components should handle search results separately
      });
  },
});

export const { 
  setSearchQuery, 
  setSyncStatus, 
  clearError, 
  addNote, 
  removeNote, 
  updateNoteLocal 
} = notesSlice.actions;

// Selectors
export const selectAllNotes = (state: { notes: NotesState }) => 
  state.notes.notes.filter(note => !note.isDeleted);

export const selectDeletedNotes = (state: { notes: NotesState }) => 
  state.notes.notes.filter(note => note.isDeleted);

export const selectFavoriteNotes = (state: { notes: NotesState }) => 
  state.notes.notes.filter(note => note.isFavorite && !note.isDeleted);

export const selectArchivedNotes = (state: { notes: NotesState }) => 
  state.notes.notes.filter(note => note.isArchived && !note.isDeleted);

export const selectNotesByNotebook = (notebookId: string) => (state: { notes: NotesState }) => 
  state.notes.notes.filter(note => note.notebookId === notebookId && !note.isDeleted);

export const selectNotesLoading = (state: { notes: NotesState }) => state.notes.loading;
export const selectNotesError = (state: { notes: NotesState }) => state.notes.error;
export const selectSyncStatus = (state: { notes: NotesState }) => state.notes.syncStatus;
export const selectLastSyncAt = (state: { notes: NotesState }) => state.notes.lastSyncAt;
export const selectNotesPagination = (state: { notes: NotesState }) => state.notes.pagination;
export default notesSlice.reducer;