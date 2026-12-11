  // ---------------------------------------------------------------------------
  // Clean stream list: every stream as one simple row, built on Stremio's own row so clicks,
  // keys and the right-click menu keep working
  // ---------------------------------------------------------------------------
  const streamRows = {
    SOURCES: { Remux: "Disc quality", BluRay: "Blu-ray", WEB: "Web", HDTV: "TV broadcast", CAM: "Cinema recording", Other: "Video" },

    // Rent, buy and other links out aren't video files
    isLink: (d) => !d.res && !d.size && d.source === "Other",

    size(bytes) {
      if (!bytes) return "";
      return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`;
    },

    html(d, file) {
      if (this.isLink(d)) {
        return `<span class="dxv-q"><b>${esc(t("Link"))}</b></span><span class="dxv-main"><strong>${esc(d.provider)}</strong>${file ? `<small>${esc(file)}</small>` : ""}</span>`;
      }
      const seeds = d.seeds >= 0 ? (d.seeds === 1 ? t("1 seed") : t("{n} seeds", { n: d.seeds })) : "";
      const facts = [d.provider, d.site, seeds, this.size(d.size), ...d.langs.filter((l) => l !== NOT_LISTED).slice(0, 2)].filter(Boolean);
      const state = d.instant ? ["is-ready", t("Ready")] : d.pending ? ["is-wait", t("Download")] : null;
      return `<span class="dxv-q"><b>${esc(QUALITY_LABEL[d.res])}</b>${d.dv || d.hdr ? `<i>${d.dv ? "Dolby Vision" : "HDR"}</i>` : ""}</span>
        <span class="dxv-main"><em class="dxv-best">${esc(t("Best match"))}</em><span class="dxv-top"><strong>${esc([t(this.SOURCES[d.source] || ""), d.codec].filter(Boolean).join(" · "))}</strong>${state ? `<span class="dxv-state ${state[0]}">${esc(state[1])}</span>` : ""}</span><small>${esc(facts.join(" · "))}</small>${file ? `<u>${esc(file)}</u>` : ""}</span>`;
    },

    waiting: () => settings.streamRows && dpage.streamItems().some((el) => !el.hasAttribute("data-dxv")),

    ensure() {
      // Until a row is ready, the theme keeps Stremio's version of it out of sight
      const root = document.documentElement;
      if (root.hasAttribute("data-dx-rows") !== !!settings.streamRows) root.toggleAttribute("data-dx-rows", !!settings.streamRows);
      const list = dpage.streamList();
      if (!list) return;
      let best = null;
      let bestRank = -1;
      for (const el of dpage.streamItems(list)) {
        let row = el.querySelector(":scope > .dxv-row");
        if (!settings.streamRows) {
          if (row) row.remove();
          el.removeAttribute("data-dxv");
          el.removeAttribute("data-dx-best");
          continue;
        }
        const d = streamTools.data(el);
        // unchanged since the last pass: nothing to rebuild (only the best-match pick below)
        if (row && row._d === d) {
          if (row._rank > bestRank) { bestRank = row._rank; best = el; }
          continue;
        }
        const desc = el.querySelector(dpage.DESC);
        const file = desc ? desc.textContent.trim().split("\n")[0].slice(0, 140) : "";
        const html = this.html(d, file);
        if (!row) {
          row = document.createElement("span");
          row.className = "dxv-row";
          el.append(row);
          el.setAttribute("data-dxv", "");
        }
        if (row._html !== html) {
          row._html = html;
          row.innerHTML = html;
        }
        row._d = d;
        row._rank = d.source !== "CAM" && !d.pending && !this.isLink(d) ? streamChoice.rank(d) : -1;
        if (row._rank > bestRank) {
          bestRank = row._rank;
          best = el;
        }
      }
      for (const el of list.querySelectorAll("[data-dx-best]")) if (el !== best) el.removeAttribute("data-dx-best");
      if (best && !best.hasAttribute("data-dx-best")) best.setAttribute("data-dx-best", "");
    },
  };

  // ---- Torrents on the web. A browser has no streaming server, so a torrent can't play there (the
  // apps have one built in, and debrid streams are ordinary links that play anywhere). On the web
  // page, torrent streams say so, and picking one explains what to do instead of a dead player.
  const webTorrents = {
    get on() {
      return !API && !IN_APP && !IN_TV;
    },
    hrefs: new Set(),
    serverUp: true,
    checked: 0,
    busy: false,

    norm: (h) => String(h || "").replace(/^[^#]*#/, ""),

    async refresh() {
      if (this.busy) return;
      this.busy = true;
      try {
        const [md, server] = await Promise.all([core().getState("meta_details").catch(() => null), core().getState("streaming_server").catch(() => null)]);
        this.serverUp = !!(server && server.settings && server.settings.type === "Ready");
        const set = new Set();
        for (const g of (md && Array.isArray(md.streams) ? md.streams : [])) {
          const list = g && g.content && g.content.type === "Ready" && Array.isArray(g.content.content) ? g.content.content : [];
          for (const st of list) if (st && st.infoHash && !st.url && st.deepLinks && st.deepLinks.player) set.add(this.norm(st.deepLinks.player));
        }
        this.hrefs = set;
        this.checked = Date.now();
      } finally {
        this.busy = false;
      }
      this.mark();
    },

    needsApp(el) {
      return !this.serverUp && this.hrefs.has(this.norm(el.getAttribute("href")));
    },

    mark() {
      for (const el of dpage.streamItems()) {
        const want = this.needsApp(el);
        if (el.hasAttribute("data-dx-needs-app") !== want) el.toggleAttribute("data-dx-needs-app", want);
      }
    },

    ensure() {
      if (!this.on || currentRoute() !== "detail") return;
      if (!this.wired) {
        this.wired = true;
        document.addEventListener("click", (e) => this.onClick(e), true);
      }
      ensureExtrasStyle();
      if (Date.now() - this.checked > 1500) this.refresh().catch(() => { /* next sync */ });
      else this.mark();
    },

    onClick(e) {
      const el = e.target.closest && e.target.closest(dpage.ITEM);
      if (!el || !this.needsApp(el)) return;
      e.preventDefault();
      e.stopPropagation();
      this.explain();
    },

    explain() {
      if (document.querySelector(".dxe-modal.dxw-torrent")) return;
      const modal = document.createElement("div");
      modal.className = "dxe-modal dxw-torrent";
      modal.innerHTML = `
        <div class="dxe-sheet" role="dialog" aria-label="${esc(t("Torrents need the Hank app or a debrid service"))}">
          <div class="dxe-head"><b>${esc(t("This needs the Hank app or a debrid service"))}<small>${esc(t("It's a torrent, and a browser can't download torrents."))}</small></b></div>
          <div class="dxe-text">
            <p><b>${esc(t("Get the Hank app"))}</b> ${esc(t("for Windows, Mac, Linux, TV or your phone: torrents play there, nothing else needed."))}</p>
            <p><b>${esc(t("Or add a debrid service"))}</b> ${esc(t("(Real-Debrid, TorBox, AllDebrid…) to Torrentio: its streams then play right here in the browser."))}</p>
          </div>
          <div class="dxe-foot">
            <span class="dxe-spacer"></span>
            <button class="dxe-btn" data-act="close">${esc(t("Close"))}</button>
            <button class="dxe-btn" data-act="debrid">${esc(t("Set up Torrentio"))}</button>
            <button class="dxe-btn is-primary" data-act="app">${esc(t("Get the app"))}</button>
          </div>
        </div>`;
      const close = () => modal.remove();
      modal.addEventListener("click", (e) => {
        if (e.target === modal) return close();
        const act = e.target.closest("[data-act]");
        if (!act) return;
        if (act.dataset.act === "app") window.open("https://github.com/Kellogs12/hank#install", "_blank", "noopener");
        if (act.dataset.act === "debrid") window.open("https://torrentio.strem.fun/configure", "_blank", "noopener");
        close();
      });
      for (const type of ["keydown", "keyup", "keypress"]) modal.addEventListener(type, (e) => { e.stopPropagation(); if (e.key === "Escape") close(); });
      document.body.append(modal);
      modal.querySelector('[data-act="app"]').focus();
    },
  };

