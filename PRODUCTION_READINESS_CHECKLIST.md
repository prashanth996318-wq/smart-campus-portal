# SMART CAMPUS — PRODUCTION READINESS CHECKLIST (PHASE 21)

- [x] `server/src/config/env.js` validates `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (rejects placeholders in production).
- [x] `server/.env.example` includes `MONGODB_TEST_URI`, `WEB_PUSH_ENABLED`, `VAPID_*` placeholders only.
- [x] `.gitignore` excludes `.env`, `node_modules/`, `dist/`, and logs (`git ls-files` verified clean).
- [x] `render.yaml` & `client/vercel.json` preserve SPA rewrites, PWA headers (`/sw.js`, `/manifest.webmanifest`), and `/api/v1/health` check.
- [x] `noStorePrivate` (`Cache-Control: no-store`) enforced on `/auth`, `/fees`, `/users`, `/digital-ids`, `/certificates`, `/push`, `/notifications`, `/reports`, `/dashboard`, `/ai`.
- [x] Graceful `SIGINT` / `SIGTERM` shutdown closes HTTP server & MongoDB connection cleanly.
- [ ] **Pending User Approval:** Execute `cleanupTestArtifacts.js` (after `mongodump` backup) to remove 4 synthetic depts & 4 QA users.
- [ ] **Pending User Approval:** Rotate MongoDB, JWT, VAPID, and demo admin credentials manually in Atlas & Render.
- [ ] **Pending User Approval:** Push local commit to `origin/main` to deploy Phase 20B + Phase 21 to Render & Vercel.
