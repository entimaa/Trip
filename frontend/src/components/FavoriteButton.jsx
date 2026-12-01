import { Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useUI } from './UIProvider';
import { errorMessage } from '../utils/assets';

export default function FavoriteButton({ tour, className = '' }) {
  const { user } = useAuth();
  const { ids, toggle } = useFavorites();
  const { toast } = useUI();
  const navigate = useNavigate();
  if (user && user.role !== 'tourist') return null;
  const active = ids.has(String(tour._id));

  const onClick = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      const added = await toggle(tour);
      toast.success(added ? 'Saved to your favorites' : 'Removed from favorites');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not update favorites'));
    }
  };

  return (
    <button
      type="button"
      className={`favoriteBtn ${active ? 'active' : ''} ${className}`}
      aria-pressed={active}
      aria-label={active ? 'Remove from favorites' : 'Save to favorites'}
      onClick={onClick}
    >
      <Heart size={18} fill={active ? 'currentColor' : 'none'} />
    </button>
  );
}
