// Kaip Visada Barbershop — booking request form.
//
// A customer picks a preferred day and hour, fills in their details, and
// it's emailed straight to the shop via EmailJS — the owner still confirms
// every request personally by phone or text, the same way a small shop
// already handles a call asking for an appointment. See BOOKING-SETUP.md
// for the (one-account) EmailJS setup.
//
// Which hours are shown as available comes from a small shared Firestore
// collection ("slots") — see firebase-config.js and BOOKING-SETUP.md Part 3.
// That collection stores nothing but { date, hour, status, code }: never a
// name or phone number, those still only ever travel through EmailJS. This
// is what lets a booked hour disappear for every other visitor, and a
// cancelled one reappear immediately.
//
// The "already have a time, want to move it?" panel further down still
// sends a plain request by email (the owner confirms the new time by
// phone), but its picker now also checks the same shared availability so it
// doesn't suggest an hour someone else already has. It's soft-limited to
// once a day per browser via localStorage (a friendly reminder, not a real
// lock — a determined visitor could clear their browser data and send
// another; an acceptable trade-off for what this is).

import { emailjsConfig } from './email-config.js';
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getFirestore, collection, addDoc, deleteDoc, doc,
  query, where, getDocs, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const CONFIGURED = !!(emailjsConfig.publicKey && !emailjsConfig.publicKey.startsWith('PASTE_'));
const DB_CONFIGURED = !!(firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('PASTE_'));

let db = null;
if (DB_CONFIGURED) {
  try {
    db = getFirestore(initializeApp(firebaseConfig));
  } catch (err) {
    console.error('Firebase klaida:', err);
    db = null;
  }
}

// Random, human-typeable cancellation code — not a security secret (this
// collection holds no personal data), just an order-number-style handle a
// customer can read back over the phone or retype on the site.
function makeCancelCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I ambiguity
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

// Every hour currently held (status 'active') for a given date, across all
// visitors. Fails open to "nothing taken" on error — better to occasionally
// show an hour that turns out to be taken (owner sorts it out by phone, same
// as any request) than to break the picker entirely.
async function getTakenHours(dateStr) {
  if (!db) return new Set();
  try {
    const q = query(collection(db, 'slots'), where('date', '==', dateStr), where('status', '==', 'active'));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.data().hour));
  } catch (err) {
    console.error('Firestore klaida (skaitymas):', err);
    return new Set();
  }
}

async function claimSlot(dateStr, hhmm) {
  const code = makeCancelCode();
  if (!db) return code; // no live tracking configured — still let the request through
  await addDoc(collection(db, 'slots'), {
    date: dateStr, hour: hhmm, status: 'active', code, createdAt: serverTimestamp()
  });
  return code;
}

async function releaseSlotByCode(code) {
  if (!db) return null;
  const q = query(collection(db, 'slots'), where('code', '==', code.trim().toUpperCase()), where('status', '==', 'active'));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const found = snap.docs[0];
  const data = found.data();
  await deleteDoc(doc(db, 'slots', found.id));
  return data;
}

// Business hours mirror the hours shown elsewhere on the site.
// 0 = Sunday ... 6 = Saturday. `null` means closed that day.
const BUSINESS_HOURS = {
  0: null,
  1: { open: '09:00', close: '19:00' },
  2: { open: '09:00', close: '19:00' },
  3: { open: '09:00', close: '19:00' },
  4: { open: '09:00', close: '19:00' },
  5: { open: '09:00', close: '19:00' },
  6: { open: '09:00', close: '15:00' }
};
const SLOT_MINUTES = 60;      // one slot per hour, on the hour
const DAYS_AHEAD = 21;        // how many days forward customers can request
const MIN_LEAD_MINUTES = 60;  // can't request a time starting sooner than this from now
const REFRESH_MS = 60 * 1000; // re-check "today" this often
const CHANGE_REQUEST_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const CHANGE_REQUEST_STORAGE_KEY = 'kv_change_request_last';

const WEEKDAY_LT = ['Sek', 'Pir', 'Ant', 'Tre', 'Ket', 'Pen', 'Šeš'];
const MONTH_LT = ['sau', 'vas', 'kov', 'bal', 'geg', 'bir', 'lie', 'rgp', 'rgs', 'spa', 'lap', 'grd'];

