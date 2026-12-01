const router = require('express').Router();
const User = require('../models/User');
const Booking = require('../models/Booking');
const Tour = require('../models/Tour');
const Review = require('../models/Review');
const Visitor = require('../models/Visitor');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const { protect, allowRoles } = require('../middleware/auth');
const { recomputeGuideRating } = require('../utils/reviewStats');
const { sendGuideReviewEmail } = require('../utils/emailService');

router.use(protect, allowRoles('admin'));

const notify = (user, title, message, link = '/', type = 'approval') =>
  Notification.create({ user, title, message, link, type }).catch(() => null);

const audit = (req, action, targetType, targetId, summary = '', metadata = {}) =>
  AuditLog.create({ actor: req.user._id, action, targetType, targetId, summary, metadata, ip: req.ip }).catch(
    () => null
  );

router.get('/stats', async (req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 7);
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);

  const [
    users,
    guides,
    tourists,
    pendingGuides,
    tours,
    bookings,
    reviews,
    visitorsToday,
    visitorsWeek,
    visitorsMonth,
    visitorsYear,
    completed
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'guide' }),
    User.countDocuments({ role: 'tourist' }),
    User.countDocuments({ role: 'guide', approvalStatus: 'pending' }),
    Tour.countDocuments(),
    Booking.countDocuments(),
    Review.countDocuments(),
    Visitor.countDocuments({ visitedAt: { $gte: dayStart } }),
    Visitor.countDocuments({ visitedAt: { $gte: weekStart } }),
    Visitor.countDocuments({ visitedAt: { $gte: monthStart } }),
    Visitor.countDocuments({ visitedAt: { $gte: yearStart } }),
    Booking.countDocuments({ status: 'completed' })
  ]);

  const avgRatingAgg = await Review.aggregate([{ $group: { _id: null, avg: { $avg: '$rating' } } }]);
  const revenueAgg = await Booking.aggregate([
    { $match: { paymentStatus: { $in: ['demo_paid', 'partially_refunded'] } } },
    {
      $project: {
        net: {
          $cond: [
            { $eq: ['$paymentStatus', 'partially_refunded'] },
            { $subtract: ['$totalPrice', { $ifNull: ['$cancellation.refundAmount', 0] }] },
            '$totalPrice'
          ]
        }
      }
    },
    { $group: { _id: null, total: { $sum: '$net' } } }
  ]);

  res.json({
    users,
    guides,
    tourists,
    pendingGuides,
    tours,
    bookings,
    completed,
    reviews,
    averageRating: Number((avgRatingAgg[0]?.avg || 0).toFixed(1)),
    demoRevenue: revenueAgg[0]?.total || 0,
    visitorsToday,
    visitorsWeek,
    visitorsMonth,
    visitorsYear
  });
});

router.get('/analytics/monthly', async (req, res) => {
  const start = new Date();
  start.setMonth(start.getMonth() - 11, 1);
  start.setHours(0, 0, 0, 0);

  const [visitors, bookings] = await Promise.all([
    Visitor.aggregate([
      { $match: { visitedAt: { $gte: start } } },
      { $group: { _id: { year: { $year: '$visitedAt' }, month: { $month: '$visitedAt' } }, total: { $sum: 1 } } },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]),
    Booking.aggregate([
      { $match: { createdAt: { $gte: start } } },
      {
        $group: {
          _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ])
  ]);

  const rows = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const v = visitors.find((x) => x._id.year === year && x._id.month === month);
    const b = bookings.find((x) => x._id.year === year && x._id.month === month);
    rows.push({
      label: d.toLocaleString('en', { month: 'short' }),
      visitors: v?.total || 0,
      bookings: b?.total || 0,
      completed: b?.completed || 0
    });
  }
  res.json(rows);
});

router.get('/users', async (req, res) => {
  const users = await User.find()
    .select('-password -resetPasswordCodeHash -resetPasswordExpires')
    .sort({ createdAt: -1 });
  res.json(users);
});
router.get('/guides/pending', async (req, res) => {
  const guides = await User.find({ role: 'guide', approvalStatus: 'pending' })
    .select('-password')
    .sort({ updatedAt: -1 });
  res.json(guides);
});
router.put('/guides/:id/approve', async (req, res) => {
  const guide = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'guide' },
    { isApproved: true, approvalStatus: 'approved', accountStatus: 'active' },
    { new: true, runValidators: true }
  );
  if (!guide) return res.status(404).json({ message: 'Guide not found' });
  await audit(req, 'GUIDE_APPROVED', 'User', guide._id, `Approved guide ${guide.name}`);
  await notify(
    guide._id,
    'Your guide profile is approved 🎉',
    'You can now publish tours and receive booking requests.',
    '/guide'
  );
  sendGuideReviewEmail(guide, true).catch((e) => console.error('Guide approval email failed:', e.message));
  res.json(guide);
});
router.put('/guides/:id/reject', async (req, res) => {
  const guide = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'guide' },
    { isApproved: false, approvalStatus: 'rejected' },
    { new: true, runValidators: true }
  );
  if (!guide) return res.status(404).json({ message: 'Guide not found' });
  await audit(req, 'GUIDE_REJECTED', 'User', guide._id, `Rejected guide ${guide.name}`);
  await notify(
    guide._id,
    'Guide profile needs changes',
    'An administrator did not approve your profile. Please update your details and contact support if needed.',
    '/profile'
  );
  sendGuideReviewEmail(guide, false).catch((e) => console.error('Guide rejection email failed:', e.message));
  res.json(guide);
});

