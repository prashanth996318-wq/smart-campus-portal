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
const StudentProfile = require('../src/models/StudentProfile');
const TimetableSlot = require('../src/models/TimetableSlot');
const Exam = require('../src/models/Exam');
const ExamResult = require('../src/models/ExamResult');
const FeeRecord = require('../src/models/FeeRecord');
const Complaint = require('../src/models/Complaint');
const Notice = require('../src/models/Notice');
const Event = require('../src/models/Event');
const Notification = require('../src/models/Notification');
const NotificationOutbox = require('../src/models/NotificationOutbox');
const { signAccessToken } = require('../src/utils/jwt');
const {
  updatePreferencesSchema,
  listNotificationsQuerySchema,
} = require('../src/validators/notificationValidators');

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

describe('Phase 17: Notification Preferences & Query Validators (Offline)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('Rejects unauthenticated requests (401) on preferences & reminder sync', async () => {
    assert.equal((await api('/api/v1/notifications/preferences')).status, 401);
    assert.equal((await api('/api/v1/notifications/preferences', { method: 'PATCH', body: { notices: false } })).status, 401);
    assert.equal((await api('/api/v1/notifications/reminders/sync', { method: 'POST' })).status, 401);
  });

  it('Validates notification preferences and search/priority query parameters strictly', () => {
    assert.equal(updatePreferencesSchema.body.safeParse({ notices: false, fees: true }).success, true);
    assert.equal(updatePreferencesSchema.body.safeParse({ unknownField: true }).success, false);
    assert.equal(listNotificationsQuerySchema.query.safeParse({ priority: 'high', search: 'exam' }).success, true);
    assert.equal(listNotificationsQuerySchema.query.safeParse({ priority: 'invalid' }).success, false);
  });
});

