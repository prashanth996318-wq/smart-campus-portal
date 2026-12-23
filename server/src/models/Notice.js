const mongoose = require('mongoose');

const NOTICE_CATEGORIES = Object.freeze([
  'academic',
  'exam',
  'event',
  'fee',
  'general',
  'urgent',
]);

const NOTICE_PRIORITIES = Object.freeze(['low', 'normal', 'high', 'urgent']);
const TARGET_ROLES = Object.freeze(['admin', 'faculty', 'student']);

const noticeSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Notice title is required'],
      trim: true,
      minlength: [2, 'Notice title must be at least 2 characters'],
      maxlength: [160, 'Notice title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      required: [true, 'Notice description is required'],
      trim: true,
      minlength: [5, 'Notice description must be at least 5 characters'],
      maxlength: [3000, 'Notice description cannot exceed 3000 characters'],
    },
    category: {
      type: String,
      enum: NOTICE_CATEGORIES,
      default: 'general',
    },
    priority: {
      type: String,
      enum: NOTICE_PRIORITIES,
      default: 'normal',
    },
    targetRoles: {
      type: [
        {
          type: String,
          enum: TARGET_ROLES,
        },
      ],
      default: ['admin', 'faculty', 'student'],
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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

noticeSchema.index({ isPublished: 1, isPinned: -1, publishedAt: -1 });
noticeSchema.index({ category: 1, priority: 1, publishedAt: -1 });
noticeSchema.index({ expiresAt: 1 });
noticeSchema.index({ title: 'text', description: 'text' });

noticeSchema.statics.CATEGORIES = NOTICE_CATEGORIES;
noticeSchema.statics.PRIORITIES = NOTICE_PRIORITIES;

const Notice = mongoose.model('Notice', noticeSchema);

module.exports = Notice;
