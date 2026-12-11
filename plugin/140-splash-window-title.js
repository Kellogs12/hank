  // ---------------------------------------------------------------------------
  // Splash + window title
  // ---------------------------------------------------------------------------

  // Intro: a pre-rendered 4-second film (a red thread is plucked and HANK rises from it) (AV1, embedded at the bottom of this file). Video is decoded
  // off the main thread, so it stays perfectly smooth while the app boots behind it.
  const SPLASH_READY = '[class*="meta-item-container"], [class*="metadetails-container"], [class*="details-"] > [class*="content-"], [class*="player-container"], [class*="settings-content"], [class*="addons-content"]';

  function splash() {
    let shown = false;
    try { shown = sessionStorage.getItem("dxbi.splash") === "1"; sessionStorage.setItem("dxbi.splash", "1"); } catch (_) { /* ignore */ }
    if (shown || !settings.splash || miniPlayer.info) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // dx.bi TV 2.20+ plays the film itself, in hardware, over the page while it loads
    if (IN_TV && window.__dxbiTv && window.__dxbiTv.nativeIntro) return;

    const el = document.createElement("div");
    el.className = "dx-splash";
    document.body.append(el);

    let url = null;
    let done = false;
    const cleanup = () => {
      document.removeEventListener("keydown", onKey, true);
      if (url) URL.revokeObjectURL(url);
    };
    const reveal = () => {
      el.classList.add("is-done");
      setTimeout(() => { el.remove(); cleanup(); }, 650);
    };
    const finish = () => {
      if (done) return;
      done = true;
      if (document.querySelector(SPLASH_READY)) { reveal(); return; }
      // Hold on black until the app has something to show (never more than 4s)
      const since = Date.now();
      const wait = setInterval(() => {
        if (document.querySelector(SPLASH_READY) || Date.now() - since > 4000) {
          clearInterval(wait);
          reveal();
        }
      }, 100);
    };
    const onKey = (e) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        finish();
      }
    };
    document.addEventListener("keydown", onKey, true);
    el.addEventListener("click", finish);
    setTimeout(finish, 7500); // safety net

    const fallback = () => {
      // Simple, compositor-only animation if video playback isn't available
      el.innerHTML = '<div class="dx-splash-mark">HANK</div>';
      setTimeout(finish, 1700);
    };
    // Older dx.bi TV apps get the light version: decoding the film in the page is the heaviest moment
    // of a start, and on 2 GB sticks without AV1 hardware it was enough to stop it
    if (IN_TV) {
      fallback();
      return;
    }

    const video = document.createElement("video");
    video.className = "dx-splash-video";
    video.muted = !settings.introSound;
    // the intro follows the Sound volume setting too (it used to play at full volume)
    video.volume = { subtle: 0.45, normal: 0.75, loud: 1 }[settings.soundVolume] ?? 0.45;
    video.playsInline = true;
    video.preload = "auto";
    video.setAttribute("aria-hidden", "true");
    video.style.filter = accentFilter();
    if (!video.canPlayType('video/webm; codecs="av01.0.09M.10, opus"')) {
      fallback();
      return;
    }
    try {
      const bytes = Uint8Array.from(atob(introVideoData()), (c) => c.charCodeAt(0));
      url = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
    } catch (_) {
      fallback();
      return;
    }
    video.src = url;
    video.addEventListener("ended", finish, { once: true });
    video.addEventListener("error", () => { if (!done) fallback(); }, { once: true });
    // Some graphics drivers (seen on NVIDIA under Linux) "play" AV1 but hand back empty frames, so the
    // intro was 4 seconds of black. Once the name should be on screen, look at one small frame; if
    // it's empty, show the light version instead.
    const probe = () => {
      if (done || video.currentTime < 0.7) return;
      video.removeEventListener("timeupdate", probe);
      try {
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 72;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(video, 0, 0, 128, 72);
        const d = g.getImageData(0, 0, 128, 72).data;
        let brightest = 0;
        for (let i = 0; i < d.length; i += 4) brightest = Math.max(brightest, d[i], d[i + 1], d[i + 2]);
        if (brightest < 40) {
          video.pause();
          fallback();
        }
      } catch (_) { /* can't read the frame: leave the film playing */ }
    };
    video.addEventListener("timeupdate", probe);
    el.append(video);
    video.play().catch(() => {
      // Sound not allowed? Try silently, then give up gracefully
      video.muted = true;
      video.play().catch(() => { if (!done) fallback(); });
    });
  }

  // The intro is rendered in red; shift it to the chosen accent colour
  function accentFilter() {
    if (settings.accent === "white") return "grayscale(1) brightness(1.5)";
    const hex = ACCENTS[settings.accent] || ACCENTS.red;
    const hue = (h) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max === min) return 0;
      const d = max - min;
      let x = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return x * 60;
    };
    const shift = Math.round(hue(hex) - hue(ACCENTS.red));
    return shift ? `hue-rotate(${shift}deg)` : "none";
  }

  function brandTitle() {
    // The player keeps Stremio's own title: other plugins read it to label the stream
    if (currentRoute() === "player") return;
    const current = document.title || "";
    if (current === "Hank" || current.endsWith(" · Hank")) return;
    const page = current.replace(/\s*[-–|]?\s*Stremio.*$/i, "").replace(/^web\.stremio\.com$/i, "").trim();
    document.title = page ? `${page} · Hank` : "Hank";
  }

