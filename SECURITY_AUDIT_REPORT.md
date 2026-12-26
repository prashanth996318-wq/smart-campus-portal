# SMART CAMPUS — SECURITY AUDIT REPORT (PHASE 21)

## 1. Audit Scope & Methodology
Audited the full Node.js/Express backend, MongoDB/Mongoose schemas, JWT/bcrypt authentication, Socket.IO real-time layer, Web Push (VAPID), React/Vite frontend, Service Worker, and production dependencies against OWASP Top 10 & ASVS controls.

## 2. Findings & Classifications

| Severity | Finding | Status | Details & Mitigation |
| :--- | :--- | :--- | :--- |
| **High** | Previously exposed MongoDB/VAPID/demo credentials in earlier dev cycles | **Manual Rotation Required** | `.env` is excluded via `.gitignore` and never tracked in `git ls-files`. Follow [SECRET_ROTATION_GUIDE.md](SECRET_ROTATION_GUIDE.md) before public release. |
| **High** | Production `npm audit --omit=dev` advisories (`mongodb` via `mongoose`, `zod`, `react-router-dom`) | **Mitigated / Accepted for Stability** | Upgrading requires breaking major versions (`mongoose@9`, `zod@4`, `react-router-dom@7`). Mitigated via 1MB JSON payload cap, strict Zod bounds, NoSQL operator stripping (`sanitize.js`), and client-only SPA routing (no SSR). |
| **Medium** | Private API responses lacking explicit `Cache-Control: no-store` on non-report endpoints | **Fixed** | Added `noStorePrivate` middleware (`Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`) to `/auth`, `/attendance/qr`, `/fees`, `/users`, `/dashboard`, `/ai`, `/notifications`, `/intelligence`, `/digital-ids`, `/certificates`, and `/push` in `server/src/app.js`. |
| **Low** | Automated `test:live` previously targeted `MONGODB_URI` directly | **Fixed (Config)** | Added optional `MONGODB_TEST_URI` support in `server/.env.example` and `server/src/config/env.js` so future live tests can target an isolated test database. |
| **Informational** | Free-tier Render sleep & cold starts | **Documented** | Documented in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). |

## 3. Verified Security Controls
- **Authentication & Passwords:** Custom JWT (`HS256`, 15m access / 7d refresh), SHA-256 hashed refresh tokens with constant-time comparison, `bcrypt` (12 rounds), public registration locked to `student` role.
- **NoSQL Injection & XSS:** `sanitize.js` strips `$` operators, dotted keys, `__proto__`/`constructor`/`prototype`, and null bytes; React escapes JSX; CSV export neutralizes `=`, `+`, `-`, `@`, `\t`, `\r` formula injection.
- **CORS, Headers & Rate Limiting:** Explicit `CLIENT_URL` origin allowlist (`app.isOriginAllowed`), Helmet security headers, `apiLimiter`, `authLimiter`, `aiLimiter`, `qrScanLimiter`, `publicVerifyLimiter`, `reportExportLimiter`, `pushTestLimiter`.
- **WebSocket & Web Push:** Socket.IO verifies JWT on handshake and rejects cross-user `subscribe`; `pushValidators.js` blocks private IPv4/IPv6/localhost/`.local`/`.internal` SSRF endpoints; `PushSubscription.toJSON()` strips `keys` and full `endpoint`.
