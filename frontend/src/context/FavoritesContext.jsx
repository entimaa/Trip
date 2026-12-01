import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useAuth } from './AuthContext';

const FavoritesContext = createContext({
  ids: new Set(),
  items: [],
  toggle: async () => {},
  reload: () => {},
  enabled: false
});

/** Tourist favourites, shared by the tour cards, the details page and the Favorites page. */
export function FavoritesProvider({ children }) {
  const { user, API, authHeader } = useAuth();
  const enabled = user?.role === 'tourist';
  const [items, setItems] = useState([]);

  const reload = useCallback(async () => {
    if (!enabled) {
      setItems([]);
      return;
    }
    try {
      const { data } = await axios.get(`${API}/favorites`, authHeader());
      setItems(Array.isArray(data) ? data : []);
    } catch {
      setItems([]);
    }
  }, [enabled, API, authHeader]);

  useEffect(() => {
    reload();
  }, [reload]);

  const ids = useMemo(() => new Set(items.map((tour) => String(tour._id))), [items]);

  const toggle = useCallback(
    async (tour) => {
      const id = String(tour._id);
      const isFavorite = ids.has(id);
      setItems((list) => (isFavorite ? list.filter((t) => String(t._id) !== id) : [tour, ...list]));
      try {
        if (isFavorite) await axios.delete(`${API}/favorites/${id}`, authHeader());
        else await axios.post(`${API}/favorites/${id}`, {}, authHeader());
        return !isFavorite;
      } catch (error) {
        reload();
        throw error;
      }
    },
    [ids, API, authHeader, reload]
  );

  const value = useMemo(() => ({ ids, items, toggle, reload, enabled }), [ids, items, toggle, reload, enabled]);
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export const useFavorites = () => useContext(FavoritesContext);
