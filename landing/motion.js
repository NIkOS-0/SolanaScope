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
  const ease = "cubic-bezier(.22,.62,.28,1)";
  const flowing = "cubic-bezier(.35,0,.25,1)";
  const active = new Map();
  function play(node, frames, duration, delay = 0, easing = ease) {
    if (motion.matches || !node) return;
    active.get(node)?.cancel();
    const animation = node.animate(frames, {
      duration,
      delay,
      easing,
      fill: "backwards",
    });
    active.set(node, animation);
    animation.onfinish = animation.oncancel = () => {
      if (active.get(node) === animation) active.delete(node);
    };
  }
  function lift(node, y, delay = 0, opacity = 0.38, duration = 1080) {
    play(
      node,
      { opacity: [opacity, 1], translate: ["0 " + y + "px", "0 0"] },
      duration,
      delay,
    );
  }
  function stagger(nodes, spacing = 80, offset = 0) {
    Array.from(nodes).forEach((node, i) =>
      lift(node, 12, offset + i * spacing),
    );
  }
  const hero = $(".hero"),
    art = $(".art"),
    accent = $("h1 em");
  // Keep a continuous gradient across the animated words, even after reflow.
  function alignInk() {
    const words = Array.from(accent.children);
    if (!words.length) return;
    const size = accent.offsetWidth + "px " + accent.offsetHeight + "px";
    const offsets = words.map(
      (el) => -el.offsetLeft + "px " + -el.offsetTop + "px",
    );
    words.forEach((el, i) => {
      el.style.backgroundSize = size;
      el.style.backgroundPosition = offsets[i];
    });
  }
  function introWords() {
    if (motion.matches || scrollY > hero.offsetHeight) return;
    const parts =
      lang === 4
        ? Array.from(accent.textContent)
        : accent.textContent.split(/(\s+)/u);
    accent.replaceChildren(
      ...parts.map((part) => {
        if (!part.trim()) return part;
        const word = document.createElement("span");
        word.textContent = part;
        return word;
      }),
    );
    alignInk();
    lift($("h1 > span"), 13, 95, 0.18, 1140);
    Array.from(accent.children).forEach((word, i) =>
      lift(word, 14, 210 + i * (lang === 4 ? 48 : 95), 0.13, 1050),
    );
  }
  new ResizeObserver(alignInk).observe(accent);
  document.fonts.ready.then(alignInk);
  introWords();
  document.addEventListener("scope:language", introWords);
  lift($(".bar"), -5, 0, 0.56);
  lift($(".eyebrow"), 7, 10, 0.32);
  lift($(".intro p"), 11, 370, 0.22);
  stagger(all(".intro .actions > *"), 85, 470);
  lift($(".footline"), 6, 580, 0.24);
  play(art, { opacity: [0.22, 1], scale: [0.961, 1] }, 1520, 50, flowing);
  play(
    $(".orbits"),
    { opacity: [0, 1], rotate: ["-9deg", "0deg"], scale: [0.89, 1] },
    2050,
    60,
    flowing,
  );

  function drawLine(path, duration, delay = 0) {
    path.setAttribute("pathLength", "1");
    play(path, { strokeDasharray: ["0 1", "1 1"] }, duration, delay, flowing);
  }
  function enter(node) {
    if (node.matches("h2")) {
      play(
        node,
        {
          translate: ["0 15px", "0 0"],
          opacity: [0.25, 1],
          clipPath: ["inset(-14% -6% 22% -6%)", "inset(-14% -6% -24% -6%)"],
        },
        1200,
      );
    } else if (node.matches(".show")) {
      // The player itself stays flat. Only its outer frame eases into place.
      play(node, { opacity: [0.52, 1], scale: [0.978, 1] }, 1320);
      lift(node.querySelector(".transport"), 5, 100, 0.58);
    } else if (node.matches(".machine")) {
      stagger(node.querySelectorAll(".steps button"));
      lift($(".terminal"), 14, 70);
    } else if (node === plot) {
      drawLine(plot.querySelector("path"), 1750);
      plot.querySelectorAll("rect").forEach((bar, i) => {
        play(bar, { scale: ["1 .16", "1 1"] }, 1000, 120 + 17 * i, flowing);
      });
    } else if (node.matches(".grid")) {
      stagger(node.children, 125);
      node
        .querySelectorAll("path")
        .forEach((path, i) => drawLine(path, 1420, i * 130));
    } else if (node.matches(".budget")) {
      stagger(node.children, 68);
      node.querySelectorAll("strong").forEach((value, i) => {
        play(
          value,
          { opacity: [0.3, 1], translate: ["0 5px", "0 0"] },
          970,
          100 + 68 * i,
        );
      });
    } else if (node.matches(".kicker")) {
      play(node, { opacity: [0.3, 1], translate: ["-8px 0", "0 0"] }, 1100);
    } else stagger(node.children);
  }
  // Rearm well outside the viewport so a reversal near the edge cannot flash.
  const played = new WeakSet();
  const reset = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (!entry.isIntersecting) played.delete(entry.target);
    },
    { rootMargin: "160px 0px" },
  );
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      target.classList.toggle("in-view", isIntersecting);
      if (
        !isIntersecting ||
        played.has(target) ||
        motion.matches ||
        target === hero
      )
        continue;
      played.add(target);
      enter(target);
    }
  });
  all(
    ".hero,.block h2,.closing h2,.closing .actions,.show,.copy,.machine,.plot,.grid,.rows,.budget,.block .kicker:not(.copy .kicker)",
  ).forEach((node) => {
    reset.observe(node);
    observer.observe(node);
  });

  // A time-based low-pass filter smooths wheel steps without changing scroll speed.
  const layers = [hero, ...all(".show")].map((node) => ({
    node,
    current: 0,
    target: 0,
  }));
  let frame = 0,
    previous = 0,
    dirty = true;
  function tick(now) {
    frame = 0;
    const dt = previous ? Math.min(50, now - previous) : 16;
    previous = now;
    const blend = 1 - Math.exp(-dt / 145);
    if (dirty) {
      for (const layer of layers) {
        const rect = (
          layer.node === hero ? hero : layer.node.parentElement
        ).getBoundingClientRect();
        layer.target =
          layer.node === hero
            ? Math.min(1, Math.max(0, -rect.top / rect.height))
            : Math.max(
                -1,
                Math.min(
                  1,
                  (innerHeight - rect.top - rect.bottom) /
                    (innerHeight + rect.height),
                ),
              );
      }
      dirty = false;
    }
    let moving = false;
    for (const layer of layers) {
      const delta = layer.target - layer.current;
      if (!delta) continue;
      if (Math.abs(delta) < 0.001) layer.current = layer.target;
      else {
        layer.current += delta * blend;
        moving = true;
      }
      layer.node.style.setProperty("--drift", layer.current.toFixed(4));
      if (layer.node === hero)
        art.dispatchEvent(new CustomEvent("travel", { detail: layer.current }));
    }
    if (moving) frame = requestAnimationFrame(tick);
    else previous = 0;
  }
  function scroll() {
    dirty = true;
    if (!motion.matches && !frame) frame = requestAnimationFrame(tick);
  }
  addEventListener("scroll", scroll, { passive: true });
  addEventListener("resize", scroll);
  new ResizeObserver(scroll).observe(document.body);
  motion.addEventListener("change", () => {
    if (!motion.matches) {
      scroll();
      return;
    }
    active.forEach((a) => a.cancel());
    cancelAnimationFrame(frame);
    frame = previous = 0;
    for (const layer of layers) {
      layer.current = layer.target = 0;
      layer.node.style.removeProperty("--drift");
    }
    art.dispatchEvent(new CustomEvent("travel", { detail: 0 }));
  });
  scroll();
})();
