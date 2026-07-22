# Booking request form setup

The website has a booking form: a customer picks a preferred day and hour
(based on your real business hours), fills in their name/phone/service, and
it's emailed straight to you. Which hours are shown as available is tracked
live in a small Firebase database, so once someone books 18:00, nobody
else's picker shows 18:00 as an option — and if that customer cancels using
their code, 18:00 reappears immediately for everyone else. There's still no
login and no admin dashboard: you confirm every request yourself, by phone
or text, the same way you'd handle someone calling to ask for an
appointment.

A small backend (a Firebase Cloud Function — see Part 4) handles every
submission: it checks the request is well-formed, enforces a real limit on
how many requests one visitor can send per hour, records the booking, and
sends you the email. Nothing about sending email happens in the visitor's
browser anymore — the credential that authorizes it lives only on the
backend, never in code the browser can see.

There's a second, smaller form too — "already have a time, want to move
it?" — for when someone wants to shift a time you already agreed on. It
still just sends you a request to confirm by phone (see "A note on changing
an existing time" below); it's not a live update.

Three things to set up, roughly 30 minutes total:

1. **EmailJS** — sends you an email for every request.
2. **Firebase** (Firestore + a Blaze billing plan) — tracks which hours are
   taken, and runs the backend.
3. **Deploy the backend** — a one-time command from your computer.

Right now none of this is switched on — the form shows "užklausų forma dar
nesukonfigūruota" until you fill in [firebase-config.js](firebase-config.js)
and deploy the functions in [functions/](functions/). Nobody but you can do
this part (steps 1–2 involve your own accounts; step 3 needs a terminal, so
it's worth doing together with whoever set the site up for you).

---

## Part 1 — EmailJS (sends you the request emails)

1. Go to **emailjs.com** → sign up free.
2. **Email Services → Add New Service** → connect the inbox you want booking
   requests sent to. This can be any email address — your personal Gmail,
   a dedicated shop address, whatever you check regularly — and you can
   change it later at any time (step 4 below) without touching the website
   or backend at all. Note the **Service ID** it gives you.
3. **Email Templates → Create New Template**. Set the "To email" field to
   the address from step 2, and use these variables in the subject/body
   (they're filled in automatically from what the customer typed). The same
   template is reused for every action on the site — a new request, a
   "please move my time" request, and an online cancellation — which one
   just happened is in `{{action}}`:

   ```
   Subject: {{action}} — {{date}} {{time}}

   {{action}}
   Vardas: {{client_name}}
   Telefonas: {{client_phone}}
   Paslauga: {{service}}
   Pageidaujama data: {{date}}
   Pageidaujamas laikas: {{time}}
   Pastaba: {{note}}
   {{extra_info}}
   ```

   `{{extra_info}}` holds the new booking's cancellation code for a new
   request, the time the customer says they originally had for a "move my
   time" request (typed by them — a hint, not a guaranteed fact), or the
   code that was used for an online cancellation. `{{client_name}}` /
   `{{client_phone}}` / `{{service}}` show `—` for an online cancellation,
   since that form only asks for the code. Save the template and note the
   **Template ID**.
4. **Account → General** → copy your **Public Key**.
5. Still on **Account → General**, find **Private Key** (sometimes under an
   "API Keys" or "Security" tab) and copy it too. Unlike the Public Key,
   **treat this one like a password** — it's what lets the backend send
   email on your behalf, and it's why we're setting up a backend at all
   instead of leaving it in the website's code.

You'll paste all four EmailJS values (Service ID, Template ID, Public Key,
Private Key) into the backend in Part 4 — not into any file in the website
itself.

## Part 2 — Firebase (tracks which hours are taken)

This uses **Firestore**, Firebase's database.

1. Go to **console.firebase.google.com** → sign in with any Google account →
   **Add project** → give it any name (e.g. "kaip-visada-barbershop") →
   you can skip Google Analytics, it's not needed.
2. In the left sidebar: **Build → Firestore Database → Create database** →
   choose a location close to Lithuania (e.g. `eur3 (europe-west)`) →
   start in **production mode** (we'll paste in our own rules next).
3. Once created, go to the **Rules** tab and replace everything with the
   contents of [firestore.rules](firestore.rules), then click **Publish**.
   Reads stay public (the picker needs to see which hours are taken; the
   data in there is only ever `{ date, hour, status, code }`, never a name
   or phone number) — but writes are now rejected from the browser
   entirely. Only the backend (Part 4), running with elevated
   "admin" access that bypasses these rules, can create or delete a slot.
   That's what actually closes the gap the very first version of this had,
   where anyone who knew a cancellation code could delete a slot directly.
4. Click the **gear icon → Project settings**, scroll to **Your apps**,
   click the **</> (web)** icon → register an app (any nickname) → it shows
   you a `firebaseConfig` object with `apiKey`, `authDomain`, `projectId`,
   `appId`, etc.
5. Copy those four values into [firebase-config.js](firebase-config.js),
   replacing the `PASTE_...` placeholders.
6. **Upgrade to the Blaze plan.** In the console, click the plan name in the
   bottom-left corner (it says "Spark") → **Upgrade** → **Blaze**. This adds
   a credit card to the project — it's required to run Cloud Functions at
   all, even ones that never leave the free monthly allowance. For a
   single-shop booking form, usage should stay at **$0/month**: the free
   allowance is 2 million function calls and 360,000 GB-seconds of compute
   *every month*, and this site will use a tiny fraction of that. You can
   set a **budget alert** (Billing → Budgets & alerts) for extra peace of
   mind — e.g. get an email if it ever crosses $1.

## Part 3 — Install the tools (one-time, on your computer)

1. Install **Node.js** (nodejs.org, the "LTS" version) if it isn't already
   installed.
2. Install the **Firebase CLI**: open a terminal and run:

   ```bash
   npm install -g firebase-tools
   ```
3. Log in:

   ```bash
   firebase login
   ```
   This opens a browser window — sign in with the same Google account you
   used in Part 2.

## Part 4 — Deploy the backend

All from the project folder (where this file lives):

1. Connect this folder to your Firebase project:

   ```bash
   firebase use --add
   ```
   Pick the project you created in Part 2, and give it the alias `default`
   when asked.
2. Install the backend's dependencies:

   ```bash
   cd functions
   npm install
   cd ..
   ```
3. Store your EmailJS credentials as **secrets** — this is what keeps them
   out of any file that gets committed to code or shipped to a browser.
   Run each of these; it'll prompt you to paste the value:

   ```bash
   firebase functions:secrets:set EMAILJS_SERVICE_ID
   firebase functions:secrets:set EMAILJS_TEMPLATE_ID
   firebase functions:secrets:set EMAILJS_PUBLIC_KEY
   firebase functions:secrets:set EMAILJS_PRIVATE_KEY
   ```
4. Deploy:

   ```bash
   firebase deploy --only functions,firestore:rules
   ```
   The first deploy takes a few minutes. Once it finishes, the backend is
   live — nothing further to configure.

## You're live

Reload the site. The booking form now checks real availability, sends you
an email per request, and shows the customer a 6-character cancellation
code after they submit. The "Turi atšaukimo kodą? Atšauk laiką čia" panel
under the form lets them free that hour again later by typing the code back
in — and you get an email when they do. A visitor who tries to spam the
form gets turned away with a friendly message after a handful of attempts
in the same hour, instead of flooding your inbox or the database.

EmailJS's free plan covers 200 emails a month, which is plenty for a shop
this size — if you ever outgrow it, their paid tiers are inexpensive.

**If you ever need to change your EmailJS credentials** (new account,
rotated private key, etc.), re-run the relevant `firebase functions:secrets:set`
command from Part 4, step 3, then `firebase deploy --only functions` again —
no website code changes needed.

---

### A note on changing an existing time

The "Jau turi sutartą laiką? Paprašyk jį pakeisti" panel is still a request,
not a live move — it sends you an email the same way the original booking
did, and its picker also avoids suggesting an hour someone else already
holds. It's limited to one submission per day per browser (a `localStorage`
timestamp) — a soft, friendly limit on top of the backend's real one; a
visitor who clears their browser data or uses a different device could send
one extra request within the same hour, but the backend's own rate limit
still applies underneath it.

If a customer wants to fully cancel (not move) an existing time, they use
the cancellation code they were shown when they booked, in the "Atšauk
laiką čia" panel — that one *is* live: it frees the hour immediately.

---

### Adjusting how it works

The picker (dates/hours shown, lead time, etc.) lives in
[booking.js](booking.js), near the top:

- `BUSINESS_HOURS` — the days/hours customers can request. Keep this in
  sync with the hours shown elsewhere on the site.
- `SLOT_MINUTES` — length of one slot in the picker (currently 60 minutes,
  on the hour, for every service — simple, but doesn't vary by service
  length).
- `DAYS_AHEAD` — how many days into the future customers can request (21).
- `MIN_LEAD_MINUTES` — how soon someone can request a time before it starts
  (60 minutes, so you're not blindsided by a request for "right now").
- `CHANGE_REQUEST_COOLDOWN_MS` — the soft "once a day" limit on the
  "move my time" panel (24 hours).

Validation, the real rate limit, and email sending live in
[functions/index.js](functions/index.js):

- `MAX_BOOKING_REQUESTS_PER_WINDOW` / `MAX_CANCEL_REQUESTS_PER_WINDOW` — how
  many requests one visitor (by IP address) can make per hour (8 and 5).
- `RATE_LIMIT_WINDOW_MS` — the length of that window (1 hour).

Changing anything in `functions/` requires re-running
`firebase deploy --only functions` for it to take effect — editing the file
alone doesn't update the live backend.

### Checking on errors

If something goes wrong on the backend (an EmailJS send fails, an unexpected
error hits), it's logged automatically — no separate error-tracking service
needed. See it at **console.firebase.google.com → your project → Functions
→ Logs**, or run `firebase functions:log` from the project folder.

### If you outgrow this later

If losing a cancellation code becomes a recurring headache, or you want a
proper calendar view of the day, the natural next step is a small admin
page (using the same Firebase project) where you can see and clear slots
yourself instead of relying on codes and phone calls. Worth building if/when
it's actually a recurring problem, not before.
