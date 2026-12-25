import React, { createContext, useCallback, useEffect, useState } from 'react';
import { authService } from '@/services/authService';
import { pushService } from '@/services/pushService';
import { setSessionExpiredHandler } from '@/services/api';
import { tokenStorage } from '@/utils/storage';
import { useToast } from './ToastContext';
import type {
  LoginCredentials,
  RegisterStudentPayload,
  User,
  UserProfile,
} from '@/types/auth';

export interface AuthContextValue {
  user: User | null;
  profile: UserProfile;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<User>;
  registerStudent: (payload: RegisterStudentPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const toast = useToast();

  const clearLocalSession = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
    setProfile(null);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      clearLocalSession();
      toast.info('Session expired', 'Please sign in again to continue.');
    });
    return () => setSessionExpiredHandler(null);
  }, [clearLocalSession, toast]);

  const refreshSession = useCallback(async () => {
    const existingAccess = tokenStorage.getAccessToken();
    const existingRefresh = tokenStorage.getRefreshToken();
    if (!existingAccess && !existingRefresh) {
      setIsLoading(false);
      return;
    }

    try {
      const res = await authService.getMe();
      setUser(res.data.user);
      setProfile(res.data.profile);
    } catch {
      clearLocalSession();
    } finally {
      setIsLoading(false);
    }
  }, [clearLocalSession]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (credentials: LoginCredentials): Promise<User> => {
    const res = await authService.login(credentials);
    tokenStorage.setAccessToken(res.data.accessToken);
    tokenStorage.setRefreshToken(res.data.refreshToken);
    setUser(res.data.user);
    setProfile(res.data.profile);
    return res.data.user;
  }, []);

  const registerStudent = useCallback(
    async (payload: RegisterStudentPayload): Promise<User> => {
      const res = await authService.registerStudent(payload);
      tokenStorage.setAccessToken(res.data.accessToken);
      tokenStorage.setRefreshToken(res.data.refreshToken);
      setUser(res.data.user);
      setProfile(res.data.profile);
      return res.data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    const refreshToken = tokenStorage.getRefreshToken();
    try {
      await pushService.disableCurrentDevice().catch(() => {});
      await authService.logout(refreshToken);
    } catch {
      // Clear local session even if server already invalidated the token
    } finally {
      clearLocalSession();
    }
  }, [clearLocalSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        registerStudent,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
