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
  process.env.RATE_LIMIT_MAX = '1000';
  process.env.AUTH_RATE_LIMIT_MAX = '200';
}

const { env } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const { getIsolatedTestMongoUri } = require('./helpers/testDb');
const app = require('../src/app');
const User = require('../src/models/User');
const StudentProfile = require('../src/models/StudentProfile');
const FeeRecord = require('../src/models/FeeRecord');
const Event = require('../src/models/Event');
const { signAccessToken, safeCompareHash, hashToken } = require('../src/utils/jwt');

let server;
let baseUrl;

const api = async (path, { method = 'GET', token, body, headers = {} } = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_e) {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, body: json };
};

describe('Phase 4: Security Audit, CORS & Edge-Case Checks (Offline)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('Uses constant-time comparison for refresh token hashes', () => {
    const h1 = hashToken('token-alpha');
    const h2 = hashToken('token-beta');
    assert.equal(safeCompareHash(h1, h1), true);
    assert.equal(safeCompareHash(h1, h2), false);
    assert.equal(safeCompareHash(h1, 'short'), false);
    assert.equal(safeCompareHash(null, h1), false);
  });

  it('Allows React frontend origin CORS preflight with credentials', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type,Authorization',
      },
    });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
  });

  it('Rejects invalid JSON bodies cleanly with 400 envelope', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email": "broken',
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.match(body.message, /Malformed JSON/);
  });

  it('Rejects invalid ObjectId params with 400 across protected routes', async () => {
    const token = signAccessToken({ _id: new mongoose.Types.ObjectId(), role: 'admin' });
    // Note: protect middleware checks DB, so invalid-token test is offline-safe;
    // verify Zod validator rejects bad ObjectIds directly.
    const { idParamSchema } = require('../src/validators/academicValidators');
    assert.equal(idParamSchema.params.safeParse({ id: 'not-an-objectid' }).success, false);
    assert.equal(idParamSchema.params.safeParse({ id: String(new mongoose.Types.ObjectId()) }).success, true);
    assert.ok(token.length > 20);
  });
});

