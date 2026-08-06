## Frontend Security

| | Security Measure | Description | Status |
|---|-----------------|-------------|--------|
| ☑ | Use HTTPS everywhere | Prevents basic eavesdropping and man-in-the-middle attacks | Guaranteed by EmailJS (HTTPS-only) and by any real static host (Netlify/Vercel/GitHub Pages all serve HTTPS by default). Nothing to configure — just don't self-host over plain HTTP. |
| ☑ | Input validation and sanitization | Prevents XSS attacks by validating all user inputs | The booking form checks name/note for `<`/`>` and length limits before sending anything ([booking.js](booking.js)); `service` only ever comes from a fixed dropdown, never free text. A Content-Security-Policy (`<meta>` in [index.html](index.html)) blocks any script that isn't from this site or a small allowlist (Google's reCAPTCHA/Maps scripts, EmailJS), as a second layer. |
| ☑ | Don't store sensitive data in the browser | No secrets in localStorage or client-side code | The only thing this site keeps in `localStorage` is a single timestamp (`kv_change_request_last`, [booking.js](booking.js)) marking when this browser last sent a "move my time" request — no name, phone, or note is ever written to it. Everything a customer types is sent and forgotten; nothing personal persists in the browser afterward. |
| N/A | CSRF protection | Implement anti-CSRF tokens for forms and state-changing requests | See "A note on CSRF" below — there's no login, no session cookie, and no server of this site's own for a forged request to act against. The one real state-changing action (sending an email) is scoped entirely to your own EmailJS account credentials, not to anything a forged request could hijack. |
| ☑ | Never expose API keys in frontend | API credentials should always remain server-side | Audited — no actual secret exists anywhere in the frontend code. Firebase's `firebaseConfig` (in [firebase-config.js](firebase-config.js)) is explicitly designed by Google to ship inside client-side apps (see note below) — it identifies your project, it isn't a credential that grants access on its own. The one *real* credential in this project — EmailJS's Private Key — lives only in [functions/index.js](functions/index.js), stored via `firebase functions:secrets:set` (see BOOKING-SETUP.md Part 4), and is never sent to the browser. |

## Backend Security

*(No login/user accounts anywhere. There's a real backend now, though: a small Firebase Cloud Function ([functions/index.js](functions/index.js)) that every booking, cancellation, and change request goes through — see [BOOKING-SETUP.md](BOOKING-SETUP.md). The frontend can still read Firestore's `slots` collection directly for availability, but writing to it, and sending email, only happens server-side.)*

| | Security Measure | Description | Status |
|---|-----------------|-------------|--------|
| N/A | Authentication fundamentals | Use established libraries, proper password storage (hashing+salting) | There is no login anywhere on this site — no admin panel, no customer account, no password this code ever touches. Nothing to secure because nothing authenticates. |
| ☑ | Authorization checks | Always verify permissions before performing actions | [firestore.rules](firestore.rules) denies all client writes outright (`allow write: if false`) — only the Cloud Functions, running with the Admin SDK, can create or delete a slot. This closed the one real gap from the earlier version, where anyone who knew a cancellation code could delete a slot directly from the browser. |
| ☑ | API endpoint protection | Implement proper authentication for every API endpoint | `createBooking`, `cancelBooking`, and `requestChange` ([functions/index.js](functions/index.js)) are Firebase callable functions, invoked only through the Firebase SDK (not a bare public URL) — each one validates its input server-side and enforces a per-IP rate limit before doing anything. `createBooking` and `requestChange` also verify a Google reCAPTCHA v2 token server-side (`verifyRecaptcha`) before touching Firestore or EmailJS — the client-side checkbox alone would be trivial to bypass with a direct call. EmailJS's send now happens server-side too, authenticated with a Private Key that never reaches the browser. |
| ☑ | Rate limiting | Implement on all API endpoints, especially authentication-related ones | Real, server-enforced now: each of the three functions caps a given IP address to a fixed number of requests per hour (`MAX_BOOKING_REQUESTS_PER_WINDOW` / `MAX_CANCEL_REQUESTS_PER_WINDOW`, [functions/index.js](functions/index.js)), tracked via a Firestore transaction so it can't be raced. `checkRateLimit` runs before `verifyRecaptcha` in both functions that use it, so a script spamming garbage tokens still gets capped rather than hammering Google's siteverify endpoint indefinitely. Replaces the earlier "no true throttle, just EmailJS's monthly cap" state. |
| N/A | SQL injection prevention | Use parameterized queries or ORMs, never raw SQL with user input | No SQL database. Firestore queries (both the frontend's availability read and the backend's writes) use the SDK's typed `where()` filters, not string-built queries, so there's no injection surface even in principle. |
| ☑ | Basic security headers | Implement X-Frame-Options, X-Content-Type-Options, and HSTS | CSP is set via `<meta>` in [index.html](index.html). The headers that *can't* be delivered via `<meta>` (X-Frame-Options, HSTS, Referrer-Policy, frame-ancestors) are in [_headers](_headers) — applies automatically on Netlify; replicate the same list in your host's config if you deploy elsewhere. |
| N/A | DDoS protection | Use a CDN or cloud service with built-in DDoS mitigation | Inherited from whatever you host on — static hosts like Netlify/Vercel/Cloudflare Pages front everything with a CDN by default. Nothing to add in the code. |

