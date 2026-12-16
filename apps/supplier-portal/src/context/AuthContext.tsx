import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { PortalUser } from '../types';
import { authService } from '../services/authService';
import { portalService } from '../services/portalService';

interface AuthContextValue {
  token: string | null;
  user: PortalUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<PortalUser>;
  logout: () => void;
  switchUser: (nextUser: PortalUser) => void;
  setSession: (token: string, nextUser: PortalUser) => void;
  refreshUser: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => authService.getToken());
  const [user, setUser] = useState<PortalUser | null>(() => authService.getCurrentUser());

  const refreshUser = useCallback(() => {
    setToken(authService.getToken());
    setUser(authService.getCurrentUser());
  }, []);

  useEffect(() => {
    const unsubscribe = portalService.subscribe(() => {
      refreshUser();
    });
    return unsubscribe;
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string): Promise<PortalUser> => {
    const res = await authService.login(email, password);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    authService.logout();
    setToken(null);
    setUser(null);
  }, []);

  const switchUser = useCallback((nextUser: PortalUser) => {
    const res = authService.switchDemoUser(nextUser);
    setToken(res.token);
    setUser(res.user);
  }, []);

  const setSession = useCallback((nextToken: string, nextUser: PortalUser) => {
    authService.setSession(nextToken, nextUser);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(user),
        login,
        logout,
        switchUser,
        setSession,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
