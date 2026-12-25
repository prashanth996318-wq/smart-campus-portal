/**
 * Developer utility to generate a VAPID key pair for Web Push notifications.
 * Usage: node scripts/generateVapidKeys.js
 * Copy the output into server/.env or Render Environment Variables (never commit keys).
 */
const webpush = require('web-push');

const keys = webpush.generateVAPIDKeys();
console.log('WEB_PUSH_ENABLED=true');
console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log('VAPID_SUBJECT=mailto:admin@smartcampus.edu');
