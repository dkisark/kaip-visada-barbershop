// Svetainių Kalvis — contact form backend.
//
// One callable function, called from js/script.js via the Firebase SDK
// (never a plain fetch to a public URL — the SDK handles origin plumbing
// automatically):
//
//   sendContactMessage(name, email, message, honeypot)
//
// Doing this server-side (instead of calling EmailJS straight from the
// browser) makes two things possible:
//   1. A real per-IP rate limit (checkRateLimit below) — the browser can't
//      enforce this on itself.
//   2. Using EmailJS's *private* key instead of its public key. The public
//      key is safe to ship in the browser, but the private key is a real
//      credential and belongs only here, set via
//      `firebase functions:secrets:set` (see BOOKING-SETUP.md-style docs).
//
// No submitted data (name, email, message) is ever written to a database —
// it only ever passes through this function straight to EmailJS.

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const logger = require('firebase-functions/logger');

initializeApp();
const db = getFirestore();

const EMAILJS_SERVICE_ID = defineSecret('EMAILJS_SERVICE_ID');
const EMAILJS_TEMPLATE_ID = defineSecret('EMAILJS_TEMPLATE_ID');
const EMAILJS_PUBLIC_KEY = defineSecret('EMAILJS_PUBLIC_KEY');
const EMAILJS_PRIVATE_KEY = defineSecret('EMAILJS_PRIVATE_KEY');
const EMAILJS_SECRETS = [EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY];

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_REQUESTS_PER_WINDOW = 5;

const isValidEmail = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

// A blunt but effective per-IP, per-hour counter — enough to make spamming
// the form pointless without any extra infrastructure.
async function checkRateLimit(ip) {
  const bucket = Math.floor(Date.now() / RATE_LIMIT_WINDOW_MS);
  const ref = db.collection('contactRateLimits').doc(`${ip}_${bucket}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const count = snap.exists ? snap.data().count : 0;
    if (count >= MAX_REQUESTS_PER_WINDOW) {
      throw new HttpsError('resource-exhausted', 'Per daug bandymų per trumpą laiką. Pabandykite vėliau arba parašykite el. paštu.');
    }
    tx.set(ref, { count: count + 1 }, { merge: true });
  });
}

async function sendEmail(params) {
  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: EMAILJS_SERVICE_ID.value(),
      template_id: EMAILJS_TEMPLATE_ID.value(),
      user_id: EMAILJS_PUBLIC_KEY.value(),
      accessToken: EMAILJS_PRIVATE_KEY.value(),
      template_params: params
    })
  });
  if (!res.ok) throw new Error(`EmailJS ${res.status}: ${await res.text()}`);
}

exports.sendContactMessage = onCall({ secrets: EMAILJS_SECRETS }, async (request) => {
  const ip = request.rawRequest.ip || 'unknown';
  const data = request.data || {};

  // Honeypot: a real visitor never fills this. Return a fake success so a
  // bot's script doesn't learn anything from the response shape.
  if (data.honeypot) {
    logger.warn('Honeypot triggered on sendContactMessage', { ip });
    return { ok: true };
  }

  await checkRateLimit(ip);

  const name = String(data.name || '').trim().slice(0, 80);
  const email = String(data.email || '').trim().slice(0, 120);
  const message = String(data.message || '').trim().slice(0, 2000);

  if (!name || !email || !message) {
    throw new HttpsError('invalid-argument', 'Užpildykite visus laukus.');
  }
  if (!isValidEmail(email)) {
    throw new HttpsError('invalid-argument', 'Patikrinkite el. pašto adresą.');
  }
  if (/[<>]/.test(name) || /[<>]/.test(message)) {
    throw new HttpsError('invalid-argument', 'Neleistini simboliai.');
  }

  await sendEmail({ name, email, message });

  logger.info('Contact message sent', { ip });
  return { ok: true };
});