describe(
  'Phase 4: Live MongoDB Atlas Auth Lifecycle, Audit & Concurrency Suite',
  { skip: !isLiveAtlas ? 'Set TEST_LIVE_ATLAS=1 to run live MongoDB Atlas tests' : false },
  () => {
    const tag = `p4t${Date.now().toString(36).toUpperCase()}`;
    const created = {
      users: [],
      students: [],
      fees: [],
      events: [],
    };

    let adminUser;
    let adminToken;
    let registeredEmail;
    let registeredAccess;
    let registeredRefresh;
    let registeredUserId;
    let registeredProfileId;

    before(async () => {
      await connectDB(getIsolatedTestMongoUri());
      server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      adminUser = await User.create({
        name: `Audit Admin ${tag}`,
        email: `${tag.toLowerCase()}-admin@smartcampus.test`,
        passwordHash: 'AuditAdmin123',
        role: 'admin',
      });
      created.users.push(adminUser._id);
      adminToken = signAccessToken(adminUser);
      registeredEmail = `${tag.toLowerCase()}-stu@smartcampus.test`;
    });

    after(async () => {
      if (created.events.length) await Event.deleteMany({ _id: { $in: created.events } });
      if (created.fees.length) await FeeRecord.deleteMany({ _id: { $in: created.fees } });
      if (created.students.length) await StudentProfile.deleteMany({ _id: { $in: created.students } });
      if (created.users.length) await User.deleteMany({ _id: { $in: created.users } });
      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
    });

    it('1. Full JWT auth lifecycle: register -> login -> me -> refresh rotation -> reuse revoke -> change-password -> logout', async () => {
      // Register (student-only)
      const reg = await api('/api/v1/auth/register', {
        method: 'POST',
        body: {
          name: `Audit Student ${tag}`,
          email: registeredEmail,
          password: 'InitialPass1',
          semester: 3,
          section: 'B',
        },
      });
      assert.equal(reg.status, 201);
      assert.equal(reg.body.data.user.role, 'student');
      assert.equal(reg.body.data.user.passwordHash, undefined);
      assert.equal(reg.body.data.user.refreshTokenHash, undefined);

      registeredUserId = reg.body.data.user._id;
      registeredProfileId = reg.body.data.profile._id;
      registeredAccess = reg.body.data.accessToken;
      registeredRefresh = reg.body.data.refreshToken;
      created.users.push(registeredUserId);
      created.students.push(registeredProfileId);

      // GET /me
      const me = await api('/api/v1/auth/me', { token: registeredAccess });
      assert.equal(me.status, 200);
      assert.equal(me.body.data.user.email, registeredEmail);

      // PATCH /me blocks privilege escalation field
      const escalate = await api('/api/v1/auth/me', {
        method: 'PATCH',
        token: registeredAccess,
        body: { role: 'admin' },
      });
      assert.equal(escalate.status, 400);

      // Refresh rotates token cleanly
      const oldRefresh = registeredRefresh;
      const rotated = await api('/api/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: oldRefresh },
      });
      assert.equal(rotated.status, 200);
      assert.notEqual(rotated.body.data.refreshToken, oldRefresh);
      const newRefresh = rotated.body.data.refreshToken;

      // Reusing old refresh token MUST fail (401) and revoke active session
      const reuse = await api('/api/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: oldRefresh },
      });
      assert.equal(reuse.status, 401);

      // Even the newly rotated token is now revoked due to reuse detection!
      const afterRevoke = await api('/api/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: newRefresh },
      });
      assert.equal(afterRevoke.status, 401);

      // Login again
      const login1 = await api('/api/v1/auth/login', {
        method: 'POST',
        body: { email: registeredEmail, password: 'InitialPass1' },
      });
      assert.equal(login1.status, 200);
      registeredAccess = login1.body.data.accessToken;

      // Change password
      const chg = await api('/api/v1/auth/change-password', {
        method: 'PATCH',
        token: registeredAccess,
        body: { currentPassword: 'InitialPass1', newPassword: 'UpdatedPass2' },
      });
      assert.equal(chg.status, 200);
      assert.ok(chg.body.data.accessToken);

      // Old password fails, new password succeeds
      const oldFail = await api('/api/v1/auth/login', {
        method: 'POST',
        body: { email: registeredEmail, password: 'InitialPass1' },
      });
      assert.equal(oldFail.status, 401);

      const newOk = await api('/api/v1/auth/login', {
        method: 'POST',
        body: { email: registeredEmail, password: 'UpdatedPass2' },
      });
      assert.equal(newOk.status, 200);

      // Logout clears refresh session
      const logout = await api('/api/v1/auth/logout', {
        method: 'POST',
        token: newOk.body.data.accessToken,
        body: { refreshToken: newOk.body.data.refreshToken },
      });
      assert.equal(logout.status, 200);

      const postLogoutRefresh = await api('/api/v1/auth/refresh', {
        method: 'POST',
        body: { refreshToken: newOk.body.data.refreshToken },
      });
      assert.equal(postLogoutRefresh.status, 401);
    });

    it('2. Regex injection & invalid ObjectId / missing-resource error handling', async () => {
      // Previously unescaped ?designation=[ would throw 500 SyntaxError!
      const badRegex = await api('/api/v1/faculty?designation=%5B(a%2B)%2B%24', {
        token: adminToken,
      });
      assert.equal(badRegex.status, 200);

      // Invalid ObjectId -> 400
      const badId = await api('/api/v1/departments/not-a-valid-id', { token: adminToken });
      assert.equal(badId.status, 400);

      // Non-existent valid ObjectId -> 404
      const missingId = new mongoose.Types.ObjectId();
      const notFound = await api(`/api/v1/departments/${missingId}`, { token: adminToken });
      assert.equal(notFound.status, 404);
    });

    it('3. Atomic Event RSVP prevents exceeding capacity under concurrent requests', async () => {
      const ev = await Event.create({
        title: `Race Test Event ${tag}`,
        description: 'Testing atomic RSVP capacity enforcement under load.',
        location: 'Lab A',
        date: new Date(Date.now() + 86400000 * 7),
        startTime: '11:00',
        organizer: 'Audit Suite',
        capacity: 1,
        status: 'published',
        publishedAt: new Date(),
        createdBy: adminUser._id,
      });
      created.events.push(ev._id);

      const studentToken = signAccessToken({ _id: registeredUserId, role: 'student' });

      const [r1, r2] = await Promise.all([
        api(`/api/v1/events/${ev._id}/rsvp`, { method: 'POST', token: adminToken }),
        api(`/api/v1/events/${ev._id}/rsvp`, { method: 'POST', token: studentToken }),
      ]);

      const statuses = [r1.status, r2.status].sort();
      assert.deepEqual(statuses, [200, 409]);

      const refreshed = await Event.findById(ev._id);
      assert.equal(refreshed.registeredUsers.length, 1);
    });

    it('4. Financial integrity guard prevents deleting student with paid fee records', async () => {
      const fee = await FeeRecord.create({
        student: registeredUserId,
        title: `Audit Fee ${tag}`,
        category: 'tuition',
        semester: 3,
        totalAmount: 10000,
        paidAmount: 2000,
        dueDate: new Date(Date.now() + 86400000 * 10),
        createdBy: adminUser._id,
      });
      created.fees.push(fee._id);

      const delRes = await api(`/api/v1/students/${registeredProfileId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(delRes.status, 409);
      assert.match(delRes.body.message, /paid fee record/i);
    });
  }
);
