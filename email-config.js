// Kaip Visada Barbershop — booking request email settings.
//
// Fill these in with your own free EmailJS values — see BOOKING-SETUP.md for
// the exact steps to get each one. Until this file is filled in, the
// booking form shows a friendly "not set up yet" message instead of
// breaking, and tells the visitor to call instead.
//
// These values are meant to be public (they ship in the browser) — EmailJS's
// "Public Key" is explicitly designed for this, the same way a shop's phone
// number is public. Where the request actually lands is controlled by the
// "To email" field on your EmailJS template (Part 2 of BOOKING-SETUP.md),
// so you can change which inbox gets bookings any time without touching
// this file or any code.

export const emailjsConfig = {
  serviceId: "PASTE_EMAILJS_SERVICE_ID",
  templateId: "PASTE_EMAILJS_TEMPLATE_ID",
  publicKey: "PASTE_EMAILJS_PUBLIC_KEY"
};
