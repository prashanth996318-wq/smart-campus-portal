const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const isLiveAtlas = process.env.TEST_LIVE_ATLAS === '1';

if (!isLiveAtlas) {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_smart_campus_32chars_min';
  process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_smart_campus_32chars_min';
  process.env.BCRYPT_SALT_ROUNDS = '8';
  process.env.CLIENT_URL = 'http://localhost:5173';
} else {
  process.env.NODE_ENV = 'test';
  process.env.TEST_ISOLATE_BROADCASTS = '1';
  process.env.RATE_LIMIT_MAX = '1000';
}

const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { getIsolatedTestMongoUri } = require('./helpers/testDb');
const app = require('../src/app');
const User = require('../src/models/User');
const Department = require('../src/models/Department');
const Course = require('../src/models/Course');
const Attendance = require('../src/models/Attendance');
const Notification = require('../src/models/Notification');
const NotificationOutbox = require('../src/models/NotificationOutbox');
const PushSubscription = require('../src/models/PushSubscription');
const PushDelivery = require('../src/models/PushDelivery');
const { signAccessToken } = require('../src/utils/jwt');
const { isSafePushEndpoint, subscribeSchema } = require('../src/validators/pushValidators');
const pushService = require('../src/services/pushService');

let server;
let baseUrl;

const api = async (path, { method = 'GET', token, body } = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
};

