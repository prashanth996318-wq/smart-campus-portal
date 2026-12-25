const mongoose = require('mongoose');

const NOTIFICATION_CATEGORIES = Object.freeze([
  'attendance',
  'academic_alert',
  'exam',
  'timetable',
  'fee',
  'event',
  'complaint',
  'notice',
  'system',
]);

const NOTIFICATION_SEVERITIES = Object.freeze([
  'present',
  'absent',
  'late',
  'excused',
  'info',
  'warning',
]);

const NOTIFICATION_PRIORITIES = Object.freeze(['low', 'normal', 'high', 'urgent']);

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recipient is required'],
    },
    category: {
      type: String,
      enum: NOTIFICATION_CATEGORIES,
      required: [true, 'Category is required'],
    },
    severity: {
      type: String,
      enum: NOTIFICATION_SEVERITIES,
      default: 'info',
    },
    priority: {
      type: String,
      enum: NOTIFICATION_PRIORITIES,
      default: 'normal',
    },
    eventKey: {
      type: String,
      required: [true, 'Event key is required'],
      trim: true,
      maxlength: 200,
    },
    relatedEntity: {
      model: { type: String, trim: true, default: '' },
      id: { type: mongoose.Schema.Types.ObjectId, default: null },
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: 160,
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
      maxlength: 600,
    },
    link: {
      type: String,
      trim: true,
      default: '/portal',
      validate: {
        validator(v) {
          return !v || v.startsWith('/portal');
        },
        message: 'Notification link must be an internal /portal path.',
      },
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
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

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, category: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, priority: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, eventKey: 1 }, { unique: true });

notificationSchema.statics.CATEGORIES = NOTIFICATION_CATEGORIES;
notificationSchema.statics.SEVERITIES = NOTIFICATION_SEVERITIES;
notificationSchema.statics.PRIORITIES = NOTIFICATION_PRIORITIES;

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = Notification;
