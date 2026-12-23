const mongoose = require('mongoose');

const ATTENDANCE_STATUSES = Object.freeze(['present', 'absent', 'late', 'excused']);

const normalizeUtcDate = (value) => {
  if (!value) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

const attendanceSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course is required'],
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student is required'],
    },
    date: {
      type: Date,
      required: [true, 'Attendance date is required'],
      set: normalizeUtcDate,
    },
    status: {
      type: String,
      enum: {
        values: ATTENDANCE_STATUSES,
        message: 'Status must be present, absent, late, or excused',
      },
      required: [true, 'Attendance status is required'],
    },
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'markedBy user is required'],
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: [300, 'Remarks cannot exceed 300 characters'],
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

// Prevent duplicate attendance for same student + course + calendar day
attendanceSchema.index({ course: 1, student: 1, date: 1 }, { unique: true });
attendanceSchema.index({ student: 1, date: -1 });
attendanceSchema.index({ course: 1, date: -1, status: 1 });

attendanceSchema.statics.STATUSES = ATTENDANCE_STATUSES;
attendanceSchema.statics.normalizeUtcDate = normalizeUtcDate;

const Attendance = mongoose.model('Attendance', attendanceSchema);

module.exports = Attendance;
