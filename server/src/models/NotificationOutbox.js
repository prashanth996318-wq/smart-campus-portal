const mongoose = require('mongoose');

const notificationOutboxSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    eventKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'dispatched'],
      default: 'pending',
    },
    attempts: {
      type: Number,
      default: 1,
    },
    lastError: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

notificationOutboxSchema.index({ recipient: 1, status: 1, createdAt: 1 });
notificationOutboxSchema.index({ recipient: 1, eventKey: 1 }, { unique: true });

const NotificationOutbox = mongoose.model('NotificationOutbox', notificationOutboxSchema);

module.exports = NotificationOutbox;
