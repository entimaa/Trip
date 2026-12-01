const mongoose = require('mongoose');

const visitorSchema = new mongoose.Schema(
  {
    visitorKey: { type: String, required: true, index: true },
    path: { type: String, default: '/' },
    visitedAt: { type: Date, default: Date.now, index: true }
  },
  { timestamps: true }
);

visitorSchema.index({ visitorKey: 1, visitedAt: 1 });

module.exports = mongoose.models.Visitor || mongoose.model('Visitor', visitorSchema);
