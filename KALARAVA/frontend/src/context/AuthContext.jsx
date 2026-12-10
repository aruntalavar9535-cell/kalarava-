import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('kalarava_user'));
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('kalarava_token') || '');
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('kalarava_token')));
  const [toast, setToast] = useState(null);

  const notify = (message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
  };

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    authService
      .getMe()
      .then((res) => {
        setUser(res.user);
        localStorage.setItem('kalarava_user', JSON.stringify(res.user));
      })
      .catch(() => {
        localStorage.removeItem('kalarava_token');
        localStorage.removeItem('kalarava_user');
        setToken('');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const setSession = (newToken, newUser) => {
    localStorage.setItem('kalarava_token', newToken);
    localStorage.setItem('kalarava_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  };

  const updateUser = (updated) => {
    localStorage.setItem('kalarava_user', JSON.stringify(updated));
    setUser(updated);
  };

  const logout = () => {
    localStorage.removeItem('kalarava_token');
    localStorage.removeItem('kalarava_user');
    setToken('');
    setUser(null);
  };

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      toast,
      setToast,
      notify,
      setSession,
      updateUser,
      logout,
    }),
    [user, token, loading, toast]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
