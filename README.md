# SMART CAMPUS – College Management & Student Services Portal

A full-stack, futuristic college management and student services platform built with **Node.js, Express, MongoDB Atlas, Mongoose, JWT, bcrypt**, and designed to power a **React + TypeScript + Three.js (React Three Fiber)** 3D frontend.

> **Current Status:** Backend Phases 1–4 are complete, audited, and verified against live MongoDB Atlas (**42/42 automated tests passing** — 24 offline + 18 live Atlas integration tests). Frontend development is ready to begin.

---

## Technology Stack

### Backend (Completed & Verified)
- **Runtime:** Node.js (`>= 20`, tested on `v24.14.0`)
- **Framework:** Express.js `4.21.x` (MVC architecture)
- **Database:** MongoDB Atlas + Mongoose `8.x` (13 indexed collections)
- **Authentication:** Custom JWT (short-lived access token + rotating SHA-256-hashed refresh token) + native `bcrypt` password hashing
- **Validation & Security:** `zod`, `helmet`, `cors`, `express-rate-limit`, custom NoSQL/prototype-pollution sanitizer, `compression`, `cookie-parser`, `morgan`
- **Testing:** Built-in Node.js test runner (`node:test` + `node:assert`)

### Frontend (Planned Next Phase)
- React 18 + TypeScript + Vite + Tailwind CSS
- Three.js + React Three Fiber + Drei
- Framer Motion, Recharts, Lucide React, Axios

---

## Architecture & Folder Structure

```text
BACKEND TERM -3 RPOJECT/
├── .gitignore
├── README.md
└── server/
    ├── package.json
    ├── .env.example
    ├── .env                    # Local only (excluded from Git)
    ├── src/
    │   ├── server.js           # Entry point, Atlas connect, graceful shutdown
    │   ├── app.js              # Express pipeline, security middleware, routes
    │   ├── config/
    │   │   ├── db.js           # MongoDB Atlas manager (+ loopback SRV DNS fallback)
    │   │   └── env.js          # Environment parsing & production secret guard
    │   ├── models/             # 13 Mongoose schemas with compound & text indexes
    │   │   ├── User.js
    │   │   ├── Department.js
    │   │   ├── Course.js
    │   │   ├── StudentProfile.js
    │   │   ├── FacultyProfile.js
    │   │   ├── Attendance.js
    │   │   ├── TimetableSlot.js
    │   │   ├── Exam.js
    │   │   ├── ExamResult.js
    │   │   ├── FeeRecord.js
    │   │   ├── Notice.js
    │   │   ├── Event.js
    │   │   └── Complaint.js
    │   ├── middleware/
    │   │   ├── auth.js         # Bearer JWT verification + active user check
    │   │   ├── authorize.js    # Role guards & ownership helpers
    │   │   ├── validate.js     # Zod body/query/params validation
    │   │   ├── sanitize.js     # NoSQL operator & prototype-pollution sanitizer
    │   │   ├── rateLimiter.js  # General API & strict Auth rate limiters
    │   │   └── errorHandler.js # Centralized error envelope & 404 handler
    │   ├── validators/
    │   │   ├── authValidators.js
    │   │   ├── academicValidators.js
    │   │   └── campusValidators.js
    │   ├── controllers/        # 14 MVC controllers
    │   ├── routes/             # 14 Express routers (/api/v1/*)
    │   ├── utils/
    │   │   ├── ApiError.js
    │   │   ├── asyncHandler.js
    │   │   ├── jwt.js          # Sign/verify, SHA-256 hash, timingSafeEqual compare
    │   │   └── pagination.js   # Standardized pagination, sort whitelist, escapeRegex
    │   └── seed/
    │       └── seed.js         # Idempotent MongoDB Atlas seed script
    └── tests/
        ├── phase1.test.js      # Foundation, security, bcrypt, JWT, core models
        ├── phase2.test.js      # Academic modules + live Atlas CRUD/conflict tests
        ├── phase3.test.js      # Campus services, dashboards, seed idempotency
        └── phase4.test.js      # Security audit, token rotation/reuse, race checks
```

---

## Installation & Setup

1. **Install backend dependencies:**
   ```powershell
   cd server
   npm install
   ```

2. **Create environment file:**
   ```powershell
   Copy-Item .env.example .env
   ```

