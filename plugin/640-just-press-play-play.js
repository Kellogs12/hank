  // ---------------------------------------------------------------------------
  // Just press Play: Play or an episode click starts the best stream, with this viewer's own
  // choices remembered. Stream addresses are never stored: debrid links carry the API key.
  // ---------------------------------------------------------------------------
  const quickPlay = {
    intent: null,
    token: null,
    from: "",
    auto: "", // the player address of the last stream Hank picked by itself
    spares: [],
    watching: null,
    noted: "",
    announce: null,

    get on() {
      return settings.quickPlay && !watchParty.party.active;
    },

    videoOf(hash) {
      const parts = String(hash).split("?")[0].split("/");
      return parts[1] === "detail" && parts[4] ? { type: decodeURIComponent(parts[2]), id: decodeURIComponent(parts[3]), videoId: decodeURIComponent(parts[4]) } : null;
    },

    memory(id) {
      const saved = store.get(viewers.key("quickPlay"), {});
      if (settings.quickPlayMemory === "global") return saved.global || null;
      return (saved.series && saved.series[id]) || saved.global || null;
    },

    remember(id, entry) {
      const saved = store.get(viewers.key("quickPlay"), {});
      const series = { ...(saved.series || {}), [id]: { ...entry, t: Date.now() } };
      const newest = Object.entries(series).sort((a, b) => b[1].t - a[1].t).slice(0, 200);
      store.set(viewers.key("quickPlay"), { global: entry, series: Object.fromEntries(newest) });
    },

    // An episode click: its address decides whether it opens a new page or the one already open
    onClick(e) {
      if (!settings.quickPlay || !e.target.closest) return;
      const play = e.target.closest(".dx-hero .dx-btn-primary[data-href], .dx-preview .dx-round.is-primary[data-href]");
      if (play) {
        const path = play.dataset.href;
        this.intent = { at: Date.now(), hash: `#${path}`, series: /^\/detail\/series\/[^/]+$/.test(path) };
        return;
      }
      const link = e.target.closest(dpage.VIDEO);
      if (!link || (link.matches('[class*="video-container"]') && !link.closest('[class*="videos-list-container"]'))) return;
      // (the newer page's episode rows aren't links: then any episode it opens counts)
      this.intent = { at: Date.now(), hash: link.getAttribute("href") || "" };
    },

    ensure() {
      this.button();
      const intent = this.intent;
      if (!intent) return;
      if (Date.now() - intent.at > 8000) { this.intent = null; return; }
      if (!this.on || currentRoute() !== "detail") return;
      if (intent.series) {
        if (!intent.busy) {
          intent.busy = true;
          this.openEpisode(intent).catch(() => { this.intent = null; });
        }
        return;
      }
      if (!this.videoOf(location.hash)) return;
      const opened = this.videoOf(location.hash);
      const clicked = this.videoOf(intent.hash.replace(/^.*?#/, "#"));
      if (clicked && clicked.videoId !== opened.videoId) return;
      this.intent = null;
      this.run();
    },

    // The episode Play means on a whole series: the one the viewer is on (the next, once it's
    // finished), or else the first
    upTo(meta, item) {
      const s = (item && item.state) || {};
      const aired = meta.videos.filter((v) => v.season > 0 && !(Date.parse(v.released) > Date.now())).sort((a, b) => a.season - b.season || a.episode - b.episode);
      const on = meta.videos.find((v) => v.id === s.video_id);
      const next = on && s.duration > 0 && s.timeOffset / s.duration >= 0.92 ? aired[aired.indexOf(on) + 1] : null;
      return { video: next || on || aired[0] || meta.videos[0], resume: !next && !!on && s.timeOffset > 0 };
    },
    plays: (href, videoId) => String(href).split("?")[0].split("/").pop() === encodeURIComponent(videoId),
    pathTo: (meta, video) => `/detail/series/${encodeURIComponent(meta.id)}/${encodeURIComponent(video.id)}`,

    // Play on a whole series: on to that episode
    async openEpisode(intent) {
      const hash = location.hash;
      for (let i = 0; i < 20 && this.intent === intent && location.hash === hash; i++) {
        const state = await core().getState("meta_details").catch(() => null);
        const content = state && state.metaItem && state.metaItem.content;
        const meta = content && content.type === "Ready" && content.content;
        if (meta && Array.isArray(meta.videos) && meta.videos.length) {
          const path = this.pathTo(meta, this.upTo(meta, state.libraryItem).video);
          this.intent = { at: Date.now(), hash: `#${path}` };
          navigate(path);
          return;
        }
        await new Promise((r) => setTimeout(r, 300));
      }
      if (this.intent === intent) this.intent = null;
    },

    button() {
      const row = currentRoute() === "detail" ? dpage.actions() : null;
      let btn = document.querySelector(".dxq-play");
      // (a series' own page has nothing to choose yet, so Play is there whatever the setting)
      const series = /^#\/detail\/series\/[^/?]+$/.test(location.hash);
      if (!row || !(series || (this.on && this.videoOf(location.hash)))) {
        if (btn) btn.remove();
        return;
      }
      if (btn && btn.parentElement === row && btn.dataset.series === String(series)) {
        if (series) this.name(btn);
        return;
      }
      if (btn) btn.remove();
      btn = document.createElement("button");
      btn.className = "dxq-play";
      btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.8v14.4c0 .8.9 1.3 1.6.9l11.3-7.2c.6-.4.6-1.3 0-1.7L8.6 3.9C7.9 3.5 7 4 7 4.8z"/></svg><span>${esc(t("Play"))}</span>`;
      btn.dataset.series = String(series);
      btn.addEventListener("click", () => {
        if (!series) { this.run(); return; }
        if (!btn.dxPath) return;
        if (this.on) this.intent = { at: Date.now(), hash: `#${btn.dxPath}` };
        navigate(btn.dxPath);
      });
      row.prepend(btn);
      dpage.native(btn, row);
      if (series) {
        btn.hidden = true; // until there's an episode to name
        this.name(btn);
      }
    },

    async name(btn) {
      const hash = location.hash;
      const state = await core().getState("meta_details").catch(() => null);
      const content = state && state.metaItem && state.metaItem.content;
      const meta = content && content.type === "Ready" && content.content;
      if (!meta || !btn.isConnected || location.hash !== hash || !hash.endsWith(encodeURIComponent(meta.id)) || !(meta.videos || []).length) return;
      const { video, resume } = this.upTo(meta, state.libraryItem);
      btn.dxPath = this.pathTo(meta, video);
      const verb = t(resume ? "Resume" : "Play");
      const where = Number.isFinite(video.season) && Number.isFinite(video.episode) ? t("S{season} · E{episode}", { season: video.season, episode: video.episode }) : "";
      const text = [verb, where].filter(Boolean).join(" ");
      const label = btn.querySelector("span");
      if (label.textContent !== text) label.textContent = text;
      // Stremio's own "Resume S1 E2" goes straight back to the last stream: one button for the same episode
      const own = [...document.querySelectorAll('#app a[class*="play-button"][href^="#/player/"]')].some((a) => this.plays(a.getAttribute("href"), video.id));
      if (btn.hidden !== own) btn.hidden = own;
    },

    status(text) {
      const panel = dpage.streamPanel();
      let el = document.querySelector(".dxq-status");
      if (!text || !panel) {
        if (el) el.remove();
        return;
      }
      if (!el) {
        el = document.createElement("div");
        el.className = "dxq-status";
        el.innerHTML = `<span></span><button>${esc(t("Show the list"))}</button>`;
        el.querySelector("button").addEventListener("click", () => {
          this.token = null;
          el.remove();
        });
        panel.prepend(el);
      }
      el.firstChild.textContent = text;
    },

    async run() {
      const hash = location.hash;
      const video = this.videoOf(hash);
      if (!video) return;
      const token = (this.token = {});
      const live = () => this.token === token && location.hash === hash;
      const memory = this.memory(video.id);
      const server = await core().getState("streaming_server").catch(() => null);
      const serverUp = !!(server && server.settings && server.settings.type === "Ready");
      const options = {
        ...fastStart.limits(),
        fallback: settings.quickPlayFallback,
        torrents: serverUp || (IN_TV && settings.tvTorrents),
      };
      this.status(t("Finding the best stream…"));
      const started = Date.now();
      let picked = null;
      let lastItems = [];
      while (live() && Date.now() - started < 15000) {
        await new Promise((r) => setTimeout(r, 300));
        if (!live()) return;
        const state = await core().getState("meta_details").catch(() => null);
        const path = state && state.selected && state.selected.streamPath;
        if (!path || path.id !== video.videoId) continue;
        const groups = Array.isArray(state.streams) ? state.streams : [];
        const ready = groups.flatMap((g) => (g && g.content && g.content.type === "Ready" && Array.isArray(g.content.content) ? g.content.content : []))
          .filter((st) => st && st.deepLinks && st.deepLinks.player && !st.externalUrl && !st.ytId);
        const items = ready.map((st) => ({
          st,
          torrent: !!st.infoHash && !st.url,
          hint: watchParty.streamHints(st),
          d: describeStream(String(st.name || ""), `${st.name || ""}\n${st.description || st.title || ""}`),
        }));
        const settled = groups.length > 0 && !groups.some((g) => g && g.content && g.content.type === "Loading");
        lastItems = items;
        const choice = streamChoice.choose(items, memory, options);
        // The stream chosen last time needs no waiting; anything else waits for slow addons a while
        if (choice && (choice.how === "same" || settled || Date.now() - started > 6000)) { picked = choice; break; }
        if (settled) break;
      }
      if (!live()) return;
      this.token = null;
      this.status("");
      if (!picked) {
        if (IN_TV && window.__dxbiTv && window.__dxbiTv.toast) window.__dxbiTv.toast(t("Pick a stream from the list"));
        return;
      }
      this.from = hash;
      this.spares = streamChoice.spares(lastItems, picked.item, options);
      this.play(picked.item);
      navigate(picked.item.st.deepLinks.player);
    },

    label: (d) => [QUALITY_LABEL[d.res], d.dv ? "Dolby Vision" : d.hdr ? "HDR" : "", t(streamRows.SOURCES[d.source] || "")].filter(Boolean).join(" · "),

    play(item) {
      this.announce = this.label(item.d);
      this.watch();
    },

    // The next stream after one that wouldn't play. Returns its label, or "" when there's none left.
    next() {
      const item = this.spares.shift();
      if (!item) return "";
      this.play(item);
      // On a TV the failed player has already closed, back to the stream list: that page must stay
      // for Back to return to. In the desktop player, the failed one is replaced.
      if (currentRoute() !== "player") navigate(item.st.deepLinks.player);
      else {
        history.replaceState(history.state, "", item.st.deepLinks.player);
        window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
      }
      return this.label(item.d);
    },

    // Plain playback runs no page passes, so a picked stream is watched on a timer until it plays
    watch() {
      clearInterval(this.watching);
      if (IN_TV) return; // the TV's player says when it fails: see dxbi-tv.js
      const started = Date.now();
      let failedAt = 0;
      this.watching = setInterval(() => {
        const video = document.querySelector('[class*="player-container"] video');
        const stop = currentRoute() !== "player" || Date.now() - started > 120000 || (video && video.currentTime >= 2);
        if (stop) { clearInterval(this.watching); return; }
        const error = document.querySelector('[class*="player-container"] [class*="error-layer"]');
        // dx.bi's own conversion gets its turn first
        const converting = [...document.querySelectorAll(".dxe-playhelp")].some((n) => /^Converting it/.test(n.textContent.trim()));
        if (!error || converting) { failedAt = 0; return; }
        failedAt = failedAt || Date.now();
        if (Date.now() - failedAt > 5000) {
          clearInterval(this.watching);
          this.noted = "";
          streamHealth.failed();
          if (this.spares.length) this.next();
        }
      }, 1000);
    },

    // In the player: remember what the viewer chose, and show what dx.bi picked for them
    async note() {
      if (currentRoute() !== "player") return;
      const hash = location.hash;
      if (this.noted === hash) return;
      const state = await core().getState("player").catch(() => null);
      const stream = state && state.selected && state.selected.stream;
      const id = state && state.selected && state.selected.metaRequest && state.selected.metaRequest.path && state.selected.metaRequest.path.id;
      if (!stream || !id || location.hash !== hash) return;
      this.noted = hash;
      const auto = !!this.announce;
      if (auto) this.auto = hash;
      if (this.announce && IN_TV && window.__dxbiTv && window.__dxbiTv.partyToast) {
        const text = t("Playing {stream}. Press Back to change.", { stream: this.announce });
        setTimeout(() => window.__dxbiTv.partyToast(text), 2500); // the native player opens first
      } else if (this.announce) this.pill(t("Playing {stream}", { stream: this.announce }), true);
      this.announce = null;
      if (auto || stream.ytId) return;
      const hint = watchParty.streamHints(stream);
      const d = describeStream(String(stream.name || ""), `${stream.name || ""}\n${stream.description || stream.title || ""}`);
      fastStart.chose(d.res);
      this.remember(id, { infoHash: hint.infoHash, filename: hint.filename, bingeGroup: hint.bingeGroup, res: d.res, provider: d.provider, langs: d.langs });
    },

    // A line over the player, whichever player that is
    say(text) {
      if (IN_TV) window.__dxbiTv?.partyToast?.(text);
      else this.pill(text, this.auto === location.hash, 12000);
    },

    pill(text, change, ms = 7000) {
      const root = document.querySelector('[class*="player-container"]');
      if (!root || IN_TV) return;
      root.querySelector(":scope > .dxq-pill")?.remove();
      const el = document.createElement("div");
      el.className = "dxq-pill";
      el.innerHTML = `<span>${esc(text)}</span>${change ? `<button>${esc(t("Change"))}</button>` : ""}`;
      // Back can land on an earlier player address, so go to the stream list by name. Replacing
      // this entry means Back from the list doesn't reopen the video.
      el.querySelector("button")?.addEventListener("click", () => {
        history.replaceState(history.state, "", this.from);
        window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
      });
      root.append(el);
      setTimeout(() => el.remove(), ms);
    },
  };

  const prefetch = {
    key: null,
    done: false,

    check() {
      const v = upNext.video;
      if (!settings.preloadNext || !v || !upNext.next || !upNext.current || upNext.next.skipped) return;
      if (this.key !== upNext.key) {
        this.key = upNext.key;
        this.done = false;
      }
      if (this.done || !isFinite(v.duration) || v.duration < 300) return;
      // about five minutes before the end (or the last 15% of a short episode)
      if (v.currentTime < Math.min(v.duration - 300, v.duration * 0.85)) return;
      this.done = true;
      this.run(upNext.current, upNext.next).catch((err) => log("preload failed", err && err.message));
    },

    async run(cur, next) {
      const group = cur.hints && cur.hints.bingeGroup;
      if (!group) return; // without a binge group Stremio asks which stream, so there's nothing to warm
      const ctx = await core().getState("ctx");
      const addons = ((ctx && ctx.profile && ctx.profile.addons) || []).filter((a) => addonServes(a.manifest, "stream", cur.type, next.id));
      const lists = await Promise.all(addons.map((a) => {
        return fetch(`${addonBase(a)}/stream/${encodeURIComponent(cur.type)}/${encodeURIComponent(next.id)}.json`, { signal: AbortSignal.timeout(15000) })
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => (j && Array.isArray(j.streams) ? j.streams : []))
          .catch(() => []);
      }));
      const stream = lists.flat().find((s) => s && s.behaviorHints && s.behaviorHints.bingeGroup === group);
      if (!stream) return;
      if (typeof stream.infoHash === "string" && !stream.url) {
        // a torrent: have the streaming server find peers and fetch the start of the file
        const server = streamingServerUrl();
        const ih = stream.infoHash.toLowerCase();
        const sources = [`dht:${ih}`].concat(Array.isArray(stream.sources) ? stream.sources : []);
        // answers once the torrent's file list has arrived from peers, which can take a while
        const created = await fetch(`${server}/${ih}/create`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ torrent: { infoHash: ih }, peerSearch: { sources, min: 40, max: 150 } }),
          signal: AbortSignal.timeout(120000),
        }).then((r) => r.ok).catch(() => false);
        if (created && Number.isInteger(stream.fileIdx)) await this.warm(`${server}/${ih}/${stream.fileIdx}`, 8 << 20);
        log("next episode preloaded (torrent)");
      } else if (typeof stream.url === "string" && /^https?:/.test(stream.url)) {
        // a debrid link: only when it's already cached, so nothing new gets added to the account
        const cached = /\+\]|⚡|\[(RD|AD|PM|TB|DL|ED|OC)\s*\+/i.test(stream.name || "");
        if (!cached) return;
        await this.warm(stream.url, 1 << 20);
        log("next episode preloaded (cached link)");
      }
    },

    // Read the first bytes and stop: enough for the link to resolve and the start to be fetched
    async warm(url, bytes) {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), 60000);
      try {
        const res = await fetch(url, { headers: { Range: `bytes=0-${bytes - 1}` }, signal: abort.signal });
        const reader = res.body && res.body.getReader();
        let got = 0;
        while (reader && got < bytes) {
          const { done, value } = await reader.read();
          if (done) break;
          got += value.length;
        }
      } finally {
        clearTimeout(timer);
        abort.abort();
      }
    },
  };

