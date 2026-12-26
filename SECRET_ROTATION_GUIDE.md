# SMART CAMPUS — SECRET ROTATION GUIDE (PHASE 21)

> **Important:** Do not print, commit, or share actual secrets. Rotate credentials manually in Atlas, Render, and Vercel.

## 1. MongoDB Atlas Database Password
1. In **MongoDB Atlas → Database Access**, edit the database user and generate a new strong password.
2. Update `MONGODB_URI` in **Render → Environment** and local `server/.env`.
3. Restart Render service and verify `/api/v1/health` reports `"database": "connected"`.

## 2. JWT Access & Refresh Secrets
1. Generate two independent 64+ character random strings (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
2. Update `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` in **Render → Environment**.
3. **Impact:** All currently signed access and refresh tokens become invalid immediately; existing users must sign in again.

## 3. VAPID Keys (Web Push)
1. Run locally: `cd server && node scripts/generateVapidKeys.js`
2. Update `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in **Render → Environment** and redeploy.
3. **Impact:** Existing browser `PushSubscription`s bound to the old public key will stop receiving pushes; users open **My Profile → Push Notifications & Devices**, click **Disable**, and click **Enable** to re-register.

## 4. Admin & Demo Account Passwords
Sign in as Admin → **My Profile → Change Password** (and update any demo account passwords via **Users & Roles** or password reset) before public demonstration.
