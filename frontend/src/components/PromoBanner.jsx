import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Percent, X } from 'lucide-react';
import { usePricing } from '../context/PricingContext';

const KEY = 'tripstepPromoDismissed';
const readDismissed = () => {
  try {
    return sessionStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
};

/** Thin banner under the navbar announcing the strongest running campaign. */
export default function PromoBanner() {
  const { campaigns } = usePricing();
  const { pathname } = useLocation();
  const [dismissed, setDismissed] = useState(readDismissed);
  const campaign = [...(campaigns || [])].sort(
    (a, b) => (a.scope === 'all' ? -1 : 1) - (b.scope === 'all' ? -1 : 1) || b.percent - a.percent
  )[0];
  if (
    !campaign ||
    dismissed === campaign.id ||
    pathname === '/' ||
    pathname === '/tours' ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/guide')
  )
    return null;
  const ends = new Date(campaign.endsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const close = () => {
    try {
      sessionStorage.setItem(KEY, campaign.id);
    } catch {
      /* ignore */
    }
    setDismissed(campaign.id);
  };
  return (
    <div className="promoBanner" role="status">
      <Percent size={16} />
      <span>
        <b>
          {campaign.title} — {campaign.percent}% off {campaign.scope === 'all' ? 'all tours' : 'selected tours'}
        </b>
        {campaign.note && <span className="promoNote"> · {campaign.note}</span>} · until {ends}
      </span>
      <Link to="/tours">See tours</Link>
      <button type="button" aria-label="Hide offer" onClick={close}>
        <X size={15} />
      </button>
    </div>
  );
}
