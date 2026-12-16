// Previews never request the full soundtrack or full-resolution file.
(() => {
  const films = {
    scope: { name: "SolanaScope", src: "assets/solana-scope-launch.mp4" },
    surf: { name: "Solana Surf", src: "assets/solana-scope-surf-launch.mp4" },
  };
  const dialog = $("dialog"),
    player = $("dialog video");
  const preferences = new Map();
  const visible = new Set();
  const previews = all(".preview");
  const auto = () => !motion.matches && !navigator.connection?.saveData;

  function label(video) {
    const button = video.closest(".show").querySelector(".toggle-preview");
    const title =
      t(video.paused ? "playPreview" : "pausePreview") +
      " · " +
      films[video.dataset.preview].name;
    button.setAttribute("aria-label", title);
    button.title = title;
    button
      .querySelector("use")
      .setAttribute("href", video.paused ? "#play" : "#pause");
  }
  function labels() {
    for (const button of all("[data-film]")) {
      button.setAttribute(
        "aria-label",
        t("watch") + " · " + films[button.dataset.film].name,
      );
      button.setAttribute("aria-haspopup", "dialog");
    }
    previews.forEach(label);
  }
  function synchronize() {
    for (const video of previews) {
      const enabled = preferences.get(video) ?? auto();
      if (!enabled || dialog.open || document.hidden || !visible.has(video)) {
        video.pause();
        continue;
      }
      if (!video.hasAttribute("src"))
        video.src = "assets/" + video.dataset.preview + "-preview.mp4";
      video.muted = true;
      video.playbackRate = 0.8;
      if (video.paused) video.play().catch(() => label(video));
    }
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio >= 0.25) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      synchronize();
    },
    { threshold: [0, 0.25] },
  );
  for (const video of previews) {
    const card = video.closest(".show");
    const track = card.querySelector(".elapsed");
    video.addEventListener("timeupdate", () =>
      track.style.setProperty(
        "--time",
        video.currentTime / video.duration || 0,
      ),
    );
    for (const event of ["play", "pause", "error"])
      video.addEventListener(event, () => label(video));
    card.querySelector(".toggle-preview").onclick = () => {
      preferences.set(video, video.paused);
      synchronize();
    };
    observer.observe(video);
  }
  document.addEventListener("visibilitychange", synchronize);
  motion.addEventListener("change", () => {
    if (motion.matches) preferences.clear();
    synchronize();
  });
  document.addEventListener("scope:language", labels);
  labels();

  for (const button of all("[data-film]")) {
    button.onclick = () => {
      const film = films[button.dataset.film];
      dialog.dataset.product = button.dataset.film;
      $("#film-title").textContent = film.name;
      $(".film-error").hidden = true;
      player.setAttribute("aria-label", film.name);
      player.poster = "assets/" + button.dataset.film + "-cover.webp";
      player.src = film.src;
      dialog.showModal();
      synchronize();
      document.documentElement.classList.add("watching");
      player.play().catch(() => {
        /* Native controls remain available if playback is restricted. */
      });
    };
  }
  player.onerror = () => {
    if (dialog.open && player.error) $(".film-error").hidden = false;
  };
  $(".close").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close();
  };
  dialog.onclose = () => {
    if (dialog.open) return;
    player.pause();
    player.removeAttribute("src");
    player.load();
    document.documentElement.classList.remove("watching");
    synchronize();
  };
})();
