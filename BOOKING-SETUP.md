# Booking request form setup

The website has a booking form: a customer picks a preferred day and hour
(based on your real business hours), fills in their name/phone/service, and
it's emailed straight to you. Which hours are shown as available is tracked
live in a small, free Firebase database, so once someone books 18:00, nobody
else's picker shows 18:00 as an option — and if that customer cancels using
their code, 18:00 reappears immediately for everyone else. There's still no
login and no admin dashboard: you confirm every request yourself, by phone
or text, the same way you'd handle someone calling to ask for an
appointment.

There's a second, smaller form too — "already have a time, want to move
it?" — for when someone wants to shift a time you already agreed on. It
still just sends you a request to confirm by phone (see "A note on changing
an existing time" below); it's not a live update.

Two free accounts to set up, about 20 minutes total:

1. **EmailJS** — sends you an email for every request.
2. **Firebase** — tracks which hours are taken, and lets a customer cancel
   their own time online.

Right now both are wired up but **not switched on** — the form shows
"užklausų forma dar nesukonfigūruota" until you fill in
[email-config.js](email-config.js), and every hour shows as available
(no live tracking) until you fill in
[firebase-config.js](firebase-config.js). Nobody but you can do this part.

---

## Part 1 — EmailJS (sends you the request emails)

1. Go to **emailjs.com** → sign up free.
2. **Email Services → Add New Service** → connect the inbox you want booking
   requests sent to. This can be any email address — your personal Gmail,
   a dedicated shop address, whatever you check regularly — and you can
   change it later at any time (step 4 below) without touching the website
   at all. Note the **Service ID** it gives you.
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
4. **Account → General** → copy your **Public Key**. (Whenever you want
   requests to go to a *different* inbox later, come back to your template
   from step 3 and change its "To email" field — that's the only place it's
   set.)
5. Paste the Service ID, Template ID, and Public Key into
   [email-config.js](email-config.js), replacing the three `PASTE_...`
   placeholders.

## Part 2 — Firebase (tracks which hours are taken)

This uses **Firestore**, Firebase's free database. The free "Spark" plan's
limits (50,000 reads/day, 20,000 writes/day) are far beyond what a single
shop's booking picker will ever use.

1. Go to **console.firebase.google.com** → sign in with any Google account →
   **Add project** → give it any name (e.g. "kaip-visada-barbershop") →
   you can skip Google Analytics, it's not needed.
2. In the left sidebar: **Build → Firestore Database → Create database** →
   choose a location close to Lithuania (e.g. `eur3 (europe-west)`) →
   start in **production mode** (we'll paste in our own rules next).
3. Once created, go to the **Rules** tab and replace everything with:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /slots/{slotId} {
         allow read: if true;
         allow create: if request.resource.data.keys().hasOnly(['date', 'hour', 'status', 'code', 'createdAt'])
                       && request.resource.data.status == 'active'
                       && request.resource.data.date is string
                       && request.resource.data.hour is string
                       && request.resource.data.code is string;
         allow delete: if true;
         allow update: if false;
       }
     }
   }
   ```

   Click **Publish**. **What this does and doesn't protect:** anyone can
   read the list of taken hours (needed for the picker to work) and anyone
   who submits a well-formed booking can create a slot — that's the same
   trust level as the email form itself. Cancellation works by knowing a
   slot's code, but Firestore rules can't actually verify a delete request
   "knows" the code (read access is public, so the code isn't really
   secret) — the code is more like an order number than a password. Since
   this collection holds no name, phone number, or any personal data at
   all, that's an acceptable trade-off: worst case someone mischievous frees
   or (if they guess a 6-character code) removes a slot, which is annoying
   but not dangerous, and you'd sort it out the same way you'd sort out a
   double-booked phone call.
4. Back in the project, click the **gear icon → Project settings**, scroll
   to **Your apps**, click the **</> (web)** icon → register an app (any
   nickname) → it shows you a `firebaseConfig` object with `apiKey`,
   `authDomain`, `projectId`, `appId`, etc.
5. Copy those four values into [firebase-config.js](firebase-config.js),
   replacing the `PASTE_...` placeholders.

## You're live

Reload the site. The booking form now checks real availability, sends you
an email per request, and shows the customer a 6-character cancellation
code after they submit. The "Turi atšaukimo kodą? Atšauk laiką čia" panel
under the form lets them free that hour again later by typing the code back
in — and you get an email when they do.

EmailJS's free plan covers 200 emails a month, which is plenty for a shop
this size — if you ever outgrow it, their paid tiers are inexpensive.

---

### A note on changing an existing time

The "Jau turi sutartą laiką? Paprašyk jį pakeisti" panel is still a request,
not a live move — it sends you an email the same way the original booking
did, and its picker also avoids suggesting an hour someone else already
holds. It's limited to one submission per day per browser (a `localStorage`
timestamp) — worth knowing that's a soft, friendly limit rather than a hard
one: a visitor who clears their browser data or uses a different device
could send another. That's an acceptable trade-off for what this is; it's
there to stop accidental double-submits, not to police customers.

If a customer wants to fully cancel (not move) an existing time, they use
the cancellation code they were shown when they booked, in the "Atšauk
laiką čia" panel — that one *is* live: it frees the hour immediately.

---

### Adjusting how it works

Most of this lives in [booking.js](booking.js), near the top:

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

### If you outgrow this later

If losing a cancellation code becomes a recurring headache, or you want a
proper calendar view of the day, the natural next step is a small admin
page (using the same Firebase project) where you can see and clear slots
yourself instead of relying on codes and phone calls. Worth building if/when
it's actually a recurring problem, not before.
