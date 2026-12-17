(() => {
  const products = [
    [
      ["query", "scope-query"],
      ["results", "scope-results"],
      ["hour", "scope-hour"],
      ["quarter", "scope-quarter"],
    ],
    [
      ["home", "surf-01-home"],
      ["draw", "surf-02-draw"],
      ["match", "surf-04-results"],
      ["agent", "surf-09-agent"],
    ],
  ];
  const tabs = all(".product-switch button");
  const stage = $(".screens");
  const viewer = $("#viewer");
  const enlarged = $(".enlarged");
  const expand = $(".expand");
  let product = 1;
  const positions = [0, 0];

  function screenshot([key, file], lazy = false) {
    const img = new Image();
    img.alt = t(key + "Title");
    img.draggable = false;
    if (lazy) img.loading = "lazy";
    img.onerror = () => {
      const message = document.createElement("span");
      message.className = "unavailable";
      message.textContent = t("failed");
      img.replaceWith(message);
    };
    img.src = "assets/" + file + ".png";
    return img;
  }

  function select(index) {
    const slides = products[product];
    const count = slides.length;
    const current = (index + count) % count;
    positions[product] = current;
    const slide = slides[current];
    const title = tabs[product].textContent + " · " + t(slide[0] + "Title");
    expand.setAttribute("aria-label", t("expand") + " · " + title);
    expand.title = t("expand");
    all(".chapters button").forEach((button, i) => {
      button.setAttribute("aria-pressed", i === current);
      const screen = stage.children[i];
      const offset = (i - current + count) % count;
      const side = offset === 1 ? "right" : "left";
      screen.className = !offset
        ? "front"
        : product && (offset === 1 || offset === count - 1)
          ? side
          : "away";
      screen.inert = screen.className === "away";
      screen.setAttribute(
        "aria-label",
        (offset ? "" : t("expand") + " · ") + t(slides[i][0] + "Title"),
      );
    });
    all(".paging output").forEach((el) => {
      el.textContent = "0" + (current + 1) + " / 0" + count;
    });
    if (viewer.open) {
      $("#viewer-title").textContent = title;
      enlarged.classList.remove("zoomed");
      enlarged.replaceChildren(screenshot(slide));
      enlarged.scrollTo(0, 0);
    }
  }

  function move(direction) {
    select(positions[product] + direction);
  }

  function openViewer() {
    viewer.showModal();
    doc.classList.add("watching");
    select(positions[product]);
  }
  expand.onclick = openViewer;
  viewer.querySelector(".close").onclick = () => viewer.close();
  viewer.onclose = () => {
    doc.classList.remove("watching");
    enlarged.replaceChildren();
  };
  viewer.onclick = (event) => {
    if (event.target === viewer) viewer.close();
  };
  enlarged.onclick = (event) => {
    if (event.target.tagName !== "IMG") return;
    const r = event.target.getBoundingClientRect();
    const x = (event.clientX - r.left) / r.width;
    const y = (event.clientY - r.top) / r.height;
    if (enlarged.classList.toggle("zoomed")) {
      enlarged.scrollTo(
        x * enlarged.scrollWidth - enlarged.clientWidth / 2,
        y * enlarged.scrollHeight - enlarged.clientHeight / 2,
      );
    }
  };

  function showProduct(n) {
    product = n;
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", i === n));
    stage.classList.toggle("phones", n === 1);
    stage.replaceChildren();
    $(".chapters").replaceChildren();
    products[n].forEach((slide, i) => {
      const screen = document.createElement("button");
      screen.append(screenshot(slide, true));
      screen.onclick = () => (i === positions[n] ? openViewer() : select(i));
      stage.append(screen);
      const chapter = document.createElement("button");
      chapter.dataset.number = String(i + 1).padStart(2, "0");
      const heading = document.createElement("strong");
      const caption = document.createElement("span");
      heading.textContent = t(slide[0] + "Title");
      caption.textContent = t(slide[0] + "Caption");
      chapter.append(heading, caption);
      chapter.onclick = () => select(i);
      $(".chapters").append(chapter);
    });
    select(positions[n]);
  }

  function localize() {
    const labels = t("ui").split(";");
    viewer.querySelector(".close").setAttribute("aria-label", labels[5]);
    all(".paging").forEach((bar) => {
      bar.innerHTML =
        '<button><svg><use href="#right"/></svg></button>' +
        '<output></output><button><svg><use href="#right"/></svg></button>';
      bar.firstChild.setAttribute("aria-label", labels[3]);
      bar.lastChild.setAttribute("aria-label", labels[4]);
      bar.firstChild.onclick = () => move(-1);
      bar.lastChild.onclick = () => move(1);
    });
    showProduct(product);
  }
  tabs.forEach((tab, i) => (tab.onclick = () => showProduct(i)));
  for (const root of [$("#gallery"), viewer]) {
    root.addEventListener("keydown", (event) => {
      if (!["ArrowRight", "ArrowLeft"].includes(event.key)) return;
      if (viewer.open && enlarged.classList.contains("zoomed")) return;
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
      if (stage.contains(event.target) || event.target.closest(".chapters")) {
        $(
          stage.contains(event.target)
            ? ".screens .front"
            : '.chapters [aria-pressed="true"]',
        ).focus({ preventScroll: true });
      }
    });
  }
  for (const area of [stage, enlarged]) {
    let start;
    let handled = false;
    area.addEventListener("pointerdown", (e) => {
      handled = false;
      start =
        e.isPrimary &&
        e.pointerType === "touch" &&
        !area.classList.contains("zoomed")
          ? e
          : null;
    });
    area.addEventListener("pointercancel", () => (start = null));
    area.addEventListener("pointerup", (e) => {
      if (!start || start.pointerId !== e.pointerId) return;
      const dx = e.clientX - start.clientX;
      const dy = e.clientY - start.clientY;
      const tap =
        Math.hypot(dx, dy) < 10 && e.timeStamp - start.timeStamp < 500;
      start = null;
      if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) {
        handled = true;
        move(dx < 0 ? 1 : -1);
      } else if (tap) {
        handled = true;
        if (area === stage) e.target.closest("button")?.click();
        else enlarged.onclick(e);
      }
    });
    // Touch taps are resolved on release. Suppress the optional second
    // event from the browser, leaving keyboard and assistive clicks intact.
    area.addEventListener(
      "click",
      (e) => {
        if (handled && e.detail) e.stopImmediatePropagation();
      },
      true,
    );
  }
  document.addEventListener("scope:language", localize);
  localize();
})();
