# Things that went wrong setting this site up for real — so they don't happen again

This site's Firebase project had never actually been deployed before. Getting
it fully working (real bookings, real emails) took much longer than it
should have, because of a handful of mistakes that each cost 10-30 minutes
to track down. Written down here so the next site doesn't repeat any of them.

## 1. Two Firebase projects can have the exact same display name

Svetainių Kalvis had a leftover second project, also just called "Svetainiu
kalvis," sitting in the same account. The project *switcher* only shows
names, not IDs — so it's easy to click the wrong one and start configuring
Storage, billing, or reCAPTCHA on a project that isn't actually connected to
the live site.

**Do this instead:** the moment you're about to change something in the
Firebase console (Storage, Authentication, billing), check **Settings →
General → Project ID** first and confirm it matches the ID in this
project's `.firebaserc`. Don't trust the name in the top-left dropdown.

## 2. reCAPTCHA has a "Classic" and an "Enterprise" flavor — they look almost identical to set up

Creating a key at `google.com/recaptcha/admin/create` shows a Google Cloud
project picker, which makes it *look* like you're always creating the same
kind of key. You're not. If "Enterprise" gets picked instead of "Challenge
(v2) → I'm not a robot Checkbox," the widget will render but fail with
"invalid key type" or "invalid site key," and the failure only shows up
once it's wired into the actual site — not at creation time. You can also
tell after the fact: an Enterprise key's dashboard lives at
`console.cloud.google.com/security/...`, a classic key's lives at
`google.com/recaptcha/admin/site/...`.

**Do this instead:** when creating a key, look specifically for a section
labeled **"Challenge (v2)"** and pick the Checkbox option from inside it —
don't just click through the first/default option.

## 3. EmailJS has four separate credentials, and each one fails independently and silently

Service ID, Template ID, Public Key, and Private Key are all required, and
EmailJS's API rejects a request over any *one* of them being wrong without
mentioning the others. That means fixing them one at a time by reading the
Cloud Function error after each attempt — Public Key wrong, fix it, redeploy,
try again, Private Key missing, fix it, redeploy, try again, Service ID
wrong... four round-trips where one careful pass would've done it.

**Do this instead:** before wiring EmailJS into a Cloud Function, open the
EmailJS dashboard and copy all four values in one sitting — Email Services
page (Service ID), Email Templates page (Template ID), Account → General
(Public Key), Account → Security (Private Key, generate it there if it
doesn't exist yet) — then set all four secrets back to back. If sending
still fails after that, *then* read the log for which one's wrong.

## 4. A secret pasted into chat is compromised, even if never used

If a real secret key ever gets typed into the conversation (by the user, or
by an automated tool call that reads the wrong browser tab), treat it as
burned and generate a fresh one. Don't reuse it "since it wasn't actually
misused" — the safe move is always to rotate.

## 5. `display: flex` on a class silently overrides `[hidden]`

```css
.my-modal{ display:flex; }       /* wins over [hidden]{ display:none } */
.my-modal[hidden]{ display:none; }  /* add this or the modal never closes */
```

Any element whose visibility is toggled via the `hidden` HTML attribute
needs an explicit `[selector][hidden]{ display:none; }` rule if that same
selector also sets `display` unconditionally elsewhere in the stylesheet —
otherwise the *author* stylesheet always wins over the browser's built-in
`[hidden]` rule, and toggling `.hidden = true/false` in JS silently does
nothing visually.

## 6. Firebase Hosting caches `index.html` for an hour by default, and browsers cache JS/CSS forever

Two separate caching problems stacked on each other and made every fix look
like it "didn't work" on the next test:

- Firebase Hosting serves `index.html` with `Cache-Control: max-age=3600`
  unless told otherwise — so a deploy can be live on the server and a
  visitor's browser still shows the old page for up to an hour.
- `<script src="booking.js">` with no version on the URL means the browser
  can keep using a cached copy of that file indefinitely, even after
  `index.html` itself reloads fresh.

**Fixed for good, not just for this session** — both are now standard in
this project and should be standard in any future one:

```json
// firebase.json
"headers": [
  { "source": "/", "headers": [{ "key": "Cache-Control", "value": "no-cache, max-age=0, must-revalidate" }] },
  { "source": "**/*.html", "headers": [{ "key": "Cache-Control", "value": "no-cache, max-age=0, must-revalidate" }] }
]
```

```html
<!-- bump the ?v= number every time the file's content changes -->
<script src="booking.js?v=3"></script>
<link rel="stylesheet" href="styles.css?v=5">
```

## 7. A brand-new Firebase project has *nothing* set up, and the CLI errors don't say so plainly

No web app, no Firestore database, no Storage bucket, no secrets — none of
these exist until explicitly created, even though the project itself
exists. The CLI errors for each ("Storage has not been set up," "must be on
the Blaze plan," "Secret Manager API has not been used") sound like
one-line problems but are really "this entire piece of infrastructure was
never turned on."

**Do this instead — the actual first-deploy checklist, in order:**
1. `firebase apps:create web "<name>" --project <id>` (if `firebase
   apps:list` comes back empty)
2. Upgrade to Blaze in the console *before* touching Functions or Secret
   Manager — both hard-require it and won't even tell you clearly until
   you're several steps in
3. `firebase deploy --only firestore:rules` — this is also what actually
   *creates* the Firestore database on a brand-new project, not just the
   rules
4. Storage → "Get Started" in the console (no CLI equivalent) before
   `firebase deploy --only storage`
5. Set every secret the Cloud Function needs via `firebase
   functions:secrets:set`
6. *Then* deploy functions

Doing these out of order just means hitting each missing piece one at a
time instead of once.

## 8. A copy-to-clipboard button will "fail" in automated browser testing — that's not a real bug

`navigator.clipboard.writeText()` throws "Document is not focused" when
triggered from an automated/background browser tab. A real user clicking it
in their own focused tab works fine. Don't chase this as a bug if it only
reproduces in automation.

## 9. When something silently isn't working, the Cloud Function logs say exactly why, immediately

`firebase functions:log --project <id> --only <functionName> -n 10` gave a
one-line, exact answer every single time something failed server-side (wrong
key, missing secret, bad domain) — faster than guessing from symptoms in the
browser. Check this first, before re-testing in the browser again.
