const mongoose = require('mongoose');

const DAYS_OF_WEEK = Object.freeze([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]);

const SLOT_TYPES = Object.freeze(['lecture', 'lab', 'tutorial', 'seminar']);

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const timeToMinutes = (hhmm) => {
  if (!TIME_REGEX.test(String(hhmm || ''))) return NaN;
  const [hours, minutes] = String(hhmm).split(':').map(Number);
  return hours * 60 + minutes;
};

const timetableSlotSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course is required'],
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department is required'],
    },
    semester: {
      type: Number,
      required: [true, 'Semester is required'],
      min: [1, 'Semester must be at least 1'],
      max: [12, 'Semester cannot exceed 12'],
    },
    section: {
      type: String,
      required: [true, 'Section is required'],
      uppercase: true,
      trim: true,
      maxlength: [10, 'Section cannot exceed 10 characters'],
    },
    faculty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Faculty member is required'],
    },
    dayOfWeek: {
      type: String,
      lowercase: true,
      enum: {
        values: DAYS_OF_WEEK,
        message: 'Day must be monday through saturday',
      },
      required: [true, 'Day of week is required'],
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      match: [TIME_REGEX, 'Start time must be in HH:mm 24-hour format'],
    },
    endTime: {
      type: String,
      required: [true, 'End time is required'],
      match: [TIME_REGEX, 'End time must be in HH:mm 24-hour format'],
    },
    startMinutes: {
      type: Number,
      required: true,
    },
    endMinutes: {
      type: Number,
      required: true,
    },
    room: {
      type: String,
      required: [true, 'Classroom/room is required'],
      uppercase: true,
      trim: true,
      maxlength: [40, 'Room cannot exceed 40 characters'],
    },
    type: {
      type: String,
      enum: SLOT_TYPES,
      default: 'lecture',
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

timetableSlotSchema.pre('validate', function computeMinutes(next) {
  if (this.startTime) {
    this.startMinutes = timeToMinutes(this.startTime);
  }
  if (this.endTime) {
    this.endMinutes = timeToMinutes(this.endTime);
  }
  if (
    Number.isFinite(this.startMinutes) &&
    Number.isFinite(this.endMinutes) &&
    this.endMinutes <= this.startMinutes
  ) {
    this.invalidate('endTime', 'End time must be later than start time');
  }
  next();
});

timetableSlotSchema.index({ department: 1, semester: 1, section: 1, dayOfWeek: 1, startMinutes: 1 });
timetableSlotSchema.index({ faculty: 1, dayOfWeek: 1, startMinutes: 1 });
timetableSlotSchema.index({ room: 1, dayOfWeek: 1, startMinutes: 1 });
timetableSlotSchema.index({ course: 1, isActive: 1 });

timetableSlotSchema.statics.DAYS_OF_WEEK = DAYS_OF_WEEK;
timetableSlotSchema.statics.SLOT_TYPES = SLOT_TYPES;
timetableSlotSchema.statics.timeToMinutes = timeToMinutes;

const TimetableSlot = mongoose.model('TimetableSlot', timetableSlotSchema);

module.exports = TimetableSlot;
