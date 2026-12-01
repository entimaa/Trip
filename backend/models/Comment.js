const mongoose = require('mongoose');

// Public questions/comments on a tour. A reply points to its root comment (parent),
// which turns every comment into a small conversation thread.
const commentSchema = new mongoose.Schema(
  {
    tour: { type: mongoose.Schema.Types.ObjectId, ref: 'Tour', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorRole: { type: String, enum: ['tourist', 'guide', 'admin'], required: true },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null, index: true },
    text: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
    isDeleted: { type: Boolean, default: false },
    editedAt: { type: Date }
  },
  { timestamps: true }
);

commentSchema.index({ tour: 1, parent: 1, createdAt: -1 });

module.exports = mongoose.models.Comment || mongoose.model('Comment', commentSchema);
