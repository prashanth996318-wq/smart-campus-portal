const mongoose = require('mongoose');
const CertificateTemplate = require('./CertificateTemplate');

const REQUEST_STATUSES = Object.freeze([
  'pending',
  'under_review',
  'approved',
  'rejected',
  'issued',
  'revoked',
  'cancelled',
]);

const certificateRequestSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    studentProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentProfile',
      default: null,
    },
    recommendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    category: {
      type: String,
      enum: CertificateTemplate.CATEGORIES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    purpose: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    achievementDetails: {
      type: String,
      trim: true,
      maxlength: 600,
      default: '',
    },
    template: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CertificateTemplate',
      default: null,
    },
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      default: 'pending',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    issuedCertificate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'IssuedCertificate',
      default: null,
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

certificateRequestSchema.index({ student: 1, status: 1, createdAt: -1 });
certificateRequestSchema.index({ recommendedBy: 1, createdAt: -1 });
certificateRequestSchema.index(
  { student: 1, category: 1, title: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['pending', 'under_review', 'approved'] } },
  }
);

certificateRequestSchema.statics.STATUSES = REQUEST_STATUSES;

const CertificateRequest = mongoose.model('CertificateRequest', certificateRequestSchema);

module.exports = CertificateRequest;
