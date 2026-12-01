import { Link } from 'react-router-dom';
import { Heart, MapPin, Star } from 'lucide-react';
import { useFavorites } from '../context/FavoritesContext';
import FavoriteButton from '../components/FavoriteButton';
import { imageOrFallback, money } from '../utils/assets';

export default function Favorites() {
  const { items } = useFavorites();
  return (
    <main className="page">
      <div className="pageTitle">
        <span className="eyebrow dark">Saved for later</span>
        <h2>My favorite tours</h2>
        <p>
          Tours you saved with the heart button. Availability can change, so check the live calendar before you decide.
        </p>
      </div>
      {items.length === 0 ? (
        <div className="emptyState">
          <Heart size={44} />
          <h3>No favorites yet</h3>
          <p>Tap the heart on any tour to keep it here.</p>
          <Link className="goldBtn" to="/tours">
            Browse tours
          </Link>
        </div>
      ) : (
        <div className="featuredGrid">
          {items.map((tour) => (
            <article key={tour._id} className="featuredCard">
              <FavoriteButton tour={tour} />
              <Link to={`/tours/${tour._id}`} className="featuredLink">
                <div className="featuredImage">
                  <img src={imageOrFallback(tour.image)} alt={tour.title} loading="lazy" />
                </div>
                <div className="featuredBody">
                  <span className="pill">
                    <MapPin size={14} />
                    {tour.city}
                  </span>
                  <h3>{tour.title}</h3>
                  <div className="featuredMeta">
                    <span>
                      <Star size={15} /> {Number(tour.guide?.rating || 0).toFixed(1)}
                    </span>
                    <b>
                      {money(tour.price)} <small>/ traveler</small>
                    </b>
                  </div>
                </div>
              </Link>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