const pad = (n) => n.toString().padStart(2, '0');
const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMinutes = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHMM = (mins) => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
const formatDateLT = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${d} ${MONTH_LT[m - 1]} (${WEEKDAY_LT[dt.getDay()]})`;
};

// Builds one date-chip + hour-chip picker inside the given elements and
// keeps it rolling forward on its own. Both the main booking form and the
// "change my time" panel each get their own independent instance of this.
function createPicker({ dateScroller, slotGrid, summaryEl, submitBtn, pickLabel, noneLabel }) {
  let selectedDate = null;
  let selectedTime = null;
  let lastBuiltDateStr = null;

  function buildDateList() {
    dateScroller.innerHTML = '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    lastBuiltDateStr = toDateStr(today);
    const frag = document.createDocumentFragment();

    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      const dow = d.getDay();
      const closed = !BUSINESS_HOURS[dow];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'date-chip';
      btn.disabled = closed;
      btn.setAttribute('aria-pressed', String(toDateStr(d) === selectedDate));
      btn.dataset.date = toDateStr(d);
      btn.innerHTML =
        `<span class="date-chip__dow">${WEEKDAY_LT[dow]}</span>` +
        `<span class="date-chip__num">${d.getDate()}</span>` +
        `<span class="date-chip__mon">${MONTH_LT[d.getMonth()]}</span>`;
      if (closed) btn.title = 'Nedirbame šią dieną';
      else btn.addEventListener('click', () => selectDate(btn.dataset.date, btn));

      frag.appendChild(btn);
    }
    dateScroller.appendChild(frag);
  }

  function selectDate(dateStr, btnEl) {
    selectedDate = dateStr;
    selectedTime = null;
    [...dateScroller.children].forEach((b) => b.setAttribute('aria-pressed', String(b === btnEl)));
    updateSummary();
    renderSlots(dateStr);
  }

  // Shows every hour within business hours that isn't already held by
  // someone else (checked live against the shared "slots" collection, if
  // configured — see getTakenHours above).
  async function renderSlots(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    const hours = BUSINESS_HOURS[dow];

    slotGrid.innerHTML = '';
    if (!hours) {
      slotGrid.innerHTML = '<p class="slot-grid__loading">Šią dieną nedirbame.</p>';
      return;
    }

    slotGrid.innerHTML = '<p class="slot-grid__loading">Tikrinami laisvi laikai…</p>';
    const requestedDate = dateStr;
    const taken = await getTakenHours(dateStr);
    // A newer selectDate() may have run while we were awaiting — don't let
    // a slow, stale response overwrite the grid for whatever day is now
    // actually selected.
    if (requestedDate !== selectedDate) return;

    const openMin = toMinutes(hours.open);
    const closeMin = toMinutes(hours.close);
    const now = new Date();
    const isToday = toDateStr(now) === dateStr;
    const earliestMin = now.getHours() * 60 + now.getMinutes() + MIN_LEAD_MINUTES;

    slotGrid.innerHTML = '';
    const frag = document.createDocumentFragment();
    let anyOpen = false;

    for (let t = openMin; t + SLOT_MINUTES <= closeMin; t += SLOT_MINUTES) {
      const hhmm = toHHMM(t);
      if (isToday && t < earliestMin) continue;
      if (taken.has(hhmm)) continue;

      anyOpen = true;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-chip';
      btn.textContent = hhmm;
      btn.setAttribute('aria-pressed', String(hhmm === selectedTime));
      btn.addEventListener('click', () => selectTime(hhmm, btn));
      frag.appendChild(btn);
    }
    slotGrid.appendChild(frag);

    if (!anyOpen) {
      const p = document.createElement('p');
      p.className = 'slot-grid__loading';
      p.textContent = 'Šiai dienai laisvų laikų nebeliko — pasirink kitą dieną.';
      slotGrid.appendChild(p);
    }
  }

  function selectTime(hhmm, btnEl) {
    selectedTime = hhmm;
    [...slotGrid.querySelectorAll('.slot-chip')].forEach((b) => b.setAttribute('aria-pressed', String(b === btnEl)));
    updateSummary();
  }

  function updateSummary() {
    if (selectedDate && selectedTime) {
      summaryEl.textContent = `${pickLabel} ${formatDateLT(selectedDate)}, ${selectedTime} val.`;
      submitBtn.disabled = false;
    } else {
      summaryEl.textContent = selectedDate ? 'Pasirink laisvą laiką.' : noneLabel;
      submitBtn.disabled = true;
    }
  }

  // Keeps "today" and past-time filtering correct on a tab left open across
  // midnight or across the lead-time window, without needing a reload.
  function refreshClock() {
    const nowStr = toDateStr(new Date());
    if (nowStr !== lastBuiltDateStr) buildDateList();
    if (selectedDate) renderSlots(selectedDate);
  }

  function reset() {
    selectedTime = null;
    updateSummary();
    if (selectedDate) renderSlots(selectedDate);
  }

  buildDateList();
  updateSummary();
  setInterval(refreshClock, REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshClock();
  });

  return {
    getDate: () => selectedDate,
    getTime: () => selectedTime,
    reset
  };
}

function validateContactFields({ name, phone, note, statusEl, statusClass }) {
  if (!name || !phone) {
    statusEl.textContent = 'Užpildyk vardą ir telefoną.';
    statusEl.className = statusClass + ' is-error';
    return false;
  }
  if (/[<>]/.test(name) || /[<>]/.test(note)) {
    statusEl.textContent = 'Vardas ir pastaba negali turėti simbolių < arba >.';
    statusEl.className = statusClass + ' is-error';
    return false;
  }
  if (name.length > 60) {
    statusEl.textContent = 'Vardas per ilgas (iki 60 simbolių).';
    statusEl.className = statusClass + ' is-error';
    return false;
  }
  if (note.length > 300) {
    statusEl.textContent = 'Pastaba per ilga (iki 300 simbolių).';
    statusEl.className = statusClass + ' is-error';
    return false;
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 8 || phoneDigits.length > 15) {
    statusEl.textContent = 'Patikrink telefono numerį — jis atrodo neteisingas.';
    statusEl.className = statusClass + ' is-error';
    return false;
  }
  return true;
}

// ---- Main booking form ---------------------------------------------------

(function initBookingForm() {
  const dateScroller = document.getElementById('dateScroller');
  const slotGrid = document.getElementById('slotGrid');
  const form = document.getElementById('bookingForm');
  if (!dateScroller || !slotGrid || !form) return;

  const submitBtn = document.getElementById('bookingSubmit');
  const statusEl = document.getElementById('bookingStatus');
  const summaryEl = document.getElementById('bookingSummary');

  if (!CONFIGURED) {
    slotGrid.innerHTML = '<p class="slot-grid__loading">Užklausų forma dar nesukonfigūruota — žr. BOOKING-SETUP.md</p>';
  }

  const picker = createPicker({
    dateScroller, slotGrid, summaryEl, submitBtn,
    pickLabel: 'Pageidaujamas laikas:',
    noneLabel: 'Pasirink dieną ir laiką kairėje.'
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const date = picker.getDate();
    const time = picker.getTime();
    if (!date || !time) return;

    if (!CONFIGURED) {
      statusEl.textContent = 'Užklausų forma dar nesukonfigūruota. Paskambink tiesiogiai +370 666 51073.';
      statusEl.className = 'booking-status is-error';
      return;
    }

    // Honeypot: a real visitor never sees or fills this field (hidden via
    // CSS, not `type="hidden"`, so basic bots that skip hidden inputs but
    // still fill visible-looking ones don't get a free pass).
    if (form.website && form.website.value) return;

    const name = form.name.value.trim();
    const phone = form.phone.value.trim();
    const service = form.service.value;
    const note = form.note.value.trim();

    if (!service) {
      statusEl.textContent = 'Pasirink paslaugą.';
      statusEl.className = 'booking-status is-error';
      return;
    }
    if (!validateContactFields({ name, phone, note, statusEl, statusClass: 'booking-status' })) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Siunčiama…';
    statusEl.textContent = '';
    statusEl.className = 'booking-status';

    let cancelCode = null;
    try {
      cancelCode = await claimSlot(date, time);
    } catch (err) {
      console.error('Firestore klaida (rezervavimas):', err);
      submitBtn.disabled = false;
      submitBtn.textContent = 'Siųsti užklausą';
      statusEl.textContent = 'Šis laikas ką tik buvo užimtas arba nepavyko jo pažymėti. Pasirink kitą laiką.';
      statusEl.className = 'booking-status is-error';
      picker.reset();
      return;
    }

    try {
      await window.emailjs.send(emailjsConfig.serviceId, emailjsConfig.templateId, {
        action: 'Nauja užklausa',
        client_name: name,
        client_phone: phone,
        service,
        date: formatDateLT(date),
        time,
        note: note || '—',
        extra_info: cancelCode ? `Atšaukimo kodas: ${cancelCode}` : ''
      }, emailjsConfig.publicKey);
    } catch (err) {
      console.error('EmailJS klaida:', err);
      submitBtn.disabled = false;
      submitBtn.textContent = 'Siųsti užklausą';
      statusEl.textContent = 'Nepavyko išsiųsti užklausos. Pabandyk dar kartą arba paskambink +370 666 51073.';
      statusEl.className = 'booking-status is-error';
      return;
    }

    form.reset();
    submitBtn.textContent = 'Siųsti užklausą';
    statusEl.textContent = cancelCode
      ? `Užklausa išsiųsta! Susisieksime patvirtinti: ${formatDateLT(date)}, ${time} val. Atšaukimo kodas: ${cancelCode} — išsaugok jį, jei prireiks atšaukti šį laiką internetu.`
      : `Užklausa išsiųsta! Susisieksime patvirtinti: ${formatDateLT(date)}, ${time} val.`;
    statusEl.className = 'booking-status is-success';
    picker.reset();
  });
})();

// ---- Cancel an existing booking -----------------------------------------

(function initCancelForm() {
  const form = document.getElementById('cancelForm');
  const toggle = document.getElementById('cancelToggle');
  const panel = document.getElementById('cancelPanel');
  if (!form) return;

  if (toggle && panel) {
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      panel.hidden = open;
    });
  }

  const submitBtn = document.getElementById('cancelSubmit');
  const statusEl = document.getElementById('cancelStatus');
  const codeInput = document.getElementById('cCode');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!DB_CONFIGURED) {
      statusEl.textContent = 'Atšaukimas internetu dar nesukonfigūruotas. Paskambink +370 666 51073.';
      statusEl.className = 'booking-status is-error';
      return;
    }
    const code = codeInput.value.trim();
    if (!code) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Atšaukiama…';
    statusEl.textContent = '';
    statusEl.className = 'booking-status';

    let freed = null;
    try {
      freed = await releaseSlotByCode(code);
    } catch (err) {
      console.error('Firestore klaida (atšaukimas):', err);
      submitBtn.disabled = false;
      submitBtn.textContent = 'Atšaukti laiką';
      statusEl.textContent = 'Nepavyko atšaukti. Pabandyk dar kartą arba paskambink +370 666 51073.';
      statusEl.className = 'booking-status is-error';
      return;
    }

    submitBtn.disabled = false;
    submitBtn.textContent = 'Atšaukti laiką';

    if (!freed) {
      statusEl.textContent = 'Tokio kodo nepavyko rasti — patikrink, ar teisingai įvedei, arba paskambink +370 666 51073.';
      statusEl.className = 'booking-status is-error';
      return;
    }

    form.reset();
    statusEl.textContent = `Laikas ${formatDateLT(freed.date)}, ${freed.hour} val. atšauktas — jis dabar vėl laisvas.`;
    statusEl.className = 'booking-status is-success';

    if (CONFIGURED) {
      try {
        await window.emailjs.send(emailjsConfig.serviceId, emailjsConfig.templateId, {
          action: 'Rezervacija atšaukta internetu',
          client_name: '—',
          client_phone: '—',
          service: '—',
          date: formatDateLT(freed.date),
          time: freed.hour,
          note: '—',
          extra_info: `Atšaukimo kodas: ${code.trim().toUpperCase()}`
        }, emailjsConfig.publicKey);
      } catch (err) {
        console.error('EmailJS klaida (atšaukimo pranešimas):', err);
      }
    }
  });
})();

// ---- "Already have a time, want to move it?" request --------------------

(function initChangeRequest() {
  const toggle = document.getElementById('changeToggle');
  const panel = document.getElementById('changePanel');
  const dateScroller = document.getElementById('changeDateScroller');
  const slotGrid = document.getElementById('changeSlotGrid');
  const form = document.getElementById('changeForm');
  if (!toggle || !panel || !dateScroller || !slotGrid || !form) return;

  const submitBtn = document.getElementById('changeSubmit');
  const statusEl = document.getElementById('changeStatus');
  const summaryEl = document.getElementById('changeSummary');

  let picker = null;

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    panel.hidden = open;
    if (!open && !picker) {
      if (!CONFIGURED) {
        slotGrid.innerHTML = '<p class="slot-grid__loading">Užklausų forma dar nesukonfigūruota — žr. BOOKING-SETUP.md</p>';
      }
      picker = createPicker({
        dateScroller, slotGrid, summaryEl, submitBtn,
        pickLabel: 'Naujas laikas:',
        noneLabel: 'Pasirink naują dieną ir laiką aukščiau.'
      });
      checkCooldown();
    }
  });

  function msSinceLastRequest() {
    const last = Number(localStorage.getItem(CHANGE_REQUEST_STORAGE_KEY) || 0);
    return Date.now() - last;
  }

  function checkCooldown() {
    if (msSinceLastRequest() < CHANGE_REQUEST_COOLDOWN_MS) {
      submitBtn.disabled = true;
      statusEl.textContent = 'Šiandien šiame naršyklėje jau siuntei prašymą pakeisti laiką. Jei reikia dar kartą, paskambink +370 666 51073.';
      statusEl.className = 'booking-status is-error';
      return true;
    }
    return false;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!picker) return;
    const date = picker.getDate();
    const time = picker.getTime();
    if (!date || !time) return;

    if (!CONFIGURED) {
      statusEl.textContent = 'Užklausų forma dar nesukonfigūruota. Paskambink tiesiogiai +370 666 51073.';
      statusEl.className = 'booking-status is-error';
      return;
    }
    if (checkCooldown()) return;
    if (form.website && form.website.value) return;

    const name = form.name.value.trim();
    const phone = form.phone.value.trim();
    const previous = form.previous.value.trim();
    const note = form.note.value.trim();

    if (previous.length > 80 || /[<>]/.test(previous)) {
      statusEl.textContent = 'Patikrink lauką "Koks laikas buvo sutartas anksčiau".';
      statusEl.className = 'booking-status is-error';
      return;
    }
    if (!validateContactFields({ name, phone, note, statusEl, statusClass: 'booking-status' })) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Siunčiama…';
    statusEl.textContent = '';
    statusEl.className = 'booking-status';

    try {
      await window.emailjs.send(emailjsConfig.serviceId, emailjsConfig.templateId, {
        action: 'Prašymas pakeisti laiką',
        client_name: name,
        client_phone: phone,
        service: '—',
        date: formatDateLT(date),
        time,
        note: note || '—',
        extra_info: previous ? `Ankstesnis laikas (kliento nurodytas): ${previous}` : 'Ankstesnis laikas nenurodytas.'
      }, emailjsConfig.publicKey);
    } catch (err) {
      console.error('EmailJS klaida:', err);
      submitBtn.disabled = false;
      submitBtn.textContent = 'Siųsti prašymą pakeisti';
      statusEl.textContent = 'Nepavyko išsiųsti prašymo. Pabandyk dar kartą arba paskambink +370 666 51073.';
      statusEl.className = 'booking-status is-error';
      return;
    }

    localStorage.setItem(CHANGE_REQUEST_STORAGE_KEY, String(Date.now()));
    form.reset();
    submitBtn.textContent = 'Siųsti prašymą pakeisti';
    statusEl.textContent = `Prašymas išsiųstas! Susisieksime patvirtinti naują laiką: ${formatDateLT(date)}, ${time} val.`;
    statusEl.className = 'booking-status is-success';
    picker.reset();
    checkCooldown();
  });
})();
