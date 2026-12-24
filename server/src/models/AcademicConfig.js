const mongoose = require('mongoose');

const academicConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
    },
    minimumAttendancePercent: {
      type: Number,
      default: 75,
      min: 40,
      max: 95,
    },
    moderateRiskAttendancePercent: {
      type: Number,
      default: 80,
      min: 45,
      max: 98,
    },
    highRiskAttendancePercent: {
      type: Number,
      default: 65,
      min: 20,
      max: 90,
    },
    moderateRiskExamPercent: {
      type: Number,
      default: 60,
      min: 25,
      max: 90,
    },
    highRiskExamPercent: {
      type: Number,
      default: 45,
      min: 10,
      max: 80,
    },
    significantDropPercent: {
      type: Number,
      default: 10,
      min: 3,
      max: 40,
    },
    warningCooldownHours: {
      type: Number,
      default: 24,
      min: 1,
      max: 720,
    },
    countLateAsAttended: {
      type: Boolean,
      default: true,
    },
    countExcusedAsAttended: {
      type: Boolean,
      default: true,
    },
    institutionTimezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true,
      maxlength: 60,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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

const AcademicConfig = mongoose.model('AcademicConfig', academicConfigSchema);

module.exports = AcademicConfig;
