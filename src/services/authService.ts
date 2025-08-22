import AsyncStorage from '@react-native-async-storage/async-storage';
import { httpClient } from './httpClient';
import { API_ENDPOINTS } from '../config/api';

export interface User {
  id: string;
  email: string;
  name?: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  image?: string;
  emailVerified?: boolean;
  isSubscribed: boolean;
  subscriptionType?: string;
  subscriptionExpires?: string;
  preferences: any;
  timezone: string;
  language: string;
  createdAt: string;
  lastLogin?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterData {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
  username?: string;
}

export interface LoginResponse {
  message: string;
  user: User;
  token: string;
  sessionToken?: string;
}

export interface RegisterResponse {
  message: string;
  user: User;
  token: string;
  sessionToken?: string;
}

class AuthService {
  private currentUser: User | null = null;
  private authListeners: Array<(user: User | null) => void> = [];

  constructor() {
    this.initializeAuth();
  }

  private async initializeAuth(): Promise<void> {
    try {
      // Load user from storage
      const userData = await AsyncStorage.getItem('current_user');
      if (userData) {
        this.currentUser = JSON.parse(userData);
        this.notifyListeners();
      }
    } catch (error) {
      console.error('Failed to initialize auth:', error);
    }
  }

  private async saveUser(user: User): Promise<void> {
    try {
      this.currentUser = user;
      await AsyncStorage.setItem('current_user', JSON.stringify(user));
      this.notifyListeners();
    } catch (error) {
      console.error('Failed to save user:', error);
    }
  }

  private async clearUser(): Promise<void> {
    try {
      this.currentUser = null;
      await AsyncStorage.removeItem('current_user');
      await httpClient.clearAuthTokens();
      this.notifyListeners();
    } catch (error) {
      console.error('Failed to clear user:', error);
    }
  }

  private notifyListeners(): void {
    this.authListeners.forEach(listener => listener(this.currentUser));
  }

  // Authentication methods
  async login(credentials: LoginCredentials): Promise<LoginResponse> {
    try {
      const response = await httpClient.post<LoginResponse>(
        API_ENDPOINTS.auth.login,
        credentials,
        { skipAuth: true }
      );

      // Save token and user
      await httpClient.setAuthTokens({ 
        accessToken: response.token, 
        refreshToken: response.sessionToken || response.token 
      });
      await this.saveUser(response.user);

      return response;
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    }
  }

  async register(data: RegisterData): Promise<RegisterResponse> {
    try {
      const response = await httpClient.post<RegisterResponse>(
        API_ENDPOINTS.auth.register,
        data,
        { skipAuth: true }
      );

      // Save token and user
      await httpClient.setAuthTokens({ 
        accessToken: response.token, 
        refreshToken: response.sessionToken || response.token 
      });
      await this.saveUser(response.user);

      return response;
    } catch (error) {
      console.error('Registration failed:', error);
      throw error;
    }
  }

  async logout(): Promise<void> {
    try {
      // Attempt to logout on server (don't wait for response)
      httpClient.post(API_ENDPOINTS.auth.logout).catch(console.error);
      
      // Clear local data
      await this.clearUser();
    } catch (error) {
      console.error('Logout error:', error);
      // Even if server logout fails, clear local data
      await this.clearUser();
    }
  }

  async forgotPassword(email: string): Promise<{ message: string }> {
    try {
      return await httpClient.post<{ message: string }>(
        API_ENDPOINTS.auth.forgotPassword,
        { email },
        { skipAuth: true }
      );
    } catch (error) {
      console.error('Forgot password failed:', error);
      throw error;
    }
  }

  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    try {
      return await httpClient.post<{ message: string }>(
        API_ENDPOINTS.auth.resetPassword,
        { token, password },
        { skipAuth: true }
      );
    } catch (error) {
      console.error('Reset password failed:', error);
      throw error;
    }
  }

  async verifyEmail(token: string): Promise<{ message: string }> {
    try {
      const response = await httpClient.post<{ message: string }>(
        API_ENDPOINTS.auth.verifyEmail,
        { token },
        { skipAuth: true }
      );

      // Update current user's email verification status
      if (this.currentUser) {
        const updatedUser = { ...this.currentUser, emailVerified: true };
        await this.saveUser(updatedUser);
      }

      return response;
    } catch (error) {
      console.error('Email verification failed:', error);
      throw error;
    }
  }

