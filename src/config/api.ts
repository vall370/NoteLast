import { Platform } from 'react-native';

// API Configuration
const getBaseURL = (): string => {
  if (__DEV__) {
    // Development URLs - Backend runs on port 3002
    if (Platform.OS === 'web') {
      return 'http://localhost:3002';
    } else if (Platform.OS === 'android') {
      // For Android emulator, use 10.0.2.2 instead of localhost
      return 'http://10.0.2.2:3002';
    } else {
      // For iOS simulator and physical devices, use your machine's IP
      // Replace with your actual development machine IP
      return 'http://192.168.1.100:3002'; // Update this with your IP
    }
  } else {
    // Production URL
    return 'https://api.evernoteclone.com';
  }
};

export const API_CONFIG = {
  baseURL: getBaseURL(),
  apiVersion: 'v1',
  timeout: 30000, // 30 seconds
  retries: 3,
  retryDelay: 1000, // 1 second
};

export const API_ENDPOINTS = {
  // Authentication - Updated for new backend
  auth: {
    register: '/api/v1/auth/register',
    login: '/api/v1/auth/login', 
    logout: '/api/v1/auth/logout',
    refresh: '/api/v1/auth/refresh',
    profile: '/api/v1/auth/profile',
    forgotPassword: '/api/v1/auth/forgot-password',
    resetPassword: '/api/v1/auth/reset-password',
    verifyEmail: '/api/v1/auth/verify-email',
    resendVerification: '/api/v1/auth/resend-verification',
    changePassword: '/api/v1/auth/change-password',
    // Social auth endpoints
    googleLogin: '/api/v1/auth/google',
    appleLogin: '/api/v1/auth/apple',
  },

  // Notes
  notes: {
    list: '/api/v1/notes',
    create: '/api/v1/notes',
    get: (id: string) => `/api/v1/notes/${id}`,
    update: (id: string) => `/api/v1/notes/${id}`,
    delete: (id: string) => `/api/v1/notes/${id}`,
    search: '/api/v1/notes/search',
    recent: '/api/v1/notes/recent',
    favorites: '/api/v1/notes/favorites',
    bulk: '/api/v1/notes/bulk',
  },

  // Notebooks
  notebooks: {
    list: '/api/v1/notebooks',
    create: '/api/v1/notebooks',
    get: (id: string) => `/api/v1/notebooks/${id}`,
    update: (id: string) => `/api/v1/notebooks/${id}`,
    delete: (id: string) => `/api/v1/notebooks/${id}`,
    notes: (id: string) => `/api/v1/notebooks/${id}/notes`,
  },

  // Tasks
  tasks: {
    list: '/api/v1/tasks',
    create: '/api/v1/tasks',
    get: (id: string) => `/api/v1/tasks/${id}`,
    update: (id: string) => `/api/v1/tasks/${id}`,
    delete: (id: string) => `/api/v1/tasks/${id}`,
    complete: (id: string) => `/api/v1/tasks/${id}/complete`,
    bulk: '/api/v1/tasks/bulk',
  },

  // Events
  events: {
    list: '/api/v1/events',
    create: '/api/v1/events',
    get: (id: string) => `/api/v1/events/${id}`,
    update: (id: string) => `/api/v1/events/${id}`,
    delete: (id: string) => `/api/v1/events/${id}`,
    byDate: (date: string) => `/api/v1/events/date/${date}`,
    upcoming: '/api/v1/events/upcoming',
  },

  // Files
  files: {
    list: '/api/v1/files',
    upload: '/api/v1/files/upload',
    uploadMultiple: '/api/v1/files/upload-multiple',
    get: (id: string) => `/api/v1/files/${id}`,
    update: (id: string) => `/api/v1/files/${id}`,
    delete: (id: string) => `/api/v1/files/${id}`,
    download: (id: string) => `/api/v1/files/${id}/download`,
    bulk: '/api/v1/files/bulk',
    stats: '/api/v1/files/stats/overview',
  },

  // Projects
  projects: {
    list: '/api/v1/projects',
    create: '/api/v1/projects',
    get: (id: string) => `/api/v1/projects/${id}`,
    update: (id: string) => `/api/v1/projects/${id}`,
    delete: (id: string) => `/api/v1/projects/${id}`,
    items: (id: string) => `/api/v1/projects/${id}/items`,
  },

  // Tags
  tags: {
    list: '/api/v1/tags',
    create: '/api/v1/tags',
    get: (id: string) => `/api/v1/tags/${id}`,
    update: (id: string) => `/api/v1/tags/${id}`,
    delete: (id: string) => `/api/v1/tags/${id}`,
  },

  // Shortcuts
  shortcuts: {
    list: '/api/v1/shortcuts',
    create: '/api/v1/shortcuts',
    update: (id: string) => `/api/v1/shortcuts/${id}`,
    delete: (id: string) => `/api/v1/shortcuts/${id}`,
    reorder: '/api/v1/shortcuts/reorder',
  },

  // Sharing
  shares: {
    share: '/api/v1/shares/share',
    list: (entityType: string, entityId: string) => `/api/v1/shares/${entityType}/${entityId}`,
    update: (shareId: string) => `/api/v1/shares/${shareId}`,
    remove: (shareId: string) => `/api/v1/shares/${shareId}`,
    sharedWithMe: '/api/v1/shares/shared-with-me',
    leave: (shareId: string) => `/api/v1/shares/leave/${shareId}`,
  },

  // Sync
  sync: {
    batch: '/api/v1/sync/batch',
    conflicts: '/api/v1/sync/conflicts',
    resolveConflict: (conflictId: string) => `/api/v1/sync/conflicts/${conflictId}/resolve`,
    health: '/api/v1/sync/health',
  },

  // Subscriptions
  subscriptions: {
    status: '/api/v1/subscriptions/status',
    plans: '/api/v1/subscriptions/plans',
    entitlements: (entitlement: string) => `/api/v1/subscriptions/entitlements/${entitlement}`,
    checkAction: '/api/v1/subscriptions/check-action',
    upgrade: '/api/v1/subscriptions/upgrade',
    cancel: '/api/v1/subscriptions/cancel',
    reactivate: '/api/v1/subscriptions/reactivate',
    history: '/api/v1/subscriptions/history',
  },

  // Search
  search: {
    global: '/api/v1/search',
    notes: '/api/v1/search/notes',
    suggestions: '/api/v1/search/suggestions',
  },

  // Health
  health: '/health',

  // Status endpoint 
  status: '/status',
};

