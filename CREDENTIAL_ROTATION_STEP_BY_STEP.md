# SMART CAMPUS — STEP-BY-STEP CREDENTIAL ROTATION GUIDE (PHASE 21B)

Follow these steps in order. **Never print or commit secrets.**

## Step 1: Rotate MongoDB Atlas Database Password
1. Log in to **MongoDB Atlas** → **Security → Database Access**.
2. Click **Edit** on your application database user → **Edit Password** → **Autogenerate Secure Password** → **Update User**.
3. Open **Render Dashboard → smart-campus-portal-1 → Environment**.
4. Update `MONGODB_URI` with the new password (URL-encode special characters if any) and update local `server/.env`.

## Step 2: Rotate JWT Secrets (`JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`)
1. Generate two 64+ character random strings locally:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
2. Update `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` in **Render → Environment** (and local `server/.env`).
3. **User Impact:** All existing sessions will be invalidated immediately; all users must log in again.

## Step 3: Rotate VAPID Keys (Web Push)
1. Run locally:
   ```powershell
   cd server
   node scripts/generateVapidKeys.js
   ```
2. Update `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in **Render → Environment** (and local `server/.env`).
3. **User Impact:** Existing browser push subscriptions bound to the old public key will stop receiving background pushes until users open **My Profile → Push Notifications & Devices**, click **Disable**, and click **Enable**.

## Step 4: Deploy & Verify on Render
1. Click **Save Changes** in Render (triggers redeploy).
2. Open `https://smart-campus-portal-1-jxkc.onrender.com/api/v1/health` and confirm `"status": "healthy"` and `"database": "connected"`.

## Step 5: Rotate Admin & Demo Passwords
1. Sign in as Admin at `https://smart-campus-portal-steel.vercel.app/login`.
2. Go to **My Profile → Change Password** and set a new strong Admin password.
3. Update any previously shared demo Faculty/Student passwords via **Users & Roles** or password reset.