3. **Configure `server/.env`:**

   | Variable | Description | Example |
   | :--- | :--- | :--- |
   | `NODE_ENV` | `development`, `production`, or `test` | `development` |
   | `PORT` | Backend HTTP port | `5000` |
   | `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://<user>:<pass>@<cluster>/smart-campus?retryWrites=true&w=majority` |
   | `JWT_ACCESS_SECRET` | Random secret (min 32 chars; no placeholder in prod) | *(generate cryptographically random string)* |
   | `JWT_REFRESH_SECRET` | Separate random secret (min 32 chars) | *(generate cryptographically random string)* |
   | `JWT_ACCESS_EXPIRES_IN` | Access token lifetime | `15m` |
   | `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime | `7d` |
   | `BCRYPT_SALT_ROUNDS` | Cost factor (`8`–`14`) | `12` |
   | `CLIENT_URL` | Allowed CORS origins (comma-separated) | `http://localhost:5173` |
   | `RATE_LIMIT_WINDOW_MS` | Rate-limit window in ms | `900000` |
   | `RATE_LIMIT_MAX` | Max requests per window on `/api` | `300` |
   | `AUTH_RATE_LIMIT_MAX` | Max requests per window on `/api/v1/auth/*` | `25` |
   | `SEED_ADMIN_EMAIL` | Initial admin email for seed script | `admin@smartcampus.edu` |
   | `SEED_ADMIN_PASSWORD` | Initial admin password (min 8 chars) | *(set locally in `.env`)* |
   | `SEED_DEMO_PASSWORD` | *(Optional)* Password for seeded faculty/students | *(defaults to `SEED_ADMIN_PASSWORD`)* |
   | `DNS_SERVERS` | *(Optional)* Override DNS for Windows SRV fallback | `8.8.8.8,1.1.1.1` |

   > **Windows Atlas Note:** If Node.js reports `querySrv ECONNREFUSED` because `dns.getServers()` only contains `127.0.0.1`, `src/config/db.js` automatically falls back to `8.8.8.8, 1.1.1.1` (or `DNS_SERVERS`) for `mongodb+srv://` lookups.

   > **Secret Hygiene:** `.env` is ignored by `.gitignore`. Never commit `.env` or hardcode credentials in source code.

---

## MongoDB Atlas Configuration

1. Create a cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user with read/write access.
3. Add your IP address (or `0.0.0.0/0` only for temporary development) under **Network Access**.
4. Copy the `mongodb+srv://` connection string into `server/.env` as `MONGODB_URI`, targeting a dedicated database name such as `/smart-campus`.

---

## Seeding Sample Data (Idempotent)

```powershell
cd server
npm run seed
```