  async resendVerification(): Promise<{ message: string }> {
    try {
      return await httpClient.post<{ message: string }>(
        API_ENDPOINTS.auth.resendVerification
      );
    } catch (error) {
      console.error('Resend verification failed:', error);
      throw error;
    }
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
    try {
      return await httpClient.post<{ message: string }>(
        API_ENDPOINTS.auth.changePassword,
        { currentPassword, newPassword }
      );
    } catch (error) {
      console.error('Change password failed:', error);
      throw error;
    }
  }

  async getProfile(): Promise<User> {
    try {
      const response = await httpClient.get<{ user: User }>(
        API_ENDPOINTS.auth.profile
      );
      
      // Update local user data
      await this.saveUser(response.user);
      
      return response.user;
    } catch (error) {
      console.error('Get profile failed:', error);
      throw error;
    }
  }

  async updateProfile(updates: Partial<Pick<User, 'firstName' | 'lastName' | 'username' | 'timezone' | 'language' | 'preferences'>>): Promise<User> {
    try {
      const response = await httpClient.put<{ user: User }>(
        API_ENDPOINTS.auth.profile,
        updates
      );
      
      // Update local user data
      await this.saveUser(response.user);
      
      return response.user;
    } catch (error) {
      console.error('Update profile failed:', error);
      throw error;
    }
  }

  // Auth state management
  getCurrentUser(): User | null {
    return this.currentUser;
  }

  isAuthenticated(): boolean {
    return !!this.currentUser && httpClient.isAuthenticated();
  }

  isEmailVerified(): boolean {
    return this.currentUser?.emailVerified ?? false;
  }

  isSubscribed(): boolean {
    return this.currentUser?.isSubscribed ?? false;
  }

  getSubscriptionType(): string | undefined {
    return this.currentUser?.subscriptionType;
  }

  // Auth listeners
  addAuthListener(listener: (user: User | null) => void): () => void {
    this.authListeners.push(listener);
    
    // Return unsubscribe function
    return () => {
      const index = this.authListeners.indexOf(listener);
      if (index > -1) {
        this.authListeners.splice(index, 1);
      }
    };
  }

  // Utility methods
  getAuthHeaders(): Record<string, string> {
    const tokens = httpClient.getAuthTokens();
    return tokens ? { Authorization: `Bearer ${tokens.accessToken}` } : {};
  }

  async refreshUserData(): Promise<User | null> {
    if (!this.isAuthenticated()) {
      return null;
    }

    try {
      return await this.getProfile();
    } catch (error) {
      console.error('Failed to refresh user data:', error);
      return this.currentUser;
    }
  }

  // Social authentication methods
  async loginWithGoogle(idToken: string): Promise<LoginResponse> {
    try {
      const response = await httpClient.post<LoginResponse>(
        API_ENDPOINTS.auth.googleLogin,
        { idToken },
        { skipAuth: true }
      );

      // Save token and user
      await httpClient.setAuthTokens({ 
        accessToken: response.token, 
        refreshToken: response.sessionToken || response.token 
      });
      await this.saveUser(response.user);

      return response;
    } catch (error) {
      console.error('Google login failed:', error);
      throw error;
    }
  }

  async loginWithApple(identityToken: string, authorizationCode?: string): Promise<LoginResponse> {
    try {
      const response = await httpClient.post<LoginResponse>(
        API_ENDPOINTS.auth.appleLogin,
        { 
          identityToken,
          authorizationCode 
        },
        { skipAuth: true }
      );

      // Save token and user
      await httpClient.setAuthTokens({ 
        accessToken: response.token, 
        refreshToken: response.sessionToken || response.token 
      });
      await this.saveUser(response.user);

      return response;
    } catch (error) {
      console.error('Apple login failed:', error);
      throw error;
    }
  }

  // Helper method to handle auth errors
  async handleAuthError(error: any): Promise<void> {
    if (error.status === 401) {
      // Token expired or invalid, logout user
      await this.logout();
    }
  }
}

// Create singleton instance
export const authService = new AuthService();

// Export types for use in components
export type { User, AuthTokens, LoginCredentials, RegisterData };