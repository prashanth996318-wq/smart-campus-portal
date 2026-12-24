const mongoose = require('mongoose');

const academicNoteSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student is required'],
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Author is required'],
    },
    note: {
      type: String,
      required: [true, 'Intervention note is required'],
      trim: true,
      minlength: [5, 'Note must be at least 5 characters'],
      maxlength: [500, 'Note cannot exceed 500 characters'],
    },
    status: {
      type: String,
      enum: ['open', 'reviewed', 'resolved'],
      default: 'open',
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

academicNoteSchema.index({ student: 1, createdAt: -1 });
academicNoteSchema.index({ course: 1, status: 1, createdAt: -1 });

const AcademicNote = mongoose.model('AcademicNote', academicNoteSchema);

module.exports = AcademicNote;
