import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { API } from '../utils/assets';

const AuthContext = createContext(null);

// Endpoints whose 401 means "wrong credentials", not "session expired".
const AUTH_FORM_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/verify-reset-code',
  '/auth/reset-password',
  '/auth/change-password'
];

function readStoredUser() {
  try {
    const value = localStorage.getItem('user');
    return value ? JSON.parse(value) : null;
  } catch (error) {
    console.warn('Invalid saved user data. Clearing local session.', error);
    try {
      localStorage.removeItem('user');
      localStorage.removeItem('token');
    } catch {
      /* storage unavailable */
    }
    return null;
  }
}

function readStoredToken() {
  try {
    return localStorage.getItem('token') || '';
  } catch {
    return '';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [token, setToken] = useState(readStoredToken);

  const saveAuth = useCallback((data) => {
    if (!data?.token || !data?.user) throw new Error('Invalid authentication response');
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
  }, []);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem('user');
      localStorage.removeItem('token');
    } catch {
      /* ignore */
    }
    setUser(null);
    setToken('');
  }, []);

  const login = useCallback(
    async (email, password) => {
      const { data } = await axios.post(`${API}/auth/login`, { email, password });
      saveAuth(data);
      return data.user;
    },
    [saveAuth]
  );

  const register = useCallback(
    async (form) => {
      const { data } = await axios.post(`${API}/auth/register`, form);
      saveAuth(data);
      return data.user;
    },
    [saveAuth]
  );

  const updateStoredUser = useCallback((patch) => {
    setUser((current) => {
      const next = { ...(current || {}), ...patch };
      try {
        localStorage.setItem('user', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // Refresh the saved user from the server (approval status, name, photo...).
  useEffect(() => {
    if (!token) return;
    axios
      .get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => data?.user && updateStoredUser(data.user))
      .catch(() => {});
  }, [token, updateStoredUser]);

  // Global guard: an expired/invalid token signs the user out and opens the login page.
  useEffect(() => {
    const id = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const status = error?.response?.status;
        const url = String(error?.config?.url || '');
        const isAuthForm = AUTH_FORM_ENDPOINTS.some((path) => url.includes(path));
        const sentToken = Boolean(error?.config?.headers?.Authorization);
        if (status === 401 && sentToken && !isAuthForm) {
          logout();
          if (!window.location.pathname.startsWith('/login')) {
            window.location.assign(`/login?expired=1&next=${encodeURIComponent(window.location.pathname)}`);
          }
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(id);
  }, [logout]);

  const authHeader = useCallback(() => ({ headers: token ? { Authorization: `Bearer ${token}` } : {} }), [token]);

  const value = useMemo(
    () => ({ user, token, login, register, logout, authHeader, API, updateStoredUser, saveAuth }),
    [user, token, login, register, logout, authHeader, updateStoredUser, saveAuth]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
