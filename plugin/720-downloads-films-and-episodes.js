  // ---------------------------------------------------------------------------
  // Downloads: films and episodes saved to watch offline, like Netflix. dx.bi picks the stream
  // (in the quality asked for, or the one chosen from the list) straight from the addons; the dx.bi
  // app saves it (app/src/core/Downloads.ts) and dx.bi for phones saves it there (Downloads.kt).
  // ---------------------------------------------------------------------------
  const DL_QUALITIES = [
    ["best", "Best quality", "The sharpest stream that's ready. Biggest files (a 4K film can be 20 GB or more)."],
    ["2160", "4K", "Up to 4K."],
    ["1080", "1080p", "Sharp on any screen. Usually 1–4 GB for a film."],
    ["720", "720p", "Smaller files, fine on a laptop or phone. Usually around 1 GB."],
    ["small", "Smallest file", "The smallest 720p or better: saves the most space."],
  ];
  const DL_ICONS = {
    down: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>',
    done: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="7" y="6" width="3.6" height="12" rx="1"/><rect x="13.4" y="6" width="3.6" height="12" rx="1"/></svg>',
    fail: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 6.5v7M12 17.5v.01"/></svg>',
    folder: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v9.3a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z"/></svg>',
  };

  const downloads = {
    list: [],
    started: false,
    el: null,
    tab: "list",
    prefs: null,
    playing: null,
    picking: null,
    sig: "",

    // The dx.bi app saves files; Stremio Enhanced and the web can't
    get api() {
      const app = IN_APP && window.StremioEnhancedAPI;
      return app && app.downloads && !miniPlayer.info ? app.downloads : null;
    },

    start() {
      const api = this.api;
      if (!api || this.started) return;
      this.started = true;
      this.hookProbe();
      api.list().then((list) => { this.list = list || []; scheduleSync(); }).catch(() => { /* app too old */ });
      api.settings().then((p) => { this.prefs = p; }).catch(() => { /* app too old */ });
      api.onChange((list) => {
        this.list = list || [];
        this.refreshPage();
        this.ensure();
      });
      // the buttons sit inside links: they must not open the episode or play the stream
      window.addEventListener("click", (e) => this.onClick(e), true);
    },

    entry(metaId, videoId) {
      return this.list.find((x) => x.metaId === metaId && x.videoId === (videoId || metaId)) || null;
    },

    percent: (x) => (x.size > 0 ? Math.min(100, Math.floor((x.received / x.size) * 100)) : 0),

    // ---- Picking a stream, straight from the addons (no page needs to be open for it) --------------

    async addonsFor(resource, type, id) {
      const ctx = await core().getState("ctx").catch(() => null);
      const addons = (ctx && ctx.profile && Array.isArray(ctx.profile.addons) ? ctx.profile.addons : []).filter((a) => a && a.manifest && typeof a.transportUrl === "string");
      return addons.filter((a) => {
        const m = a.manifest;
        const res = (m.resources || []).find((r) => (typeof r === "string" ? r : r && r.name) === resource);
        if (!res) return false;
        const types = (typeof res === "object" && res.types) || m.types || [];
        if (!types.includes(type)) return false;
        const prefixes = (typeof res === "object" && res.idPrefixes) || m.idPrefixes;
        return !Array.isArray(prefixes) || !prefixes.length || prefixes.some((p) => String(id).startsWith(p));
      });
    },

    async fetchJson(url, ms = 20000) {
      const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    },

    async streams(type, videoId) {
      const addons = await this.addonsFor("stream", type, videoId);
      const lists = await Promise.all(addons.map(async (addon) => {
        const url = metadataSource.url(addon, "stream", type, videoId);
        if (!url) return [];
        const data = await this.fetchJson(url).catch(() => null);
        return (data && Array.isArray(data.streams) ? data.streams : []).map((st) => ({ st, addon }));
      }));
      return lists.flat().filter(({ st }) => st && !st.ytId && !st.externalUrl && (st.url || st.infoHash)).map(({ st, addon }) => ({
        st,
        addon,
        torrent: !!st.infoHash && !st.url,
        hint: watchParty.streamHints(st),
        d: describeStream(String(st.name || ""), `${st.name || ""}\n${st.description || st.title || ""}`),
      })).filter((x) => !streamRows.isLink(x.d));
    },

    async torrentsOk() {
      // (dx.bi's phone app downloads torrents with its own engine; a TV or iPhone can't)
      if (IN_TV) return !!(window.__dxbiTv && window.__dxbiTv.torrentDownloads);
      const server = await core().getState("streaming_server").catch(() => null);
      return !!(server && server.settings && server.settings.type === "Ready");
    },

    pick(items, quality, torrents) {
      const usable = items.filter((x) => x.d.source !== "CAM" && !x.d.pending && (torrents || !x.torrent) && /^https?:/.test(x.st.url || "https:"));
      if (!usable.length) return null;
      if (quality === "small") {
        const ready = usable.filter((x) => !x.torrent);
        let pool = ready.length ? ready : usable;
        const sharp = pool.filter((x) => x.d.res >= 720);
        if (sharp.length) pool = sharp;
        const sized = pool.filter((x) => x.d.size > 0);
        if (sized.length) return sized.sort((a, b) => a.d.size - b.d.size || streamChoice.rank(b.d) - streamChoice.rank(a.d))[0];
        return pool.sort((a, b) => a.d.res - b.d.res)[0];
      }
      const choice = streamChoice.choose(usable, null, { limit: streamChoice.limit(quality === "best" ? 0 : quality), fallback: "best", torrents });
      return choice && choice.item;
    },

    // The viewer's subtitle language from Stremio's settings, and English: up to three files
    async subtitlesFor(type, videoId, own) {
      const ctx = await core().getState("ctx").catch(() => null);
      const want = [String((ctx && ctx.profile && ctx.profile.settings && ctx.profile.settings.subtitlesLanguage) || "eng"), "eng"].filter((v, i, a) => v && a.indexOf(v) === i);
      const found = [...(own || [])];
      const addons = await this.addonsFor("subtitles", type, videoId);
      const lists = await Promise.all(addons.map(async (addon) => {
        const url = metadataSource.url(addon, "subtitles", type, videoId);
        const data = url ? await this.fetchJson(url, 12000).catch(() => null) : null;
        return data && Array.isArray(data.subtitles) ? data.subtitles : [];
      }));
      found.push(...lists.flat());
      const out = [];
      for (const lang of want) {
        const same = found.filter((s) => s && /^https?:/.test(s.url || "") && String(s.lang || "").toLowerCase().startsWith(lang.slice(0, 2)));
        out.push(...same.slice(0, lang === want[0] ? 2 : 1).map((s) => ({ lang: String(s.lang || lang), url: s.url })));
      }
      return out.slice(0, 3);
    },

    // The title: the page's own copy when it's open, else from the addons
    async meta(type, metaId) {
      const s = await core().getState("meta_details").catch(() => null);
      const content = s && s.metaItem && s.metaItem.content;
      if (content && content.type === "Ready" && content.content && content.content.id === metaId) {
        return { meta: content.content, transport: (s.metaItem.addon && s.metaItem.addon.transportUrl) || "" };
      }
      for (const addon of await this.addonsFor("meta", type, metaId)) {
        const url = metadataSource.url(addon, "meta", type, metaId);
        const data = url ? await this.fetchJson(url, 15000).catch(() => null) : null;
        if (data && data.meta) return { meta: data.meta, transport: addon.transportUrl };
      }
      return { meta: { id: metaId, type, name: "" }, transport: "" };
    },

    label: (d) => [QUALITY_LABEL[d.res], d.dv ? "Dolby Vision" : d.hdr ? "HDR" : "", streamRows.SOURCES[d.source]].filter(Boolean).join(" · "),

    // Is the link the video itself? A debrid service that doesn't have it ready answers with a short
    // clip saying so (Torrentio: /videos/downloading_v3.mp4), even for streams marked as cached.
    // "" when it looks fine (or can't be checked from here), else why not.
    async check(st) {
      if (!st || !st.url) return "";
      const notReady = t("Your debrid service doesn't have this one ready (it's fetching it now). Try again in a few minutes, or pick another stream.");
      try {
        const headers = { Range: "bytes=0-0", ...((st.behaviorHints && st.behaviorHints.proxyHeaders && st.behaviorHints.proxyHeaders.request) || {}) };
        const r = await fetch(st.url, { headers, signal: AbortSignal.timeout(15000) });
        try { r.body && r.body.cancel(); } catch (_) { /* nothing to drop */ }
        if (/\/videos\/[a-z_]+_v\d+\.mp4(\?|$)/i.test(r.url)) return notReady;
        if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 410) return t("That link doesn't work any more. Pick another stream.");
        const total = Number((/\/(\d+)\s*$/.exec(r.headers.get("content-range") || "") || [])[1]) || (r.status === 200 ? Number(r.headers.get("content-length")) : 0);
        if (total > 0 && total < 20e6) return notReady;
      } catch (_) { /* (another site's link the page isn't allowed to read: the download will tell) */ }
      return "";
    },

    // Everything the app (or the phone) needs to save one stream: { spec } or { error }
    async spec(type, metaId, videoId, quality, chosen) {
      const { meta, transport } = await this.meta(type, metaId);
      const torrents = await this.torrentsOk();
      let item = chosen || null;
      if (item) {
        const problem = await this.check(item.st);
        if (problem) return { error: problem };
      } else {
        // the pick, or the next best when its link turns out not to be ready (up to three tries)
        let items = await this.streams(type, videoId);
        if (!items.length) return { error: t("None of your addons has a stream for it.") };
        let problem = "";
        for (let tries = 0; tries < 3 && !item; tries++) {
          const next = this.pick(items, quality, torrents);
          if (!next) break;
          problem = await this.check(next.st);
          if (problem) items = items.filter((x) => x !== next);
          else item = next;
        }
        if (!item) return { error: problem || (torrents ? t("No stream is ready to download yet (the ones there need your debrid service to fetch them first).") : IN_TV ? t("No debrid or direct stream for it: torrents can't be downloaded here.") : t("No debrid or direct stream for it: torrents need Hank's streaming server.")) };
      }
      const st = item.st;
      if (!st.url && !(st.infoHash && torrents)) return { error: IN_TV ? t("Torrents can't be downloaded here. Pick a debrid or direct stream.") : t("Torrents need Hank's streaming server, which isn't running.") };
      const video = (meta.videos || []).find((v) => v.id === videoId);
      const episode = video && video.season != null ? `S${video.season} E${video.episode}${video.title || video.name ? ` · ${video.title || video.name}` : ""}` : "";
      const subtitles = await this.subtitlesFor(type, videoId, st.subtitles).catch(() => []);
      const server = await core().getState("streaming_server").catch(() => null);
      const serverUrl = (server && server.selected && server.selected.transportUrl) || "http://127.0.0.1:11470";
      return {
        spec: {
          type, metaId, videoId,
          name: meta.name || "",
          episode,
          season: video && video.season != null ? video.season : null,
          number: video && video.episode != null ? video.episode : null,
          year: String(meta.releaseInfo || meta.year || "").slice(0, 4),
          poster: meta.poster || "",
          background: (video && video.thumbnail) || meta.background || meta.poster || "",
          quality: this.label(item.d),
          provider: item.d.provider || (item.addon && item.addon.manifest && item.addon.manifest.name) || "",
          filename: (st.behaviorHints && st.behaviorHints.filename) || item.hint.filename || "",
          url: st.url || "",
          headers: (st.behaviorHints && st.behaviorHints.proxyHeaders && st.behaviorHints.proxyHeaders.request) || {},
          torrent: st.url ? null : { infoHash: st.infoHash, fileIdx: Number.isInteger(st.fileIdx) ? st.fileIdx : null, sources: st.sources || [], server: serverUrl.replace(/\/$/, "") },
          subtitles,
          link: { streamTransportUrl: (item.addon && item.addon.transportUrl) || "", metaTransportUrl: transport },
          size: item.d.size || 0,
        },
      };
    },

    // ---- Adding --------------------------------------------------------------------------------

    async add(type, metaId, videoIds, quality) {
      const api = this.api;
      if (!api) return;
      const todo = videoIds.filter((v) => { const x = this.entry(metaId, v); return !x || x.state === "failed"; });
      if (!todo.length) { this.toast(t("Already downloaded")); return; }
      let added = 0;
      const problems = [];
      for (let i = 0; i < todo.length; i++) {
        if (todo.length > 1) this.toast(t("Finding streams… {n} of {total}", { n: i + 1, total: todo.length }), 0);
        else this.toast(t("Finding the stream…"), 0);
        const r = await this.spec(type, metaId, todo[i], quality).catch((err) => ({ error: String((err && err.message) || err) }));
        if (r.spec) {
          const res = await api.add(r.spec).catch(() => ({ ok: false, error: t("The app didn't take it.") }));
          if (res && res.ok) added++;
          else problems.push(res && res.error);
        } else problems.push(r.error);
      }
      if (added && !problems.length) this.toast(added === 1 ? t("Downloading. See Downloads in your profile menu.") : t("Downloading {n} episodes", { n: added }));
      else if (added) this.toast(t(problems.length === 1 ? "Downloading {n} of {total}. 1 had no ready stream." : "Downloading {n} of {total}. {failed} had no ready stream.", { n: added, total: todo.length, failed: problems.length }), 6000);
      else this.toast(problems[0] || t("Couldn't download that."), 6000);
    },

    // A stream picked from the list ("Choose the source myself", or its ⬇ button)
    async addStream(st) {
      const api = this.api;
      const path = quickPlay.videoOf(location.hash) || (() => {
        const p = parseDetailHref(location.hash);
        return p && p.type === "movie" ? { type: p.type, id: p.id, videoId: p.id } : null;
      })();
      if (!api || !path) return;
      const s = await core().getState("meta_details").catch(() => null);
      const groups = s && Array.isArray(s.streams) ? s.streams : [];
      let addon = null;
      for (const g of groups) if (g && g.content && Array.isArray(g.content.content) && g.content.content.includes(st)) addon = g.addon;
      const item = { st, addon, torrent: !!st.infoHash && !st.url, hint: watchParty.streamHints(st), d: describeStream(String(st.name || ""), `${st.name || ""}\n${st.description || st.title || ""}`) };
      this.toast(t("Getting it ready…"), 0);
      const r = await this.spec(path.type, path.id, path.videoId, "best", item).catch((err) => ({ error: String((err && err.message) || err) }));
      const res = r.spec ? await api.add(r.spec).catch(() => null) : null;
      this.picking = null;
      this.toast(res && res.ok ? t("Downloading. See Downloads in your profile menu.") : (res && res.error) || r.error || t("Couldn't download that."), res && res.ok ? 3500 : 6000);
    },

    // Asks which quality, unless the settings say to always use one. resolve(quality | "choose" | null)
    chooseQuality(title, detail, canChoose) {
      const saved = this.prefs && this.prefs.quality;
      if (saved && saved !== "ask") return Promise.resolve(saved);
      return new Promise((resolve) => {
        ensureExtrasStyle();
        this.ensureStyle();
        const el = document.createElement("div");
        el.className = "dxe-modal";
        el.innerHTML = `<div class="dxe-sheet dxd-choose" role="dialog" aria-label="${esc(t("Download"))}">
          <div class="dxe-head"><b>${esc(t("Download {title}", { title }))}<small>${esc(detail)}</small></b><button class="dxe-btn" data-act="cancel">${esc(t("Cancel"))}</button></div>
          <div class="dxd-qs">${DL_QUALITIES.map(([v, label, note], i) => `<button class="dxd-q${i === 2 ? " is-on" : ""}" data-q="${v}"><b>${esc(t(label))}</b><span>${esc(t(note))}</span></button>`).join("")}
            ${canChoose ? `<button class="dxd-q is-src" data-q="choose"><b>${esc(t("Choose the source myself"))}</b><span>${esc(t("Opens the stream list: press ⬇ on the one you want."))}</span></button>` : ""}
          </div>
          <div class="dxe-foot"><label class="dxd-always"><input type="checkbox"> ${esc(t("Always use this quality (change it in Downloads → Settings)"))}</label></div>
        </div>`;
        const done = (value) => {
          el.remove();
          resolve(value);
        };
        for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => {
          e.stopPropagation();
          if (e.type === "keydown" && e.key === "Escape") done(null);
        });
        el.addEventListener("click", (e) => {
          if (e.target === el || e.target.closest("[data-act=cancel]")) return done(null);
          const q = e.target.closest("[data-q]");
          if (!q) return;
          const value = q.dataset.q;
          if (value !== "choose" && el.querySelector(".dxd-always input").checked) this.savePrefs({ quality: value });
          done(value);
        });
        document.body.append(el);
        el.querySelector(".dxd-q.is-on")?.focus();
      });
    },

    async download(type, metaId, videoIds, title, detail) {
      const quality = await this.chooseQuality(title, detail, videoIds.length === 1);
      if (!quality) return;
      if (quality === "choose") {
        this.picking = videoIds[0];
        const path = type === "movie" ? `/detail/movie/${encodeURIComponent(metaId)}/${encodeURIComponent(metaId)}` : `/detail/${encodeURIComponent(type)}/${encodeURIComponent(metaId)}/${encodeURIComponent(videoIds[0])}`;
        navigate(path);
        scheduleSync();
        return;
      }
      this.add(type, metaId, videoIds, quality);
    },

    savePrefs(changes) {
      const api = this.api;
      if (!api) return Promise.resolve();
      return api.settings(changes).then((p) => { this.prefs = p; this.refreshPage(true); }).catch(() => { /* app too old */ });
    },

    toast(text, ms = 3500) {
      if (!text) return;
      ensureExtrasStyle();
      this.ensureStyle();
      let t = document.querySelector(".dxd-toast");
      if (!t) {
        t = document.createElement("div");
        t.className = "dxd-toast";
        t.addEventListener("click", () => { t.classList.remove("is-on"); this.open(); });
        document.body.append(t);
      }
      t.textContent = text;
      t.classList.add("is-on");
      clearTimeout(t._hide);
      if (ms) t._hide = setTimeout(() => t.classList.remove("is-on"), ms);
    },

    // ---- Playing a download --------------------------------------------------------------------

    // Stremio only plays a file straight from its address when the video is H.264, HEVC, VP8 or VP9
    // and it has no subtitle tracks inside and one audio track; anything else goes through the
    // streaming server's converter, which restarts at every skip (slow, and it buffers). A download
    // is on this computer, so it plays straight from the disk whenever this PC's player can decode
    // it (its subtitles were copied out beside it): dx.bi answers Stremio's question about the file
    // for it. Anything this PC can't decode (DTS or AC3 sound, say) is still converted.
    hookProbe() {
      if (!IN_APP || IN_TV || window.__dxbiProbeHook) return;
      window.__dxbiProbeHook = true;
      const real = window.fetch;
      window.fetch = async function (input, init) {
        const url = typeof input === "string" ? input : (input && input.url) || "";
        if (!/\/hlsv2\/probe\?/.test(url)) return real.apply(this, arguments);
        let media = "";
        try { media = new URL(url, location.href).searchParams.get("mediaURL") || ""; } catch (_) { /* not ours */ }
        if (!downloads.list.some((x) => x.play && x.play.url === media)) return real.apply(this, arguments);
        const res = await real.apply(this, arguments);
        try {
          const probe = await res.clone().json();
          const direct = await downloads.direct(probe);
          if (direct) {
            log("playing the download straight from the disk", probe.streams.filter((x) => x.track !== "subtitle").map((x) => x.codec).join(" + "));
            return new Response(JSON.stringify(direct), { status: 200, headers: { "content-type": "application/json" } });
          }
          log("the download needs converting", probe.streams.filter((x) => x.track !== "subtitle").map((x) => x.codec).join(" + "));
        } catch (_) { /* Stremio decides as usual */ }
        return res;
      };
    },

    // Can this PC's player decode the file itself? Then Stremio's answer for it, saying yes
    async direct(probe) {
      if (!probe || !probe.format || !Array.isArray(probe.streams)) return null;
      if (!/matroska|webm|mp4|mov/.test(probe.format.name || "")) return null;
      const video = probe.streams.filter((x) => x.track === "video");
      const audio = probe.streams.filter((x) => x.track === "audio");
      const ms = (type) => !!(window.MediaSource && MediaSource.isTypeSupported(type));
      const el = document.createElement("video");
      const can = (type) => el.canPlayType(type) !== "";
      const videoOk = async (codec) => {
        if (codec === "h264") return true;
        if (codec === "vp8" || codec === "vp9") return true;
        if (codec === "av1") return ms('video/webm; codecs="av01.0.08M.10"') || ms('video/mp4; codecs="av01.0.08M.10"');
        if (codec === "hevc" || codec === "h265") return convert.canDecodeHevc();
        return false;
      };
      const audioOk = (codec) => ({
        aac: true, mp3: true, opus: true, vorbis: true,
        flac: can("audio/flac"),
        ac3: can('audio/mp4; codecs="ac-3"'),
        eac3: can('audio/mp4; codecs="ec-3"'),
      })[codec] === true;
      if (!video.length || video.some((v) => v.isDoVi)) return null;
      for (const v of video) if (!(await videoOk(v.codec))) return null;
      // (the browser plays the file's first sound track)
      if (audio.length && !audioOk(audio[0].codec)) return null;
      return {
        ...probe,
        format: { ...probe.format, name: /mp4|mov/.test(probe.format.name) ? "mov,mp4,m4a,3gp,3g2,mj2" : "matroska,webm" },
        streams: [
          ...video.map((v) => ({ ...v, codec: "h264" })),
          ...audio.slice(0, 1).map((a) => ({ ...a, codec: "aac", channels: Math.min(a.channels || 2, 2) })),
        ],
      };
    },

    async encode(stream) {
      const bytes = new TextEncoder().encode(JSON.stringify(stream));
      const packed = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
      let bin = "";
      for (const b of new Uint8Array(packed)) bin += String.fromCharCode(b);
      return btoa(bin);
    },

    async play(x) {
      if (!x || !x.play) return;
      // (the player only checks a title it can name, and a download's link may not name one)
      if (restrict.kidsAge() && !(await restrict.decide(x.type, x.metaId).catch(() => false))) return;
      const stream = {
        url: x.play.url,
        name: "Hank",
        title: x.quality ? t("Downloaded · {quality}", { quality: x.quality }) : t("Downloaded · on this computer"),
        subtitles: (x.play.subtitles || []).map((s, i) => ({ id: `dxbi-dl-${i}`, url: s.url, lang: s.lang })),
        behaviorHints: { filename: x.filename || undefined, bingeGroup: `dxbi-download-${x.metaId}` },
      };
      const parts = [await this.encode(stream)];
      if (x.link && x.link.streamTransportUrl && x.link.metaTransportUrl) parts.push(x.link.streamTransportUrl, x.link.metaTransportUrl, x.type, x.metaId, x.videoId);
      const hash = `#/player/${parts.map((p) => encodeURIComponent(p)).join("/")}`;
      this.close();
      this.playing = { id: x.id, hash, told: false };
      this.watchPlaying();
      navigate(hash);
    },

    // Plain playback runs no page passes: a timer notices when a download has been watched to the end
    watchPlaying() {
      clearInterval(this.playTimer);
      this.playTimer = setInterval(() => {
        const p = this.playing;
        if (!p) { clearInterval(this.playTimer); return; }
        if (currentRoute() !== "player") {
          if (Date.now() - (p.left || (p.left = Date.now())) > 4000) { this.playing = null; clearInterval(this.playTimer); }
          return;
        }
        p.left = 0;
        const v = document.querySelector('[class*="player-container"] video');
        if (!v || p.told || !(v.duration > 60)) return;
        if (v.ended || v.currentTime / v.duration >= 0.92) {
          p.told = true;
          this.api && this.api.action("finished", p.id).catch(() => { /* app closing */ });
        }
      }, 2000);
    },

    // ---- Buttons on the title page ---------------------------------------------------------------

    ensure() {
      if (!this.api) return;
      this.start();
      if (this.pop && this.pop._hash !== location.hash) this.closePop();
      if (currentRoute() !== "detail") {
        this.picking = null;
        return;
      }
      const at = parseDetailHref(location.hash);
      if (!at) return;
      this.ensureStyle();
      // (episodes are matched to Stremio's data: the rows themselves carry no address)
      // (a request made while Stremio was still starting can stay unanswered: asked again after 4 s)
      if ((!this.meta0 || this.meta0.id !== at.id) && Date.now() - (this.metaBusy || 0) > 4000) {
        this.metaBusy = Date.now();
        core().getState("meta_details").then((st) => {
          const c = st && st.metaItem && st.metaItem.content;
          if (c && c.type === "Ready" && c.content && c.content.id === at.id) { this.meta0 = c.content; scheduleSync(); }
        }).catch(() => { /* next pass */ }).finally(() => { this.metaBusy = 0; });
      }
      this.episodeButtons(at);
      this.seasonButton(at);
      this.movieButton(at);
      this.streamButtons();
    },

    stateIcon(x) {
      if (!x) return { cls: "", html: DL_ICONS.down, tip: t("Download") };
      if (x.state === "done") return { cls: "is-done", html: DL_ICONS.done, tip: t("Downloaded") };
      if (x.state === "failed") return { cls: "is-failed", html: DL_ICONS.fail, tip: t("Didn't download: {error}", { error: x.error }) };
      if (x.state === "paused") return { cls: "is-paused", html: DL_ICONS.pause, tip: t("Paused") };
      const p = this.percent(x);
      return { cls: "is-busy", html: `<i style="--p:${p}"></i><em>${x.state === "queued" ? "" : p}</em>`, tip: x.state === "queued" ? t("Waiting to download") : t("Downloading {p}%", { p }) };
    },

    paint(btn, x) {
      const s = this.stateIcon(x);
      const key = `${s.cls}|${s.html}`;
      if (btn._key === key) return;
      btn._key = key;
      btn.className = `${btn.className.split(" ").filter((c) => !/^is-/.test(c)).join(" ")} ${s.cls}`.trim();
      btn.innerHTML = s.html;
      btn.title = s.tip;
      btn.setAttribute("aria-label", s.tip);
    },

    episodeButtons(at) {
      if (at.type === "movie") return;
      for (const a of dpage.videoRows()) {
        const path = { videoId: this.videoIdOf(a, at) };
        if (!path.videoId) continue;
        let btn = a.querySelector(":scope > .dxd-ep");
        if (!btn) {
          btn = document.createElement("button");
          btn.className = "dxd-ep";
          btn.type = "button";
          a.append(btn);
        }
        btn.dataset.video = path.videoId;
        this.paint(btn, this.entry(at.id, path.videoId));
      }
    },

    seasonButton(at) {
      const bar = dpage.seasonBar();
      let btn = document.querySelector(".dxd-season");
      if (at.type === "movie" || !bar) { if (btn) btn.remove(); return; }
      // (the newer page: at the top of the episode list, above its search, shaped like it)
      const body = dpage.old() ? null : bar.closest('section[class*="panel-"]')?.querySelector(':scope > [class*="body-"]');
      const placed = btn && (body ? btn.parentElement === body && btn === body.firstElementChild : btn.previousElementSibling === bar);
      if (!placed) {
        if (btn) btn.remove();
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dxd-season" + (body ? " is-panel" : "");
        if (body) body.prepend(btn); else bar.after(btn);
      }
      const ids = this.seasonVideos();
      const have = ids.filter((v) => { const x = this.entry(at.id, v); return x && x.state !== "failed"; }).length;
      const label = have ? t("Download the other {n}", { n: ids.length - have }) : t("Download season ({n})", { n: ids.length });
      const text = !ids.length ? "" : have === ids.length ? `${DL_ICONS.done}<span>${esc(t("Season downloaded"))}</span>` : `${DL_ICONS.down}<span>${esc(label)}</span>`;
      btn.hidden = !ids.length;
      if (btn._html !== text) { btn._html = text; btn.innerHTML = text; }
    },

    shownSeason() {
      const text = dpage.seasonText();
      const m = /(\d+)/.exec(text);
      if (m) return parseInt(m[1], 10);
      return /special/i.test(text) ? 0 : null;
    },

    // An episode row's video id: by its number ("3. Title") in the season shown
    videoIdOf(row, at) {
      const href = quickPlay.videoOf(row.getAttribute("href") || "");
      if (href) return href.videoId;
      const meta = this.meta0;
      if (!meta || meta.id !== at.id) return null;
      const titleEl = dpage.videoTitle(row);
      const num = /^\s*(\d+)\./.exec((titleEl && titleEl.textContent) || "");
      if (!num) return null;
      const episode = parseInt(num[1], 10);
      const season = this.shownSeason();
      const same = (meta.videos || []).filter((v) => v.episode === episode && (season === null || v.season === season));
      const video = same.find((v) => (v.title || v.name) === row.getAttribute("title")) || same[0];
      return video ? video.id : null;
    },

    // The episodes out so far in the season shown
    seasonVideos() {
      const meta = this.meta0;
      const at = parseDetailHref(location.hash);
      if (!meta || !at || meta.id !== at.id) return [];
      const season = this.shownSeason();
      const now = Date.now();
      return (meta.videos || []).filter((v) => v.season === season && (!v.released || Date.parse(v.released) <= now))
        .sort((a, b) => a.episode - b.episode).map((v) => v.id);
    },

    movieButton(at) {
      const row = dpage.actions();
      let btn = document.querySelector(".dxd-movie");
      if (at.type !== "movie" || !row) { if (btn) btn.remove(); return; }
      if (!btn || btn.parentElement !== row) {
        if (btn) btn.remove();
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dxd-movie";
        row.append(btn);
      }
      const x = this.entry(at.id, at.id);
      const s = this.stateIcon(x);
      const label = !x ? t("Download") : x.state === "done" ? t("Downloaded") : x.state === "failed" ? t("Download failed") : x.state === "paused" ? t("Paused") : x.state === "queued" ? t("Waiting…") : t("Downloading {p}%", { p: this.percent(x) });
      const html = `<span class="dxd-ic ${s.cls}">${s.html}</span><span>${esc(label)}</span>`;
      if (btn._html !== html) { btn._html = html; btn.innerHTML = html; }
      dpage.native(btn, row);
    },

    // The ⬇ on each stream in the list: download exactly this one
    streamButtons() {
      const list = dpage.streamPanel();
      const banner = document.querySelector(".dxd-picking");
      if (!list) { if (banner) banner.remove(); return; }
      const path = quickPlay.videoOf(location.hash);
      const picking = this.picking && path && this.picking === path.videoId;
      list.classList.toggle("dxd-is-picking", !!picking);
      if (picking && !banner) {
        const b = document.createElement("div");
        b.className = "dxd-picking";
        b.innerHTML = `${DL_ICONS.down}<span>${esc(t("Choose a stream to download: press ⬇ on its right."))}</span><button class="dxe-btn" data-dxd="unpick">${esc(t("Cancel"))}</button>`;
        list.prepend(b);
      } else if (!picking && banner) banner.remove();
      for (const a of dpage.streamItems()) {
        if (a.querySelector(":scope > .dxd-stream")) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dxd-stream";
        btn.title = t("Download this stream");
        btn.setAttribute("aria-label", t("Download this stream"));
        btn.innerHTML = DL_ICONS.down;
        a.append(btn);
      }
    },

    // Which stream of Stremio's list a row is: rows link to the stream's player address
    async streamFor(row) {
      const href = row.getAttribute("href") || "";
      const s = await core().getState("meta_details").catch(() => null);
      for (const g of (s && Array.isArray(s.streams) ? s.streams : [])) {
        for (const st of (g && g.content && Array.isArray(g.content.content) ? g.content.content : [])) {
          if (st && st.deepLinks && st.deepLinks.player && (href === st.deepLinks.player || href.endsWith(st.deepLinks.player))) return st;
        }
      }
      return null;
    },

    onClick(e) {
      const target = e.target && e.target.closest ? e.target : null;
      if (!target) return;
      const hit = target.closest(".dxd-ep, .dxd-season, .dxd-movie, .dxd-stream, [data-dxd=unpick], .dxd-pop");
      if (!hit) { this.closePop(); return; }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (hit.matches(".dxd-pop")) return this.onPop(e);
      const at = parseDetailHref(location.hash);
      if (hit.matches("[data-dxd=unpick]")) { this.picking = null; scheduleSync(); return; }
      if (hit.matches(".dxd-stream")) {
        const row = hit.closest(dpage.ITEM);
        this.streamFor(row).then((st) => (st ? this.addStream(st) : this.toast(t("Couldn't read that stream. Try again in a moment."))));
        return;
      }
      if (!at) return;
      const title = (this.meta0 && this.meta0.id === at.id && this.meta0.name) || this.titleName();
      if (hit.matches(".dxd-season")) {
        const ids = this.seasonVideos();
        const season = (/(\d+)/.exec(dpage.seasonText()) || [])[1];
        this.download(at.type, at.id, ids, season ? t("{title} · Season {season}", { title, season }) : title, ids.length === 1 ? t("1 episode") : t("{n} episodes", { n: ids.length }));
        return;
      }
      const videoId = hit.matches(".dxd-movie") ? at.id : hit.dataset.video;
      const x = this.entry(at.id, videoId);
      if (x) return this.openPop(hit, x);
      const ep = hit.closest(dpage.VIDEO);
      const epName = ep ? (dpage.videoTitle(ep) || ep).textContent.trim().split("\n")[0] : "";
      this.download(at.type, at.id, [videoId], title, epName || (at.type === "movie" ? t("Film") : ""));
    },

    titleName() {
      return dpage.logoName() || document.title.replace(/\s*[-–|]\s*(Stremio|dx\.bi|Hank).*$/i, "") || "this";
    },

    // ---- The little menu on a button that's already downloading or downloaded ---------------------

    openPop(btn, x) {
      this.closePop();
      ensureExtrasStyle();
      const pop = document.createElement("div");
      pop.className = "dxd-pop";
      const acts = x.state === "done"
        ? [["play", t("Play downloaded")], ["remove", t("Delete download")]]
        : x.state === "failed"
          ? [["retry", t("Try again")], ["remove", t("Remove")]]
          : [[x.state === "paused" ? "resume" : "pause", x.state === "paused" ? t("Resume") : t("Pause")], ["remove", t("Cancel download")]];
      acts.push(["page", t("See all downloads")]);
      pop.innerHTML = (x.state === "failed" ? `<p>${esc(x.error)}</p>` : "") + acts.map(([a, l]) => `<button data-a="${a}">${esc(l)}</button>`).join("");
      pop.dataset.id = x.id;
      pop._hash = location.hash;
      document.body.append(pop);
      const r = btn.getBoundingClientRect();
      pop.style.top = `${Math.min(innerHeight - pop.offsetHeight - 8, r.bottom + 6)}px`;
      pop.style.left = `${Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.right - pop.offsetWidth))}px`;
      this.pop = pop;
    },

    closePop() {
      if (this.pop) this.pop.remove();
      this.pop = null;
    },

    onPop(e) {
      const b = e.target.closest("[data-a]");
      const id = this.pop && this.pop.dataset.id;
      this.closePop();
      if (!b || !id) return;
      this.act(b.dataset.a, id);
    },

    act(a, id) {
      const api = this.api;
      const x = this.list.find((y) => y.id === id);
      if (!api) return;
      if (a === "play") return this.play(x);
      if (a === "page") return this.open();
      if (a === "folder") return api.action("openFolder", id);
      api.action(a, id).then(() => api.list()).then((list) => { this.list = list || []; this.refreshPage(); scheduleSync(); }).catch(() => { /* app closing */ });
    },

    // ---- The Downloads page ----------------------------------------------------------------------

    open(tab) {
      if (!this.api) return;
      this.start();
      ensureExtrasStyle();
      this.ensureStyle();
      this.close();
      if (tab) this.tab = tab;
      const el = document.createElement("div");
      el.className = "dxe-modal";
      el.innerHTML = `<div class="dxe-sheet is-wide dxd-page" role="dialog" aria-label="${esc(t("Downloads"))}"></div>`;
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => {
        e.stopPropagation();
        if (e.type === "keydown" && e.key === "Escape") this.close();
      });
      el.addEventListener("click", (e) => this.onPageClick(e, el));
      el.addEventListener("change", (e) => {
        const s = e.target.closest("select[data-pref]");
        if (s) this.savePrefs({ [s.dataset.pref]: s.dataset.pref === "parallel" ? Number(s.value) : s.value });
      });
      document.body.append(el);
      this.el = el;
      this.sig = "";
      this.api.settings().then((p) => { this.prefs = p; this.refreshPage(true); }).catch(() => { /* app too old */ });
      this.refreshPage(true);
    },

    close() {
      if (this.el) this.el.remove();
      this.el = null;
    },

    onPageClick(e, el) {
      if (e.target === el || e.target.closest("[data-act=close]")) return this.close();
      if (e.target.closest("[data-act=browse]")) { this.close(); location.hash = "#/discover"; return; }
      const tab = e.target.closest("[data-tab]");
      if (tab) { this.tab = tab.dataset.tab; this.refreshPage(true); return; }
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const a = b.dataset.a;
      const api = this.api;
      if (a === "pickFolder") { api.pickFolder().then((p) => { this.prefs = p; this.refreshPage(true); }).catch(() => { /* cancelled */ }); return; }
      if (a === "resetFolder") { this.savePrefs({ folder: this.prefs.defaultFolder }); return; }
      if (a === "openFolder") { api.action("openFolder"); return; }
      if (a === "removeWatched") { api.action("removeWatched"); return; }
      // (deleting asks once: the button turns into "Delete?")
      if (a === "remove" && !b.classList.contains("is-sure")) {
        b.classList.add("is-sure");
        b.textContent = t("Sure?");
        setTimeout(() => { if (b.isConnected) { b.classList.remove("is-sure"); b.textContent = t("Delete"); } }, 4000);
        return;
      }
      this.act(a, b.dataset.id);
    },

    size(bytes) {
      if (!(bytes > 0)) return "";
      return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`;
    },

    eta(x) {
      if (!(x.speed > 0) || !(x.size > 0)) return "";
      const sec = (x.size - x.received) / x.speed;
      if (sec < 60) return t("under a minute left");
      if (sec < 3600) return t("{m} min left", { m: Math.round(sec / 60) });
      return t("{h} h {m} min left", { h: Math.floor(sec / 3600), m: Math.round((sec % 3600) / 60) });
    },

    status(x) {
      if (x.state === "done") return x.watchedAt ? t("{size} · Watched", { size: this.size(x.size) }) : this.size(x.size);
      if (x.state === "failed") return x.error || t("Didn't download");
      if (x.state === "paused") return x.size ? t("Paused · {p}% of {size}", { p: this.percent(x), size: this.size(x.size) }) : t("Paused · {p}%", { p: this.percent(x) });
      if (x.state === "queued") return x.received ? t("Waiting · {p}%", { p: this.percent(x) }) : t("Waiting to start");
      const bits = [`${this.percent(x)}%`, x.size ? t("{got} of {size}", { got: this.size(x.received), size: this.size(x.size) }) : this.size(x.received), x.speed ? `${this.size(x.speed)}/s` : "", this.eta(x)];
      return x.error && /trying again/.test(x.error) ? x.error : bits.filter(Boolean).join(" · ");
    },

    refreshPage(full) {
      const sheet = this.el && this.el.querySelector(".dxd-page");
      if (!sheet) return;
      const sig = `${this.tab}|${this.list.map((x) => `${x.id}:${x.state}:${!!x.watchedAt}:${x.poster}`).join(",")}`;
      if (!full && sig === this.sig) {
        // only the numbers moved: change them in place (keeps hover and scroll)
        for (const x of this.list) {
          const row = sheet.querySelector(`[data-row="${CSS.escape(x.id)}"]`);
          if (!row) continue;
          row.querySelector(".dxd-st").textContent = this.status(x);
          const bar = row.querySelector(".dxd-bar i");
          if (bar) bar.style.width = `${this.percent(x)}%`;
        }
        this.paintTotals(sheet);
        return;
      }
      this.sig = sig;
      const scroll = sheet.querySelector(".dxd-body")?.scrollTop || 0;
      const count = this.visible().length;
      sheet.innerHTML = `
        <div class="dxe-head"><b>${esc(t("Downloads"))}<small>${esc(t("Films and episodes saved on this computer, to watch without internet"))}</small></b><button class="dxe-btn" data-act="close">${esc(t("Close"))}</button></div>
        <div class="dxd-tabs"><button data-tab="list" class="${this.tab === "list" ? "is-on" : ""}">${esc(t("Downloads"))}${count ? ` (${count})` : ""}</button><button data-tab="settings" class="${this.tab === "settings" ? "is-on" : ""}">${esc(t("Settings"))}</button></div>
        <div class="dxd-body">${this.tab === "settings" ? this.settingsHtml() : this.listHtml()}</div>`;
      sheet.querySelector(".dxd-body").scrollTop = scroll;
      this.paintTotals(sheet);
    },

    paintTotals(sheet) {
      const el = sheet.querySelector(".dxd-total");
      if (!el) return;
      const used = this.list.reduce((s, x) => s + (x.state === "done" ? x.size : x.received || 0), 0);
      const saved = used > 0 ? t("{size} saved", { size: this.size(used) }) : t("Nothing saved");
      el.textContent = this.prefs && this.prefs.free > 0 ? t("{saved} · {size} free", { saved, size: this.size(this.prefs.free) }) : saved;
    },

    // Kids profiles see (and play) only the downloads their rules let through; one not looked up yet
    // stays out until it is
    visible() {
      if (!restrict.kidsAge()) return this.list;
      this.asked = this.asked || new Set();
      return this.list.filter((x) => {
        const v = restrict.verdict(x.type, x.metaId);
        if (v === null && !this.asked.has(`${x.type}:${x.metaId}`)) {
          this.asked.add(`${x.type}:${x.metaId}`);
          restrict.decide(x.type, x.metaId).catch(() => false).then(() => this.refreshPage(true));
        }
        return v === true;
      });
    },

    listHtml() {
      const list = this.visible();
      if (!list.length) {
        return `<div class="dxd-empty">${DL_ICONS.down}<b>${esc(t("No downloads yet"))}</b><p>${esc(t("On a film, press Download. On a series, press ⬇ on an episode, or Download season. You choose the quality each time (or once, in Settings), or press ⬇ on any stream in the list to download exactly that one."))}</p><div class="dxe-next" style="justify-content:center"><button class="dxe-btn" data-act="browse">${esc(t("Find something to watch"))}</button></div></div>`;
      }
      const watched = list.filter((x) => x.watchedAt && x.state === "done").length;
      const groups = new Map();
      for (const x of [...list].sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.number ?? 0) - (b.number ?? 0) || a.addedAt - b.addedAt)) {
        if (!groups.has(x.metaId)) groups.set(x.metaId, []);
        groups.get(x.metaId).push(x);
      }
      const row = (x) => {
        const busy = x.state === "downloading" || x.state === "queued";
        const btns = [
          x.state === "done" ? `<button class="dxe-btn is-primary" data-a="play" data-id="${esc(x.id)}">${ICONS.playSmall}${esc(t("Play"))}</button>` : "",
          busy ? `<button class="dxe-btn" data-a="pause" data-id="${esc(x.id)}">${esc(t("Pause"))}</button>` : "",
          x.state === "paused" ? `<button class="dxe-btn" data-a="resume" data-id="${esc(x.id)}">${esc(t("Resume"))}</button>` : "",
          x.state === "failed" ? `<button class="dxe-btn" data-a="retry" data-id="${esc(x.id)}">${esc(t("Try again"))}</button>` : "",
          x.state === "done" && x.watchedAt ? `<button class="dxe-btn" data-a="unwatched" data-id="${esc(x.id)}" title="${esc(t("Keep it: not watched yet"))}">${esc(t("Not watched"))}</button>` : "",
          x.state === "done" ? `<button class="dxe-btn dxd-icon" data-a="folder" data-id="${esc(x.id)}" title="${esc(t("Show the file"))}">${DL_ICONS.folder}</button>` : "",
          `<button class="dxe-btn dxd-del" data-a="remove" data-id="${esc(x.id)}">${esc(t("Delete"))}</button>`,
        ].join("");
        return `<div class="dxd-row is-${x.state}" data-row="${esc(x.id)}">
          <div class="dxd-thumb">${x.background ? `<img src="${esc(x.background)}" alt="" loading="lazy" onerror="this.remove()">` : ""}${x.state === "done" ? "" : `<span class="dxd-bar"><i style="width:${this.percent(x)}%"></i></span>`}</div>
          <div class="dxd-info"><b>${esc(x.episode || x.name || t("Untitled"))}</b><small>${esc([x.quality, x.provider, x.torrent ? t("Torrent") : ""].filter(Boolean).join(" · "))}</small><span class="dxd-st${x.state === "failed" ? " is-bad" : ""}">${esc(this.status(x))}</span></div>
          <div class="dxd-btns">${btns}</div></div>`;
      };
      return `<div class="dxd-bar-top"><span class="dxd-total"></span><span class="dxe-spacer"></span>
          ${watched ? `<button class="dxe-btn" data-a="removeWatched">${esc(t("Delete watched ({n})", { n: watched }))}</button>` : ""}
          <button class="dxe-btn" data-a="openFolder">${DL_ICONS.folder}${esc(t("Open folder"))}</button></div>
        ${[...groups.values()].map((items) => {
          const first = items[0];
          const year = first.year && !String(first.name).includes(first.year) ? ` (${first.year})` : "";
          return `<section class="dxd-group"><header>${first.poster ? `<img src="${esc(first.poster)}" alt="" loading="lazy" onerror="this.remove()">` : ""}<b>${esc(first.name || t("Untitled"))}${esc(year)}</b><small>${esc(first.type !== "series" ? t("Film") : items.length === 1 ? t("1 episode") : t("{n} episodes", { n: items.length }))}</small></header>${items.map(row).join("")}</section>`;
        }).join("")}`;
    },

    settingsHtml() {
      const p = this.prefs || { folder: "…", quality: "ask", autoDelete: "off", parallel: 2 };
      const select = (key, name, options) => `<select data-pref="${key}" aria-label="${esc(t(name))}">${options.map(([v, l]) => `<option value="${esc(v)}"${String(p[key]) === String(v) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
      return `<div class="dxd-settings">
        <div class="dxd-set"><div><b>${esc(t("Download folder"))}</b><small>${esc(t("Where new downloads are saved. Ones already saved stay where they are."))} ${p.free > 0 ? esc(t("{size} free there.", { size: this.size(p.free) })) : ""}</small><code>${esc(p.folder)}</code></div>
          <div class="dxd-set-btns"><button class="dxe-btn is-primary" data-a="pickFolder">${esc(t("Change…"))}</button><button class="dxe-btn" data-a="openFolder">${esc(t("Open"))}</button>${p.defaultFolder && p.folder !== p.defaultFolder ? `<button class="dxe-btn" data-a="resetFolder">${esc(t("Use the default"))}</button>` : ""}</div></div>
        <div class="dxd-set"><div><b>${esc(t("Quality"))}</b><small>${esc(t("What the Download buttons save. \"Ask each time\" lets you choose for every download, including picking the exact stream yourself."))}</small></div>
          ${select("quality", "Quality", [["ask", t("Ask each time")], ...DL_QUALITIES.map(([v, l]) => [v, t(l)])])}</div>
        <div class="dxd-set"><div><b>${esc(t("Delete watched downloads"))}</b><small>${esc(t("A download counts as watched once you play it to the end in Hank. You can always delete any download yourself."))}</small></div>
          ${select("autoDelete", "Delete watched downloads", [["off", t("Never: I'll delete them")], ["finished", t("As soon as I finish one")], ["day", t("A day after I finish one")]])}</div>
        <div class="dxd-set"><div><b>${esc(t("Downloads at once"))}</b><small>${esc(t("More at once can be quicker on a fast connection."))}</small></div>
          ${select("parallel", "Downloads at once", [[1, "1"], [2, "2"], [3, "3"], [4, "4"]])}</div>
        <p class="dxe-note">${esc(t("Downloads are ordinary video files with their subtitles beside them, so other players can open them too. Debrid and direct streams download fastest; torrents download through Hank's streaming server from the people sharing them."))}</p>
      </div>`;
    },

    ensureStyle() {
      if (document.getElementById("dxbi-downloads-style")) return;
      const style = document.createElement("style");
      style.id = "dxbi-downloads-style";
      style.textContent = `
  .dxd-ep { position: absolute; top: 50%; right: .9rem; z-index: 3; width: 2.3rem; height: 2.3rem; margin-top: -1.15rem; display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 1.5px solid rgba(255,255,255,.35); border-radius: 50%; background: rgba(20,20,22,.7); color: #fff; cursor: pointer; opacity: .75; transition: opacity .15s, background-color .15s, border-color .15s; }
  [class*="video-container"]:has(> .dxd-ep), [class*="video-"][class*="button-container"]:has(> .dxd-ep) { position: relative; padding-right: 3.6rem !important; }
  [class*="video-container"]:hover > .dxd-ep, [class*="video-"][class*="button-container"]:hover > .dxd-ep, .dxd-ep:focus-visible, .dxd-ep:not(:is(.is-done, .is-busy, .is-paused, .is-failed)):hover { opacity: 1; }
  .dxd-ep:hover { background: rgba(255,255,255,.18); border-color: #fff; }
  .dxd-ep svg { width: 1.15rem; height: 1.15rem; }
  .dxd-ep.is-done, .dxd-ic.is-done { opacity: 1; border-color: transparent; background: var(--dx-accent, #e50914); }
  .dxd-ep.is-failed { opacity: 1; border-color: #ff6b6b; color: #ff6b6b; }
  .dxd-ep.is-busy, .dxd-ep.is-paused { opacity: 1; }
  .dxd-ep.is-busy i, .dxd-ic.is-busy i { position: absolute; inset: -1.5px; border-radius: 50%; background: conic-gradient(var(--dx-accent, #e50914) calc(var(--p) * 1%), transparent 0); -webkit-mask: radial-gradient(circle, transparent 58%, #000 60%); mask: radial-gradient(circle, transparent 58%, #000 60%); }
  .dxd-ep.is-busy em, .dxd-ic.is-busy em { font: 800 .65rem Inter, system-ui, sans-serif !important; font-style: normal; }
  .dxd-season { align-self: flex-start; display: inline-flex; align-items: center; gap: .5rem; height: 2.4rem; margin: .4rem 1rem .6rem; padding: 0 1rem; border: 1.5px solid rgba(255,255,255,.25); border-radius: 999px; background: rgba(42,42,48,.65); color: #fff; font: 700 .88rem Inter, system-ui, sans-serif !important; cursor: pointer; }
  .dxd-season:hover, .dxd-season:focus-visible { background: rgba(255,255,255,.16); border-color: #fff; }
  .dxd-season svg { width: 1.05rem; height: 1.05rem; }
  .dxd-season.is-panel { align-self: stretch; justify-content: center; height: 44px; margin: 4px 10px 6px; border: 0; border-radius: 999px; background: rgba(255,255,255,.05); color: rgba(255,255,255,.85); font-weight: 600; }
  .dxd-season.is-panel:hover, .dxd-season.is-panel:focus-visible { background: rgba(255,255,255,.12); color: #fff; }
  [data-dx-native] .dxd-ic { display: inline-flex; width: 1.25rem; height: 1.25rem; }
  [data-dx-native] .dxd-ic svg { width: 100%; height: 100%; }
  [data-dx-native].dx-hide-btn.is-on { background: #fff; color: #000; }
  a[data-dx-native] { text-decoration: none; }
  .dxd-movie:not([data-dx-native]) { height: 3rem; margin-bottom: 1rem; display: inline-flex; align-items: center; gap: .5rem; padding: 0 1.25rem 0 .9rem; border-radius: 999px; background: rgba(42,42,48,.65); border: 1.5px solid rgba(255,255,255,.28); color: #fff; font: 700 1rem Inter, system-ui, sans-serif !important; cursor: pointer; white-space: nowrap; transition: background-color .2s, border-color .2s; }
  .dxd-movie:not([data-dx-native]):hover, .dxd-movie:not([data-dx-native]):focus-visible { background: rgba(255,255,255,.16); border-color: #fff; }
  .dxd-ic { position: relative; width: 1.7rem; height: 1.7rem; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; }
  .dxd-ic svg { width: 1.2rem; height: 1.2rem; }
  .dxd-stream { position: absolute; top: 50%; right: .8rem; z-index: 3; width: 2.4rem; height: 2.4rem; margin-top: -1.2rem; display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 50%; background: rgba(255,255,255,.08); color: #fff; cursor: pointer; opacity: 0; transition: opacity .15s, background-color .15s; }
  [class*="stream-container"]:has(> .dxd-stream), a[class*="stream-"]:has(> .dxd-stream) { position: relative; }
  [data-dxv]:has(> .dxd-stream) > .dxv-row { padding-right: 3rem; }
  [class*="stream-container"]:hover > .dxd-stream, a[class*="stream-"]:hover > .dxd-stream, .dxd-stream:focus-visible, .dxd-is-picking .dxd-stream { opacity: 1; }
  .dxd-is-picking .dxd-stream { background: var(--dx-accent, #e50914); }
  .dxd-stream:hover { background: rgba(255,255,255,.22); }
  .dxd-stream svg { width: 1.2rem; height: 1.2rem; }
  .dxd-picking { display: flex; align-items: center; gap: .7rem; margin: .4rem 0 .8rem; padding: .7rem .9rem; border-radius: 14px; background: color-mix(in srgb, var(--dx-accent, #e50914) 22%, rgba(20,20,22,.9)); color: #fff; font: 600 .88rem Inter, system-ui, sans-serif !important; }
  .dxd-picking span { flex: 1; }
  .dxd-picking svg { width: 1.2rem; height: 1.2rem; }
  .dxd-pop { position: fixed; z-index: 100003; min-width: 13rem; max-width: 22rem; padding: .35rem; border-radius: 14px; background: rgba(24,24,28,.98); border: 1px solid rgba(255,255,255,.1); box-shadow: 0 18px 50px rgba(0,0,0,.6); font-family: Inter, system-ui, sans-serif; }
  .dxd-pop p { margin: .4rem .6rem .5rem; color: #ff8a8a; font: 500 .8rem/1.4 Inter, system-ui, sans-serif !important; }
  .dxd-pop button { display: block; width: 100%; padding: .6rem .75rem; border: 0; border-radius: 8px; background: none; color: #fff; text-align: left; font: 600 .88rem Inter, system-ui, sans-serif !important; cursor: pointer; }
  .dxd-pop button:hover, .dxd-pop button:focus-visible { background: rgba(255,255,255,.1); }
  .dxd-toast { position: fixed; left: 50%; bottom: 2.2rem; z-index: 100004; max-width: min(40rem, calc(100vw - 2rem)); padding: .85rem 1.3rem; border-radius: 14px; background: rgba(24,24,28,.96); border: 1px solid rgba(255,255,255,.1); color: #fff; font: 600 .88rem/1.4 Inter, system-ui, sans-serif !important; box-shadow: 0 16px 50px rgba(0,0,0,.55); transform: translate(-50%, 1rem); opacity: 0; pointer-events: none; transition: opacity .2s, transform .2s; cursor: pointer; }
  .dxd-toast.is-on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
  .dxd-choose { width: 32rem; }
  .dxd-qs { display: flex; flex-direction: column; gap: .35rem; padding: .2rem 1rem; }
  .dxd-q { display: block; width: 100%; padding: .75rem .9rem; border: 1.5px solid transparent; border-radius: 8px; background: rgba(255,255,255,.05); color: #fff; text-align: left; cursor: pointer; }
  .dxd-q:hover, .dxd-q:focus-visible { background: rgba(255,255,255,.1); border-color: rgba(255,255,255,.5); outline: none; }
  .dxd-q b { display: block; font: 700 1rem Inter, system-ui, sans-serif !important; }
  .dxd-q span { display: block; margin-top: .2rem; color: rgba(255,255,255,.55); font: 500 .8rem/1.4 Inter, system-ui, sans-serif !important; }
  .dxd-q.is-src { margin-top: .4rem; border-color: rgba(255,255,255,.12); background: none; }
  .dxd-always input { -webkit-appearance: checkbox; appearance: auto; position: static; display: inline-block; width: 1rem; height: 1rem; margin: 0; opacity: 1; accent-color: var(--dx-accent, #e50914); }
  .dxd-always { display: flex; align-items: center; gap: .5rem; color: rgba(255,255,255,.6); font: 500 .8rem Inter, system-ui, sans-serif !important; cursor: pointer; }
  .dxd-page { height: min(46rem, calc(100vh - 4rem)); }
  .dxd-tabs { display: flex; gap: .35rem; padding: 0 1.4rem .6rem; border-bottom: 1px solid rgba(255,255,255,.08); }
  .dxd-tabs button { height: 2.3rem; padding: 0 1rem; border: 0; border-radius: 999px; background: none; color: rgba(255,255,255,.6); font: 700 .88rem Inter, system-ui, sans-serif !important; cursor: pointer; }
  .dxd-tabs button:hover { color: #fff; }
  .dxd-tabs button.is-on { background: #fff; color: #000; }
  .dxd-body { flex: 1; min-height: 0; overflow-y: auto; padding: .8rem 1.4rem 1.4rem; }
  .dxd-bar-top { display: flex; align-items: center; gap: .5rem; margin-bottom: .6rem; }
  .dxd-bar-top .dxe-spacer { flex: 1; }
  .dxd-total { color: rgba(255,255,255,.6); font: 600 .88rem Inter, system-ui, sans-serif !important; }
  .dxe-btn svg { width: 1rem; height: 1rem; }
  .dxd-group { margin-top: 1rem; }
  .dxd-group header { display: flex; align-items: center; gap: .7rem; margin-bottom: .5rem; }
  .dxd-group header img { width: 2.2rem; height: 3.3rem; border-radius: 4px; object-fit: cover; }
  .dxd-group header b { font: 800 1rem Inter, system-ui, sans-serif !important; }
  .dxd-group header small { color: rgba(255,255,255,.45); font: 600 .8rem Inter, system-ui, sans-serif !important; }
  .dxd-row { display: flex; align-items: center; gap: .9rem; padding: .55rem; border-radius: 14px; }
  .dxd-row:hover { background: rgba(255,255,255,.04); }
  .dxd-thumb { position: relative; flex: none; width: 9rem; aspect-ratio: 16 / 9; border-radius: 8px; overflow: hidden; background: rgba(255,255,255,.06); }
  .dxd-thumb img { width: 100%; height: 100%; object-fit: cover; }
  .dxd-row:not(.is-done) .dxd-thumb img { opacity: .55; }
  .dxd-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: rgba(255,255,255,.2); }
  .dxd-bar i { display: block; height: 100%; background: var(--dx-accent, #e50914); transition: width .6s; }
  .dxd-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: .15rem; }
  .dxd-info b { font: 700 1rem/1.3 Inter, system-ui, sans-serif !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dxd-info small { color: rgba(255,255,255,.5); font: 600 .8rem Inter, system-ui, sans-serif !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dxd-st { color: rgba(255,255,255,.75); font: 500 .8rem/1.35 Inter, system-ui, sans-serif !important; font-variant-numeric: tabular-nums; }
  .dxd-st.is-bad { color: #ff7b7b; }
  .dxd-btns { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .35rem; }
  .dxd-btns .dxe-btn { height: 2.2rem; padding: 0 .8rem; }
  .dxd-btns .dxd-icon { padding: 0 .6rem; }
  .dxd-del.is-sure { background: #c62828; }
  .dxd-empty { display: flex; flex-direction: column; align-items: center; gap: .7rem; margin: 4rem auto; max-width: 30rem; text-align: center; color: rgba(255,255,255,.6); }
  .dxd-empty svg { width: 2.6rem; height: 2.6rem; color: rgba(255,255,255,.4); }
  .dxd-empty b { color: #fff; font: 800 1.2rem Inter, system-ui, sans-serif !important; }
  .dxd-empty p { margin: 0; font: 500 .88rem/1.55 Inter, system-ui, sans-serif !important; }
  .dxd-settings { display: flex; flex-direction: column; gap: .35rem; }
  .dxd-set { display: flex; align-items: center; gap: 1.2rem; padding: 1rem; border-radius: 14px; background: rgba(255,255,255,.04); }
  .dxd-set > div:first-child { flex: 1; min-width: 0; }
  .dxd-set b { display: block; font: 700 1rem Inter, system-ui, sans-serif !important; }
  .dxd-set small { display: block; margin-top: .25rem; color: rgba(255,255,255,.55); font: 500 .8rem/1.45 Inter, system-ui, sans-serif !important; }
  .dxd-set code { display: block; margin-top: .5rem; padding: .45rem .6rem; border-radius: 8px; background: rgba(0,0,0,.35); color: #fff; font: 500 .8rem ui-monospace, monospace !important; word-break: break-all; }
  .dxd-set-btns { display: flex; flex-wrap: wrap; gap: .35rem; justify-content: flex-end; max-width: 15rem; }
  .dxd-set select { height: 2.5rem; min-width: 13rem; padding: 0 .7rem; border: 1px solid rgba(255,255,255,.2); border-radius: 8px; background: #1c1c20; color: #fff; font: 600 .88rem Inter, system-ui, sans-serif !important; }
  .dxd-settings .dxe-note { margin: .8rem .2rem 0; color: rgba(255,255,255,.45); font: 500 .8rem/1.5 Inter, system-ui, sans-serif !important; }
`;
      document.head.append(style);
    },
  };

  // The last streams the phone app was shown (api.phone.streams), for api.phone.play
  let phoneStreams = null;
  const api = {
    settings,
    // Hank's translations, for dx.bi TV's own screens (dxbi-tv.js) and the phone apps
    t,
    language: () => (uiLang >= 0 ? UI_LANGS[uiLang] : "en"),
    // (dx.bi TV and the phone apps write what their own player did here, so it's in Report a problem)
    note: (text) => log(text),
    // dx.bi TV: Android says it's running short of memory. Lite mode for the rest of this run (unless
    // it's set to Off), and pictures decoded ahead are let go, so the page is less likely to be closed
    lowMemory() {
      if (lite.lowMemory || !IN_TV) return;
      lite.lowMemory = true;
      decoded.clear();
      log("low memory: lite mode for this run");
      applyAccent();
      scheduleSync();
    },
    sync,
    downloads,
    sfx,
    convert,
    streamInfo,
    viewers,
    restrict,
    whoIsWatching,
    homeLayout,
    guidedSetup,
    episodes,
    calendarFill,
    report,
    about,
    // the app's own player: seconds just spent watching (Watch stats)
    statsPlayed: (sec) => stats.played(sec),
    // Scrobble hooks: on(fn) for trackers; emit(action, { type, metaId, videoId }, progress) from Hank's own players
    scrobble: { on: (fn) => scrobble.on(fn), emit: (action, media, progress) => scrobble.emit(action, media, progress) },
    // dx.bi's phone app: what Home's own rows show, as data for its native screens (read only; the
    // page's rows above are built from the same things)
    phone: {
      // Tracking (the phones' own screens): AniList, MyAnimeList, Trakt and Simkl. connect gives the
      // link to open (for Trakt and Simkl, with a code to type there: in state)
      tracking: {
        state: () => animeSync.state(),
        connect: (site) => animeSync.connectAny(site),
        cancel: () => { animeSync.cancel(); return animeSync.state(); },
        disconnect: (site) => { animeSync.disconnectAny(site); return animeSync.state(); },
      },
      // Remind me (the phones' own screens): upcoming gives what the OS should say, and when
      reminders: {
        has: (id) => reminders.has(id),
        toggle(id, name) { reminders.toggle(id, name); return reminders.has(id); },
        async upcoming() {
          episodes.refresh(true);
          if (episodes.loading) await episodes.loading.catch(() => {});
          return reminders.upcoming(episodes.index);
        },
      },
      // Debrid accounts and caching progress (the phones' own screens). Keys go in and never come
      // back out: state says only whether one is there and what the service said about it
      debrid: {
        state() {
          const a = debridAccounts.all();
          return Object.keys(DEBRID_ACCOUNTS).map((id) => ({
            id,
            name: DEBRID_ACCOUNTS[id].name,
            page: DEBRID_ACCOUNTS[id].page,
            usable: debridAccounts.usable(id),
            added: !!(a[id] && !a[id].refused),
            busy: debridAccounts.busy === id,
            status: debridAccounts.status(id, a[id]),
            note: debridAccounts.notes[id] || DEBRID_ACCOUNTS[id].caution?.() || "",
          }));
        },
        async add(id, key) { await debridAccounts.add(id, key); return this.state(); },
        remove(id) { debridAccounts.remove(id); return this.state(); },
        async refresh() { await debridAccounts.refresh(); return this.state(); },
        // { player address: { state, label } } for the open title's uncached debrid streams
        async cache() {
          if (!debridAccounts.keys().length) return {};
          await debridCache.refresh();
          await debridCache.poll();
          const out = {};
          // (keyed by the address phone.streams gave, as the phone has it)
          for (const x of (phoneStreams ? phoneStreams.items : [])) { const link = x.st.deepLinks.player; const st = debridCache.stateFor(link); if (st) out[link] = st; }
          return out;
        },
        // Picking one that isn't ready: adds it to the account, as the computer does
        async addStream(link) {
          const r = debridCache.rows.get(webTorrents.norm(link));
          if (r) await debridCache.add(r);
          return this.cache();
        },
      },
      // Downloads (Downloads.kt): the stream to save for one film or episode in a quality ("best",
      // "2160", "1080", "720", "small"), picked straight from the addons as the computer does, in
      // the shape the player hand-off has. { stream } or { error }
      async download(type, metaId, videoId, quality) {
        const r = await downloads.spec(type, metaId, videoId || metaId, quality || "best");
        return this.downloadAnswer(r, type, metaId, videoId || metaId);
      },
      // One stream from phone.streams' list, to download (a torrent: the app's engine fetches it)
      async downloadOption(index) {
        const item = phoneStreams && phoneStreams.items[index];
        if (!item) return { error: t("That stream isn't there any more. Open the list again.") };
        const state = await core().getState("meta_details").catch(() => null);
        const sel = state && state.selected;
        const type = sel && sel.metaPath && sel.metaPath.type;
        const metaId = sel && sel.metaPath && sel.metaPath.id;
        const videoId = (sel && sel.streamPath && sel.streamPath.id) || metaId;
        if (!type || !metaId) return { error: t("Couldn't tell which title that's for. Try again.") };
        let addon = null;
        for (const g of (state && Array.isArray(state.streams) ? state.streams : [])) if (g && g.content && Array.isArray(g.content.content) && g.content.content.includes(item.st)) addon = g.addon;
        const r = await downloads.spec(type, metaId, videoId, "best", { ...item, addon });
        return this.downloadAnswer(r, type, metaId, videoId);
      },
      // downloads.spec's answer in the shape the phone's player hand-off has: { stream } or { error }
      downloadAnswer(r, type, metaId, videoId) {
        if (!r.spec) return { error: r.error || t("Couldn't find a stream to download.") };
        const s = r.spec;
        return {
          stream: {
            url: s.url,
            // (a torrent: Downloads.kt makes its address. Addons' "sources" list its trackers)
            magnet: s.torrent ? {
              infoHash: s.torrent.infoHash,
              fileIdx: s.torrent.fileIdx == null ? -1 : s.torrent.fileIdx,
              trackers: s.torrent.sources.filter((x) => /^tracker:/.test(x)).map((x) => x.replace(/^tracker:/, "")),
              name: s.filename,
            } : null,
            headers: s.headers,
            subtitles: s.subtitles.map((x, i) => ({ url: x.url, lang: x.lang, label: x.lang, start: i === 0 })),
            title: s.name || "Hank",
            subtitle: s.episode,
            background: s.background,
            poster: s.poster,
            type, metaId, videoId,
            season: s.season, number: s.number,
            quality: s.quality, provider: s.provider, filename: s.filename, size: s.size,
          },
        };
      },
      // Your stats, for the app's own screen (null when Watch stats is off)
      stats() {
        if (!settings.watchStats) return null;
        stats.flush();
        const x = stats.summary();
        return {
          year: x.year,
          since: stats.data.since || Date.now(),
          total: x.total,
          tiles: x.tiles.map(([label, sec]) => ({ label: String(label), sec })),
          streak: x.streak,
          days: x.bars.map((b) => ({ day: dayKey(b.day), sec: b.sec })),
          top: x.top.map((e) => ({ id: e.id, name: e.n || t("Untitled"), type: e.type, poster: e.p && /^https:/.test(e.p) ? e.p : null, sec: e.ys })),
          genres: x.genres.map(([name, sec]) => ({ name, sec })),
          hour: x.hourPeak ? Number(x.hourPeak[0]) : null,
          day: x.dayPeak ? x.dayPeak[0] : null,
          movies: x.movies,
          series: x.series,
        };
      },
      // The cast with their photos: TMDB's (with a TMDB key in dx.bi settings), and Wikipedia's for anyone
      // TMDB has none of, or for everyone without a key. [names]: the title's cast and directors as Stremio
      // lists them ({name, role}), used when TMDB has nothing
      async cast(type, imdb, names) {
        const fromTmdb = settings.tmdbKey.trim() && /^tt\d+$/.test(imdb || "") ? await this.castFromTmdb(type, imdb).catch(() => null) : null;
        const list = (fromTmdb && fromTmdb.length ? fromTmdb : (Array.isArray(names) ? names : []).map((n) => ({ name: String(n.name || n), role: n.role || "" })))
          .map((p) => ({ name: p.name, role: p.role || "", photo: p.photo || null }));
        const missing = list.filter((p) => !p.photo).slice(0, 16);
        const photos = await Promise.all(missing.map((p) => this.wikipediaPhoto(p.name)));
        missing.forEach((p, i) => { p.photo = photos[i]; });
        return list;
      },
      async castFromTmdb(type, imdb) {
        const token = settings.tmdbKey.trim();
        const key = `cast:${type}:${imdb}`;
        const cached = readCached(key);
        if (cached !== undefined) return cached;
        const bearer = token.startsWith("eyJ");
        const get = (path) => fetch(`https://api.themoviedb.org/3${path}${bearer ? "" : `${path.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(token)}`}`, {
          headers: bearer ? { authorization: `Bearer ${token}` } : {},
          signal: AbortSignal.timeout(10000),
        }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        const kind = type === "movie" ? "movie" : "tv";
        const found = await get(`/find/${encodeURIComponent(imdb)}?external_source=imdb_id`);
        const first = found && found[`${kind}_results`] && found[`${kind}_results`][0];
        if (!first) return null;
        // (a series: everyone across its seasons, with their main character)
        const credits = await get(kind === "tv" ? `/tv/${first.id}/aggregate_credits` : `/movie/${first.id}/credits`);
        if (!credits) return null;
        const photo = (p) => (p ? `https://image.tmdb.org/t/p/w185${p}` : null);
        const crew = (credits.crew || []).filter((c) => c.job === "Director" || (c.jobs || []).some((j) => j.job === "Director"));
        const result = [
          ...crew.slice(0, 2).map((c) => ({ name: c.name, role: "Director", photo: photo(c.profile_path) })),
          ...(credits.cast || []).slice(0, 20).map((c) => ({ name: c.name, role: c.character || (c.roles && c.roles[0] && c.roles[0].character) || "", photo: photo(c.profile_path) })),
        ];
        writeCached(key, result);
        return result;
      },
      // A person's picture from Wikipedia: only from a page about someone in film or TV (a name can
      // belong to anyone)
      async wikipediaPhoto(name) {
        const key = `person:${name}`;
        const cached = readCached(key);
        if (cached !== undefined) return cached;
        const screen = /\b(actor|actress|director|filmmaker|comedian|screenwriter|producer|presenter|voice|television|film)\b/i;
        let photo = null;
        try {
          const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/ /g, "_"))}?redirect=true`, { signal: AbortSignal.timeout(8000) });
          const j = r.ok ? await r.json() : null;
          if (j && j.type === "standard" && screen.test(j.description || "") && j.thumbnail && /^https:/.test(j.thumbnail.source)) photo = j.thumbnail.source;
        } catch (_) {
          return null; // offline: try again another time
        }
        writeCached(key, photo);
        return photo;
      },
      async billboard() {
        if (!settings.billboard) return [];
        const items = hero.items.length ? hero.items : await hero.load();
        return items.map((m) => ({
          id: m.id,
          type: m.type,
          name: m.name,
          description: m.description || "",
          background: hero.background(m),
          logo: artworkUrl(m.logo) || (isImdb(m.id) && metadataSource.englishArtFits(m._configuredMeta || !m._stock) ? art.logo(m.id) : null),
          year: m.releaseInfo ? String(m.releaseInfo) : "",
          runtime: formatRuntime(m.runtime),
          genres: (m.genres || m.genre || []).slice(0, 3),
          imdb: m.imdbRating || null,
        }));
      },
      myList() {
        if (settings.myList === "off") return [];
        return myList.groups().map(([name, list]) => ({
          name,
          items: list.map((i) => ({ id: i._id, type: i.type, name: i.name, poster: i.poster || (isImdb(i._id) ? `https://images.metahub.space/poster/small/${i._id}/img` : null) })),
        }));
      },
      // Your debrid cloud and From your Letterboxd, those that are on and have something: [{ name, kind,
      // items }]. Waits a little for one still being fetched; the rest come on Home's next refresh
      async homeRows() {
        const kids = viewers.current().kids;
        const user = !kids && letterboxd.reachable() ? letterboxd.user() : "";
        const { sites, sig } = debridCloud.wanted();
        const waits = [];
        if (user && !letterboxd.saved(user)) waits.push(letterboxd.need(user));
        if (sites.length && !debridCloud.fresh(sig)) waits.push(debridCloud.need(sites, sig));
        if (waits.length) await Promise.race([Promise.all(waits), new Promise((r) => setTimeout(r, 15000))]);
        const films = user && letterboxd.saved(user);
        const files = sites.length && debridCloud.fresh(sig);
        // (named in the viewer's language here: home-rows-test runs phoneHomeRows on its own)
        return phoneHomeRows(files && files.list, films && films.list).map((r) => ({ ...r, name: t(r.name) }));
      },
      // One of homeRows' debrid files, by its id: { url, title } to play in the app's own player, or { error }
      async debridCloudPlay(id) {
        const { sites, sig } = debridCloud.wanted();
        if (!sites.length) return { error: t("Your debrid cloud is off. Turn it on in Hank settings → Home.") };
        const find = () => ((debridCloud.fresh(sig) || {}).list || []).find((x) => cloudId(x) === String(id));
        // (the list is only kept a while: fetch it again rather than say it's gone)
        if (!find()) await debridCloud.need(sites, sig);
        const x = find();
        if (!x) return { error: t("That file isn't in your debrid account any more.") };
        try {
          return await debridCloud.stream(x);
        } catch (err) {
          log("debrid cloud play failed", err && err.message);
          return { error: t("{service} didn't give a link to play. Try again in a moment.", { service: DEBRID_ACCOUNTS[x.site].name }) };
        }
      },
      // null while it's still being worked out (ask again shortly)
      forYou() {
        if (!settings.forYou || viewers.current().kids) return { items: [] };
        const seed = forYou.seed();
        if (!seed) return { items: [] };
        const sig = `${viewers.current().id}|${seed._id}`;
        const data = forYou.saved(sig);
        if (!data) {
          if (forYou.loading !== sig) {
            forYou.loading = sig;
            forYou.load(seed, sig).catch(() => { forYou.loading = null; });
          }
          return null;
        }
        return { name: t("Because you watched {title}", { title: data.name }), items: data.list.map((i) => ({ id: i._id, type: i.type, name: i.name, poster: i.poster || null })) };
      },
      // Airing this week: each show's next episode (or the one just out), soonest first
      airing() {
        if (!settings.airingRow) return [];
        episodes.refresh();
        const byShow = new Map();
        for (const [id, e] of episodes.index) {
          const eps = e.upcoming || [];
          if (!eps.length) continue;
          const key = String(e.name || id).toLowerCase().replace(/[^a-z0-9]+/g, "");
          const prev = byShow.get(key);
          if (!prev || eps[0].t < prev.ep.t) byShow.set(key, { id, e, ep: eps[0], more: eps.length - 1 });
        }
        return [...byShow.values()].sort((a, b) => a.ep.t - b.ep.t).slice(0, 12).map(({ id, e, ep, more }) => ({
          id,
          name: e.name || "",
          background: e.background || (isImdb(id) ? art.backgroundMedium(id) : e.poster || null),
          still: ep.t <= Date.now() ? ep.th || null : null,
          season: ep.s,
          episode: ep.e,
          title: ep.n && !/^episode\s*\d+$/i.test(ep.n) ? ep.n : "",
          more,
          time: ep.t,
          when: whenText(ep.t),
          countdown: countdownText(ep.t),
          out: ep.t <= Date.now(),
        }));
      },
      // Customise Home, for this viewer: rows by `${addon id}/${type}/${catalog id}`
      layout() {
        const { order, hidden, names } = homeLayout.data();
        return { order, hidden, names };
      },
      // A title's scores (MDBList with a key, else Wikidata), what critics said (Wikipedia) and audience
      // reviews (TMDB, with a key): what the Reviews sheet shows
      async reviews(type, id) {
        if (!settings.reviews) return null;
        const t = { type, id, key: `${type}:${id}` };
        const data = reviews.data.get(t.key) || (await reviews.load(t));
        const [wiki, tmdb] = await Promise.all([
          data.article ? reviews.wikipedia(data.article).catch(() => null) : null,
          settings.tmdbKey.trim() && (data.ids.imdb || data.ids.tmdb) ? reviews.tmdb(data.ids).catch((err) => ({ error: err.message })) : null,
        ]);
        return {
          scores: (data.scores || []).map((s) => ({ source: s.source, name: s.name, note: s.note || "", value: String(s.value), votes: s.votes || 0, url: s.url || null })),
          scoresFrom: data.fromMdblist ? "MDBList" : data.scores && data.scores.length ? "Wikidata" : null,
          mdbError: data.mdbError || null,
          critics: wiki && wiki.text && wiki.text.length ? { text: wiki.text, url: wiki.url } : null,
          audience: tmdb ? { reviews: tmdb.reviews || [], total: tmdb.total || 0, url: tmdb.url || null, error: tmdb.error || null } : null,
          missing: [!settings.tmdbKey.trim() && "tmdb", !settings.mdblistKey.trim() && "mdblist"].filter(Boolean),
        };
      },
      // Library addons (StremThru Store and the like) keep whole season packs under their own "other"
      // ids: the file in one of them for the episode open in details, offered beside the addons' streams
      libraryCache: new Map(),
      libraryMetaCache: new Map(),

      fileDetails(video) {
        let fileId = String(video.id || "").split(":").pop() || "";
        try { fileId = decodeURIComponent(fileId); } catch (_) { /* use the encoded id as-is */ }
        const seasonFolder = /^(?:season|series|s)[ ._-]*(\d\d?)(?:\b.*)?$/i;
        const seasonEpisode = /(?:^|[^a-z0-9])s(\d\d?)[ ._-]*e(\d\d?\d?)(?:[^0-9]|$)/i;
        const crossSeasonEpisode = /(?:^|[^0-9])(\d\d?)x(\d\d?\d?)(?:[^0-9]|$)/i;
        const namedEpisode = /(?:^|[\s._-]|\[|\u0028)(?:episode|ep|e)[\s._-]*(\d\d?\d?)(?=$|[\s._-]|\]|\u0029)/i;
        const standaloneEpisode = /(?:^|[-_.]|\[|\u0028)\s*(\d\d?\d?)(?=$|[\s._-]|\]|\u0029)/i;
        const extraMarker = /(?:^|[\s._\-]|\[|\u0028)(?:NCED|NCOP|OVA|OAD|SP|PV|MENU|PREVIEW|EXTRAS|SPECIALS?)(?=$|[\s._\-\d]|\]|\u0029)/i;
        const isolatedOpeningEnding = /(?:^|[\s._\-]|\[|\u0028)(?:OP|ED)\s*\d*(?=$|[\s._\-]|\]|\u0029)/i;
        const extraFolder = /^(?:specials?|ovas?|oads?|extras?)$/i;
        let folderSeason = null;
        let inSeasonFolder = false;
        let inExtraFolder = false;
        let detectedSeason = null;
        let detectedEpisode = null;
        let isExtra = false;

        for (const path of [String(video.title || ""), fileId]) {
          const parts = path.split(/[\\/]/);
          const leaf = parts.at(-1) || "";
          for (const folder of parts.slice(0, -1)) {
            if (extraFolder.test(folder.trim())) inExtraFolder = true;
            const found = seasonFolder.exec(folder.trim());
            if (found) {
              folderSeason = Number(found[1]);
              inSeasonFolder = true;
            }
          }

          if (extraMarker.test(leaf) || inExtraFolder) {
            isExtra = true;
            continue;
          }

          const se = seasonEpisode.exec(leaf);
          const cross = crossSeasonEpisode.exec(leaf);
          let episode = null;
          if (se) {
            detectedSeason = Number(se[1]);
            episode = Number(se[2]);
          } else if (cross) {
            detectedSeason = Number(cross[1]);
            episode = Number(cross[2]);
          } else {
            const named = namedEpisode.exec(leaf);
            const standalone = standaloneEpisode.exec(leaf);
            episode = named ? Number(named[1]) : standalone ? Number(standalone[1]) : null;
          }
          if (episode !== null) {
            detectedEpisode = episode;
            break;
          }
          if (isolatedOpeningEnding.test(leaf) && !se && !cross) isExtra = true;
        }

        const season = isExtra ? 0
          : detectedSeason !== null ? detectedSeason
            : inSeasonFolder ? folderSeason
              : video.season == null ? null : Number(video.season);
        const episode = isExtra ? null : detectedEpisode !== null ? detectedEpisode
          : video.episode == null ? null : Number(video.episode);
        const title = String(video.title || video.name || fileId).split(/[\\/]/).pop() || fileId;
        return { season, episode, title, id: video.id, path: String(video.title || video.name || fileId) };
      },

      async libraryStreams(state, items) {
        const selected = state && state.selected && state.selected.streamPath;
        const metaResult = state && state.metaItem && state.metaItem.content;
        const meta = metaResult && metaResult.type === "Ready" && metaResult.content;
        if (!meta || !selected || !selected.id || !["movie", "series"].includes(meta.type)) return [];
        await metadataSource.refresh();
        const targetVideo = (meta.videos || []).find((video) => video.id === selected.id);
        if (meta.type === "series" && !targetVideo) return [];

        const normalize = (value) => {
          const text = String(value || "").normalize("NFKC")
            .toLowerCase()
            .replace(/\b(19|20)\d{2}\b/g, " ")
            .replace(/\b(2160p|1080p|720p|480p|4k|hdr|web[- ]?dl|blu[- ]?ray)\b/g, " ")
            .trim();
          return text.replace(/[^a-z0-9]+/g, " ").trim() || text;
        };
        const titleValues = (value) => {
          if (typeof value === "string") return [value];
          if (Array.isArray(value)) return value.flatMap(titleValues);
          if (!value || typeof value !== "object") return [];
          return Object.values(value).flatMap(titleValues);
        };
        const titleFields = [
          "name", "originalName", "originalTitle", "original_name", "original_title", "canonicalTitle",
          "english", "englishName", "romaji", "nativeName", "aliases", "alternativeTitles", "alternative_titles",
          "alternative_names", "aka", "akaTitles", "aka_titles", "titles", "names",
        ];
        const titleAliases = (item) => [...new Set(titleFields.flatMap((key) => titleValues(item && item[key])
          .map((value) => value.trim()).filter(Boolean)))];
        const collectIds = (item) => {
          const ids = new Set();
          const add = (value) => {
            if (typeof value !== "string") return;
            const text = value.trim();
            const imdb = text.match(/tt\d+/i);
            if (imdb) ids.add(imdb[0].toLowerCase());
            const kitsu = text.match(/(?:kitsu[:_/.-]?|kitsu\.io\/anime\/)(\d+)/i);
            if (kitsu) {
              ids.add(`kitsu:${kitsu[1]}`);
              ids.add(kitsu[1]);
            }
          };
          const addKitsu = (value) => {
            if (value == null || !/^\d+$/.test(String(value))) return;
            ids.add(`kitsu:${value}`);
            ids.add(String(value));
          };
          if (!item || typeof item !== "object") return ids;
          add(item.id);
          add(item.imdbId);
          add(item.imdb_id);
          addKitsu(item.kitsuId);
          addKitsu(item.kitsu_id);
          for (const [source, value] of Object.entries(item.ids || {})) {
            if (/kitsu/i.test(source)) addKitsu(value);
            else add(String(value));
          }
          for (const link of Array.isArray(item.links) ? item.links : []) {
            if (link && typeof link === "object") {
              add(link.name);
              add(link.url);
            }
          }
          return ids;
        };
        const aliases = titleAliases(meta);
        const wanted = [...new Set(aliases.map(normalize).filter(Boolean))];
        const ids = collectIds(meta);
        const searchTerms = [...new Set([...aliases, ...ids])];
        if (!wanted.length && !ids.size) return [];
        const titleMatches = (item) => titleAliases(item).some((value) => {
          const text = value.trim();
          const tagEnd = text.startsWith("[") ? text.indexOf("] ") : -1;
          const name = normalize(tagEnd >= 0 ? text.slice(tagEnd + 2) : text);
          return wanted.some((title) => name && (name === title || name.startsWith(`${title} `) || title.startsWith(`${name} `)));
        });
        const identityMatches = (item) => [...collectIds(item)].some((id) => ids.has(id));
        const servesOther = (addon, resource) => (addon.manifest.resources || []).some((entry) => {
          const name = typeof entry === "string" ? entry : entry && entry.name;
          const types = (typeof entry === "object" && entry.types) || addon.manifest.types || [];
          return name === resource && types.includes("other");
        });
        const addons = metadataSource.addons.filter((addon) =>
          servesOther(addon, "meta") && servesOther(addon, "stream")
          && (addon.manifest.catalogs || []).some((catalog) => catalog && catalog.type === "other"));

        const candidates = [];
        await Promise.all(addons.map(async (addon) => {
          const catalogs = (addon.manifest.catalogs || [])
            .filter((catalog) => catalog && catalog.type === "other" && (catalog.extra || []).some((extra) => extra && extra.name === "search"));
          await Promise.all(catalogs.flatMap((catalog) => searchTerms.map(async (term) => {
            const query = normalize(term);
            if (!query) return;
            const key = `${metadataSource.generation}:${addon.transportUrl}:${catalog.id}:${query}`;
            let entry = this.libraryCache.get(key);
            if (!entry || Date.now() - entry.at > 5 * 60 * 1000) {
              entry = { at: Date.now(), promise: null };
              entry.promise = (async () => {
                const base = metadataSource.url(addon, "catalog", "other", catalog.id);
                if (!base) return [];
                const url = new URL(base);
                url.pathname = url.pathname.replace(/\.json$/, `/search=${encodeURIComponent(term)}.json`);
                const response = await fetch(url.href, { signal: AbortSignal.timeout(6000) });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const body = await response.json();
                return Array.isArray(body.metas) ? body.metas.filter((result) => {
                  if (!result || typeof result.id !== "string" || (result.type && result.type !== "other")) return false;
                  return titleMatches(result) || identityMatches(result);
                }) : [];
              })().catch((error) => {
                console.warn("[Hank] library catalog lookup failed", (addon.manifest && addon.manifest.name) || "library addon", error);
                return [];
              });
              this.libraryCache.set(key, entry);
              if (this.libraryCache.size > 80) this.libraryCache.delete(this.libraryCache.keys().next().value);
            }
            for (const result of await entry.promise) candidates.push({ addon, result });
          })));
        }));

        const uniqueCandidates = [...new Map(candidates.map((candidate) =>
          [`${candidate.addon.transportUrl}:${candidate.result.id}`, candidate])).values()];
        const matches = [];
        await Promise.all(uniqueCandidates.map(async ({ addon, result }) => {
          const key = `${metadataSource.generation}:${addon.transportUrl}:meta:${result.id}`;
          let entry = this.libraryMetaCache.get(key);
          if (!entry || Date.now() - entry.at > (entry.failed ? 30_000 : 2 * 60 * 1000)) {
            entry = { at: Date.now(), failed: false, promise: null };
            entry.promise = (async () => {
              const url = metadataSource.url(addon, "meta", "other", result.id);
              if (!url) return null;
              const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
              if (!response.ok) throw new Error(`HTTP ${response.status}`);
              const body = await response.json();
              return body && body.meta;
            })().catch((error) => {
              entry.failed = true;
              console.warn("[Hank] library metadata lookup failed", (addon.manifest && addon.manifest.name) || "library addon", error);
              return null;
            });
            this.libraryMetaCache.set(key, entry);
            if (this.libraryMetaCache.size > 100) this.libraryMetaCache.delete(this.libraryMetaCache.keys().next().value);
          }
          const pack = await entry.promise;
          if (!pack || !Array.isArray(pack.videos) || !pack.videos.length) return;
          const files = pack.videos.map((video) => this.fileDetails(video));
          let selectedFile;
          if (meta.type === "series") {
            const target = this.fileDetails(targetVideo);
            const targetSeason = target.season == null
              ? targetVideo.season == null ? null : Number(targetVideo.season)
              : target.season;
            const targetEpisode = target.episode == null
              ? targetVideo.episode == null ? null : Number(targetVideo.episode)
              : target.episode;
            selectedFile = files.find((file) => file.season === targetSeason && file.episode === targetEpisode);
            if (!selectedFile && targetEpisode != null) {
              const episodeName = normalize(targetVideo.title);
              selectedFile = files.find((file) => file.episode === targetEpisode && normalize(file.title) === episodeName);
            }
            if (!selectedFile && Number.isFinite(targetEpisode) && targetEpisode > 0
              && (!Number.isFinite(targetSeason) || targetSeason > 0)) {
              const priorSeasonEpisodes = new Map();
              for (const video of meta.videos || []) {
                const details = this.fileDetails(video);
                const season = details.season == null ? Number(video.season) : details.season;
                const episode = details.episode == null ? Number(video.episode) : details.episode;
                if (Number.isFinite(season) && season > 0 && season < targetSeason && Number.isFinite(episode)) {
                  priorSeasonEpisodes.set(season, Math.max(priorSeasonEpisodes.get(season) || 0, episode));
                }
              }
              const priorCount = [...priorSeasonEpisodes.values()].reduce((sum, count) => sum + count, 0);
              const absoluteEpisode = Number(targetVideo.absoluteEpisode || targetVideo.absolute || targetVideo.number)
                || (targetEpisode > priorCount ? targetEpisode : priorCount + targetEpisode);
              selectedFile = files.find((file) => file.season == null && file.episode === absoluteEpisode);
            }
          } else {
            selectedFile = files.find((file) => wanted.includes(normalize(file.title))) || (files.length === 1 ? files[0] : null);
          }
          if (selectedFile) matches.push({ addon, pack, result, files, selectedFile });
        }));


        return matches.map(({ addon, pack, result, files, selectedFile }, index) => {
          const episode = selectedFile.season == null ? "" : selectedFile.season === 0
            ? t("Specials")
            : `S${String(selectedFile.season).padStart(2, "0")}${selectedFile.episode == null ? "" : `E${String(selectedFile.episode).padStart(2, "0")}`}`;
          return {
            index: items.length + index,
            play: "",
            addon: (addon.manifest && addon.manifest.name) || "Library addon",
            filename: selectedFile.title,
            label: [episode, t("Library file")].filter(Boolean).join(" · "),
            torrent: false,
            provider: (addon.manifest && addon.manifest.name) || "Library addon",
            site: "",
            codec: "",
            instant: true,
            pending: false,
            lesser: false,
            res: 0,
            hdr: false,
            dv: false,
            size: 0,
            seeds: -1,
            source: "Library",
            langs: [],
            library: {
              type: "other",
              metaId: pack.id || result.id,
              fileId: selectedFile.id,
              packTitle: pack.name || result.name || "Library file",
              files,
            },
          };
        });
      },

      // Just press Play would pick (what this viewer chose last, else the best that's ready to play)

      // The streams for the title open in details, read the way the stream list reads them, and the one
      // Just press Play would pick (what this viewer chose last, else the best that's ready to play).
      // Files from library addons' season packs come after them
      async streams(field = "meta_details") {
        const state = await core().getState(field).catch(() => null);
        const groups = state && Array.isArray(state.streams) ? state.streams : [];
        const metaId = state && state.selected && state.selected.metaPath && state.selected.metaPath.id;
        const items = groups.flatMap((g) => (g && g.content && g.content.type === "Ready" && Array.isArray(g.content.content)
          ? g.content.content.map((st) => ({ st, addon: (g.addon && g.addon.manifest && g.addon.manifest.name) || "" })) : []))
          // (not links to another page, an addon's "see this title" entries: the player can't play them)
          .filter((x) => x.st && x.st.deepLinks && x.st.deepLinks.player && !x.st.ytId && (x.st.url || x.st.infoHash || !x.st.externalUrl))
          .map((x) => ({ ...x, torrent: !!x.st.infoHash && !x.st.url, hint: watchParty.streamHints(x.st), d: describeStream(String(x.st.name || ""), `${x.st.name || ""}\n${x.st.description || x.st.title || ""}`) }));
        const [server, library] = await Promise.all([
          core().getState("streaming_server").catch(() => null),
          this.libraryStreams(state, items).catch(() => []),
        ]);
        const options = {
          ...fastStart.limits(),
          fallback: settings.quickPlayFallback,
          torrents: !!(server && server.settings && server.settings.type === "Ready") || (IN_TV && settings.tvTorrents),
        };
        const choice = items.length ? streamChoice.choose(items, metaId ? quickPlay.memory(metaId) : null, options) : null;
        phoneStreams = { items, options, library, state };
        // (settled: the title's details are in and no addon is still answering)
        const meta = state && state.metaItem && state.metaItem.content;
        const settled = !!meta && meta.type !== "Loading" && !groups.some((g) => g && g.content && g.content.type === "Loading");
        return {
          justPlay: settings.quickPlay,
          settled,
          videoId: (state && state.selected && state.selected.streamPath && state.selected.streamPath.id) || null,
          pick: choice ? items.indexOf(choice.item) : library.length ? items.length : -1,
          how: choice ? choice.how : library.length ? "library" : null,
          items: [...items.map((x) => ({
            play: x.st.deepLinks.player,
            addon: x.addon,
            // the file's own name: what tells two 1080p streams apart
            filename: (x.st.behaviorHints && x.st.behaviorHints.filename) || String(x.st.description || x.st.title || "").split("\n").map((l) => l.trim()).find((l) => l && !/^[👤💾⚙🔎]/u.test(l)) || "",
            label: quickPlay.label(x.d),
            torrent: x.torrent,
            ...x.d,
          })), ...library.map(({ library: _files, ...item }) => item)],
        };
      },
      // Playing one of those: like Just press Play, the next best are kept in case it won't play.
      // A library file: its stream from the library addon, played as this episode (so its progress
      // and Continue Watching are the show's)
      async play(index) {
        const item = phoneStreams && phoneStreams.items[index];
        if (item) {
          quickPlay.from = location.hash;
          quickPlay.spares = streamChoice.spares(phoneStreams.items, item, phoneStreams.options);
          quickPlay.play(item);
          return item.st.deepLinks.player;
        }
        const file = phoneStreams && phoneStreams.library && phoneStreams.library[index - phoneStreams.items.length];
        return file ? this.libraryLink(file, phoneStreams.state).catch((err) => { log("library file", err && err.message); return null; }) : null;
      },
      async libraryLink(file, state) {
        const addon = metadataSource.addons.find((a) => a.manifest && a.manifest.name === file.addon) || null;
        const url = addon && metadataSource.url(addon, "stream", file.library.type, file.library.fileId);
        if (!url) return null;
        const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = await response.json();
        const stream = (body && Array.isArray(body.streams) ? body.streams : []).find((s) => s && (s.url || s.infoHash));
        if (!stream) return null;
        const sel = state && state.selected;
        const metaPath = sel && sel.metaPath;
        const videoId = sel && sel.streamPath && sel.streamPath.id;
        const metaItem = state && state.metaItem;
        const metaTransport = (metaItem && metaItem.addon && metaItem.addon.transportUrl) || (metaItem && metaItem.request && metaItem.request.base) || null;
        const parts = [await downloads.encode(stream), addon.transportUrl];
        // (as the episode: else as the pack's own file)
        if (metaTransport && metaPath && videoId) parts.push(metaTransport, metaPath.type, metaPath.id, videoId);
        else parts.push(addon.transportUrl, file.library.type, file.library.metaId, file.library.fileId);
        return `#/player/${parts.map((p) => encodeURIComponent(p)).join("/")}`;
      },
      // Watch party (see watchParty.phone)
      party: watchParty.phone,
      // Who's watching? (choose one with viewers.select)
      viewers() {
        const v = viewers.list();
        return { current: viewers.current().id, list: v.list.map((x) => ({ id: x.id, name: x.name || "", colour: x.colour ? viewerColour(x) : null, kids: !!x.kids })) };
      },
    },
    // dx.bi TV's player: intro, recap and credits times for an episode ([] when nobody has added them)
    async skipSegments(type, metaId, videoId) {
      if (!settings.skipButtons) return [];
      const key = String(videoId);
      if (!skip.cache.has(key)) skip.cache.set(key, await skip.fetchSegments({ type, metaId, videoId: key }).catch(() => []));
      return skip.cache.get(key);
    },
    // dx.bi TV's Back button: closes an open hover card, keeping its title selected (true if one was open)
    openTrailer: (info) => theatre.open(info),
    partyInfo() {
      const p = watchParty.party;
      if (!p || !p.active) return null;
      return { code: watchParty.prettyCode(p.code), people: [...p.peers.values()].map((x) => x.name).filter(Boolean) };
    },
    partyLeave: () => watchParty.party.leave(),
    closeParty: () => watchParty.closePanel(),
    findStream: (media, stillWanted) => watchParty.findStream(media, stillWanted),
    quickPlayNext: () => quickPlay.next(),
    streamFailed: () => streamHealth.failed(),
    streamWait: (on) => fastStart.wait(on),
    saveYear: () => { stats.flush(); if (!stats.data) stats.load(); statsPanel.saveYear(); },
    lite,
    streamHints: (stream) => watchParty.streamHints(stream),
    async titleColourOf(url) {
      if (!url || !settings.posterAccent || settings.accent === "white") return "";
      if (!titleColour.colours.has(url)) titleColour.colours.set(url, await titleColour.read(url));
      return titleColour.colours.get(url);
    },
    closeTrailer() {
      if (!theatre.el) return false;
      theatre.close();
      return true;
    },
    closePreview() {
      if (!preview.el || !preview.el.classList.contains("is-open")) return false;
      const card = preview.card;
      preview.close();
      const link = card && card.querySelector("a[href], [tabindex]");
      if (link && keyNav.on) link.focus({ preventScroll: true });
      return true;
    },
    destroy() {
      mo.disconnect();
      io.disconnect();
      themeLinkWatch.disconnect();
      onLeave();
      window.removeEventListener("keydown", keys.onKey, true);
      window.removeEventListener("keydown", streamInfo.onKey, true);
      window.removeEventListener("message", trailer.onMessage);
      window.removeEventListener("beforeunload", onLeave);
      trailer.stop();
      theatre.close();
      upNext.hide();
      tune.close();
      streamInfo.close();
      cloudSync.stop();
      sub2.stop();
      volumeTip.stop();
      animeSync.stop();
      tracking.stop();
      sleepTimer.stop();
      pauseInfo.stop();
      window.__dxbiMpv?.set("sub-font", "sans-serif");
      applyNativeSubtitleStyle("stremio");
      frame.ensure(null);
      document.documentElement.classList.remove("dx-hdr-subs");
      document.body.classList.remove("dx-watched-dim", "dx-watched-hide");
      librarySort.reset(document.querySelector('#app [class*="library-container"]'));
      document.removeEventListener("click", librarySort.onStremioSort, true);
      document.querySelectorAll(".dx-tune-btn, .dx-stats-btn, .dxl-tools, .dxd-surprise").forEach((el) => el.remove());
      document.querySelectorAll("[data-dx-replaced]").forEach((el) => delete el.dataset.dxReplaced);
      keys.close();
      statsPanel.close();
      reviews.close();
      document.querySelectorAll(".dx-scores, .dx-reviews-btn").forEach((el) => el.remove());
      whoIsWatching.close();
      homeLayout.close();
      playerClock.stop();
      myList.remove();
      airing.remove();
      document.body.classList.remove("dx-upnext");
      document.querySelectorAll(".dxe-new-ep, .dxe-filler, .dxe-menu-item").forEach((el) => el.remove());
      skip.reset();
      addonTools.close();
      for (const id of ["dx-extras-style", "dx-sub-style", "dx-focus-style", "dx-base"]) document.getElementById(id)?.remove();
      document.querySelectorAll(".dxe-skip, .dxe-addon-btn, .dx-pip").forEach((el) => el.remove());
      onTitle.disconnect();
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("focusin", onCardFocus);
      document.removeEventListener("mouseover", onOver);
      document.removeEventListener("click", onCardOpen, true);
      window.removeEventListener("drop", onSubtitleDrop, true);
      document.removeEventListener("mouseout", onOut);
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onHash);
      document.removeEventListener("click", onSoundClick, true);
      document.removeEventListener("pointerdown", onDiscoverPick, true);
      document.removeEventListener("keydown", onDiscoverPick, true);
      document.body.classList.remove("dx-discover-picked");
      document.removeEventListener("click", onStreamDocClick, true);
      document.removeEventListener("input", search.onInput, true);
      clearTimeout(search.timer);
      clearTimeout(search.settle);
      search.clear();
      moreLike.close();
      document.querySelectorAll(".dx-like-btn, .dxq-play").forEach((n) => n.remove());
      document.body.classList.remove("dx-searching");
      document.removeEventListener("keydown", onSoundKey, true);
      document.removeEventListener("focusin", onSoundFocus, true);
      document.removeEventListener("keydown", keyNav.onKey, true);
      document.removeEventListener("focusin", keyNav.onFocus, true);
      document.removeEventListener("focusin", ringRoom.onFocus, true);
      highlight.stop();
      dialogs.stop();
      keyNav.exit();
      for (const type of ["pointerdown", "mousedown", "touchstart"]) window.removeEventListener(type, onPortalPress, true);
      window.removeEventListener("click", onPortalClick, true);
      portalSizer.disconnect();
      if (sfx.ctx) sfx.ctx.close().catch(() => {});
      hero.remove();
      preview.close(true);
      preview.el?.remove();
      player.detach();
      scrub.teardown();
      enhance.stop();
      watchParty.stop();
      document.querySelectorAll(".dx-arrow, .dx-row-pages, .dx-badge, .dx-wide-art, .dx-splash, .dx-seek, .dx-player-title, .dx-player-flash, .dx-streambar, .dx-stream-empty").forEach((n) => n.remove());
      document.querySelectorAll(".dx-sortable").forEach((l) => streamTools.reset(l));
      document.querySelectorAll("[data-dx-key]").forEach((n) => { delete n.dataset.dxKey; });
    },
  };
  window.__dxbi = api;

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });

