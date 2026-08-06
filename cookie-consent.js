// Kaip Visada Barbershop — cookie consent banner.
//
// Google Maps and reCAPTCHA both set third-party cookies. reCAPTCHA is tied
// directly to the anti-spam checkbox on the booking forms (the visitor
// already takes an explicit action to use it, same as any other form
// control), so it isn't gated here — this banner is specifically about the
// Maps embed, which is easy to defer and load only after a real choice.
//
// Accepting loads the map immediately. Rejecting leaves it as a click-to-load
// placeholder — clicking that later still works and counts as accepting.
(() => {
  "use strict";

  const STORAGE_KEY = "kv_cookie_consent"; // "accepted" | "rejected"
  const banner = document.getElementById("cookieBanner");
  const acceptBtn = document.getElementById("cookieAccept");
  const rejectBtn = document.getElementById("cookieReject");
  const mapConsent = document.getElementById("mapConsent");
  const mapConsentBtn = document.getElementById("mapConsentBtn");
  const mapIframe = document.querySelector("#mapWrap iframe[data-src]");

  function loadMap() {
    if (mapIframe && !mapIframe.src) {
      mapIframe.src = mapIframe.dataset.src;
      mapIframe.hidden = false;
    }
    if (mapConsent) mapConsent.hidden = true;
  }

  function setConsent(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch { /* private browsing, etc. */ }
    if (banner) banner.hidden = true;
    if (value === "accepted") loadMap();
  }

  let stored = null;
  try { stored = localStorage.getItem(STORAGE_KEY); } catch { /* ignore */ }

  if (stored === "accepted") {
    loadMap();
  } else if (stored !== "rejected" && banner) {
    banner.hidden = false;
  }

  acceptBtn?.addEventListener("click", () => setConsent("accepted"));
  rejectBtn?.addEventListener("click", () => setConsent("rejected"));
  mapConsentBtn?.addEventListener("click", () => setConsent("accepted"));
})();
