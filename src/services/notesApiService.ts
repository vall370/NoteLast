import { httpClient } from './httpClient';
import { API_ENDPOINTS, PaginatedResponse } from '../config/api';
import { Note, NoteAttachment } from '../types';

export interface CreateNoteRequest {
  title: string;
  content: string;
  contentType?: 'markdown' | 'html' | 'text';
  notebookId?: string;
  tags?: string[];
  isPinned?: boolean;
  isFavorite?: boolean;
}

export interface UpdateNoteRequest extends Partial<CreateNoteRequest> {
  excerpt?: string;
  isArchived?: boolean;
}

export interface NotesListQuery {
  page?: number;
  limit?: number;
  notebookId?: string;
  tags?: string[];
  search?: string;
  favoriteOnly?: boolean;
  archivedOnly?: boolean;
  sortBy?: 'title' | 'createdAt' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
}

export interface NoteResponse {
  note: Note;
}

export interface NotesListResponse extends PaginatedResponse<Note> {
  notes: Note[];
}

export interface SearchNotesResponse {
  notes: Note[];
  highlightedText?: Record<string, string[]>;
  suggestions?: string[];
}

export interface BulkActionRequest {
  noteIds: string[];
  action: 'delete' | 'restore' | 'move' | 'favorite' | 'unfavorite' | 'archive' | 'unarchive';
  notebookId?: string; // Required for 'move' action
}

export interface NoteStatsResponse {
  total: number;
  byNotebook: Array<{
    notebookId: string;
    notebookTitle: string;
    count: number;
  }>;
  byTag: Array<{
    tag: string;
    count: number;
  }>;
  favorites: number;
  archived: number;
  deleted: number;
}

class NotesApiService {
  // Basic CRUD operations
  async createNote(data: CreateNoteRequest): Promise<Note> {
    const response = await httpClient.post<NoteResponse>(
      API_ENDPOINTS.notes.create,
      data
    );
    return response.note;
  }

