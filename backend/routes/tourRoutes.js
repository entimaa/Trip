const router = require('express').Router();

const Tour = require('../models/Tour');

const User = require('../models/User');
const Booking = require('../models/Booking');
const Notification = require('../models/Notification');
const { sendCancellationEmail } = require('../utils/sendBookingEmail');
const { guideCancellationPolicy } = require('../utils/cancellationPolicy');

const tourUpload = require('../middleware/tourUpload');
const { parseDateOnly, dateKey, todayDateOnly, addDaysDateOnly } = require('../utils/dateOnly');

function parseItinerary(value) {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return String(value || '')
    .split(/\r?\n|\|/)
    .map((v) => v.trim())
    .filter(Boolean);
}

function parseMeetingPoints(value, legacyMeetingPoint = '') {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = [];
    }
  }
  if (!Array.isArray(raw)) raw = [];
  const points = raw
    .map((item) => ({
      label: String(item?.label || item?.name || '').trim(),
      address: String(item?.address || item?.label || item?.name || '').trim(),
      travelFromAirportMinutes: Math.min(240, Math.max(0, Number(item?.travelFromAirportMinutes ?? 30) || 0))
    }))
    .filter((item) => item.label && item.address)
    .slice(0, 10);
  if (!points.length && String(legacyMeetingPoint || '').trim()) {
    const fallback = String(legacyMeetingPoint).trim();
    points.push({ label: fallback, address: fallback, travelFromAirportMinutes: 30 });
  }
  return points;
}

function validTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));
}
function timeMinutes(value) {
  const [h, m] = String(value || '')
    .split(':')
    .map(Number);
  return h * 60 + m;
}

function parseAvailableDates(value) {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = raw.split(',');
    }
  }
  if (!Array.isArray(raw)) return [];
  const today = todayDateOnly();
  const horizon = addDaysDateOnly(today, 60);
  const unique = new Map();
  raw.forEach((item) => {
    const date = parseDateOnly(item?.date || item);
    if (!date || date < today || date > horizon) return;
    unique.set(dateKey(date), { date, enabled: item?.enabled !== false });
  });
  return [...unique.values()].sort((a, b) => a.date - b.date);
}

const { protect, allowRoles } = require('../middleware/auth');

// GET PUBLIC TOURS
// Supports old database records that were created before status/publishing fields existed.
router.get('/', async (req, res) => {
  try {
    const tours = await Tour.find({
      $and: [
        { $or: [{ status: 'active' }, { status: { $exists: false } }] },
        { $or: [{ isPublished: true }, { isPublished: { $exists: false } }] },
        { $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] }
      ]
    })
      .populate('guide', 'name image languages cities rating pricePerDay role isApproved approvalStatus accountStatus')
      .sort({ createdAt: -1 });

    const visibleTours = tours.filter((tour) => {
      if (!tour.guide || tour.guide.role !== 'guide') return false;

      // Preserve compatibility with old approved guide records that may not have
      // approvalStatus, while still hiding explicitly pending/rejected guides.
      const guideApproved =
        tour.guide.isApproved === true ||
        (tour.guide.isApproved !== false && !tour.guide.approvalStatus) ||
        tour.guide.approvalStatus === 'approved';

      const guideActive = !tour.guide.accountStatus || tour.guide.accountStatus === 'active';
      return guideApproved && guideActive;
    });

    res.status(200).json(visibleTours);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load tours' });
  }
});

// MY TOURS

router.get(
  '/my',

  protect,

  allowRoles('guide'),

  async (req, res) => {
    const tours = await Tour.find({
      guide: req.user._id
    }).sort({ createdAt: -1 });

    res.json(tours);
  }
);

