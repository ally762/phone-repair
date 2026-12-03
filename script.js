/* =========================================================
   911 Phone Repair LLC — page interactions
   ========================================================= */
(function () {
  "use strict";
  document.documentElement.classList.add("js");

  /* ---------- Header + mobile menu ---------- */
  var header = document.getElementById("header");
  var nav = document.getElementById("nav");
  var menuBtn = document.getElementById("menuBtn");
  var mobileBar = document.querySelector(".mobile-bar");

  function onScroll() {
    var y = window.scrollY;
    header.classList.toggle("scrolled", y > 10);
    if (mobileBar) mobileBar.classList.toggle("show", y > window.innerHeight * 0.6);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  function setMenu(open) {
    nav.classList.toggle("open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  menuBtn.addEventListener("click", function () { setMenu(!nav.classList.contains("open")); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });
  window.addEventListener("resize", function () { if (window.innerWidth > 960) setMenu(false); });

  /* ---------- Service tabs ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  function selectTab(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(t.getAttribute("aria-controls"));
      panel.hidden = !on;
      panel.classList.toggle("is-active", on);
    });
    if (focus) tab.focus();
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { selectTab(tab); });
    tab.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") selectTab(tabs[(i + 1) % tabs.length], true);
      if (e.key === "ArrowLeft") selectTab(tabs[(i - 1 + tabs.length) % tabs.length], true);
    });
  });

  /* ---------- "Book" links prefill the form ---------- */
  var deviceSelect = document.getElementById("deviceSelect");
  var issueInput = document.getElementById("issueInput");
  document.querySelectorAll("[data-book]").forEach(function (link) {
    link.addEventListener("click", function () {
      var parts = link.getAttribute("data-book").split("|");
      deviceSelect.value = parts[0];
      if (!issueInput.value.trim()) issueInput.value = parts[1] + " — ";
      deviceSelect.closest(".field").classList.remove("invalid");
    });
  });

  /* ---------- Booking form ---------- */
  var form = document.getElementById("bookForm");
  var errorBox = document.getElementById("formError");
  var success = document.getElementById("formSuccess");

  form.addEventListener("input", function (e) {
    var field = e.target.closest(".field");
    if (field) field.classList.remove("invalid");
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var missing = [];
    form.querySelectorAll("[required]").forEach(function (el) {
      var bad = !el.value.trim();
      el.closest(".field").classList.toggle("invalid", bad);
      if (bad) missing.push(el);
    });
    if (missing.length) {
      errorBox.textContent = "Please fill in the highlighted fields.";
      missing[0].focus();
      return;
    }
    errorBox.textContent = "";

    var endpoint = form.getAttribute("data-endpoint");
    var showSuccess = function () {
      form.hidden = true;
      success.hidden = false;
    };

    if (!endpoint) { showSuccess(); return; } // no backend connected yet

    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    fetch(endpoint, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error(); showSuccess(); })
      .catch(function () { errorBox.textContent = "Something went wrong. Please call us instead."; })
      .then(function () { btn.disabled = false; });
  });

  /* ---------- Hours: highlight today ---------- */
  var today = new Date().getDay();
  document.querySelectorAll("#hours [data-days]").forEach(function (row) {
    if (row.getAttribute("data-days").split(",").map(Number).indexOf(today) !== -1) row.classList.add("today");
  });

  /* ---------- Reveal on scroll ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add("in"); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    reveals.forEach(function (el, i) {
      el.style.transitionDelay = (i % 4) * 70 + "ms";
      io.observe(el);
    });
  } else {
    reveals.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- Hero status card follows the 3D story ---------- */
  var statusText = document.getElementById("statusText");
  var statusLabel = document.getElementById("statusLabel");
  var statusIcon = document.getElementById("statusIcon");
  var states = [
    { label: "Status", text: "Technician on the way", icon: "#i-van", cls: "" },
    { label: "Status", text: "Repair in progress", icon: "#i-clock", cls: "amber" },
    { label: "Status", text: "Repaired · Ready to go", icon: "#i-check", cls: "green" }
  ];
  window.addEventListener("repairphase", function (e) {
    var s = states[e.detail.phase];
    if (!s) return;
    statusLabel.textContent = s.label;
    statusText.textContent = s.text;
    statusIcon.className = "fc-icon" + (s.cls ? " " + s.cls : "");
    statusIcon.querySelector("use").setAttribute("href", s.icon);
  });

  /* ---------- Footer year ---------- */
  document.getElementById("year").textContent = new Date().getFullYear();
})();
