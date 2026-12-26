const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

const isLiveAtlas = process.env.TEST_LIVE_ATLAS === '1';

// In offline unit mode, set deterministic secrets before requiring app modules.
if (!isLiveAtlas) {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_smart_campus_32chars_min';
  process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_smart_campus_32chars_min';
  process.env.BCRYPT_SALT_ROUNDS = '8';
  process.env.CLIENT_URL = 'http://localhost:5173';
} else {
  process.env.NODE_ENV = 'test';
  process.env.RATE_LIMIT_MAX = '1000';
  process.env.AUTH_RATE_LIMIT_MAX = '200';
}

const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { getIsolatedTestMongoUri } = require('./helpers/testDb');
const app = require('../src/app');

const User = require('../src/models/User');
const Department = require('../src/models/Department');
const Course = require('../src/models/Course');
const StudentProfile = require('../src/models/StudentProfile');
const FacultyProfile = require('../src/models/FacultyProfile');
const Attendance = require('../src/models/Attendance');
const TimetableSlot = require('../src/models/TimetableSlot');
const Exam = require('../src/models/Exam');
const ExamResult = require('../src/models/ExamResult');
const { signAccessToken } = require('../src/utils/jwt');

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

describe('Phase 2: Academic Models & Auth Guard Verification (Offline)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('Rejects unauthenticated requests (401) across all 7 academic modules', async () => {
    const routes = [
      '/api/v1/departments',
      '/api/v1/courses',
      '/api/v1/students',
      '/api/v1/faculty',
      '/api/v1/attendance',
      '/api/v1/attendance/report',
      '/api/v1/timetable',
      '/api/v1/timetable/my',
      '/api/v1/exams',
      '/api/v1/exams/results/my',
    ];
    for (const route of routes) {
      const res = await api(route);
      assert.equal(res.status, 401, `Expected 401 for ${route}, got ${res.status}`);
      assert.equal(res.body.success, false);
    }
  });

  it('Validates Attendance date normalization and status enum', async () => {
    const att = new Attendance({
      course: new mongoose.Types.ObjectId(),
      student: new mongoose.Types.ObjectId(),
      date: '2026-12-23T15:45:00.000Z',
      status: 'present',
      markedBy: new mongoose.Types.ObjectId(),
    });
    await att.validate();
    assert.equal(att.date.toISOString(), '2026-12-23T00:00:00.000Z');

    const bad = new Attendance({
      course: new mongoose.Types.ObjectId(),
      student: new mongoose.Types.ObjectId(),
      date: '2026-12-23',
      status: 'invalid',
      markedBy: new mongoose.Types.ObjectId(),
    });
    await assert.rejects(() => bad.validate());
  });

  it('Validates TimetableSlot time range and computes startMinutes/endMinutes', async () => {
    const valid = new TimetableSlot({
      course: new mongoose.Types.ObjectId(),
      department: new mongoose.Types.ObjectId(),
      semester: 3,
      section: 'a',
      faculty: new mongoose.Types.ObjectId(),
      dayOfWeek: 'monday',
      startTime: '09:30',
      endTime: '10:30',
      room: 'b-101',
    });
    await valid.validate();
    assert.equal(valid.startMinutes, 570);
    assert.equal(valid.endMinutes, 630);
    assert.equal(valid.section, 'A');
    assert.equal(valid.room, 'B-101');

    const invalid = new TimetableSlot({
      course: new mongoose.Types.ObjectId(),
      department: new mongoose.Types.ObjectId(),
      semester: 3,
      section: 'A',
      faculty: new mongoose.Types.ObjectId(),
      dayOfWeek: 'monday',
      startTime: '11:00',
      endTime: '10:00',
      room: 'B-101',
    });
    await assert.rejects(() => invalid.validate());
  });

  it('Validates Exam passingMarks default/limit and ExamResult grade calculation', async () => {
    const exam = new Exam({
      title: 'Midterm OS',
      course: new mongoose.Types.ObjectId(),
      department: new mongoose.Types.ObjectId(),
      semester: 4,
      type: 'midterm',
      date: new Date('2026-12-28'),
      startTime: '10:00',
      durationMinutes: 90,
      maxMarks: 100,
      createdBy: new mongoose.Types.ObjectId(),
    });
    await exam.validate();
    assert.equal(exam.passingMarks, 40);

    const badExam = new Exam({
      title: 'Bad Marks',
      course: new mongoose.Types.ObjectId(),
      department: new mongoose.Types.ObjectId(),
      semester: 4,
      type: 'quiz',
      date: new Date('2026-12-28'),
      startTime: '10:00',
      durationMinutes: 30,
      maxMarks: 50,
      passingMarks: 60,
      createdBy: new mongoose.Types.ObjectId(),
    });
    await assert.rejects(() => badExam.validate());

    assert.equal(ExamResult.calculateGrade(95, 100, false), 'A+');
    assert.equal(ExamResult.calculateGrade(82, 100, false), 'A');
    assert.equal(ExamResult.calculateGrade(74, 100, false), 'B+');
    assert.equal(ExamResult.calculateGrade(35, 100, false), 'F');
    assert.equal(ExamResult.calculateGrade(90, 100, true), 'AB');
  });
});

