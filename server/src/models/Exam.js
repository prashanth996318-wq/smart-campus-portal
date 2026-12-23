const mongoose = require('mongoose');

const EXAM_TYPES = Object.freeze(['midterm', 'final', 'quiz', 'practical']);
const EXAM_STATUSES = Object.freeze(['scheduled', 'ongoing', 'completed', 'published']);

const examSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Exam title is required'],
      trim: true,
      minlength: [2, 'Exam title must be at least 2 characters'],
      maxlength: [140, 'Exam title cannot exceed 140 characters'],
    },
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
      uppercase: true,
      trim: true,
      maxlength: [10, 'Section cannot exceed 10 characters'],
      default: 'ALL',
    },
    type: {
      type: String,
      enum: {
        values: EXAM_TYPES,
        message: 'Exam type must be midterm, final, quiz, or practical',
      },
      required: [true, 'Exam type is required'],
    },
    date: {
      type: Date,
      required: [true, 'Exam date is required'],
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Start time must be in HH:mm 24-hour format'],
    },
    durationMinutes: {
      type: Number,
      required: [true, 'Duration in minutes is required'],
      min: [15, 'Duration must be at least 15 minutes'],
      max: [360, 'Duration cannot exceed 360 minutes'],
    },
    maxMarks: {
      type: Number,
      required: [true, 'Maximum marks are required'],
      min: [1, 'Maximum marks must be at least 1'],
      max: [1000, 'Maximum marks cannot exceed 1000'],
    },
    passingMarks: {
      type: Number,
      min: [0, 'Passing marks cannot be negative'],
      default: null,
    },
    room: {
      type: String,
      uppercase: true,
      trim: true,
      maxlength: [40, 'Room cannot exceed 40 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: EXAM_STATUSES,
      default: 'scheduled',
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: [600, 'Instructions cannot exceed 600 characters'],
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    publishedAt: {
      type: Date,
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

examSchema.pre('validate', function checkMarks(next) {
  if (this.passingMarks === null || this.passingMarks === undefined) {
    this.passingMarks = Math.round(this.maxMarks * 0.4 * 100) / 100;
  } else if (this.passingMarks > this.maxMarks) {
    this.invalidate('passingMarks', 'Passing marks cannot exceed maximum marks');
  }
  next();
});

examSchema.index({ department: 1, semester: 1, date: 1 });
examSchema.index({ course: 1, type: 1, date: 1 });
examSchema.index({ status: 1, date: 1 });

examSchema.statics.EXAM_TYPES = EXAM_TYPES;
examSchema.statics.EXAM_STATUSES = EXAM_STATUSES;

const Exam = mongoose.model('Exam', examSchema);

module.exports = Exam;
