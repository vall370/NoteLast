import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_CONFIG, API_ENDPOINTS, ApiResponse, ApiError, TIMEOUTS } from '../config/api';

interface RequestConfig {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers?: Record<string, string>;
  body?: any;
  timeout?: number;
  skipAuth?: boolean;
  retries?: number;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

class HttpClient {
  private baseURL: string;
  private defaultHeaders: Record<string, string>;
  private authTokens: AuthTokens | null = null;
  private refreshPromise: Promise<AuthTokens> | null = null;

  constructor() {
    this.baseURL = API_CONFIG.baseURL;
    this.defaultHeaders = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    this.loadTokens();
  }

  private async loadTokens(): Promise<void> {
    try {
      const tokens = await AsyncStorage.getItem('auth_tokens');
      if (tokens) {
        this.authTokens = JSON.parse(tokens);
      }
    } catch (error) {
      console.warn('Failed to load auth tokens:', error);
    }
  }

  private async saveTokens(tokens: AuthTokens): Promise<void> {
    try {
      this.authTokens = tokens;
      await AsyncStorage.setItem('auth_tokens', JSON.stringify(tokens));
    } catch (error) {
      console.error('Failed to save auth tokens:', error);
    }
  }

  private async clearTokens(): Promise<void> {
    try {
      this.authTokens = null;
      await AsyncStorage.removeItem('auth_tokens');
    } catch (error) {
      console.error('Failed to clear auth tokens:', error);
    }
  }

  private async refreshAccessToken(): Promise<AuthTokens> {
    // Prevent multiple simultaneous refresh requests
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    if (!this.authTokens?.refreshToken) {
      throw new Error('No refresh token available');
    }

    this.refreshPromise = this.makeRequest<{ tokens: AuthTokens }>(
      API_ENDPOINTS.auth.refresh,
      {
        method: 'POST',
        body: { refreshToken: this.authTokens.refreshToken },
        skipAuth: true,
      }
    ).then(response => {
      const tokens = response.tokens;
      this.saveTokens(tokens);
      this.refreshPromise = null;
      return tokens;
    }).catch(error => {
      this.refreshPromise = null;
      this.clearTokens();
      throw error;
    });

    return this.refreshPromise;
  }

  private async makeRequest<T>(
    url: string,
    config: RequestConfig = {}
  ): Promise<T> {
    const {
      method = 'GET',
      headers = {},
      body,
      timeout = TIMEOUTS.default,
      skipAuth = false,
      retries = API_CONFIG.retries,
    } = config;

    // Prepare headers
    const requestHeaders: Record<string, string> = {
      ...this.defaultHeaders,
      ...headers,
    };

    // Add authentication header
    if (!skipAuth && this.authTokens?.accessToken) {
      requestHeaders['Authorization'] = `Bearer ${this.authTokens.accessToken}`;
    }

    // Prepare request options
    const requestOptions: RequestInit = {
      method,
      headers: requestHeaders,
    };

    // Add body for non-GET requests
    if (body && method !== 'GET') {
      if (body instanceof FormData) {
        // Don't set Content-Type for FormData, let fetch handle it
        delete requestHeaders['Content-Type'];
        requestOptions.body = body;
      } else {
        requestOptions.body = JSON.stringify(body);
      }
    }

    // Create AbortController for timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    requestOptions.signal = controller.signal;

    const fullUrl = `${this.baseURL}${url}`;

    try {
      const response = await fetch(fullUrl, requestOptions);
      clearTimeout(timeoutId);

      // Handle different response status codes
      if (response.ok) {
        // Try to parse JSON, fallback to text
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const data = await response.json();
          return data;
        } else {
          const text = await response.text();
          return text as any;
        }
      }

      // Handle error responses
      let errorData: ApiError;
      try {
        errorData = await response.json();
      } catch {
        errorData = {
          error: response.statusText || 'Unknown error',
          timestamp: new Date().toISOString(),
          path: url,
          method,
        };
      }

      // Handle 401 Unauthorized - try to refresh token
      if (response.status === 401 && !skipAuth && this.authTokens?.refreshToken) {
        try {
          await this.refreshAccessToken();
          // Retry the original request with new token
          return this.makeRequest<T>(url, { ...config, retries: 0 });
        } catch (refreshError) {
          // Refresh failed, clear tokens and throw original error
          await this.clearTokens();
          throw new HttpError(errorData, response.status);
        }
      }

      throw new HttpError(errorData, response.status);

    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof HttpError) {
        throw error;
      }

