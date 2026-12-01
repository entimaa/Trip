const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, default: '', trim: true, maxlength: 40 },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['tourist', 'guide', 'admin'], default: 'tourist' },
    isApproved: { type: Boolean, default: true },
    approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
    accountStatus: { type: String, enum: ['active', 'suspended', 'banned'], default: 'active', index: true },
    suspendedAt: { type: Date },
    suspensionReason: { type: String, default: '', maxlength: 500 },
    image: { type: String, default: '', trim: true },
    coverImage: { type: String, default: '', trim: true },
    bio: { type: String, default: '', maxlength: 5000 },
    languages: [{ type: String, trim: true, maxlength: 80 }],
    cities: [{ type: String, trim: true, maxlength: 120 }],
    specialties: [{ type: String, trim: true, maxlength: 120 }],
    gallery: [{ type: String, trim: true }],
    favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Tour' }],
    pricePerDay: { type: Number, default: 0, min: 0 },
    experienceYears: { type: Number, default: 0, min: 0, max: 80 },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0, min: 0 },
    touristRating: { type: Number, default: 0, min: 0, max: 5 },
    touristReviewCount: { type: Number, default: 0, min: 0 },
    resetPasswordCodeHash: { type: String, default: '', select: false },
    resetPasswordExpires: { type: Date, select: false },
    // Added fields (optional, safe for existing records):
    // - resetPasswordAttempts: wrong-code counter, the code is burned after 5 failures
    // - resetPasswordRequestedAt: enforces a cooldown between "send code" requests
    // - passwordChangedAt: tokens issued before this moment are rejected after a reset
    resetPasswordAttempts: { type: Number, default: 0, select: false },
    resetPasswordRequestedAt: { type: Date, select: false },
    passwordChangedAt: { type: Date, select: false }
  },
  { timestamps: true }
);

userSchema.index({ role: 1, approvalStatus: 1, accountStatus: 1 });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
