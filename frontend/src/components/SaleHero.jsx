import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clock3, Sparkles } from 'lucide-react';
import { usePricing } from '../context/PricingContext';

const pad = (n) => String(n).padStart(2, '0');
const fmtRange = (a, b) => {
  const s = new Date(a);
  const e = new Date(b);
  const sameMonth = s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear();
  const day = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', timeZone: 'UTC' });
  const full = (d) =>
    d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return sameMonth ? `${day(s)} – ${full(e)}` : `${full(s)} – ${full(e)}`;
};

function useCountdown(target) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const left = Math.max(0, new Date(target).getTime() - now);
  return {
    left,
    d: Math.floor(left / 864e5),
    h: Math.floor((left % 864e5) / 36e5),
    m: Math.floor((left % 36e5) / 6e4),
    s: Math.floor((left % 6e4) / 1e3)
  };
}

function Countdown({ target, label }) {
  const { d, h, m, s } = useCountdown(target);
  return (
    <div className="saleCountdown" aria-label={`${label}: ${d} days ${h} hours ${m} minutes`}>
      <small>
        <Clock3 size={14} /> {label}
      </small>
      <div>
        {[
          [d, 'Days'],
          [h, 'Hours'],
          [m, 'Min'],
          [s, 'Sec']
        ].map(([v, l]) => (
          <span key={l}>
            <b>{pad(v)}</b>
            <em>{l}</em>
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Premium sale banner. Shows the strongest running campaign with a live countdown,
 * or a "coming soon" teaser for the next one. `preview` lets the admin see it before saving.
 */
export default function SaleHero({ preview, compact = false }) {
  const { campaigns, upcoming } = usePricing();
  const live =
    preview ||
    [...(campaigns || [])].sort(
      (a, b) => (a.scope === 'all' ? -1 : 1) - (b.scope === 'all' ? -1 : 1) || b.percent - a.percent
    )[0];

  if (!live && upcoming && !preview) {
    return (
      <section className={`saleTeaser theme-${upcoming.theme || 'crimson'}`}>
        <Sparkles size={18} />
        <span>
          Coming soon:{' '}
          <b>
            {upcoming.title} — {upcoming.percent}% off {upcoming.scope === 'all' ? 'all tours' : 'selected tours'}
          </b>{' '}
          · {fmtRange(upcoming.startsAt, upcoming.endsAt)}
        </span>
        <Countdown target={upcoming.startsAt} label="Starts in" />
      </section>
    );
  }
  if (!live) return null;

  return (
    <section
      className={`saleHero theme-${live.theme || 'crimson'} ${compact ? 'compact' : ''}`}
      aria-label="Current offer"
    >
      <div className="saleShine" aria-hidden="true" />
      <div className="saleCopy">
        <span className="saleKicker">
          <i /> Limited-time offer{live.recurrence === 'monthly' ? ' · every month' : ''}
        </span>
        <h2>{live.title}</h2>
        <div className="salePercent">
          <strong>
            -{live.percent}
            <sup>%</sup>
          </strong>
          <span>
            on {live.scope === 'all' ? <b>all tours</b> : <b>selected tours</b>}
            <br />
            for every traveler in the booking
          </span>
        </div>
        <p className="saleDates">
          <CalendarDays size={16} /> {fmtRange(live.startsAt, live.endsAt)}
        </p>
        {live.note && <p className="saleNote">{live.note}</p>}
        {!preview && (
          <Link to="/tours" className="saleCta">
            Browse discounted tours <ArrowRight size={17} />
          </Link>
        )}
      </div>
      <div className="saleAside">
        <Countdown target={live.endsAt} label="Offer ends in" />
        <p className="saleFine">Price is locked when you send your request. Combines with group discounts.</p>
      </div>
    </section>
  );
}
