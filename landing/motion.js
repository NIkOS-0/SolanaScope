(() => {
  // Keep the moving contour lines to the sides of the final call to action.
  const ribbons = [0, 1].map((side) => {
    const paths = Array.from({ length: 22 }, (_, i) => {
      const y = i * 6;
      return `<path d="M-130 ${89 + y} C160 ${80 - y},192 ${460 - y},590 242 S1000 ${410 - y * 1.9},1320 ${240 + y}"/>`;
    });
    return (
      '<g opacity="' + (side ? 0.38 : 0.9) + '">' + paths.join("") + "</g>"
    );
  });
  $(".closing").insertAdjacentHTML(
    "beforeend",
    '<svg aria-hidden="true" class="contours" viewBox="0 0 1200 420" preserveAspectRatio="none">' +
      ribbons.join("") +
      "</svg>",
  );
  // A schematic of the example query, never a feed of live prices.
  const plot = $(".plot");
  const volumes = [
    7, 11, 6, 7, 12, 11, 9, 13, 8, 11, 8, 11, 14, 12, 10, 8, 12, 10, 13, 8, 14,
    10, 12, 11, 18, 22, 16, 21, 19, 27, 33, 31, 35, 38, 32, 40,
  ];
  plot.innerHTML =
    '<svg viewBox="0 0 360 65" preserveAspectRatio="none">' +
    volumes
      .map(
        (h, i) =>
          '<rect x="' +
          (i * 10 + 1) +
          '" y="' +
          (63 - h) +
          '" width="6" rx="1.5" height="' +
          h +
          '"/>',
      )
      .join("") +
    '<path pathLength="1" d="M0 21 12 25 20 18 38 18 54 9 71 17 80 15 95 24 114 20 123 24 151 13 164 18 183 15 192 22 207 16 224 14 235 7 247 13 265 10 285 17 295 14 302 19 313 21 327 14 344 15 353 19 360 18"/></svg>';

  const setPhase = (n) => (plot.dataset.phase = n);
  setPhase(step);
  document.addEventListener("scope:step", (e) => setPhase(e.detail));
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      if (motion.matches) continue;
      const a = entry.target.animate(
        { opacity: [0.78, 1], translate: ["0 6px", "0 0"] },
        { duration: 950, easing: "ease-out" },
      );
      const cancel = () => a.cancel();
      motion.addEventListener("change", cancel, { once: true });
      a.onfinish = () => motion.removeEventListener("change", cancel);
    }
  });
  all(".block h2,.copy,.grid,.closing h2").forEach((node) =>
    observer.observe(node),
  );
})();