  async getNotes(query: NotesListQuery = {}): Promise<NotesListResponse> {
    const searchParams = new URLSearchParams();
    
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        if (Array.isArray(value)) {
          value.forEach(v => searchParams.append(key, v.toString()));
        } else {
          searchParams.append(key, value.toString());
        }
      }
    });

    const url = `${API_ENDPOINTS.notes.list}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;
    return await httpClient.get<NotesListResponse>(url);
  }

  async getNote(id: string): Promise<Note> {
    const response = await httpClient.get<NoteResponse>(
      API_ENDPOINTS.notes.get(id)
    );
    return response.note;
  }

  async updateNote(id: string, data: UpdateNoteRequest): Promise<Note> {
    const response = await httpClient.put<NoteResponse>(
      API_ENDPOINTS.notes.update(id),
      data
    );
    return response.note;
  }

  async deleteNote(id: string): Promise<void> {
    await httpClient.delete(API_ENDPOINTS.notes.delete(id));
  }

  async restoreNote(id: string): Promise<Note> {
    const response = await httpClient.post<NoteResponse>(
      `${API_ENDPOINTS.notes.get(id)}/restore`
    );
    return response.note;
  }

  // Search functionality
  async searchNotes(query: string, options: {
    limit?: number;
    notebookId?: string;
    tags?: string[];
  } = {}): Promise<SearchNotesResponse> {
    const searchParams = new URLSearchParams({ query });
    
    if (options.limit) searchParams.append('limit', options.limit.toString());
    if (options.notebookId) searchParams.append('notebookId', options.notebookId);
    if (options.tags) options.tags.forEach(tag => searchParams.append('tags', tag));

    return await httpClient.get<SearchNotesResponse>(
      `${API_ENDPOINTS.notes.search}?${searchParams.toString()}`
    );
  }

  // Favorites
  async getFavoriteNotes(query: Omit<NotesListQuery, 'favoriteOnly'> = {}): Promise<NotesListResponse> {
    return this.getNotes({ ...query, favoriteOnly: true });
  }

  async toggleFavorite(id: string): Promise<Note> {
    const response = await httpClient.post<NoteResponse>(
      `${API_ENDPOINTS.notes.get(id)}/favorite`
    );
    return response.note;
  }

  // Recent notes
  async getRecentNotes(limit: number = 10): Promise<Note[]> {
    const response = await httpClient.get<{ notes: Note[] }>(
      `${API_ENDPOINTS.notes.recent}?limit=${limit}`
    );
    return response.notes;
  }

  // Bulk operations
  async bulkAction(request: BulkActionRequest): Promise<{ affectedNotes: number }> {
    return await httpClient.post<{ affectedNotes: number }>(
      API_ENDPOINTS.notes.bulk,
      request
    );
  }

  async bulkDelete(noteIds: string[]): Promise<{ affectedNotes: number }> {
    return this.bulkAction({ noteIds, action: 'delete' });
  }

  async bulkRestore(noteIds: string[]): Promise<{ affectedNotes: number }> {
    return this.bulkAction({ noteIds, action: 'restore' });
  }

  async bulkMove(noteIds: string[], notebookId: string): Promise<{ affectedNotes: number }> {
    return this.bulkAction({ noteIds, action: 'move', notebookId });
  }

  // Attachments
  async addAttachment(
    noteId: string, 
    file: File | any, 
    onProgress?: (progress: number) => void
  ): Promise<NoteAttachment> {
    const formData = new FormData();
    formData.append('attachment', file);
    formData.append('noteId', noteId);

    const response = await httpClient.uploadFile<{ attachment: NoteAttachment }>(
      `${API_ENDPOINTS.notes.get(noteId)}/attachments`,
      formData,
      onProgress
    );
    
    return response.attachment;
  }

  async removeAttachment(noteId: string, attachmentId: string): Promise<void> {
    await httpClient.delete(
      `${API_ENDPOINTS.notes.get(noteId)}/attachments/${attachmentId}`
    );
  }

  async getAttachmentDownloadUrl(noteId: string, attachmentId: string): Promise<string> {
    const response = await httpClient.get<{ downloadUrl: string }>(
      `${API_ENDPOINTS.notes.get(noteId)}/attachments/${attachmentId}/download`
    );
    return response.downloadUrl;
  }

  // Tags management
  async addTags(noteId: string, tags: string[]): Promise<Note> {
    const response = await httpClient.post<NoteResponse>(
      `${API_ENDPOINTS.notes.get(noteId)}/tags`,
      { tags }
    );
    return response.note;
  }

  async removeTags(noteId: string, tags: string[]): Promise<Note> {
    const response = await httpClient.delete<NoteResponse>(
      `${API_ENDPOINTS.notes.get(noteId)}/tags`,
      { body: { tags } }
    );
    return response.note;
  }

  // Archive operations
  async archiveNote(id: string): Promise<Note> {
    const response = await httpClient.post<NoteResponse>(
      `${API_ENDPOINTS.notes.get(id)}/archive`
    );
    return response.note;
  }

  async unarchiveNote(id: string): Promise<Note> {
    const response = await httpClient.post<NoteResponse>(
      `${API_ENDPOINTS.notes.get(id)}/unarchive`
    );
    return response.note;
  }

  async getArchivedNotes(query: Omit<NotesListQuery, 'archivedOnly'> = {}): Promise<NotesListResponse> {
    return this.getNotes({ ...query, archivedOnly: true });
  }

  // Statistics
  async getNoteStats(): Promise<NoteStatsResponse> {
    return await httpClient.get<NoteStatsResponse>(
      `${API_ENDPOINTS.notes.list}/stats`
    );
  }

  // Export functionality
  async exportNote(id: string, format: 'markdown' | 'html' | 'pdf'): Promise<Blob> {
    const response = await httpClient.get(
      `${API_ENDPOINTS.notes.get(id)}/export?format=${format}`,
      {
        headers: {
          'Accept': format === 'pdf' ? 'application/pdf' : 'text/plain'
        }
      }
    );
    
    // Handle blob response
    return new Blob([response as any], {
      type: format === 'pdf' ? 'application/pdf' : 'text/plain'
    });
  }

  async exportMultipleNotes(noteIds: string[], format: 'zip'): Promise<Blob> {
    const response = await httpClient.post(
      `${API_ENDPOINTS.notes.list}/export`,
      { noteIds, format },
      {
        headers: {
          'Accept': 'application/zip'
        }
      }
    );
    
    return new Blob([response as any], { type: 'application/zip' });
  }

  // Collaboration
  async shareNote(id: string, userEmail: string, permission: 'read' | 'write'): Promise<void> {
    await httpClient.post(
      `${API_ENDPOINTS.notes.get(id)}/share`,
      { userEmail, permission }
    );
  }

  async getSharedNotes(): Promise<Note[]> {
    const response = await httpClient.get<{ notes: Note[] }>(
      `${API_ENDPOINTS.notes.list}/shared`
    );
    return response.notes;
  }

  // Template operations
  async createTemplate(noteId: string, templateData: {
    name: string;
    description?: string;
    category?: string;
  }): Promise<{ templateId: string }> {
    return await httpClient.post<{ templateId: string }>(
      `${API_ENDPOINTS.notes.get(noteId)}/template`,
      templateData
    );
  }

  async createFromTemplate(templateId: string, data: {
    title: string;
    notebookId?: string;
  }): Promise<Note> {
    const response = await httpClient.post<NoteResponse>(
      `${API_ENDPOINTS.notes.list}/from-template`,
      { templateId, ...data }
    );
    return response.note;
  }
}

export const notesApiService = new NotesApiService();