const mongoose = require('mongoose');

const CERTIFICATE_CATEGORIES = Object.freeze([
  'bonafide',
  'participation',
  'achievement',
  'course_completion',
  'internship',
  'custom',
]);

const certificateTemplateSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 100,
    },
    category: {
      type: String,
      enum: CERTIFICATE_CATEGORIES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    institutionName: {
      type: String,
      trim: true,
      default: 'SMART CAMPUS UNIVERSITY (DEMO)',
    },
    bodyTemplate: {
      type: String,
      required: true,
      trim: true,
      maxlength: 800,
    },
    signatoryName: {
      type: String,
      trim: true,
      default: 'Office of Academic Registrar (SAMPLE)',
    },
    signatoryTitle: {
      type: String,
      trim: true,
      default: 'Authorized Academic Signatory (DEMO)',
    },
    isDemo: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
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

certificateTemplateSchema.statics.CATEGORIES = CERTIFICATE_CATEGORIES;

const CertificateTemplate = mongoose.model('CertificateTemplate', certificateTemplateSchema);

module.exports = CertificateTemplate;
