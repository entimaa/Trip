const mongoose = require('mongoose');

const faqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 240 },
    answer: { type: String, required: true, trim: true, maxlength: 3000 },
    category: {
      type: String,
      enum: ['booking', 'discounts', 'payment', 'cancellation', 'guides', 'account'],
      default: 'booking'
    },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true }
  },
  { timestamps: true }
);

module.exports = mongoose.models.Faq || mongoose.model('Faq', faqSchema);
