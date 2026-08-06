---
name: repo-change-checklist
description: Use whenever a change in this repo (root barbershop site or svetainiu-kalvis) adds a form field, a third-party script/embed, a new cookie/localStorage key, or changes what a Cloud Function stores. Forces the matching CSP allowlist edit and privacy-policy edit into the same change instead of deferring them.
metadata:
  scope: project
---

# Repo change checklist

This repo's CLAUDE.md (§1, §6) requires certain edits to land in the *same
commit* as the feature that triggers them, not afterward. This skill exists
because that's easy to forget mid-implementation.

## Trigger conditions — check after any edit to `index.html`, `svetainiu-kalvis/index.html`,
`booking.js`, `svetainiu-kalvis/js/*.js`, or either `functions/index.js`:

1. **New form field added** (any `<input>`/`<textarea>`/`<select>` in a form that submits to a
   Cloud Function) → update the matching `privatumo-politika.html` to list the new field.
2. **New third-party script/embed** (analytics, maps, fonts, chat widget, reCAPTCHA, etc.) →
   - Add its host to the CSP `<meta>` allowlist in every page's `<head>` that loads it.
   - Add it to `privatumo-politika.html` (what it collects, whether it's consent-gated).
3. **New cookie or `localStorage` key** → document it in `privatumo-politika.html` alongside
   the existing `kv_cookie_consent` / `sk_cookie_consent` entries.
4. **Cloud Function starts storing/sending something it didn't before** → update the
   `privatumo-politika.html` data-flow description (what goes to Firestore vs EmailJS vs logs).
5. **New Cloud Function added** → confirm it has a per-IP rate-limit Firestore transaction
   counter before it does anything costly (CLAUDE.md §1) — this is required from day one, not
   bolted on later.

## Procedure

1. Grep the changed file for new `<script`, `<input`, `fetch(`, `localStorage`, or
   `firestore().collection(` usages introduced by the diff.
2. For each hit, map it to the trigger conditions above.
3. Make the required CSP/privacy-policy edit in the same commit.
4. Update the `Paskutinį kartą atnaujinta:` date in the edited `privatumo-politika.html` only
   if the edit is substantive (not a typo fix).
5. If unsure whether something counts as "new" (e.g. a field renamed vs added), ask rather
   than skip the check.
