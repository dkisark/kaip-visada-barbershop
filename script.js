(function () {
  document.documentElement.classList.add('js');

  // Booking needs booking.js, which browsers refuse to run when the page is
  // opened as a bare file (file://) instead of through a server — a security
  // rule, not a bug. This script is a plain, non-module script, so it still
  // runs even then, which means it's the one place that can actually tell
  // the visitor why the date/time pickers below are staying empty, instead
  // of leaving them looking silently broken forever.
  if (window.location.protocol === 'file:') {
    var msg = '<p class="slot-grid__loading">Ši svetainė atidaryta tiesiogiai iš failo, todėl rezervacijos langelis neveikia — ' +
      'paleisk ją per serverį (žr. BOOKING-SETUP.md) arba paskambink +370 666 51073.</p>';
    ['dateScroller', 'changeDateScroller'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = msg;
    });
  }

  var header = document.getElementById('siteHeader');
  var navToggle = document.getElementById('navToggle');
  var mainNav = document.getElementById('mainNav');
  var toTop = document.getElementById('toTop');
  var yearEl = document.getElementById('year');

  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* header shrink + back-to-top visibility on scroll */
  function onScroll() {
    var scrolled = window.scrollY > 40;
    header.classList.toggle('is-scrolled', scrolled);
    toTop.classList.toggle('is-visible', window.scrollY > 600);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  toTop.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* mobile nav toggle */
  function closeNav() {
    navToggle.setAttribute('aria-expanded', 'false');
    mainNav.classList.remove('is-open');
    document.body.style.overflow = '';
  }
  function openNav() {
    navToggle.setAttribute('aria-expanded', 'true');
    mainNav.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }
  navToggle.addEventListener('click', function () {
    var isOpen = navToggle.getAttribute('aria-expanded') === 'true';
    isOpen ? closeNav() : openNav();
  });
  mainNav.querySelectorAll('[data-nav]').forEach(function (link) {
    link.addEventListener('click', closeNav);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeNav();
  });

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* price cards: tap/click to jump straight to booking with that service
     pre-selected. Deliberately uses the `click` event only — never
     touchstart/touchmove — since browsers already withhold `click` for a
     touch that turns into a scroll/swipe, so this can't misfire while
     someone is just scrolling past the price list on a phone. */
  var serviceSelect = document.getElementById('bService');
  var bookingSection = document.getElementById('rezervacija');
  document.querySelectorAll('.ticket[data-service]').forEach(function (card) {
    function activate() {
      if (serviceSelect) {
        serviceSelect.value = card.dataset.service;
        serviceSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (bookingSection) {
        bookingSection.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    }
    card.addEventListener('click', activate);
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
  });

  /* scroll reveal */
  var revealEls = document.querySelectorAll('.reveal, .reveal-stagger');

  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -60px 0px' });

    revealEls.forEach(function (el) { io.observe(el); });

    // Safety net: content must never stay permanently invisible just because
    // an enhancement layer failed to fire (a stalled tab, an odd browser
    // extension, whatever). If anything is still hidden a few seconds after
    // load, show it — a missed fade-in is a trivial cosmetic loss, a blank
    // page is not.
    setTimeout(function () {
      revealEls.forEach(function (el) { el.classList.add('is-visible'); });
    }, 2500);
  }
})();
