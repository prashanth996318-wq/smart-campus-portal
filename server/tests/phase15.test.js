const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { io: ioClient } = require('../../client/node_modules/socket.io-client');

const isLiveAtlas = process.env.TEST_LIVE_ATLAS === '1';

if (!isLiveAtlas) {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_smart_campus_32chars_min';
  process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_smart_campus_32chars_min';
  process.env.BCRYPT_SALT_ROUNDS = '8';
  process.env.CLIENT_URL = 'http://localhost:5173';
} else {
  process.env.NODE_ENV = 'test';
  process.env.RATE_LIMIT_MAX = '1000';
}

const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { getIsolatedTestMongoUri } = require('./helpers/testDb');
const app = require('../src/app');
const { initSocketServer } = require('../src/realtime/socketServer');
const User = require('../src/models/User');
const Department = require('../src/models/Department');
const Course = require('../src/models/Course');
const Attendance = require('../src/models/Attendance');
const Notification = require('../src/models/Notification');
const NotificationOutbox = require('../src/models/NotificationOutbox');
const { signAccessToken } = require('../src/utils/jwt');
const {
  calculateAttendanceRecovery,
  evaluateSupportPriority,
} = require('../src/services/academicIntelligenceService');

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
  return { status: res.status, body: await res.json() };
};

describe('Phase 15: Notifications & Academic Intelligence (Offline)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('Rejects unauthenticated requests (401) across /notifications and /intelligence', async () => {
    assert.equal((await api('/api/v1/notifications')).status, 401);
    assert.equal((await api('/api/v1/notifications/unread-count')).status, 401);
    assert.equal((await api('/api/v1/notifications/read-all', { method: 'PATCH' })).status, 401);
    assert.equal((await api('/api/v1/intelligence/me')).status, 401);
    assert.equal((await api('/api/v1/intelligence/faculty')).status, 401);
    assert.equal((await api('/api/v1/intelligence/admin')).status, 401);
  });

  it('Handles Attendance Recovery Calculator edge cases accurately', () => {
    const zero = calculateAttendanceRecovery({ attended: 0, total: 0, targetPercent: 75 });
    assert.equal(zero.status, 'insufficient_data');
    assert.equal(zero.classesNeeded, 0);

    const recover = calculateAttendanceRecovery({ attended: 6, total: 10, targetPercent: 75 });
    assert.equal(recover.meetsTarget, false);
    assert.equal(recover.classesNeeded, 6); // ceil((7.5 - 6)/0.25) = 6

    const onTrack = calculateAttendanceRecovery({ attended: 9, total: 10, targetPercent: 75 });
    assert.equal(onTrack.meetsTarget, true);
    assert.equal(onTrack.classesNeeded, 0);
    assert.equal(onTrack.canBufferAbsences, 2);

    const hundred = calculateAttendanceRecovery({ attended: 9, total: 10, targetPercent: 100 });
    assert.equal(hundred.achievable, false);
    assert.equal(hundred.classesNeeded, null);

    const impossibleRemaining = calculateAttendanceRecovery({
      attended: 2,
      total: 10,
      targetPercent: 75,
      remainingScheduledClasses: 4,
    });
    assert.equal(impossibleRemaining.achievable, false);
    assert.equal(impossibleRemaining.status, 'at_risk_remaining');
  });

  it('Evaluates explainable rule-based support priority boundaries cleanly', () => {
    const ins = evaluateSupportPriority({
      totalClasses: 2,
      attendancePercentage: 50,
      publishedExamCount: 0,
      examAveragePercentage: 0,
      config: {},
    });
    assert.equal(ins.supportPriority, 'insufficient_data');

    const high = evaluateSupportPriority({
      totalClasses: 10,
      attendancePercentage: 60,
      publishedExamCount: 1,
      examAveragePercentage: 80,
      config: {},
    });
    assert.equal(high.supportPriority, 'high');
    assert.equal(high.belowMinimumAttendance, true);

    const modBelowMin = evaluateSupportPriority({
      totalClasses: 10,
      attendancePercentage: 70,
      publishedExamCount: 1,
      examAveragePercentage: 80,
      config: {},
    });
    assert.equal(modBelowMin.supportPriority, 'moderate');
    assert.equal(modBelowMin.belowMinimumAttendance, true);

    const mod = evaluateSupportPriority({
      totalClasses: 10,
      attendancePercentage: 77,
      publishedExamCount: 1,
      examAveragePercentage: 80,
      config: {},
    });
    assert.equal(mod.supportPriority, 'moderate');
    assert.equal(mod.belowMinimumAttendance, false);

    const low = evaluateSupportPriority({
      totalClasses: 10,
      attendancePercentage: 90,
      publishedExamCount: 1,
      examAveragePercentage: 85,
      config: {},
    });
    assert.equal(low.supportPriority, 'low');
    assert.equal(low.belowMinimumAttendance, false);
  });
});

