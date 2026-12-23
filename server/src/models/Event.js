const mongoose = require('mongoose');

const EVENT_CATEGORIES = Object.freeze([
  'academic',
  'cultural',
  'sports',
  'workshop',
  'seminar',
  'hackathon',
  'other',
]);

const EVENT_STATUSES = Object.freeze(['draft', 'published', 'completed', 'cancelled']);

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      minlength: [2, 'Event title must be at least 2 characters'],
      maxlength: [160, 'Event title cannot exceed 160 characters'],
    },
    description: {
      type: String,
      required: [true, 'Event description is required'],
      trim: true,
      minlength: [5, 'Event description must be at least 5 characters'],
      maxlength: [3000, 'Event description cannot exceed 3000 characters'],
    },
    category: {
      type: String,
      enum: EVENT_CATEGORIES,
      default: 'academic',
    },
    location: {
      type: String,
      required: [true, 'Event location is required'],
      trim: true,
      maxlength: [160, 'Location cannot exceed 160 characters'],
    },
    date: {
      type: Date,
      required: [true, 'Event date is required'],
    },
    startTime: {
      type: String,
      required: [true, 'Event start time is required'],
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Start time must be in HH:mm 24-hour format'],
    },
    endTime: {
      type: String,
      default: '',
      validate: {
        validator(val) {
          return val === '' || /^([01]\d|2[0-3]):([0-5]\d)$/.test(val);
        },
        message: 'End time must be in HH:mm 24-hour format',
      },
    },
    organizer: {
      type: String,
      required: [true, 'Event organizer is required'],
      trim: true,
      maxlength: [140, 'Organizer cannot exceed 140 characters'],
    },
    capacity: {
      type: Number,
      min: [1, 'Capacity must be at least 1'],
      default: 200,
    },
    status: {
      type: String,
      enum: EVENT_STATUSES,
      default: 'draft',
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    registeredUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    createdBy: {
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

eventSchema.index({ status: 1, date: 1 });
eventSchema.index({ category: 1, date: 1 });
eventSchema.index({ title: 'text', description: 'text', location: 'text' });

eventSchema.statics.CATEGORIES = EVENT_CATEGORIES;
eventSchema.statics.STATUSES = EVENT_STATUSES;

const Event = mongoose.model('Event', eventSchema);

module.exports = Event;
