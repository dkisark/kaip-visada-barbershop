// Svetainių Kalvis — cookie consent banner.
//
// reCAPTCHA is tied directly to the contact form's anti-spam checkbox — the
// visitor already takes an explicit action to use it, same as any other form
// control, so it isn't gated behind a separate consent step. Google Analytics
// is different: it's pure tracking, so it only loads if the visitor actively
// clicks "Priimti visus". Rejecting, or never answering, means it never loads.
(() => {
  "use strict";

  const STORAGE_KEY = "sk_cookie_consent"; // "accepted" | "rejected"
  const GA_MEASUREMENT_ID = "G-PDSV7X3T32";
  const banner = document.getElementById("cookieBanner");
  const acceptBtn = document.getElementById("cookieAccept");
  const rejectBtn = document.getElementById("cookieReject");

  function loadAnalytics() {
    if (window.dataLayer) return; // already loaded
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_MEASUREMENT_ID;
    document.head.appendChild(script);

    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", GA_MEASUREMENT_ID);
  }

  function setConsent(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch { /* private browsing, etc. */ }
    if (banner) banner.hidden = true;
    if (value === "accepted") loadAnalytics();
  }

  let stored = null;
  try { stored = localStorage.getItem(STORAGE_KEY); } catch { /* ignore */ }

  if (!stored && banner) banner.hidden = false;
  if (stored === "accepted") loadAnalytics();

  acceptBtn?.addEventListener("click", () => setConsent("accepted"));
  rejectBtn?.addEventListener("click", () => setConsent("rejected"));
})();
