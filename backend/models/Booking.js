const mongoose = require('mongoose');

const guideRatingSchema = new mongoose.Schema(
  {
    rating: { type: Number, min: 1, max: 5 },
    comment: { type: String, default: '' },
    photos: [{ type: String, trim: true }],
    createdAt: { type: Date }
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    tourist: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    guide: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tour: { type: mongoose.Schema.Types.ObjectId, ref: 'Tour', required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    startTime: { type: String, required: true },
    requestedMeetingTime: { type: String, default: '', trim: true, match: /^$|^([01]\d|2[0-3]):[0-5]\d$/ },
    confirmedMeetingTime: { type: String, default: '', trim: true, match: /^$|^([01]\d|2[0-3]):[0-5]\d$/ },
    guideProposedMeetingTime: { type: String, default: '', trim: true, match: /^$|^([01]\d|2[0-3]):[0-5]\d$/ },
    meetingStatus: { type: String, enum: ['requested', 'guide_proposed', 'agreed'], default: 'requested' },
    arrivalMode: { type: String, enum: ['city', 'flight'], default: 'city' },
    flightDetails: {
      flightNumber: { type: String, default: '', trim: true, maxlength: 40 },
      airport: { type: String, default: '', trim: true, maxlength: 160 },
      landingDate: { type: Date },
      landingTime: { type: String, default: '', trim: true, match: /^$|^([01]\d|2[0-3]):[0-5]\d$/ },
      airportBufferMinutes: { type: Number, min: 0, max: 300, default: 0 },
      travelToMeetingMinutes: { type: Number, min: 0, max: 300, default: 0 },
      earliestMeetingTime: { type: String, default: '', trim: true }
    },
    meetingNotes: { type: String, default: '', trim: true, maxlength: 500 },
    travelers: { type: Number, default: 1, min: 1, max: 20 },
    meetingPoint: { type: String, required: true, trim: true },
    route: [{ type: String, trim: true }],
    totalPrice: { type: Number, required: true, min: 0 },
    paidAt: { type: Date },
    // Price breakdown saved when the request is sent (optional: older bookings do not have it).
    pricing: {
      unitPrice: { type: Number, min: 0 },
      subtotal: { type: Number, min: 0 },
      groupPercent: { type: Number, default: 0 },
      groupAmount: { type: Number, default: 0 },
      promoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Discount' },
      promoTitle: { type: String, default: '' },
      promoPercent: { type: Number, default: 0 },
      promoAmount: { type: Number, default: 0 },
      discountTotal: { type: Number, default: 0 }
    },
    ticketNumber: { type: String, required: true, unique: true },
    cardLast4: { type: String, default: '' },
    paymentType: { type: String, enum: ['demo'], default: 'demo' },
    paymentStatus: {
      type: String,
      enum: ['pending', 'demo_paid', 'failed', 'partially_refunded', 'refunded'],
      default: 'pending'
    },
    status: {
      type: String,
      enum: [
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
      ],
      default: 'pending'
    },
    paymentExpiresAt: { type: Date },
    dateLocked: { type: Boolean, default: false },
    emailSent: { type: Boolean, default: false },
    emailError: { type: String, default: '' },
    cancellation: {
      cancelledBy: { type: String, enum: ['tourist', 'guide', 'admin'], default: undefined },
      reason: { type: String, default: '' },
      cancelledAt: { type: Date },
      feeRate: { type: Number, default: 0 },
      cancellationFee: { type: Number, default: 0 },
      refundAmount: { type: Number, default: 0 },
      guidePenaltyRate: { type: Number, default: 0 },
      guidePenaltyAmount: { type: Number, default: 0 }
    },
    guideRatingForTourist: { type: guideRatingSchema, default: undefined }
  },
  { timestamps: true }
);

bookingSchema.index({ tourist: 1, createdAt: -1 });
bookingSchema.index({ guide: 1, createdAt: -1 });
bookingSchema.index({ tour: 1, startDate: 1, endDate: 1 });
// A booking may be requested while the date is still open. Once the guide accepts,
// dateLocked marks that departure as exclusive until payment expiry/cancellation.
bookingSchema.index({ tour: 1, startDate: 1, dateLocked: 1 });
bookingSchema.index(
  { tour: 1, startDate: 1 },
  { unique: true, partialFilterExpression: { dateLocked: true }, name: 'unique_locked_departure' }
);
bookingSchema.index({ status: 1, dateLocked: 1, paymentExpiresAt: 1 });

module.exports = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