describe('Phase 20: Web Push Security, SSRF, Payloads & Config (Offline)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('Rejects unauthenticated requests (401) across /api/v1/push/*', async () => {
    assert.equal((await api('/api/v1/push/public-key')).status, 401);
    assert.equal((await api('/api/v1/push/status')).status, 401);
    assert.equal((await api('/api/v1/push/devices')).status, 401);
    assert.equal((await api('/api/v1/push/subscribe', { method: 'POST', body: {} })).status, 401);
    assert.equal((await api('/api/v1/push/test', { method: 'POST' })).status, 401);
  });

  it('Reports disabled or missing VAPID credentials gracefully without crashing', () => {
    const disabled = pushService.getPushConfigStatus({ webPushEnabled: false });
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.configured, false);

    const missingKeys = pushService.getPushConfigStatus({
      webPushEnabled: true,
      vapidPublicKey: '',
      vapidPrivateKey: '',
    });
    assert.equal(missingKeys.enabled, true);
    assert.equal(missingKeys.configured, false);
    assert.equal(pushService.getPublicKey({ webPushEnabled: false }).publicKey, null);
  });

  it('Rejects invalid and SSRF-targeted push endpoints', () => {
    assert.equal(isSafePushEndpoint('https://fcm.googleapis.com/fcm/send/abc1234567890123'), true);
    assert.equal(isSafePushEndpoint('http://fcm.googleapis.com/fcm/send/abc'), false);
    assert.equal(isSafePushEndpoint('https://localhost/push'), false);
    assert.equal(isSafePushEndpoint('https://127.0.0.1/push'), false);
    assert.equal(isSafePushEndpoint('https://169.254.169.254/latest/meta-data'), false);
    assert.equal(isSafePushEndpoint('https://10.0.0.5/push'), false);
    assert.equal(isSafePushEndpoint('https://internal.local/push'), false);
    assert.equal(
      subscribeSchema.body.safeParse({
        endpoint: 'https://127.0.0.1/evil',
        keys: { p256dh: 'A'.repeat(32), auth: 'B'.repeat(22) },
      }).success,
      false
    );
  });

  it('Generates minimal privacy-preserving push payloads and sanitizes navigation URLs', () => {
    assert.equal(pushService.sanitizeNotificationUrl('https://evil.com/phish'), '/portal/notifications');
    assert.equal(pushService.sanitizeNotificationUrl('//evil.com'), '/portal/notifications');
    assert.equal(pushService.sanitizeNotificationUrl('/portal/exams?token=secret123'), '/portal/notifications');
    assert.equal(pushService.sanitizeNotificationUrl('/portal/attendance'), '/portal/attendance');

    const payload = pushService.buildSafePushPayload({
      category: 'exam',
      eventKey: 'exam:123',
      title: 'Math Midterm: 42/100 (FAIL)',
      message: 'Confidential marks details',
      link: '/portal/exams',
    });
    assert.equal(payload.url, '/portal/exams');
    assert.ok(!payload.body.includes('42/100'));
    assert.ok(!payload.title.includes('FAIL'));
  });
});

describe(
  'Phase 20: Live MongoDB Atlas Web Push Subscriptions, Isolation, Retries & Delivery Suite',
  { skip: !isLiveAtlas },
  () => {
    const createdUsers = [];
    const createdSubs = [];
    const stamp = `p20_${Date.now()}`;
    let userAToken;
    let userBToken;
    let facultyToken;
    let userA;
    let userB;
    let facultyUser;
    let dept;
    let course;
    const sharedEndpoint = `https://updates.push.services.mozilla.com/wpush/v2/${stamp}`;
    const validKeys = {
      p256dh: 'BOr7_3x0exampleP256dhKeyValueForTesting0123456789abcdef',
      auth: 'AuthSecretTestKey_012345',
    };

    before(async () => {
      await connectDB(getIsolatedTestMongoUri());
      server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      [userA, userB, facultyUser] = await Promise.all([
        User.create({ name: 'P20 Student A', email: `${stamp}_a@test.edu`, passwordHash: 'Pass@1234', role: 'student' }),
        User.create({ name: 'P20 Student B', email: `${stamp}_b@test.edu`, passwordHash: 'Pass@1234', role: 'student' }),
        User.create({ name: 'P20 Faculty', email: `${stamp}_f@test.edu`, passwordHash: 'Pass@1234', role: 'faculty' }),
      ]);
      createdUsers.push(userA._id, userB._id, facultyUser._id);
      userAToken = signAccessToken(userA);
      userBToken = signAccessToken(userB);
      facultyToken = signAccessToken(facultyUser);

      dept = await Department.create({ name: `P20 Dept ${stamp}`, code: `P20${stamp.slice(-4)}` });
      course = await Course.create({
        code: `CS20${stamp.slice(-4)}`,
        name: 'Phase 20B Push Course',
        department: dept._id,
        semester: 3,
        credits: 4,
        faculty: facultyUser._id,
      });
    });

    after(async () => {
      pushService.setPushTransport(null);
      await Attendance.deleteMany({ course: course._id });
      await Notification.deleteMany({ recipient: { $in: createdUsers } });
      await NotificationOutbox.deleteMany({ recipient: { $in: createdUsers } });
      await PushDelivery.deleteMany({ user: { $in: createdUsers } });
      await PushSubscription.deleteMany({ user: { $in: createdUsers } });
      await Course.deleteMany({ _id: course._id });
      await Department.deleteMany({ _id: dept._id });
      await User.deleteMany({ _id: { $in: createdUsers } });
      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    });

    it('Supports authenticated subscription, idempotent re-subscribe, cross-user isolation (403), and shared-device takeover', async () => {
      // User A subscribes
      const subRes = await api('/api/v1/push/subscribe', {
        method: 'POST',
        token: userAToken,
        body: { endpoint: sharedEndpoint, keys: validKeys, deviceLabel: 'Chrome Laptop' },
      });
      assert.equal(subRes.status, 201);
      assert.equal(subRes.body.data.keys, undefined);
      assert.equal(subRes.body.data.endpoint, undefined);
      assert.equal(subRes.body.data.endpointHost, 'updates.push.services.mozilla.com');
      const subAId = subRes.body.data._id;
      createdSubs.push(subAId);

      // Duplicate subscribe updates idempotently without creating a second record
      const dupRes = await api('/api/v1/push/subscribe', {
        method: 'POST',
        token: userAToken,
        body: { endpoint: sharedEndpoint, keys: validKeys, deviceLabel: 'Chrome Laptop Updated' },
      });
      assert.equal(dupRes.status, 201);
      assert.equal(dupRes.body.data._id, subAId);

      // User B cannot delete User A's subscription (403)
      const crossDel = await api(`/api/v1/push/subscriptions/${subAId}`, {
        method: 'DELETE',
        token: userBToken,
      });
      assert.equal(crossDel.status, 403);

      // Shared-device isolation: User B registers the same browser endpoint -> User A's subscription is revoked!
      const subBRes = await api('/api/v1/push/subscribe', {
        method: 'POST',
        token: userBToken,
        body: { endpoint: sharedEndpoint, keys: validKeys, deviceLabel: 'Shared Browser' },
      });
      assert.equal(subBRes.status, 201);

      const userADevices = await api('/api/v1/push/devices', { token: userAToken });
      assert.equal(userADevices.body.data.length, 0);

      // Logout endpoint revocation
      const unsubB = await api('/api/v1/push/unsubscribe-endpoint', {
        method: 'POST',
        token: userBToken,
        body: { endpoint: sharedEndpoint },
      });
      assert.equal(unsubB.status, 200);
      const userBDevices = await api('/api/v1/push/devices', { token: userBToken });
      assert.equal(userBDevices.body.data.length, 0);
    });

    it('Handles mocked delivery, deduplication, transient retries, and 410 permanent expiration', async () => {
      await api('/api/v1/push/subscribe', {
        method: 'POST',
        token: userAToken,
        body: { endpoint: `${sharedEndpoint}/d1`, keys: validKeys, deviceLabel: 'Mock Device' },
      });

      let sendCalls = 0;
      pushService.setPushTransport(async () => {
        sendCalls += 1;
        return { statusCode: 201 };
      });

      const notif = {
        _id: userA._id,
        recipient: userA._id,
        category: 'attendance',
        eventKey: `p20:dedupe:${stamp}`,
        link: '/portal/attendance',
      };

      const first = await pushService.dispatchPushForNotification(notif, { forceInTest: true, skipIfForeground: false });
      const second = await pushService.dispatchPushForNotification(notif, { forceInTest: true, skipIfForeground: false });
      assert.equal(first.dispatched, 1);
      assert.equal(second.dispatched, 0);
      assert.equal(sendCalls, 1);

      // Transient failure -> pending retry -> reconciled on next pass
      let failOnce = true;
      pushService.setPushTransport(async () => {
        if (failOnce) {
          failOnce = false;
          const err = new Error('503 Service Unavailable');
          err.statusCode = 503;
          throw err;
        }
        return { statusCode: 201 };
      });

      const transientRes = await pushService.dispatchPushForNotification(
        { recipient: userA._id, category: 'notice', eventKey: `p20:retry:${stamp}`, link: '/portal/notices' },
        { forceInTest: true, skipIfForeground: false }
      );
      assert.equal(transientRes.dispatched, 0);

      await PushDelivery.updateMany(
        { eventKey: `p20:retry:${stamp}` },
        { $set: { nextRetryAt: new Date(Date.now() - 1000) } }
      );
      const reconciled = await pushService.reconcilePendingPushDeliveries({ forceInTest: true });
      assert.equal(reconciled, 1);

      // 410 Gone permanently deactivates subscription
      pushService.setPushTransport(async () => {
        const err = new Error('Gone');
        err.statusCode = 410;
        throw err;
      });
      await pushService.dispatchPushForNotification(
        { recipient: userA._id, category: 'fee', eventKey: `p20:gone:${stamp}`, link: '/portal/fees' },
        { forceInTest: true, skipIfForeground: false }
      );
      const activeAfterGone = await api('/api/v1/push/devices', { token: userAToken });
      assert.equal(activeAfterGone.body.data.length, 0);
    });

    it('Phase 20B: End-to-end faculty attendance marking delivers multi-device push to target student only and respects opt-out & delete/re-mark', async () => {
      // Register 2 devices for Student A and 1 device for Student B
      await api('/api/v1/push/subscribe', {
        method: 'POST',
        token: userAToken,
        body: { endpoint: `${sharedEndpoint}/a-phone`, keys: validKeys, deviceLabel: 'Student A Phone' },
      });
      await api('/api/v1/push/subscribe', {
        method: 'POST',
        token: userAToken,
        body: { endpoint: `${sharedEndpoint}/a-laptop`, keys: validKeys, deviceLabel: 'Student A Laptop' },
      });
      await api('/api/v1/push/subscribe', {
        method: 'POST',
        token: userBToken,
        body: { endpoint: `${sharedEndpoint}/b-phone`, keys: validKeys, deviceLabel: 'Student B Phone' },
      });

      const delivered = [];
      pushService.setPushTransport(async (sub, payloadStr) => {
        delivered.push({ endpoint: sub.endpoint, payload: JSON.parse(payloadStr) });
        return { statusCode: 201 };
      });

      // 1. Faculty marks manual attendance for Student A -> both devices receive privacy-safe push, Student B gets 0
      const markRes = await api('/api/v1/attendance', {
        method: 'POST',
        token: facultyToken,
        body: {
          course: String(course._id),
          student: String(userA._id),
          date: '2026-04-01',
          status: 'present',
        },
      });
      assert.equal(markRes.status, 201);
      const aDeliveries = delivered.filter((d) => d.endpoint.includes('/a-'));
      const bDeliveries = delivered.filter((d) => d.endpoint.includes('/b-'));
      assert.equal(aDeliveries.length, 2);
      assert.equal(bDeliveries.length, 0);
      assert.equal(aDeliveries[0].payload.url, '/portal/attendance');
      assert.ok(aDeliveries[0].payload.body.includes('Your attendance has been updated'));

      // 2. Delete and re-mark same status on same date -> still delivers fresh notification & push (no eventKey collision)
      const attId = markRes.body.data._id;
      assert.equal((await api(`/api/v1/attendance/${attId}`, { method: 'DELETE', token: facultyToken })).status, 200);
      const beforeRemark = delivered.length;
      assert.equal(
        (
          await api('/api/v1/attendance', {
            method: 'POST',
            token: facultyToken,
            body: {
              course: String(course._id),
              student: String(userA._id),
              date: '2026-04-01',
              status: 'present',
            },
          })
        ).status,
        201
      );
      assert.ok(delivered.length > beforeRemark);

      // 3. Student B opts out of attendance notifications -> bulk mark skips Student B push
      await User.updateOne({ _id: userB._id }, { $set: { 'notificationPreferences.attendance': false } });
      const beforeBulk = delivered.length;
      const bulkRes = await api('/api/v1/attendance/bulk', {
        method: 'POST',
        token: facultyToken,
        body: {
          course: String(course._id),
          date: '2026-04-02',
          records: [
            { student: String(userA._id), status: 'late' },
            { student: String(userB._id), status: 'absent' },
          ],
        },
      });
      assert.equal(bulkRes.status, 201);
      const newDeliveries = delivered.slice(beforeBulk);
      assert.equal(newDeliveries.filter((d) => d.endpoint.includes('/a-')).length, 2);
      assert.equal(newDeliveries.filter((d) => d.endpoint.includes('/b-')).length, 0);
    });
  }
);
