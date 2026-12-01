const mongoose = require('mongoose');

const tourSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    city: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    price: { type: Number, required: true, min: 0 },
    duration: { type: String, required: true, trim: true, maxlength: 80 },
    image: { type: String, default: '' },
    videoUrl: { type: String, default: '', trim: true },
    video: { type: String, default: '', trim: true },
    durationDays: { type: Number, min: 1, max: 30, default: 1 },
    // Legacy fixed startTime/meetingPoint are kept for existing records. New bookings use
    // the guide's working window plus one of the structured meeting points below.
    startTime: { type: String, default: '09:00', trim: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    availableFrom: { type: String, default: '09:00', trim: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    availableUntil: { type: String, default: '18:00', trim: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    slotMinutes: { type: Number, enum: [30, 60], default: 30 },
    airportBufferMinutes: { type: Number, min: 30, max: 240, default: 90 },
    meetingPoint: { type: String, default: '', trim: true, maxlength: 300 },
    meetingPoints: [
      {
        label: { type: String, required: true, trim: true, maxlength: 120 },
        address: { type: String, required: true, trim: true, maxlength: 300 },
        travelFromAirportMinutes: { type: Number, min: 0, max: 240, default: 30 }
      }
    ],
    itinerary: [{ type: String, trim: true }],
    availableDates: [{ date: { type: Date, required: true }, enabled: { type: Boolean, default: true } }],
    guide: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // Lifecycle status. Legacy tours without this field are treated as active by the public route.
    status: {
      type: String,
      enum: ['active', 'cancelled', 'archived'],
      default: 'active',
      index: true
    },

    // Lets the guide hide a tour without deleting or cancelling it.
    isPublished: { type: Boolean, default: true, index: true },

    // Admin moderation. Default approved preserves the existing project workflow.
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'approved',
      index: true
    },
    rejectionReason: { type: String, default: '' },

    // Maximum travelers in one accepted group. Legacy records without a value use 20.
    capacity: { type: Number, min: 1, max: 20, default: 20 },

    cancellationReason: { type: String, default: '' },
    cancelledAt: { type: Date }
  },
  { timestamps: true }
);

tourSchema.index({ guide: 1, createdAt: -1 });
tourSchema.index({ city: 1, status: 1, isPublished: 1 });

module.exports = mongoose.models.Tour || mongoose.model('Tour', tourSchema);