// Past calendar archive for the signed-in guide. Past open dates are never lost;
// they are labelled booked / not_booked and grouped by month in the UI.
router.get('/my/calendar-history', protect, allowRoles('guide'), async (req, res) => {
  try {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const tours = await Tour.find({ guide: req.user._id }).select('title city availableDates');
    const bookings = await Booking.find({
      guide: req.user._id,
      startDate: { $lt: now },
      status: { $in: ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'] }
    }).select('tour startDate travelers status ticketNumber');
    const bookingMap = new Map();
    bookings.forEach((b) => {
      const key = `${b.tour}:${new Date(b.startDate).toISOString().slice(0, 10)}`;
      const existing = bookingMap.get(key) || [];
      existing.push(b);
      bookingMap.set(key, existing);
    });
    const days = [];
    tours.forEach((t) =>
      (t.availableDates || []).forEach((item) => {
        const d = new Date(item.date);
        if (d >= now) return;
        const date = d.toISOString().slice(0, 10);
        const matches = bookingMap.get(`${t._id}:${date}`) || [];
        days.push({
          tourId: t._id,
          tourTitle: t.title,
          city: t.city,
          date,
          month: date.slice(0, 7),
          status: matches.length ? 'booked' : 'not_booked',
          bookings: matches.length,
          travelers: matches.reduce((sum, b) => sum + Number(b.travelers || 0), 0)
        });
      })
    );
    res.json(days.sort((a, b) => b.date.localeCompare(a.date)));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUBLIC TOUR DETAILS
router.get('/:id', async (req, res) => {
  try {
    const tour = await Tour.findOne({
      _id: req.params.id,
      $and: [
        { $or: [{ status: 'active' }, { status: { $exists: false } }] },
        { $or: [{ isPublished: true }, { isPublished: { $exists: false } }] },
        { $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }] }
      ]
    }).populate(
      'guide',
      'name image coverImage bio languages cities specialties gallery rating reviewCount pricePerDay experienceYears role isApproved approvalStatus accountStatus'
    );

    if (!tour || !tour.guide || tour.guide.role !== 'guide') {
      return res.status(404).json({ message: 'Tour not found' });
    }

    const guideApproved =
      tour.guide.isApproved === true ||
      (tour.guide.isApproved !== false && !tour.guide.approvalStatus) ||
      tour.guide.approvalStatus === 'approved';

    const guideActive = !tour.guide.accountStatus || tour.guide.accountStatus === 'active';
    if (!guideApproved || !guideActive) return res.status(404).json({ message: 'Tour not found' });
    res.json(tour);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load tour' });
  }
});

// CREATE TOUR WITH IMAGE
router.post(
  '/',
  protect,
  allowRoles('guide'),
  tourUpload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'video', maxCount: 1 }
  ]),
  async (req, res) => {
    try {
      const guide = await User.findById(req.user._id);
      if (
        !guide ||
        guide.role !== 'guide' ||
        guide.accountStatus !== 'active' ||
        guide.isApproved !== true ||
        guide.approvalStatus !== 'approved'
      ) {
        return res.status(403).json({ message: 'Your guide profile is waiting for admin approval or is not active' });
      }

      const title = String(req.body.title || '').trim();
      const city = String(req.body.city || '').trim();
      const description = String(req.body.description || '').trim();
      const duration = String(req.body.duration || '').trim();
      const meetingPoint = String(req.body.meetingPoint || '').trim();
      const startTime = String(req.body.startTime || req.body.availableFrom || '09:00').trim();
      const availableFrom = String(req.body.availableFrom || startTime || '09:00').trim();
      const availableUntil = String(req.body.availableUntil || '18:00').trim();
      const airportBufferMinutes = Number(req.body.airportBufferMinutes ?? 90);
      const slotMinutes = Number(req.body.slotMinutes || 30);
      const meetingPoints = parseMeetingPoints(req.body.meetingPoints, meetingPoint);
      const price = Number(req.body.price);
      const capacity = Number(req.body.capacity || 20);
      const durationDays = Number(req.body.durationDays || 1);

      if (!title || !city || !description || !duration)
        return res.status(400).json({ message: 'Title, city, description and duration are required' });
      if (!Number.isFinite(price) || price < 0)
        return res.status(400).json({ message: 'Price must be a positive number' });
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20)
        return res.status(400).json({ message: 'Capacity must be between 1 and 20 travelers' });
      if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 30)
        return res.status(400).json({ message: 'Duration days must be between 1 and 30' });
      if (!validTime(startTime) || !validTime(availableFrom) || !validTime(availableUntil))
        return res.status(400).json({ message: 'Guide hours must use HH:MM format' });
      if (timeMinutes(availableFrom) >= timeMinutes(availableUntil))
        return res.status(400).json({ message: 'Available until must be later than available from' });
      if (!Number.isFinite(airportBufferMinutes) || airportBufferMinutes < 30 || airportBufferMinutes > 240)
        return res.status(400).json({ message: 'Airport buffer must be between 30 and 240 minutes' });
      if (![30, 60].includes(slotMinutes))
        return res.status(400).json({ message: 'Meeting slot must be 30 or 60 minutes' });
      if (!meetingPoints.length) return res.status(400).json({ message: 'Add at least one meeting point' });

      const tour = await Tour.create({
        title,
        city,
        description,
        price,
        duration,
        image: req.files?.image?.[0] ? `/uploads/${req.files.image[0].filename}` : '',
        video: req.files?.video?.[0] ? `/uploads/${req.files.video[0].filename}` : '',
        guide: req.user._id,
        status: 'active',
        isPublished: true,
        approvalStatus: 'pending',
        capacity,
        videoUrl: String(req.body.videoUrl || '').trim(),
        durationDays,
        startTime: availableFrom,
        availableFrom,
        availableUntil,
        slotMinutes,
        airportBufferMinutes,
        meetingPoint: meetingPoints[0].address,
        meetingPoints,
        itinerary: parseItinerary(req.body.itinerary),
        availableDates: parseAvailableDates(req.body.availableDates)
      });

      res.status(201).json(tour);
    } catch (error) {
      const status = ['ValidationError', 'CastError'].includes(error?.name) ? 400 : 500;
      res.status(status).json({ message: error.message || 'Could not create tour' });
    }
  }
);

