import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { API } from '../utils/assets';

/**
 * Public pricing data shared by the whole site:
 *  - group discount tiers and active admin campaigns   (GET /pricing/info)
 *  - last month's bookings per tour for social proof   (GET /pricing/popularity)
 */
const PricingContext = createContext({
  group: null,
  campaigns: [],
  popularity: { tours: {} },
  campaignFor: () => null,
  reload: () => {}
});

export function PricingProvider({ children }) {
  const [info, setInfo] = useState({ group: null, campaigns: [], upcoming: null });
  const [popularity, setPopularity] = useState({ tours: {} });

  const reload = useCallback(() => {
    axios
      .get(`${API}/pricing/info`)
      .then(({ data }) =>
        setInfo({ group: data.group, campaigns: data.campaigns || [], upcoming: data.upcoming || null })
      )
      .catch(() => {});
    axios
      .get(`${API}/pricing/popularity`)
      .then(({ data }) => setPopularity(data || { tours: {} }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const campaignFor = useCallback(
    (tourId) =>
      info.campaigns
        .filter((c) => c.scope === 'all' || (c.tours || []).includes(String(tourId)))
        .sort((a, b) => b.percent - a.percent)[0] || null,
    [info.campaigns]
  );

  const value = useMemo(() => ({ ...info, popularity, campaignFor, reload }), [info, popularity, campaignFor, reload]);
  return <PricingContext.Provider value={value}>{children}</PricingContext.Provider>;
}

export const usePricing = () => useContext(PricingContext);

export const monthName = (yyyyMm) => {
  if (!yyyyMm) return 'last month';
  const [y, m] = yyyyMm.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en', { month: 'long', timeZone: 'UTC' });
};
