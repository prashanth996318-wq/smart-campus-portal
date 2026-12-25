# SMART CAMPUS — WEB PUSH SETUP GUIDE (VAPID & RENDER)

## 1. Generate VAPID Keys
Run the included developer script locally inside `server/`:
```powershell
cd server
node scripts/generateVapidKeys.js
```
This outputs:
- `WEB_PUSH_ENABLED=true`
- `VAPID_PUBLIC_KEY=<base64url public key>`
- `VAPID_PRIVATE_KEY=<base64url private key>`
- `VAPID_SUBJECT=mailto:admin@smartcampus.edu`

> **Never commit `VAPID_PRIVATE_KEY` or `.env` files to Git.**

## 2. Configure Render Environment Variables
1. Open your Render Web Service (`smart-campus-portal-1`) → **Environment**.
2. Add or update:
   - `WEB_PUSH_ENABLED=true`
   - `VAPID_PUBLIC_KEY=<your generated public key>`
   - `VAPID_PRIVATE_KEY=<your generated private key>`
   - `VAPID_SUBJECT=mailto:admin@smartcampus.edu`
3. Save and redeploy the Render service.

## 3. Behavior When Disabled
If `WEB_PUSH_ENABLED=false` or VAPID keys are omitted:
- The backend starts normally without crashing.
- Socket.IO real-time notifications and Notification Centre remain 100% operational.
- **My Profile → Push Notifications & Devices** displays an honest `Unavailable` status.

## 4. Render Free-Tier Delivery Note
Render free-tier instances sleep after inactivity. Pending `PushDelivery` retries are processed automatically whenever the backend wakes up (startup + 60-second interval), and no timed background delivery is guaranteed while the instance is asleep.