// UPDATE TOUR
router.put(
  '/:id',
  protect,
  allowRoles('guide'),
  tourUpload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'video', maxCount: 1 }
  ]),
  async (req, res) => {
    try {
      const existingTour = await Tour.findOne({
        _id: req.params.id,
        guide: req.user._id,
        status: { $ne: 'cancelled' }
      });
      if (!existingTour) return res.status(404).json({ message: 'Active tour not found' });

      const allowedFields = [
        'title',
        'city',
        'description',
        'price',
        'duration',
        'capacity',
        'isPublished',
        'videoUrl',
        'durationDays',
        'startTime',
        'meetingPoint',
        'availableFrom',
        'availableUntil',
        'airportBufferMinutes',
        'slotMinutes'
      ];
      const updates = {};

      for (const field of allowedFields) {
        if (req.body[field] === undefined) continue;
        if (
          [
            'title',
            'city',
            'description',
            'duration',
            'videoUrl',
            'startTime',
            'meetingPoint',
            'availableFrom',
            'availableUntil'
          ].includes(field)
        ) {
          updates[field] = String(req.body[field]).trim();
        } else if (field === 'isPublished') {
          updates[field] = req.body[field] === true || req.body[field] === 'true';
        } else {
          updates[field] = Number(req.body[field]);
        }
      }

      if (updates.title !== undefined && !updates.title)
        return res.status(400).json({ message: 'Tour title cannot be empty' });
      if (updates.city !== undefined && !updates.city) return res.status(400).json({ message: 'City cannot be empty' });
      if (updates.description !== undefined && !updates.description)
        return res.status(400).json({ message: 'Description cannot be empty' });
      if (updates.duration !== undefined && !updates.duration)
        return res.status(400).json({ message: 'Duration cannot be empty' });
      if (updates.price !== undefined && (!Number.isFinite(updates.price) || updates.price < 0))
        return res.status(400).json({ message: 'Price must be a positive number' });
      if (
        updates.capacity !== undefined &&
        (!Number.isInteger(updates.capacity) || updates.capacity < 1 || updates.capacity > 20)
      )
        return res.status(400).json({ message: 'Capacity must be between 1 and 20 travelers' });
      if (
        updates.durationDays !== undefined &&
        (!Number.isInteger(updates.durationDays) || updates.durationDays < 1 || updates.durationDays > 30)
      )
        return res.status(400).json({ message: 'Duration days must be between 1 and 30' });
      if (updates.startTime !== undefined && !validTime(updates.startTime))
        return res.status(400).json({ message: 'Start time must use HH:MM format' });
      if (updates.availableFrom !== undefined && !validTime(updates.availableFrom))
        return res.status(400).json({ message: 'Available from must use HH:MM format' });
      if (updates.availableUntil !== undefined && !validTime(updates.availableUntil))
        return res.status(400).json({ message: 'Available until must use HH:MM format' });
      const checkFrom = updates.availableFrom ?? existingTour.availableFrom ?? existingTour.startTime ?? '09:00';
      const checkUntil = updates.availableUntil ?? existingTour.availableUntil ?? '18:00';
      if (timeMinutes(checkFrom) >= timeMinutes(checkUntil))
        return res.status(400).json({ message: 'Available until must be later than available from' });
      if (
        updates.airportBufferMinutes !== undefined &&
        (!Number.isFinite(updates.airportBufferMinutes) ||
          updates.airportBufferMinutes < 30 ||
          updates.airportBufferMinutes > 240)
      )
        return res.status(400).json({ message: 'Airport buffer must be between 30 and 240 minutes' });
      if (updates.slotMinutes !== undefined && ![30, 60].includes(updates.slotMinutes))
        return res.status(400).json({ message: 'Meeting slot must be 30 or 60 minutes' });

      if (req.body.meetingPoints !== undefined) {
        updates.meetingPoints = parseMeetingPoints(
          req.body.meetingPoints,
          req.body.meetingPoint || existingTour.meetingPoint
        );
        if (!updates.meetingPoints.length) return res.status(400).json({ message: 'Add at least one meeting point' });
        updates.meetingPoint = updates.meetingPoints[0].address;
      }
      if (updates.availableFrom !== undefined) updates.startTime = updates.availableFrom;
      if (req.body.itinerary !== undefined) updates.itinerary = parseItinerary(req.body.itinerary);
      if (req.body.availableDates !== undefined) {
        // The editor only sends the upcoming window. Keep old calendar history
        // so the guide/admin monthly reports never lose past evidence.
        const today = todayDateOnly();
        const pastDates = (existingTour.availableDates || []).filter((item) => new Date(item.date) < today);
        const futureDates = parseAvailableDates(req.body.availableDates);
        const merged = new Map();
        [...pastDates, ...futureDates].forEach((item) =>
          merged.set(dateKey(item.date), { date: item.date, enabled: item.enabled !== false })
        );
        updates.availableDates = [...merged.values()].sort((a, b) => new Date(a.date) - new Date(b.date));
      }
      if (req.files?.image?.[0]) updates.image = `/uploads/${req.files.image[0].filename}`;
      if (req.files?.video?.[0]) updates.video = `/uploads/${req.files.video[0].filename}`;

      // If an already approved tour changes public catalogue content, require
      // admin moderation again. Calendar-only/visibility edits do not reset approval.
      const comparable = (value) => JSON.stringify(value ?? null);
      const moderationFields = [
        'title',
        'city',
        'description',
        'price',
        'duration',
        'capacity',
        'videoUrl',
        'durationDays',
        'itinerary'
      ];
      const publicContentChanged =
        moderationFields.some(
          (field) =>
            Object.prototype.hasOwnProperty.call(updates, field) &&
            comparable(updates[field]) !== comparable(existingTour[field])
        ) || Boolean(req.files?.image?.[0] || req.files?.video?.[0]);

      if (existingTour.approvalStatus === 'approved' && publicContentChanged) {
        updates.approvalStatus = 'pending';
        updates.rejectionReason = '';
      }

      const tour = await Tour.findByIdAndUpdate(existingTour._id, updates, { new: true, runValidators: true });

      res.json(tour);
    } catch (error) {
      const status = ['ValidationError', 'CastError'].includes(error?.name) ? 400 : 500;
      res.status(status).json({ message: error.message || 'Could not update tour' });
    }
  }
);

