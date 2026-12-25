const mongoose = require('mongoose');

const DIGITAL_ID_STATUSES = Object.freeze(['active', 'expired', 'revoked', 'superseded']);

const digitalIdentitySchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    studentProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentProfile',
      required: true,
    },
    cardNumber: {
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
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    status: {
      type: String,
      enum: DIGITAL_ID_STATUSES,
      default: 'active',
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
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
    supersededBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DigitalIdentity',
      default: null,
    },
    snapshot: {
      institutionName: { type: String, default: 'SMART CAMPUS UNIVERSITY (DEMO)' },
      studentName: { type: String, required: true },
      registrationNo: { type: String, required: true },
      departmentName: { type: String, default: 'General Studies' },
      departmentCode: { type: String, default: 'GEN' },
      programme: { type: String, default: 'B.Tech' },
      semester: { type: Number, default: 1 },
      section: { type: String, default: 'A' },
      academicYear: { type: String, default: '2026-2027' },
      avatarUrl: { type: String, default: '' },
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

digitalIdentitySchema.index(
  { student: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);
digitalIdentitySchema.index({ student: 1, version: -1 });

digitalIdentitySchema.statics.STATUSES = DIGITAL_ID_STATUSES;

const DigitalIdentity = mongoose.model('DigitalIdentity', digitalIdentitySchema);

module.exports = DigitalIdentity;
