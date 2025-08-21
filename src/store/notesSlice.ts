import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { Note } from '../types';
import { StorageService } from '../services/storage';

interface NotesState {
  notes: Note[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
}

const initialState: NotesState = {
  notes: [],
  loading: false,
  error: null,
  searchQuery: '',
};

export const loadNotes = createAsyncThunk('notes/load', async () => {
  return await StorageService.getNotes();
});

export const saveNote = createAsyncThunk('notes/save', async (note: Note, { getState }) => {
  const state = getState() as { notes: NotesState };
  const updatedNotes = state.notes.notes.some(n => n.id === note.id)
    ? state.notes.notes.map(n => n.id === note.id ? note : n)
    : [...state.notes.notes, note];
  
  await StorageService.saveNotes(updatedNotes);
  return note;
});

export const deleteNote = createAsyncThunk('notes/delete', async (noteId: string, { getState }) => {
  const state = getState() as { notes: NotesState };
  const updatedNotes = state.notes.notes.map(n => 
    n.id === noteId 
      ? { ...n, isDeleted: true, deletedAt: new Date(), updatedAt: new Date() }
      : n
  );
  await StorageService.saveNotes(updatedNotes);
  return noteId;
});

export const permanentlyDeleteNote = createAsyncThunk('notes/permanentlyDelete', async (noteId: string, { getState }) => {
  const state = getState() as { notes: NotesState };
  const updatedNotes = state.notes.notes.filter(n => n.id !== noteId);
  await StorageService.saveNotes(updatedNotes);
  return noteId;
});

export const restoreNote = createAsyncThunk('notes/restore', async (noteId: string, { getState }) => {
  const state = getState() as { notes: NotesState };
  const updatedNotes = state.notes.notes.map(n => 
    n.id === noteId 
      ? { ...n, isDeleted: false, deletedAt: undefined, updatedAt: new Date() }
      : n
  );
  await StorageService.saveNotes(updatedNotes);
  return noteId;
});

export const emptyTrash = createAsyncThunk('notes/emptyTrash', async (_, { getState }) => {
  const state = getState() as { notes: NotesState };
  const updatedNotes = state.notes.notes.filter(n => !n.isDeleted);
  await StorageService.saveNotes(updatedNotes);
  return undefined;
});

const notesSlice = createSlice({
  name: 'notes',
  initialState,
  reducers: {
    setSearchQuery: (state, action: PayloadAction<string>) => {
      state.searchQuery = action.payload;
    },
    toggleFavorite: (state, action: PayloadAction<string>) => {
      const note = state.notes.find(n => n.id === action.payload);
      if (note) {
        note.isFavorite = !note.isFavorite;
        note.updatedAt = new Date();
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadNotes.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadNotes.fulfilled, (state, action) => {
        state.loading = false;
        state.notes = action.payload;
      })
      .addCase(loadNotes.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to load notes';
      })
      .addCase(saveNote.fulfilled, (state, action) => {
        const existingIndex = state.notes.findIndex(n => n.id === action.payload.id);
        if (existingIndex >= 0) {
          state.notes[existingIndex] = action.payload;
        } else {
          state.notes.push(action.payload);
        }
      })
      .addCase(deleteNote.fulfilled, (state, action) => {
        const note = state.notes.find(n => n.id === action.payload);
        if (note) {
          note.isDeleted = true;
          note.deletedAt = new Date();
          note.updatedAt = new Date();
        }
      })
      .addCase(permanentlyDeleteNote.fulfilled, (state, action) => {
        state.notes = state.notes.filter(n => n.id !== action.payload);
      })
      .addCase(restoreNote.fulfilled, (state, action) => {
        const note = state.notes.find(n => n.id === action.payload);
        if (note) {
          note.isDeleted = false;
          note.deletedAt = undefined;
          note.updatedAt = new Date();
        }
      })
      .addCase(emptyTrash.fulfilled, (state) => {
        state.notes = state.notes.filter(n => !n.isDeleted);
      });
  },
});

export const { setSearchQuery, toggleFavorite } = notesSlice.actions;
export default notesSlice.reducer;