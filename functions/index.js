// Kaip Visada Barbershop — booking backend.
//
// Two callable functions, called from booking.js via the Firebase SDK
// (never a plain fetch to a public URL — the SDK handles origin/App Check
// plumbing automatically):
//
//   createBooking(date, hour, name, phone, service, note, honeypot)
//   cancelBooking(code)
//
// Everything that used to happen in the browser (writing the `slots`
// Firestore doc, calling EmailJS) now happens here instead, which is what
// makes two things possible that a static site alone can't do:
//   1. A real per-IP rate limit (checkRateLimit below) — the frontend can't
//      enforce this on itself, since a visitor's own browser is exactly
//      what you don't trust to police itself.
//   2. Using EmailJS's *private* key instead of its public key. The public
//      key was always safe to ship in the browser (see BOOKING-SETUP.md),
//      but the private key is a real
//      credential and belongs only here, set via `firebase functions:secrets:set`
//      — see BOOKING-SETUP.md Part 4.
//
// Firestore's security rules (BOOKING-SETUP.md Part 3) now deny all client
// writes to `slots` — only this server code, running with the Admin SDK,
// can create or delete a slot. Reads stay public (the picker needs to see
// which hours are taken), and still contain nothing but
// { date, hour, status, code } — no name, phone, or note ever touches the
// database, same as before.

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const logger = require('firebase-functions/logger');

initializeApp();
const db = getFirestore();

const EMAILJS_SERVICE_ID = defineSecret('EMAILJS_SERVICE_ID');
const EMAILJS_TEMPLATE_ID = defineSecret('EMAILJS_TEMPLATE_ID');
const EMAILJS_PUBLIC_KEY = defineSecret('EMAILJS_PUBLIC_KEY');
const EMAILJS_PRIVATE_KEY = defineSecret('EMAILJS_PRIVATE_KEY');
const RECAPTCHA_SECRET_KEY = defineSecret('RECAPTCHA_SECRET_KEY');
const EMAILJS_SECRETS = [EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY];
const ALL_SECRETS = [...EMAILJS_SECRETS, RECAPTCHA_SECRET_KEY];

// The client-side checkbox alone proves nothing — a script can call this
// function directly without ever loading reCAPTCHA. This is the real check:
// ask Google whether the token the client sent was actually issued for a
// human solving the widget for *this* site.
async function verifyRecaptcha(token, ip) {
  if (!token || typeof token !== 'string') {
    throw new HttpsError('invalid-argument', 'Patvirtink, kad esi žmogus (varnelė virš mygtuko).');
  }
  const res = await fetch('https://www.google.com/recaptcha/api/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ secret: RECAPTCHA_SECRET_KEY.value(), response: token, remoteip: ip })
  });
  const result = await res.json();
  if (!result.success) {
    logger.warn('reCAPTCHA verification failed', { ip, errors: result['error-codes'] });
    throw new HttpsError('invalid-argument', 'Nepavyko patvirtinti, kad esi žmogus. Bandyk dar kartą.');
  }
}

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_BOOKING_REQUESTS_PER_WINDOW = 8;
const MAX_CANCEL_REQUESTS_PER_WINDOW = 5;

const CANCEL_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I ambiguity
function makeCancelCode() {
  let out = '';
  for (let i = 0; i < 6; i++) out += CANCEL_CODE_CHARS[Math.floor(Math.random() * CANCEL_CODE_CHARS.length)];
  return out;
}

const isValidDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isValidHHMM = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

