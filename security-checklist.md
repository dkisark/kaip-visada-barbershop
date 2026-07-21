## Frontend Security

| | Security Measure | Description | Status |
|---|-----------------|-------------|--------|
| ☑ | Use HTTPS everywhere | Prevents basic eavesdropping and man-in-the-middle attacks | Guaranteed by EmailJS (HTTPS-only) and by any real static host (Netlify/Vercel/GitHub Pages all serve HTTPS by default). Nothing to configure — just don't self-host over plain HTTP. |
| ☑ | Input validation and sanitization | Prevents XSS attacks by validating all user inputs | The booking form checks name/note for `<`/`>` and length limits before sending anything ([booking.js](booking.js)); `service` only ever comes from a fixed dropdown, never free text. A Content-Security-Policy (`<meta>` in [index.html](index.html)) blocks any script that isn't from this site or EmailJS's CDN, as a second layer. |
| ☑ | Don't store sensitive data in the browser | No secrets in localStorage or client-side code | The only thing this site keeps in `localStorage` is a single timestamp (`kv_change_request_last`, [booking.js](booking.js)) marking when this browser last sent a "move my time" request — no name, phone, or note is ever written to it. Everything a customer types is sent and forgotten; nothing personal persists in the browser afterward. |
| N/A | CSRF protection | Implement anti-CSRF tokens for forms and state-changing requests | See "A note on CSRF" below — there's no login, no session cookie, and no server of this site's own for a forged request to act against. The one real state-changing action (sending an email) is scoped entirely to your own EmailJS account credentials, not to anything a forged request could hijack. |
| ☑ | Never expose API keys in frontend | API credentials should always remain server-side | Audited — no actual secret (private key, SMTP password, service-account credential) exists anywhere in this codebase. EmailJS's "Public Key" and Firebase's `firebaseConfig` (in [firebase-config.js](firebase-config.js)) are both explicitly designed by their providers to ship inside client-side apps (see note below) — they identify your accounts, they aren't credentials that grant access on their own. Firestore's actual access control lives in its security rules (published from the Firebase console), the same way EmailJS's lives in its template's "To email" setting. |

## Backend Security

*(There is no server or login here. The site is static files plus two third-party services: EmailJS to relay an email, and Firestore to track which hours are taken — see [BOOKING-SETUP.md](BOOKING-SETUP.md). Firestore is a real shared database, but it's scoped to hold nothing but `{ date, hour, status, code }` — never a name, phone number, or note.)*

| | Security Measure | Description | Status |
|---|-----------------|-------------|--------|
| N/A | Authentication fundamentals | Use established libraries, proper password storage (hashing+salting) | There is no login anywhere on this site — no admin panel, no customer account, no password this code ever touches. Nothing to secure because nothing authenticates. |
| N/A | Authorization checks | Always verify permissions before performing actions | The Firestore rules in [BOOKING-SETUP.md](BOOKING-SETUP.md) (public read, shape-validated create, no update, open delete) are the closest thing to a permission model here — see the note below on why "open delete" is an accepted trade-off for this specific, PII-free collection. |
| ☑ | API endpoint protection | Implement proper authentication for every API endpoint | EmailJS's send endpoint is gated by your account's own service/template IDs. Firestore access is gated by the security rules published from the Firebase console (not by this codebase) — reads and shape-checked writes are public by design (needed for the picker to work for anonymous visitors), but the rules reject any write that doesn't match the exact `slots` document shape. |
| N/A | SQL injection prevention | Use parameterized queries or ORMs, never raw SQL with user input | No SQL database. Firestore queries in [booking.js](booking.js) use the SDK's typed `where()` filters, not string-built queries, so there's no injection surface even in principle. |
| ☑ | Basic security headers | Implement X-Frame-Options, X-Content-Type-Options, and HSTS | CSP is set via `<meta>` in [index.html](index.html). The headers that *can't* be delivered via `<meta>` (X-Frame-Options, HSTS, Referrer-Policy, frame-ancestors) are in [_headers](_headers) — applies automatically on Netlify; replicate the same list in your host's config if you deploy elsewhere. |
| N/A | DDoS protection | Use a CDN or cloud service with built-in DDoS mitigation | Inherited from whatever you host on — static hosts like Netlify/Vercel/Cloudflare Pages front everything with a CDN by default. Nothing to add in the code. |

## Practical Security Habits

| | Security Measure | Description | Status |
|---|-----------------|-------------|--------|
| ☐ | Keep dependencies updated | Most vulnerabilities come from outdated libraries | EmailJS is loaded pinned to a specific version (`@emailjs/browser@4`) from its CDN. There's no package manager here to run an automated audit — periodically check emailjs.com's release notes and bump the version number in [index.html](index.html) by hand. |
| ☑ | Proper error handling | Don't expose sensitive details in error messages | Every `catch` block shows a plain, generic Lithuanian message to the visitor and only logs the real error to the browser console for debugging — no stack traces or internal details are ever shown on-page. |
| N/A | Secure cookies | Set HttpOnly, Secure and SameSite attributes | No cookies are set anywhere in this app. |
| N/A | File upload security | Validate file types, sizes, and scan for malicious content | There's no file upload feature anywhere on this site. |
| ☐ | Rate limiting | Implement on all API endpoints, especially authentication-related ones | There's no server here to rate-limit on. The honeypot field on the booking form ([booking.js](booking.js)) filters out basic bots; EmailJS's own free-tier cap (200 emails/month) is a hard ceiling on how much spam could ever land in your inbox even if that were bypassed. If spam becomes a real problem, EmailJS supports adding a reCAPTCHA challenge to the form later — not built now, in the interest of keeping setup to one account. |

---

### A note on CSRF, and on "API keys in the frontend"

Two of the items above don't translate literally from a traditional
cookie-and-server app to this one, so here's the honest reasoning instead of
a token that would just be theater:

**CSRF tokens** exist to stop a malicious site from tricking your browser
into submitting a form to a site you're *logged into via a cookie* — the
browser attaches that cookie automatically, and the token proves the request
really came from your own page. This site has no login, no cookies, and no
server of its own at all — the booking form's only action is calling
EmailJS directly from the visitor's own browser, authorized by your EmailJS
account's public key, the same way any visitor's browser would. There's no
session or elevated privilege for a forged request to exploit, because
nothing on this site is ever privileged in the first place.

**"Never expose API keys"** is true and already followed for any *real*
secret — there isn't one in this codebase. EmailJS's "Public Key" is
explicitly designed by EmailJS to ship inside client-side apps; it
identifies *your* account so requests land in the right place, it isn't a
credential that grants someone access to your inbox or lets them read your
past requests. Actual delivery control comes from your EmailJS template's
"To email" setting, which only you can change from your own EmailJS
dashboard login.

---

A special thanks to [Ted](https://x.com/tnm/status/1903507404840747198) for the [inspiration](https://gist.github.com/tnm/713276279392a2edb4ff7ff5f1efe43c).
