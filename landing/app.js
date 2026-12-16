// Landing interactions: mobile nav, scroll reveal, active section highlight.

(function () {
  "use strict";

  var navToggle = document.getElementById("navToggle");
  var navLinks = document.getElementById("navLinks");

  if (navToggle && navLinks) {
    navToggle.addEventListener("click", function () {
      var open = navLinks.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    navLinks.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        navLinks.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  var reveals = document.querySelectorAll(".reveal");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduced || !("IntersectionObserver" in window)) {
    reveals.forEach(function (el) { el.classList.add("visible"); });
  } else {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    reveals.forEach(function (el) { revealObserver.observe(el); });
  }

  var sections = [
    { id: "ecosystem", link: null },
    { id: "scope", link: null },
    { id: "surf", link: null },
    { id: "engine", link: null },
    { id: "solana", link: null },
    { id: "roadmap", link: null },
    { id: "funding", link: null }
  ];

  sections.forEach(function (s) {
    s.el = document.getElementById(s.id);
    s.link = navLinks ? navLinks.querySelector('a[href="#' + s.id + '"]') : null;
  });

  if ("IntersectionObserver" in window) {
    var sectionObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var match = sections.filter(function (s) { return s.el === entry.target; })[0];
          if (!match || !match.link) return;
          if (entry.isIntersecting) {
            sections.forEach(function (s) { if (s.link) s.link.classList.remove("active"); });
            match.link.classList.add("active");
          }
        });
      },
      { rootMargin: "-40% 0px -55% 0px" }
    );
    sections.forEach(function (s) { if (s.el) sectionObserver.observe(s.el); });
  }
})();
