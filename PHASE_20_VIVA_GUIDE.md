# SMART CAMPUS — PHASE 20 VIVA GUIDE (PWA & WEB PUSH)

## Architecture Overview
```
[Browser / Installed PWA] <──(HTTPS / Static Cache)── [Vercel + sw.js]
        │                                                    │
        ├── Foreground: Socket.IO ◄───────┐                  │ push event
        │                                 │                  ▼
        └── Background: PushManager ◄── [Push Service (FCM/APNs/Mozilla)]
                                                  ▲
                                                  │ VAPID-signed Web Push
[Render Express API] ──► notificationService ──► pushService ──► PushDelivery (MongoDB)
```

## Key Concepts Explained
1. **Progressive Web App (PWA) vs Native Android App:** A PWA uses open web standards (`manifest.webmanifest`, HTTPS, Service Worker) to provide installability, standalone windows, and background push without an APK, Play Store account, or separate Kotlin/Swift codebase.
2. **Web App Manifest (`manifest.webmanifest`):** JSON metadata defining `name`, `short_name`, `id`, `start_url`, `display: "standalone"`, `theme_color`, `background_color`, PNG icons (`192x192`, `512x512`, `maskable`), and app shortcuts.
3. **Service Worker (`sw.js`):** Background browser script handling static asset precaching, offline fallback (`offline.html`), controlled `SKIP_WAITING` updates, `push` events, and `notificationclick` navigation. Strictly network-only for `/api/*` and authenticated requests.
4. **Web Push Protocol & VAPID:** Standards-based push using Voluntary Application Server Identification (ECDSA P-256 public/private key pair) so push services (FCM, Mozilla, Apple) authenticate our backend without Firebase or paid gateways.
5. **Foreground Socket.IO vs Background Web Push:** Socket.IO delivers instant rich updates when the portal tab is open (`isUserConnected(userId)`). When disconnected/backgrounded, `pushService` sends a minimal, privacy-preserving Web Push notification.
6. **Security & Privacy:** SSRF protection on push endpoints (`https:` public hosts only), encrypted `p256dh`/`auth` keys stripped from API responses, shared-device subscription takeover revocation, logout endpoint unsubscription, and strict same-origin `/portal*` URL validation in `sw.js`.
