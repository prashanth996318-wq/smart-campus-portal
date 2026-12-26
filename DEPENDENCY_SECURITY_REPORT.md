# SMART CAMPUS — DEPENDENCY SECURITY REPORT (PHASE 21B)

Audit performed using `npm audit --omit=dev --json` on both `server/` and `client/`.

## 1. Server Production Advisories (`3` total: `1` high, `2` critical)
1. **`mongodb` (`3.3.3 - 7.9.0-dev`, transitive via `mongoose`):**
   - `GHSA-qmhq-mh7j-xr7c` (Critical, `<7.8.0`): MongoDB Node.js driver SRV validation can redirect traffic outside the expected domain. *Status:* Unresolved without breaking upgrade to `mongoose@9.13.6` (`isSemVerMajor: true`).
   - `GHSA-77w5-j825-v4qm` (High, `>=6.11.0 <6.22.0`): Timeout can expose other users' database replies. *Status:* Unresolved without major upgrade.
   - `GHSA-c5cf-gf4q-92vj` (Moderate, `>=6.7.0 <7.9.0`): OIDC `ENVIRONMENT` confusion. *App usage:* Not used (application uses SCRAM-SHA-256 credentials, not OIDC).
2. **`zod` (`<4.6.6`, direct dependency):**
   - `GHSA-mrhx-c7xc-m3w5` (High, `<4.6.6`): Memory exhaustion validating oversized constrained collections. *Status:* Unresolved without breaking upgrade to `zod@4.6.7` (`isSemVerMajor: true`). Mitigated partially by `express.json({ limit: '1mb' })` and schema array bounds, not eliminated at library level.

## 2. Client Production Advisories (`2` total: `1` moderate, `1` high)
1. **`react-router` / `react-router-dom` (`6.0.0 - 7.18.2`, direct dependency):**
   - `GHSA-wrjc-x8rr-h8h6` (Moderate, `<7.18.0`): Open redirect via backslash in `<Link>`/`useNavigate`.
   - `GHSA-337j-9hxr-rhxg` (Moderate, `<7.18.0`): Constructor injection in SSR Hydration `deserializeErrors()`. *App usage:* Not used (SPA-only, no SSR).
   - `GHSA-7m2v-44vx-v55w` (Moderate, `<7.18.3`): Open redirect via tab character in `redirect()`. *App usage:* Not used.
   - `GHSA-x8j4-g9rr-8j87` (High, `<7.18.3`): Polynomial ReDoS in `matchPath`/`matchRoutes` trailing-slash handling. *Status:* Requires `react-router-dom@7.18.8` (`isSemVerMajor: true`).

## 3. Upgrade Policy & Next Step
We intentionally did **not** run `npm audit fix --force` on `main` to avoid breaking Mongoose 8 / Zod 3 / React Router 6 APIs right before release. When ready, test `mongoose@9.13.6`, `zod@4.6.7`, and `react-router-dom@7.18.8` in an isolated upgrade branch (`git checkout -b chore/major-security-upgrades`) before merging.
