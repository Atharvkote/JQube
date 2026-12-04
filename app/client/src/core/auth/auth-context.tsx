import React, { createContext, useState, useEffect, useCallback, useMemo } from 'react';
import { authService } from './auth-service';
import type { LoginDTO, RegisterDTO, User } from '@/types';
import { toast } from 'sonner';

// auth context value interface
export interface AuthContextValue {
  user: User | null;
  isLoggedIn: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  loading: boolean;
  login: (loginDTO: LoginDTO) => Promise<void>;
  register: (registerDTO: RegisterDTO) => Promise<void>;
  verifyEmail: (email: string, code: string) => Promise<boolean>;
  resendVerification: (email: string) => Promise<void>;
  updateProfile: (profileData: Partial<User>) => Promise<void>;
  logout: () => void;
}

// create auth context
export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// auth provider component props
interface AuthProviderProps {
  children: React.ReactNode;
}

// auth provider component
export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);

  // derived state: check if user is administrator
  const isAdmin = useMemo(() => {
    if (!user) return false;
    const roleLower = (user.role || '').toLowerCase();
    return roleLower === 'admin' || roleLower === 'administrator';
  }, [user]);

  // legacy state for backwards compatibility
  const isAuthenticated = isLoggedIn;

  // fetch profile if token exists on mount
  useEffect(() => {
    async function initializeAuth() {
      const token = localStorage.getItem('jqube_auth_token');
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await authService.getProfile();
        if (response.success && response.data) {
          setUser(response.data);
          setIsLoggedIn(true);
        } else {
          localStorage.removeItem('jqube_auth_token');
          localStorage.removeItem('jqube_user');
          setUser(null);
          setIsLoggedIn(false);
        }
      } catch (error) {
        console.error('Failed to restore session:', error);
        localStorage.removeItem('jqube_auth_token');
        localStorage.removeItem('jqube_user');
        setUser(null);
        setIsLoggedIn(false);
      } finally {
        setLoading(false);
      }
    }

    initializeAuth();
  }, []);

  // listen for session expiration events dispatched by Axios interceptor
  useEffect(() => {
    const handleAuthExpired = (event: Event) => {
      const customEvent = event as CustomEvent<{ message?: string }>;
      setUser(null);
      setIsLoggedIn(false);
      setLoading(false);
      toast.error('Session Expired', {
        description: customEvent.detail?.message || 'Your authentication session has expired. Please log in again.',
      });
    };

    window.addEventListener('jqube:auth-expired', handleAuthExpired);
    return () => {
      window.removeEventListener('jqube:auth-expired', handleAuthExpired);
    };
  }, []);

  // login action handler
  const login = useCallback(async (loginDTO: LoginDTO) => {
    try {
      setLoading(true);
      const response = await authService.login(loginDTO);
      if (response.success && response.data?.token) {
        localStorage.setItem('jqube_auth_token', response.data.token);
        setIsLoggedIn(true);

        const profileRes = await authService.getProfile();
        if (profileRes.success && profileRes.data) {
          setUser(profileRes.data);
          localStorage.setItem('jqube_user', JSON.stringify(profileRes.data));
        } else {
          const fallbackUser: User = {
            name: loginDTO.email.split('@')[0],
            username: loginDTO.email.split('@')[0],
            email: loginDTO.email,
            role: 'USER',
          };
          setUser(fallbackUser);
          localStorage.setItem('jqube_user', JSON.stringify(fallbackUser));
        }
        toast.success('Welcome back to JQube!');
      } else {
        throw new Error(response.message || 'Login failed. Please check credentials.');
      }
    } catch (error: any) {
      console.error('Login error:', error);
      const msg = error.response?.data?.message || error.message || 'Authentication failed. Please verify your credentials.';
      toast.error(msg);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  // register action handler
  const register = useCallback(async (registerDTO: RegisterDTO) => {
    try {
      setLoading(true);
      const response = await authService.register(registerDTO);
      if (response.success) {
        toast.success('Account created successfully!', {
          description: 'A 6-digit verification code has been dispatched to your email.',
        });
      } else {
        throw new Error(response.message || 'Registration failed.');
      }
    } catch (error: any) {
      console.error('Registration error:', error);
      const msg = error.response?.data?.message || error.message || 'Registration failed. Please try again.';
      toast.error(msg);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  // verify email action handler
  const verifyEmail = useCallback(async (email: string, code: string): Promise<boolean> => {
    try {
      setLoading(true);
      const response = await authService.verifyEmail(email, code);
      if (response.success) {
        toast.success('Email verified successfully! You may now sign in.');
        return true;
      }
      toast.error(response.message || 'Verification failed. Invalid code.');
      return false;
    } catch (error: any) {
      console.error('Email verification error:', error);
      const msg = error.response?.data?.message || error.message || 'Invalid or expired verification code.';
      toast.error(msg);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  // resend verification code action handler
  const resendVerification = useCallback(async (email: string) => {
    try {
      setLoading(true);
      const response = await authService.resendVerification(email);
      if (response.success) {
        toast.success('A fresh verification code has been dispatched to your email.');
      } else {
        toast.error(response.message || 'Failed to resend verification code.');
      }
    } catch (error: any) {
      console.error('Resend verification error:', error);
      const msg = error.response?.data?.message || error.message || 'Failed to resend code.';
      toast.error(msg);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  // update user profile
  const updateProfile = useCallback(async (profileData: Partial<User>) => {
    try {
      setLoading(true);
      const response = await authService.updateProfile(profileData);
      if (response.success && response.data) {
        setUser(response.data);
        localStorage.setItem('jqube_user', JSON.stringify(response.data));
        toast.success('Profile updated successfully!');
      } else {
        throw new Error(response.message || 'Failed to update profile.');
      }
    } catch (error: any) {
      console.error('Profile update error:', error);
      const msg = error.response?.data?.message || error.message || 'Failed to update profile.';
      toast.error(msg);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  // logout action handler
  const logout = useCallback(() => {
    localStorage.removeItem('jqube_auth_token');
    localStorage.removeItem('jqube_user');
    setUser(null);
    setIsLoggedIn(false);
    toast.success('Signed out of JQube workspace.');
  }, []);

  // memoize context value
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoggedIn,
      isAuthenticated,
      isAdmin,
      loading,
      login,
      register,
      verifyEmail,
      resendVerification,
      updateProfile,
      logout,
    }),
    [user, isLoggedIn, isAuthenticated, isAdmin, loading, login, register, verifyEmail, resendVerification, updateProfile, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