// Publish or hide a tour without deleting it.
router.put('/:id/publish', protect, allowRoles('guide'), async (req, res) => {
  try {
    const isPublished = req.body.isPublished === true || req.body.isPublished === 'true';
    const tour = await Tour.findOneAndUpdate(
      { _id: req.params.id, guide: req.user._id, status: { $ne: 'cancelled' } },
      { isPublished },
      { new: true }
    );
    if (!tour) return res.status(404).json({ message: 'Tour not found' });
    res.json({ message: isPublished ? 'Tour published' : 'Tour hidden', tour });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not change tour visibility' });
  }
});

// DELETE: only tours without booking history may be permanently deleted.
router.delete('/:id', protect, allowRoles('guide'), async (req, res) => {
  try {
    const tour = await Tour.findOne({ _id: req.params.id, guide: req.user._id });
    if (!tour) return res.status(404).json({ message: 'Tour not found' });
    const bookingCount = await Booking.countDocuments({ tour: tour._id });
    if (bookingCount > 0) {
      return res.status(409).json({
        message:
          'This tour has bookings and cannot be permanently deleted. Use Cancel Tour so travelers are notified and refunded.',
        bookingCount
      });
    }
    await tour.deleteOne();
    res.json({ message: 'Tour permanently deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Cancel a published tour and cancel every active booking safely.
router.put('/:id/cancel', protect, allowRoles('guide'), async (req, res) => {
  try {
    const reason = String(req.body.reason || '').trim();
    if (reason.length < 5) return res.status(400).json({ message: 'Please provide a cancellation reason' });
    const tour = await Tour.findOne({ _id: req.params.id, guide: req.user._id }).populate('guide', 'name email');
    if (!tour) return res.status(404).json({ message: 'Tour not found' });
    if (tour.status === 'cancelled') return res.status(409).json({ message: 'Tour is already cancelled' });

    const bookings = await Booking.find({
      tour: tour._id,
      status: { $in: ['pending', 'accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress'] }
    }).populate('tourist guide', 'name email');

    let totalRefund = 0;
    let totalPenalty = 0;
    for (const booking of bookings) {
      const wasPaid = booking.paymentStatus === 'demo_paid';
      const refundAmount = wasPaid ? Number(booking.totalPrice || 0) : 0;
      const penalty = wasPaid
        ? guideCancellationPolicy(booking.startDate, booking.totalPrice)
        : { penaltyRate: 0, penaltyAmount: 0 };
      totalRefund += refundAmount;
      totalPenalty += Number(penalty.penaltyAmount || 0);
      booking.status = 'cancelled';
      booking.dateLocked = false;
      booking.paymentExpiresAt = undefined;
      booking.paymentStatus = wasPaid ? 'refunded' : 'pending';
      booking.cancellation = {
        cancelledBy: 'guide',
        reason,
        cancelledAt: new Date(),
        refundAmount,
        cancellationFee: 0,
        feeRate: 0,
        guidePenaltyRate: penalty.penaltyRate,
        guidePenaltyAmount: penalty.penaltyAmount
      };
      await booking.save();
      await Notification.create({
        user: booking.tourist._id,
        title: 'Your booked tour was cancelled',
        message: wasPaid
          ? `“${tour.title}” was cancelled by the guide. Full refund recorded: $${refundAmount}. Reason: ${reason}`
          : `“${tour.title}” was cancelled by the guide before payment. No charge was made. Reason: ${reason}`,
        type: 'booking',
        link: '/bookings'
      });
      try {
        await sendCancellationEmail({
          recipient: booking.tourist,
          booking,
          tour,
          cancelledBy: 'guide',
          reason,
          refundAmount,
          cancellationFee: 0
        });
      } catch (emailError) {
        booking.emailError = emailError.message;
        await booking.save();
      }
    }

    tour.status = 'cancelled';
    tour.cancellationReason = reason;
    tour.cancelledAt = new Date();
    await tour.save();

    res.json({
      message: `Tour cancelled. ${bookings.length} active booking(s) cancelled and tourists notified.`,
      cancelledBookings: bookings.length,
      totalRefund: Number(totalRefund.toFixed(2)),
      totalGuidePenalty: Number(totalPenalty.toFixed(2)),
      tour
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
