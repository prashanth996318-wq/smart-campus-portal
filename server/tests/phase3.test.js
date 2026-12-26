const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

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
  process.env.AUTH_RATE_LIMIT_MAX = '200';
}

const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { getIsolatedTestMongoUri } = require('./helpers/testDb');
const app = require('../src/app');

const User = require('../src/models/User');
const Department = require('../src/models/Department');
const Notification = require('../src/models/Notification');
const NotificationOutbox = require('../src/models/NotificationOutbox');
const Course = require('../src/models/Course');
const StudentProfile = require('../src/models/StudentProfile');
const FacultyProfile = require('../src/models/FacultyProfile');
const FeeRecord = require('../src/models/FeeRecord');
const Notice = require('../src/models/Notice');
const Event = require('../src/models/Event');
const Complaint = require('../src/models/Complaint');
const { signAccessToken } = require('../src/utils/jwt');
const { runSeed } = require('../src/seed/seed');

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
  const json = await res.json();
  return { status: res.status, body: json };
};

describe('Phase 3: Campus Services Models & Auth Guards (Offline)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('Rejects unauthenticated requests (401) across all Phase 3 modules', async () => {
    const routes = [
      '/api/v1/fees',
      '/api/v1/fees/summary',
      '/api/v1/notices',
      '/api/v1/events',
      '/api/v1/complaints',
      '/api/v1/users',
      '/api/v1/dashboard/admin',
      '/api/v1/dashboard/faculty',
      '/api/v1/dashboard/student',
    ];
    for (const route of routes) {
      const res = await api(route);
      assert.equal(res.status, 401, `Expected 401 for ${route}, got ${res.status}`);
    }
  });

  it('Validates FeeRecord balance, status derivation & overpayment guard', async () => {
    const future = new Date(Date.now() + 86400000 * 10);
    const past = new Date(Date.now() - 86400000 * 2);

    const partial = new FeeRecord({
      student: new mongoose.Types.ObjectId(),
      title: 'Tuition Fee',
      semester: 3,
      totalAmount: 50000,
      paidAmount: 20000,
      dueDate: future,
      createdBy: new mongoose.Types.ObjectId(),
    });
    await partial.validate();
    assert.equal(partial.remainingBalance, 30000);
    assert.equal(partial.status, 'partial');

    const paid = new FeeRecord({
      student: new mongoose.Types.ObjectId(),
      title: 'Exam Fee',
      semester: 3,
      totalAmount: 2000,
      paidAmount: 2000,
      dueDate: past,
      createdBy: new mongoose.Types.ObjectId(),
    });
    await paid.validate();
    assert.equal(paid.remainingBalance, 0);
    assert.equal(paid.status, 'paid');

    const overdue = new FeeRecord({
      student: new mongoose.Types.ObjectId(),
      title: 'Hostel Fee',
      semester: 3,
      totalAmount: 15000,
      paidAmount: 5000,
      dueDate: past,
      createdBy: new mongoose.Types.ObjectId(),
    });
    await overdue.validate();
    assert.equal(overdue.status, 'overdue');

    const overpaid = new FeeRecord({
      student: new mongoose.Types.ObjectId(),
      title: 'Overpay',
      semester: 3,
      totalAmount: 1000,
      paidAmount: 1500,
      dueDate: future,
      createdBy: new mongoose.Types.ObjectId(),
    });
    await assert.rejects(() => overpaid.validate());
  });

  it('Validates Complaint ticket generation and status enum', async () => {
    const c = new Complaint({
      submittedBy: new mongoose.Types.ObjectId(),
      role: 'student',
      category: 'it',
      subject: 'Wi-Fi outage in block B',
      description: 'No wireless connectivity since morning in room B-204.',
    });
    await c.validate();
    assert.match(c.ticketNo, /^CMP-\d{4}-[A-F0-9]{6}$/);
    assert.equal(c.status, 'Pending');

    const bad = new Complaint({
      submittedBy: new mongoose.Types.ObjectId(),
      role: 'student',
      category: 'it',
      subject: 'Invalid status',
      description: 'Testing invalid complaint status enum value.',
      status: 'Closed',
    });
    await assert.rejects(() => bad.validate());
  });

  it('Validates Notice and Event schemas cleanly', async () => {
    const n = new Notice({
      title: 'Exam Notice',
      description: 'Detailed examination notice content.',
      publishedBy: new mongoose.Types.ObjectId(),
    });
    await n.validate();
    assert.equal(n.isPublished, false);

    const ev = new Event({
      title: 'Tech Summit',
      description: 'Annual technology showcase across departments.',
      location: 'Main Auditorium',
      date: new Date(Date.now() + 86400000 * 5),
      startTime: '10:00',
      organizer: 'Tech Club',
      createdBy: new mongoose.Types.ObjectId(),
    });
    await ev.validate();
    assert.equal(ev.status, 'draft');
  });
});

