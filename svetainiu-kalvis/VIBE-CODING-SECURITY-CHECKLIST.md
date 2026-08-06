# Common backend security holes — checked against this project

A general list of the vulnerability classes that show up most often in
AI-assisted ("vibe-coded") apps, reconciled against *this specific
project's* actual code as of 2026-07-22 — not a generic checklist, a
verified one. Each item says what the flaw generically is, whether it
applies here, and what's actually in place.

This same file is duplicated (adapted per project) across vakaro-pica, the
barbershop site, and Svetainių Kalvis, since none of them share a backend
and each needed its own check.

| # | Vulnerability class | Applies here? | Status |
|---|---|---|---|
| 1 | **IDOR** — a record is fetched by an ID in the URL/request with no check that the caller is allowed to see *that* record (e.g. `/invoice/1045` → `/invoice/1047` returns someone else's data) | An account system exists now (`svetainiu-kalvis/admin/`), but there's still no per-ID record lookup — the admin page only ever reads/writes the single fixed doc `siteContent/main`, never a document chosen by a caller-supplied ID | N/A — no ID-parameterized lookups exist to be IDOR'd. Revisit if a feature ever lets the admin fetch one of *several* records by ID (e.g. multiple pages, multiple site profiles). |
| 2 | **Public database** — Firestore/Supabase left readable (or writable) by anyone holding the public client key, usually from a default or `USING (true)`-style policy | Directly relevant — this app uses Firestore | ✅ Verified: `firestore.rules` denies all client read/write by default. The only exception (barbershop's `slots` collection) is a deliberate public *read* of non-sensitive scheduling data (date/hour/status/code, no names or phone numbers) — writes are denied to the client entirely, only the Cloud Function's Admin SDK can write. |
| 3 | **Client-side price/permission enforcement** — the server trusts an amount, plan, or admin flag sent from the browser instead of looking it up itself | Would matter if this app took payment or had paid tiers | N/A today — no checkout, no pricing sent from client to server anywhere in the code (verified by search). Revisit the moment real payment is added: the amount must always be computed server-side from a trusted source, never accepted as a field from the request. |
| 4 | **No rate limiting on expensive/paid endpoints** — nothing stops one visitor (or a script) from calling a costly endpoint thousands of times | Relevant — every backend here calls a paid-adjacent external API (EmailJS) | ✅ Verified: every Cloud Function enforces a real per-IP hourly cap via a Firestore-transaction counter before doing anything expensive, so a spam script gets turned away, not charged for. |
| 5 | **Broken JWTs** — a hand-rolled auth token that isn't actually signature-checked, never expires, or has its signing secret sitting in frontend code | Now relevant — `svetainiu-kalvis/admin/` uses Firebase Auth email/password login | ✅ Verified: uses Firebase Auth's own `signInWithEmailAndPassword`/`onAuthStateChanged`, not a hand-rolled token — signature verification, expiry, and refresh are handled by Firebase, not app code. Firestore/Storage rules additionally check `request.auth.uid` against a specific hardcoded UID, so even a second real Firebase account (if one gets created) can authenticate but can't write unless its UID is explicitly added to the rule. The other two backend Cloud Functions (booking/contact) still have no login at all, by design. |
| 6 | **RLS/rules "on" but logically wrong** — a security rule exists and looks correct, but trusts a client-supplied value or leans on another, more permissive rule | Same surface as #2 | ✅ Verified: the deny-by-default rules have no conditional logic to have a hole in (they're a flat `if false`), and the one rule with a condition (barbershop's public read) doesn't trust anything client-supplied — it's an unconditional read of non-sensitive data. |
| 7 | **Public storage bucket listing** — individual file links work as intended, but the bucket itself allows listing all its contents, exposing uploads nobody meant to make discoverable | Now relevant — the admin page uploads a logo to Firebase Storage (`public-assets/`) | ✅ Verified: `storage.rules` grants `read`/`write` only on the exact wildcard path `public-assets/{fileName}` — no rule grants `list` on the `public-assets` directory itself, and Storage rules only authorize `list` from a rule matching the exact prefix being listed. A caller who doesn't already know the filename can't enumerate the bucket; they can only `getDownloadURL()` a name they already have. Write is further restricted to the owner's UID, size ≤5MB, and `image/*` content type. |
| 8 | **Expensive endpoints reachable pre-login** — per-user rate limits mean nothing if creating a new "user" is free and instant, or the endpoint runs before any auth check | Relevant — these forms have no login at all, so *everything* is effectively pre-auth | ✅ Already the right posture for this: rate limiting here is by **IP address**, not by a per-user counter that a bot could reset by "signing up" again, since there's no signup step to abuse in the first place. |
| 9 | **SSRF** — the server fetches a URL supplied by the user (an "import from link" / "screenshot this site" style feature), which an attacker can point at internal cloud metadata endpoints instead of a real website | Would matter for any feature that takes a URL and has the *server* load it | N/A — verified every `fetch()` call in every Cloud Function targets a single hardcoded EmailJS endpoint; none accept or construct a URL from request data. Keep it that way — if a URL-fetching feature is ever added, the server must allowlist/validate the target rather than fetching whatever it's given. |
| 10 | **Prompt injection** — an AI feature that takes actions (calls tools, hits the database, sends email) can be talked into ignoring its instructions and doing something on the attacker's behalf | Would matter for an AI chatbot/assistant feature | N/A — none of these sites have an LLM-powered feature today. If one is ever added (e.g., a menu chatbot), any action it can *take* — not just text it can say — needs a real server-side permission check behind it, not just a line in its prompt telling it not to. |

## What actually matters here, and what closes it

#2/#6 (database exposure) and #4/#8 (uncapped spend on a paid-adjacent
endpoint) were the original concerns for a no-login static-site-plus-Cloud-Function
setup — both were designed for from day one: Firestore rules deny everything
by default, and every function checks a real per-IP rate limit before it
does anything that costs money or sends email.

As of the `svetainiu-kalvis/admin/` content-editor feature, #5 and #7 also
became live rather than hypothetical — Firebase Auth login and a Storage
upload path now exist. Both are now ✅ verified above, on the strength of
the write rules being scoped to a single hardcoded UID rather than "any
signed-in account." That scoping is load-bearing: if the rule is ever
loosened back to `request.auth != null` without another restriction added,
anyone who registers a Firebase account on this project (Email/Password
sign-up is a project-wide toggle, not per-account) gains write access to
site content and the upload path. Re-verify this the moment a second admin
account is added or the write rule changes.

#1 (IDOR) stays N/A — the admin feature reads/writes one fixed document, not
records selected by caller-supplied ID. #3, #9, #10 (payment, SSRF, prompt
injection) still need a feature this app doesn't have — re-check the day
any of those get added.
