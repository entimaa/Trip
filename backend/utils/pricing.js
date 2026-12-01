// Pricing engine: group discounts by number of travelers + admin campaigns.
//
//   subtotal        = price per traveler × travelers
//   group discount  = best tier whose minTravelers ≤ travelers   (e.g. 4+ travelers → 5 %)
//   campaign        = best active admin campaign for this tour    (applied on the amount after the group discount)
//   total           = subtotal − group discount − campaign discount   (total discount never above MAX_TOTAL_PERCENT)
//
// The result is saved inside the booking when the request is sent, so later changes to
// campaigns never change the price of a request that already exists.
// Models are loaded lazily so the pure calculation can be unit-tested without a database.
const Setting = {
  findOne: (...a) => require('../models/Setting').findOne(...a),
  findOneAndUpdate: (...a) => require('../models/Setting').findOneAndUpdate(...a)
};
const Discount = { find: (...a) => require('../models/Discount').find(...a) };

const GROUP_KEY = 'groupDiscounts';
const MAX_TOTAL_PERCENT = 60;
const DEFAULT_GROUP = {
  enabled: true,
  tiers: [
    { minTravelers: 4, percent: 5 },
    { minTravelers: 6, percent: 10 },
    { minTravelers: 10, percent: 15 }
  ]
};

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;

function cleanTiers(tiers) {
  const list = (Array.isArray(tiers) ? tiers : [])
    .map((t) => ({ minTravelers: Math.round(Number(t.minTravelers)), percent: Number(t.percent) }))
    .filter((t) => Number.isFinite(t.minTravelers) && t.minTravelers >= 2 && t.minTravelers <= 20)
    .filter((t) => Number.isFinite(t.percent) && t.percent > 0 && t.percent <= 50);
  const unique = new Map();
  list.forEach((t) => unique.set(t.minTravelers, round2(t.percent)));
  return [...unique.entries()]
    .map(([minTravelers, percent]) => ({ minTravelers, percent }))
    .sort((a, b) => a.minTravelers - b.minTravelers);
}

async function getGroupSettings() {
  const doc = await Setting.findOne({ key: GROUP_KEY }).lean();
  if (!doc?.value) return { ...DEFAULT_GROUP, tiers: [...DEFAULT_GROUP.tiers] };
  return { enabled: doc.value.enabled !== false, tiers: cleanTiers(doc.value.tiers) };
}

async function saveGroupSettings({ enabled, tiers }, userId) {
  const value = { enabled: enabled !== false, tiers: cleanTiers(tiers) };
  await Setting.findOneAndUpdate({ key: GROUP_KEY }, { value, updatedBy: userId }, { upsert: true, new: true });
  return value;
}

function activeCampaignFilter(at = new Date()) {
  return { active: true, startsAt: { $lte: at }, endsAt: { $gte: at } };
}

const DAY = 24 * 60 * 60 * 1000;
const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/**
 * The window in which a campaign is running around a given moment.
 * One-time campaign → startsAt..endsAt.
 * Monthly campaign  → this month's day window (clamped to the month length and to the validity period).
 * Returns { start, end } for the current window, or null when it is not running at `at`.
 */
function currentWindow(c, at = new Date()) {
  const validFrom = new Date(c.startsAt);
  const validTo = new Date(c.endsAt);
  if (!c.active || at < validFrom || at > validTo) return null;
  if (c.recurrence !== 'monthly') return { start: validFrom, end: validTo };
  const y = at.getUTCFullYear();
  const m = at.getUTCMonth();
  const last = daysInMonth(y, m);
  const from = Math.min(Number(c.monthDayFrom) || 1, last);
  const to = Math.min(Number(c.monthDayTo) || last, last);
  const start = new Date(Math.max(Date.UTC(y, m, from), validFrom.getTime()));
  const end = new Date(Math.min(Date.UTC(y, m, to) + DAY - 1, validTo.getTime()));
  return at >= start && at <= end ? { start, end } : null;
}

