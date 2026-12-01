const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    action: { type: String, required: true, trim: true, maxlength: 120, index: true },
    targetType: { type: String, required: true, trim: true, maxlength: 80 },
    targetId: { type: mongoose.Schema.Types.ObjectId },
    summary: { type: String, default: '', trim: true, maxlength: 500 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, default: '', maxlength: 120 }
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });
module.exports = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
