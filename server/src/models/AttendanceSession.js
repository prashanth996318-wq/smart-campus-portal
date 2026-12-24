const mongoose = require('mongoose');
const Attendance = require('./Attendance');

const SESSION_STATUSES = Object.freeze(['active', 'closed', 'expired']);

const attendanceSessionSchema = new mongoose.Schema(
  {
    sessionCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course is required'],
    },
    faculty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Faculty is required'],
    },
    date: {
      type: Date,
      required: [true, 'Session date is required'],
      set: Attendance.normalizeUtcDate,
    },
    section: {
      type: String,
      uppercase: true,
      trim: true,
      maxlength: 10,
      default: 'A',
    },
    sessionLabel: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'Lecture Session',
    },
    status: {
      type: String,
      enum: SESSION_STATUSES,
      default: 'active',
    },
    durationMinutes: {
      type: Number,
      min: 1,
      max: 120,
      default: 10,
    },
    rotationIntervalSeconds: {
      type: Number,
      min: 10,
      max: 120,
      default: 20,
    },
    allowCodeFallback: {
      type: Boolean,
      default: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    tokenVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    currentNonce: {
      type: String,
      required: true,
    },
    previousNonce: {
      type: String,
      default: '',
    },
    previousNonceValidUntil: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        delete ret.currentNonce;
        delete ret.previousNonce;
        return ret;
      },
    },
  }
);

// Prevent overlapping active sessions for the same course + date + section
attendanceSessionSchema.index(
  { course: 1, date: 1, section: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);
attendanceSessionSchema.index({ faculty: 1, status: 1, createdAt: -1 });
attendanceSessionSchema.index({ expiresAt: 1 });

attendanceSessionSchema.statics.STATUSES = SESSION_STATUSES;

const AttendanceSession = mongoose.model('AttendanceSession', attendanceSessionSchema);

module.exports = AttendanceSession;
