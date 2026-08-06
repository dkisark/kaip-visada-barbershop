// Kaip Visada Barbershop — shared availability settings.
//
// This is the ONE piece of database this site uses, and it's deliberately
// narrow: a single "slots" collection that stores nothing but
// { date, hour, status, code } — never a name or phone number. Names and
// phone numbers still only ever travel through EmailJS (see
// email-config.js), the same as before. This collection exists purely so
// that booking an hour marks it taken for every visitor, and cancelling
// frees it again immediately — see BOOKING-SETUP.md Part 3 for the (free)
// Firebase project setup and the exact security rules to paste in.
//
// Like the EmailJS public key, Firebase's config values here are meant to be
// public — they ship in the browser on every Firebase project. What keeps
// the data safe is the security rules you set in the Firebase console, not
// keeping these values secret.

export const firebaseConfig = {
  apiKey: "AIzaSyANxCXRhFSH9cK3m_5Rso8uJAGuwkyZe38",
  authDomain: "kaip-visada-barbershop.firebaseapp.com",
  projectId: "kaip-visada-barbershop",
  appId: "1:472827791554:web:6adc68c34a7c6d7ad9535b"
};
