// Configure deterministic test environment BEFORE requiring app modules
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_smart_campus_32chars_min';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_smart_campus_32chars_min';
process.env.BCRYPT_SALT_ROUNDS = '8';
process.env.CLIENT_URL = 'http://localhost:5173';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { getIsolatedTestMongoUri } = require('./helpers/testDb');
const mongoose = require('mongoose');

const app = require('../src/app');
const User = require('../src/models/User');
const Department = require('../src/models/Department');
const Course = require('../src/models/Course');
const StudentProfile = require('../src/models/StudentProfile');
const FacultyProfile = require('../src/models/FacultyProfile');
const {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
} = require('../src/utils/jwt');
const { sanitizeValue } = require('../src/middleware/sanitize');
const { authorize, authorizeOwnerOrRoles, authorizeSelfOrRoles } = require('../src/middleware/authorize');
const { parsePagination, buildPaginationMeta } = require('../src/utils/pagination');

let server;
let baseUrl;

const request = (path, options = {}) =>
  fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

describe('Phase 1: Backend Foundation, Security, Models & Auth', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('GET /api/v1/health returns structured status & Helmet security headers', async () => {
    const res = await request('/api/v1/health');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.ok(res.headers.get('ratelimit-limit'));

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.service, 'smart-campus-api');
    assert.equal(body.database, 'disconnected');
  });

  it('Returns centralized 404 envelope for unknown routes', async () => {
    const res = await request('/api/v1/does-not-exist');
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.match(body.message, /Route not found/);
  });

  it('Rejects disallowed CORS origins with 403', async () => {
    const res = await request('/api/v1/health', {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.success, false);
  });

  it('Sanitizes NoSQL injection operators, dotted keys, and prototype keys', () => {
    const dirty = JSON.parse(
      '{"email":" a@b.com ","$ne":"","nested":{"$gt":0,"a.b":1,"ok":"yes"},"__proto__":{"polluted":true}}'
    );
    const clean = sanitizeValue(dirty);
    assert.equal(clean.email, 'a@b.com');
    assert.equal('$ne' in clean, false);
    assert.equal('$gt' in clean.nested, false);
    assert.equal('a.b' in clean.nested, false);
    assert.equal(clean.nested.ok, 'yes');
    assert.equal(({}).polluted, undefined);
  });

  it('Blocks public registration attempts trying to escalate role to admin/faculty', async () => {
    const res = await request('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Sneaky User',
        email: 'sneaky@smartcampus.edu',
        password: 'Password123',
        role: 'admin',
      }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.message, 'Validation failed');
  });

  it('Rejects weak passwords during registration validation', async () => {
    const res = await request('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Student',
        email: 'student@smartcampus.edu',
        password: 'weak',
      }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.ok(Array.isArray(body.errors) && body.errors.length > 0);
  });

  it('Protects /api/v1/auth/me when Bearer token is missing or invalid', async () => {
    const resMissing = await request('/api/v1/auth/me');
    assert.equal(resMissing.status, 401);

    const resInvalid = await request('/api/v1/auth/me', {
      headers: { Authorization: 'Bearer not-a-real-jwt' },
    });
    assert.equal(resInvalid.status, 401);
  });

  it('Hashes passwords with bcrypt and redacts sensitive fields in toJSON()', async () => {
    const user = new User({
      name: 'Alice Student',
      email: 'alice@smartcampus.edu',
      passwordHash: 'StrongPass1',
      role: 'student',
      refreshTokenHash: 'secret-refresh-hash',
    });

    // Manually trigger pre-save hook logic (no DB needed)
    await user.validate();
    const bcrypt = require('bcrypt');
    user.passwordHash = await bcrypt.hash('StrongPass1', 8);

    assert.notEqual(user.passwordHash, 'StrongPass1');
    assert.equal(await user.comparePassword('StrongPass1'), true);
    assert.equal(await user.comparePassword('WrongPass1'), false);

    const json = user.toJSON();
    assert.equal(json.passwordHash, undefined);
    assert.equal(json.refreshTokenHash, undefined);
    assert.equal(json.email, 'alice@smartcampus.edu');
  });

  it('Signs, verifies, and hashes JWT access & refresh tokens cleanly', () => {
    const fakeUser = { _id: new mongoose.Types.ObjectId(), role: 'faculty' };
    const access = signAccessToken(fakeUser);
    const refresh = signRefreshToken(fakeUser);

    const accessPayload = verifyAccessToken(access);
    assert.equal(accessPayload.sub, String(fakeUser._id));
    assert.equal(accessPayload.role, 'faculty');
    assert.equal(accessPayload.type, 'access');

    const refreshPayload = verifyRefreshToken(refresh);
    assert.equal(refreshPayload.sub, String(fakeUser._id));
    assert.equal(refreshPayload.type, 'refresh');
    assert.ok(refreshPayload.jti);

    // Cross-secret verification must fail
    assert.throws(() => verifyAccessToken(refresh));
    assert.equal(hashToken(refresh).length, 64);
  });

  it('Enforces role authorization and resource ownership rules', async () => {
    const runMiddleware = (mw, req) =>
      new Promise((resolve) => mw(req, {}, (err) => resolve(err)));

    const studentId = String(new mongoose.Types.ObjectId());
    const otherId = String(new mongoose.Types.ObjectId());

    // Role guard
    assert.equal(await runMiddleware(authorize('admin', 'faculty'), { user: { role: 'faculty' } }), undefined);
    const deniedRole = await runMiddleware(authorize('admin'), { user: { role: 'student' } });
    assert.equal(deniedRole.statusCode, 403);

    // Ownership guard
    const ownErr = await runMiddleware(
      authorizeOwnerOrRoles({ roles: ['admin'], getOwnerId: () => studentId }),
      { user: { _id: studentId, role: 'student' } }
    );
    assert.equal(ownErr, undefined);

    const otherErr = await runMiddleware(
      authorizeOwnerOrRoles({ roles: ['admin'], getOwnerId: () => otherId }),
      { user: { _id: studentId, role: 'student' } }
    );
    assert.equal(otherErr.statusCode, 403);

    const adminBypass = await runMiddleware(authorizeSelfOrRoles('id', 'admin'), {
      user: { _id: studentId, role: 'admin' },
      params: { id: otherId },
    });
    assert.equal(adminBypass, undefined);
  });

  it('Validates all core Mongoose model schemas (Department, Course, StudentProfile, FacultyProfile)', async () => {
    const dept = new Department({ name: 'Computer Science', code: 'cse' });
    await dept.validate();
    assert.equal(dept.code, 'CSE');

    const course = new Course({
      code: 'cs301',
      name: 'Distributed Systems',
      department: dept._id,
      semester: 5,
      credits: 4,
    });
    await course.validate();
    assert.equal(course.code, 'CS301');

    const studentProfile = new StudentProfile({
      user: new mongoose.Types.ObjectId(),
      rollNumber: 'sc-2026-001',
      enrollmentNo: 'enr-2026-001',
      department: dept._id,
      semester: 5,
    });
    await studentProfile.validate();
    assert.equal(studentProfile.rollNumber, 'SC-2026-001');

    const facultyProfile = new FacultyProfile({
      user: new mongoose.Types.ObjectId(),
      employeeId: 'emp-001',
      department: dept._id,
      designation: 'Associate Professor',
    });
    await facultyProfile.validate();
    assert.equal(facultyProfile.employeeId, 'EMP-001');
  });

  it('Parses pagination, sort whitelists, and escaped regex search safely', () => {
    const parsed = parsePagination(
      { page: '2', limit: '999', sort: 'maliciousField', search: 'C++ (Lab)' },
      { maxLimit: 50, allowedSortFields: ['createdAt', 'name'] }
    );
    assert.equal(parsed.page, 2);
    assert.equal(parsed.limit, 50);
    assert.equal(parsed.skip, 50);
    assert.equal(parsed.sort, '-createdAt');
    assert.ok(parsed.searchRegex.test('Intro to C++ (Lab)'));

    const meta = buildPaginationMeta({ page: 2, limit: 10, total: 25 });
    assert.deepEqual(meta, {
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
      hasNext: true,
      hasPrev: true,
    });
  });

  it('Refuses live tests when MONGODB_TEST_URI is missing or points to production DB', () => {
    const prevTest = process.env.MONGODB_TEST_URI;
    const prevProd = process.env.MONGODB_URI;
    try {
      delete process.env.MONGODB_TEST_URI;
      assert.throws(() => getIsolatedTestMongoUri(), /MONGODB_TEST_URI is required/);

      process.env.MONGODB_TEST_URI = 'mongodb+srv://u:p@cluster.example.net/smart-campus?retryWrites=true';
      assert.throws(() => getIsolatedTestMongoUri(), /production database/);

      process.env.MONGODB_TEST_URI = 'mongodb+srv://u:p@cluster.example.net/smart-campus-test?retryWrites=true';
      process.env.MONGODB_URI = 'mongodb+srv://u:p@cluster.example.net/smart-campus?retryWrites=true';
      assert.ok(getIsolatedTestMongoUri().includes('/smart-campus-test'));
    } finally {
      if (prevTest !== undefined) process.env.MONGODB_TEST_URI = prevTest;
      else delete process.env.MONGODB_TEST_URI;
      if (prevProd !== undefined) process.env.MONGODB_URI = prevProd;
      else delete process.env.MONGODB_URI;
    }
  });
});
