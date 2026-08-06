import { firebaseConfig } from "../firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getStorage, ref, uploadBytes, getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

const loginView = document.getElementById("loginView");
const adminView = document.getElementById("adminView");
const loginForm = document.getElementById("loginForm");
const loginMsg = document.getElementById("loginMsg");
const logoutBtn = document.getElementById("logoutBtn");
const contentForm = document.getElementById("contentForm");
const saveMsg = document.getElementById("saveMsg");
const logoPreview = document.getElementById("logoPreview");
const logoFile = document.getElementById("logoFile");

const TEXT_FIELDS = [
  "heroHeadline", "heroSub",
  "paslaugosHeadline", "kaipVeikiaHeadline", "darbaiHeadline",
  "saugaHeadline", "kodelMesHeadline", "faqHeadline", "kontaktaiHeadline",
  "contactEmail", "contactPhone"
];

// Matches what's currently baked into index.html — shown in the form until
// Firestore has its own value, so the admin never sees blank fields.
const DEFAULTS = {
  heroHeadline: "Kalvio privalumai:",
  heroSub: "Svetainės su aiškiu išdėstymu ir patogiu naudojimu bei lengvomis sistemomis pritraukiančios klientus ne tik dėl svetainės išvaizdos.",
  paslaugosHeadline: "Ką gaunate",
  kaipVeikiaHeadline: "Keturi žingsniai iki naujos svetainės",
  darbaiHeadline: "Svetainių tipai",
  saugaHeadline: "Jūsų svetainė, apsaugota nuo pirmos dienos",
  kodelMesHeadline: "Kodėl verta",
  faqHeadline: "Dažniausiai užduodami klausimai",
  kontaktaiHeadline: "Aptarkime jūsų svetainę",
  contactEmail: "info@svetainiukalvis.lt",
  contactPhone: "+37060000000"
};

async function loadContent() {
  const snap = await getDoc(doc(db, "siteContent", "main"));
  const data = snap.exists() ? snap.data() : {};
  TEXT_FIELDS.forEach((key) => {
    const el = document.querySelector(`[data-field="${key}"]`);
    if (el) el.value = typeof data[key] === "string" && data[key] ? data[key] : DEFAULTS[key];
  });
  if (data.images && data.images.logo) logoPreview.src = data.images.logo;
}

loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  loginMsg.textContent = "";
  loginMsg.className = "msg";
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  signInWithEmailAndPassword(auth, email, password).catch((err) => {
    loginMsg.textContent = "Neteisingas el. paštas arba slaptažodis.";
    loginMsg.className = "msg err";
  });
});

logoutBtn.addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, (user) => {
  if (user) {
    loginView.classList.add("hidden");
    adminView.classList.remove("hidden");
    loadContent();
  } else {
    loginView.classList.remove("hidden");
    adminView.classList.add("hidden");
  }
});

contentForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  saveMsg.textContent = "Saugoma...";
  saveMsg.className = "msg";

  try {
    const update = {};
    TEXT_FIELDS.forEach((key) => {
      const el = document.querySelector(`[data-field="${key}"]`);
      if (el) update[key] = el.value.trim();
    });

    if (logoFile.files[0]) {
      const file = logoFile.files[0];
      if (file.size > 5 * 1024 * 1024) {
        throw new Error("Failas per didelis (maks. 5 MB).");
      }
      const storageRef = ref(storage, "public-assets/logo.png");
      await uploadBytes(storageRef, file, { contentType: file.type });
      const url = await getDownloadURL(storageRef);
      update.images = { logo: url };
      logoPreview.src = url;
      logoFile.value = "";
    }

    await setDoc(doc(db, "siteContent", "main"), update, { merge: true });
    saveMsg.textContent = "Išsaugota. Pakeitimai jau matomi svetainėje.";
    saveMsg.className = "msg ok";
  } catch (err) {
    saveMsg.textContent = "Nepavyko išsaugoti: " + (err.message || "nežinoma klaida.");
    saveMsg.className = "msg err";
  }
});
