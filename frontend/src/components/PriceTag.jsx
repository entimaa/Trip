import { usePricing } from '../context/PricingContext';
import { money } from '../utils/assets';

/** Price per traveler, with the campaign price and a "-X%" badge when a campaign applies. */
export default function PriceTag({ tour, className = 'price' }) {
  const { campaignFor } = usePricing();
  const campaign = campaignFor(tour._id);
  const price = Number(tour.price || 0);
  if (!campaign) {
    return (
      <p className={className}>
        {money(price)}
        <small> / traveler</small>
      </p>
    );
  }
  const discounted = Math.round(price * (100 - campaign.percent)) / 100;
  return (
    <p className={`${className} discounted`} title={campaign.note || campaign.title}>
      <span className="oldPrice">{money(price)}</span>
      {money(discounted)}
      <small> / traveler</small>
      <span className="discountBadge">-{campaign.percent}%</span>
    </p>
  );
}
