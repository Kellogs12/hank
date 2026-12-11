  // ---------------------------------------------------------------------------
  // Pause info (like X-Ray): paused for a few seconds, what's playing fades in over the video.
  // It takes no focus and no clicks, so the remote and the mouse work as before; play, any key or
  // a click hides it. Only where Stremio's own web player plays (Hank's native players have none).
  // ---------------------------------------------------------------------------
  const PAUSE_INFO_AFTER = 4000;

  const pauseInfo = {
    el: null,
    timer: null,
    token: null,
    hash: null,
    data: null,

    onPause: (e) => { if (e.target.tagName === "VIDEO") pauseInfo.wait(e.target); },
    onPlay: (e) => { if (e.target.tagName === "VIDEO") pauseInfo.hide(); },
    onInput: () => pauseInfo.hide(),

    wait(v) {
      this.hide();
      // Not in a watch party: anyone's pause pauses everyone, so it would cover every screen each
      // time someone stops to talk, over the party's own chat
      if (!settings.pauseInfo || currentRoute() !== "player" || v.ended || watchParty.party?.active) return;
      const token = (this.token = {});
      const loading = this.load();
      this.timer = setTimeout(async () => {
        const data = await loading;
        // still paused, and not under "Are you still watching?" or the sleep timer's card
        if (this.token !== token || !data || !v.paused || !v.isConnected || currentRoute() !== "player" || document.querySelector(".dx-still")) return;
        this.show(v, data);
      }, PAUSE_INFO_AFTER);
    },

    // Once per video: the player's meta, and cast photos when the meta has none
    load() {
      if (this.hash === location.hash && this.data) return this.data;
      const hash = (this.hash = location.hash);
      this.data = (async () => {
        const { getState } = core();
        if (!getState) return null;
        const s = await getState("player").catch(() => null);
        const meta = s && s.metaItem && s.metaItem.type === "Ready" ? s.metaItem.content : null;
        const path = s && s.selected && s.selected.streamRequest && s.selected.streamRequest.path;
        const d = pauseDetails(meta, path && path.id);
        if (!d) return null;
        // The photos Hank's cast screens use: TMDB's with a TMDB key, else Wikipedia's (3s at most)
        if (d.imdb && d.cast.length && !d.cast.some((p) => p.photo)) {
          const found = await Promise.race([api.phone.cast(d.type, d.imdb, d.cast).catch(() => null), new Promise((r) => setTimeout(r, 3000, null))]);
          const people = Array.isArray(found) ? found.filter((p) => p && p.name && p.role !== "Director") : [];
          if (people.length) d.cast = people.slice(0, 8).map((p) => ({ name: String(p.name), role: String(p.role || ""), photo: /^https:\/\//.test(p.photo || "") ? p.photo : null }));
        }
        return d;
      })();
      // (not ready yet: the next pause asks again)
      this.data.then((d) => { if (!d && this.hash === hash) this.hash = null; });
      return this.data;
    },

    show(v, d) {
      ensureExtrasStyle();
      const ep = d.episode;
      const number = ep && ep.number !== null ? (ep.season !== null ? `S${ep.season} · E${ep.number}` : t("Episode {n}", { n: ep.number })) : "";
      const epLine = ep ? [number, ep.name].filter(Boolean).join("  ") : "";
      const facts = [d.year, d.runtime, d.rating ? `IMDb ${d.rating.toFixed(1)}` : ""].filter(Boolean);
      const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("");
      const box = document.createElement("div");
      box.className = "dx-xray";
      box.setAttribute("role", "note");
      box.setAttribute("aria-label", t("About this video"));
      box.innerHTML = `<h2>${esc(d.title)}</h2>${epLine ? `<h3>${esc(epLine)}</h3>` : ""}
        ${facts.length ? `<p class="dx-xray-facts">${facts.map(esc).join(" · ")}</p>` : ""}
        ${d.synopsis ? `<p>${esc(d.synopsis)}</p>` : ""}
        ${d.cast.length ? `<ul class="dx-xray-cast">${d.cast.map((p) => `<li>${p.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy">` : `<i>${esc(initials(p.name))}</i>`}<b>${esc(p.name)}</b>${p.role ? `<span>${esc(p.role)}</span>` : ""}</li>`).join("")}</ul>` : ""}`;
      (v.closest('[class*="player-container"]') || document.body).append(box);
      this.el = box;
      requestAnimationFrame(() => box.classList.add("is-on"));
    },

    hide() {
      clearTimeout(this.timer);
      this.timer = null;
      this.token = null;
      this.el?.remove();
      this.el = null;
    },

    start() {
      // (media events don't bubble: caught on the way down)
      document.addEventListener("pause", this.onPause, true);
      // (the Windows app's mpv stand-in sends "playing" but no "play")
      for (const t of ["play", "playing"]) document.addEventListener(t, this.onPlay, true);
      for (const t of ["keydown", "pointerdown"]) document.addEventListener(t, this.onInput, true);
    },

    stop() {
      document.removeEventListener("pause", this.onPause, true);
      for (const t of ["play", "playing"]) document.removeEventListener(t, this.onPlay, true);
      for (const t of ["keydown", "pointerdown"]) document.removeEventListener(t, this.onInput, true);
      this.hide();
    },
  };

