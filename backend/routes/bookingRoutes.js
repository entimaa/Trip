const { quoteForTour } = require('../utils/pricing');
const router = require('express').Router();
const crypto = require('crypto');
const Booking = require('../models/Booking');
const Tour = require('../models/Tour');
const User = require('../models/User');
const Review = require('../models/Review');
const Notification = require('../models/Notification');
const sendBookingEmail = require('../utils/sendBookingEmail');
const {
  sendBookingRequestEmail,
  sendCancellationEmail,
  sendAcceptancePaymentEmail,
  sendGuidePaymentEmail,
  sendBookingRejectedEmail,
  sendTimeProposalEmail
} = require('../utils/sendBookingEmail');
const { releaseExpiredPaymentLocks } = require('../utils/paymentExpiryService');
const { touristCancellationPolicy, guideCancellationPolicy } = require('../utils/cancellationPolicy');
const { protect, allowRoles } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { parseDateOnly, dateKey, todayDateOnly, addDaysDateOnly } = require('../utils/dateOnly');

function makeTicketNumber() {
  return `TS-${new Date().getFullYear()}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function utcDayRange(value) {
  const key = dateKey(value);
  if (!key) return null;
  const start = new Date(`${key}T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { $gte: start, $lt: end };
}

function isTourBookable(tour) {
  if (!tour) return false;
  if (tour.status === 'cancelled' || tour.status === 'archived' || tour.isPublished === false) return false;
  if (tour.approvalStatus && tour.approvalStatus !== 'approved') return false;
  const guide = tour.guide;
  if (!guide || guide.isApproved !== true || guide.approvalStatus !== 'approved') return false;
  return !guide.accountStatus || guide.accountStatus === 'active';
}

function validTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));
}
function timeMinutes(value) {
  if (!validTime(value)) return null;
  const [hour, minute] = String(value).split(':').map(Number);
  return hour * 60 + minute;
}
function minutesToTime(value) {
  const total = Math.max(0, Math.min(1439, Number(value) || 0));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
function tourMeetingPoints(tour) {
  const structured = (tour?.meetingPoints || []).filter((point) => point?.label && point?.address);
  if (structured.length) return structured;
  const fallback = String(tour?.meetingPoint || tour?.city || '').trim();
  return fallback ? [{ _id: 'legacy', label: fallback, address: fallback, travelFromAirportMinutes: 30 }] : [];
}
function tourHours(tour) {
  const from = validTime(tour?.availableFrom)
    ? tour.availableFrom
    : validTime(tour?.startTime)
      ? tour.startTime
      : '09:00';
  const until = validTime(tour?.availableUntil) ? tour.availableUntil : '18:00';
  return { from, until, slotMinutes: [30, 60].includes(Number(tour?.slotMinutes)) ? Number(tour.slotMinutes) : 30 };
}
function flightMinimumMinutes({
  arrivalMode,
  landingDate,
  landingTime,
  startDate,
  airportBufferMinutes,
  travelToMeetingMinutes
}) {
  if (arrivalMode !== 'flight') return null;
  const landingKey = dateKey(landingDate);
  const startKey = dateKey(startDate);
  if (!landingKey || !startKey || landingKey !== startKey) return null;
  const landing = timeMinutes(landingTime);
  if (landing === null) return null;
  return landing + Number(airportBufferMinutes || 0) + Number(travelToMeetingMinutes || 0);
}
function validateMeetingTime({
  time,
  tour,
  arrivalMode = 'city',
  landingDate,
  landingTime,
  startDate,
  airportBufferMinutes = 0,
  travelToMeetingMinutes = 0
}) {
  if (!validTime(time)) return { ok: false, message: 'Choose a valid meeting time' };
  const hours = tourHours(tour);
  const requested = timeMinutes(time);
  const fromMinutes = timeMinutes(hours.from);
  const untilMinutes = timeMinutes(hours.until);
  if (requested < fromMinutes || requested > untilMinutes) {
    return { ok: false, message: `Choose a meeting time between ${hours.from} and ${hours.until}` };
  }
  // Only accept times that belong to the guide's configured slot grid. The UI
  // already shows these slots, and this server-side check prevents a manual API
  // request (for example 09:17) from bypassing the schedule.
  if ((requested - fromMinutes) % hours.slotMinutes !== 0) {
    return { ok: false, message: `Choose one of the guide's ${hours.slotMinutes}-minute meeting slots` };
  }
  const minimum = flightMinimumMinutes({
    arrivalMode,
    landingDate,
    landingTime,
    startDate,
    airportBufferMinutes,
    travelToMeetingMinutes
  });
  if (minimum !== null) {
    if (minimum >= 1440)
      return { ok: false, message: 'The flight lands too late for a same-day meeting. Choose a later departure date.' };
    if (requested < minimum)
      return {
        ok: false,
        message: `After airport processing and travel, the earliest safe meeting time is ${minutesToTime(minimum)}`
      };
  }
  return { ok: true, hours, minimum };
}
function bookingMeetingValidation(booking, tour, time) {
  return validateMeetingTime({
    time,
    tour,
    arrivalMode: booking.arrivalMode,
    landingDate: booking.flightDetails?.landingDate,
    landingTime: booking.flightDetails?.landingTime,
    startDate: booking.startDate,
    airportBufferMinutes: booking.flightDetails?.airportBufferMinutes,
    travelToMeetingMinutes: booking.flightDetails?.travelToMeetingMinutes
  });
}

async function createNotification(payload) {
  try {
    return await Notification.create(payload);
  } catch (error) {
    console.error('Notification creation failed:', error.message);
    return null;
  }
}

router.get('/availability/:tourId', protect, allowRoles('tourist'), async (req, res) => {
  try {
    await releaseExpiredPaymentLocks();
    const tour = await Tour.findById(req.params.tourId)
      .select(
        'availableDates durationDays startTime availableFrom availableUntil slotMinutes airportBufferMinutes meetingPoint meetingPoints itinerary capacity status isPublished approvalStatus guide'
      )
      .populate('guide', 'isApproved approvalStatus accountStatus');
    if (!tour || !isTourBookable(tour)) return res.status(404).json({ message: 'Tour not found or unavailable' });

    const today = todayDateOnly();
    const horizon = addDaysDateOnly(today, 60);
    const lockedStatuses = ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'];

    // Read the current tourist's active requests and all accepted/confirmed locks.
    // We intentionally compare calendar-day keys in memory instead of relying only
    // on an exact MongoDB timestamp match. This keeps the UI correct even if older
    // records were saved with a different hour/time-zone representation.
    const activeTouristStatuses = ['pending', 'accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress'];
    const [lockedBookings, myActiveBookings, guideLockedBookings] = await Promise.all([
      Booking.find({
        tour: req.params.tourId,
        status: { $in: lockedStatuses }
      }).select('startDate endDate travelers status dateLocked'),
      Booking.find({
        tour: req.params.tourId,
        tourist: req.user._id,
        status: { $in: activeTouristStatuses }
      }).select('startDate status'),
      Booking.find({
        guide: tour.guide._id,
        status: { $in: lockedStatuses }
      }).select('startDate endDate status')
    ]);

    const inWindow = (value) => {
      const key = dateKey(value);
      return key && key >= dateKey(today) && key <= dateKey(horizon);
    };

    const bookedDays = new Set(lockedBookings.filter((b) => inWindow(b.startDate)).map((b) => dateKey(b.startDate)));
    const requestedDays = new Set(
      myActiveBookings.filter((b) => b.status === 'pending' && inWindow(b.startDate)).map((b) => dateKey(b.startDate))
    );
    const capacity = Math.max(1, Number(tour.capacity || 20));
    const durationDays = Math.max(1, Number(tour.durationDays || 1));
    const guideUnavailable = (key) => {
      const candidateStart = parseDateOnly(key);
      if (!candidateStart) return false;
      const candidateEnd = new Date(candidateStart);
      candidateEnd.setUTCDate(candidateEnd.getUTCDate() + durationDays - 1);
      return guideLockedBookings.some((item) => {
        const bookedStart = parseDateOnly(item.startDate);
        const bookedEnd = parseDateOnly(item.endDate || item.startDate);
        return bookedStart && bookedEnd && bookedStart <= candidateEnd && bookedEnd >= candidateStart;
      });
    };

    // Build a union so a booked/requested day remains visible even if a guide later
    // removes that date from availableDates. Booked always wins over requested.
    const openDayKeys = new Set(
      (tour.availableDates || []).filter((x) => x.enabled !== false && inWindow(x.date)).map((x) => dateKey(x.date))
    );
    const allDayKeys = new Set([...openDayKeys, ...requestedDays, ...bookedDays]);

    const dates = [...allDayKeys].sort().map((key) => {
      if (bookedDays.has(key) || guideUnavailable(key)) {
        return { date: key, bookedSeats: capacity, remainingSeats: 0, capacity, status: 'booked' };
      }
      if (requestedDays.has(key)) {
        return { date: key, bookedSeats: 0, remainingSeats: capacity, capacity, status: 'requested' };
      }
      return { date: key, bookedSeats: 0, remainingSeats: capacity, capacity, status: 'available' };
    });

    res.json({
      windowStart: dateKey(today),
      windowEnd: dateKey(horizon),
      dates,
      durationDays,
      startTime: tour.startTime || tour.availableFrom || '09:00',
      availableFrom: tourHours(tour).from,
      availableUntil: tourHours(tour).until,
      slotMinutes: tourHours(tour).slotMinutes,
      airportBufferMinutes: Number(tour.airportBufferMinutes || 90),
      meetingPoint: tour.meetingPoint || '',
      meetingPoints: tourMeetingPoints(tour).map((point) => ({
        _id: String(point._id || 'legacy'),
        label: point.label,
        address: point.address,
        travelFromAirportMinutes: Number(point.travelFromAirportMinutes || 0)
      })),
      itinerary: tour.itinerary || []
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Tourist creates a booking request. Payment becomes available only after guide acceptance.
// The guide receives an in-app notification immediately.
router.post('/', protect, allowRoles('tourist'), async (req, res) => {
  try {
    const {
      tourId,
      startDate,
      travelers,
      requestedMeetingTime,
      meetingPointId,
      arrivalMode = 'city',
      flightNumber = '',
      arrivalAirport = '',
      landingDate,
      landingTime,
      meetingNotes = ''
    } = req.body;
    if (!tourId || !startDate) return res.status(400).json({ message: 'Choose an available trip date' });

    const start = parseDateOnly(startDate);
    if (!start) return res.status(400).json({ message: 'Invalid trip date' });
    const today = todayDateOnly();
    const horizon = addDaysDateOnly(today, 60);
    if (start < today || start > horizon)
      return res.status(400).json({ message: 'Bookings are available only within the next 60 days' });

    const tour = await Tour.findById(tourId).populate('guide', 'name email isApproved approvalStatus accountStatus');
    if (!tour) return res.status(404).json({ message: 'Tour not found' });
    if (!isTourBookable(tour))
      return res.status(409).json({ message: 'This tour is not currently available for booking' });

    const requestedDayKey = dateKey(start);
    const isOpen = (tour.availableDates || []).some((x) => x.enabled !== false && dateKey(x.date) === requestedDayKey);
    if (!isOpen) return res.status(409).json({ message: 'This date is not open in the guide calendar' });

    const capacity = Math.max(1, Number(tour.capacity || 20));
    const requestedTravelers = Number(travelers);
    if (!Number.isInteger(requestedTravelers) || requestedTravelers < 1 || requestedTravelers > capacity) {
      return res.status(400).json({ message: `Travelers must be between 1 and ${capacity}` });
    }
    const count = requestedTravelers;

    const points = tourMeetingPoints(tour);
    if (!points.length)
      return res
        .status(409)
        .json({ message: 'This tour has no valid meeting point. Ask the guide to update the tour.' });
    const requestedPointId = String(meetingPointId || '').trim();
    const chosenPoint = requestedPointId
      ? points.find((point) => String(point._id || 'legacy') === requestedPointId)
      : points[0];
    if (!chosenPoint)
      return res.status(400).json({ message: 'Choose one of the meeting points approved by the guide' });
    const normalizedArrivalMode = arrivalMode === 'flight' ? 'flight' : 'city';
    const normalizedMeetingNotes = String(meetingNotes || '').trim();
    const normalizedFlightNumber = String(flightNumber || '').trim();
    const normalizedAirport = String(arrivalAirport || '').trim();
    if (normalizedMeetingNotes.length > 500)
      return res.status(400).json({ message: 'Meeting notes can be up to 500 characters' });
    if (normalizedFlightNumber.length > 40)
      return res.status(400).json({ message: 'Flight number can be up to 40 characters' });
    if (normalizedAirport.length > 160)
      return res.status(400).json({ message: 'Airport name can be up to 160 characters' });
    let parsedLandingDate;
    const airportBufferMinutes = Number(tour.airportBufferMinutes || 90);
    const travelToMeetingMinutes = Number(chosenPoint.travelFromAirportMinutes || 0);
    if (normalizedArrivalMode === 'flight') {
      if (!normalizedAirport) return res.status(400).json({ message: 'Enter the arrival airport' });
      if (!landingDate || !landingTime || !validTime(landingTime))
        return res.status(400).json({ message: 'Enter a valid flight landing date and time' });
      parsedLandingDate = parseDateOnly(landingDate);
      if (!parsedLandingDate) return res.status(400).json({ message: 'Invalid flight landing date' });
      if (parsedLandingDate > start)
        return res.status(400).json({ message: 'The flight cannot land after the selected tour departure date' });
    }
    const meetingTime = String(requestedMeetingTime || tour.availableFrom || tour.startTime || '09:00').trim();
    const meetingValidation = validateMeetingTime({
      time: meetingTime,
      tour,
      arrivalMode: normalizedArrivalMode,
      landingDate: parsedLandingDate,
      landingTime,
      startDate: start,
      airportBufferMinutes,
      travelToMeetingMinutes
    });
    if (!meetingValidation.ok) return res.status(400).json({ message: meetingValidation.message });
    const earliestMeetingTime =
      meetingValidation.minimum !== null && meetingValidation.minimum < 1440
        ? minutesToTime(meetingValidation.minimum)
        : '';

    const durationDays = Math.max(1, Number(tour.durationDays || 1));
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + durationDays - 1);
    await releaseExpiredPaymentLocks();
    const sameDay = utcDayRange(start);
    const lockedDate = await Booking.exists({
      tour: tourId,
      startDate: sameDay,
      status: { $in: ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'] }
    });
    if (lockedDate)
      return res.status(409).json({ message: 'This departure date is already booked. Please choose another date.' });

    const overlappingGuideBooking = await Booking.exists({
      guide: tour.guide._id,
      status: { $in: ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'] },
      startDate: { $lte: end },
      endDate: { $gte: start }
    });
    if (overlappingGuideBooking) {
      return res.status(409).json({
        message: 'The guide is already booked for an overlapping departure. Please choose another available date.'
      });
    }

    const duplicate = await Booking.exists({
      tour: tourId,
      tourist: req.user._id,
      startDate: sameDay,
      status: { $in: ['pending', 'accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress'] }
    });
    if (duplicate)
      return res.status(409).json({ message: 'You already have an active request for this departure date.' });

    // Group + campaign discounts are calculated on the server and frozen inside the booking.
    const quote = await quoteForTour(tour, count);

    const booking = await Booking.create({
      tourist: req.user._id,
      guide: tour.guide._id,
      tour: tourId,
      startDate: start,
      endDate: end,
      startTime: meetingTime,
      requestedMeetingTime: meetingTime,
      confirmedMeetingTime: '',
      meetingStatus: 'requested',
      travelers: count,
      meetingPoint: chosenPoint.address,
      arrivalMode: normalizedArrivalMode,
      flightDetails:
        normalizedArrivalMode === 'flight'
          ? {
              flightNumber: normalizedFlightNumber,
              airport: normalizedAirport,
              landingDate: parsedLandingDate,
              landingTime: String(landingTime || '').trim(),
              airportBufferMinutes,
              travelToMeetingMinutes,
              earliestMeetingTime
            }
          : undefined,
      meetingNotes: normalizedMeetingNotes,
      route: tour.itinerary || [],
      totalPrice: quote.total,
      pricing: {
        unitPrice: quote.unitPrice,
        subtotal: quote.subtotal,
        groupPercent: quote.groupPercent,
        groupAmount: quote.groupAmount,
        promoId: quote.promoId,
        promoTitle: quote.promoTitle,
        promoPercent: quote.promoPercent,
        promoAmount: quote.promoAmount,
        discountTotal: quote.discountTotal
      },
      ticketNumber: makeTicketNumber(),
      paymentType: 'demo',
      paymentStatus: 'pending',
      status: 'pending'
    });

    await createNotification({
      user: tour.guide._id,
      title: 'New booking request',
      message: `${req.user.name} requested “${tour.title}” for ${start.toLocaleDateString('en-GB')} at ${meetingTime}. Review the meeting details before payment is requested.`,
      type: 'booking',
      link: '/guide'
    });
    try {
      await sendBookingRequestEmail({ booking, tourist: req.user, tour, guide: tour.guide });
    } catch (emailError) {
      booking.emailError = emailError.message;
      await booking.save();
      console.error('Booking request email failed:', emailError.message);
    }
    const result = await Booking.findById(booking._id)
      .populate('tour')
      .populate('tourist', 'name image')
      .populate('guide', 'name image');
    res.status(201).json({
      booking: result,
      message: 'Request sent to the guide. Payment will appear only after the guide accepts.'
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message || 'Booking request failed' });
  }
});

router.get('/my', protect, allowRoles('tourist', 'guide'), async (req, res) => {
  try {
    await releaseExpiredPaymentLocks();
    const filter = req.user.role === 'tourist' ? { tourist: req.user._id } : { guide: req.user._id };

    const bookings = await Booking.find(filter)
      .sort({ createdAt: -1 })
      .populate('tour')
      .populate('tourist guide', 'name email phone image');

    const bookingIds = bookings.map((item) => item._id);
    const myReviews =
      req.user.role === 'tourist'
        ? await Review.find({ booking: { $in: bookingIds }, author: req.user._id }).select(
            'booking rating comment photos createdAt'
          )
        : [];
    const reviewByBooking = new Map(myReviews.map((review) => [String(review.booking), review.toObject()]));

    const contactStatuses = new Set(['confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed']);
    const result = bookings.map((doc) => {
      const item = doc.toObject();
      if (req.user.role === 'tourist') item.touristReview = reviewByBooking.get(String(item._id)) || null;
      if (req.user.role === 'tourist' && item.guide) {
        const contactUnlocked = contactStatuses.has(item.status) && item.paymentStatus === 'demo_paid';
        item.guideContactUnlocked = contactUnlocked;
        if (!contactUnlocked) {
          delete item.guide.email;
          delete item.guide.phone;
        }
      }
      return item;
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load bookings' });
  }
});

router.put('/:id/status', protect, allowRoles('guide', 'admin'), async (req, res) => {
  try {
    const transitions = {
      confirmed: ['preparing', 'guide_waiting', 'in_progress'],
      preparing: ['guide_waiting', 'in_progress'],
      guide_waiting: ['in_progress'],
      in_progress: ['completed']
    };
    const nextStatus = String(req.body.status || '').trim();
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (req.user.role !== 'admin' && String(booking.guide) !== String(req.user._id))
      return res.status(403).json({ message: 'Forbidden' });

    if (req.user.role !== 'admin' && !(transitions[booking.status] || []).includes(nextStatus)) {
      return res.status(409).json({
        message: `Cannot move booking from ${booking.status} to ${nextStatus}. Use the booking workflow actions in order.`
      });
    }
    const adminAllowed = [
      'pending',
      'accepted',
      'payment_expired',
      'rejected',
      'confirmed',
      'preparing',
      'guide_waiting',
      'in_progress',
      'completed',
      'cancelled'
    ];
    if (req.user.role === 'admin' && !adminAllowed.includes(nextStatus))
      return res.status(400).json({ message: 'Invalid status' });
    if (
      ['confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'].includes(nextStatus) &&
      booking.paymentStatus !== 'demo_paid'
    ) {
      return res.status(409).json({ message: 'A booking cannot enter the trip workflow before payment is confirmed' });
    }

    booking.status = nextStatus;
    if (nextStatus === 'accepted') {
      booking.confirmedMeetingTime =
        booking.confirmedMeetingTime ||
        booking.guideProposedMeetingTime ||
        booking.requestedMeetingTime ||
        booking.startTime;
      booking.startTime = booking.confirmedMeetingTime;
      booking.meetingStatus = 'agreed';
      booking.guideProposedMeetingTime = '';
      booking.dateLocked = true;
      booking.paymentStatus = 'pending';
      booking.paymentExpiresAt =
        booking.paymentExpiresAt && booking.paymentExpiresAt > new Date()
          ? booking.paymentExpiresAt
          : new Date(Date.now() + 24 * 60 * 60 * 1000);
    } else if (['confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'].includes(nextStatus)) {
      booking.dateLocked = true;
      booking.paymentExpiresAt = undefined;
    } else if (['pending', 'cancelled', 'rejected', 'payment_expired'].includes(nextStatus)) {
      booking.dateLocked = false;
      booking.paymentExpiresAt = undefined;
    }
    await booking.save();
    res.json(booking);
  } catch (error) {
    if (error?.code === 11000)
      return res.status(409).json({ message: 'This departure date is already locked by another booking' });
    res.status(500).json({ message: error.message || 'Could not update booking status' });
  }
});

// Scalable ticket inbox for guides: search, status filters, sorting and pagination.
router.get('/guide/tickets', protect, allowRoles('guide'), async (req, res) => {
  try {
    await releaseExpiredPaymentLocks();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(10, Number(req.query.limit) || 20));
    const status = String(req.query.status || 'all').trim();
    const search = String(req.query.search || '').trim();
    const sort = String(req.query.sort || 'upcoming');

    const filter = { guide: req.user._id };
    if (status !== 'all') filter.status = status;

    let tourIds = null;
    let touristIds = null;
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const [matchingTours, matchingTourists] = await Promise.all([
        Tour.find({ title: regex }).select('_id'),
        User.find({ name: regex }).select('_id')
      ]);
      tourIds = matchingTours.map((x) => x._id);
      touristIds = matchingTourists.map((x) => x._id);
      filter.$or = [{ ticketNumber: regex }, { tour: { $in: tourIds } }, { tourist: { $in: touristIds } }];
    }

    const sortMap = {
      upcoming: { startDate: 1, createdAt: -1 },
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      price_high: { totalPrice: -1, createdAt: -1 },
      price_low: { totalPrice: 1, createdAt: -1 }
    };

    const [items, total, statusCounts] = await Promise.all([
      Booking.find(filter)
        .sort(sortMap[sort] || sortMap.upcoming)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('tour')
        .populate('tourist', 'name email image touristRating touristReviewCount')
        .populate('guide', 'name email image rating reviewCount'),
      Booking.countDocuments(filter),
      Booking.aggregate([{ $match: { guide: req.user._id } }, { $group: { _id: '$status', count: { $sum: 1 } } }])
    ]);

    const counts = statusCounts.reduce((acc, row) => {
      acc[row._id] = row.count;
      return acc;
    }, {});
    const totalAll = Object.values(counts).reduce((sum, value) => sum + value, 0);
    res.json({
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      counts: { all: totalAll, ...counts }
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load booking tickets' });
  }
});

router.get('/guide/paid', protect, allowRoles('guide'), async (req, res) => {
  try {
    const bookings = await Booking.find({
      guide: req.user._id,
      paymentStatus: { $in: ['demo_paid', 'partially_refunded', 'refunded'] }
    })
      .sort({ startDate: 1, createdAt: -1 })
      .populate('tour')
      .populate('tourist', 'name email image touristRating touristReviewCount')
      .populate('guide', 'name email image rating reviewCount');
    res.json(bookings);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// The guide can suggest a more realistic meeting time without locking the date yet.
router.put('/:id/propose-time', protect, allowRoles('guide'), async (req, res) => {
  try {
    const booking = await Booking.findOne({ _id: req.params.id, guide: req.user._id })
      .populate('tour')
      .populate('tourist', 'name email')
      .populate('guide', 'name');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.status !== 'pending')
      return res.status(409).json({ message: 'A new time can be suggested only while the request is pending' });
    const proposed = String(req.body.meetingTime || '').trim();
    const validation = bookingMeetingValidation(booking, booking.tour, proposed);
    if (!validation.ok) return res.status(400).json({ message: validation.message });
    booking.guideProposedMeetingTime = proposed;
    booking.meetingStatus = 'guide_proposed';
    await booking.save();
    await createNotification({
      user: booking.tourist._id,
      title: 'Guide suggested a new meeting time',
      message: `${booking.guide.name} suggested ${proposed} for “${booking.tour.title}”. Accept the time in My Bookings before payment opens.`,
      type: 'booking',
      link: '/bookings'
    });
    try {
      await sendTimeProposalEmail({ tourist: booking.tourist, booking, tour: booking.tour, guide: booking.guide });
    } catch (emailError) {
      console.error('Time proposal email failed:', emailError.message);
    }
    res.json({ message: `Suggested ${proposed}. Waiting for the tourist to confirm the meeting time.`, booking });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not suggest a meeting time' });
  }
});

// The tourist accepts the guide's suggested time. This agreement locks the departure
// and starts the 24-hour payment window, just like a direct guide acceptance.
router.put('/:id/accept-proposed-time', protect, allowRoles('tourist'), async (req, res) => {
  try {
    await releaseExpiredPaymentLocks();
    const booking = await Booking.findOne({ _id: req.params.id, tourist: req.user._id })
      .populate('tour')
      .populate('tourist', 'name email')
      .populate('guide', 'name email phone');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (
      booking.status !== 'pending' ||
      booking.meetingStatus !== 'guide_proposed' ||
      !booking.guideProposedMeetingTime
    ) {
      return res.status(409).json({ message: 'There is no active guide time suggestion for this booking' });
    }
    const validation = bookingMeetingValidation(booking, booking.tour, booking.guideProposedMeetingTime);
    if (!validation.ok) return res.status(400).json({ message: validation.message });

    const sameDay = utcDayRange(booking.startDate);
    const alreadyLocked = await Booking.exists({
      _id: { $ne: booking._id },
      tour: booking.tour._id,
      startDate: sameDay,
      status: { $in: ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'] }
    });
    if (alreadyLocked)
      return res.status(409).json({
        message: 'This departure was booked while you were reviewing the suggested time. Please choose another date.'
      });
    const overlappingGuideBooking = await Booking.findOne({
      _id: { $ne: booking._id },
      guide: booking.guide._id,
      status: { $in: ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress'] },
      startDate: { $lte: booking.endDate },
      endDate: { $gte: booking.startDate }
    }).populate('tour', 'title');
    if (overlappingGuideBooking)
      return res.status(409).json({ message: 'The guide is no longer available for this departure date.' });

    booking.confirmedMeetingTime = booking.guideProposedMeetingTime;
    booking.startTime = booking.guideProposedMeetingTime;
    booking.guideProposedMeetingTime = '';
    booking.meetingStatus = 'agreed';
    booking.status = 'accepted';
    booking.paymentStatus = 'pending';
    booking.paymentExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    booking.dateLocked = true;
    await booking.save();

    const competing = await Booking.find({
      _id: { $ne: booking._id },
      tour: booking.tour._id,
      startDate: sameDay,
      status: 'pending'
    }).select('_id tourist');
    if (competing.length) {
      await Booking.updateMany(
        { _id: { $in: competing.map((item) => item._id) } },
        { $set: { status: 'rejected', dateLocked: false }, $unset: { paymentExpiresAt: '' } }
      );
      await Promise.all(
        competing.map((item) =>
          createNotification({
            user: item.tourist,
            title: 'Departure date booked',
            message: `“${booking.tour.title}” is now booked for this date. Please choose another available departure.`,
            type: 'booking',
            link: '/tours'
          })
        )
      );
    }

    await createNotification({
      user: booking.guide._id,
      title: 'Meeting time accepted',
      message: `${booking.tourist.name} accepted ${booking.confirmedMeetingTime}. The 24-hour payment window is now open.`,
      type: 'booking',
      link: '/guide'
    });
    try {
      await sendAcceptancePaymentEmail({ tourist: booking.tourist, booking, tour: booking.tour, guide: booking.guide });
    } catch (emailError) {
      console.error('Acceptance email failed:', emailError.message);
    }
    res.json({
      message: 'Meeting time confirmed. Your departure is reserved for 24 hours while you complete payment.',
      booking
    });
  } catch (error) {
    if (error?.code === 11000)
      return res.status(409).json({ message: 'This departure date was just booked by another request.' });
    res.status(500).json({ message: error.message || 'Could not accept the suggested time' });
  }
});

router.put('/:id/decline-proposed-time', protect, allowRoles('tourist'), async (req, res) => {
  try {
    const booking = await Booking.findOne({ _id: req.params.id, tourist: req.user._id })
      .populate('tour', 'title')
      .populate('tourist', 'name');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.status !== 'pending' || booking.meetingStatus !== 'guide_proposed')
      return res.status(409).json({ message: 'There is no suggested meeting time to decline' });
    const declined = booking.guideProposedMeetingTime;
    booking.guideProposedMeetingTime = '';
    booking.meetingStatus = 'requested';
    await booking.save();
    await createNotification({
      user: booking.guide,
      title: 'Meeting time not accepted',
      message: `${booking.tourist?.name || 'The tourist'} could not accept ${declined}. You can suggest another time or reject the request.`,
      type: 'booking',
      link: '/guide'
    });
    res.json({ message: 'Suggestion declined. Your original request remains pending.', booking });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not decline the suggested time' });
  }
});

// Guide confirms the booking. Only now is the tourist emailed.
router.put('/:id/accept', protect, allowRoles('guide'), async (req, res) => {
  try {
    await releaseExpiredPaymentLocks();
    const booking = await Booking.findOne({ _id: req.params.id, guide: req.user._id })
      .populate('tour')
      .populate('tourist', 'name email')
      .populate('guide', 'name email phone');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.status !== 'pending') return res.status(409).json({ message: 'Only pending requests can be accepted' });
    if (booking.meetingStatus === 'guide_proposed')
      return res.status(409).json({
        message: 'The tourist must accept or decline your suggested meeting time before this request can continue'
      });

    const directMeetingValidation = bookingMeetingValidation(
      booking,
      booking.tour,
      booking.requestedMeetingTime || booking.startTime
    );
    if (!directMeetingValidation.ok) return res.status(400).json({ message: directMeetingValidation.message });

    const sameDay = utcDayRange(booking.startDate);
    const alreadyLocked = await Booking.exists({
      _id: { $ne: booking._id },
      tour: booking.tour._id,
      startDate: sameDay,
      status: { $in: ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'] }
    });
    if (alreadyLocked)
      return res.status(409).json({ message: 'This departure date is already booked by another accepted request.' });

    // A guide cannot lead overlapping departures. The exact tour/date becomes
    // exclusive as soon as one request is accepted.
    const overlappingGuideBooking = await Booking.findOne({
      _id: { $ne: booking._id },
      guide: booking.guide._id,
      status: { $in: ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress'] },
      startDate: { $lte: booking.endDate },
      endDate: { $gte: booking.startDate },
      $nor: [{ tour: booking.tour._id, startDate: booking.startDate }]
    }).populate('tour', 'title');
    if (overlappingGuideBooking) {
      return res.status(409).json({
        message: `You already have an overlapping confirmed/reserved departure (${overlappingGuideBooking.tour?.title || 'another tour'}). Choose a different date before accepting this request.`
      });
    }

    booking.confirmedMeetingTime = booking.requestedMeetingTime || booking.startTime;
    booking.startTime = booking.confirmedMeetingTime;
    booking.meetingStatus = 'agreed';
    booking.guideProposedMeetingTime = '';
    booking.status = 'accepted';
    booking.paymentStatus = 'pending';
    booking.paymentExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    booking.dateLocked = true;
    await booking.save();

    // Once accepted, reject other pending requests for this exact departure so
    // nobody else keeps seeing a request that can no longer be accepted.
    const competing = await Booking.find({
      _id: { $ne: booking._id },
      tour: booking.tour._id,
      startDate: sameDay,
      status: 'pending'
    }).select('_id tourist');
    if (competing.length) {
      await Booking.updateMany(
        { _id: { $in: competing.map((item) => item._id) } },
        { $set: { status: 'rejected', dateLocked: false }, $unset: { paymentExpiresAt: '' } }
      );
      await Promise.all(
        competing.map((item) =>
          createNotification({
            user: item.tourist,
            title: 'Departure date booked',
            message: `“${booking.tour.title}” is now booked for this date. Please choose another available departure.`,
            type: 'booking',
            link: '/tours'
          })
        )
      );
    }

    await createNotification({
      user: booking.tourist._id,
      title: 'Trip accepted — payment required',
      message: `${booking.guide.name} accepted “${booking.tour.title}”. This departure is reserved for you for 24 hours. Complete payment before the deadline.`,
      type: 'booking',
      link: `/payment/${booking._id}`
    });
    try {
      await sendAcceptancePaymentEmail({ tourist: booking.tourist, booking, tour: booking.tour, guide: booking.guide });
    } catch (emailError) {
      console.error('Acceptance email failed:', emailError.message);
    }
    res.json({
      message:
        'Request accepted. This departure is reserved exclusively for 24 hours while the tourist completes payment.',
      booking
    });
  } catch (error) {
    if (error?.code === 11000)
      return res.status(409).json({ message: 'This departure date was just booked by another accepted request.' });
    res.status(500).json({ message: error.message || 'Could not accept booking' });
  }
});

router.put('/:id/pay', protect, allowRoles('tourist'), async (req, res) => {
  try {
    await releaseExpiredPaymentLocks();
    const booking = await Booking.findOne({ _id: req.params.id, tourist: req.user._id })
      .populate('tour')
      .populate('tourist', 'name email')
      .populate('guide', 'name email phone');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.status === 'payment_expired')
      return res
        .status(409)
        .json({ message: 'Your 24-hour payment reservation expired. The departure date is available again.' });
    if (booking.status !== 'accepted')
      return res.status(409).json({ message: 'Payment is available only after the guide accepts the request' });
    if (booking.paymentExpiresAt && new Date(booking.paymentExpiresAt) <= new Date()) {
      await releaseExpiredPaymentLocks(booking.tour._id);
      return res
        .status(409)
        .json({ message: 'Your 24-hour payment reservation expired. The departure date is available again.' });
    }
    if (booking.dateLocked !== true)
      return res.status(409).json({ message: 'This reservation is no longer locked for payment' });
    const cardholderName = String(req.body.cardholderName || '').trim();
    const cardDigits = String(req.body.cardNumber || '').replace(/\D/g, '');
    const expiry = String(req.body.expiry || '').trim();
    const cvv = String(req.body.cvv || '').replace(/\D/g, '');
    if (cardholderName.length < 2) return res.status(400).json({ message: 'Enter the cardholder name' });
    // Demo payment: any card number of 12-19 digits is accepted.
    if (!/^\d{12,19}$/.test(cardDigits))
      return res.status(400).json({ message: 'Enter a card number (12 to 19 digits)' });
    const expiryMatch = expiry.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
    if (!expiryMatch) return res.status(400).json({ message: 'Use a valid MM/YY expiry date' });
    const expiryDate = new Date(2000 + Number(expiryMatch[2]), Number(expiryMatch[1]), 1);
    if (expiryDate <= new Date()) return res.status(400).json({ message: 'The demo card expiry date has passed' });
    if (!/^\d{3,4}$/.test(cvv)) return res.status(400).json({ message: 'Enter a valid CVV' });

    booking.cardLast4 = cardDigits.slice(-4);
    booking.paymentStatus = 'demo_paid';
    booking.paidAt = new Date();
    booking.status = 'confirmed';
    booking.paymentExpiresAt = undefined;
    booking.emailError = '';
    let emailMessage = 'Payment completed and booking confirmed.';
    try {
      const emailResult = await sendBookingEmail({
        booking,
        tourist: booking.tourist,
        tour: booking.tour,
        guide: booking.guide
      });
      booking.emailSent = !emailResult?.skipped;
      if (emailResult?.skipped) emailMessage += ' Confirmation email was skipped because email is not configured.';
    } catch (emailError) {
      booking.emailSent = false;
      booking.emailError = emailError.message;
    }
    try {
      await sendGuidePaymentEmail({
        guide: booking.guide,
        tourist: booking.tourist,
        booking,
        tour: booking.tour
      });
    } catch (emailError) {
      console.error('Guide payment email failed:', emailError.message);
    }
    await booking.save();
    await createNotification({
      user: booking.guide._id,
      title: 'Booking paid and confirmed',
      message: `${booking.tourist.name} completed payment for “${booking.tour.title}”.`,
      type: 'booking',
      link: '/guide'
    });
    res.json({ message: emailMessage, booking });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Payment failed' });
  }
});

router.put('/:id/reject', protect, allowRoles('guide'), async (req, res) => {
  try {
    const booking = await Booking.findOne({ _id: req.params.id, guide: req.user._id })
      .populate('tour', 'title')
      .populate('tourist', 'name email');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.status !== 'pending') return res.status(409).json({ message: 'Only pending requests can be rejected' });

    booking.status = 'rejected';
    booking.dateLocked = false;
    booking.paymentExpiresAt = undefined;
    await booking.save();

    await createNotification({
      user: booking.tourist._id,
      title: 'Booking request declined',
      message: `The guide could not accept “${booking.tour?.title || 'your selected tour'}”. Please choose another date or tour.`,
      type: 'booking',
      link: '/tours'
    });
    try {
      await sendBookingRejectedEmail({ tourist: booking.tourist, booking, tour: booking.tour });
    } catch (emailError) {
      console.error('Booking rejected email failed:', emailError.message);
    }

    res.json({ message: 'Booking rejected', booking });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not reject booking' });
  }
});

// Preview the exact tourist cancellation fee before confirmation.
router.get('/:id/cancellation-preview', protect, allowRoles('tourist'), async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, tourist: req.user._id });
  if (!booking) return res.status(404).json({ message: 'Booking not found' });
  if (['cancelled', 'completed', 'rejected', 'payment_expired', 'in_progress'].includes(booking.status)) {
    return res.status(400).json({ message: `A ${booking.status} booking cannot be cancelled` });
  }
  const wasPaid = booking.paymentStatus === 'demo_paid' || booking.paymentStatus === 'partially_refunded';
  res.json(
    wasPaid
      ? touristCancellationPolicy(booking.startDate, booking.totalPrice)
      : { feeRate: 0, cancellationFee: 0, refundAmount: 0 }
  );
});

// Tourist cancellation with automatic fee/refund calculation.
router.put('/:id/cancel-tourist', protect, allowRoles('tourist'), async (req, res) => {
  try {
    const booking = await Booking.findOne({ _id: req.params.id, tourist: req.user._id })
      .populate('tour')
      .populate('tourist guide', 'name email');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (['cancelled', 'completed', 'rejected', 'payment_expired', 'in_progress'].includes(booking.status)) {
      return res.status(400).json({ message: `A ${booking.status} booking cannot be cancelled` });
    }

    const wasPaid = booking.paymentStatus === 'demo_paid';
    const policy = wasPaid
      ? touristCancellationPolicy(booking.startDate, booking.totalPrice)
      : { feeRate: 0, cancellationFee: 0, refundAmount: 0 };
    booking.status = 'cancelled';
    booking.dateLocked = false;
    booking.paymentExpiresAt = undefined;
    booking.paymentStatus = wasPaid
      ? policy.refundAmount <= 0
        ? 'demo_paid'
        : policy.refundAmount < booking.totalPrice
          ? 'partially_refunded'
          : 'refunded'
      : 'pending';
    booking.cancellation = {
      cancelledBy: 'tourist',
      reason: String(req.body.reason || '').trim(),
      cancelledAt: new Date(),
      feeRate: policy.feeRate,
      cancellationFee: policy.cancellationFee,
      refundAmount: policy.refundAmount
    };
    await booking.save();

    await createNotification({
      user: booking.guide._id,
      title: 'Tourist cancelled a booking',
      message: wasPaid
        ? `${booking.tourist.name} cancelled “${booking.tour.title}”. Refund: $${policy.refundAmount}; fee: $${policy.cancellationFee}.`
        : `${booking.tourist.name} cancelled “${booking.tour.title}” before payment. No charge was made.`,
      type: 'booking',
      link: '/guide'
    });
    try {
      await Promise.all([
        sendCancellationEmail({
          recipient: booking.tourist,
          booking,
          tour: booking.tour,
          cancelledBy: 'tourist',
          reason: booking.cancellation.reason,
          refundAmount: policy.refundAmount,
          cancellationFee: policy.cancellationFee
        }),
        sendCancellationEmail({
          recipient: booking.guide,
          booking,
          tour: booking.tour,
          cancelledBy: 'tourist',
          reason: booking.cancellation.reason,
          refundAmount: policy.refundAmount,
          cancellationFee: policy.cancellationFee
        })
      ]);
    } catch (emailError) {
      booking.emailError = emailError.message;
      await booking.save();
    }

    res.json({
      message: `Booking cancelled. Refund: $${policy.refundAmount}. Cancellation fee: $${policy.cancellationFee}.`,
      booking,
      policy
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Guide cancels one booking. The tourist always receives a full refund; guide penalty depends on notice.
router.put('/:id/cancel-guide', protect, allowRoles('guide'), async (req, res) => {
  try {
    const reason = String(req.body.reason || '').trim();
    if (reason.length < 5) return res.status(400).json({ message: 'Please provide a cancellation reason' });
    const booking = await Booking.findOne({ _id: req.params.id, guide: req.user._id })
      .populate('tour')
      .populate('tourist guide', 'name email');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (['cancelled', 'completed', 'rejected', 'payment_expired'].includes(booking.status))
      return res.status(400).json({ message: `A ${booking.status} booking cannot be cancelled` });

    const wasPaid = booking.paymentStatus === 'demo_paid';
    const penalty = wasPaid
      ? guideCancellationPolicy(booking.startDate, booking.totalPrice)
      : { penaltyRate: 0, penaltyAmount: 0 };
    booking.status = 'cancelled';
    booking.dateLocked = false;
    booking.paymentExpiresAt = undefined;
    booking.paymentStatus = wasPaid ? 'refunded' : 'pending';
    booking.cancellation = {
      cancelledBy: 'guide',
      reason,
      cancelledAt: new Date(),
      feeRate: 0,
      cancellationFee: 0,
      refundAmount: wasPaid ? booking.totalPrice : 0,
      guidePenaltyRate: penalty.penaltyRate,
      guidePenaltyAmount: penalty.penaltyAmount
    };
    await booking.save();
    const refundAmount = wasPaid ? Number(booking.totalPrice || 0) : 0;
    await createNotification({
      user: booking.tourist._id,
      title: 'Your tour was cancelled by the guide',
      message: wasPaid
        ? `“${booking.tour.title}” was cancelled. A full refund of $${refundAmount} was recorded. Reason: ${reason}`
        : `“${booking.tour.title}” was cancelled before payment. No charge was made. Reason: ${reason}`,
      type: 'booking',
      link: '/bookings'
    });
    try {
      await Promise.all([
        sendCancellationEmail({
          recipient: booking.tourist,
          booking,
          tour: booking.tour,
          cancelledBy: 'guide',
          reason,
          refundAmount,
          cancellationFee: 0
        }),
        sendCancellationEmail({
          recipient: booking.guide,
          booking,
          tour: booking.tour,
          cancelledBy: 'guide',
          reason,
          refundAmount,
          cancellationFee: penalty.penaltyAmount
        })
      ]);
    } catch (emailError) {
      booking.emailError = emailError.message;
      await booking.save();
    }
    res.json({
      message: wasPaid
        ? `Booking cancelled. Tourist full refund: $${refundAmount}. Guide penalty: $${penalty.penaltyAmount}.`
        : 'Booking cancelled before payment. No tourist refund was required.',
      booking,
      penalty
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.put('/:id/rate-tourist', protect, allowRoles('guide'), upload.array('photos', 6), async (req, res) => {
  try {
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be from 1 to 5' });
    }

    const booking = await Booking.findOne({ _id: req.params.id, guide: req.user._id });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.status !== 'completed')
      return res.status(400).json({ message: 'Complete the trip before rating the tourist' });
    if (booking.guideRatingForTourist?.rating)
      return res.status(409).json({ message: 'Tourist already rated for this booking' });

    booking.guideRatingForTourist = {
      rating,
      comment: String(req.body.comment || '').trim(),
      photos: (req.files || []).map((file) => `/uploads/${file.filename}`),
      createdAt: new Date()
    };
    await booking.save();

    const rated = await Booking.find({
      tourist: booking.tourist,
      'guideRatingForTourist.rating': { $exists: true }
    });
    const average = rated.reduce((sum, item) => sum + Number(item.guideRatingForTourist.rating || 0), 0) / rated.length;

    await User.findByIdAndUpdate(booking.tourist, {
      touristRating: Number(average.toFixed(1)),
      touristReviewCount: rated.length
    });

    res.json({ message: 'Tourist rating saved', booking });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