      // Handle network errors, timeout, etc.
      if (error.name === 'AbortError') {
        throw new HttpError({
          error: 'Request timeout',
          timestamp: new Date().toISOString(),
          path: url,
          method,
        }, 408);
      }

      // Retry on network errors
      if (retries > 0 && this.shouldRetry(error)) {
        await this.delay(API_CONFIG.retryDelay);
        return this.makeRequest<T>(url, { ...config, retries: retries - 1 });
      }

      throw new HttpError({
        error: error.message || 'Network error',
        timestamp: new Date().toISOString(),
        path: url,
        method,
      }, 0);
    }
  }

  private shouldRetry(error: any): boolean {
    // Retry on network errors, but not on client errors (4xx)
    return !error.status || error.status >= 500;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Public API methods
  async get<T>(url: string, config: Omit<RequestConfig, 'method'> = {}): Promise<T> {
    return this.makeRequest<T>(url, { ...config, method: 'GET' });
  }

  async post<T>(url: string, data?: any, config: Omit<RequestConfig, 'method' | 'body'> = {}): Promise<T> {
    return this.makeRequest<T>(url, { ...config, method: 'POST', body: data });
  }

  async put<T>(url: string, data?: any, config: Omit<RequestConfig, 'method' | 'body'> = {}): Promise<T> {
    return this.makeRequest<T>(url, { ...config, method: 'PUT', body: data });
  }

  async patch<T>(url: string, data?: any, config: Omit<RequestConfig, 'method' | 'body'> = {}): Promise<T> {
    return this.makeRequest<T>(url, { ...config, method: 'PATCH', body: data });
  }

  async delete<T>(url: string, config: Omit<RequestConfig, 'method'> = {}): Promise<T> {
    return this.makeRequest<T>(url, { ...config, method: 'DELETE' });
  }

  // File upload with progress
  async uploadFile<T>(
    url: string,
    formData: FormData,
    onProgress?: (progress: number) => void
  ): Promise<T> {
    return new Promise(async (resolve, reject) => {
      const xhr = new XMLHttpRequest();

      // Set up progress tracking
      if (onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const progress = (event.loaded / event.total) * 100;
            onProgress(progress);
          }
        };
      }

      // Set up response handling
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve(response);
          } catch {
            resolve(xhr.responseText as any);
          }
        } else {
          try {
            const error = JSON.parse(xhr.responseText);
            reject(new HttpError(error, xhr.status));
          } catch {
            reject(new HttpError({
              error: xhr.statusText,
              timestamp: new Date().toISOString(),
              path: url,
              method: 'POST',
            }, xhr.status));
          }
        }
      };

      xhr.onerror = () => {
        reject(new HttpError({
          error: 'Network error',
          timestamp: new Date().toISOString(),
          path: url,
          method: 'POST',
        }, 0));
      };

      xhr.ontimeout = () => {
        reject(new HttpError({
          error: 'Request timeout',
          timestamp: new Date().toISOString(),
          path: url,
          method: 'POST',
        }, 408));
      };

      // Configure request
      xhr.open('POST', `${this.baseURL}${url}`);
      xhr.timeout = TIMEOUTS.upload;

      // Add authentication header
      if (this.authTokens?.accessToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${this.authTokens.accessToken}`);
      }

      // Send request
      xhr.send(formData);
    });
  }

  // Authentication methods
  async setAuthTokens(tokens: AuthTokens): Promise<void> {
    await this.saveTokens(tokens);
  }

  async clearAuthTokens(): Promise<void> {
    await this.clearTokens();
  }

  getAuthTokens(): AuthTokens | null {
    return this.authTokens;
  }

  isAuthenticated(): boolean {
    return !!this.authTokens?.accessToken;
  }
}

export class HttpError extends Error {
  public status: number;
  public data: ApiError;

  constructor(data: ApiError, status: number) {
    super(data.error);
    this.name = 'HttpError';
    this.data = data;
    this.status = status;
  }
}

// Create singleton instance
export const httpClient = new HttpClient();