import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getStoredToken, setStoredToken } from '../services/api.js';
import { authService } from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setOrganization(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await authService.getMe();
      setUser(res.data.user);
      setOrganization(res.data.organization);
      return res.data;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    if (getStoredToken()) {
      refreshUser();
    } else {
      // Attempt cookie-based session check silently
      authService
        .getMe()
        .then((res) => {
          setUser(res.data.user);
          setOrganization(res.data.organization);
        })
        .catch(() => {
          setUser(null);
          setOrganization(null);
        })
        .finally(() => setLoading(false));
    }
  }, [refreshUser]);

  useEffect(() => {
    const handleUnauthorized = () => clearSession();
    window.addEventListener('finsight:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('finsight:unauthorized', handleUnauthorized);
  }, [clearSession]);

  const register = useCallback(async (payload) => {
    const res = await authService.register(payload);
    setStoredToken(res.data.token);
    setUser(res.data.user);
    setOrganization(res.data.organization);
    return res.data;
  }, []);

  const login = useCallback(async (payload) => {
    const res = await authService.login(payload);
    setStoredToken(res.data.token);
    setUser(res.data.user);
    setOrganization(res.data.organization);
    return res.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Always clear local session even if server call fails
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const hasRole = useCallback(
    (...roles) => Boolean(user && roles.includes(user.role)),
    [user]
  );

  const hasPermission = useCallback(
    (permission) => Boolean(user?.permissions?.includes(permission)),
    [user]
  );

  const value = useMemo(
    () => ({
      user,
      organization,
      loading,
      isAuthenticated: Boolean(user),
      register,
      login,
      logout,
      refreshUser,
      setUser,
      setOrganization,
      hasRole,
      hasPermission,
    }),
    [user, organization, loading, register, login, logout, refreshUser, hasRole, hasPermission]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
