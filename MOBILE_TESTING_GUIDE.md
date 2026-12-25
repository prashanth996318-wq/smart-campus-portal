# SMART CAMPUS — MOBILE & PHYSICAL DEVICE TESTING GUIDE

## 1. Responsive Viewports Verified in Automated Chrome QA
- **360×800 / 390×844 / 430×932 (Mobile):** No horizontal overflow outside intentionally scrollable tables.
- **768×1024 (Tablet) & 1440×900 (Desktop):** Responsive sidebar, header, Notification Centre, QR scanner, Digital ID, Certificates, Campus AI Assistant, and Reports verified.

## 2. Physical Smartphone Testing Checklist (Post-Deployment)
1. **Install PWA on Android Chrome:**
   - Open `https://smart-campus-portal-steel.vercel.app` over HTTPS.
   - Sign in → **My Profile** → tap **Install Smart Campus** (or Chrome menu → **Install app**).
   - Confirm the home screen icon launches in standalone mode without browser URL bars.
2. **Install PWA on iPhone Safari (iOS 16.4+):**
   - Open the site in Safari → tap **Share** → **Add to Home Screen**.
   - Launch from the Home Screen icon before enabling push.
3. **Background Web Push Test:**
   - Open **My Profile → Push Notifications & Devices** → tap **Enable Push Notifications** → allow OS permission.
   - Tap **Send Test Notification** and verify notification arrival.
   - Close/background the app, have Faculty mark attendance for that Student, and verify the privacy-safe push alert arrives on the lock screen (`"Your attendance has been updated. Open Smart Campus to view details."`).
4. **Shared-Device Logout Test:**
   - Log out from Student A → log in as Student B on the same phone → confirm Student A's device subscription is revoked and Student A's notifications no longer arrive.
