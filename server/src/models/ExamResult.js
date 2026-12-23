const mongoose = require('mongoose');

const GRADES = Object.freeze(['A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'F', 'AB']);

const calculateGrade = (marksObtained, maxMarks, isAbsent = false) => {
  if (isAbsent) return 'AB';
  if (!maxMarks || maxMarks <= 0) return 'F';
  const pct = (marksObtained / maxMarks) * 100;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C+';
  if (pct >= 45) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
};

const examResultSchema = new mongoose.Schema(
  {
    exam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Exam',
      required: [true, 'Exam reference is required'],
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student reference is required'],
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course reference is required'],
    },
    marksObtained: {
      type: Number,
      required: [true, 'Marks obtained are required'],
      min: [0, 'Marks obtained cannot be negative'],
      max: [1000, 'Marks obtained cannot exceed 1000'],
    },
    isAbsent: {
      type: Boolean,
      default: false,
    },
    grade: {
      type: String,
      enum: GRADES,
      required: [true, 'Grade is required'],
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: [300, 'Remarks cannot exceed 300 characters'],
      default: '',
    },
    gradedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isPublished: {
      type: Boolean,
      default: false,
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

examResultSchema.index({ exam: 1, student: 1 }, { unique: true });
examResultSchema.index({ student: 1, isPublished: 1, createdAt: -1 });
examResultSchema.index({ course: 1, exam: 1 });

examResultSchema.statics.GRADES = GRADES;
examResultSchema.statics.calculateGrade = calculateGrade;

const ExamResult = mongoose.model('ExamResult', examResultSchema);

module.exports = ExamResult;
