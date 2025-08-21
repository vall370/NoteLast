import { configureStore } from '@reduxjs/toolkit';
import notesReducer from './notesSlice';
import notebooksReducer from './notebooksSlice';
import tasksReducer from './tasksSlice';
import eventsReducer from './eventsSlice';
import filesReducer from './filesSlice';
import formsReducer from './formsSlice';
import shortcutsReducer from './shortcutsSlice';
import projectsReducer from './projectsSlice';

export const store = configureStore({
  reducer: {
    notes: notesReducer,
    notebooks: notebooksReducer,
    tasks: tasksReducer,
    events: eventsReducer,
    files: filesReducer,
    forms: formsReducer,
    shortcuts: shortcutsReducer,
    projects: projectsReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [
          'notes/load/fulfilled', 
          'notes/save/fulfilled', 
          'notebooks/load/fulfilled',
          'tasks/load/fulfilled',
          'tasks/save/fulfilled',
          'events/load/fulfilled',
          'events/save/fulfilled',
          'files/load/fulfilled',
          'files/save/fulfilled',
          'forms/load/fulfilled',
          'forms/save/fulfilled',
          'shortcuts/load/fulfilled',
          'shortcuts/save/fulfilled',
          'projects/load/fulfilled',
          'projects/save/fulfilled',
        ],
        ignoredPaths: [
          'notes.notes', 
          'notebooks.notebooks', 
          'tasks.tasks',
          'events.events',
          'files.files',
          'forms.forms',
          'shortcuts.shortcuts',
          'projects.projects',
        ],
      },
    }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;