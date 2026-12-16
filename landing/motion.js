// Optional choreography. The content and controls work without this layer.
(() => {
  const ease = "cubic-bezier(.17,.82,.21,1)";
  const spring = "cubic-bezier(.23,1.28,.34,1)";
  const active = new Set();
  function play(node, frames, duration, delay = 0, easing = ease) {
    if (motion.matches || !node) return;
    const anim = node.animate(frames, {
      duration,
      delay,
      easing,
      fill: "backwards",
    });
    active.add(anim);
    anim.onfinish = anim.oncancel = () => active.delete(anim);
    return anim;
  }
  function cascade(nodes, shift = 32, interval = 78) {
    Array.from(nodes).forEach((node, i) =>
      play(
        node,
        {
          translate: ["0 " + shift + "px", "0 0"],
          opacity: [0.08, 1],
        },
        670,
        i * interval,
      ),
    );
  }
  function headline() {
    const target = $("h1 span");
    const parts = target.textContent.split(/(\s+)/u);
    // Preserve the browser's word boundaries, including Chinese line breaking.
    if (lang === 4)
      parts.splice(0, parts.length, ...Array.from(target.textContent));
    const fragments = parts.map((part) => {
      if (!part.trim()) return part;
      const word = document.createElement("span");
      word.textContent = part;
      word.className = "word";
      return word;
    });
    target.replaceChildren(...fragments);
    all(".word").forEach((el, i) =>
      play(
        el,
        {
          clipPath: ["inset(0 -8% 100% -8%)", "inset(-12% -8% -20% -8%)"],
          transform: ["translateY(.48em) rotate(4deg)", "none"],
        },
        710,
        55 * i,
      ),
    );
    play(
      $("h1 em"),
      {
        clipPath: ["inset(-15% 100% -10% 0)", "inset(-15% -5% -10% 0)"],
        translate: ["0 .24em", "0 0"],
      },
      850,
      175,
    );
  }
  headline();
  document.addEventListener("scope:language", () => {
    if (scrollY < innerHeight) headline();
    updateScroll();
  });
  const art = $(".art");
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
  art.addEventListener("shape", () => {
    play($(".fig"), { translate: ["0 11px", "0 0"], opacity: [0, 1] }, 550);
    play(
      $(".orbits"),
      { scale: [1, 1.18, 1], rotate: ["0deg", "17deg", "0deg"] },
      1000,
      0,
      "ease-in-out",
    );
    if (!art.classList.contains("ready"))
      play(
        $(".backup"),
        { scale: [0.76, 1], opacity: [0.3, 1] },
        650,
        0,
        spring,
      );
  });

  // Read geometry before setting compositor transforms. Never hijack native scroll.
  const hero = $(".hero"),
    desktop = $(".desktop"),
    phones = $(".phones");
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  let frame = 0;
  function updateScroll() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const bounds = hero.getBoundingClientRect();
      const progress = motion.matches
        ? 0
        : clamp(-bounds.top / bounds.height, 0, 1);
      const cards = [desktop, phones].map((box) => {
        const r = box.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return null;
        return [
          box,
          clamp(
            (innerHeight - r.top - r.bottom) / (innerHeight + r.height),
            -1,
            1,
          ),
        ];
      });
      art.dispatchEvent(new CustomEvent("travel", { detail: progress }));
      hero.style.setProperty("--exit", progress);
      for (const pair of cards)
        if (pair) pair[0].parentElement.style.setProperty("--drift", pair[1]);
    });
  }
  ["resize", "scroll", "pageshow"].forEach((event) =>
    addEventListener(event, updateScroll, { passive: true }),
  );
  new ResizeObserver(updateScroll).observe(document.body);
  motion.addEventListener("change", () => {
    if (motion.matches) for (const animation of active) animation.cancel();
    updateScroll();
  });
  updateScroll();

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
  function plotStep(n) {
    plot.dataset.phase = n;
    play(
      plot.querySelector("path"),
      { strokeDashoffset: [1, 0] },
      1050,
      0,
      "ease-in-out",
    );
    plot.querySelectorAll("rect").forEach((bar, i) => {
      play(bar, { scale: ["1 .02", "1 1"] }, 490, 14 * i, spring);
    });
  }
  document.addEventListener("scope:step", (e) => plotStep(e.detail));
  function enter(node) {
    if (node.matches("h2")) {
      play(
        node,
        {
          clipPath: ["inset(0 -3% 100% -3%)", "inset(-10% -3% -22% -3%)"],
          translate: ["0 .35em", "0 0"],
        },
        780,
      );
    } else if (node.matches(".phones")) {
      node.querySelectorAll("img").forEach((image, i) => {
        const from = [
          "translateX(1%) rotate(3deg)",
          "translateX(-1%) rotate(-3deg)",
          "translateY(40%) rotateX(28deg)",
        ][i];
        play(
          image,
          [
            { transform: from, opacity: 0.25 },
            { transform: getComputedStyle(image).transform, opacity: 1 },
          ],
          960,
          [140, 220, 0][i],
          spring,
        );
      });
    } else if (node.matches(".desktop")) {
      play(
        $(".screen"),
        { scale: [0.7, 1], rotate: ["-11deg", "0deg"], opacity: [0.15, 1] },
        980,
        0,
        spring,
      );
    } else if (node.matches(".machine")) {
      cascade(node.querySelectorAll(".steps button"), 28);
      play(
        $(".terminal"),
        {
          transform: [
            "perspective(900px) rotateY(-15deg) translateY(40px)",
            "none",
          ],
          opacity: [0.12, 1],
        },
        780,
      );
      plotStep(step);
    } else if (node.matches(".grid")) {
      cascade(node.children, 52, 120);
      node.querySelectorAll("path").forEach((path, i) => {
        path.setAttribute("pathLength", "1");
        play(path, { strokeDasharray: ["0 1", "1 1"] }, 980, i * 145);
      });
    } else if (node.matches(".budget")) {
      cascade(node.children, 18, 70);
      node.querySelectorAll("strong").forEach((value, i) => {
        play(
          value,
          {
            clipPath: ["inset(0 0 100% 0)", "inset(-10% 0 -10% 0)"],
            translate: ["0 60%", "0 0"],
          },
          540,
          80 * i + 130,
        );
      });
    } else if (node.matches(".kicker")) {
      play(node, { opacity: [0, 1], translate: ["-18px 0", "0 0"] }, 650);
    } else cascade(node.children);
  }
  // Rearm only after leaving by more than the reveal translation. A heading
  // touching the viewport edge must never retrigger its own animation.
  const played = new WeakSet();
  const reset = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (!entry.isIntersecting) played.delete(entry.target);
    },
    { rootMargin: "100px 0px" },
  );
  const scenes = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        target.classList.toggle("in-view", isIntersecting);
        if (
          isIntersecting &&
          target !== hero &&
          !motion.matches &&
          !played.has(target)
        ) {
          played.add(target);
          enter(target);
        }
      }
    },
    { rootMargin: "0px 0px -4% 0px" },
  );
  all(
    ".hero,.block h2,.closing h2,.closing .actions,.show,.copy,.machine,.grid,.rows,.budget,.block > .kicker,.tint .wrap > .kicker",
  ).forEach((el) => {
    scenes.observe(el);
    reset.observe(el);
  });

  // Magnetic controls and a short radial pressure wave at the actual pointer.
  all(".btn,.cycling button,#run").forEach((btn) => {
    btn.addEventListener("pointermove", (e) => {
      if (motion.matches || e.pointerType !== "mouse") return;
      const rect = btn.getBoundingClientRect();
      btn.style.setProperty(
        "--pull-x",
        ((e.clientX - rect.left) / rect.width - 0.5) * 11 + "px",
      );
      btn.style.setProperty(
        "--pull-y",
        ((e.clientY - rect.top) / rect.height - 0.5) * 9 + "px",
      );
    });
    btn.addEventListener("pointerleave", () => {
      btn.style.removeProperty("--pull-x");
      btn.style.removeProperty("--pull-y");
    });
  });
  document.addEventListener("pointerdown", (event) => {
    const button = event.target.closest(
      ".btn,.cycling button,#run,.steps button,.art",
    );
    if (!button || motion.matches || event.button !== 0) return;
    const rect = button.getBoundingClientRect();
    const ring = document.createElement("span");
    ring.className = "pressure";
    ring.setAttribute("aria-hidden", "true");
    ring.style.left = event.clientX - rect.left + "px";
    ring.style.top = event.clientY - rect.top + "px";
    button.append(ring);
    const ripple = play(ring, { scale: [0.01, 1], opacity: [0.9, 0] }, 760);
    ripple.finished.then(
      () => ring.remove(),
      () => ring.remove(),
    );
  });
  dialog.addEventListener("close", () =>
    play(
      document.activeElement?.closest("[data-film]"),
      { scale: [0.94, 1] },
      450,
      0,
      spring,
    ),
  );
})();
