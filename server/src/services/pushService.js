const webpush = require('web-push');
const { env } = require('../config/env');
const PushSubscription = require('../models/PushSubscription');
const PushDelivery = require('../models/PushDelivery');
const ApiError = require('../utils/ApiError');
const { isSafePushEndpoint } = require('../validators/pushValidators');

const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [30 * 1000, 120 * 1000, 300 * 1000];

const APPROVED_PORTAL_PREFIX = '/portal';

let customTransport = null;
let configuredVapidSignature = '';

const setPushTransport = (fn) => {
  customTransport = typeof fn === 'function' ? fn : null;
};

const isPushConfigured = (runtimeEnv = env) => {
  if (!runtimeEnv.webPushEnabled) return false;
  if (!runtimeEnv.vapidPublicKey || !runtimeEnv.vapidPrivateKey) return false;
  return true;
};

const ensureVapidConfigured = (runtimeEnv = env) => {
  if (!isPushConfigured(runtimeEnv)) return false;
  const sig = `${runtimeEnv.vapidSubject}|${runtimeEnv.vapidPublicKey}`;
  if (configuredVapidSignature !== sig) {
    webpush.setVapidDetails(
      runtimeEnv.vapidSubject || 'mailto:admin@smartcampus.edu',
      runtimeEnv.vapidPublicKey,
      runtimeEnv.vapidPrivateKey
    );
    configuredVapidSignature = sig;
  }
  return true;
};

const getPushConfigStatus = (runtimeEnv = env) => {
  if (!runtimeEnv.webPushEnabled) {
    return {
      enabled: false,
      configured: false,
      reason: 'Web Push is disabled (WEB_PUSH_ENABLED=false).',
    };
  }
  if (!runtimeEnv.vapidPublicKey || !runtimeEnv.vapidPrivateKey) {
    return {
      enabled: true,
      configured: false,
      reason: 'VAPID keys are not configured on the server.',
    };
  }
  return {
    enabled: true,
    configured: true,
    reason: 'Web Push is enabled and configured.',
  };
};

const getPublicKey = (runtimeEnv = env) => {
  const status = getPushConfigStatus(runtimeEnv);
  return {
    ...status,
    publicKey: status.configured ? runtimeEnv.vapidPublicKey : null,
  };
};

/**
 * Validates that notification navigation targets are strictly approved same-origin portal routes.
 */
const sanitizeNotificationUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string') return '/portal/notifications';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/')) return '/portal/notifications';
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return '/portal/notifications';
  if (!trimmed.startsWith(APPROVED_PORTAL_PREFIX)) return '/portal/notifications';
  // Strip any query string containing token-like parameters
  if (/token=|refresh=|password=|secret=/i.test(trimmed)) return '/portal/notifications';
  return trimmed;
};

const SAFE_CATEGORY_COPY = {
  attendance: {
    title: 'SMART CAMPUS — Attendance Update',
    body: 'Your attendance has been updated. Open Smart Campus to view details.',
    defaultUrl: '/portal/attendance',
  },
  academic_alert: {
    title: 'SMART CAMPUS — Academic Alert',
    body: 'An academic support update is available. Open Smart Campus to view details.',
    defaultUrl: '/portal/intelligence',
  },
  exam: {
    title: 'SMART CAMPUS — Examination Update',
    body: 'Your examination or result update is available. Open Smart Campus to view details.',
    defaultUrl: '/portal/exams',
  },
  timetable: {
    title: 'SMART CAMPUS — Timetable Update',
    body: 'Your class timetable has been updated. Open Smart Campus to view details.',
    defaultUrl: '/portal/timetable',
  },
  fee: {
    title: 'SMART CAMPUS — Fee Update',
    body: 'A campus fee update is available. Open Smart Campus to view details.',
    defaultUrl: '/portal/fees',
  },
  notice: {
    title: 'SMART CAMPUS — Campus Notice',
    body: 'A new campus notice has been published. Open Smart Campus to view details.',
    defaultUrl: '/portal/notices',
  },
  event: {
    title: 'SMART CAMPUS — Campus Event',
    body: 'A campus event update is available. Open Smart Campus to view details.',
    defaultUrl: '/portal/events',
  },
  complaint: {
    title: 'SMART CAMPUS — Complaint Update',
    body: 'Your complaint ticket has an update. Open Smart Campus to view details.',
    defaultUrl: '/portal/complaints',
  },
  credential: {
    title: 'SMART CAMPUS — Credential Update',
    body: 'Your digital ID or certificate status has been updated. Open Smart Campus to view details.',
    defaultUrl: '/portal/credentials',
  },
  system: {
    title: 'SMART CAMPUS — Campus Update',
    body: 'You have a new Smart Campus portal update. Open Smart Campus to view details.',
    defaultUrl: '/portal/notifications',
  },
};