router.put('/users/:id/status', async (req, res) => {
  if (String(req.params.id) === String(req.user._id))
    return res.status(400).json({ message: 'You cannot restrict your own admin account.' });
  const status = String(req.body.status || '').trim();
  const reason = String(req.body.reason || '').trim();
  if (!['active', 'suspended', 'banned'].includes(status))
    return res.status(400).json({ message: 'Invalid account status.' });
  if (status !== 'active' && reason.length < 3) return res.status(400).json({ message: 'Please provide a reason.' });
  const user = await User.findByIdAndUpdate(
    req.params.id,
    {
      accountStatus: status,
      suspendedAt: status === 'active' ? null : new Date(),
      suspensionReason: status === 'active' ? '' : reason
    },
    { new: true }
  ).select('-password');
  if (!user) return res.status(404).json({ message: 'User not found' });
  await audit(
    req,
    status === 'active' ? 'USER_REACTIVATED' : 'USER_RESTRICTED',
    'User',
    user._id,
    `${status}: ${user.name}`,
    { reason }
  );
  res.json(user);
});

router.get('/tours', async (_req, res) => {
  const tours = await Tour.find().populate('guide', 'name email image rating').sort({ createdAt: -1 });
  res.json(tours);
});

router.put('/tours/:id/moderation', async (req, res) => {
  const approvalStatus = String(req.body.approvalStatus || '').trim();
  const rejectionReason = String(req.body.rejectionReason || '').trim();
  if (!['pending', 'approved', 'rejected'].includes(approvalStatus))
    return res.status(400).json({ message: 'Invalid moderation status.' });
  if (approvalStatus === 'rejected' && rejectionReason.length < 3)
    return res.status(400).json({ message: 'A rejection reason is required.' });
  const tour = await Tour.findByIdAndUpdate(
    req.params.id,
    { approvalStatus, rejectionReason: approvalStatus === 'rejected' ? rejectionReason : '' },
    { new: true }
  ).populate('guide', 'name email');
  if (!tour) return res.status(404).json({ message: 'Tour not found' });
  await audit(req, `TOUR_${approvalStatus.toUpperCase()}`, 'Tour', tour._id, `${approvalStatus}: ${tour.title}`, {
    rejectionReason
  });
  if (tour.guide?._id && approvalStatus !== 'pending') {
    await notify(
      tour.guide._id,
      approvalStatus === 'approved' ? `Tour approved: ${tour.title}` : `Tour rejected: ${tour.title}`,
      approvalStatus === 'approved' ? 'Your tour is now visible to tourists.' : `Reason: ${rejectionReason}`,
      '/guide'
    );
  }
  res.json(tour);
});

router.get('/audit-logs', async (_req, res) => {
  const logs = await AuditLog.find().populate('actor', 'name email').sort({ createdAt: -1 }).limit(150);
  res.json(logs);
});