// A blunt but effective per-IP, per-hour counter. Deliberately simple —
// this doesn't need to be exact under heavy concurrency, it just needs to
// make spamming the form pointless, which a Firestore transaction achieves
// without any extra infrastructure (no Redis, no separate rate-limit
// service).
async function checkRateLimit(kind, ip, max) {
  const bucket = Math.floor(Date.now() / RATE_LIMIT_WINDOW_MS);
  const ref = db.collection('rateLimits').doc(`${kind}_${ip}_${bucket}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const count = snap.exists ? snap.data().count : 0;
    if (count >= max) {
      throw new HttpsError('resource-exhausted', 'Per daug bandymų per trumpą laiką. Palauk valandą arba paskambink +370 666 51073.');
    }
    tx.set(ref, { count: count + 1 }, { merge: true });
  });
}

async function sendEmail({ params }) {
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

exports.createBooking = onCall({ secrets: ALL_SECRETS }, async (request) => {
  const ip = request.rawRequest.ip || 'unknown';
  const data = request.data || {};

  // Honeypot: a real visitor never fills this. Return a fake success
  // instead of an error so a bot's script doesn't learn anything from the
  // response shape.
  if (data.honeypot) {
    logger.warn('Honeypot triggered on createBooking', { ip });
    return { ok: true, code: null };
  }

  await checkRateLimit('booking', ip, MAX_BOOKING_REQUESTS_PER_WINDOW);
  await verifyRecaptcha(data.recaptchaToken, ip);

  if (!isValidDate(data.date) || !isValidHHMM(data.hour)) {
    throw new HttpsError('invalid-argument', 'Neteisinga data arba laikas.');
  }
  const name = String(data.name || '').trim().slice(0, 60);
  const phone = String(data.phone || '').trim().slice(0, 25);
  const note = String(data.note || '').trim().slice(0, 300);
  const service = String(data.service || '').trim().slice(0, 60);

  if (!name || !phone) throw new HttpsError('invalid-argument', 'Užpildyk vardą ir telefoną.');
  if (/[<>]/.test(name) || /[<>]/.test(note)) throw new HttpsError('invalid-argument', 'Neleistini simboliai vardo arba pastabos lauke.');
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 8 || phoneDigits.length > 15) throw new HttpsError('invalid-argument', 'Patikrink telefono numerį.');

  const slotsRef = db.collection('slots');
  const code = makeCancelCode();

  await db.runTransaction(async (tx) => {
    const existing = await tx.get(
      slotsRef.where('date', '==', data.date).where('hour', '==', data.hour).where('status', '==', 'active')
    );
    if (!existing.empty) {
      throw new HttpsError('already-exists', 'Šis laikas ką tik buvo užimtas. Pasirink kitą.');
    }
    tx.set(slotsRef.doc(), { date: data.date, hour: data.hour, status: 'active', code, createdAt: FieldValue.serverTimestamp() });
  });

  try {
    await sendEmail({
      params: {
        action: 'Nauja užklausa',
        client_name: name,
        client_phone: phone,
        service: service || '—',
        date: data.date,
        time: data.hour,
        note: note || '—',
        extra_info: `Atšaukimo kodas: ${code}`
      }
    });
  } catch (err) {
    // The reservation itself already succeeded — don't fail the whole
    // request over a flaky email send. Logged so it's visible in Cloud
    // Logging / the Firebase console if it ever needs chasing down.
    logger.error('EmailJS send failed for booking', { error: String(err), date: data.date, hour: data.hour });
  }

  logger.info('Booking created', { date: data.date, hour: data.hour, ip });
  return { ok: true, code };
});

exports.requestChange = onCall({ secrets: ALL_SECRETS }, async (request) => {
  const ip = request.rawRequest.ip || 'unknown';
  const data = request.data || {};

  if (data.honeypot) {
    logger.warn('Honeypot triggered on requestChange', { ip });
    return { ok: true };
  }

  await checkRateLimit('change', ip, MAX_BOOKING_REQUESTS_PER_WINDOW);
  await verifyRecaptcha(data.recaptchaToken, ip);

  if (!isValidDate(data.date) || !isValidHHMM(data.hour)) {
    throw new HttpsError('invalid-argument', 'Neteisinga data arba laikas.');
  }
  const name = String(data.name || '').trim().slice(0, 60);
  const phone = String(data.phone || '').trim().slice(0, 25);
  const note = String(data.note || '').trim().slice(0, 300);
  const previous = String(data.previous || '').trim().slice(0, 80);

  if (!name || !phone) throw new HttpsError('invalid-argument', 'Užpildyk vardą ir telefoną.');
  if (/[<>]/.test(name) || /[<>]/.test(note) || /[<>]/.test(previous)) {
    throw new HttpsError('invalid-argument', 'Neleistini simboliai.');
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 8 || phoneDigits.length > 15) throw new HttpsError('invalid-argument', 'Patikrink telefono numerį.');

  await sendEmail({
    params: {
      action: 'Prašymas pakeisti laiką',
      client_name: name,
      client_phone: phone,
      service: '—',
      date: data.date,
      time: data.hour,
      note: note || '—',
      extra_info: previous ? `Ankstesnis laikas (kliento nurodytas): ${previous}` : 'Ankstesnis laikas nenurodytas.'
    }
  });

  logger.info('Change request sent', { date: data.date, hour: data.hour, ip });
  return { ok: true };
});

exports.cancelBooking = onCall({ secrets: EMAILJS_SECRETS }, async (request) => {
  const ip = request.rawRequest.ip || 'unknown';
  await checkRateLimit('cancel', ip, MAX_CANCEL_REQUESTS_PER_WINDOW);

  const rawCode = (request.data || {}).code;
  if (typeof rawCode !== 'string' || !rawCode.trim()) {
    throw new HttpsError('invalid-argument', 'Įvesk atšaukimo kodą.');
  }
  const code = rawCode.trim().toUpperCase().slice(0, 10);

  const slotsRef = db.collection('slots');
  let freed = null;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(slotsRef.where('code', '==', code).where('status', '==', 'active').limit(1));
    if (snap.empty) return;
    freed = snap.docs[0].data();
    tx.delete(snap.docs[0].ref);
  });

  if (!freed) throw new HttpsError('not-found', 'Tokio kodo nepavyko rasti.');

  try {
    await sendEmail({
      params: {
        action: 'Rezervacija atšaukta internetu',
        client_name: '—',
        client_phone: '—',
        service: '—',
        date: freed.date,
        time: freed.hour,
        note: '—',
        extra_info: `Atšaukimo kodas: ${code}`
      }
    });
  } catch (err) {
    logger.error('EmailJS send failed for cancellation', { error: String(err), code });
  }

  logger.info('Booking cancelled', { date: freed.date, hour: freed.hour, ip });
  return { ok: true, date: freed.date, hour: freed.hour };
});
