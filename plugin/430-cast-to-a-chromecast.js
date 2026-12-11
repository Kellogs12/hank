  // ---------------------------------------------------------------------------
  // Cast to a Chromecast from the desktop player
  // ---------------------------------------------------------------------------
  // Stremio's streaming server finds Chromecasts itself (mDNS and SSDP) and plays a stream on one
  // through its own converter: /casting/ lists the devices, /casting/<id>/player?source=… plays,
  // ?time=<ms> seeks and ?stop=1 stops (its Casting and Player modules, server.js 4.20). The TV fetches
  // the converted stream from this computer, so torrents work too. Only a computer's server has that
  // route (not Android's), so the button shows where it answers. Stremio's own Cast button needs
  // Chrome's Google Cast, which the apps don't have.
  const castTo = {
    supported: null,
    checkedFor: null,
    device: null, // the Chromecast being cast to
    el: null,

    base: () => streamingServerUrl() + "/casting/",
    playerPath: (d) => `${encodeURIComponent(d.id)}/player`,

    async call(path, params, wait = 15000) {
      const qs = params ? `?${new URLSearchParams(params)}` : "";
      const r = await fetch(this.base() + path + qs, { signal: AbortSignal.timeout(wait) });
      if (!r.ok) throw new Error(`streaming server said ${r.status}`);
      const body = await r.json();
      // a command that failed comes back as its error message, a JSON string
      if (typeof body === "string") throw new Error(body);
      return body;
    },

    check() {
      const url = this.base();
      if (this.checkedFor !== url) {
        this.checkedFor = url;
        this.supported = this.call("").then(Array.isArray, () => false).then((ok) => {
          // (the server may still be starting: ask again later)
          if (!ok) setTimeout(() => { if (this.checkedFor === url) this.checkedFor = null; }, 30000);
          return ok;
        });
      }
      return this.supported;
    },

    // it lists VLC and DLNA TVs too: only Chromecasts here
    async devices() {
      const list = await this.call("");
      return (Array.isArray(list) ? list : []).filter((d) => d && d.type === "chromecast" && typeof d.id === "string" && d.id);
    },

    // The server starts a new stream from the beginning and only seeks one that is playing, so the
    // place is sent after. Opening it reads the whole stream's details first (slow for a torrent).
    async play(d, url, atMs) {
      await this.call(this.playerPath(d), { source: url }, 90000);
      if (atMs > 5000) await this.call(this.playerPath(d), { time: atMs }, 30000);
    },

    ensureButton(row) {
      const existing = row && row.querySelector(":scope > .dx-cast");
      if (!row || IN_TV || !(IN_APP || window.StremioEnhancedAPI)) {
        if (existing) existing.remove();
        return;
      }
      if (existing) return;
      this.check().then((ok) => {
        if (!ok || !row.isConnected || row.querySelector(":scope > .dx-cast")) return;
        const b = document.createElement("div");
        b.className = "dx-seek dx-cast";
        b.title = t("Cast to a Chromecast");
        b.setAttribute("role", "button");
        b.innerHTML = ICONS.cast;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.device) this.showCasting("");
          else this.pick();
        });
        row.insertBefore(b, row.querySelector(":scope > .dx-sleep") || row.querySelector(":scope > .dx-pip") || row.querySelector(":scope > .dx-external") || row.querySelector(":scope > .dx-player-title") || null);
      });
    },

    async pick() {
      const list = await this.devices().catch(() => []);
      if (!list.length) return playerToast(t("No Chromecast found on this network"));
      this.show(t("Cast to"), "", [
        ...list.map((d) => ({ label: d.name || "Chromecast", run: () => this.start(d) })),
        { label: t("Cancel"), run: () => this.close() },
      ]);
    },

    async start(d) {
      const url = await player.streamUrl();
      if (!url) {
        this.close();
        return playerToast(t("Couldn't get this stream's address"));
      }
      const v = player.root()?.querySelector("video");
      const at = v ? Math.floor(v.currentTime * 1000) : 0;
      v?.pause();
      this.device = d;
      this.showCasting(t("Starting…"));
      try {
        await this.play(d, url, at);
        if (this.device === d) this.showCasting(t("Playing on your TV"));
      } catch (err) {
        log("casting failed:", err);
        if (this.device !== d) return;
        this.device = null;
        this.close();
        playerToast(d.name ? t("Couldn't cast to {name}", { name: d.name }) : t("Couldn't cast to the Chromecast"));
      }
    },

    showCasting(text) {
      const d = this.device;
      this.show(t("Casting to {name}", { name: d.name || "Chromecast" }), text, [
        { label: t("Stop casting"), primary: true, run: () => this.stop() },
        { label: t("Hide"), run: () => this.close() },
      ]);
    },

    async stop() {
      const d = this.device;
      this.device = null;
      this.close();
      if (d) await this.call(this.playerPath(d), { stop: 1 }).catch((err) => log("stop casting failed:", err));
    },

    // Off the player page there's no video to cast from: the next one starts with no Chromecast picked
    // (the TV goes on with what it was sent, and stops from its own remote)
    leftPlayer() {
      if (!this.device && !this.el) return;
      this.device = null;
      this.close();
    },

    show(title, text, buttons) {
      this.close();
      const root = document.querySelector('#app [class*="player-container"]');
      if (!root) return;
      ensureExtrasStyle();
      const box = document.createElement("div");
      box.className = "dx-still";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-label", title);
      box.innerHTML = `<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ""}<div class="dx-still-btns">${buttons.map((b, i) => `<button data-i="${i}"${b.primary ? ' class="is-primary"' : ""}>${esc(b.label)}</button>`).join("")}</div>`;
      box.addEventListener("click", (e) => {
        e.stopPropagation();
        const b = e.target.closest("button[data-i]");
        if (b) buttons[Number(b.dataset.i)].run();
      });
      root.append(box);
      this.el = box;
      box.querySelector("button")?.focus();
    },

    close() {
      this.el?.remove();
      this.el = null;
    },
  };

