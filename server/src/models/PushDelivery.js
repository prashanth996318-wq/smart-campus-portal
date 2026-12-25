const mongoose = require('mongoose');

const DELIVERY_STATUSES = Object.freeze([
  'pending',
  'sent',
  'failed',
  'permanent_failure',
  'skipped',
]);

const pushDeliverySchema = new mongoose.Schema(
  {
    notification: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Notification',
      default: null,
    },
    subscription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PushSubscription',
      required: true,
    },
    user: {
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
    status: {
      type: String,
      enum: DELIVERY_STATUSES,
      default: 'pending',
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    nextRetryAt: {
      type: Date,
      default: Date.now,
    },
    lastStatusCode: {
      type: Number,
      default: null,
    },
    lastError: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    sentAt: {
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

pushDeliverySchema.index({ eventKey: 1, subscription: 1 }, { unique: true });
pushDeliverySchema.index({ status: 1, nextRetryAt: 1 });
pushDeliverySchema.index({ user: 1, createdAt: -1 });

pushDeliverySchema.statics.STATUSES = DELIVERY_STATUSES;

const PushDelivery = mongoose.model('PushDelivery', pushDeliverySchema);

module.exports = PushDelivery;
