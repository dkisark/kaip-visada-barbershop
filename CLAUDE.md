# CLAUDE.md — Repo standing instructions

This repo holds two independent static sites, each with its own Firebase
project and backend. Nothing is shared between them except conventions.

- **Root** (`/`) — Kaip Visada Barbershop (`kaip-visada-barbershop` Firebase
  project). Booking form + Firestore slot calendar + Cloud Functions.
- **`svetainiu-kalvis/`** — Svetainių Kalvis (`svetainiu-kalvis` Firebase
  project). Marketing site + contact form Cloud Function.

Both are plain HTML/CSS/JS with no build step, deployed to Firebase Hosting.
Treat them as separate deploys even when a rule below applies to both.

---

## 0. Pending manual setup — outstanding reminders

These are steps only the user can do (console clicks, DNS, billing) — **flag
them proactively** at the start of any session that touches either site,
don't wait to be asked, until each is checked off here.

- [x] **Blaze plan billing — confirmed on both projects** (2026-08-06).
  Root site was upgraded this session; Svetainių Kalvis already was.
- [ ] **Root site's `EMAILJS_SERVICE_ID` secret is still wrong.** Booking
  emails fail with "service ID not found" even though the value matches the
  EmailJS dashboard and account. Public Key, Private Key, and reCAPTCHA were
  all fixed this session (2026-08-06) — this is the one credential left.
  Re-run `firebase functions:secrets:set EMAILJS_SERVICE_ID --project
  kaip-visada-barbershop`, redeploy, then check
  `firebase functions:log --project kaip-visada-barbershop --only
  createBooking -n 5` to confirm.
- [ ] **A large batch of working, verified changes is sitting uncommitted**
  on `add-svetainiu-kalvis-site` — reCAPTCHA on all forms, cookie consent,
  the Svetainių Kalvis admin content-editor, the cancellation-code modal on
  the root site, and the caching/CSS fixes in
  [FIREBASE-DEPLOY-LESSONS.md](FIREBASE-DEPLOY-LESSONS.md). Nothing's been
  pushed to GitHub yet. Commit and push once the EmailJS fix above is
  confirmed working — don't let this branch keep growing unpushed.
- [ ] **Firestore backup schedule — discussed, not yet set up.** Neither
  project has automated Firestore backups. Firebase supports this natively
  (`firebase firestore:backups:schedules:create --recurrence DAILY
  --retention <Nd>`) — needs the user to pick a retention window (e.g. 1
  day vs. 7 days) before this gets turned on for both projects.
- [ ] **Root site — real domain not live yet.** `robots.txt`, `sitemap.xml`,
  the canonical link, and `og:url` all still use the placeholder
  `kaipvisada-barbershop.lt`. Once a real domain is chosen: Firebase Hosting
  → Add custom domain (follow its DNS TXT/A record instructions), then
  update every placeholder reference in one pass (§3 has the exact list).
- [ ] **Firebase Authorized Domains — unconfirmed for both projects.**
  Can't be checked from the repo (it's console-only state). Verify in
  Firebase console → Authentication → Settings → Authorized domains that
  each project's real domain (once live) is listed there, even with no
  login feature — some SDK flows still check this list.
- [ ] **GitHub Actions CI deploy — not set up for either project.** No
  `.github/` directory exists. Run `firebase init hosting:github`
  separately for each project's root when ready — confirm the
  production-deploy branch with the user first (§4).
- [ ] **Google Search Console — root site not verified yet** (can't be,
  until it has a real domain). Svetainių Kalvis already has a
  `google-site-verification` meta tag, but confirm the property is actually
  added and `sitemap.xml` submitted in Search Console itself — the meta tag
  alone doesn't confirm that step happened.

Check an item off (edit this file) once it's confirmed done — don't leave
it as a standing nag after it's resolved.

See [FIREBASE-DEPLOY-LESSONS.md](FIREBASE-DEPLOY-LESSONS.md) for the
specific mistakes made getting the root site's first real deploy working —
read it before touching Firebase/reCAPTCHA/EmailJS setup on any project.

---

## 1. Security rules

The actual audited checklists live in the repo, kept current, not duplicated
here — **read these before touching auth, Firestore rules, or a Cloud
Function**:

- [security-checklist.md](security-checklist.md) — root site, OWASP-style
  checklist reconciled against the real code.
- [VIBE-CODING-SECURITY-CHECKLIST.md](VIBE-CODING-SECURITY-CHECKLIST.md) —
  root site, the 10 vulnerability classes common in AI-assisted apps, each
  checked against what's actually here (IDOR, public DB, client-side price
  trust, missing rate limits, broken JWTs, bad rules, public storage
  listing, pre-login-reachable endpoints, SSRF, prompt injection).