/** Next window that starts after `at` (used for "next sale starts in…" teasers). */
function nextWindow(c, at = new Date()) {
  if (!c.active || at > new Date(c.endsAt)) return null;
  if (c.recurrence !== 'monthly')
    return new Date(c.startsAt) > at ? { start: new Date(c.startsAt), end: new Date(c.endsAt) } : null;
  for (let i = 0; i < 14; i += 1) {
    const probe = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + i, 1));
    const last = daysInMonth(probe.getUTCFullYear(), probe.getUTCMonth());
    const start = new Date(
      Date.UTC(probe.getUTCFullYear(), probe.getUTCMonth(), Math.min(Number(c.monthDayFrom) || 1, last))
    );
    const end = new Date(
      Date.UTC(probe.getUTCFullYear(), probe.getUTCMonth(), Math.min(Number(c.monthDayTo) || last, last)) + DAY - 1
    );
    const s = new Date(Math.max(start.getTime(), new Date(c.startsAt).getTime()));
    if (s > at && s <= new Date(c.endsAt))
      return { start: s, end: new Date(Math.min(end.getTime(), new Date(c.endsAt).getTime())) };
  }
  return null;
}

/** Campaigns running now, each with its current window (windowStart / windowEnd). */
async function getActiveCampaigns(at = new Date()) {
  const candidates = await Discount.find(activeCampaignFilter(at)).sort({ percent: -1, endsAt: 1 }).lean();
  return candidates
    .map((c) => ({ c, w: currentWindow(c, at) }))
    .filter(({ w }) => w)
    .map(({ c, w }) => ({ ...c, windowStart: w.start, windowEnd: w.end }));
}

/** The closest campaign that has not started yet (within 45 days). */
async function getUpcomingCampaign(at = new Date()) {
  const list = await Discount.find({ active: true, endsAt: { $gte: at } }).lean();
  return (
    list
      .map((c) => ({ ...c, next: nextWindow(c, at) }))
      .filter((c) => c.next && c.next.start - at <= 45 * DAY && !currentWindow(c, at))
      .sort((a, b) => a.next.start - b.next.start)[0] || null
  );
}

function campaignAppliesTo(campaign, tourId) {
  if (campaign.scope !== 'tours') return true;
  return (campaign.tours || []).some((id) => String(id) === String(tourId));
}

function groupPercentFor(travelers, group) {
  if (!group?.enabled) return 0;
  return (group.tiers || [])
    .filter((t) => travelers >= t.minTravelers)
    .reduce((best, t) => Math.max(best, t.percent), 0);
}

function nextTierFor(travelers, group) {
  if (!group?.enabled) return null;
  return (group.tiers || []).find((t) => t.minTravelers > travelers) || null;
}

/** Pure calculation, reused by the API, the booking route and the tests. */
function calculatePrice({ unitPrice, travelers, tourId, group, campaigns = [] }) {
  const count = Math.max(1, Math.round(Number(travelers) || 1));
  const price = Math.max(0, Number(unitPrice) || 0);
  const subtotal = round2(price * count);

  const groupPercent = groupPercentFor(count, group);
  const groupAmount = round2((subtotal * groupPercent) / 100);

  const campaign =
    campaigns.filter((c) => campaignAppliesTo(c, tourId)).sort((a, b) => b.percent - a.percent)[0] || null;
  const promoPercent = campaign ? Number(campaign.percent) : 0;
  let promoAmount = round2(((subtotal - groupAmount) * promoPercent) / 100);

  // Safety cap on the combined discount.
  const maxDiscount = round2((subtotal * MAX_TOTAL_PERCENT) / 100);
  if (groupAmount + promoAmount > maxDiscount) promoAmount = round2(Math.max(0, maxDiscount - groupAmount));

  const discountTotal = round2(groupAmount + promoAmount);
  const total = round2(subtotal - discountTotal);
  const next = nextTierFor(count, group);

  return {
    unitPrice: price,
    travelers: count,
    subtotal,
    groupPercent,
    groupAmount,
    promoId: campaign?._id || undefined,
    promoTitle: campaign?.title || '',
    promoNote: campaign?.note || '',
    promoPercent,
    promoAmount,
    promoEndsAt: campaign?.endsAt || null,
    discountTotal,
    total,
    nextTier: next
      ? { minTravelers: next.minTravelers, percent: next.percent, travelersToAdd: next.minTravelers - count }
      : null
  };
}

async function quoteForTour(tour, travelers, at = new Date()) {
  const [group, campaigns] = await Promise.all([getGroupSettings(), getActiveCampaigns(at)]);
  return calculatePrice({ unitPrice: tour.price, travelers, tourId: tour._id, group, campaigns });
}

module.exports = {
  DEFAULT_GROUP,
  MAX_TOTAL_PERCENT,
  cleanTiers,
  getGroupSettings,
  saveGroupSettings,
  getActiveCampaigns,
  activeCampaignFilter,
  currentWindow,
  nextWindow,
  getUpcomingCampaign,
  campaignAppliesTo,
  calculatePrice,
  quoteForTour
};
