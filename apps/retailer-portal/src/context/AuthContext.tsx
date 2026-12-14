import React, { createContext, useContext, useState, useCallback } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { RoleName, User } from '../types';
import * as authService from '../services/authService';
import { AUTH_USER_STORAGE_KEY } from '../services/config';

interface AuthContextType {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  updateUser: (updated: User) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSession = authService.getPersistedSession();
  const [token, setToken] = useState<string | null>(initialSession.token);
  const [user, setUserState] = useState<User | null>(initialSession.user);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await authService.login(email, password);
    setToken(res.token);
    setUserState(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    await authService.logout();
    setToken(null);
    setUserState(null);
  }, []);

  const updateUser = useCallback((updated: User) => {
    setUserState(updated);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(updated));
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user),
        login,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const ProtectedRoute: React.FC<{
  allowedRoles?: RoleName[];
  children: React.ReactNode;
}> = ({ allowedRoles = ['RETAILER'], children }) => {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};
