import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { FileItem } from '../types';
import { StorageService } from '../services/storage';

interface FilesState {
  files: FileItem[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
}

const initialState: FilesState = {
  files: [],
  loading: false,
  error: null,
  searchQuery: '',
};

export const loadFiles = createAsyncThunk('files/load', async () => {
  return await StorageService.getFiles();
});

export const saveFile = createAsyncThunk('files/save', async (file: FileItem, { getState }) => {
  const state = getState() as { files: FilesState };
  const updatedFiles = state.files.files.some(f => f.id === file.id)
    ? state.files.files.map(f => f.id === file.id ? file : f)
    : [...state.files.files, file];
  
  await StorageService.saveFiles(updatedFiles);
  return file;
});

export const deleteFile = createAsyncThunk('files/delete', async (fileId: string, { getState }) => {
  const state = getState() as { files: FilesState };
  const updatedFiles = state.files.files.map(f => 
    f.id === fileId 
      ? { ...f, isDeleted: true, deletedAt: new Date(), updatedAt: new Date() }
      : f
  );
  await StorageService.saveFiles(updatedFiles);
  return fileId;
});

export const permanentlyDeleteFile = createAsyncThunk('files/permanentlyDelete', async (fileId: string, { getState }) => {
  const state = getState() as { files: FilesState };
  const updatedFiles = state.files.files.filter(f => f.id !== fileId);
  await StorageService.saveFiles(updatedFiles);
  return fileId;
});

export const restoreFile = createAsyncThunk('files/restore', async (fileId: string, { getState }) => {
  const state = getState() as { files: FilesState };
  const updatedFiles = state.files.files.map(f => 
    f.id === fileId 
      ? { ...f, isDeleted: false, deletedAt: undefined, updatedAt: new Date() }
      : f
  );
  await StorageService.saveFiles(updatedFiles);
  return fileId;
});

const filesSlice = createSlice({
  name: 'files',
  initialState,
  reducers: {
    setSearchQuery: (state, action: PayloadAction<string>) => {
      state.searchQuery = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadFiles.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadFiles.fulfilled, (state, action) => {
        state.loading = false;
        state.files = action.payload;
      })
      .addCase(loadFiles.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to load files';
      })
      .addCase(saveFile.fulfilled, (state, action) => {
        const existingIndex = state.files.findIndex(f => f.id === action.payload.id);
        if (existingIndex >= 0) {
          state.files[existingIndex] = action.payload;
        } else {
          state.files.push(action.payload);
        }
      })
      .addCase(deleteFile.fulfilled, (state, action) => {
        const file = state.files.find(f => f.id === action.payload);
        if (file) {
          file.isDeleted = true;
          file.deletedAt = new Date();
          file.updatedAt = new Date();
        }
      })
      .addCase(permanentlyDeleteFile.fulfilled, (state, action) => {
        state.files = state.files.filter(f => f.id !== action.payload);
      })
      .addCase(restoreFile.fulfilled, (state, action) => {
        const file = state.files.find(f => f.id === action.payload);
        if (file) {
          file.isDeleted = false;
          file.deletedAt = undefined;
          file.updatedAt = new Date();
        }
      });
  },
});

export const { setSearchQuery } = filesSlice.actions;
export default filesSlice.reducer;