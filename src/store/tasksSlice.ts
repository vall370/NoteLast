import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { Task } from '../types';
import { StorageService } from '../services/storage';

interface TasksState {
  tasks: Task[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
}

const initialState: TasksState = {
  tasks: [],
  loading: false,
  error: null,
  searchQuery: '',
};

export const loadTasks = createAsyncThunk('tasks/load', async () => {
  return await StorageService.getTasks();
});

export const saveTask = createAsyncThunk('tasks/save', async (task: Task, { getState }) => {
  const state = getState() as { tasks: TasksState };
  const updatedTasks = state.tasks.tasks.some(t => t.id === task.id)
    ? state.tasks.tasks.map(t => t.id === task.id ? task : t)
    : [...state.tasks.tasks, task];
  
  await StorageService.saveTasks(updatedTasks);
  return task;
});

export const deleteTask = createAsyncThunk('tasks/delete', async (taskId: string, { getState }) => {
  const state = getState() as { tasks: TasksState };
  const updatedTasks = state.tasks.tasks.map(t => 
    t.id === taskId 
      ? { ...t, isDeleted: true, deletedAt: new Date(), updatedAt: new Date() }
      : t
  );
  await StorageService.saveTasks(updatedTasks);
  return taskId;
});

export const permanentlyDeleteTask = createAsyncThunk('tasks/permanentlyDelete', async (taskId: string, { getState }) => {
  const state = getState() as { tasks: TasksState };
  const updatedTasks = state.tasks.tasks.filter(t => t.id !== taskId);
  await StorageService.saveTasks(updatedTasks);
  return taskId;
});

export const restoreTask = createAsyncThunk('tasks/restore', async (taskId: string, { getState }) => {
  const state = getState() as { tasks: TasksState };
  const updatedTasks = state.tasks.tasks.map(t => 
    t.id === taskId 
      ? { ...t, isDeleted: false, deletedAt: undefined, updatedAt: new Date() }
      : t
  );
  await StorageService.saveTasks(updatedTasks);
  return taskId;
});

export const toggleTaskComplete = createAsyncThunk('tasks/toggleComplete', async (taskId: string, { getState }) => {
  const state = getState() as { tasks: TasksState };
  const task = state.tasks.tasks.find(t => t.id === taskId);
  if (!task) return taskId;
  
  const updatedTask = {
    ...task,
    completed: !task.completed,
    completedAt: !task.completed ? new Date() : undefined,
    updatedAt: new Date(),
  };
  
  const updatedTasks = state.tasks.tasks.map(t => t.id === taskId ? updatedTask : t);
  await StorageService.saveTasks(updatedTasks);
  return updatedTask;
});

const tasksSlice = createSlice({
  name: 'tasks',
  initialState,
  reducers: {
    setSearchQuery: (state, action: PayloadAction<string>) => {
      state.searchQuery = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadTasks.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadTasks.fulfilled, (state, action) => {
        state.loading = false;
        state.tasks = action.payload;
      })
      .addCase(loadTasks.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to load tasks';
      })
      .addCase(saveTask.fulfilled, (state, action) => {
        const existingIndex = state.tasks.findIndex(t => t.id === action.payload.id);
        if (existingIndex >= 0) {
          state.tasks[existingIndex] = action.payload;
        } else {
          state.tasks.push(action.payload);
        }
      })
      .addCase(deleteTask.fulfilled, (state, action) => {
        const task = state.tasks.find(t => t.id === action.payload);
        if (task) {
          task.isDeleted = true;
          task.deletedAt = new Date();
          task.updatedAt = new Date();
        }
      })
      .addCase(permanentlyDeleteTask.fulfilled, (state, action) => {
        state.tasks = state.tasks.filter(t => t.id !== action.payload);
      })
      .addCase(restoreTask.fulfilled, (state, action) => {
        const task = state.tasks.find(t => t.id === action.payload);
        if (task) {
          task.isDeleted = false;
          task.deletedAt = undefined;
          task.updatedAt = new Date();
        }
      })
      .addCase(toggleTaskComplete.fulfilled, (state, action) => {
        const existingIndex = state.tasks.findIndex(t => t.id === action.payload.id);
        if (existingIndex >= 0) {
          state.tasks[existingIndex] = action.payload;
        }
      });
  },
});

export const { setSearchQuery } = tasksSlice.actions;
export default tasksSlice.reducer;