describe(
  'Phase 15: Live MongoDB Atlas + Socket.IO Real-Time Attendance & Intelligence Suite',
  { skip: !isLiveAtlas ? 'Set TEST_LIVE_ATLAS=1 to run live MongoDB Atlas tests' : false },
  () => {
    let adminUser;
    let facultyUser;
    let studentA;
    let studentB;
    let dept;
    let course;
    let adminToken;
    let facultyToken;
    let tokenA;
    let tokenB;

    before(async () => {
      await connectDB(getIsolatedTestMongoUri());
      server = http.createServer(app);
      initSocketServer(server, app.isOriginAllowed);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      const suffix = Date.now();
      adminUser = await User.findOne({ role: 'admin', isActive: true });
      [facultyUser, studentA, studentB] = await User.create([
        { name: 'P15 Faculty', email: `p15.fac.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'faculty' },
        { name: 'P15 Student A', email: `p15.stu.a.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'student' },
        { name: 'P15 Student B', email: `p15.stu.b.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'student' },
      ]);
      dept = await Department.create({
        name: `Phase 15 Dept ${suffix}`,
        code: `P15${String(suffix).slice(-4)}`,
      });
      course = await Course.create({
        name: 'Phase 15 Cloud Systems',
        code: `P15C${String(suffix).slice(-4)}`,
        department: dept._id,
        faculty: facultyUser._id,
        semester: 5,
        credits: 4,
      });

      adminToken = signAccessToken(adminUser);
      facultyToken = signAccessToken(facultyUser);
      tokenA = signAccessToken(studentA);
      tokenB = signAccessToken(studentB);
    });

    after(async () => {
      if (studentA && studentB) {
        await NotificationOutbox.deleteMany({ recipient: { $in: [studentA._id, studentB._id] } });
        await Notification.deleteMany({ recipient: { $in: [studentA._id, studentB._id] } });
        await Attendance.deleteMany({ student: { $in: [studentA._id, studentB._id] } });
      }
      if (course) await Course.deleteOne({ _id: course._id });
      if (dept) await Department.deleteOne({ _id: dept._id });
      if (facultyUser && studentA && studentB) {
        await User.deleteMany({ _id: { $in: [facultyUser._id, studentA._id, studentB._id] } });
      }
      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    });

    it('Delivers real-time Socket.IO attendance notification to Student A only & blocks cross-user subscribe', async () => {
      const sockA = ioClient(baseUrl, { auth: { token: tokenA }, transports: ['websocket'] });
      const sockB = ioClient(baseUrl, { auth: { token: tokenB }, transports: ['websocket'] });

      await Promise.all([
        new Promise((res) => sockA.on('connect', res)),
        new Promise((res) => sockB.on('connect', res)),
      ]);

      // Attempt forbidden cross-user subscribe
      const subAck = await new Promise((res) =>
        sockB.emit('subscribe', { userId: String(studentA._id) }, res)
      );
      assert.equal(subAck.ok, false);

      let receivedByB = false;
      sockB.on('notification:new', () => {
        receivedByB = true;
      });

      const receivedByAPromise = new Promise((resolve) => {
        sockA.once('notification:new', (payload) => resolve(payload));
      });

      const attRes = await api('/api/v1/attendance', {
        method: 'POST',
        token: facultyToken,
        body: {
          course: String(course._id),
          student: String(studentA._id),
          date: '2026-12-20',
          status: 'present',
        },
      });
      assert.equal(attRes.status, 201);

      const sockPayload = await receivedByAPromise;
      assert.equal(sockPayload.notification.severity, 'present');
      assert.match(sockPayload.notification.message, /Present/);
      assert.equal(receivedByB, false);

      // Duplicate attendance (409) must NOT produce another notification
      const dupRes = await api('/api/v1/attendance', {
        method: 'POST',
        token: facultyToken,
        body: {
          course: String(course._id),
          student: String(studentA._id),
          date: '2026-12-20',
          status: 'present',
        },
      });
      assert.equal(dupRes.status, 409);

      const countA = await api('/api/v1/notifications/unread-count', { token: tokenA });
      assert.equal(countA.body.data.unreadCount, 1);

      // Unchanged status correction creates NO new notification
      const attId = attRes.body.data._id;
      await api(`/api/v1/attendance/${attId}`, {
        method: 'PATCH',
        token: facultyToken,
        body: { status: 'present' },
      });
      assert.equal(
        (await api('/api/v1/notifications/unread-count', { token: tokenA })).body.data.unreadCount,
        1
      );

      // Genuine status correction creates correction notification
      const corrRes = await api(`/api/v1/attendance/${attId}`, {
        method: 'PATCH',
        token: facultyToken,
        body: { status: 'late' },
      });
      assert.equal(corrRes.status, 200);
      assert.equal(
        (await api('/api/v1/notifications/unread-count', { token: tokenA })).body.data.unreadCount,
        2
      );

      // Cross-student isolation: Student B cannot read/delete Student A's notification
      const listA = await api('/api/v1/notifications', { token: tokenA });
      const notifId = listA.body.data[0]._id;
      assert.equal(
        (await api(`/api/v1/notifications/${notifId}/read`, { method: 'PATCH', token: tokenB })).status,
        404
      );

      // Mark read & read-all
      assert.equal(
        (await api(`/api/v1/notifications/${notifId}/read`, { method: 'PATCH', token: tokenA })).status,
        200
      );
      assert.equal(
        (await api('/api/v1/notifications/read-all', { method: 'PATCH', token: tokenA })).status,
        200
      );
      assert.equal(
        (await api('/api/v1/notifications/unread-count', { token: tokenA })).body.data.unreadCount,
        0
      );

      sockA.disconnect();
      sockB.disconnect();
    });

    it('Generates deduplicated early warning & enforces role-based intelligence authorization', async () => {
      // Mark 3 absences via bulk/individual to drop Student A below 75%
      for (const d of ['2026-12-21', '2026-12-22', '2026-12-23']) {
        const r = await api('/api/v1/attendance', {
          method: 'POST',
          token: facultyToken,
          body: {
            course: String(course._id),
            student: String(studentA._id),
            date: d,
            status: 'absent',
          },
        });
        assert.equal(r.status, 201);
      }

      const alerts = await Notification.find({
        recipient: studentA._id,
        category: 'academic_alert',
      });
      assert.equal(alerts.length, 1);

      // Role checks on intelligence endpoints
      assert.equal((await api('/api/v1/intelligence/me', { token: tokenA })).status, 200);
      assert.equal((await api('/api/v1/intelligence/faculty', { token: tokenA })).status, 403);
      assert.equal((await api('/api/v1/intelligence/admin', { token: tokenA })).status, 403);
      assert.equal((await api('/api/v1/intelligence/faculty', { token: facultyToken })).status, 200);
      assert.equal((await api('/api/v1/intelligence/admin', { token: facultyToken })).status, 403);
      assert.equal((await api('/api/v1/intelligence/admin', { token: adminToken })).status, 200);
    });

    it('Supports bulk marking, Present->Absent->Present transitions, deletion & durable outbox recovery', async () => {
      const bulkRes = await api('/api/v1/attendance/bulk', {
        method: 'POST',
        token: facultyToken,
        body: {
          course: String(course._id),
          date: '2026-12-18',
          records: [
            { student: String(studentA._id), status: 'late' },
            { student: String(studentB._id), status: 'excused' },
          ],
        },
      });
      assert.equal(bulkRes.status, 201);
      const stuBList = await api('/api/v1/notifications', { token: tokenB });
      assert.ok(stuBList.body.data.some((n) => n.severity === 'excused'));

      const recA = bulkRes.body.data.find((r) => String(r.student) === String(studentA._id));
      await new Promise((r) => setTimeout(r, 15));
      const c1 = await api(`/api/v1/attendance/${recA._id}`, {
        method: 'PATCH',
        token: facultyToken,
        body: { status: 'absent' },
      });
      assert.equal(c1.status, 200);
      await new Promise((r) => setTimeout(r, 15));
      const c2 = await api(`/api/v1/attendance/${recA._id}`, {
        method: 'PATCH',
        token: facultyToken,
        body: { status: 'late' },
      });
      assert.equal(c2.status, 200);

      const origCreate = Notification.create.bind(Notification);
      Notification.create = async () => {
        throw new Error('Simulated transient notification DB failure');
      };
      let delRes;
      try {
        delRes = await api(`/api/v1/attendance/${recA._id}`, {
          method: 'DELETE',
          token: facultyToken,
        });
      } finally {
        Notification.create = origCreate;
      }
      assert.equal(delRes.status, 200);

      const pendingCount = await NotificationOutbox.countDocuments({
        recipient: studentA._id,
        status: 'pending',
      });
      assert.ok(pendingCount >= 1, 'Failed notification must be captured in durable outbox');

      const recoveredList = await api('/api/v1/notifications', { token: tokenA });
      assert.equal(recoveredList.status, 200);
      assert.ok(
        recoveredList.body.data.some((n) => /Removed|cancelled/i.test(n.title + n.message)),
        'Outbox notification must be recovered and persisted'
      );
      const remainingPending = await NotificationOutbox.countDocuments({
        recipient: studentA._id,
        status: 'pending',
      });
      assert.equal(remainingPending, 0);
    });
  }
);
