import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { Form } from '../types';
import { StorageService } from '../services/storage';

interface FormsState {
  forms: Form[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
}

const initialState: FormsState = {
  forms: [],
  loading: false,
  error: null,
  searchQuery: '',
};

export const loadForms = createAsyncThunk('forms/load', async () => {
  return await StorageService.getForms();
});

export const saveForm = createAsyncThunk('forms/save', async (form: Form, { getState }) => {
  const state = getState() as { forms: FormsState };
  const updatedForms = state.forms.forms.some(f => f.id === form.id)
    ? state.forms.forms.map(f => f.id === form.id ? form : f)
    : [...state.forms.forms, form];
  
  await StorageService.saveForms(updatedForms);
  return form;
});

export const deleteForm = createAsyncThunk('forms/delete', async (formId: string, { getState }) => {
  const state = getState() as { forms: FormsState };
  const updatedForms = state.forms.forms.map(f => 
    f.id === formId 
      ? { ...f, isDeleted: true, deletedAt: new Date(), updatedAt: new Date() }
      : f
  );
  await StorageService.saveForms(updatedForms);
  return formId;
});

export const permanentlyDeleteForm = createAsyncThunk('forms/permanentlyDelete', async (formId: string, { getState }) => {
  const state = getState() as { forms: FormsState };
  const updatedForms = state.forms.forms.filter(f => f.id !== formId);
  await StorageService.saveForms(updatedForms);
  return formId;
});

export const restoreForm = createAsyncThunk('forms/restore', async (formId: string, { getState }) => {
  const state = getState() as { forms: FormsState };
  const updatedForms = state.forms.forms.map(f => 
    f.id === formId 
      ? { ...f, isDeleted: false, deletedAt: undefined, updatedAt: new Date() }
      : f
  );
  await StorageService.saveForms(updatedForms);
  return formId;
});

const formsSlice = createSlice({
  name: 'forms',
  initialState,
  reducers: {
    setSearchQuery: (state, action: PayloadAction<string>) => {
      state.searchQuery = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadForms.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadForms.fulfilled, (state, action) => {
        state.loading = false;
        state.forms = action.payload;
      })
      .addCase(loadForms.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to load forms';
      })
      .addCase(saveForm.fulfilled, (state, action) => {
        const existingIndex = state.forms.findIndex(f => f.id === action.payload.id);
        if (existingIndex >= 0) {
          state.forms[existingIndex] = action.payload;
        } else {
          state.forms.push(action.payload);
        }
      })
      .addCase(deleteForm.fulfilled, (state, action) => {
        const form = state.forms.find(f => f.id === action.payload);
        if (form) {
          form.isDeleted = true;
          form.deletedAt = new Date();
          form.updatedAt = new Date();
        }
      })
      .addCase(permanentlyDeleteForm.fulfilled, (state, action) => {
        state.forms = state.forms.filter(f => f.id !== action.payload);
      })
      .addCase(restoreForm.fulfilled, (state, action) => {
        const form = state.forms.find(f => f.id === action.payload);
        if (form) {
          form.isDeleted = false;
          form.deletedAt = undefined;
          form.updatedAt = new Date();
        }
      });
  },
});

export const { setSearchQuery } = formsSlice.actions;
export default formsSlice.reducer;