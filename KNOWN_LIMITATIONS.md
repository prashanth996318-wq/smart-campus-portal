# SMART CAMPUS — KNOWN LIMITATIONS (PHASE 21)

1. **Render Free-Tier Cold Starts & Sleep:** Render free-tier web services sleep after ~15 minutes of inactivity. The first request after sleep incurs a ~30–45s cold start (mitigated by 45s Axios timeout). Background `PushDelivery` retry reconciliation runs only while the server is awake.
2. **Push Provider vs. Physical Device Receipt:** A `201` response from the push service confirms provider acceptance (FCM/APNs/Mozilla). Actual lock-screen delivery depends on device OS battery saver, Do Not Disturb, and network availability.
3. **iOS Safari PWA Push:** iOS 16.4+ requires installing the app via **Share → Add to Home Screen** and launching it in standalone mode before Web Push permission can be requested.
4. **Dependency Major Advisories:** `mongoose@9`, `zod@4`, and `react-router-dom@7` major upgrades are deferred to preserve stability; runtime mitigations (payload size limits, strict validation, NoSQL sanitization, client-only routing) are active.
5. **PDFKit Standard Font Currency:** Server-generated PDF reports format currency as `INR X,XXX.XX` so Linux/Windows containers without custom TTF fonts never render broken `₹` glyphs.
