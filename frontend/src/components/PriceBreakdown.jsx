import { Tag, Users } from 'lucide-react';
import { money } from '../utils/assets';

/**
 * Shows subtotal, group discount, campaign discount and total.
 * Accepts either a live quote from /pricing/quote or a saved booking (booking.pricing + totalPrice).
 */
export function pricingFromBooking(booking) {
  const p = booking?.pricing || {};
  const total = Number(booking?.totalPrice || 0);
  return {
    subtotal: p.subtotal ?? total,
    unitPrice: p.unitPrice,
    travelers: booking?.travelers,
    groupPercent: p.groupPercent || 0,
    groupAmount: p.groupAmount || 0,
    promoTitle: p.promoTitle || '',
    promoPercent: p.promoPercent || 0,
    promoAmount: p.promoAmount || 0,
    discountTotal: p.discountTotal || 0,
    total
  };
}

export default function PriceBreakdown({ quote, compact = false }) {
  if (!quote) return null;
  const hasDiscount = Number(quote.discountTotal || 0) > 0;
  return (
    <div className={`priceBreakdown ${compact ? 'compact' : ''}`}>
      {quote.unitPrice !== undefined && (
        <div>
          <span>
            {money(quote.unitPrice)} × {quote.travelers} traveler{quote.travelers === 1 ? '' : 's'}
          </span>
          <span>{money(quote.subtotal)}</span>
        </div>
      )}
      {quote.groupAmount > 0 && (
        <div className="saving">
          <span>
            <Users size={14} /> Group discount ({quote.groupPercent}%)
          </span>
          <span>−{money(quote.groupAmount)}</span>
        </div>
      )}
      {quote.promoAmount > 0 && (
        <div className="saving">
          <span>
            <Tag size={14} /> {quote.promoTitle || 'Campaign'} ({quote.promoPercent}%)
          </span>
          <span>−{money(quote.promoAmount)}</span>
        </div>
      )}
      <div className="total">
        <span>Total</span>
        <b>{money(quote.total)}</b>
      </div>
      {hasDiscount && !compact && <small className="youSave">You save {money(quote.discountTotal)} 🎉</small>}
    </div>
  );
}
