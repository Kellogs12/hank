  // ---------------------------------------------------------------------------
  // Up next: Netflix-style countdown to the next episode, starting when the credits roll
  // ---------------------------------------------------------------------------

  const upNext = {
    video: null,
    key: null,
    next: null,       // { id, title, season, episode, thumbnail, kind, skipped }
    current: null,    // { type, metaId, videoId, hints }
    el: null,
    left: 0,
    timer: null,
    dismissed: false,
    going: false,
    armed: false,

    enabled() {
      return settings.upNext !== "off" && currentRoute() === "player" && isSeriesRoute();
    },

    // Whether we handle the end of this episode (the skip button then leaves credits to us)
    handles() {
      return this.enabled() && !!this.next;
    },

    ensure() {
      document.body.classList.toggle("dx-upnext", this.enabled());
      const video = this.enabled() ? document.querySelector('[class*="player-container"] video') : null;
      if (video !== this.video) {
        if (this.video) this.video.removeEventListener("timeupdate", this.onTime);
        this.video = video;
        if (video) video.addEventListener("timeupdate", this.onTime);
      }
      if (!video) {
        this.hide();
        this.key = null;
        this.next = null;
        return;
      }
      if (this.key !== location.hash) this.load(location.hash);
    },

    async load(hash) {
      this.key = hash;
      this.next = null;
      this.current = null;
      this.dismissed = false;
      this.going = false;
      this.armed = false;
      this.hide();
      const { getState } = core();
      for (let i = 0; i < 20 && getState; i++) {
        let s = null;
        try { s = await getState("player"); } catch (_) { /* not ready */ }
        if (this.key !== hash) return;
        const sel = s && s.selected;
        const sp = sel && sel.streamRequest && sel.streamRequest.path;
        const mp = sel && sel.metaRequest && sel.metaRequest.path;
        const meta = s && s.metaItem && s.metaItem.type === "Ready" ? s.metaItem.content : null;
        if (sp && mp && meta) {
          const hints = typeof watchParty.streamHints === "function" ? watchParty.streamHints(sel.stream) : {};
          this.current = { type: mp.type, metaId: mp.id, videoId: String(sp.id), hints };
          const nv = s.nextVideo;
          if (!nv) return; // last episode, or Stremio doesn't know what's next
          let next = { id: nv.id, title: nv.title || nv.name || "", season: nv.season, episode: nv.episode, thumbnail: nv.thumbnail || "", kind: null, skipped: 0 };
          // Filler guide: name the next episode's kind, and optionally jump to the next canon one
          if (settings.fillerGuide && filler.isAnime(mp.id, meta)) {
            const data = await filler.forShow(mp.id, [meta.name].concat(meta.aliases || [])).catch(() => null);
            if (this.key !== hash) return;
            if (data) {
              const vids = (meta.videos || []).filter((v) => (v.season || 0) > 0).sort((a, b) => (a.season - b.season) || (a.episode - b.episode));
              const start = vids.findIndex((v) => v.id === next.id);
              next.kind = filler.kind(data, start + 1);
              if (settings.skipFiller && start >= 0) {
                let j = start;
                while (j < vids.length && filler.kind(data, j + 1) === "f") j++;
                if (j > start && j < vids.length) {
                  const v = vids[j];
                  next = { id: v.id, title: v.title || v.name || "", season: v.season, episode: v.episode, thumbnail: v.thumbnail || "", kind: filler.kind(data, j + 1), skipped: j - start };
                }
              }
            }
          }
          this.next = next;
          return;
        }
        await new Promise((r) => setTimeout(r, 500));
      }
    },

    onTime: () => {
      upNext.tick();
      prefetch.check();
    },

    triggerAt() {
      const v = this.video;
      const credits = skip.segments.find((s) => s.type === "credits");
      if (credits && credits.start > v.duration * 0.5 && credits.start < v.duration) return credits.start; // (a shorter cut can end before them)
      return v.duration - 30;
    },

    tick() {
      const v = this.video;
      if (!v || !this.next || !isFinite(v.duration) || v.duration < 120 || this.going) return;
      const at = this.triggerAt();
      // Stremio reuses the video element for the next episode, so right after switching it still
      // reports the old episode's time (past the credits). Wait until the new one plays before them.
      if (!this.armed) {
        if (v.currentTime < at - 5) this.armed = true;
        else return;
      }
      if (v.currentTime >= at && v.currentTime < v.duration - 0.5) {
        if (!this.dismissed && !this.el) this.show();
      } else if (v.currentTime < at - 2) {
        // seeked back before the credits: start over next time they roll
        this.dismissed = false;
        this.hide();
      }
    },

    show() {
      const root = document.querySelector('[class*="player-container"]');
      if (!root) return;
      ensureExtrasStyle();
      skip.hide();
      const n = this.next;
      const seconds = parseInt(settings.upNext, 10) || 10;
      this.left = seconds;
      const el = document.createElement("div");
      el.className = "dxe-upnext";
      const label = n.skipped ? t(n.skipped === 1 ? "Skipping 1 filler episode" : "Skipping {n} filler episodes", { n: n.skipped }) : t("Next episode");
      el.innerHTML = `
        <div class="dxe-upnext-art"${artworkUrl(n.thumbnail) ? ` style="background-image:url('${esc(artworkUrl(n.thumbnail))}')"` : ""}>
          <svg class="dxe-ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle class="is-fill" cx="20" cy="20" r="17" style="animation-duration:${seconds}s"/></svg>
          <span class="dxe-upnext-count">${seconds}</span>
        </div>
        <div class="dxe-upnext-text">
          <span>${esc(label)}${n.kind === "f" ? ` · <i class="dxe-filler">${esc(t("Filler"))}</i>` : n.kind === "m" ? ` · <i class="dxe-filler is-mixed">${esc(t("Mixed"))}</i>` : ""}</span>
          <b>S${esc(n.season)} · E${esc(n.episode)}${n.title ? ` · ${esc(n.title)}` : ""}</b>
          <div class="dxe-upnext-btns">
            <button class="dxe-upnext-play">${ICONS.playSmall}<span>${esc(t("Play now"))}</span></button>
            <button class="dxe-upnext-cancel">${esc(t("Watch credits"))}</button>
          </div>
        </div>`;
      for (const type of ["pointerdown", "mousedown", "dblclick"]) el.addEventListener(type, (e) => e.stopPropagation());
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (e.target.closest(".dxe-upnext-cancel")) {
          this.dismissed = true;
          this.hide();
        } else if (e.target.closest(".dxe-upnext-play")) {
          this.go();
        }
      });
      root.append(el);
      this.el = el;
      this.timer = setInterval(() => {
        const v = this.video;
        // a paused video pauses the countdown too
        el.classList.toggle("is-paused", !!(v && v.paused));
        if (!v || v.paused) return;
        this.left -= 1;
        const count = el.querySelector(".dxe-upnext-count");
        if (count) count.textContent = Math.max(0, this.left);
        if (this.left <= 0) this.go();
      }, 1000);
    },

    async go() {
      if (this.going || !this.next) return;
      this.going = true;
      const n = this.next;
      this.hide();
      // (Stremio would carry on with the same release, even one this connection can't keep up with)
      if (!n.skipped && !(fastStart.tooBig(this.current.hints) && !watchParty.party.active)) {
        pressNextEpisode();
        return;
      }
      // A later episode: open it with the same release group, like Stremio's binge watching
      const cur = this.current;
      playerToast(t("Opening S{season} · E{episode}…", { season: n.season, episode: n.episode }));
      const media = { type: cur.type, metaId: cur.metaId, videoId: n.id, hints: cur.hints };
      const startedOn = location.hash;
      const found = typeof watchParty.findStream === "function"
        ? await watchParty.findStream(media, () => location.hash === startedOn || location.hash.includes("/detail/")).catch(() => null)
        : null;
      if (found && found.link) navigate(found.link);
      else navigate(`/detail/series/${encodeURIComponent(cur.metaId)}/${encodeURIComponent(n.id)}`);
    },

    hide() {
      clearInterval(this.timer);
      this.timer = null;
      if (this.el) this.el.remove();
      this.el = null;
    },
  };

