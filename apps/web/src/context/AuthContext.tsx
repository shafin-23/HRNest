import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { AuthUser, Company } from '../types/hrnest';

interface AuthContextValue {
  user: AuthUser | null;
  company: Company | null;
  loading: boolean;
  isAdminOrHR: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    companyName: string;
    industry: string;
    workWeek: string;
    fullName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  logout: () => void;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const token = localStorage.getItem('hrnest_token');
    if (!token) {
      setUser(null);
      setCompany(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get<{ user: AuthUser; company: Company }>('/auth/me');
      setUser(res.data.user);
      setCompany(res.data.company);
    } catch {
      localStorage.removeItem('hrnest_token');
      setUser(null);
      setCompany(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    const handleUnauthorized = () => {
      setUser(null);
      setCompany(null);
    };
    window.addEventListener('hrnest:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('hrnest:unauthorized', handleUnauthorized);
  }, [refreshSession]);

  const login = async (email: string, password: string) => {
    const res = await api.post<{ token: string; user: AuthUser; company: Company }>('/auth/login', {
      email,
      password,
    });
    localStorage.setItem('hrnest_token', res.data.token);
    setUser(res.data.user);
    setCompany(res.data.company);
  };

  const register = async (payload: {
    companyName: string;
    industry: string;
    workWeek: string;
    fullName: string;
    email: string;
    password: string;
  }) => {
    const res = await api.post<{ token: string; user: AuthUser; company: Company }>(
      '/auth/register',
      payload
    );
    localStorage.setItem('hrnest_token', res.data.token);
    setUser(res.data.user);
    setCompany(res.data.company);
  };

  const logout = () => {
    localStorage.removeItem('hrnest_token');
    setUser(null);
    setCompany(null);
  };

  const isAdminOrHR = user?.role === 'ADMIN' || user?.role === 'HR_MANAGER';

  return (
    <AuthContext.Provider
      value={{ user, company, loading, isAdminOrHR, login, register, logout, refreshSession }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