- Creates 1 Admin (from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`), 3 departments (`CSE`, `ECE`, `ME`), 3 faculty accounts, 6 courses, 6 students, 7 conflict-free timetable slots, attendance records, exams & published results, fees with payment history, published notices, published events, and complaints.
- Safe to execute repeatedly: existing records and user passwords are **never** overwritten or duplicated.

---

## Running the Backend

```powershell
cd server
npm run dev      # Development mode with auto-watch
npm start        # Production start
```

Health check: `GET http://localhost:5000/api/v1/health`

---

## Authentication Flow (Frontend Integration Guide)

1. **Public Registration (`POST /api/v1/auth/register`):** Strictly **Student-only** (any payload containing `role` is rejected with `400`). Returns `{ user, profile, accessToken, refreshToken }` and sets an httpOnly refresh cookie (`sc_refresh_token`).
2. **Login (`POST /api/v1/auth/login`):** Returns `{ user, profile, accessToken, refreshToken }` and sets `sc_refresh_token`.
3. **Authorized Requests:** Send `Authorization: Bearer <accessToken>` header on every protected API call. Include `withCredentials: true` (Axios) if using the httpOnly refresh cookie.
4. **Silent Refresh (`POST /api/v1/auth/refresh`):** Rotates refresh tokens on every use. Reusing a rotated refresh token triggers automatic session revocation (`401`).
5. **Logout (`POST /api/v1/auth/logout`):** Clears stored `refreshTokenHash` and clears the refresh cookie.

### Consistent JSON Response Envelopes
- **Success:** `{ "success": true, "message?": "...", "data": ... }`
- **Paginated List:** `{ "success": true, "data": [...], "pagination": { "page", "limit", "total", "totalPages", "hasNext", "hasPrev" } }`
- **Error:** `{ "success": false, "message": "...", "errors?": [{ "field", "message" }] }`

Common query parameters on list endpoints: `?page=1&limit=10&sort=-createdAt&search=keyword`.

---

## API Endpoint Reference & Role Permissions

All endpoints under `/api/v1/*` (except `/health`, `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`) require a valid Bearer JWT.

### Auth (`/api/v1/auth`)
- `POST /register` (Public, Student-only)
- `POST /login` (Public)
- `POST /refresh` (Public with valid refresh token/cookie)
- `POST /logout` (Optional auth)
- `GET /me`, `PATCH /me`, `PATCH /change-password` (Authenticated)

### Academic Modules
| Module | Endpoint | Admin | Faculty | Student |
| :--- | :--- | :--- | :--- | :--- |
| **Departments** | `GET /departments`, `GET /:id` | Read | Read | Read |
| | `POST /`, `PATCH /:id`, `DELETE /:id` | Full (integrity guard) | `403` | `403` |
| **Courses** | `GET /courses` (`?mine=true`), `GET /:id` | Read | Read | Read |
| | `POST /`, `PATCH /:id`, `DELETE /:id` | Full (integrity guard) | `403` | `403` |
| **Students** | `GET /students` | All | Own course students | `403` |
| | `GET /students/:id` | Any | Own course students | Own only |
| | `POST /`, `PATCH /:id`, `DELETE /:id` | Full (paid-fee guard) | `403` | `403` |
| **Faculty** | `GET /faculty`, `GET /:id` | Full | Full | Sanitized directory |
| | `POST /`, `PATCH /:id`, `PATCH /:id/courses`, `DELETE /:id` | Full | `403` | `403` |
| **Attendance** | `GET /attendance`, `GET /report` | All | Assigned courses | Own only |
| | `POST /`, `POST /bulk`, `PATCH /:id`, `DELETE /:id` | All | Assigned courses | `403` |
| **Timetable** | `GET /timetable`, `GET /my`, `GET /:id` | All | Own schedule | Own class |
| | `POST /`, `PATCH /:id`, `DELETE /:id` | Full (3-way clash check) | `403` | `403` |
| **Exams & Results** | `GET /exams`, `GET /:id` | All | Assigned courses | Own dept/sem/courses |
| | `POST /`, `PATCH /:id`, `PATCH /:id/publish`, `DELETE /:id` | Full | `403` | `403` |
| | `GET /exams/results/my` | `403` | `403` | Own published only |
| | `GET /exams/:examId/results` | All | Assigned course | Own published only |
| | `POST /:examId/results`, `POST /:examId/results/bulk`, `PATCH /results/:resultId` | All | Assigned (unpublished) | `403` |
| | `DELETE /exams/results/:resultId` | Full | `403` | `403` |

### Campus Services & Management
| Module | Endpoint | Admin | Faculty | Student |
| :--- | :--- | :--- | :--- | :--- |
| **Fees** | `GET /fees`, `GET /summary`, `GET /:id` | All | `403` | Own only |
| | `POST /`, `PATCH /:id`, `POST /:id/payments`, `DELETE /:id` | Full (overpay blocked) | `403` | `403` |
| **Notices** | `GET /notices`, `GET /:id` | All | Published & targeted | Published & targeted |
| | `POST /`, `PATCH /:id`, `PATCH /:id/publish`, `DELETE /:id` | Full | `403` | `403` |
| **Events** | `GET /events`, `GET /:id` | All + attendees | Published (count) | Published (count) |
| | `POST /:id/rsvp`, `DELETE /:id/rsvp` | Allowed | Allowed | Allowed (atomic cap) |
| | `POST /`, `PATCH /:id`, `PATCH /:id/publish`, `DELETE /:id` | Full | `403` | `403` |
| **Complaints** | `GET /complaints`, `GET /:id` | All | Own only | Own only |
| | `POST /complaints` | `403` | Submit (`Pending`) | Submit (`Pending`) |
| | `PATCH /complaints/:id/status` | Full + timeline | `403` | `403` |
| | `DELETE /complaints/:id` | Any | Own while `Pending` | Own while `Pending` |
| **Users & Roles** | `GET /users`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` | Full (last-admin safe) | `403` | `403` |

### Dashboard Analytics Responses
- **`GET /api/v1/dashboard/admin`** (`admin` only):
  `{ totals: { students, faculty, courses, departments, users }, attendanceStats, feeStats, complaintStats: { total, byStatus }, upcomingExams, upcomingEvents, recentNotices, departmentDistribution, monthlyFeeCollection }`
- **`GET /api/v1/dashboard/faculty`** (`faculty` only):
  `{ profile, assignedCourses, assignedStudentCount, attendanceSummary, courseAttendanceBreakdown, upcomingTimetable, upcomingExams, recentNotices, upcomingEvents, complaintSummary }`
- **`GET /api/v1/dashboard/student`** (`student` only):
  `{ profile, attendanceSummary, attendanceByCourse, feeSummary, upcomingExams, recentResults, averageResultPercentage, myTimetable, recentNotices, upcomingEvents, complaintSummary }`

---

## Testing Commands

```powershell
cd server

# Offline security, schema, validation & CORS checks
npm test

# Full live MongoDB Atlas end-to-end integration suite (sequential, cleans up test data)
$env:TEST_LIVE_ATLAS='1'; npm run test:live
```

---

## Security Highlights
- Custom JWT access/refresh tokens with SHA-256 hashing, rotation, reuse detection, and `crypto.timingSafeEqual` hash comparison.
- Native `bcrypt` password hashing (never returned in API JSON).
- Strict Zod `.strict()` schemas blocking mass-assignment and privilege escalation.
- Custom recursive request sanitizer stripping `$` operators, dotted keys, null bytes, and prototype-pollution keys.
- `escapeRegex()` applied on all user-supplied search/filter regexes to prevent ReDoS/regex errors.
- Atomic conditional MongoDB updates for concurrent Event RSVP capacity enforcement.
- Referential integrity guards blocking deletion of active departments/courses/faculty, students with paid fee history, and the last active administrator.
- Helmet headers, allowlisted CORS with credentials, rate limiting (global + auth-strict), and centralized production-safe error envelopes.

---

## Production Deployment Guide (Render + Vercel + MongoDB Atlas)

### 1. Push to a Private GitHub Repository
1. Sign in to [GitHub](https://github.com) and click **+ → New repository**.
2. Name it `smart-campus-portal`, select **Private**, and click **Create repository** (do not initialize with a README).
3. From your project root, run:
   ```powershell
   git add -A
   git commit -m "feat: Smart Campus Portal (Phases 1-13)"
   git remote add origin https://github.com/<your-username>/smart-campus-portal.git
   git push -u origin main
   ```
   *(Verify `.env`, `node_modules/`, and `client/dist/` are never included — `.gitignore` already excludes them.)*

### 2. Deploy the Backend to Render (`server/`)
A ready-to-use `render.yaml` blueprint is included at the repository root.
1. Sign in to [Render](https://render.com) → **New + → Web Service** and connect your private `smart-campus-portal` repo.
2. Set:
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/v1/health`
3. Add these **Environment Variables** in Render (never commit real values to Git):
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = `mongodb+srv://<username>:<new-password>@<cluster>/smart-campus?retryWrites=true&w=majority`
   - `JWT_ACCESS_SECRET` = *(64+ character random string)*
   - `JWT_REFRESH_SECRET` = *(separate 64+ character random string)*
   - `JWT_ACCESS_EXPIRES_IN` = `15m`
   - `JWT_REFRESH_EXPIRES_IN` = `7d`
   - `BCRYPT_SALT_ROUNDS` = `12`
   - `CLIENT_URL` = `https://<your-vercel-app>.vercel.app` *(update once Vercel gives your URL)*
   - `RATE_LIMIT_WINDOW_MS` = `900000`
   - `RATE_LIMIT_MAX` = `300`
   - `AUTH_RATE_LIMIT_MAX` = `25`
4. Deploy and verify `https://<your-render-service>.onrender.com/api/v1/health` returns `"database": "connected"`.

### 3. Deploy the Frontend to Vercel (`client/`)
`client/vercel.json` is already configured with SPA rewrites so refreshing `/login`, `/register`, and `/portal/*` works directly.
1. Sign in to [Vercel](https://vercel.com) → **Add New → Project** and import `smart-campus-portal`.
2. Set:
   - **Root Directory:** `client`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add Environment Variable:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com/api/v1`
4. Deploy, copy your `https://<your-vercel-app>.vercel.app` URL, and paste it into Render's `CLIENT_URL` variable (triggering a quick backend redeploy so CORS allows your Vercel domain).

### 4. MongoDB Atlas Security & Secret Rotation
- **Rotate Exposed Credentials:** In MongoDB Atlas → **Database Access**, edit your database user and generate a new strong password, then update `MONGODB_URI` in `server/.env` and Render.
- **Network Access:** In Atlas → **Network Access**, restrict access to your Render service's outbound IPs (or use `0.0.0.0/0` only if using Render's free tier dynamic IPs, paired with strong DB credentials).
- **HTTPS Cookies & CORS:** When `NODE_ENV=production`, the backend automatically sets `sc_refresh_token` with `httpOnly: true`, `secure: true`, and `sameSite: 'none'` for cross-domain HTTPS between Vercel and Render.
- **Admin Password:** Sign in to your deployed Admin portal and change the seeded admin password via **My Profile → Change Password**.

### 5. Verify the Deployed App
1. Open `https://<your-vercel-app>.vercel.app` and confirm the 3D Smart Campus renders smoothly.
2. Test `/login` with Admin, Faculty, and Student accounts and refresh `/portal` to verify session persistence.
3. Test `/register` with a new student account and verify redirection to the Student Command Hub.

### 6. Dependency Policy Note
The project intentionally pins stable major versions (`mongoose@8`, `zod@3`, `react-router-dom@6`) to preserve compatibility; upstream `npm audit` advisories requiring breaking major upgrades should be evaluated in a dedicated maintenance branch.

