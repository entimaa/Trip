import { Flame, TrendingUp } from 'lucide-react';
import { monthName, usePricing } from '../context/PricingContext';

/** "14 travelers booked this tour in October" — shown only when there is real data. */
export default function PopularityBadge({ tourId, detailed = false }) {
  const { popularity } = usePricing();
  const stats = popularity?.tours?.[String(tourId)];
  if (!stats || !stats.travelers) return null;
  const month = monthName(popularity.month);
  return (
    <div className={`popularityBadge ${detailed ? 'detailed' : ''}`}>
      <Flame size={16} />
      <span>
        <b>
          {stats.travelers} traveler{stats.travelers === 1 ? '' : 's'}
        </b>{' '}
        booked this tour in {month}
        {detailed && stats.sharePercent > 0 && (
          <>
            {' '}
            · <b>{stats.sharePercent}%</b> of all TripStep bookings that month
          </>
        )}
      </span>
      {stats.rank <= 3 && <em className="rankChip">Top {stats.rank}</em>}
      {detailed && stats.trendPercent > 0 && (
        <em className="trendChip">
          <TrendingUp size={13} /> +{stats.trendPercent}% vs. the month before
        </em>
      )}
    </div>
  );
}
