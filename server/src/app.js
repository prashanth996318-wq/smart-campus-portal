const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');

const { env } = require('./config/env');
const { getDBStatus } = require('./config/db');
const { sanitizeRequest } = require('./middleware/sanitize');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const courseRoutes = require('./routes/courseRoutes');
const studentRoutes = require('./routes/studentRoutes');
const facultyRoutes = require('./routes/facultyRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const qrAttendanceRoutes = require('./routes/qrAttendanceRoutes');
const timetableRoutes = require('./routes/timetableRoutes');
const examRoutes = require('./routes/examRoutes');
const feeRoutes = require('./routes/feeRoutes');
const noticeRoutes = require('./routes/noticeRoutes');
const eventRoutes = require('./routes/eventRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const userRoutes = require('./routes/userRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const aiRoutes = require('./routes/aiRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const intelligenceRoutes = require('./routes/intelligenceRoutes');
const digitalIdRoutes = require('./routes/digitalIdRoutes');
const certificateRoutes = require('./routes/certificateRoutes');
const publicVerifyRoutes = require('./routes/publicVerifyRoutes');
const reportRoutes = require('./routes/reportRoutes');
const pushRoutes = require('./routes/pushRoutes');

const app = express();

app.disable('x-powered-by');
if (env.isProduction) {
  app.set('trust proxy', 1);
}

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const noStorePrivate = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  next();
};

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  return env.clientOrigins.some((allowed) => {
    if (allowed === normalized) return true;
    if (allowed.startsWith('https://*.')) {
      const suffix = allowed.slice('https://*'.length); // e.g. ".vercel.app"
      return normalized.startsWith('https://') && normalized.endsWith(suffix);
    }
    return false;
  });
};

// CORS configuration with explicit origin allowlist
app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server / Postman / curl requests with no Origin header
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      const err = new Error(`Origin ${origin} is not allowed by CORS policy.`);
      err.statusCode = 403;
      return callback(err);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Parsing & performance middleware
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(sanitizeRequest);

if (!env.isTest) {
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
}

// Global API rate limiter
app.use('/api', apiLimiter);

// Health & readiness endpoint
app.get('/api/v1/health', (_req, res) => {
  const dbStatus = getDBStatus();
  const isHealthy = dbStatus === 'connected';
  res.status(200).json({
    success: true,
    service: 'smart-campus-api',
    status: isHealthy ? 'healthy' : 'degraded',
    database: dbStatus,
    environment: env.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Root API welcome route
app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    name: 'SMART CAMPUS – College Management & Student Services Portal API',
    version: '1.0.0',
    docs: '/api/v1/health',
  });
});

// API Routes
app.use('/api/v1/auth', noStorePrivate, authRoutes);
app.use('/api/v1/departments', departmentRoutes);
app.use('/api/v1/courses', courseRoutes);
app.use('/api/v1/students', studentRoutes);
app.use('/api/v1/faculty', facultyRoutes);
app.use('/api/v1/attendance/qr', noStorePrivate, qrAttendanceRoutes);
app.use('/api/v1/attendance', attendanceRoutes);
app.use('/api/v1/timetable', timetableRoutes);
app.use('/api/v1/exams', examRoutes);
app.use('/api/v1/fees', noStorePrivate, feeRoutes);
app.use('/api/v1/notices', noticeRoutes);
app.use('/api/v1/events', eventRoutes);
app.use('/api/v1/complaints', complaintRoutes);
app.use('/api/v1/users', noStorePrivate, userRoutes);
app.use('/api/v1/dashboard', noStorePrivate, dashboardRoutes);
app.use('/api/v1/ai', noStorePrivate, aiRoutes);
app.use('/api/v1/notifications', noStorePrivate, notificationRoutes);
app.use('/api/v1/intelligence', noStorePrivate, intelligenceRoutes);
app.use('/api/v1/digital-ids', noStorePrivate, digitalIdRoutes);
app.use('/api/v1/certificates', noStorePrivate, certificateRoutes);
app.use('/api/v1/verify', publicVerifyRoutes);
app.use('/api/v1/reports', reportRoutes);
app.use('/api/v1/push', noStorePrivate, pushRoutes);

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

app.isOriginAllowed = isOriginAllowed;

module.exports = app;
