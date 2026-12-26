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
const DigitalIdentity = require('../src/models/DigitalIdentity');
const CertificateRequest = require('../src/models/CertificateRequest');
const IssuedCertificate = require('../src/models/IssuedCertificate');
const CredentialAuditLog = require('../src/models/CredentialAuditLog');
const Notification = require('../src/models/Notification');
const NotificationOutbox = require('../src/models/NotificationOutbox');
const { signAccessToken } = require('../src/utils/jwt');
const { verifyParamSchema, issueDigitalIdSchema } = require('../src/validators/credentialValidators');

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
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/pdf')) {
    return { status: res.status, headers: res.headers, buffer: Buffer.from(await res.arrayBuffer()) };
  }
  return { status: res.status, headers: res.headers, body: await res.json() };
};

describe('Phase 18: Digital ID & Certificate Security Validators (Offline)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('Rejects unauthenticated requests (401) across /digital-ids and /certificates', async () => {
    assert.equal((await api('/api/v1/digital-ids/me')).status, 401);
    assert.equal((await api('/api/v1/digital-ids', { method: 'POST', body: {} })).status, 401);
    assert.equal((await api('/api/v1/certificates/requests')).status, 401);
    assert.equal((await api('/api/v1/certificates/issued')).status, 401);
  });

  it('Validates verificationId entropy format and strict DTOs', () => {
    assert.equal(verifyParamSchema.params.safeParse({ verificationId: 'a'.repeat(32) }).success, true);
    assert.equal(verifyParamSchema.params.safeParse({ verificationId: 'short' }).success, false);
    assert.equal(issueDigitalIdSchema.body.safeParse({ student: 'invalid' }).success, false);
  });
});