- [svetainiu-kalvis/VIBE-CODING-SECURITY-CHECKLIST.md](svetainiu-kalvis/VIBE-CODING-SECURITY-CHECKLIST.md)
  — the Svetainių Kalvis equivalent (adapted, not copy-pasted — it doesn't
  share a backend with the root site).

**The load-bearing rules distilled from both, that apply to any change in
this repo:**

- Firestore rules deny all client writes by default (`allow write: if
  false`). Only Cloud Functions (Admin SDK) write. Never loosen this to make
  a feature easier — add a Cloud Function endpoint instead.
- Every Cloud Function enforces a per-**IP** rate limit via a Firestore
  transaction counter before doing anything that costs money or sends
  email. Any new callable function needs this from day one, not bolted on
  later.
- No real secret ever ships to the frontend. `firebaseConfig` values
  (`apiKey`, `authDomain`, etc.) are meant to be public — Firebase's own
  design. Actual credentials (EmailJS private key) live only in Cloud
  Functions secrets (`firebase functions:secrets:set`), never in a `.js`
  file that ships to the browser.
- CSP is set via `<meta>` in every page's `<head>`. Any new third-party
  script/embed/API (fonts, analytics, maps, reCAPTCHA) must be added to the
  CSP allowlist in the same change, or it'll silently break in production
  while working fine locally.
- Generic, non-revealing error messages to the visitor; real errors go to
  `firebase-functions/logger` server-side only.
- Re-run the two checklists above (or write a new one, adapted, if a third
  site is ever added to this repo) whenever a feature that touches
  accounts, file uploads, payments, or an LLM integration is added — those
  are the categories currently marked N/A because the feature doesn't
  exist yet.
- **Static analysis**: when asked for a security scan or before a
  significant backend change, use the Trail of Bits `static-analysis`
  skills (`semgrep`, `codeql`, `sarif-parsing`) rather than eyeballing it —
  they're already installed.

## 2. Debugging approach

Before proposing a fix for any bug, test failure, or "why isn't this
working" — use the `superpowers:systematic-debugging` skill rather than
guessing. It forces root-cause identification instead of a surface patch.
When adding new behavior (not just fixing a bug), use
`superpowers:test-driven-development` — write the failing check first.

## 3. Google/Firebase domain & hosting setup

Applies whenever a site here gets (re)pointed at a real custom domain (both
sites currently ship placeholder domains — see §5):

1. **Firebase Hosting → Add custom domain** (per project, in
   console.firebase.google.com → Hosting): add the domain, verify ownership
   via the TXT record it gives you, then add the A/TXT records it provides
   at your registrar/DNS host.
2. **Authentication → Settings → Authorized domains**: add the same custom
   domain here too, even though neither site currently has a login/OAuth
   feature — Firebase's own SDKs (App Check, Firestore) still check this
   list for some flows, and it costs nothing to keep it in sync with
   Hosting.
3. Once the real domain is live, update every placeholder reference in one
   pass: `robots.txt`, `sitemap.xml`, `<link rel="canonical">`, `og:url` in
   `index.html`, and the canonical link in `privatumo-politika.html`. Grep
   for the placeholder domain string to catch every instance — don't rely
   on memory of where it appears.

## 4. GitHub Actions deploy automation

Not set up yet in this repo (no `.github/` directory exists on either
project). When asked to wire up CI deploys, the standard path for Firebase
Hosting is:

```bash
firebase init hosting:github
```

Run from each project's root (root site and `svetainiu-kalvis/` need this
run separately — they're different Firebase projects). This walks through
GitHub OAuth, creates a service-account-backed repo secret, and writes the
`.github/workflows/*.yml` files (typically one for PR preview channels, one
for merge-to-main production deploy). Do not hand-roll a deploy workflow
with a manually-created service account key committed anywhere — let the
CLI generate and store it as a GitHub Actions secret.

Before enabling this, confirm with the user which branch should trigger
production deploys — don't assume `main`/`master` without asking, since a
bad assumption here pushes straight to a live site.

## 5. SEO and Search Console (click-through-rate tracking)

Current state per site:

| | Root (barbershop) | Svetainių Kalvis |
|---|---|---|
| Domain | Placeholder (`kaipvisada-barbershop.lt`) — not live yet | Real, presumably live |
| `google-site-verification` meta tag | Not present | Present (`17_AIMx5es6PXI24HZS4loYblii2FfptCsLWs1aBN_E`) |
| `robots.txt` / `sitemap.xml` | Present, using placeholder domain | Present |
| Analytics | None | GA4 via `gtag`, gated behind cookie consent |

To get Search Console CTR data flowing for a site:

