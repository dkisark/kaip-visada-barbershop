document.addEventListener("DOMContentLoaded", function () {
  var navToggle = document.getElementById("nav-toggle");
  var mainNav = document.querySelector(".main-nav");
  if (navToggle && mainNav) {
    navToggle.addEventListener("click", function () {
      mainNav.classList.toggle("open");
      navToggle.classList.toggle("open");
    });
  }

  var siteHeader = document.querySelector(".site-header");
  if (siteHeader) {
    var onScroll = function () {
      siteHeader.classList.toggle("scrolled", window.scrollY > 10);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  var fieldValidators = {
    name: function (value) {
      return value.trim().length > 0 ? "" : "Įveskite savo vardą.";
    },
    email: function (value) {
      var re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!value.trim()) return "Įveskite el. paštą.";
      return re.test(value.trim()) ? "" : "Įveskite teisingą el. pašto adresą.";
    },
    message: function (value) {
      return value.trim().length >= 5 ? "" : "Trumpai parašykite, ko reikia (bent kelis žodžius).";
    }
  };
  Object.keys(fieldValidators).forEach(function (id) {
    var input = document.getElementById(id);
    var errorEl = document.getElementById(id + "-error");
    if (!input || !errorEl) return;
    var validate = function () {
      var message = fieldValidators[id](input.value);
      if (message) {
        input.classList.add("is-invalid");
        input.classList.remove("is-valid");
        errorEl.textContent = message;
      } else {
        input.classList.remove("is-invalid");
        input.classList.add("is-valid");
        errorEl.textContent = "";
      }
    };
    input.addEventListener("blur", validate);
    input.addEventListener("input", function () {
      if (input.classList.contains("is-invalid")) validate();
    });
  });

  var contactForm = document.getElementById("contact-form");
  if (contactForm) {
    contactForm.addEventListener("submit", function (e) {
      var firstInvalid = null;
      Object.keys(fieldValidators).forEach(function (id) {
        var input = document.getElementById(id);
        var errorEl = document.getElementById(id + "-error");
        if (!input || !errorEl) return;
        var message = fieldValidators[id](input.value);
        if (message) {
          input.classList.add("is-invalid");
          input.classList.remove("is-valid");
          errorEl.textContent = message;
          if (!firstInvalid) firstInvalid = input;
        } else {
          input.classList.remove("is-invalid");
          input.classList.add("is-valid");
          errorEl.textContent = "";
        }
      });
      if (firstInvalid) {
        e.preventDefault();
        e.stopImmediatePropagation();
        firstInvalid.focus();
      }
    });
  }

  var revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && revealEls.length) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );
    revealEls.forEach(function (el) { observer.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("in-view"); });
  }
});
