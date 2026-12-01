const mongoose = require('mongoose');
const contactMessageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 180 },
    subject: { type: String, required: true, trim: true, maxlength: 180 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    status: { type: String, enum: ['new', 'in_progress', 'resolved'], default: 'new', index: true }
  },
  { timestamps: true }
);
module.exports = mongoose.model('ContactMessage', contactMessageSchema);