describe(
  'Phase 3: Live MongoDB Atlas Full Campus Services, Dashboards & Seed Suite',
  { skip: !isLiveAtlas ? 'Set TEST_LIVE_ATLAS=1 to run live MongoDB Atlas tests' : false },
  () => {
    const tag = `p3t${Date.now().toString(36).toUpperCase()}`;
    const created = {
      users: [],
      students: [],
      faculty: [],
      fees: [],
      notices: [],
      events: [],
      complaints: [],
    };

    let adminUser;
    let adminToken;
    let facultyUser;
    let facultyToken;
    let student1User;
    let student1Token;
    let student2User;
    let student2Token;

    let fee1Id;
    let draftNoticeId;
    let pubNoticeId;
    let draftEventId;
    let pubEventId;
    let complaint1Id;

    before(async () => {
      await connectDB(getIsolatedTestMongoUri());
      server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      adminUser = await User.create({
        name: `Admin ${tag}`,
        email: `${tag.toLowerCase()}-admin@smartcampus.test`,
        passwordHash: 'AdminPass123',
        role: 'admin',
      });
      created.users.push(adminUser._id);
      adminToken = signAccessToken(adminUser);

      facultyUser = await User.create({
        name: `Faculty ${tag}`,
        email: `${tag.toLowerCase()}-fac@smartcampus.test`,
        passwordHash: 'FacultyPass1',
        role: 'faculty',
      });
      created.users.push(facultyUser._id);
      facultyToken = signAccessToken(facultyUser);

      const fp = await FacultyProfile.create({
        user: facultyUser._id,
        employeeId: `PF${tag.slice(-6)}`,
      });
      created.faculty.push(fp._id);

      student1User = await User.create({
        name: `Student1 ${tag}`,
        email: `${tag.toLowerCase()}-s1@smartcampus.test`,
        passwordHash: 'StudentPass1',
        role: 'student',
      });
      created.users.push(student1User._id);
      student1Token = signAccessToken(student1User);

      const sp1 = await StudentProfile.create({
        user: student1User._id,
        rollNumber: `PS1${tag.slice(-5)}`,
        enrollmentNo: `PE1${tag.slice(-5)}`,
        semester: 5,
      });
      created.students.push(sp1._id);

      student2User = await User.create({
        name: `Student2 ${tag}`,
        email: `${tag.toLowerCase()}-s2@smartcampus.test`,
        passwordHash: 'StudentPass1',
        role: 'student',
      });
      created.users.push(student2User._id);
      student2Token = signAccessToken(student2User);

      const sp2 = await StudentProfile.create({
        user: student2User._id,
        rollNumber: `PS2${tag.slice(-5)}`,
        enrollmentNo: `PE2${tag.slice(-5)}`,
        semester: 5,
      });
      created.students.push(sp2._id);
    });

    after(async () => {
      const entityIds = [
        ...created.complaints,
        ...created.events,
        ...created.notices,
        ...created.fees,
      ];
      if (entityIds.length) {
        await Notification.deleteMany({ 'relatedEntity.id': { $in: entityIds } });
        await NotificationOutbox.deleteMany({ 'payload.relatedEntity.id': { $in: entityIds } });
      }
      if (created.users.length) {
        await Notification.deleteMany({ recipient: { $in: created.users } });
        await NotificationOutbox.deleteMany({ recipient: { $in: created.users } });
      }
      if (created.complaints.length) await Complaint.deleteMany({ _id: { $in: created.complaints } });
      if (created.events.length) await Event.deleteMany({ _id: { $in: created.events } });
      if (created.notices.length) await Notice.deleteMany({ _id: { $in: created.notices } });
      if (created.fees.length) await FeeRecord.deleteMany({ _id: { $in: created.fees } });
      if (created.students.length) await StudentProfile.deleteMany({ _id: { $in: created.students } });
      if (created.faculty.length) await FacultyProfile.deleteMany({ _id: { $in: created.faculty } });
      if (created.users.length) await User.deleteMany({ _id: { $in: created.users } });

      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    });

    it('1. Fees: CRUD, payment history, overpayment 400, student ownership & faculty 403', async () => {
      const dueDate = new Date(Date.now() + 86400000 * 15).toISOString();
      const createdFee = await api('/api/v1/fees', {
        method: 'POST',
        token: adminToken,
        body: {
          student: student1User._id,
          title: `Tuition ${tag}`,
          category: 'tuition',
          semester: 5,
          totalAmount: 50000,
          paidAmount: 10000,
          dueDate,
          paymentMethod: 'upi',
        },
      });
      assert.equal(createdFee.status, 201);
      assert.equal(createdFee.body.data.remainingBalance, 40000);
      assert.equal(createdFee.body.data.status, 'partial');
      assert.equal(createdFee.body.data.transactions.length, 1);
      fee1Id = createdFee.body.data._id;
      created.fees.push(fee1Id);

      // Overpayment must fail (400)
      const overpay = await api(`/api/v1/fees/${fee1Id}/payments`, {
        method: 'POST',
        token: adminToken,
        body: { amount: 45000, method: 'card' },
      });
      assert.equal(overpay.status, 400);

      // Valid partial payment
      const pay = await api(`/api/v1/fees/${fee1Id}/payments`, {
        method: 'POST',
        token: adminToken,
        body: { amount: 15000, method: 'bank_transfer', note: 'Second installment' },
      });
      assert.equal(pay.status, 201);
      assert.equal(pay.body.data.paidAmount, 25000);
      assert.equal(pay.body.data.remainingBalance, 25000);
      assert.equal(pay.body.data.transactions.length, 2);

      // Student 1 sees own fee; Student 2 gets 403; Faculty gets 403
      const s1Get = await api(`/api/v1/fees/${fee1Id}`, { token: student1Token });
      assert.equal(s1Get.status, 200);
      const s2Get = await api(`/api/v1/fees/${fee1Id}`, { token: student2Token });
      assert.equal(s2Get.status, 403);
      const s2ListOther = await api(`/api/v1/fees?student=${student1User._id}`, { token: student2Token });
      assert.equal(s2ListOther.status, 403);
      const facGet = await api('/api/v1/fees', { token: facultyToken });
      assert.equal(facGet.status, 403);

      // Student cannot record payment (403)
      const sPay = await api(`/api/v1/fees/${fee1Id}/payments`, {
        method: 'POST',
        token: student1Token,
        body: { amount: 5000, method: 'upi' },
      });
      assert.equal(sPay.status, 403);
    });

    it('2. Notices: draft privacy, publish workflow, category filter & non-admin 403', async () => {
      const draft = await api('/api/v1/notices', {
        method: 'POST',
        token: adminToken,
        body: {
          title: `Draft Notice ${tag}`,
          description: 'Internal draft notice not yet published.',
          category: 'general',
          isPublished: false,
        },
      });
      assert.equal(draft.status, 201);
      draftNoticeId = draft.body.data._id;
      created.notices.push(draftNoticeId);

      // Student cannot view draft notice (403)
      const sDraft = await api(`/api/v1/notices/${draftNoticeId}`, { token: student1Token });
      assert.equal(sDraft.status, 403);

      // Publish draft
      const pub = await api(`/api/v1/notices/${draftNoticeId}/publish`, {
        method: 'PATCH',
        token: adminToken,
      });
      assert.equal(pub.status, 200);
      assert.equal(pub.body.data.isPublished, true);

      // Student now sees published notice
      const list = await api(`/api/v1/notices?search=${tag}&category=general`, { token: student1Token });
      assert.equal(list.status, 200);
      assert.equal(list.body.data.length, 1);

      // Notice targeted only to admin should stay hidden from student
      const adminOnly = await api('/api/v1/notices', {
        method: 'POST',
        token: adminToken,
        body: {
          title: `Admin Only ${tag}`,
          description: 'Executive briefing restricted to administrators.',
          category: 'urgent',
          priority: 'urgent',
          targetRoles: ['admin'],
          isPublished: true,
        },
      });
      assert.equal(adminOnly.status, 201);
      pubNoticeId = adminOnly.body.data._id;
      created.notices.push(pubNoticeId);

      const sAdminOnly = await api(`/api/v1/notices/${pubNoticeId}`, { token: student1Token });
      assert.equal(sAdminOnly.status, 403);

      // Student cannot create notice (403)
      const sCreate = await api('/api/v1/notices', {
        method: 'POST',
        token: student1Token,
        body: { title: 'Fake', description: 'Unauthorized notice attempt.' },
      });
      assert.equal(sCreate.status, 403);
    });

    it('3. Events: draft privacy, publish, RSVP, duplicate RSVP 409 & cancel RSVP', async () => {
      const eventDate = new Date(Date.now() + 86400000 * 12).toISOString();
      const draftEv = await api('/api/v1/events', {
        method: 'POST',
        token: adminToken,
        body: {
          title: `Event Draft ${tag}`,
          description: 'Upcoming futuristic robotics conference.',
          category: 'hackathon',
          location: 'Cyber Hall',
          date: eventDate,
          startTime: '09:00',
          organizer: 'Tech Council',
          capacity: 50,
        },
      });
      assert.equal(draftEv.status, 201);
      draftEventId = draftEv.body.data._id;
      created.events.push(draftEventId);

      const sDraft = await api(`/api/v1/events/${draftEventId}`, { token: student1Token });
      assert.equal(sDraft.status, 403);

      const pubEv = await api(`/api/v1/events/${draftEventId}/publish`, {
        method: 'PATCH',
        token: adminToken,
      });
      assert.equal(pubEv.status, 200);
      pubEventId = pubEv.body.data._id;

      // RSVP succeeds, duplicate returns 409, cancel succeeds
      const rsvp1 = await api(`/api/v1/events/${pubEventId}/rsvp`, {
        method: 'POST',
        token: student1Token,
      });
      assert.equal(rsvp1.status, 200);
      assert.equal(rsvp1.body.data.attendeeCount, 1);
      assert.equal(rsvp1.body.data.isRegistered, true);

      const rsvpDup = await api(`/api/v1/events/${pubEventId}/rsvp`, {
        method: 'POST',
        token: student1Token,
      });
      assert.equal(rsvpDup.status, 409);

      const cancel = await api(`/api/v1/events/${pubEventId}/rsvp`, {
        method: 'DELETE',
        token: student1Token,
      });
      assert.equal(cancel.status, 200);
      assert.equal(cancel.body.data.attendeeCount, 0);
    });

    it('4. Complaints: student submit, block admin fields, ownership 403 & admin status flow', async () => {
      // Student attempting to set admin-only status field -> 400
      const hack = await api('/api/v1/complaints', {
        method: 'POST',
        token: student1Token,
        body: {
          category: 'hostel',
          subject: 'Bypass status',
          description: 'Trying to force resolved status on creation.',
          status: 'Resolved',
        },
      });
      assert.equal(hack.status, 400);

      // Valid submission
      const c1 = await api('/api/v1/complaints', {
        method: 'POST',
        token: student1Token,
        body: {
          category: 'it',
          priority: 'high',
          subject: `Lab issue ${tag}`,
          description: 'Network socket unstable in lab station 14.',
        },
      });
      assert.equal(c1.status, 201);
      assert.equal(c1.body.data.status, 'Pending');
      complaint1Id = c1.body.data._id;
      created.complaints.push(complaint1Id);

      // Student 2 cannot view Student 1's complaint (403)
      const s2View = await api(`/api/v1/complaints/${complaint1Id}`, { token: student2Token });
      assert.equal(s2View.status, 403);

      // Student cannot update status (403)
      const sStatus = await api(`/api/v1/complaints/${complaint1Id}/status`, {
        method: 'PATCH',
        token: student1Token,
        body: { status: 'Resolved' },
      });
      assert.equal(sStatus.status, 403);

      // Admin updates status to In Progress -> Resolved
      const admUpd = await api(`/api/v1/complaints/${complaint1Id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'Resolved', resolutionNote: 'Switch port replaced.' },
      });
      assert.equal(admUpd.status, 200);
      assert.equal(admUpd.body.data.status, 'Resolved');
      assert.ok(admUpd.body.data.resolvedAt);
      assert.equal(admUpd.body.data.timeline.length, 2);

      // Student cannot delete resolved complaint (400)
      const sDel = await api(`/api/v1/complaints/${complaint1Id}`, {
        method: 'DELETE',
        token: student1Token,
      });
      assert.equal(sDel.status, 400);
    });

    it('5. Users & Roles: admin-only, no password leakage, self-delete block & role updates', async () => {
      // Non-admin blocked (403)
      const sUsers = await api('/api/v1/users', { token: student1Token });
      assert.equal(sUsers.status, 403);

      const list = await api(`/api/v1/users?search=${tag}`, { token: adminToken });
      assert.equal(list.status, 200);
      assert.equal(list.body.data.length, 4);
      for (const u of list.body.data) {
        assert.equal(u.passwordHash, undefined);
        assert.equal(u.refreshTokenHash, undefined);
      }

      // Admin cannot delete own account (400)
      const selfDel = await api(`/api/v1/users/${adminUser._id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(selfDel.status, 400);

      // Create temporary user & suspend them
      const newUser = await api('/api/v1/users', {
        method: 'POST',
        token: adminToken,
        body: {
          name: `Temp User ${tag}`,
          email: `${tag.toLowerCase()}-temp@smartcampus.test`,
          password: 'TempPassword1',
          role: 'student',
        },
      });
      assert.equal(newUser.status, 201);
      created.users.push(newUser.body.data._id);

      const suspend = await api(`/api/v1/users/${newUser.body.data._id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { isActive: false },
      });
      assert.equal(suspend.status, 200);
      assert.equal(suspend.body.data.isActive, false);
    });

    it('6. Dashboard Analytics: real MongoDB aggregations & strict role access', async () => {
      // Cross-role access blocked
      assert.equal((await api('/api/v1/dashboard/admin', { token: student1Token })).status, 403);
      assert.equal((await api('/api/v1/dashboard/faculty', { token: student1Token })).status, 403);
      assert.equal((await api('/api/v1/dashboard/student', { token: facultyToken })).status, 403);

      const adm = await api('/api/v1/dashboard/admin', { token: adminToken });
      assert.equal(adm.status, 200);
      assert.ok(adm.body.data.totals.students >= 2);
      assert.ok(adm.body.data.feeStats.totalBilled >= 50000);
      assert.ok(adm.body.data.complaintStats.byStatus.Resolved >= 1);

      const fac = await api('/api/v1/dashboard/faculty', { token: facultyToken });
      assert.equal(fac.status, 200);
      assert.ok(Array.isArray(fac.body.data.assignedCourses));
      assert.ok(Array.isArray(fac.body.data.recentNotices));

      const stu = await api('/api/v1/dashboard/student', { token: student1Token });
      assert.equal(stu.status, 200);
      assert.equal(stu.body.data.feeSummary.totalBilled, 50000);
      assert.equal(stu.body.data.feeSummary.totalCollected, 25000);
      assert.equal(stu.body.data.feeSummary.totalPending, 25000);
      assert.equal(stu.body.data.complaintSummary.byStatus.Resolved, 1);
    });

    it('7. Seed Script: idempotent across repeated executions (no duplicates)', async () => {
      const seedRun1 = await runSeed({ disconnect: false, silent: true });
      const countsAfter1 = {
        depts: await Department.countDocuments(),
        courses: await Course.countDocuments(),
        users: await User.countDocuments(),
        students: await StudentProfile.countDocuments(),
        faculty: await FacultyProfile.countDocuments(),
        fees: await FeeRecord.countDocuments(),
        notices: await Notice.countDocuments(),
        events: await Event.countDocuments(),
        complaints: await Complaint.countDocuments(),
      };

      const seedRun2 = await runSeed({ disconnect: false, silent: true });
      const countsAfter2 = {
        depts: await Department.countDocuments(),
        courses: await Course.countDocuments(),
        users: await User.countDocuments(),
        students: await StudentProfile.countDocuments(),
        faculty: await FacultyProfile.countDocuments(),
        fees: await FeeRecord.countDocuments(),
        notices: await Notice.countDocuments(),
        events: await Event.countDocuments(),
        complaints: await Complaint.countDocuments(),
      };

      assert.ok(seedRun1);
      assert.deepEqual(countsAfter1, countsAfter2);
      // Every entity on run #2 must report 0 created!
      for (const [key, value] of Object.entries(seedRun2)) {
        assert.equal(value.created, 0, `Seed created duplicates in '${key}' on second run`);
      }
    });
  }
);