## Practical Security Habits

| | Security Measure | Description | Status |
|---|-----------------|-------------|--------|
| ☐ | Keep dependencies updated | Most vulnerabilities come from outdated libraries | Frontend: no build step, so the Firebase SDK is pinned to a version in the `gstatic.com` import URLs in [booking.js](booking.js) — bump the version number by hand periodically. Backend: `functions/package.json` uses caret ranges (`^12.6.0` etc.) for `firebase-admin`/`firebase-functions` — run `npm outdated` / `npm update` inside `functions/` occasionally, then redeploy. |
| ☑ | Proper error handling | Don't expose sensitive details in error messages | Every `catch` block (frontend and backend) shows a plain, generic Lithuanian message to the visitor. The backend's `HttpsError` messages are written to be shown as-is (no internal details), and real errors are logged server-side via `firebase-functions/logger` instead — see "Checking on errors" in [BOOKING-SETUP.md](BOOKING-SETUP.md). |
| N/A | Secure cookies | Set HttpOnly, Secure and SameSite attributes | No cookies are set anywhere in this app. |
| N/A | File upload security | Validate file types, sizes, and scan for malicious content | There's no file upload feature anywhere on this site. |
| ☑ | Rate limiting | Implement on all API endpoints, especially authentication-related ones | Real, server-enforced — see the Backend Security table above. Each of the three Cloud Functions caps a given IP to a fixed number of requests per hour via a Firestore-transaction counter, on top of the existing honeypot fields and EmailJS's own 200/month cap. |
| ☑ | Monitoring / logging | Be able to notice and diagnose errors in production | Every backend error (a failed EmailJS send, an unexpected exception) is logged via `firebase-functions/logger`, viewable at console.firebase.google.com → Functions → Logs, or `firebase functions:log`. This is what the earlier "how would I even know if something broke" conversation resolved to — no separate service (e.g. Sentry) needed for a site this size. |

---

### A note on CSRF, and on "API keys in the frontend"

Two of the items above don't translate literally from a traditional
cookie-and-server app to this one, so here's the honest reasoning instead of
a token that would just be theater:

**CSRF tokens** exist to stop a malicious site from tricking your browser
into submitting a form to a site you're *logged into via a cookie* — the
browser attaches that cookie automatically, and the token proves the request
really came from your own page. This site has no login and no cookies, so
there's no session for a forged request to ride along on. The backend calls
(`createBooking`, `cancelBooking`, `requestChange`) are anonymous, rate-limited,
input-validated Cloud Functions — the worst a forged request can do is submit
one more booking request, which is exactly what the rate limit and honeypot
fields already guard against.

**"Never expose API keys"** is true and now followed literally, not just in
spirit: the one real credential in this project, EmailJS's Private Key, lives
only in Cloud Functions secrets ([functions/index.js](functions/index.js)),
set via `firebase functions:secrets:set` and never sent to the browser.
Firebase's `firebaseConfig` values that *do* ship in the frontend
([firebase-config.js](firebase-config.js)) are explicitly designed by Google
to be public — they identify which project to talk to, not a credential that
grants access on their own. Actual access control lives in
[firestore.rules](firestore.rules) (deny all client writes) and inside the
Cloud Functions themselves.

---

A special thanks to [Ted](https://x.com/tnm/status/1903507404840747198) for the [inspiration](https://gist.github.com/tnm/713276279392a2edb4ff7ff5f1efe43c).