router.delete('/tours/:id', async (req, res) => {
  const linkedBookings = await Booking.countDocuments({ tour: req.params.id });
  if (linkedBookings > 0) {
    return res.status(409).json({ message: 'This tour has bookings and cannot be deleted.' });
  }
  const tour = await Tour.findById(req.params.id);
  if (!tour) return res.status(404).json({ message: 'Tour not found' });
  await Tour.findByIdAndDelete(req.params.id);
  await audit(req, 'TOUR_DELETED', 'Tour', tour._id, `Deleted tour ${tour.title}`);
  res.json({ message: 'Tour deleted' });
});

router.get('/bookings', async (req, res) => {
  const bookings = await Booking.find()
    .populate('tour')
    .populate('tourist guide', 'name email rating reviewCount touristRating touristReviewCount')
    .sort({ createdAt: -1 });
  res.json(bookings);
});

router.get('/guide-schedules', async (_req, res) => {
  try {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const tours = await Tour.find()
      .populate('guide', 'name email')
      .select('title guide availableDates durationDays startTime availableFrom availableUntil city');
    const pastBookings = await Booking.find({ startDate: { $lt: now } })
      .populate('guide', 'name email')
      .populate('tour', 'title city')
      .populate('tourist', 'name email')
      .sort({ startDate: -1 });
    const bookedStatuses = new Set(['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed']);
    const bookingKeys = new Map();
    pastBookings
      .filter((b) => bookedStatuses.has(b.status))
      .forEach((b) => {
        const key = `${b.tour?._id || b.tour}:${new Date(b.startDate).toISOString().slice(0, 10)}`;
        bookingKeys.set(key, (bookingKeys.get(key) || 0) + 1);
      });
    const future = tours.map((t) => ({
      guide: t.guide,
      tourId: t._id,
      tourTitle: t.title,
      city: t.city,
      durationDays: t.durationDays,
      startTime: t.startTime,
      availableFrom: t.availableFrom || t.startTime || '09:00',
      availableUntil: t.availableUntil || '18:00',
      openDates: (t.availableDates || [])
        .filter((x) => x.enabled !== false && new Date(x.date) >= now)
        .map((x) => x.date)
    }));
    const calendarArchive = [];
    tours.forEach((t) =>
      (t.availableDates || []).forEach((x) => {
        const d = new Date(x.date);
        if (d >= now) return;
        const date = d.toISOString().slice(0, 10);
        const count = bookingKeys.get(`${t._id}:${date}`) || 0;
        calendarArchive.push({
          guide: t.guide,
          tourId: t._id,
          tourTitle: t.title,
          city: t.city,
          date,
          month: date.slice(0, 7),
          status: count ? 'booked' : 'not_booked',
          bookings: count
        });
      })
    );
    res.json({
      futureSchedules: future,
      bookingHistory: pastBookings,
      calendarArchive: calendarArchive.sort((a, b) => b.date.localeCompare(a.date))
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

function parseReportMonth(value) {
  const month = String(value || '').trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [year, monthNumber] = month.split('-').map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 1));
  return { month, start, end };
}

function csvEscape(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

async function buildMonthlyGuideReport(monthValue, guideId = '') {
  const range = parseReportMonth(monthValue);
  if (!range) {
    const error = new Error('Month must use YYYY-MM format.');
    error.statusCode = 400;
    throw error;
  }

  const guideFilter = { role: 'guide' };
  if (guideId) guideFilter._id = guideId;
  const guides = await User.find(guideFilter)
    .select('name email approvalStatus accountStatus rating reviewCount')
    .sort({ name: 1 });
  const guideIds = guides.map((g) => g._id);
  const tourFilter = guideIds.length ? { guide: { $in: guideIds } } : { guide: { $in: [] } };

  const [tours, bookings] = await Promise.all([
    Tour.find(tourFilter).select('title city guide availableDates capacity startTime status'),
    Booking.find({ guide: { $in: guideIds }, startDate: { $gte: range.start, $lt: range.end } })
      .populate('tour', 'title city')
      .populate('tourist', 'name email')
      .select(
        'guide tour tourist startDate travelers status paymentStatus totalPrice ticketNumber startTime requestedMeetingTime confirmedMeetingTime cancellation createdAt'
      )
      .sort({ startDate: 1 })
  ]);

  const guideMap = new Map(guides.map((g) => [String(g._id), g]));
  const dayMap = new Map();
  const activeBookingStatuses = new Set([
    'accepted',
    'confirmed',
    'preparing',
    'guide_waiting',
    'in_progress',
    'completed'
  ]);

  tours.forEach((tour) => {
    (tour.availableDates || []).forEach((item) => {
      const date = new Date(item.date);
      if (date < range.start || date >= range.end) return;
      const keyDate = date.toISOString().slice(0, 10);
      const key = `${tour._id}:${keyDate}`;
      dayMap.set(key, {
        month: range.month,
        guideId: String(tour.guide),
        guideName: guideMap.get(String(tour.guide))?.name || 'Unknown guide',
        guideEmail: guideMap.get(String(tour.guide))?.email || '',
        tourId: String(tour._id),
        tourTitle: tour.title,
        city: tour.city,
        date: keyDate,
        enabled: item.enabled !== false,
        capacity: Number(tour.capacity || 20),
        bookings: []
      });
    });
  });

  // Bookings are added even when a legacy tour date was removed, so historical work is never hidden.
  bookings.forEach((booking) => {
    const date = new Date(booking.startDate).toISOString().slice(0, 10);
    const tourId = String(booking.tour?._id || booking.tour || 'unknown');
    const key = `${tourId}:${date}`;
    if (!dayMap.has(key)) {
      dayMap.set(key, {
        month: range.month,
        guideId: String(booking.guide),
        guideName: guideMap.get(String(booking.guide))?.name || 'Unknown guide',
        guideEmail: guideMap.get(String(booking.guide))?.email || '',
        tourId,
        tourTitle: booking.tour?.title || 'Archived tour',
        city: booking.tour?.city || '',
        date,
        enabled: false,
        capacity: 0,
        bookings: []
      });
    }
    dayMap.get(key).bookings.push(booking);
  });

  const days = [...dayMap.values()]
    .map((day) => {
      const validBookings = day.bookings.filter((b) => activeBookingStatuses.has(b.status));
      const travelers = validBookings.reduce((sum, b) => sum + Number(b.travelers || 0), 0);
      const revenue = day.bookings.reduce((sum, b) => {
        if (b.paymentStatus === 'demo_paid') return sum + Number(b.totalPrice || 0);
        if (b.paymentStatus === 'partially_refunded') {
          return sum + Math.max(0, Number(b.totalPrice || 0) - Number(b.cancellation?.refundAmount || 0));
        }
        return sum;
      }, 0);
      const status = validBookings.length ? 'booked' : day.enabled ? 'not_booked' : 'closed';
      return {
        month: day.month,
        guideId: day.guideId,
        guideName: day.guideName,
        guideEmail: day.guideEmail,
        date: day.date,
        status,
        tourId: day.tourId,
        tourTitle: day.tourTitle,
        city: day.city,
        enabled: day.enabled,
        capacity: day.capacity,
        bookingCount: validBookings.length,
        travelers,
        paidRevenue: Number(revenue.toFixed(2)),
        bookingStatuses: [...new Set(day.bookings.map((b) => b.status))],
        tickets: day.bookings.map((b) => b.ticketNumber).filter(Boolean),
        bookings: day.bookings.map((b) => ({
          id: String(b._id),
          ticketNumber: b.ticketNumber,
          touristName: b.tourist?.name || 'Deleted user',
          touristEmail: b.tourist?.email || '',
          status: b.status,
          paymentStatus: b.paymentStatus,
          travelers: Number(b.travelers || 0),
          totalPrice: Number(b.totalPrice || 0),
          meetingTime: b.confirmedMeetingTime || b.requestedMeetingTime || b.startTime || '',
          bookedAt: b.createdAt,
          active: activeBookingStatuses.has(b.status)
        }))
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.guideName.localeCompare(b.guideName));

  const summaries = guides.map((guide) => {
    const guideDays = days.filter((day) => day.guideId === String(guide._id));
    const guideBookings = bookings.filter((b) => String(b.guide) === String(guide._id));
    const openedDays = guideDays.filter((day) => day.enabled || day.status === 'booked');
    const bookedDays = guideDays.filter((day) => day.status === 'booked').length;
    const notBookedDays = guideDays.filter((day) => day.status === 'not_booked').length;
    const closedDays = guideDays.filter((day) => day.status === 'closed').length;
    const completed = guideBookings.filter((b) => b.status === 'completed').length;
    const cancelled = guideBookings.filter((b) => b.status === 'cancelled').length;
    const totalBookings = guideBookings.length;
    const travelers = guideDays.reduce((sum, day) => sum + day.travelers, 0);
    const revenue = guideDays.reduce((sum, day) => sum + day.paidRevenue, 0);
    return {
      guideId: String(guide._id),
      guideName: guide.name,
      email: guide.email,
      openedDays: openedDays.length,
      bookedDays,
      notBookedDays,
      closedDays,
      totalBookings,
      completed,
      cancelled,
      travelers,
      paidRevenue: Number(revenue.toFixed(2)),
      utilizationPercent: openedDays.length ? Number(((bookedDays / openedDays.length) * 100).toFixed(1)) : 0,
      rating: Number(guide.rating || 0),
      reviewCount: Number(guide.reviewCount || 0)
    };
  });

  const totals = {
    guides: summaries.length,
    openedDays: summaries.reduce((s, x) => s + x.openedDays, 0),
    bookedDays: summaries.reduce((s, x) => s + x.bookedDays, 0),
    notBookedDays: summaries.reduce((s, x) => s + x.notBookedDays, 0),
    totalBookings: summaries.reduce((s, x) => s + x.totalBookings, 0),
    travelers: summaries.reduce((s, x) => s + x.travelers, 0),
    paidRevenue: Number(summaries.reduce((s, x) => s + x.paidRevenue, 0).toFixed(2))
  };
  totals.utilizationPercent = totals.openedDays
    ? Number(((totals.bookedDays / totals.openedDays) * 100).toFixed(1))
    : 0;

  return { month: range.month, generatedAt: new Date(), totals, guides: summaries, days };
}

router.get('/reports/monthly-guide', async (req, res) => {
  try {
    const report = await buildMonthlyGuideReport(req.query.month, String(req.query.guideId || '').trim());
    res.json(report);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || 'Could not build monthly guide report.' });
  }
});

router.get('/reports/monthly-guide.csv', async (req, res) => {
  try {
    const guideId = String(req.query.guideId || '').trim();
    const report = await buildMonthlyGuideReport(req.query.month, guideId);
    const rows = [
      [
        'Month',
        'Guide',
        'Guide Email',
        'Date',
        'Day Status',
        'Tour',
        'City',
        'Capacity',
        'Bookings',
        'Travelers',
        'Paid Revenue',
        'Booking Statuses',
        'Tickets',
        'Tourists'
      ]
    ];
    report.days.forEach((day) =>
      rows.push([
        day.month,
        day.guideName,
        day.guideEmail,
        day.date,
        day.status,
        day.tourTitle,
        day.city,
        day.capacity,
        day.bookingCount,
        day.travelers,
        day.paidRevenue,
        day.bookingStatuses.join(' | '),
        day.tickets.join(' | '),
        day.bookings.map((b) => `${b.touristName} <${b.touristEmail}> (${b.status})`).join(' | ')
      ])
    );
    const csv = '\ufeff' + rows.map((row) => row.map(csvEscape).join(',')).join('\n');
    const suffix = guideId
      ? report.guides[0]?.guideName?.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'guide'
      : 'all-guides';
    const filename = `TripStep-guide-work-report-${report.month}-${suffix}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message || 'Could not export monthly guide report.' });
  }
});

router.get('/reviews', async (req, res) => {
  const reviews = await Review.find()
    .populate('tourist guide', 'name email')
    .populate('tour', 'title')
    .sort({ createdAt: -1 });
  const guideRatings = await Booking.find({ 'guideRatingForTourist.rating': { $exists: true } })
    .populate('tourist guide', 'name email')
    .populate('tour', 'title')
    .select('guideRatingForTourist tourist guide tour createdAt');
  res.json({ touristToGuide: reviews, guideToTourist: guideRatings });
});
router.delete('/reviews/:id', async (req, res) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ message: 'Review not found' });
    const guideId = review.guide;
    await Review.findByIdAndDelete(req.params.id);
    await recomputeGuideRating(guideId);
    await audit(req, 'REVIEW_DELETED', 'Review', review._id, 'Admin removed a review');
    res.json({ message: 'Review deleted and guide rating recalculated' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not delete review' });
  }
});

module.exports = router;
