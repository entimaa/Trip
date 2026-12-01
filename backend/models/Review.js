const mongoose = require('mongoose');
const reviewSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorRole: { type: String, enum: ['tourist', 'guide'], required: true },
    target: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tourist: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    guide: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tour: { type: mongoose.Schema.Types.ObjectId, ref: 'Tour', required: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', trim: true, maxlength: 1200 },
    photos: [{ type: String, trim: true }],
    isPublic: { type: Boolean, default: true }
  },
  { timestamps: true }
);
reviewSchema.index({ booking: 1, author: 1 }, { unique: true });
reviewSchema.index({ guide: 1, authorRole: 1, createdAt: -1 });
module.exports = mongoose.models.Review || mongoose.model('Review', reviewSchema);
