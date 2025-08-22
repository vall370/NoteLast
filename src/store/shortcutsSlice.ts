import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { Shortcut } from '../types';
import { StorageService } from '../services/storage';

interface ShortcutsState {
  shortcuts: Shortcut[];
  loading: boolean;
  error: string | null;
}

const initialState: ShortcutsState = {
  shortcuts: [],
  loading: false,
  error: null,
};

export const loadShortcuts = createAsyncThunk('shortcuts/load', async () => {
  return await StorageService.getShortcuts();
});

export const saveShortcut = createAsyncThunk('shortcuts/save', async (shortcut: Shortcut, { getState }) => {
  const state = getState() as { shortcuts: ShortcutsState };
  const updatedShortcuts = state.shortcuts.shortcuts.some(s => s.id === shortcut.id)
    ? state.shortcuts.shortcuts.map(s => s.id === shortcut.id ? shortcut : s)
    : [...state.shortcuts.shortcuts, shortcut];
  
  await StorageService.saveShortcuts(updatedShortcuts);
  return shortcut;
});

export const deleteShortcut = createAsyncThunk('shortcuts/delete', async (shortcutId: string, { getState }) => {
  const state = getState() as { shortcuts: ShortcutsState };
  const updatedShortcuts = state.shortcuts.shortcuts.filter(s => s.id !== shortcutId);
  await StorageService.saveShortcuts(updatedShortcuts);
  return shortcutId;
});

export const reorderShortcuts = createAsyncThunk('shortcuts/reorder', async (shortcuts: Shortcut[], { getState }) => {
  await StorageService.saveShortcuts(shortcuts);
  return shortcuts;
});

const shortcutsSlice = createSlice({
  name: 'shortcuts',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadShortcuts.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadShortcuts.fulfilled, (state, action) => {
        state.loading = false;
        state.shortcuts = action.payload;
      })
      .addCase(loadShortcuts.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to load shortcuts';
      })
      .addCase(saveShortcut.fulfilled, (state, action) => {
        const existingIndex = state.shortcuts.findIndex(s => s.id === action.payload.id);
        if (existingIndex >= 0) {
          state.shortcuts[existingIndex] = action.payload;
        } else {
          state.shortcuts.push(action.payload);
        }
      })
      .addCase(deleteShortcut.fulfilled, (state, action) => {
        state.shortcuts = state.shortcuts.filter(s => s.id !== action.payload);
      })
      .addCase(reorderShortcuts.fulfilled, (state, action) => {
        state.shortcuts = action.payload;
      });
  },
});

export default shortcutsSlice.reducer;