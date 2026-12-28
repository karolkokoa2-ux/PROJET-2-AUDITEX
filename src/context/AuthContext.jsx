import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  getActiveBoutiqueId,
  getToken,
  setActiveBoutiqueId,
  setToken,
} from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [boutiques, setBoutiques] = useState([]);
  const [activeBoutique, setActiveBoutique] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((curr) => (curr && Date.now() - curr.id >= 3400 ? null : curr));
    }, 3600);
  }, []);

  const loadSession = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user);
      setBoutiques(data.boutiques || []);
      setActiveBoutique(data.activeBoutique || data.boutiques?.[0] || null);
      if (data.activeBoutique?.id && !getActiveBoutiqueId()) {
        setActiveBoutiqueId(data.activeBoutique.id);
      }
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
    const handleUnauth = () => {
      setUser(null);
      setBoutiques([]);
      setActiveBoutique(null);
    };
    window.addEventListener('auth:unauthorized', handleUnauth);
    return () => window.removeEventListener('auth:unauthorized', handleUnauth);
  }, [loadSession]);

  const login = async (email, password) => {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setToken(data.token);
    setUser(data.user);
    setBoutiques(data.boutiques || []);
    const targetBoutique =
      data.boutiques?.find((b) => b.id === data.user.boutique_id) || data.boutiques?.[0] || null;
    setActiveBoutique(targetBoutique);
    setActiveBoutiqueId(targetBoutique?.id || null);
    return data.user;
  };

  const logout = () => {
    setToken(null);
    setActiveBoutiqueId(null);
    setUser(null);
    setBoutiques([]);
    setActiveBoutique(null);
  };

  const switchBoutique = (boutiqueId) => {
    const found = boutiques.find((b) => Number(b.id) === Number(boutiqueId));
    if (!found) return;
    setActiveBoutiqueId(found.id);
    setActiveBoutique(found);
  };

  const refreshBoutiques = useCallback(async () => {
    try {
      const data = await apiFetch('/api/boutiques');
      setBoutiques(data.items || []);
      setActiveBoutique((curr) => {
        const updated = data.items?.find((b) => b.id === curr?.id);
        return updated || data.items?.[0] || null;
      });
    } catch {
      // ignore
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        boutiques,
        activeBoutique,
        loading,
        login,
        logout,
        switchBoutique,
        refreshBoutiques,
        notify,
        toast,
        dismissToast: () => setToast(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}
