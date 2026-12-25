const mongoose = require('mongoose');

const credentialAuditLogSchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      enum: ['digital_id', 'certificate_request', 'issued_certificate'],
      required: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetStudent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    details: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
  },
  { timestamps: true }
);

credentialAuditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
credentialAuditLogSchema.index({ targetStudent: 1, createdAt: -1 });

const CredentialAuditLog = mongoose.model('CredentialAuditLog', credentialAuditLogSchema);

module.exports = CredentialAuditLog;
