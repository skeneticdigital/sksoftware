import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';

export interface UserPermissions {
  work_monitoring_enabled: boolean;
  task_monitoring_enabled: boolean;
  can_view_exam_results: boolean;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  userType: 'admin' | 'employee';
  role?: string;
  employee_code?: string;
  department_name?: string;
  designation?: string;
  profile_photo?: string;
  joining_date?: string;
  contact_number?: string;
  permissions?: UserPermissions;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  loginAdmin: (email: string, password: string) => Promise<void>;
  loginEmployee: (email: string, password: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem('sk_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    const token = localStorage.getItem('sk_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      localStorage.setItem('sk_user', JSON.stringify(data.user));
    } catch {
      localStorage.removeItem('sk_token');
      localStorage.removeItem('sk_user');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const loginAdmin = async (email: string, password: string) => {
    const { data } = await api.post('/auth/admin/login', { email, password });
    localStorage.setItem('sk_token', data.token);
    localStorage.setItem('sk_user', JSON.stringify(data.user));
    setUser(data.user);
  };

  const loginEmployee = async (email: string, password: string) => {
    const { data } = await api.post('/auth/employee/login', { email, password });
    localStorage.setItem('sk_token', data.token);
    localStorage.setItem('sk_user', JSON.stringify(data.user));
    setUser(data.user);
  };

  const logout = () => {
    localStorage.removeItem('sk_token');
    localStorage.removeItem('sk_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, loginAdmin, loginEmployee, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