describe(
  'Phase 17: Live MongoDB Atlas Campus-Wide Real-Time Notification Integration Suite',
  { skip: !isLiveAtlas ? 'Set TEST_LIVE_ATLAS=1 to run live MongoDB Atlas tests' : false },
  () => {
    let adminUser;
    let facultyUser;
    let studentA;
    let studentB;
    let deptA;
    let deptB;
    let courseA;
    let adminToken;
    let facultyToken;
    let tokenA;
    let tokenB;
    const createdIds = {
      exams: [],
      slots: [],
      fees: [],
      complaints: [],
      notices: [],
      events: [],
    };

    before(async () => {
      await connectDB(getIsolatedTestMongoUri());
      server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      const suffix = Date.now();
      adminUser = await User.findOne({ role: 'admin', isActive: true });
      [facultyUser, studentA, studentB] = await User.create([
        { name: 'P17 Faculty', email: `p17.fac.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'faculty' },
        { name: 'P17 Student A', email: `p17.stua.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'student' },
        { name: 'P17 Student B', email: `p17.stub.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'student' },
      ]);
      [deptA, deptB] = await Department.create([
        { name: `P17 Dept A ${suffix}`, code: `P7A${String(suffix).slice(-3)}` },
        { name: `P17 Dept B ${suffix}`, code: `P7B${String(suffix).slice(-3)}` },
      ]);
      courseA = await Course.create({
        name: 'Phase 17 Distributed AI',
        code: `P7C${String(suffix).slice(-4)}`,
        department: deptA._id,
        faculty: facultyUser._id,
        semester: 5,
        credits: 4,
      });
      await StudentProfile.create([
        {
          user: studentA._id,
          enrollmentNo: `P17A${String(suffix).slice(-5)}`,
          rollNumber: `R17A${String(suffix).slice(-5)}`,
          department: deptA._id,
          courses: [courseA._id],
          semester: 5,
          section: 'A',
        },
        {
          user: studentB._id,
          enrollmentNo: `P17B${String(suffix).slice(-5)}`,
          rollNumber: `R17B${String(suffix).slice(-5)}`,
          department: deptB._id,
          courses: [],
          semester: 1,
          section: 'B',
        },
      ]);

      adminToken = signAccessToken(adminUser);
      facultyToken = signAccessToken(facultyUser);
      tokenA = signAccessToken(studentA);
      tokenB = signAccessToken(studentB);
    });

    after(async () => {
      const entityIds = [
        ...createdIds.exams,
        ...createdIds.slots,
        ...createdIds.fees,
        ...createdIds.complaints,
        ...createdIds.notices,
        ...createdIds.events,
      ];
      if (entityIds.length) {
        await NotificationOutbox.deleteMany({ 'payload.relatedEntity.id': { $in: entityIds } });
        await Notification.deleteMany({ 'relatedEntity.id': { $in: entityIds } });
      }
      if (studentA && studentB) {
        const ids = [studentA._id, studentB._id, facultyUser?._id].filter(Boolean);
        await NotificationOutbox.deleteMany({ recipient: { $in: ids } });
        await Notification.deleteMany({ recipient: { $in: ids } });
      }
      if (createdIds.exams.length) {
        await ExamResult.deleteMany({ exam: { $in: createdIds.exams } });
        await Exam.deleteMany({ _id: { $in: createdIds.exams } });
      }
      if (createdIds.slots.length) await TimetableSlot.deleteMany({ _id: { $in: createdIds.slots } });
      if (createdIds.fees.length) await FeeRecord.deleteMany({ _id: { $in: createdIds.fees } });
      if (createdIds.complaints.length) await Complaint.deleteMany({ _id: { $in: createdIds.complaints } });
      if (createdIds.notices.length) await Notice.deleteMany({ _id: { $in: createdIds.notices } });
      if (createdIds.events.length) await Event.deleteMany({ _id: { $in: createdIds.events } });
      if (studentA && studentB) {
        await StudentProfile.deleteMany({ user: { $in: [studentA._id, studentB._id] } });
      }
      if (courseA) await Course.deleteOne({ _id: courseA._id });
      if (deptA || deptB) {
        await Department.deleteMany({ _id: { $in: [deptA?._id, deptB?._id].filter(Boolean) } });
      }
      if (facultyUser && studentA && studentB) {
        await User.deleteMany({ _id: { $in: [facultyUser._id, studentA._id, studentB._id] } });
      }
      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    });

    it('Delivers scoped notifications across Exam, Timetable, Fee, Complaint, Notice, Event & respects preferences', async () => {
      // 1. Exam scheduled + result published -> Student A receives; Student B receives nothing
      const examDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const exRes = await api('/api/v1/exams', {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'Midterm P17',
          course: String(courseA._id),
          type: 'midterm',
          date: examDate,
          startTime: '10:00',
          durationMinutes: 90,
          maxMarks: 100,
        },
      });
      assert.equal(exRes.status, 201);
      const examId = exRes.body.data._id;
      createdIds.exams.push(examId);

      await api(`/api/v1/exams/${examId}/results`, {
        method: 'POST',
        token: facultyToken,
        body: { student: String(studentA._id), marksObtained: 88 },
      });
      const pubRes = await api(`/api/v1/exams/${examId}/publish`, {
        method: 'PATCH',
        token: adminToken,
      });
      assert.equal(pubRes.status, 200);

      // 2. Timetable slot created -> Student A & Faculty receive
      const ttRes = await api('/api/v1/timetable', {
        method: 'POST',
        token: adminToken,
        body: {
          course: String(courseA._id),
          dayOfWeek: 'monday',
          startTime: '09:00',
          endTime: '10:00',
          room: 'CR-401',
          section: 'A',
        },
      });
      assert.equal(ttRes.status, 201);
      createdIds.slots.push(ttRes.body.data._id);

      // 3. Fee assigned + payment recorded -> Student A receives private fee notifications
      const feeRes = await api('/api/v1/fees', {
        method: 'POST',
        token: adminToken,
        body: {
          student: String(studentA._id),
          title: 'P17 Lab Fee',
          semester: 5,
          totalAmount: 5000,
          dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        },
      });
      assert.equal(feeRes.status, 201);
      const feeId = feeRes.body.data._id;
      createdIds.fees.push(feeId);

      const payRes = await api(`/api/v1/fees/${feeId}/payments`, {
        method: 'POST',
        token: adminToken,
        body: { amount: 2500, method: 'upi' },
      });
      assert.equal(payRes.status, 201);

      // 4. Complaint submitted + Admin update -> Student A receives resolution update
      const cmpRes = await api('/api/v1/complaints', {
        method: 'POST',
        token: tokenA,
        body: {
          category: 'academic',
          priority: 'high',
          subject: 'P17 Lab Access',
          description: 'Need lab portal access enabled.',
        },
      });
      assert.equal(cmpRes.status, 201);
      const cmpId = cmpRes.body.data._id;
      createdIds.complaints.push(cmpId);

      const cmpUpd = await api(`/api/v1/complaints/${cmpId}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'Resolved', resolutionNote: 'Access enabled.' },
      });
      assert.equal(cmpUpd.status, 200);

      // 5. Department-specific notice -> Student A receives, Student B (other dept) does NOT
      const notRes = await api('/api/v1/notices', {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'Dept A Notice P17',
          description: 'Department A seminar tomorrow.',
          category: 'academic',
          priority: 'high',
          targetRoles: ['student'],
          department: String(deptA._id),
          isPublished: true,
        },
      });
      assert.equal(notRes.status, 201);
      createdIds.notices.push(notRes.body.data._id);

      // 6. Event created + RSVP + Reminder catch-up (idempotent)
      const evRes = await api('/api/v1/events', {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'P17 Tech Summit',
          description: 'Annual campus tech summit.',
          location: 'Main Auditorium',
          date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          startTime: '14:00',
          organizer: 'CSE Dept',
          status: 'published',
        },
      });
      assert.equal(evRes.status, 201);
      createdIds.events.push(evRes.body.data._id);

      const rsvpRes = await api(`/api/v1/events/${evRes.body.data._id}/rsvp`, {
        method: 'POST',
        token: tokenA,
      });
      assert.equal(rsvpRes.status, 200);

      // Reminder sync creates idempotent reminders; second sync creates 0 new
      const sync1 = await api('/api/v1/notifications/reminders/sync', { method: 'POST', token: tokenA });
      assert.equal(sync1.status, 200);
      const sync2 = await api('/api/v1/notifications/reminders/sync', { method: 'POST', token: tokenA });
      assert.equal(sync2.body.data.created, 0);

      // Verify Student A received Exam, Timetable, Fee, Complaint, Notice, Event notifications
      const listA = await api('/api/v1/notifications?limit=30', { token: tokenA });
      const catsA = new Set(listA.body.data.map((n) => n.category));
      for (const expected of ['exam', 'timetable', 'fee', 'complaint', 'notice', 'event']) {
        assert.ok(catsA.has(expected), `Student A missing category ${expected}`);
      }

      // Verify Student B did NOT receive Student A's private exam, timetable, fee, complaint, or Dept A notice
      const listB = await api('/api/v1/notifications?limit=30', { token: tokenB });
      const catsB = new Set(listB.body.data.map((n) => n.category));
      assert.equal(catsB.has('exam'), false);
      assert.equal(catsB.has('timetable'), false);
      assert.equal(catsB.has('fee'), false);
      assert.equal(catsB.has('complaint'), false);
      assert.equal(catsB.has('notice'), false);

      // 7. Notification preferences respected: disable 'notices', publish another Dept A notice
      const prefRes = await api('/api/v1/notifications/preferences', {
        method: 'PATCH',
        token: tokenA,
        body: { notices: false },
      });
      assert.equal(prefRes.status, 200);
      assert.equal(prefRes.body.data.notices, false);

      const not2 = await api('/api/v1/notices', {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'Muted Notice P17',
          description: 'Should be skipped when notices preference is false.',
          targetRoles: ['student'],
          department: String(deptA._id),
          isPublished: true,
        },
      });
      createdIds.notices.push(not2.body.data._id);

      const searchMuted = await api('/api/v1/notifications?search=Muted%20Notice%20P17', { token: tokenA });
      assert.equal(searchMuted.body.data.length, 0);

      // Re-enable notices preference for subsequent Phase 17B tests
      await api('/api/v1/notifications/preferences', {
        method: 'PATCH',
        token: tokenA,
        body: { notices: true },
      });
    });

    it('Blocks draft/future notice & draft event notifications, prevents duplicate publish, and withdraws unpublished notifications', async () => {
      // 1. Draft notice produces 0 notifications
      const draftNotice = await api('/api/v1/notices', {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'Internal Policy Preview P17B',
          description: 'Draft notice should never notify students.',
          department: String(deptA._id),
          targetRoles: ['student'],
          isPublished: false,
        },
      });
      assert.equal(draftNotice.status, 201);
      createdIds.notices.push(draftNotice.body.data._id);
      assert.equal(
        await Notification.countDocuments({ 'relatedEntity.id': draftNotice.body.data._id }),
        0
      );

      // 2. Draft event produces 0 notifications
      const draftEvent = await api('/api/v1/events', {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'Internal Event Preview P17B',
          description: 'Draft event should never notify students.',
          location: 'Hall A',
          date: new Date(Date.now() + 86400000 * 3).toISOString(),
          startTime: '11:00',
          organizer: 'Admin',
          status: 'draft',
        },
      });
      assert.equal(draftEvent.status, 201);
      createdIds.events.push(draftEvent.body.data._id);
      assert.equal(
        await Notification.countDocuments({ 'relatedEntity.id': draftEvent.body.data._id }),
        0
      );

      // 3. Future-scheduled notice produces 0 notifications & is blocked (403) from direct student API access
      const futureNotice = await api('/api/v1/notices', {
        method: 'POST',
        token: adminToken,
        body: {
          title: 'Future Scheduled Notice P17B',
          description: 'Scheduled for tomorrow.',
          department: String(deptA._id),
          targetRoles: ['student'],
          isPublished: true,
          publishedAt: new Date(Date.now() + 86400000).toISOString(),
        },
      });
      assert.equal(futureNotice.status, 201);
      createdIds.notices.push(futureNotice.body.data._id);
      assert.equal(
        await Notification.countDocuments({ 'relatedEntity.id': futureNotice.body.data._id }),
        0
      );
      assert.equal(
        (await api(`/api/v1/notices/${futureNotice.body.data._id}`, { token: tokenA })).status,
        403
      );

      // 4. Transition draft notice -> published generates 1 notification; publishing again generates 0 duplicates
      const pub1 = await api(`/api/v1/notices/${draftNotice.body.data._id}/publish`, {
        method: 'PATCH',
        token: adminToken,
      });
      assert.equal(pub1.status, 200);
      assert.equal(
        await Notification.countDocuments({
          recipient: studentA._id,
          'relatedEntity.id': draftNotice.body.data._id,
        }),
        1
      );

      const pub2 = await api(`/api/v1/notices/${draftNotice.body.data._id}/publish`, {
        method: 'PATCH',
        token: adminToken,
      });
      assert.equal(pub2.status, 200);
      assert.equal(
        await Notification.countDocuments({
          recipient: studentA._id,
          'relatedEntity.id': draftNotice.body.data._id,
        }),
        1
      );

      // 5. Unpublishing withdraws notifications so unpublished content is not left in notifications
      const unpub = await api(`/api/v1/notices/${draftNotice.body.data._id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { isPublished: false },
      });
      assert.equal(unpub.status, 200);
      assert.equal(
        await Notification.countDocuments({ 'relatedEntity.id': draftNotice.body.data._id }),
        0
      );
    });
  }
);
