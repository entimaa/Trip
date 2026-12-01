import { MapPin } from 'lucide-react';

export default function LocationMap({ location, title = 'First destination' }) {
  const place = String(location || '').trim();
  if (!place) return null;
  const query = encodeURIComponent(place);
  const mapUrl = `https://www.google.com/maps?q=${query}&output=embed`;
  const searchUrl = `https://www.google.com/maps/search/?api=1&query=${query}`;

  return (
    <section className="locationMapCard">
      <div className="locationMapHead">
        <div>
          <MapPin size={20} />
          <span>
            <small>{title}</small>
            <b>{place}</b>
          </span>
        </div>
        <a href={searchUrl} target="_blank" rel="noreferrer">
          Open map
        </a>
      </div>
      <iframe title={`${title}: ${place}`} src={mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      <p className="mapHint">The button opens the exact destination search in Google Maps.</p>
    </section>
  );
}
