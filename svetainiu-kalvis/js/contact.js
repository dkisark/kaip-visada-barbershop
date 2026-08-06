import { firebaseConfig } from "../firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

const app = initializeApp(firebaseConfig);
const functions = getFunctions(app, "us-central1");
const sendContactMessage = httpsCallable(functions, "sendContactMessage");

const ERROR_MESSAGES = {
  "resource-exhausted": "Per daug bandymų per trumpą laiką. Pabandykite vėliau arba parašykite el. paštu.",
  "invalid-argument": "Patikrinkite, ar visi laukai užpildyti teisingai.",
  default: "Nepavyko išsiųsti. Pabandykite dar kartą arba parašykite el. paštu tiesiogiai."
};

document.addEventListener("DOMContentLoaded", function () {
  const form = document.getElementById("contact-form");
  const note = document.getElementById("form-note");
  const submitBtn = document.getElementById("contact-submit");
  if (!form) return;

  form.addEventListener("submit", function (e) {
    e.preventDefault();

    const name = form.name.value.trim();
    const email = form.email.value.trim();
    const message = form.message.value.trim();
    const honeypot = form.website.value.trim();
    const recaptchaToken = window.grecaptcha ? window.grecaptcha.getResponse() : "";

    if (!recaptchaToken) {
      note.textContent = "Patvirtink, kad esi žmogus (varnelė virš mygtuko).";
      note.style.color = "#E27D7D";
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Siunčiama…";
    note.textContent = "";
    note.style.color = "";

    sendContactMessage({ name: name, email: email, message: message, honeypot: honeypot, recaptchaToken: recaptchaToken })
      .then(function () {
        note.textContent = "Ačiū! Žinutė gauta — susisieksime per 1 darbo dieną.";
        form.reset();
      })
      .catch(function (err) {
        const code = err && err.code ? String(err.code).replace("functions/", "") : "default";
        note.textContent = ERROR_MESSAGES[code] || ERROR_MESSAGES.default;
        note.style.color = "#E27D7D";
      })
      .finally(function () {
        window.grecaptcha?.reset();
        submitBtn.disabled = false;
        submitBtn.textContent = "Siųsti užklausą";
      });
  });
});