/**
 * Builds a minimal, privacy-preserving push payload with no sensitive marks, fees, or personal data.
 */
const buildSafePushPayload = (notification) => {
  const cat = notification?.category || 'notice';
  const template = SAFE_CATEGORY_COPY[cat] || SAFE_CATEGORY_COPY.notice;
  const targetUrl = sanitizeNotificationUrl(notification?.link || template.defaultUrl);

  return {
    title: template.title,
    body: template.body,
    tag: `sc-${cat}-${String(notification?.eventKey || Date.now()).slice(0, 48)}`,
    url: targetUrl,
    category: cat,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
  };
};

const sendViaTransport = async (subscriptionDoc, payloadObj) => {
  const payloadStr = JSON.stringify(payloadObj);
  if (customTransport) {
    return customTransport(
      { endpoint: subscriptionDoc.endpoint, keys: subscriptionDoc.keys },
      payloadStr
    );
  }
  ensureVapidConfigured();
  return webpush.sendNotification(
    { endpoint: subscriptionDoc.endpoint, keys: subscriptionDoc.keys },
    payloadStr,
    { TTL: 86400 }
  );
};

const subscribeDevice = async (userId, { endpoint, keys, deviceLabel }, userAgent = '') => {
  if (!isSafePushEndpoint(endpoint)) {
    throw ApiError.badRequest('Invalid or unsafe push subscription endpoint.');
  }

  // Shared-device isolation: revoke any active subscription on this endpoint belonging to another user
  await PushSubscription.updateMany(
    { endpoint, user: { $ne: userId }, isActive: true },
    { $set: { isActive: false, revokedAt: new Date() } }
  );

  const sub = await PushSubscription.findOneAndUpdate(
    { user: userId, endpoint },
    {
      $set: {
        keys,
        deviceLabel: deviceLabel || 'Browser Device',
        userAgent: String(userAgent || '').slice(0, 200),
        isActive: true,
        revokedAt: null,
        lastUsedAt: new Date(),
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  return sub;
};

const listUserDevices = async (userId) => {
  return PushSubscription.find({ user: userId, isActive: true })
    .sort({ lastUsedAt: -1 })
    .lean()
    .then((docs) =>
      docs.map((d) => {
        let endpointHost = 'push-service';
        try {
          endpointHost = new URL(d.endpoint).hostname;
        } catch {
          // ignore
        }
        return {
          _id: d._id,
          deviceLabel: d.deviceLabel,
          endpointHost,
          isActive: d.isActive,
          lastUsedAt: d.lastUsedAt,
          createdAt: d.createdAt,
        };
      })
    );
};

const revokeDevice = async (userId, subscriptionId) => {
  const sub = await PushSubscription.findOne({ _id: subscriptionId });
  if (!sub) {
    throw ApiError.notFound('Push subscription not found.');
  }
  if (String(sub.user) !== String(userId)) {
    throw ApiError.forbidden('You cannot manage another user’s push subscription.');
  }
  sub.isActive = false;
  sub.revokedAt = new Date();
  await sub.save();
  return sub;
};

const revokeByEndpoint = async (userId, endpoint) => {
  if (!endpoint) return { modifiedCount: 0 };
  return PushSubscription.updateMany(
    { user: userId, endpoint, isActive: true },
    { $set: { isActive: false, revokedAt: new Date() } }
  );
};

const attemptSingleDelivery = async (delivery, sub, payloadObj) => {
  try {
    await sendViaTransport(sub, payloadObj);
    await Promise.all([
      PushDelivery.updateOne(
        { _id: delivery._id },
        {
          $set: {
            status: 'sent',
            sentAt: new Date(),
            lastStatusCode: 201,
            lastError: '',
          },
          $inc: { attempts: 1 },
        }
      ),
      PushSubscription.updateOne({ _id: sub._id }, { $set: { lastUsedAt: new Date() } }),
    ]);
    return { status: 'sent' };
  } catch (err) {
    const statusCode = Number(err?.statusCode || err?.status || 0) || null;
    const isPermanent = statusCode === 404 || statusCode === 410;
    const nextAttempts = (delivery.attempts || 0) + 1;

    if (isPermanent) {
      await Promise.all([
        PushDelivery.updateOne(
          { _id: delivery._id },
          {
            $set: {
              status: 'permanent_failure',
              lastStatusCode: statusCode,
              lastError: 'Subscription expired or unsubscribed (404/410)',
            },
            $inc: { attempts: 1 },
          }
        ),
        PushSubscription.updateOne(
          { _id: sub._id },
          { $set: { isActive: false, revokedAt: new Date() } }
        ),
      ]);
      return { status: 'permanent_failure' };
    }

    const exhausted = nextAttempts >= MAX_ATTEMPTS;
    const backoff = BACKOFF_MS[Math.min(nextAttempts - 1, BACKOFF_MS.length - 1)];
    await PushDelivery.updateOne(
      { _id: delivery._id },
      {
        $set: {
          status: exhausted ? 'failed' : 'pending',
          lastStatusCode: statusCode,
          lastError: String(err?.message || 'Push delivery error').slice(0, 280),
          nextRetryAt: new Date(Date.now() + backoff),
        },
        $inc: { attempts: 1 },
      }
    );
    return { status: exhausted ? 'failed' : 'pending' };
  }
};

const dispatchPushForNotification = async (
  notification,
  { forceInTest = false, skipIfForeground = false, isUserConnectedFn = null } = {}
) => {
  if (!notification || !notification.recipient || !notification.eventKey) {
    return { dispatched: 0, skipped: true };
  }
  if (process.env.TEST_ISOLATE_BROADCASTS === '1' && !forceInTest && !customTransport) {
    return { dispatched: 0, skipped: true, reason: 'test_isolated' };
  }
  if (!customTransport && !isPushConfigured()) {
    return { dispatched: 0, skipped: true, reason: 'push_not_configured' };
  }

  if (skipIfForeground && typeof isUserConnectedFn === 'function') {
    if (isUserConnectedFn(notification.recipient)) {
      return { dispatched: 0, skipped: true, reason: 'foreground_socket_active' };
    }
  }

  const subs = await PushSubscription.find({
    user: notification.recipient,
    isActive: true,
  });

  if (subs.length === 0) return { dispatched: 0 };

  const payload = buildSafePushPayload(notification);
  let sentCount = 0;

  for (const sub of subs) {
    let delivery;
    try {
      delivery = await PushDelivery.create({
        notification: notification._id || null,
        subscription: sub._id,
        user: notification.recipient,
        eventKey: notification.eventKey,
        status: 'pending',
        attempts: 0,
      });
    } catch (err) {
      if (err && err.code === 11000) {
        // Deduplicated by eventKey + subscription
        continue;
      }
      throw err;
    }

    const res = await attemptSingleDelivery(delivery, sub, payload);
    if (res.status === 'sent') sentCount += 1;
  }

  return { dispatched: sentCount };
};

const reconcilePendingPushDeliveries = async ({ forceInTest = false } = {}) => {
  if (process.env.TEST_ISOLATE_BROADCASTS === '1' && !forceInTest) return 0;
  if (!customTransport && !isPushConfigured()) return 0;

  const due = await PushDelivery.find({
    status: 'pending',
    attempts: { $lt: MAX_ATTEMPTS },
    nextRetryAt: { $lte: new Date() },
  })
    .populate('notification')
    .limit(25);

  let processed = 0;
  for (const delivery of due) {
    const sub = await PushSubscription.findOne({ _id: delivery.subscription, isActive: true });
    if (!sub) {
      await PushDelivery.updateOne(
        { _id: delivery._id },
        { $set: { status: 'skipped', lastError: 'Subscription inactive' } }
      );
      continue;
    }
    const payload = delivery.notification
      ? buildSafePushPayload(delivery.notification)
      : {
          title: 'SMART CAMPUS',
          body: 'You have a new campus notification. Open Smart Campus to view details.',
          tag: `sc-retry-${delivery.eventKey.slice(0, 32)}`,
          url: '/portal/notifications',
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
        };
    await attemptSingleDelivery(delivery, sub, payload);
    processed += 1;
  }
  return processed;
};

const sendTestPush = async (userId) => {
  if (!customTransport && !isPushConfigured()) {
    throw ApiError.badRequest(
      'Web Push is not enabled or VAPID keys are not configured on the server.'
    );
  }
  const subs = await PushSubscription.find({ user: userId, isActive: true });
  if (subs.length === 0) {
    throw ApiError.badRequest('No active push devices registered for your account.');
  }

  const payload = {
    title: 'SMART CAMPUS — Test Notification',
    body: 'Background Web Push is active on this device.',
    tag: `sc-test-${Date.now()}`,
    url: '/portal/profile',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
  };

  let sent = 0;
  let failed = 0;
  for (const sub of subs) {
    const delivery = await PushDelivery.create({
      subscription: sub._id,
      user: userId,
      eventKey: `test:${userId}:${Date.now()}:${sub._id}`,
      status: 'pending',
    });
    const res = await attemptSingleDelivery(delivery, sub, payload);
    if (res.status === 'sent') sent += 1;
    else failed += 1;
  }

  return { sent, failed, totalDevices: subs.length };
};

module.exports = {
  setPushTransport,
  isPushConfigured,
  getPushConfigStatus,
  getPublicKey,
  sanitizeNotificationUrl,
  buildSafePushPayload,
  subscribeDevice,
  listUserDevices,
  revokeDevice,
  revokeByEndpoint,
  dispatchPushForNotification,
  reconcilePendingPushDeliveries,
  sendTestPush,
};
