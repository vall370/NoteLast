import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { Notebook } from '../types';
import { StorageService } from '../services/storage';

interface NotebooksState {
  notebooks: Notebook[];
  loading: boolean;
  error: string | null;
}

const initialState: NotebooksState = {
  notebooks: [],
  loading: false,
  error: null,
};

export const loadNotebooks = createAsyncThunk('notebooks/load', async () => {
  return await StorageService.getNotebooks();
});

export const saveNotebook = createAsyncThunk('notebooks/save', async (notebook: Notebook, { getState }) => {
  const state = getState() as { notebooks: NotebooksState };
  const updatedNotebooks = state.notebooks.notebooks.some(n => n.id === notebook.id)
    ? state.notebooks.notebooks.map(n => n.id === notebook.id ? notebook : n)
    : [...state.notebooks.notebooks, notebook];
  
  await StorageService.saveNotebooks(updatedNotebooks);
  return notebook;
});

export const deleteNotebook = createAsyncThunk('notebooks/delete', async (notebookId: string, { getState }) => {
  const state = getState() as { notebooks: NotebooksState };
  const updatedNotebooks = state.notebooks.notebooks.filter(n => n.id !== notebookId);
  await StorageService.saveNotebooks(updatedNotebooks);
  return notebookId;
});

const notebooksSlice = createSlice({
  name: 'notebooks',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadNotebooks.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadNotebooks.fulfilled, (state, action) => {
        state.loading = false;
        state.notebooks = action.payload;
      })
      .addCase(loadNotebooks.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to load notebooks';
      })
      .addCase(saveNotebook.fulfilled, (state, action) => {
        const existingIndex = state.notebooks.findIndex(n => n.id === action.payload.id);
        if (existingIndex >= 0) {
          state.notebooks[existingIndex] = action.payload;
        } else {
          state.notebooks.push(action.payload);
        }
      })
      .addCase(deleteNotebook.fulfilled, (state, action) => {
        state.notebooks = state.notebooks.filter(n => n.id !== action.payload);
      });
  },
});

export default notebooksSlice.reducer;