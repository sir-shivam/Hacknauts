import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('reliefloop_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('reliefloop_token')));

  const clearSession = useCallback(() => {
    localStorage.removeItem('reliefloop_token');
    localStorage.removeItem('reliefloop_user');
    setUser(null);
  }, []);

  const refreshMe = useCallback(async () => {
    const token = localStorage.getItem('reliefloop_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      const freshUser = res.data?.data?.user || null;
      if (freshUser) {
        localStorage.setItem('reliefloop_user', JSON.stringify(freshUser));
        setUser(freshUser);
      } else {
        clearSession();
      }
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: loggedUser } = res.data.data;
    localStorage.setItem('reliefloop_token', token);
    localStorage.setItem('reliefloop_user', JSON.stringify(loggedUser));
    setUser(loggedUser);
    return loggedUser;
  };

  const registerVolunteer = async ({ name, email, password, phone }) => {
    const res = await api.post('/auth/register', { name, email, password, phone });
    const { token, user: registeredUser } = res.data.data;
    localStorage.setItem('reliefloop_token', token);
    localStorage.setItem('reliefloop_user', JSON.stringify(registeredUser));
    setUser(registeredUser);
    return registeredUser;
  };

  const logout = () => {
    clearSession();
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, registerVolunteer, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
