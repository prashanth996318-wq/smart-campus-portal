const mongoose = require('mongoose');
const Attendance = require('./Attendance');

const qrCheckInSchema = new mongoose.Schema(
  {
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AttendanceSession',
      required: true,
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    attendanceRecord: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attendance',
      required: true,
    },
    date: {
      type: Date,
      required: true,
      set: Attendance.normalizeUtcDate,
    },
    checkedInAt: {
      type: Date,
      default: Date.now,
    },
    tokenVersion: {
      type: Number,
      required: true,
    },
    method: {
      type: String,
      enum: ['qr_camera', 'session_code'],
      default: 'qr_camera',
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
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

qrCheckInSchema.index({ session: 1, student: 1 }, { unique: true });
qrCheckInSchema.index({ course: 1, student: 1, date: 1 }, { unique: true });
qrCheckInSchema.index({ session: 1, checkedInAt: -1 });

const QrCheckIn = mongoose.model('QrCheckIn', qrCheckInSchema);

module.exports = QrCheckIn;