describe(
  'Phase 2: Live MongoDB Atlas Full Academic API Suite',
  { skip: !isLiveAtlas ? 'Set TEST_LIVE_ATLAS=1 to run live MongoDB Atlas tests' : false },
  () => {
    const tag = `p2t${Date.now().toString(36).toUpperCase()}`;
    const created = {
      users: [],
      departments: [],
      courses: [],
      students: [],
      faculty: [],
      attendance: [],
      timetable: [],
      exams: [],
      results: [],
    };

    let adminUser;
    let adminToken;
    let faculty1;
    let faculty1Token;
    let faculty2;
    let faculty2Token;
    let student1;
    let student1Token;
    let student2;
    let student2Token;

    let dept1Id;
    let dept2Id;
    let course1Id;
    let course2Id;
    let slot1Id;
    let exam1Id;
    let result1Id;

    before(async () => {
      await connectDB(getIsolatedTestMongoUri());
      server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      // Create temporary Admin directly in DB (public registration is Student-only)
      adminUser = await User.create({
        name: `Admin ${tag}`,
        email: `${tag.toLowerCase()}-admin@smartcampus.test`,
        passwordHash: 'AdminPass123',
        role: 'admin',
      });
      created.users.push(adminUser._id);
      adminToken = signAccessToken(adminUser);
    });

    after(async () => {
      // Clean up ALL test records created during this run
      if (created.results.length) await ExamResult.deleteMany({ _id: { $in: created.results } });
      if (created.exams.length) await Exam.deleteMany({ _id: { $in: created.exams } });
      if (created.timetable.length) await TimetableSlot.deleteMany({ _id: { $in: created.timetable } });
      if (created.attendance.length) await Attendance.deleteMany({ _id: { $in: created.attendance } });
      if (created.students.length) await StudentProfile.deleteMany({ _id: { $in: created.students } });
      if (created.faculty.length) await FacultyProfile.deleteMany({ _id: { $in: created.faculty } });
      if (created.courses.length) await Course.deleteMany({ _id: { $in: created.courses } });
      if (created.departments.length) await Department.deleteMany({ _id: { $in: created.departments } });
      if (created.users.length) await User.deleteMany({ _id: { $in: created.users } });

      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    });

    it('1. Departments: CRUD, search, pagination, duplicate 409, student 403', async () => {
      const r1 = await api('/api/v1/departments', {
        method: 'POST',
        token: adminToken,
        body: { name: `Dept One ${tag}`, code: `D1${tag.slice(-4)}`, building: 'Cyber Tower' },
      });
      assert.equal(r1.status, 201);
      dept1Id = r1.body.data._id;
      created.departments.push(dept1Id);

      const r2 = await api('/api/v1/departments', {
        method: 'POST',
        token: adminToken,
        body: { name: `Dept Two ${tag}`, code: `D2${tag.slice(-4)}`, building: 'Quantum Lab' },
      });
      assert.equal(r2.status, 201);
      dept2Id = r2.body.data._id;
      created.departments.push(dept2Id);

      // Duplicate code
      const dup = await api('/api/v1/departments', {
        method: 'POST',
        token: adminToken,
        body: { name: `Dept Dup ${tag}`, code: `D1${tag.slice(-4)}` },
      });
      assert.equal(dup.status, 409);

      // Search + pagination
      const list = await api(`/api/v1/departments?search=${tag}&page=1&limit=1`, {
        token: adminToken,
      });
      assert.equal(list.status, 200);
      assert.equal(list.body.data.length, 1);
      assert.equal(list.body.pagination.total, 2);

      // Update
      const upd = await api(`/api/v1/departments/${dept2Id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { building: 'Quantum Dome' },
      });
      assert.equal(upd.status, 200);
      assert.equal(upd.body.data.building, 'Quantum Dome');
    });

    it('2. Faculty: create, assign courses, RBAC & directory privacy', async () => {
      const f1 = await api('/api/v1/faculty', {
        method: 'POST',
        token: adminToken,
        body: {
          name: `Dr. One ${tag}`,
          email: `${tag.toLowerCase()}-f1@smartcampus.test`,
          password: 'FacultyPass1',
          employeeId: `EF1${tag.slice(-5)}`,
          department: dept1Id,
          designation: 'Professor',
          phone: '9990001111',
        },
      });
      assert.equal(f1.status, 201);
      faculty1 = f1.body.data;
      created.faculty.push(faculty1._id);
      created.users.push(faculty1.user._id);
      faculty1Token = signAccessToken(faculty1.user);

      const f2 = await api('/api/v1/faculty', {
        method: 'POST',
        token: adminToken,
        body: {
          name: `Dr. Two ${tag}`,
          email: `${tag.toLowerCase()}-f2@smartcampus.test`,
          password: 'FacultyPass1',
          employeeId: `EF2${tag.slice(-5)}`,
          department: dept2Id,
        },
      });
      assert.equal(f2.status, 201);
      faculty2 = f2.body.data;
      created.faculty.push(faculty2._id);
      created.users.push(faculty2.user._id);
      faculty2Token = signAccessToken(faculty2.user);

      // Faculty cannot create department (403)
      const forbidden = await api('/api/v1/departments', {
        method: 'POST',
        token: faculty1Token,
        body: { name: 'Hack Dept', code: 'HACK' },
      });
      assert.equal(forbidden.status, 403);
    });

    it('3. Courses: CRUD, duplicate 409, faculty assignment & department delete guard', async () => {
      const c1 = await api('/api/v1/courses', {
        method: 'POST',
        token: adminToken,
        body: {
          code: `C1${tag.slice(-5)}`,
          name: `AI Systems ${tag}`,
          department: dept1Id,
          semester: 5,
          credits: 4,
          faculty: faculty1.user._id,
        },
      });
      assert.equal(c1.status, 201);
      course1Id = c1.body.data._id;
      created.courses.push(course1Id);

      const c2 = await api('/api/v1/courses', {
        method: 'POST',
        token: adminToken,
        body: {
          code: `C2${tag.slice(-5)}`,
          name: `Robotics ${tag}`,
          department: dept2Id,
          semester: 3,
          credits: 3,
          faculty: faculty2.user._id,
        },
      });
      assert.equal(c2.status, 201);
      course2Id = c2.body.data._id;
      created.courses.push(course2Id);

      // Duplicate course code -> 409
      const dup = await api('/api/v1/courses', {
        method: 'POST',
        token: adminToken,
        body: {
          code: `C1${tag.slice(-5)}`,
          name: 'Dup Course',
          department: dept1Id,
          semester: 5,
          credits: 3,
        },
      });
      assert.equal(dup.status, 409);

      // Department with linked course cannot be deleted (409)
      const delDept = await api(`/api/v1/departments/${dept1Id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(delDept.status, 409);

      // Faculty mine=true returns only assigned course
      const mine = await api(`/api/v1/courses?mine=true&search=${tag}`, { token: faculty1Token });
      assert.equal(mine.status, 200);
      assert.equal(mine.body.data.length, 1);
      assert.equal(mine.body.data[0]._id, course1Id);
    });

    it('4. Students: CRUD, RBAC, faculty course scoping & student ownership', async () => {
      const s1 = await api('/api/v1/students', {
        method: 'POST',
        token: adminToken,
        body: {
          name: `Student One ${tag}`,
          email: `${tag.toLowerCase()}-s1@smartcampus.test`,
          password: 'StudentPass1',
          rollNumber: `R1${tag.slice(-5)}`,
          enrollmentNo: `E1${tag.slice(-5)}`,
          department: dept1Id,
          courses: [course1Id],
          semester: 5,
          section: 'A',
        },
      });
      assert.equal(s1.status, 201);
      student1 = s1.body.data;
      created.students.push(student1._id);
      created.users.push(student1.user._id);
      student1Token = signAccessToken(student1.user);

      const s2 = await api('/api/v1/students', {
        method: 'POST',
        token: adminToken,
        body: {
          name: `Student Two ${tag}`,
          email: `${tag.toLowerCase()}-s2@smartcampus.test`,
          password: 'StudentPass1',
          rollNumber: `R2${tag.slice(-5)}`,
          enrollmentNo: `E2${tag.slice(-5)}`,
          department: dept2Id,
          courses: [course2Id],
          semester: 3,
          section: 'B',
        },
      });
      assert.equal(s2.status, 201);
      student2 = s2.body.data;
      created.students.push(student2._id);
      created.users.push(student2.user._id);
      student2Token = signAccessToken(student2.user);

      // Student list blocked for students (403)
      const sList = await api('/api/v1/students', { token: student1Token });
      assert.equal(sList.status, 403);

      // Student can view own record, NOT another student's record
      const own = await api(`/api/v1/students/${student1._id}`, { token: student1Token });
      assert.equal(own.status, 200);
      const other = await api(`/api/v1/students/${student2._id}`, { token: student1Token });
      assert.equal(other.status, 403);

      // Faculty 1 sees student 1, blocked from student 2 & course 2
      const fList = await api(`/api/v1/students?search=${tag}`, { token: faculty1Token });
      assert.equal(fList.status, 200);
      assert.equal(fList.body.data.length, 1);
      assert.equal(fList.body.data[0]._id, student1._id);

      const fForbiddenCourse = await api(`/api/v1/students?course=${course2Id}`, {
        token: faculty1Token,
      });
      assert.equal(fForbiddenCourse.status, 403);

      const fForbiddenStudent = await api(`/api/v1/students/${student2._id}`, {
        token: faculty1Token,
      });
      assert.equal(fForbiddenStudent.status, 403);

      // Student view of faculty directory hides phone
      const facDir = await api(`/api/v1/faculty/${faculty1._id}`, { token: student1Token });
      assert.equal(facDir.status, 200);
      assert.equal(facDir.body.data.phone, undefined);
    });

    it('5. Attendance: mark, duplicate 409, faculty ownership, student scoping & report', async () => {
      // Faculty 1 marks attendance for own course
      const a1 = await api('/api/v1/attendance', {
        method: 'POST',
        token: faculty1Token,
        body: {
          course: course1Id,
          student: student1.user._id,
          date: '2026-12-20',
          status: 'present',
        },
      });
      assert.equal(a1.status, 201);
      created.attendance.push(a1.body.data._id);

      // Duplicate student + course + date -> 409
      const dup = await api('/api/v1/attendance', {
        method: 'POST',
        token: faculty1Token,
        body: {
          course: course1Id,
          student: student1.user._id,
          date: '2026-12-20T18:30:00Z',
          status: 'absent',
        },
      });
      assert.equal(dup.status, 409);

      // Faculty 1 CANNOT mark attendance for Faculty 2's course
      const wrongFaculty = await api('/api/v1/attendance', {
        method: 'POST',
        token: faculty1Token,
        body: {
          course: course2Id,
          student: student2.user._id,
          date: '2026-12-20',
          status: 'present',
        },
      });
      assert.equal(wrongFaculty.status, 403);

      // Bulk attendance for another day
      const bulk = await api('/api/v1/attendance/bulk', {
        method: 'POST',
        token: faculty1Token,
        body: {
          course: course1Id,
          date: '2026-12-21',
          records: [{ student: student1.user._id, status: 'absent', remarks: 'Medical' }],
        },
      });
      assert.equal(bulk.status, 201);
      created.attendance.push(bulk.body.data[0]._id);

      // Student 1 sees own report (50%) and gets 403 for Student 2
      const report = await api('/api/v1/attendance/report', { token: student1Token });
      assert.equal(report.status, 200);
      assert.equal(report.body.data.summary.total, 2);
      assert.equal(report.body.data.summary.attendancePercentage, 50);

      const sForbidden = await api(`/api/v1/attendance?student=${student2.user._id}`, {
        token: student1Token,
      });
      assert.equal(sForbidden.status, 403);
    });

    it('6. Timetable: create, 3-way conflict detection (faculty/room/section) & /my views', async () => {
      const slotRoom = `LAB-${tag.slice(-4)}`;
      const t1 = await api('/api/v1/timetable', {
        method: 'POST',
        token: adminToken,
        body: {
          course: course1Id,
          section: 'A',
          dayOfWeek: 'monday',
          startTime: '09:00',
          endTime: '10:30',
          room: slotRoom,
          type: 'lab',
        },
      });
      assert.equal(t1.status, 201);
      slot1Id = t1.body.data._id;
      created.timetable.push(slot1Id);

      // Faculty conflict (overlapping 10:00–11:00 with faculty1)
      const facClash = await api('/api/v1/timetable', {
        method: 'POST',
        token: adminToken,
        body: {
          course: course2Id,
          faculty: faculty1.user._id,
          section: 'C',
          dayOfWeek: 'monday',
          startTime: '10:00',
          endTime: '11:00',
          room: `OTHER-${tag.slice(-4)}`,
        },
      });
      assert.equal(facClash.status, 409);
      assert.ok(facClash.body.errors.some((e) => e.field === 'faculty'));

      // Room conflict (same room, different faculty & dept)
      const roomClash = await api('/api/v1/timetable', {
        method: 'POST',
        token: adminToken,
        body: {
          course: course2Id,
          section: 'B',
          dayOfWeek: 'monday',
          startTime: '09:30',
          endTime: '10:00',
          room: slotRoom,
        },
      });
      assert.equal(roomClash.status, 409);
      assert.ok(roomClash.body.errors.some((e) => e.field === 'room'));

      // Group conflict (same dept1, sem5, sec A)
      const groupClash = await api('/api/v1/timetable', {
        method: 'POST',
        token: adminToken,
        body: {
          course: course2Id,
          department: dept1Id,
          semester: 5,
          section: 'A',
          dayOfWeek: 'monday',
          startTime: '09:15',
          endTime: '10:15',
          room: `ALT-${tag.slice(-4)}`,
        },
      });
      assert.equal(groupClash.status, 409);
      assert.ok(groupClash.body.errors.some((e) => e.field === 'section'));

      // Student /my returns slot1
      const sMy = await api('/api/v1/timetable/my', { token: student1Token });
      assert.equal(sMy.status, 200);
      assert.equal(sMy.body.data.schedule.monday.length, 1);

      // Faculty /my returns slot1
      const fMy = await api('/api/v1/timetable/my', { token: faculty1Token });
      assert.equal(fMy.status, 200);
      assert.equal(fMy.body.data.schedule.monday.length, 1);

      // Student cannot create timetable slot (403)
      const sCreate = await api('/api/v1/timetable', {
        method: 'POST',
        token: student1Token,
        body: {
          course: course1Id,
          dayOfWeek: 'friday',
          startTime: '14:00',
          endTime: '15:00',
          room: 'R1',
        },
      });
      assert.equal(sCreate.status, 403);
    });

    it('7. Exams & Results: CRUD, faculty grading, ownership, unpublished privacy & publish', async () => {
      const ex = await api('/api/v1/exams', {
        method: 'POST',
        token: adminToken,
        body: {
          title: `AI Final ${tag}`,
          course: course1Id,
          type: 'final',
          date: '2026-12-30',
          startTime: '10:00',
          durationMinutes: 120,
          maxMarks: 100,
          room: 'HALL-1',
        },
      });
      assert.equal(ex.status, 201);
      exam1Id = ex.body.data._id;
      created.exams.push(exam1Id);

      // Marks > maxMarks -> 400
      const tooHigh = await api(`/api/v1/exams/${exam1Id}/results`, {
        method: 'POST',
        token: faculty1Token,
        body: { student: student1.user._id, marksObtained: 120 },
      });
      assert.equal(tooHigh.status, 400);

      // Faculty 2 (unassigned) -> 403
      const wrongFac = await api(`/api/v1/exams/${exam1Id}/results`, {
        method: 'POST',
        token: faculty2Token,
        body: { student: student1.user._id, marksObtained: 92 },
      });
      assert.equal(wrongFac.status, 403);

      // Faculty 1 adds result (draft / unpublished)
      const res1 = await api(`/api/v1/exams/${exam1Id}/results`, {
        method: 'POST',
        token: faculty1Token,
        body: { student: student1.user._id, marksObtained: 92, remarks: 'Excellent work' },
      });
      assert.equal(res1.status, 201);
      assert.equal(res1.body.data.grade, 'A+');
      assert.equal(res1.body.data.isPublished, false);
      result1Id = res1.body.data._id;
      created.results.push(result1Id);

      // Duplicate result -> 409
      const dupRes = await api(`/api/v1/exams/${exam1Id}/results`, {
        method: 'POST',
        token: faculty1Token,
        body: { student: student1.user._id, marksObtained: 85 },
      });
      assert.equal(dupRes.status, 409);

      // Student CANNOT see unpublished result yet
      const prePub = await api('/api/v1/exams/results/my', { token: student1Token });
      assert.equal(prePub.status, 200);
      assert.equal(prePub.body.data.results.length, 0);

      // Admin publishes exam results
      const pub = await api(`/api/v1/exams/${exam1Id}/publish`, {
        method: 'PATCH',
        token: adminToken,
      });
      assert.equal(pub.status, 200);
      assert.equal(pub.body.data.publishedResultsCount, 1);

      // Student NOW sees own published result
      const postPub = await api('/api/v1/exams/results/my', { token: student1Token });
      assert.equal(postPub.status, 200);
      assert.equal(postPub.body.data.results.length, 1);
      assert.equal(postPub.body.data.summary.averagePercentage, 92);

      // Student 2 sees NO results
      const s2Res = await api('/api/v1/exams/results/my', { token: student2Token });
      assert.equal(s2Res.status, 200);
      assert.equal(s2Res.body.data.results.length, 0);

      // Faculty blocked from editing published result (403)
      const facEditPub = await api(`/api/v1/exams/results/${result1Id}`, {
        method: 'PATCH',
        token: faculty1Token,
        body: { marksObtained: 50 },
      });
      assert.equal(facEditPub.status, 403);

      // Admin can still update published result
      const adminEditPub = await api(`/api/v1/exams/results/${result1Id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { marksObtained: 95 },
      });
      assert.equal(adminEditPub.status, 200);
      assert.equal(adminEditPub.body.data.marksObtained, 95);
    });
  }
);
