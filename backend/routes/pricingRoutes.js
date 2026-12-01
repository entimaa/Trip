const router = require('express').Router();
const mongoose = require('mongoose');
const Tour = require('../models/Tour');
const Booking = require('../models/Booking');
const { getGroupSettings, getActiveCampaigns, getUpcomingCampaign, quoteForTour } = require('../utils/pricing');

const COUNTED_STATUSES = ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'];

// GET /api/pricing/info — group tiers and the campaigns running now (public, no personal data)
router.get('/info', async (_req, res) => {
  const [group, campaigns, upcoming] = await Promise.all([
    getGroupSettings(),
    getActiveCampaigns(),
    getUpcomingCampaign()
  ]);
  res.json({
    group,
    serverTime: new Date(),
    upcoming: upcoming
      ? {
          id: upcoming._id,
          title: upcoming.title,
          percent: upcoming.percent,
          scope: upcoming.scope,
          startsAt: upcoming.next.start,
          endsAt: upcoming.next.end,
          theme: upcoming.theme || 'crimson'
        }
      : null,
    campaigns: campaigns.map((c) => ({
      id: c._id,
      title: c.title,
      note: c.note,
      percent: c.percent,
      scope: c.scope,
      tours: (c.tours || []).map(String),
      startsAt: c.windowStart,
      endsAt: c.windowEnd,
      recurrence: c.recurrence || 'none',
      theme: c.theme || 'crimson'
    }))
  });
});

// GET /api/pricing/quote?tourId=...&travelers=3 — live price shown in the booking form
router.get('/quote', async (req, res) => {
  if (!mongoose.isValidObjectId(req.query.tourId)) return res.status(400).json({ message: 'Invalid tour' });
  const tour = await Tour.findById(req.query.tourId).select('price capacity');
  if (!tour) return res.status(404).json({ message: 'Tour not found' });
  const travelers = Math.min(Math.max(1, Number(req.query.travelers) || 1), Math.max(1, Number(tour.capacity || 20)));
  res.json(await quoteForTour(tour, travelers));
});

function monthRange(offset) {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset + 1, 1));
  return { start, end };
}

// GET /api/pricing/popularity — how many travelers booked each tour last month (social proof)
let cache = { at: 0, data: null };
router.get('/popularity', async (_req, res) => {
  if (cache.data && Date.now() - cache.at < 5 * 60 * 1000) return res.json(cache.data);
  const last = monthRange(-1);
  const before = monthRange(-2);
  const aggregate = (range) =>
    Booking.aggregate([
      { $match: { status: { $in: COUNTED_STATUSES }, createdAt: { $gte: range.start, $lt: range.end } } },
      { $group: { _id: '$tour', bookings: { $sum: 1 }, travelers: { $sum: '$travelers' } } }
    ]);
  const [lastRows, beforeRows] = await Promise.all([aggregate(last), aggregate(before)]);
  const totalBookings = lastRows.reduce((sum, r) => sum + r.bookings, 0);
  const previous = new Map(beforeRows.map((r) => [String(r._id), r.travelers]));
  const ranked = [...lastRows].sort((a, b) => b.travelers - a.travelers);

  const tours = {};
  ranked.forEach((row, index) => {
    const prev = previous.get(String(row._id)) || 0;
    tours[String(row._id)] = {
      bookings: row.bookings,
      travelers: row.travelers,
      sharePercent: totalBookings ? Math.round((row.bookings / totalBookings) * 100) : 0,
      trendPercent: prev ? Math.round(((row.travelers - prev) / prev) * 100) : null,
      rank: index + 1
    };
  });
  const data = { month: last.start.toISOString().slice(0, 7), totalBookings, tours };
  cache = { at: Date.now(), data };
  res.json(data);
});

module.exports = router;