// WebSocket Configuration
export const WEBSOCKET_CONFIG = {
  url: API_CONFIG.baseURL,
  options: {
    transports: ['websocket', 'polling'],
    timeout: 20000,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    maxReconnectionAttempts: 5,
  },
};

// Request timeout configurations
export const TIMEOUTS = {
  default: 30000, // 30 seconds
  upload: 300000, // 5 minutes for file uploads
  download: 60000, // 1 minute for downloads
  sync: 45000, // 45 seconds for sync operations
};

// Error codes from backend
export const API_ERROR_CODES = {
  AUTHENTICATION_FAILED: 'AUTHENTICATION_FAILED',
  AUTHENTICATION_REQUIRED: 'AUTHENTICATION_REQUIRED',
  AUTHORIZATION_ERROR: 'AUTHORIZATION_ERROR',
  SUBSCRIPTION_REQUIRED: 'SUBSCRIPTION_REQUIRED',
  INSUFFICIENT_SUBSCRIPTION: 'INSUFFICIENT_SUBSCRIPTION',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT_ERROR: 'CONFLICT_ERROR',
  RATE_LIMIT_ERROR: 'RATE_LIMIT_ERROR',
  SYNC_CONFLICT: 'SYNC_CONFLICT',
  STORAGE_ERROR: 'STORAGE_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ApiErrorCode = typeof API_ERROR_CODES[keyof typeof API_ERROR_CODES];

// API Response types
export interface ApiResponse<T = any> {
  data?: T;
  message?: string;
  error?: string;
  code?: ApiErrorCode;
  details?: any;
  timestamp?: string;
  path?: string;
  method?: string;
  requestId?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface ApiError {
  error: string;
  code?: ApiErrorCode;
  details?: any;
  timestamp: string;
  path: string;
  method: string;
  requestId?: string;
}