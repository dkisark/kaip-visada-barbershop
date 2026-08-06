// Svetainių Kalvis — loads editable text/images from Firestore and applies
// them over the static HTML fallback already baked into the page. If
// Firestore has no value for a field (or the fetch fails entirely), the
// static text/image already in the HTML stays exactly as it is — this is
// pure progressive enhancement, never a blocking dependency.
import { firebaseConfig } from "../firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

function applyContent(data) {
  if (!data) return;

  document.querySelectorAll("[data-field]").forEach((el) => {
    const key = el.getAttribute("data-field");
    if (typeof data[key] === "string" && data[key].trim()) {
      el.textContent = data[key];
    }
  });

  document.querySelectorAll("[data-field-href]").forEach((el) => {
    const key = el.getAttribute("data-field-href");
    const prefix = el.getAttribute("data-field-href-prefix") || "";
    if (typeof data[key] === "string" && data[key].trim()) {
      el.textContent = data[key];
      el.setAttribute("href", prefix + data[key]);
    }
  });

  const images = data.images || {};
  document.querySelectorAll("[data-field-img]").forEach((el) => {
    const key = el.getAttribute("data-field-img");
    if (typeof images[key] === "string" && images[key].trim()) {
      el.setAttribute("src", images[key]);
    }
  });
}

getDoc(doc(db, "siteContent", "main"))
  .then((snap) => {
    if (snap.exists()) applyContent(snap.data());
  })
  .catch(() => {
    // Firestore unreachable — the static HTML fallback already rendered, so
    // visitors see the page exactly as before this feature existed.
  });
