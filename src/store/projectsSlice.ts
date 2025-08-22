import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { ProjectZone } from '../types';
import { StorageService } from '../services/storage';

interface ProjectsState {
  projects: ProjectZone[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
}

const initialState: ProjectsState = {
  projects: [],
  loading: false,
  error: null,
  searchQuery: '',
};

export const loadProjects = createAsyncThunk('projects/load', async () => {
  return await StorageService.getProjects();
});

export const saveProject = createAsyncThunk('projects/save', async (project: ProjectZone, { getState }) => {
  const state = getState() as { projects: ProjectsState };
  const updatedProjects = state.projects.projects.some(p => p.id === project.id)
    ? state.projects.projects.map(p => p.id === project.id ? project : p)
    : [...state.projects.projects, project];
  
  await StorageService.saveProjects(updatedProjects);
  return project;
});

export const deleteProject = createAsyncThunk('projects/delete', async (projectId: string, { getState }) => {
  const state = getState() as { projects: ProjectsState };
  const updatedProjects = state.projects.projects.map(p => 
    p.id === projectId 
      ? { ...p, isDeleted: true, deletedAt: new Date(), updatedAt: new Date() }
      : p
  );
  await StorageService.saveProjects(updatedProjects);
  return projectId;
});

export const permanentlyDeleteProject = createAsyncThunk('projects/permanentlyDelete', async (projectId: string, { getState }) => {
  const state = getState() as { projects: ProjectsState };
  const updatedProjects = state.projects.projects.filter(p => p.id !== projectId);
  await StorageService.saveProjects(updatedProjects);
  return projectId;
});

export const restoreProject = createAsyncThunk('projects/restore', async (projectId: string, { getState }) => {
  const state = getState() as { projects: ProjectsState };
  const updatedProjects = state.projects.projects.map(p => 
    p.id === projectId 
      ? { ...p, isDeleted: false, deletedAt: undefined, updatedAt: new Date() }
      : p
  );
  await StorageService.saveProjects(updatedProjects);
  return projectId;
});

const projectsSlice = createSlice({
  name: 'projects',
  initialState,
  reducers: {
    setSearchQuery: (state, action: PayloadAction<string>) => {
      state.searchQuery = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadProjects.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadProjects.fulfilled, (state, action) => {
        state.loading = false;
        state.projects = action.payload;
      })
      .addCase(loadProjects.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to load projects';
      })
      .addCase(saveProject.fulfilled, (state, action) => {
        const existingIndex = state.projects.findIndex(p => p.id === action.payload.id);
        if (existingIndex >= 0) {
          state.projects[existingIndex] = action.payload;
        } else {
          state.projects.push(action.payload);
        }
      })
      .addCase(deleteProject.fulfilled, (state, action) => {
        const project = state.projects.find(p => p.id === action.payload);
        if (project) {
          project.isDeleted = true;
          project.deletedAt = new Date();
          project.updatedAt = new Date();
        }
      })
      .addCase(permanentlyDeleteProject.fulfilled, (state, action) => {
        state.projects = state.projects.filter(p => p.id !== action.payload);
      })
      .addCase(restoreProject.fulfilled, (state, action) => {
        const project = state.projects.find(p => p.id === action.payload);
        if (project) {
          project.isDeleted = false;
          project.deletedAt = undefined;
          project.updatedAt = new Date();
        }
      });
  },
});

export const { setSearchQuery } = projectsSlice.actions;
export default projectsSlice.reducer;