document.addEventListener("DOMContentLoaded", function () {
  var form = document.getElementById("contact-form");
  var note = document.getElementById("form-note");

  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      note.textContent = "Ačiū! Žinutė gauta — susisieksime per 1 darbo dieną.";
      form.reset();
    });
  }

  var navToggle = document.getElementById("nav-toggle");
  var mainNav = document.querySelector(".main-nav");
  if (navToggle && mainNav) {
    navToggle.addEventListener("click", function () {
      mainNav.classList.toggle("open");
      navToggle.classList.toggle("open");
    });
  }
});
