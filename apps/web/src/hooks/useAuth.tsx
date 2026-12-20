import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserSummary } from '@civicpulse/shared';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/query-client';

interface AuthContextValue {
  user: UserSummary | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserSummary>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<UserSummary>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: UserSummary }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ user: UserSummary }>('/api/auth/login', {
      method: 'POST',
      json: { email, password },
    });
    setUser(data.user);
    queryClient.clear();
    return data.user;
  }, []);

  const register = useCallback(
    async (payload: { fullName: string; email: string; password: string; phone?: string }) => {
      const data = await apiRequest<{ user: UserSummary }>('/api/auth/register', {
        method: 'POST',
        json: payload,
      });
      setUser(data.user);
      queryClient.clear();
      return data.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      queryClient.clear();
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refresh, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function defaultRouteForRole(role: UserSummary['role']): string {
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'AUTHORITY':
      return '/authority';
    case 'CITIZEN':
    default:
      return '/dashboard';
  }
}
