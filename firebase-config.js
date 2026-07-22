// Kaip Visada Barbershop — shared availability settings.
//
// This is the ONE piece of database this site uses, and it's deliberately
// narrow: a single "slots" collection that stores nothing but
// { date, hour, status, code } — never a name or phone number. Names and
// phone numbers only ever travel through the Cloud Functions backend
// (functions/index.js) on their way to EmailJS. This collection exists
// purely so that booking an hour marks it taken for every visitor, and
// cancelling frees it again immediately — see BOOKING-SETUP.md Parts 2–4
// for the Firebase project setup, security rules, and backend deploy.
//
// Like the EmailJS public key, Firebase's config values here are meant to be
// public — they ship in the browser on every Firebase project. What keeps
// the data safe is the security rules you set in the Firebase console, not
// keeping these values secret.

export const firebaseConfig = {
  apiKey: "PASTE_FIREBASE_API_KEY",
  authDomain: "PASTE_FIREBASE_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_FIREBASE_PROJECT_ID",
  appId: "PASTE_FIREBASE_APP_ID"
};
