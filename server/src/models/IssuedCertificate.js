const mongoose = require('mongoose');
const CertificateTemplate = require('./CertificateTemplate');

const ISSUED_STATUSES = Object.freeze(['valid', 'revoked', 'expired']);

const issuedCertificateSchema = new mongoose.Schema(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CertificateRequest',
      required: true,
      unique: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    certificateNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    verificationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    category: {
      type: String,
      enum: CertificateTemplate.CATEGORIES,
      required: true,
    },
    status: {
      type: String,
      enum: ISSUED_STATUSES,
      default: 'valid',
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    revocationReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    snapshot: {
      institutionName: { type: String, default: 'SMART CAMPUS UNIVERSITY (DEMO)' },
      title: { type: String, required: true },
      recipientName: { type: String, required: true },
      registrationNo: { type: String, required: true },
      departmentName: { type: String, default: 'General Studies' },
      category: { type: String, required: true },
      description: { type: String, required: true },
      signatoryName: { type: String, default: '' },
      signatoryTitle: { type: String, default: '' },
      isDemo: { type: Boolean, default: true },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

issuedCertificateSchema.index({ student: 1, issuedAt: -1 });
issuedCertificateSchema.index({ status: 1, issuedAt: -1 });

issuedCertificateSchema.statics.STATUSES = ISSUED_STATUSES;

const IssuedCertificate = mongoose.model('IssuedCertificate', issuedCertificateSchema);

module.exports = IssuedCertificate;
