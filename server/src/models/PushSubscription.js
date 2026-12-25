const mongoose = require('mongoose');

const pushSubscriptionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
    },
    endpoint: {
      type: String,
      required: [true, 'Push endpoint is required'],
      trim: true,
      maxlength: [2048, 'Endpoint URL is too long'],
    },
    keys: {
      p256dh: {
        type: String,
        required: [true, 'p256dh key is required'],
        trim: true,
        maxlength: 256,
      },
      auth: {
        type: String,
        required: [true, 'auth secret is required'],
        trim: true,
        maxlength: 128,
      },
    },
    deviceLabel: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'Browser Device',
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        let endpointHost = '';
        try {
          endpointHost = new URL(ret.endpoint).hostname;
        } catch {
          endpointHost = 'push-service';
        }
        delete ret.__v;
        delete ret.keys;
        delete ret.endpoint;
        ret.endpointHost = endpointHost;
        return ret;
      },
    },
  }
);

pushSubscriptionSchema.index({ user: 1, endpoint: 1 }, { unique: true });
pushSubscriptionSchema.index({ endpoint: 1, isActive: 1 });
pushSubscriptionSchema.index({ user: 1, isActive: 1, lastUsedAt: -1 });

const PushSubscription = mongoose.model('PushSubscription', pushSubscriptionSchema);

module.exports = PushSubscription;
