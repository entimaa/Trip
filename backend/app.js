// Express application (no network listener here, so tests can import it).
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const { securityHeaders, rateLimit } = require('./middleware/security');

const app = express();
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);
app.use('/api', rateLimit({ name: 'api', windowMs: 15 * 60 * 1000, max: 600 }));
app.use('/api/auth', rateLimit({ name: 'auth', windowMs: 15 * 60 * 1000, max: 100 }));
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      const error = new Error('Origin is not allowed by CORS');
      error.status = 403;
      return callback(error);
    },
    credentials: true
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '7d' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptimeSeconds: Math.round(process.uptime()),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

// Public platform numbers for the home page (counts only, no personal data).
app.get('/api/stats/public', async (_req, res) => {
  const User = require('./models/User');
  const Tour = require('./models/Tour');
  const Booking = require('./models/Booking');
  const Review = require('./models/Review');
  const [guides, tours, trips, reviews, cities] = await Promise.all([
    User.countDocuments({ role: 'guide', approvalStatus: 'approved', accountStatus: 'active' }),
    Tour.countDocuments({
      status: { $ne: 'cancelled' },
      isPublished: { $ne: false },
      approvalStatus: { $nin: ['pending', 'rejected'] }
    }),
    Booking.countDocuments({
      status: { $in: ['confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'] }
    }),
    Review.countDocuments({ authorRole: 'tourist', isPublic: { $ne: false } }),
    Tour.distinct('city', { status: { $ne: 'cancelled' } })
  ]);
  res.json({ guides, tours, trips, reviews, cities: cities.length });
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/guides', require('./routes/guideRoutes'));
app.use('/api/tours', require('./routes/tourRoutes'));
app.use('/api/bookings', require('./routes/bookingRoutes'));
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/admin/discounts', require('./routes/discountRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/visitors', require('./routes/visitorRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/favorites', require('./routes/favoriteRoutes'));
app.use('/api/contact', require('./routes/contactRoutes'));
app.use('/api/pricing', require('./routes/pricingRoutes'));
app.use('/api/comments', require('./routes/commentRoutes'));
app.use('/api/faq', require('./routes/faqRoutes'));

app.use((req, res) =>
  res.status(404).json({ code: 'NOT_FOUND', message: `Route not found: ${req.method} ${req.originalUrl}` })
);

// Central error handler (Express 5 forwards async errors here automatically).
app.use((error, _req, res, _next) => {
  if (process.env.NODE_ENV !== 'test') console.error(error);
  const validationError =
    error?.name === 'ValidationError' || error?.name === 'CastError' || error?.name === 'MulterError';
  const status = error.status || error.statusCode || (validationError ? 400 : 500);
  res.status(status).json({
    success: false,
    code: typeof error.code === 'string' ? error.code : status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR',
    message:
      status >= 500 && process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : error.message || 'Internal server error'
  });
});

module.exports = app;
