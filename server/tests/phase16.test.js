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
const StudentProfile = require('../src/models/StudentProfile');
const Attendance = require('../src/models/Attendance');
const AttendanceSession = require('../src/models/AttendanceSession');
const QrCheckIn = require('../src/models/QrCheckIn');
const Notification = require('../src/models/Notification');
const NotificationOutbox = require('../src/models/NotificationOutbox');
const { signAccessToken } = require('../src/utils/jwt');
const { signQrToken, verifyQrToken } = require('../src/services/qrAttendanceService');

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

describe('Phase 16: Dynamic QR Attendance Security & Token Unit Checks (Offline)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('Rejects unauthenticated requests (401) across all /api/v1/attendance/qr endpoints', async () => {
    assert.equal((await api('/api/v1/attendance/qr/sessions', { method: 'POST', body: {} })).status, 401);
    assert.equal((await api('/api/v1/attendance/qr/sessions')).status, 401);
    assert.equal((await api('/api/v1/attendance/qr/scan', { method: 'POST', body: { qrToken: 'x' } })).status, 401);
  });

  it('Signs and verifies QR tokens, rejecting tampered and malformed tokens', () => {
    const mockSession = {
      _id: '676a1234567890abcdef1234',
      tokenVersion: 1,
      currentNonce: 'a'.repeat(32),
      rotationIntervalSeconds: 20,
      expiresAt: new Date(Date.now() + 60000),
    };
    const { qrToken } = signQrToken(mockSession);
    const decoded = verifyQrToken(qrToken);
    assert.equal(decoded.sid, mockSession._id);
    assert.equal(decoded.v, 1);

    // Tamper signature
    const parts = qrToken.split('.');
    const tampered = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -2)}zz`;
    assert.throws(() => verifyQrToken(tampered), /Invalid or tampered/i);

    // Malformed
    assert.throws(() => verifyQrToken('bad-token'), /Invalid QR code format/i);

    // Expired
    const expiredSession = {
      ...mockSession,
      expiresAt: new Date(Date.now() - 5000),
    };
    const { qrToken: expTok } = signQrToken(expiredSession);
    assert.throws(() => verifyQrToken(expTok), /expired/i);
  });
});

describe(
  'Phase 16: Live MongoDB Atlas + Socket.IO Dynamic QR Attendance E2E Suite',
  { skip: !isLiveAtlas ? 'Set TEST_LIVE_ATLAS=1 to run live MongoDB Atlas tests' : false },
  () => {
    let facultyA;
    let facultyB;
    let studentEnrolled;
    let studentUnenrolled;
    let dept;
    let otherDept;
    let course;
    let tokenFacA;
    let tokenFacB;
    let tokenStuEnrolled;
    let tokenStuUnenrolled;

    before(async () => {
      await connectDB(getIsolatedTestMongoUri());
      server = http.createServer(app);
      initSocketServer(server, app.isOriginAllowed);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      const suffix = Date.now();
      [facultyA, facultyB, studentEnrolled, studentUnenrolled] = await User.create([
        { name: 'P16 Fac A', email: `p16.faca.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'faculty' },
        { name: 'P16 Fac B', email: `p16.facb.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'faculty' },
        { name: 'P16 Stu Enrolled', email: `p16.stue.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'student' },
        { name: 'P16 Stu Unenrolled', email: `p16.stuu.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'student' },
      ]);

      [dept, otherDept] = await Department.create([
        { name: `P16 Dept A ${suffix}`, code: `P6A${String(suffix).slice(-3)}` },
        { name: `P16 Dept B ${suffix}`, code: `P6B${String(suffix).slice(-3)}` },
      ]);

      course = await Course.create({
        name: 'Phase 16 QR Systems',
        code: `QR${String(suffix).slice(-4)}`,
        department: dept._id,
        faculty: facultyA._id,
        semester: 5,
        credits: 4,
      });

      await StudentProfile.create([
        {
          user: studentEnrolled._id,
          enrollmentNo: `P16E${String(suffix).slice(-5)}`,
          rollNumber: `R16E${String(suffix).slice(-5)}`,
          department: dept._id,
          courses: [course._id],
          semester: 5,
          section: 'A',
        },
        {
          user: studentUnenrolled._id,
          enrollmentNo: `P16U${String(suffix).slice(-5)}`,
          rollNumber: `R16U${String(suffix).slice(-5)}`,
          department: otherDept._id,
          courses: [],
          semester: 1,
          section: 'B',
        },
      ]);

      tokenFacA = signAccessToken(facultyA);
      tokenFacB = signAccessToken(facultyB);
      tokenStuEnrolled = signAccessToken(studentEnrolled);
      tokenStuUnenrolled = signAccessToken(studentUnenrolled);
    });

    after(async () => {
      if (studentEnrolled && studentUnenrolled) {
        const stuIds = [studentEnrolled._id, studentUnenrolled._id];
        await NotificationOutbox.deleteMany({ recipient: { $in: stuIds } });
        await Notification.deleteMany({ recipient: { $in: stuIds } });
        await QrCheckIn.deleteMany({ student: { $in: stuIds } });
        await Attendance.deleteMany({ student: { $in: stuIds } });
        await StudentProfile.deleteMany({ user: { $in: stuIds } });
      }
      if (course) {
        await AttendanceSession.deleteMany({ course: course._id });
        await Course.deleteOne({ _id: course._id });
      }
      if (dept || otherDept) {
        await Department.deleteMany({ _id: { $in: [dept?._id, otherDept?._id].filter(Boolean) } });
      }
      if (facultyA) {
        await User.deleteMany({
          _id: { $in: [facultyA._id, facultyB._id, studentEnrolled._id, studentUnenrolled._id] },
        });
      }
      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    });

    it('Enforces course ownership, enrollment, atomic check-in, Socket.IO delivery, rotation & close', async () => {
      // 1. Unauthorized faculty B cannot start session
      const unauthFac = await api('/api/v1/attendance/qr/sessions', {
        method: 'POST',
        token: tokenFacB,
        body: { course: String(course._id), date: '2026-12-24', section: 'A' },
      });
      assert.equal(unauthFac.status, 403);

      // 2. Authorized faculty A starts session
      const startRes = await api('/api/v1/attendance/qr/sessions', {
        method: 'POST',
        token: tokenFacA,
        body: {
          course: String(course._id),
          date: '2026-12-24',
          section: 'A',
          durationMinutes: 10,
          rotationIntervalSeconds: 15,
        },
      });
      assert.equal(startRes.status, 201);
      const sessionId = startRes.body.data.session._id;
      const qrTokenV1 = startRes.body.data.qrToken;

      // 3. Overlapping active session for same course/date/section is rejected (409)
      const overlap = await api('/api/v1/attendance/qr/sessions', {
        method: 'POST',
        token: tokenFacA,
        body: { course: String(course._id), date: '2026-12-24', section: 'A' },
      });
      assert.equal(overlap.status, 409);

      // 4. Unenrolled student rejected (403)
      const unenrolledScan = await api('/api/v1/attendance/qr/scan', {
        method: 'POST',
        token: tokenStuUnenrolled,
        body: { qrToken: qrTokenV1 },
      });
      assert.equal(unenrolledScan.status, 403);

      // 5. Connect Student + Faculty Socket.IO and perform enrolled check-in
      const sockStu = ioClient(baseUrl, { auth: { token: tokenStuEnrolled }, transports: ['websocket'] });
      const sockFac = ioClient(baseUrl, { auth: { token: tokenFacA }, transports: ['websocket'] });
      await Promise.all([
        new Promise((r) => sockStu.on('connect', r)),
        new Promise((r) => sockFac.on('connect', r)),
      ]);

      const stuNotifPromise = new Promise((r) => sockStu.once('notification:new', r));
      const facCheckInPromise = new Promise((r) => sockFac.once('qr-session:checkin', r));

      // Simultaneous duplicate check-in race test
      const [scan1, scan2] = await Promise.all([
        api('/api/v1/attendance/qr/scan', {
          method: 'POST',
          token: tokenStuEnrolled,
          body: { qrToken: qrTokenV1 },
        }),
        api('/api/v1/attendance/qr/scan', {
          method: 'POST',
          token: tokenStuEnrolled,
          body: { qrToken: qrTokenV1 },
        }),
      ]);
      const statuses = [scan1.status, scan2.status].sort();
      assert.deepEqual(statuses, [201, 409]);

      const stuNotif = await stuNotifPromise;
      const facEvt = await facCheckInPromise;
      assert.equal(stuNotif.notification.severity, 'present');
      assert.equal(facEvt.totalCheckIns, 1);

      // 6. Rotate twice -> v1 token is no longer valid (401)
      await api(`/api/v1/attendance/qr/sessions/${sessionId}/rotate`, { method: 'POST', token: tokenFacA });
      await api(`/api/v1/attendance/qr/sessions/${sessionId}/rotate`, { method: 'POST', token: tokenFacA });
      const oldTokenScan = await api('/api/v1/attendance/qr/scan', {
        method: 'POST',
        token: tokenStuEnrolled,
        body: { qrToken: qrTokenV1 },
      });
      assert.equal(oldTokenScan.status, 401);

      // 7. Close session -> scan rejected (400)
      const closeRes = await api(`/api/v1/attendance/qr/sessions/${sessionId}/close`, {
        method: 'PATCH',
        token: tokenFacA,
      });
      assert.equal(closeRes.status, 200);
      assert.equal(closeRes.body.data.status, 'closed');

      const closedScan = await api('/api/v1/attendance/qr/scan', {
        method: 'POST',
        token: tokenStuEnrolled,
        body: { sessionCode: startRes.body.data.session.sessionCode },
      });
      assert.equal(closedScan.status, 400);

      sockStu.disconnect();
      sockFac.disconnect();
    });

    it('Verifies section restriction, previous-nonce grace, expired session release, manual conflict & partial failure rollback', async () => {
      // 1. Section restriction: studentEnrolled is Section A; starting Section B session must reject studentEnrolled (403)
      const secBSess = await api('/api/v1/attendance/qr/sessions', {
        method: 'POST',
        token: tokenFacA,
        body: {
          course: String(course._id),
          date: '2026-12-25',
          section: 'B',
          allowCodeFallback: false,
        },
      });
      assert.equal(secBSess.status, 201);
      const secBId = secBSess.body.data.session._id;
      const secBTokenV1 = secBSess.body.data.qrToken;

      const wrongSec = await api('/api/v1/attendance/qr/scan', {
        method: 'POST',
        token: tokenStuEnrolled,
        body: { qrToken: secBTokenV1 },
      });
      assert.equal(wrongSec.status, 403);

      // allowCodeFallback: false must reject sessionCode with 403
      const disabledCode = await api('/api/v1/attendance/qr/scan', {
        method: 'POST',
        token: tokenStuEnrolled,
        body: { sessionCode: secBSess.body.data.session.sessionCode },
      });
      assert.equal(disabledCode.status, 403);

      // 2. Expired session automatically releases active-session uniqueness
      await AttendanceSession.updateOne({ _id: secBId }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
      const newSecBSess = await api('/api/v1/attendance/qr/sessions', {
        method: 'POST',
        token: tokenFacA,
        body: { course: String(course._id), date: '2026-12-25', section: 'B' },
      });
      assert.equal(newSecBSess.status, 201);
      await api(`/api/v1/attendance/qr/sessions/${newSecBSess.body.data.session._id}/close`, {
        method: 'PATCH',
        token: tokenFacA,
      });

      // 3. Previous-nonce 5s grace window works on Section A session
      const secASess = await api('/api/v1/attendance/qr/sessions', {
        method: 'POST',
        token: tokenFacA,
        body: { course: String(course._id), date: '2026-12-26', section: 'A' },
      });
      assert.equal(secASess.status, 201);
      const tokenGraceV1 = secASess.body.data.qrToken;
      await api(`/api/v1/attendance/qr/sessions/${secASess.body.data.session._id}/rotate`, {
        method: 'POST',
        token: tokenFacA,
      });

      // 4. Partial DB failure during QrCheckIn.create rolls back Attendance atomically
      const origQrCreate = QrCheckIn.create.bind(QrCheckIn);
      QrCheckIn.create = async () => {
        throw new Error('Simulated partial QrCheckIn write failure');
      };
      let failedScan;
      try {
        failedScan = await api('/api/v1/attendance/qr/scan', {
          method: 'POST',
          token: tokenStuEnrolled,
          body: { qrToken: tokenGraceV1 },
        });
      } finally {
        QrCheckIn.create = origQrCreate;
      }
      assert.equal(failedScan.status, 500);
      const orphanCount = await Attendance.countDocuments({
        course: course._id,
        student: studentEnrolled._id,
        date: Attendance.normalizeUtcDate('2026-12-26'),
      });
      assert.equal(orphanCount, 0, 'Attendance must be rolled back if QrCheckIn fails');

      // Now grace-window scan succeeds (201)
      const graceOk = await api('/api/v1/attendance/qr/scan', {
        method: 'POST',
        token: tokenStuEnrolled,
        body: { qrToken: tokenGraceV1 },
      });
      assert.equal(graceOk.status, 201);
      await api(`/api/v1/attendance/qr/sessions/${secASess.body.data.session._id}/close`, {
        method: 'PATCH',
        token: tokenFacA,
      });

      // 5. Manual attendance conflict prevents duplicate QR check-in
      const manualRes = await api('/api/v1/attendance', {
        method: 'POST',
        token: tokenFacA,
        body: {
          course: String(course._id),
          student: String(studentEnrolled._id),
          date: '2026-12-27',
          status: 'present',
        },
      });
      assert.equal(manualRes.status, 201);
      const sess27 = await api('/api/v1/attendance/qr/sessions', {
        method: 'POST',
        token: tokenFacA,
        body: { course: String(course._id), date: '2026-12-27', section: 'A' },
      });
      const dupManualScan = await api('/api/v1/attendance/qr/scan', {
        method: 'POST',
        token: tokenStuEnrolled,
        body: { qrToken: sess27.body.data.qrToken },
      });
      assert.equal(dupManualScan.status, 409);
      await api(`/api/v1/attendance/qr/sessions/${sess27.body.data.session._id}/close`, {
        method: 'PATCH',
        token: tokenFacA,
      });
    });
  }
);
