const router = require('express').Router();
const Review = require('../models/Review');
const Booking = require('../models/Booking');
const { protect, allowRoles } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { recomputeGuideRating } = require('../utils/reviewStats');

router.post('/', protect, allowRoles('tourist'), upload.array('photos', 6), async (req, res) => {
  try {
    const bookingId = String(req.body.bookingId || '').trim();
    const rating = Number(req.body.rating);
    if (!bookingId) return res.status(400).json({ message: 'Booking is required' });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      return res.status(400).json({ message: 'Choose 1 to 5 stars' });

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (String(booking.tourist) !== String(req.user._id))
      return res.status(403).json({ message: 'This booking does not belong to you' });
    if (booking.status !== 'completed')
      return res.status(400).json({ message: 'Reviews open after the trip is completed' });

    const review = await Review.create({
      author: req.user._id,
      authorRole: 'tourist',
      target: booking.guide,
      tourist: booking.tourist,
      guide: booking.guide,
      tour: booking.tour,
      booking: booking._id,
      rating,
      comment: String(req.body.comment || '').trim(),
      photos: (req.files || []).map((file) => `/uploads/${file.filename}`),
      isPublic: true
    });

    await recomputeGuideRating(booking.guide);
    res.status(201).json(review);
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'You already reviewed this trip' });
    if (error?.name === 'CastError') return res.status(404).json({ message: 'Booking not found' });
    res.status(500).json({ message: error.message || 'Could not save review' });
  }
});

router.get('/tour/:tourId', async (req, res) => {
  try {
    const rows = await Review.find({ tour: req.params.tourId, authorRole: 'tourist', isPublic: true })
      .populate('author', 'name image')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(rows);
  } catch (error) {
    if (error?.name === 'CastError') return res.json([]);
    res.status(500).json({ message: error.message || 'Could not load reviews' });
  }
});

router.get('/guide/:guideId', async (req, res) => {
  try {
    const rows = await Review.find({ guide: req.params.guideId, authorRole: 'tourist', isPublic: true })
      .populate('author', 'name image')
      .populate('tour', 'title city')
      .sort({ createdAt: -1 })
      .limit(200);
    res.json(rows);
  } catch (error) {
    if (error?.name === 'CastError') return res.json([]);
    res.status(500).json({ message: error.message || 'Could not load reviews' });
  }
});

router.get('/booking/:bookingId', protect, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.bookingId).select('tourist guide');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    const allowed =
      req.user.role === 'admin' ||
      String(booking.tourist) === String(req.user._id) ||
      String(booking.guide) === String(req.user._id);
    if (!allowed) return res.status(403).json({ message: 'Forbidden' });

    const rows = await Review.find({ booking: booking._id })
      .populate('author target', 'name image')
      .sort({ createdAt: 1 });
    res.json(rows);
  } catch (error) {
    if (error?.name === 'CastError') return res.status(404).json({ message: 'Booking not found' });
    res.status(500).json({ message: error.message || 'Could not load booking reviews' });
  }
});

module.exports = router;
