const mongoose = require('mongoose');

// Admin promotion campaign: a percentage off for all tours or for selected tours,
// valid between two dates, with a note that is shown to travelers.
const discountSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    note: { type: String, default: '', trim: true, maxlength: 500 },
    percent: { type: Number, required: true, min: 1, max: 90 },
    scope: { type: String, enum: ['all', 'tours'], default: 'all' },
    tours: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Tour' }],
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    // Monthly campaigns repeat every month between two days of the month (for example 1 → 7),
    // as long as today is inside the overall validity period startsAt → endsAt.
    recurrence: { type: String, enum: ['none', 'monthly'], default: 'none' },
    monthDayFrom: { type: Number, min: 1, max: 31 },
    monthDayTo: { type: Number, min: 1, max: 31 },
    // Visual theme of the sale banner shown to travelers.
    theme: { type: String, enum: ['crimson', 'midnight', 'sunset'], default: 'crimson' },
    active: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

discountSchema.index({ active: 1, startsAt: 1, endsAt: 1 });

module.exports = mongoose.models.Discount || mongoose.model('Discount', discountSchema);
