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
  }, 4600);
};
function example(n) {
  step = n;
  document.dispatchEvent(new CustomEvent("scope:step", { detail: n }));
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
        { transform: "translateY(4px)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 520 },
    );
}
function translate(n) {
  lang = n;
  doc.lang = langs[n];
  save("scopeLang", langs[n]);
  document.title = t("headline") + " " + t("accent");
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
  $("#solana .grid").innerHTML = [
    "SPL / Token-2022",
    "Mobile Wallet Adapter",
    "Solana Seeker",
  ]
    .map(
      (v, i) =>
        '<section><svg viewBox="0 0 32 32" aria-hidden="true"><path d="' +
        [
          "M16 2 29 9v14l-13 7-13-7V9Z M3 9l13 7 13-7M16 16v14",
          "M27 14V9H6a3 3 0 0 1 0-6h16v6M3 6v18a3 3 0 0 0 3 3h21v-5M29 14h-8a4 4 0 0 0 0 8h8ZM21 18h1",
          "M10 3h12a3 3 0 0 1 3 3v20a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM13 25h6M14 7h4",
        ][i] +
        '"/></svg><h3>' +
        v +
        "</h3><p>" +
        t("c" + i) +
        "</p></section>",
    )
    .join("");
  $("#roadmap .rows").innerHTML = [5, 4, 4, 4]
    .map((deliverables, i) => {
      const list = (prefix, n) =>
        Array.from(
          { length: n },
          (_, j) => "<li>" + t(prefix + i + j) + "</li>",
        ).join("");
      return (
        "<details " +
        (!i ? "open" : "") +
        "><summary><small>M" +
        (i + 1) +
        "</small>" +
        t("m" + i) +
        '<span class="price">' +
        t("mp" + i) +
        "</span></summary><p>" +
        t("g" + i) +
        '</p><h4 class="mlabel">' +
        t("delivL") +
        "</h4><ul>" +
        list("d", deliverables) +
        "</ul>" +
        '<h4 class="mlabel">' +
        t("chainL") +
        "</h4><ul>" +
        list("c", 3) +
        '</ul><p class="accept"><b>' +
        t("acceptL") +
        ":</b> " +
        t("a" + i) +
        "</p></details>"
      );
    })
    .join("");
  $("#funding .budget").innerHTML = [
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
    .join("") +
    '<div class="budget-total"><span>' +
    t("total") +
    "</span><strong>$40,000</strong></div>";
  document.dispatchEvent(new Event("scope:language"));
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
  document.startViewTransition(swap);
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
