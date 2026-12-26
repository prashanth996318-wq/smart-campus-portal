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
const FacultyProfile = require('../src/models/FacultyProfile');
const Attendance = require('../src/models/Attendance');
const AttendanceSession = require('../src/models/AttendanceSession');
const QrCheckIn = require('../src/models/QrCheckIn');
const Exam = require('../src/models/Exam');
const ExamResult = require('../src/models/ExamResult');
const FeeRecord = require('../src/models/FeeRecord');
const Complaint = require('../src/models/Complaint');
const CertificateRequest = require('../src/models/CertificateRequest');
const IssuedCertificate = require('../src/models/IssuedCertificate');
const { signAccessToken } = require('../src/utils/jwt');
const { reportQuerySchema } = require('../src/validators/reportValidators');
const {
  sanitizeCsvCell,
  generateReportCsvBuffer,
  generateReportPdfBuffer,
} = require('../src/services/reportExportService');

let server;
let baseUrl;

const api = async (path, { method = 'GET', token } = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/pdf') || ct.includes('text/csv')) {
    return {
      status: res.status,
      headers: res.headers,
      buffer: Buffer.from(await res.arrayBuffer()),
    };
  }
  return { status: res.status, headers: res.headers, body: await res.json() };
};

describe('Phase 19: Report Validators, CSV Formula Protection & PDF Structure (Offline)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('Rejects unauthenticated requests (401) across /api/v1/reports/*', async () => {
    assert.equal((await api('/api/v1/reports/overview')).status, 401);
    assert.equal((await api('/api/v1/reports/attendance')).status, 401);
    assert.equal((await api('/api/v1/reports/my-progress')).status, 401);
    assert.equal((await api('/api/v1/reports/attendance/export/pdf')).status, 401);
    assert.equal((await api('/api/v1/reports/attendance/export/csv')).status, 401);
  });

  it('Validates date-range boundaries and rejects invalid queries', () => {
    assert.equal(
      reportQuerySchema.query.safeParse({ startDate: '2026-01-01', endDate: '2026-01-31' }).success,
      true
    );
    assert.equal(
      reportQuerySchema.query.safeParse({ startDate: '2026-02-01', endDate: '2026-01-01' }).success,
      false
    );
    assert.equal(
      reportQuerySchema.query.safeParse({ department: 'not-an-objectid' }).success,
      false
    );
  });

  it('Neutralizes CSV formula injection and properly escapes commas and quotes', () => {
    assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
    assert.equal(sanitizeCsvCell('+1234'), "'+1234");
    assert.equal(sanitizeCsvCell('-SUM(A1:A2)'), "'-SUM(A1:A2)");
    assert.equal(sanitizeCsvCell('@HYPERLINK'), "'@HYPERLINK");
    assert.equal(sanitizeCsvCell('Doe, "John"'), '"Doe, ""John"""');
  });

  it('Generates valid multi-page PDFKit structure and UTF-8 CSV buffer', async () => {
    const mockRows = Array.from({ length: 45 }, (_, idx) => ({
      rollNumber: `P19-${String(idx + 1).padStart(3, '0')}`,
      studentName: idx === 0 ? '=EVIL_NAME' : `Student ${idx + 1}`,
      departmentCode: 'CS19',
      semester: 3,
      present: 8,
      absent: 1,
      late: 1,
      excused: 0,
      total: 10,
      percentage: 90,
    }));
    const mockReport = {
      generatedAt: new Date().toISOString(),
      minimumAttendancePercent: 75,
      summary: {
        totalRecords: 450,
        overallPercentage: 90,
        present: 360,
        late: 45,
        excused: 0,
        absent: 45,
        manualCount: 400,
        qrCount: 50,
        belowMinimumStudents: 0,
      },
      items: mockRows,
    };

    const pdfBuf = await generateReportPdfBuffer('attendance', mockReport, {}, { role: 'admin', name: 'QA' });
    assert.equal(pdfBuf.subarray(0, 4).toString('utf8'), '%PDF');
    assert.ok(pdfBuf.length > 1500);

    const csvBuf = generateReportCsvBuffer('attendance', mockReport);
    const csvText = csvBuf.toString('utf8');
    assert.ok(csvText.startsWith('\uFEFF'));
    assert.ok(csvText.includes("'=EVIL_NAME"));
    assert.ok(csvText.includes('P19-045'));
  });

  it('Handles empty datasets, missing status values, and null labels safely in exports', async () => {
    const emptyFees = {
      generatedAt: new Date().toISOString(),
      summary: {},
      items: [{ _id: '1', rollNumber: null, studentName: undefined, title: null, status: undefined }],
    };
    const pdfBuf = await generateReportPdfBuffer('fees', emptyFees, {}, { role: 'admin', name: 'QA' });
    assert.equal(pdfBuf.subarray(0, 4).toString('utf8'), '%PDF');
    const csvText = generateReportCsvBuffer('complaints', { summary: {}, items: [] }).toString('utf8');
    assert.ok(csvText.includes('Ticket No'));
  });
});

describe(
  'Phase 19: Live MongoDB Atlas Reports, Aggregations, Exports & RBAC Suite',
  { skip: !isLiveAtlas },
  () => {
    const createdIds = {
      users: [],
      departments: [],
      courses: [],
      studentProfiles: [],
      facultyProfiles: [],
      attendance: [],
      sessions: [],
      qrCheckIns: [],
      exams: [],
      results: [],
      fees: [],
      complaints: [],
      certRequests: [],
      issuedCerts: [],
    };
    const stamp = `p19_${Date.now()}`;
    let adminToken;
    let facultyToken;
    let student1Token;
    let student2Token;
    let deptId;
    let otherDeptId;
    let course1Id;
    let course2Id;

    before(async () => {
      await connectDB(getIsolatedTestMongoUri());
      server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      const [dept, otherDept] = await Promise.all([
        Department.create({ name: `Phase19 Dept ${stamp}`, code: `D19${stamp.slice(-4)}` }),
        Department.create({ name: `Phase19 Other ${stamp}`, code: `O19${stamp.slice(-4)}` }),
      ]);
      deptId = dept._id;
      otherDeptId = otherDept._id;
      createdIds.departments.push(dept._id, otherDept._id);

      const [adminUser, facUser, stu1User, stu2User] = await Promise.all([
        User.create({ name: 'P19 Admin', email: `${stamp}_admin@test.edu`, passwordHash: 'Password@123', role: 'admin' }),
        User.create({ name: 'P19 Faculty', email: `${stamp}_fac@test.edu`, passwordHash: 'Password@123', role: 'faculty' }),
        User.create({ name: 'P19 Student One', email: `${stamp}_stu1@test.edu`, passwordHash: 'Password@123', role: 'student' }),
        User.create({ name: 'P19 Student Two', email: `${stamp}_stu2@test.edu`, passwordHash: 'Password@123', role: 'student' }),
      ]);
      createdIds.users.push(adminUser._id, facUser._id, stu1User._id, stu2User._id);

      adminToken = signAccessToken(adminUser);
      facultyToken = signAccessToken(facUser);
      student1Token = signAccessToken(stu1User);
      student2Token = signAccessToken(stu2User);

      const [c1, c2] = await Promise.all([
        Course.create({
          code: `C19A${stamp.slice(-4)}`,
          name: 'Phase 19 Assigned Course',
          department: dept._id,
          semester: 3,
          credits: 4,
          faculty: facUser._id,
        }),
        Course.create({
          code: `C19B${stamp.slice(-4)}`,
          name: 'Phase 19 Unassigned Course',
          department: otherDept._id,
          semester: 5,
          credits: 3,
        }),
      ]);
      course1Id = c1._id;
      course2Id = c2._id;
      createdIds.courses.push(c1._id, c2._id);

      const facProf = await FacultyProfile.create({
        user: facUser._id,
        employeeId: `EMP19${stamp.slice(-5)}`,
        department: dept._id,
      });
      createdIds.facultyProfiles.push(facProf._id);

      const [sp1, sp2] = await Promise.all([
        StudentProfile.create({
          user: stu1User._id,
          rollNumber: `R19A${stamp.slice(-4)}`,
          enrollmentNo: `E19A${stamp.slice(-4)}`,
          department: dept._id,
          courses: [c1._id],
          semester: 3,
          section: 'A',
          batchYear: 2026,
        }),
        StudentProfile.create({
          user: stu2User._id,
          rollNumber: `R19B${stamp.slice(-4)}`,
          enrollmentNo: `E19B${stamp.slice(-4)}`,
          department: otherDept._id,
          courses: [c2._id],
          semester: 5,
          section: 'B',
          batchYear: 2025,
        }),
      ]);
      createdIds.studentProfiles.push(sp1._id, sp2._id);

      // Attendance: Student 1 has 1 present (QR), 1 late (manual), 1 excused (manual), 1 absent (manual) = 3/4 = 75%
      const [att1, att2, att3, att4] = await Promise.all([
        Attendance.create({ course: c1._id, student: stu1User._id, date: '2026-03-01', status: 'present', markedBy: facUser._id }),
        Attendance.create({ course: c1._id, student: stu1User._id, date: '2026-03-02', status: 'late', markedBy: facUser._id }),
        Attendance.create({ course: c1._id, student: stu1User._id, date: '2026-03-03', status: 'excused', markedBy: facUser._id }),
        Attendance.create({ course: c1._id, student: stu1User._id, date: '2026-03-04', status: 'absent', markedBy: facUser._id }),
      ]);
      createdIds.attendance.push(att1._id, att2._id, att3._id, att4._id);

      const sess = await AttendanceSession.create({
        course: c1._id,
        faculty: facUser._id,
        date: '2026-03-01',
        durationMinutes: 15,
        expiresAt: new Date(Date.now() + 60000),
        secretSeed: 'seed123456',
        currentNonce: 'nonce123456',
        sessionCode: `SC${stamp.slice(-4)}`,
      });
      createdIds.sessions.push(sess._id);

      const qr = await QrCheckIn.create({
        session: sess._id,
        course: c1._id,
        student: stu1User._id,
        attendanceRecord: att1._id,
        date: '2026-03-01',
        tokenVersion: 1,
        method: 'qr_camera',
      });
      createdIds.qrCheckIns.push(qr._id);

      // Exams: 1 published (max 50, marks 40 -> 80%), 1 unpublished (max 100, marks 20 -> excluded from student!)
      const [exPub, exUnpub] = await Promise.all([
        Exam.create({
          title: `Published Exam ${stamp}`,
          course: c1._id,
          department: dept._id,
          semester: 3,
          type: 'midterm',
          date: new Date('2026-03-10T10:00:00.000+05:30'),
          startTime: '10:00',
          durationMinutes: 90,
          maxMarks: 50,
          passingMarks: 20,
          status: 'published',
          createdBy: adminUser._id,
        }),
        Exam.create({
          title: `Unpublished Exam ${stamp}`,
          course: c1._id,
          department: dept._id,
          semester: 3,
          type: 'quiz',
          date: new Date('2026-03-12T10:00:00.000+05:30'),
          startTime: '10:00',
          durationMinutes: 30,
          maxMarks: 100,
          passingMarks: 40,
          status: 'completed',
          createdBy: adminUser._id,
        }),
      ]);
      createdIds.exams.push(exPub._id, exUnpub._id);

      const [resPub, resUnpub] = await Promise.all([
        ExamResult.create({
          exam: exPub._id,
          student: stu1User._id,
          course: c1._id,
          marksObtained: 40,
          grade: 'A',
          gradedBy: facUser._id,
          isPublished: true,
        }),
        ExamResult.create({
          exam: exUnpub._id,
          student: stu1User._id,
          course: c1._id,
          marksObtained: 20,
          grade: 'F',
          gradedBy: facUser._id,
          isPublished: false,
        }),
      ]);
      createdIds.results.push(resPub._id, resUnpub._id);

      // Partial FeeRecord with 2 transactions (1000 + 500 = 1500 paid out of 5000 -> 3500 remaining, no duplicate total!)
      const fee = await FeeRecord.create({
        student: stu1User._id,
        title: `Tuition Sem 3 ${stamp}`,
        category: 'tuition',
        semester: 3,
        totalAmount: 5000,
        paidAmount: 1500,
        remainingBalance: 3500,
        dueDate: new Date('2026-04-30T10:00:00.000+05:30'),
        status: 'partial',
        transactions: [
          { amount: 1000, method: 'upi', referenceId: `TX1_${stamp}`, paidAt: new Date('2026-03-05T10:00:00.000+05:30'), recordedBy: adminUser._id },
          { amount: 500, method: 'card', referenceId: `TX2_${stamp}`, paidAt: new Date('2026-03-08T10:00:00.000+05:30'), recordedBy: adminUser._id },
        ],
        createdBy: adminUser._id,
      });
      createdIds.fees.push(fee._id);

      const cmp = await Complaint.create({
        submittedBy: stu1User._id,
        role: 'student',
        category: 'it',
        subject: `Portal Report Test ${stamp}`,
        description: 'Testing complaint resolution duration analytics.',
        status: 'Resolved',
        resolvedAt: new Date(Date.now() + 2 * 3600 * 1000),
      });
      createdIds.complaints.push(cmp._id);

      const [creq1, creq2] = await Promise.all([
        CertificateRequest.create({
          student: stu1User._id,
          category: 'bonafide',
          title: `Bonafide ${stamp}`,
          purpose: 'Scholarship verification',
          status: 'issued',
        }),
        CertificateRequest.create({
          student: stu2User._id,
          category: 'participation',
          title: `Participation ${stamp}`,
          purpose: 'Hackathon certificate',
          status: 'revoked',
        }),
      ]);
      createdIds.certRequests.push(creq1._id, creq2._id);

      const [ic1, ic2] = await Promise.all([
        IssuedCertificate.create({
          request: creq1._id,
          student: stu1User._id,
          certificateNumber: `SC-CERT-T1-${stamp.slice(-6)}`,
          verificationId: `p19c1_${stamp}`.padEnd(32, '0').slice(0, 32),
          category: 'bonafide',
          status: 'valid',
          issuedBy: adminUser._id,
          snapshot: {
            title: `Bonafide ${stamp}`,
            recipientName: 'Ananya Sharma Test',
            registrationNo: `ENR-T1-${stamp.slice(-4)}`,
            departmentName: 'Computer Science',
            category: 'bonafide',
            description: 'Valid bonafide certificate',
          },
        }),
        IssuedCertificate.create({
          request: creq2._id,
          student: stu2User._id,
          certificateNumber: `SC-CERT-T2-${stamp.slice(-6)}`,
          verificationId: `p19c2_${stamp}`.padEnd(32, '0').slice(0, 32),
          category: 'participation',
          status: 'revoked',
          issuedBy: adminUser._id,
          snapshot: {
            title: `Participation ${stamp}`,
            recipientName: 'Revoked Student Test',
            registrationNo: `ENR-T2-${stamp.slice(-4)}`,
            departmentName: 'Computer Science',
            category: 'participation',
            description: 'Revoked certificate',
          },
        }),
      ]);
      createdIds.issuedCerts.push(ic1._id, ic2._id);
    });

    after(async () => {
      await Promise.all([
        QrCheckIn.deleteMany({ _id: { $in: createdIds.qrCheckIns } }),
        AttendanceSession.deleteMany({ _id: { $in: createdIds.sessions } }),
        Attendance.deleteMany({ _id: { $in: createdIds.attendance } }),
        ExamResult.deleteMany({ _id: { $in: createdIds.results } }),
        Exam.deleteMany({ _id: { $in: createdIds.exams } }),
        FeeRecord.deleteMany({ _id: { $in: createdIds.fees } }),
        Complaint.deleteMany({ _id: { $in: createdIds.complaints } }),
        IssuedCertificate.deleteMany({ _id: { $in: createdIds.issuedCerts } }),
        CertificateRequest.deleteMany({ _id: { $in: createdIds.certRequests } }),
        StudentProfile.deleteMany({ _id: { $in: createdIds.studentProfiles } }),
        FacultyProfile.deleteMany({ _id: { $in: createdIds.facultyProfiles } }),
        Course.deleteMany({ _id: { $in: createdIds.courses } }),
        Department.deleteMany({ _id: { $in: createdIds.departments } }),
        User.deleteMany({ _id: { $in: createdIds.users } }),
      ]);
      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    });

    it('Enforces RBAC: rejects student from admin/fee/faculty reports and faculty from fee/unassigned course reports', async () => {
      assert.equal((await api('/api/v1/reports/overview', { token: student1Token })).status, 403);
      assert.equal((await api('/api/v1/reports/fees', { token: student1Token })).status, 403);
      assert.equal((await api('/api/v1/reports/fees', { token: facultyToken })).status, 403);
      assert.equal((await api('/api/v1/reports/attendance', { token: student1Token })).status, 403);
      assert.equal((await api(`/api/v1/reports/attendance?course=${course2Id}`, { token: facultyToken })).status, 403);
      assert.equal((await api('/api/v1/reports/fees/export/pdf', { token: facultyToken })).status, 403);
    });

    it('Computes attendance accurately (late+excused credited, QR not double-counted) and filters by dept/date', async () => {
      const res = await api(`/api/v1/reports/attendance?department=${deptId}&startDate=2026-03-01&endDate=2026-03-04`, {
        token: facultyToken,
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.summary.totalRecords, 4);
      assert.equal(res.body.data.summary.qrCount, 1);
      assert.equal(res.body.data.summary.manualCount, 3);
      assert.equal(res.body.data.summary.overallPercentage, 75);
    });

    it('Normalizes academic marks and excludes unpublished results from student my-progress', async () => {
      const adminRes = await api(`/api/v1/reports/academics?course=${course1Id}`, { token: adminToken });
      assert.equal(adminRes.status, 200);
      assert.equal(adminRes.body.data.summary.totalResults, 2);

      const stuRes = await api('/api/v1/reports/my-progress', { token: student1Token });
      assert.equal(stuRes.status, 200);
      assert.equal(stuRes.body.data.publishedResults.length, 1);
      assert.equal(stuRes.body.data.publishedResults[0].percentage, 80);
      assert.equal(stuRes.body.data.summary.attendancePercentage, 75);
      assert.equal(stuRes.body.data.attendancePlanner.isHypothetical, true);

      // Student 2 sees zero of Student 1's records (cross-student isolation)
      const stu2Res = await api('/api/v1/reports/my-progress', { token: student2Token });
      assert.equal(stu2Res.status, 200);
      assert.equal(stu2Res.body.data.publishedResults.length, 0);
      assert.equal(stu2Res.body.data.summary.totalClasses, 0);
      assert.equal(stu2Res.body.data.summary.attendancePercentage, null);
    });

    it('Prevents duplicate fee totals across multiple transactions and handles empty datasets cleanly', async () => {
      const feeRes = await api(`/api/v1/reports/fees?department=${deptId}`, { token: adminToken });
      assert.equal(feeRes.status, 200);
      assert.equal(feeRes.body.data.summary.totalBilled, 5000);
      assert.equal(feeRes.body.data.summary.totalCollected, 1500);
      assert.equal(feeRes.body.data.summary.totalOutstanding, 3500);

      const emptyRes = await api(`/api/v1/reports/attendance?department=${otherDeptId}`, { token: adminToken });
      assert.equal(emptyRes.status, 200);
      assert.equal(emptyRes.body.data.summary.totalRecords, 0);
      assert.equal(emptyRes.body.data.summary.overallPercentage, null);
    });

    it('Exports matching PDF and CSV files with no-store headers', async () => {
      const pdfRes = await api(`/api/v1/reports/attendance/export/pdf?department=${deptId}`, { token: adminToken });
      assert.equal(pdfRes.status, 200);
      assert.equal(pdfRes.buffer.subarray(0, 4).toString('utf8'), '%PDF');
      assert.ok((pdfRes.headers.get('cache-control') || '').includes('no-store'));

      const csvRes = await api(`/api/v1/reports/fees/export/csv?department=${deptId}`, { token: adminToken });
      assert.equal(csvRes.status, 200);
      const csvText = csvRes.buffer.toString('utf8');
      assert.ok(csvText.includes('5000.00'));
      assert.ok(csvText.includes('1500.00'));
      assert.ok(csvText.includes('3500.00'));
    });

    it('Accurately counts issued/valid/revoked certificates and maps snapshot.recipientName in UI and CSV', async () => {
      const credRes = await api(`/api/v1/reports/credentials?search=${stamp}`, { token: adminToken });
      assert.equal(credRes.status, 200);
      assert.equal(credRes.body.data.summary.certificatesIssued, 2);
      assert.equal(credRes.body.data.summary.certificatesValid, 1);
      assert.equal(credRes.body.data.summary.certificatesRevoked, 1);

      const validRow = credRes.body.data.items.find((r) => r.status === 'valid');
      assert.ok(validRow);
      assert.equal(validRow.studentName, 'Ananya Sharma Test');

      const credCsv = await api(`/api/v1/reports/credentials/export/csv?search=${stamp}`, { token: adminToken });
      assert.equal(credCsv.status, 200);
      const csvText = credCsv.buffer.toString('utf8');
      assert.ok(csvText.includes('Ananya Sharma Test'));
      assert.ok(csvText.includes('Revoked Student Test'));
    });
  }
);