describe(
  'Phase 18: Live MongoDB Atlas Digital ID, Certificates, PDF & Public Verify Suite',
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

    before(async () => {
      await connectDB(getIsolatedTestMongoUri());
      server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      const suffix = Date.now();
      adminUser = await User.findOne({ role: 'admin', isActive: true });
      [facultyUser, studentA, studentB] = await User.create([
        { name: 'P18 Faculty', email: `p18.fac.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'faculty' },
        { name: 'P18 Student A', email: `p18.stua.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'student', avatarUrl: 'https://private.example/a.jpg' },
        { name: 'P18 Student B', email: `p18.stub.${suffix}@smartcampus.edu`, passwordHash: 'hashed_pw_placeholder_1234', role: 'student' },
      ]);
      [deptA, deptB] = await Department.create([
        { name: `P18 Dept A ${suffix}`, code: `P8A${String(suffix).slice(-3)}` },
        { name: `P18 Dept B ${suffix}`, code: `P8B${String(suffix).slice(-3)}` },
      ]);
      courseA = await Course.create({
        name: 'Phase 18 Security Systems',
        code: `P8C${String(suffix).slice(-4)}`,
        department: deptA._id,
        faculty: facultyUser._id,
        semester: 5,
        credits: 4,
      });
      await StudentProfile.create([
        {
          user: studentA._id,
          enrollmentNo: `P18A${String(suffix).slice(-5)}`,
          rollNumber: `R18A${String(suffix).slice(-5)}`,
          department: deptA._id,
          courses: [courseA._id],
          semester: 5,
          section: 'A',
        },
        {
          user: studentB._id,
          enrollmentNo: `P18B${String(suffix).slice(-5)}`,
          rollNumber: `R18B${String(suffix).slice(-5)}`,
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
      if (studentA && studentB) {
        const stuIds = [studentA._id, studentB._id];
        await CredentialAuditLog.deleteMany({ targetStudent: { $in: stuIds } });
        await IssuedCertificate.deleteMany({ student: { $in: stuIds } });
        await CertificateRequest.deleteMany({ student: { $in: stuIds } });
        await DigitalIdentity.deleteMany({ student: { $in: stuIds } });
        await NotificationOutbox.deleteMany({ recipient: { $in: stuIds } });
        await Notification.deleteMany({ recipient: { $in: stuIds } });
        await StudentProfile.deleteMany({ user: { $in: stuIds } });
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

    it('Enforces Digital ID issuance, reissue, revocation, expiry, PDF ownership & minimal public verification', async () => {
      // Student cannot issue own ID (403)
      assert.equal(
        (await api('/api/v1/digital-ids', { method: 'POST', token: tokenA, body: { student: String(studentA._id) } })).status,
        403
      );

      // Admin issues v1 Digital ID
      const issue1 = await api('/api/v1/digital-ids', {
        method: 'POST',
        token: adminToken,
        body: { student: String(studentA._id), programme: 'B.Tech CSE' },
      });
      assert.equal(issue1.status, 201);
      const id1 = issue1.body.data._id;
      const ver1 = issue1.body.data.verificationId;

      // Student A retrieves own ID
      const myId = await api('/api/v1/digital-ids/me', { token: tokenA });
      assert.equal(myId.status, 200);
      assert.equal(myId.body.data._id, id1);

      // PDF download works for owner & blocked for Student B (403)
      const pdfA = await api(`/api/v1/digital-ids/${id1}/pdf`, { token: tokenA });
      assert.equal(pdfA.status, 200);
      assert.equal(pdfA.buffer.subarray(0, 4).toString(), '%PDF');
      assert.equal((await api(`/api/v1/digital-ids/${id1}/pdf`, { token: tokenB })).status, 403);

      // Public verification returns valid minimal metadata (no avatarUrl, no email)
      const pub1 = await api(`/api/v1/verify/student-id/${ver1}`);
      assert.equal(pub1.status, 200);
      assert.equal(pub1.body.data.outcome, 'valid');
      assert.equal(pub1.body.data.avatarUrl, undefined);
      assert.equal(pub1.body.data.email, undefined);
      assert.match(pub1.headers.get('x-robots-tag') || '', /noindex/i);

      // Reissue invalidates v1 (superseded) & creates v2
      const reissue = await api(`/api/v1/digital-ids/${id1}/reissue`, { method: 'POST', token: adminToken, body: {} });
      assert.equal(reissue.status, 201);
      assert.equal(reissue.body.data.version, 2);
      assert.equal((await api(`/api/v1/verify/student-id/${ver1}`)).body.data.outcome, 'superseded');

      // Revoke v2 -> public verification reports revoked
      const ver2 = reissue.body.data.verificationId;
      assert.equal(
        (await api(`/api/v1/digital-ids/${reissue.body.data._id}/revoke`, {
          method: 'PATCH',
          token: adminToken,
          body: { reason: 'Lost card' },
        })).status,
        200
      );
      assert.equal((await api(`/api/v1/verify/student-id/${ver2}`)).body.data.outcome, 'revoked');

      // Expired ID verification reports expired
      await DigitalIdentity.updateOne(
        { _id: id1 },
        { $set: { status: 'active', expiresAt: new Date(Date.now() - 10000) } }
      );
      assert.equal((await api(`/api/v1/verify/student-id/${ver1}`)).body.data.outcome, 'expired');
    });

    it('Enforces Certificate request, faculty recommendation scope, concurrent issuance, PDF & revocation', async () => {
      // Student submits request + duplicate active request rejected (409)
      const req1 = await api('/api/v1/certificates/requests', {
        method: 'POST',
        token: tokenA,
        body: { category: 'bonafide', title: 'Bonafide P18', purpose: 'Passport verification' },
      });
      assert.equal(req1.status, 201);
      const reqId = req1.body.data._id;

      const dupReq = await api('/api/v1/certificates/requests', {
        method: 'POST',
        token: tokenA,
        body: { category: 'bonafide', title: 'Bonafide P18', purpose: 'Duplicate' },
      });
      assert.equal(dupReq.status, 409);

      // Student cannot self-approve (403)
      assert.equal(
        (await api(`/api/v1/certificates/requests/${reqId}/review`, {
          method: 'PATCH',
          token: tokenA,
          body: { status: 'approved' },
        })).status,
        403
      );

      // Faculty can recommend Student A (assigned course) but NOT Student B (403)
      const recOk = await api('/api/v1/certificates/recommendations', {
        method: 'POST',
        token: facultyToken,
        body: {
          student: String(studentA._id),
          category: 'achievement',
          title: 'Top Performer P18',
          purpose: 'Best project award',
          achievementDetails: 'Scored highest in Distributed Systems lab.',
        },
      });
      assert.equal(recOk.status, 201);

      const recBad = await api('/api/v1/certificates/recommendations', {
        method: 'POST',
        token: facultyToken,
        body: {
          student: String(studentB._id),
          category: 'achievement',
          title: 'Unrelated Student',
          purpose: 'Should fail',
          achievementDetails: 'Not in faculty course.',
        },
      });
      assert.equal(recBad.status, 403);

      // Admin approves req1, then concurrent issue calls cannot issue duplicates
      assert.equal(
        (await api(`/api/v1/certificates/requests/${reqId}/review`, {
          method: 'PATCH',
          token: adminToken,
          body: { status: 'approved' },
        })).status,
        200
      );

      const [iss1, iss2] = await Promise.all([
        api(`/api/v1/certificates/requests/${reqId}/issue`, { method: 'POST', token: adminToken, body: {} }),
        api(`/api/v1/certificates/requests/${reqId}/issue`, { method: 'POST', token: adminToken, body: {} }),
      ]);
      assert.deepEqual([iss1.status, iss2.status].sort(), [201, 409]);

      const issuedCert = iss1.status === 201 ? iss1.body.data : iss2.body.data;

      // PDF download works for Student A & blocked for Student B (403)
      const certPdf = await api(`/api/v1/certificates/issued/${issuedCert._id}/pdf`, { token: tokenA });
      assert.equal(certPdf.status, 200);
      assert.equal(certPdf.buffer.subarray(0, 4).toString(), '%PDF');
      assert.equal((await api(`/api/v1/certificates/issued/${issuedCert._id}/pdf`, { token: tokenB })).status, 403);

      // Public verification works -> revoke -> reports revoked
      const pubCert = await api(`/api/v1/verify/certificate/${issuedCert.verificationId}`);
      assert.equal(pubCert.status, 200);
      assert.equal(pubCert.body.data.outcome, 'valid');

      assert.equal(
        (await api(`/api/v1/certificates/issued/${issuedCert._id}/revoke`, {
          method: 'PATCH',
          token: adminToken,
          body: { reason: 'Issued in error' },
        })).status,
        200
      );
      assert.equal((await api(`/api/v1/verify/certificate/${issuedCert.verificationId}`)).body.data.outcome, 'revoked');

      // Verify Student A received issuance & revocation notifications
      const notifsA = await Notification.find({ recipient: studentA._id }).lean();
      assert.ok(notifsA.some((n) => /Digital Student ID Issued/i.test(n.title)));
      assert.ok(notifsA.some((n) => /Certificate Issued/i.test(n.title)));
      assert.ok(notifsA.some((n) => /Certificate Revoked/i.test(n.title)));
    });
  }
);
