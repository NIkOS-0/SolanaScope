const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const langs = ["en", "ru", "sr-Latn", "de", "zh-Hans"],
  names = ["English", "Русский", "Srpski", "Deutsch", "简体中文"];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const doc = document.documentElement;
let lang = 0,
  step = 0,
  form = 0;
function save(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch {}
}
function get(k) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
const t = (key) => dictionary[key].split("|")[lang];
let timer;
function stopExample() {
  clearInterval(timer);
  timer = null;
  $("#run").textContent = t("run");
  $(".machine").classList.remove("running");
}
$("#run").onclick = () => {
  if (timer) {
    stopExample();
    return;
  }
  example(0);
  $("#run").textContent = t("stop");
  $(".machine").classList.add("running");
  timer = setInterval(() => {
    example(step + 1);
    if (step === 3) stopExample();
  }, 2900);
};
function example(n) {
  step = n;
  all(".steps button").forEach((el, i) =>
    el.setAttribute("aria-pressed", i === n),
  );
  $("#example").textContent = [
    t("query"),
    "relative_volume ≥ 3×\n−5% ≤ Δ price ≤ 5%\nliquidity > $50,000",
    t("cascade"),
    t("proof"),
  ][n];
  if (!motion.matches)
    $("#example").animate(
      [
        { transform: "translateY(12px)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 360 },
    );
}
function translate(n) {
  lang = n;
  doc.lang = langs[n];
  save("scopeLang", langs[n]);
  document.title = "SolanaScope — " + t("headline") + " " + t("accent");
  $("meta[name=description]").content = t("lead");
  all("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t)));
  $("#lang span").textContent = langs[n].slice(0, 2).toUpperCase();
  const labels = t("ui").split(";");
  ["#lang", "#theme", "#burger", "#back", "#next", ".close", ".art"].forEach(
    (id, i) => {
      $(id).setAttribute("aria-label", labels[i]);
      $(id).title = labels[i];
    },
  );
  $(".screen").setAttribute("aria-label", t("watch") + " · SolanaScope");
  $("#choices").innerHTML = names
    .map(
      (v, i) =>
        '<button lang="' +
        langs[i] +
        '" aria-pressed="' +
        (i === n) +
        '">' +
        v +
        "</button>",
    )
    .join("");
  all("#choices button").forEach(
    (b, i) =>
      (b.onclick = () => {
        menu(false);
        translate(i);
        $("#lang").focus();
      }),
  );
  $(".steps").innerHTML = [0, 1, 2, 3]
    .map(
      (i) =>
        "<button><small>0" + (i + 1) + "</small>" + t("step" + i) + "</button>",
    )
    .join("");
  stopExample();
  all(".steps button").forEach(
    (b, i) =>
      (b.onclick = () => {
        stopExample();
        example(i);
      }),
  );
  example(step);
  $(".grid").innerHTML = [
    "SPL / Token-2022",
    "Mobile Wallet Adapter",
    "Solana Seeker",
  ]
    .map(
      (v, i) =>
        '<section><svg viewBox="0 0 32 32"><path d="' +
        [
          "M16 2 29 9v14l-13 7-13-7V9Z M3 9l13 7 13-7M16 16v14",
          "M27 11V7H3V26H27V11H17V20H27 M21 15h2 M3 7L20 2v5",
          "M8 2H24V30H8Z M13 26h6 M13 7h6",
        ][i] +
        '"/></svg><h3>' +
        v +
        "</h3><p>" +
        t("c" + i) +
        "</p></section>",
    )
    .join("");
  $(".rows").innerHTML = [0, 1, 2, 3]
    .map(
      (i) =>
        "<details " +
        (!i ? "open" : "") +
        "><summary><small>M" +
        (i + 1) +
        "</small>" +
        t("m" + i) +
        "</summary><p>" +
        t("r" + i) +
        "</p></details>",
    )
    .join("");
  $(".budget").innerHTML = [
    "CoinGecko Analyst",
    t("b1"),
    "Solana RPC · Helius",
    t("b3"),
    t("b4"),
    t("b5"),
  ]
    .map(
      (v, i) =>
        "<div><span>" +
        v +
        "</span><strong>" +
        ["$774", "$372", "$147", "$150", "$2,000–3,000", t("share")][i] +
        "</strong></div>",
    )
    .join("");
}
function menu(open) {
  $("#choices").hidden = !open;
  $("#lang").setAttribute("aria-expanded", open);
}
function nav(open) {
  $("#nav").classList.toggle("open", open);
  $("#burger").setAttribute("aria-expanded", open);
}
$("#lang").onclick = () => menu($("#choices").hidden);
$("#burger").onclick = () => nav(!$("#nav").classList.contains("open"));
document.addEventListener("click", (e) => {
  if (!e.target.closest(".local")) menu(false);
  if (!e.target.closest("#burger")) nav(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    menu(false);
    nav(false);
  }
});
translate(
  Math.max(
    0,
    langs.indexOf(
      get("scopeLang") ||
        langs.find((s) => s.startsWith(navigator.language.slice(0, 2))),
    ),
  ),
);
function themeIcon() {
  $("#theme use").setAttribute(
    "href",
    doc.dataset.theme === "light" ? "#moon" : "#sun",
  );
}
themeIcon();
$("#theme").onclick = (e) => {
  const swap = () => {
    doc.dataset.theme = doc.dataset.theme === "light" ? "dark" : "light";
    save("scopeTheme", doc.dataset.theme);
    themeIcon();
    stars();
  };
  if (!document.startViewTransition || motion.matches) {
    swap();
    return;
  }
  const { clientX: x, clientY: y } = e;
  const transition = document.startViewTransition(swap);
  transition.ready
    .then(() =>
      doc.animate(
        {
          clipPath: [
            "circle(0px at " + x + "px " + y + "px)",
            "circle(" +
              Math.hypot(innerWidth, innerHeight) +
              "px at " +
              x +
              "px " +
              y +
              "px)",
          ],
        },
        {
          duration: 690,
          easing: "cubic-bezier(.28,.74,.24,1)",
          pseudoElement: "::view-transition-new(root)",
        },
      ),
    )
    .catch(() => {});
};
function shape(delta) {
  form = (form + delta + 3) % 3;
  $(".track").style.setProperty("--step", form * 100 + "%");
  $(".fig").textContent = "0" + (form + 1);
  $(".backup").style.setProperty(
    "--still",
    "url(assets/form" + form + ".webp)",
  );
  $(".art").dispatchEvent(new CustomEvent("shape", { detail: form }));
}
$("#next").onclick = () => shape(1);
$("#back").onclick = () => shape(-1);
$(".art").onkeydown = (e) => {
  if (["Enter", " ", "ArrowRight", "ArrowLeft"].includes(e.key)) {
    e.preventDefault();
    shape(e.key === "ArrowLeft" ? -1 : 1);
  }
};
$(".art").onclick = () => {
  if (!$(".art").classList.contains("ready")) shape(1);
};
const dialog = $("dialog"),
  film = $("video");
all("[data-film]").forEach(
  (b) =>
    (b.onclick = () => {
      dialog.showModal();
      film.play().catch(() => {});
    }),
);
dialog.onclick = (e) => {
  if (e.target === dialog || e.target.closest(".close")) dialog.close();
};
dialog.onclose = () => film.pause();
const observer = new IntersectionObserver(
  (list) =>
    list.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("seen");
        observer.unobserve(e.target);
      }
    }),
  { threshold: 0.08 },
);
all(".product,.block h2,.machine,.grid,.rows,.budget,.closing").forEach(
  (el) => {
    el.classList.add("reveal");
    observer.observe(el);
  },
);
const links = all("nav a");
function scrollUpdate() {
  $(".progress").style.scale =
    scrollY / Math.max(1, doc.scrollHeight - innerHeight) + " 1";
  let current = links
    .filter((a) => $(a.hash).getBoundingClientRect().top < innerHeight * 0.42)
    .pop();
  links.forEach((a) => a.classList.toggle("active", a === current));
}
addEventListener("scroll", scrollUpdate, { passive: true });
scrollUpdate();
all(".show,.art").forEach((box) => {
  box.addEventListener("pointermove", (e) => {
    if (motion.matches) return;
    const b = box.getBoundingClientRect(),
      x = (e.clientX - b.left) / b.width - 0.5,
      y = (e.clientY - b.top) / b.height - 0.5;
    for (const [k, v] of Object.entries({
      rx: -20 * y + "deg",
      ry: 28 * x + "deg",
      mx: x * 40 + "px",
      my: y * 40 + "px",
    }))
      box.style.setProperty("--" + k, v);
  });
  box.addEventListener("pointerleave", () => box.removeAttribute("style"));
});
function stars() {
  const c = $("#field"),
    ctx = c.getContext("2d"),
    w = (c.width = c.clientWidth),
    h = (c.height = c.clientHeight);
  let seed = 31;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = doc.dataset.theme === "light" ? "#5534bd" : "#ddd6ff";
  for (let i = 0; i < w * 0.45; i++) {
    const x = w * rnd(),
      y = h * rnd(),
      r = rnd();
    ctx.globalAlpha = (x / w < 0.42 ? 0.13 : 0.6) * r;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.93, 0, Math.PI * 2);
    ctx.fill();
    if (i % 26 === 0) {
      ctx.fillRect(x - 3, y, 7, 0.8);
      ctx.fillRect(x, y - 3, 0.8, 7);
    }
  }
}
new ResizeObserver(stars).observe($(".hero"));
stars();
// Trace the path from the click to the next anchor as the page scrolls.
all('a[href^="#"]').forEach((link) =>
  link.addEventListener("click", (e) => {
    if (motion.matches || !e.detail || e.ctrlKey || e.metaKey) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS(svg.namespaceURI, "path");
    svg.classList.add("trace");
    svg.setAttribute("aria-hidden", "true");
    const x = e.clientX,
      y = e.clientY,
      end = $(link.hash).getBoundingClientRect().top < 0 ? 0 : innerHeight;
    path.setAttribute(
      "d",
      `M${x} ${y} C ${x} ${(y + end) / 2} ${innerWidth * 0.05} ${(y + end) / 2} ${innerWidth * 0.05} ${end}`,
    );
    path.setAttribute("pathLength", "1");
    svg.append(path);
    document.body.append(svg);
    const anim = path.animate(
      [
        { strokeDashoffset: 1, opacity: 0.9 },
        { strokeDashoffset: 0, opacity: 0.72, offset: 0.6 },
        { strokeDashoffset: -1, opacity: 0 },
      ],
      { duration: 780, easing: "ease-in-out" },
    );
    anim.onfinish = () => svg.remove();
  }),
);
// The pre-rendered artwork and selector also work without WebGL.
if (
  $("#gl").getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  })
) {
  import("./scene.js").catch(() => $(".art").classList.remove("ready"));
}