1. Verify the property in [Google Search Console](https://search.google.com/search-console)
   (the `google-site-verification` meta tag is the verification method
   already used by Svetainių Kalvis — reuse that approach, not a DNS
   record, unless the user wants domain-wide verification across
   subdomains).
2. Submit `sitemap.xml` under Search Console → Sitemaps.
3. CTR/impressions/position data shows up under Performance — there's no
   API call needed for a human to check this; only reach for the **Search
   Console API** if the user wants the data pulled programmatically (e.g.
   into a dashboard). That needs a Google Cloud service account with
   Search Console API access, scoped read-only — treat that credential
   with the same "never in frontend code" rule as any other secret in §1.
4. **The root site can't do any of this until it has a real domain** — a
   placeholder domain can't be verified in Search Console. Revisit this
   section once §3 is done for the root site.

## 6. Privacy policy (`privatumo-politika.html`)

Both sites have a GDPR-oriented Lithuanian privacy policy, kept in sync
with what the code actually does — **treat it as documentation that must
change in the same commit as the feature it describes, not an afterthought**.

**Root site policy covers:** the two forms (booking request, change-time
request) and exactly what they collect (name, phone, service, date/time,
optional note, plus a transient IP for abuse-prevention); that data flows
through Firebase Cloud Functions → EmailJS (name/phone/note by email) and
separately into Firestore (date/hour/status/cancellation code only, never
name or phone); no marketing/tracking cookies; reCAPTCHA on the forms
(loads with the form itself, not gated) and Google Maps (gated behind the
cookie-consent banner, `kv_cookie_consent` in `localStorage`); GDPR rights
list; contact info for exercising them.

**Svetainių Kalvis policy covers:** the contact form (name, email, message);
Google Analytics (GA4, `G-PDSV7X3T32`) — gated behind explicit
"Priimti visus" consent via `sk_cookie_consent` in `localStorage`, only
collects aggregate/statistical data, never loads on reject or non-response;
Google reCAPTCHA on the form (loads with the form, not gated, same
reasoning as the root site); legal basis (consent), retention, third-party
sharing, GDPR rights, contact email.

**The rule going forward:** any of these triggers a same-day privacy-policy
edit on the relevant site —
- a new form field is added to any form,
- a new third-party script/embed is added (analytics, chat widget, maps,
  fonts loaded from a new host, etc.),
- what a Cloud Function does with submitted data changes (e.g. it starts
  storing something it didn't before),
- a new cookie or `localStorage` key is introduced.

Update the `Paskutinį kartą atnaujinta:` date on the page when its content
changes for a substantive reason (not for a typo fix).

## 7. Skills toolbox for this repo

Installed and relevant to this project — use them for what they're each
suited to rather than freehanding:

- **`superpowers:*`** — process skills. `using-superpowers` first, then
  `brainstorming` before any new feature, `systematic-debugging` before any
  fix, `test-driven-development` when adding behavior,
  `verification-before-completion` before claiming something works,
  `requesting-code-review` / `receiving-code-review` around merges.
- **`playwright-skill`** — browser automation for testing either site:
  form submissions, responsive checks, click-through flows. Use this
  instead of asking the user to manually click through a change.
- **Trail of Bits `static-analysis`** (`semgrep`, `codeql`,
  `sarif-parsing`) — security scans on the Cloud Functions code, or before
  a change that touches auth/rules/payment-adjacent logic. This is the
  "trail of bits" toolset — installed as the `trailofbits` plugin
  marketplace.
- **`ui-ux-pro-max` / `frontend-design` / `ui-styling`** ("design"
  skills) — any new UI work. For this repo specifically, also read
  [CLAUDEwebdesign copy.md](CLAUDEwebdesign%20copy.md) first — it has the
  hard bans (no purple/violet defaults, no glassmorphism, no gradient
  headlines, etc.) and the process this project already committed to for
  looking hand-designed rather than AI-generated.
- **`andrej-karpathy-skills:karpathy-guidelines`** — when writing or
  reviewing any JS (frontend or Cloud Functions): keep changes surgical,
  avoid overcomplicating a static-site-plus-Cloud-Function architecture
  that doesn't need one, and state assumptions explicitly rather than
  guessing silently.

## 8. GitHub repo hygiene

- Never commit `node_modules/` (already an issue fixed once — see commit
  `8b15665`; don't reintroduce it for either project's `functions/`
  directory).
- Never commit `.env` files, service account JSON keys, or the contents of
  `logins to API.txt` (currently empty, but not meant to hold real
  credentials in git even if filled in later — that file should stay
  gitignored if it ever contains real values).
- No secrets in commit messages or code comments — Firebase's public
  `firebaseConfig` values are the one exception (see §1), everything else
  (EmailJS private key, any future service account key, Search Console API
  credentials from §5) goes through Firebase Functions secrets or a
  gitignored local file, never committed.
