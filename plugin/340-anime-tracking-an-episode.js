  // ---------------------------------------------------------------------------
  // Anime tracking: an episode watched here (past 80%) moves your AniList and MyAnimeList
  // progress on. Each viewer connects their own accounts, on this device only: the sign-in is kept
  // in this browser and goes only to AniList, or to MyAnimeList through Hank's relay
  // (tools/anime-relay: MyAnimeList's API doesn't answer web pages).
  // ---------------------------------------------------------------------------
  // Hank's own apps (public ids: every sign-in link shows them). Set up: tools/anime-relay/README.md
  const ANILIST_CLIENT_ID = "58849";
  const MAL_CLIENT_ID = "e9747e1686666378703e68d8fcedb343";
  const ANIME_RELAY = "https://hank-anime.keeganlabutte77.workers.dev";
  const ANIME_WATCHED_AT = 80; // percent, as Trakt counts a watch
  const onTv = () => IN_TV && !window.__dxbiEngine; // (the phones have the TV's page too, under their own screens)

  // A QR code (byte mode, error correction L, versions 1–4: up to 78 bytes, enough for a relay link),
  // as an SVG path with one square per dark module. For the TV, where a link can't be clicked.
  // Follows Nayuki's QR Code generator (MIT), cut down to single-block versions and mask 0.
  function qrPath(text) {
    const bytes = new TextEncoder().encode(text);
    const DATA = [0, 19, 34, 55, 80], EC = [0, 7, 10, 15, 20];
    const version = [1, 2, 3, 4].find((v) => bytes.length <= DATA[v] - 2);
    if (!version) throw new Error("too long for a QR code");
    const size = 17 + 4 * version;
    // the data: mode, length, bytes, end mark, padding
    const bits = [];
    const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, 8); for (const b of bytes) put(b, 8);
    put(0, Math.min(4, DATA[version] * 8 - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < DATA[version] * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
    const data = Array.from({ length: DATA[version] }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | b, 0));
    // Reed–Solomon error correction over GF(256)
    const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
    const div = new Array(EC[version]).fill(0); div[EC[version] - 1] = 1;
    for (let i = 0, root = 1; i < EC[version]; i++, root = mul(root, 2)) {
      for (let j = 0; j < div.length; j++) { div[j] = mul(div[j], root); if (j + 1 < div.length) div[j] ^= div[j + 1]; }
    }
    const ec = new Array(EC[version]).fill(0);
    for (const b of data) { const f = b ^ ec.shift(); ec.push(0); div.forEach((d, i) => { ec[i] ^= mul(d, f); }); }
    const words = data.concat(ec);
    // the fixed patterns
    const dark = Array.from({ length: size }, () => new Array(size).fill(false));
    const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, on) => { dark[y][x] = on; fixed[y][x] = true; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
      }
    }
    if (version > 1) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    // format: level L (01), mask 0, with its BCH check bits
    let rem = 0b01000;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const format = ((0b01000 << 10) | rem) ^ 0x5412;
    const fbit = (i) => ((format >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, fbit(i));
    set(8, 7, fbit(6)); set(8, 8, fbit(7)); set(7, 8, fbit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, fbit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, fbit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, fbit(i));
    set(8, size - 8, true);
    // the data, in two-column zigzags from the bottom right, with mask 0 ((x + y) even flips)
    let n = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
        if (fixed[y][x]) continue;
        const on = n < words.length * 8 && ((words[n >>> 3] >>> (7 - (n & 7))) & 1) === 1;
        n++;
        dark[y][x] = on !== ((x + y) % 2 === 0);
      }
    }
    let d = "";
    dark.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z`; }));
    return { size, d };
  }

  // Which entry and episode a Stremio video is. Kitsu and MyAnimeList ids carry the episode number.
  // shortcut: IMDb/TMDB shows only in season 1 (each later season is its own anime entry: needs AniList's sequel chain)
  function animeEpisode(e) {
    const [site, id] = String(e.metaId || "").split(":");
    const parts = String(e.videoId || "").split(":");
    if ((site === "kitsu" || site === "mal") && /^\d+$/.test(id || "")) {
      const episode = e.type === "movie" ? 1 : parseInt(parts[2], 10);
      return episode > 0 ? { site, id, episode } : null;
    }
    if (e.type === "movie") return { site: "other", episode: 1 };
    const [season, episode] = parts.slice(-2).map((n) => parseInt(n, 10));
    return parts.length >= 3 && season === 1 && episode > 0 ? { site: "other", episode } : null;
  }

  const animeSync = {
    done: new Set(),
    off: null,
    el: null,
    connecting: null, // { site, id, link, key, until } while a sign-in is on its way through the relay

    key: () => `dxbi.anime:${viewers.current().id}`,
    auth(key = this.key()) {
      try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (_) { return {}; }
    },
    save(a, key = this.key()) {
      try { localStorage.setItem(key, JSON.stringify(a)); } catch (_) { /* private mode: not kept */ }
    },

    start() {
      if (!this.off) this.off = scrobble.on((e) => this.onScrobble(e));
    },
    stop() {
      if (this.off) this.off();
      this.off = null;
      this.close();
    },

    onScrobble(e) {
      if (e.action !== "stop" || e.progress < ANIME_WATCHED_AT) return;
      const a = this.auth();
      if (!(a.anilist && !a.anilist.signedOut) && !(a.mal && !a.mal.signedOut)) return;
      const k = `${viewers.current().id}|${e.metaId}|${e.videoId}`;
      if (this.done.has(k)) return;
      this.done.add(k);
      this.update(e).catch((err) => console.warn("[Hank] anime tracking", err));
    },

    // The AniList and MyAnimeList ids, from what Hank already looks up for a title's page
    async ids(e, ep) {
      if (ep.site === "kitsu" || ep.site === "mal") {
        const mal = ep.site === "mal" ? ep.id : await skip.malId(ep.id).catch(() => null);
        return { mal: mal ? String(mal) : null, anilist: mal ? await reviews.anilistByMal(mal).catch(() => null) : null };
      }
      const t = { type: e.type, id: e.metaId, key: `${e.type}:${e.metaId}` };
      const ids = { ...(await reviews.load(t)).ids };
      // (the TV and the phones skip these lookups for a title's page)
      if (!ids.mal && !ids.anilist) Object.assign(ids, await reviews.anilistFind(t).catch(() => null));
      if (ids.mal && !ids.anilist) ids.anilist = await reviews.anilistByMal(ids.mal).catch(() => null);
      return { mal: ids.mal || null, anilist: ids.anilist || null };
    },

    async update(e) {
      const ep = animeEpisode(e);
      if (!ep) return;
      // (the viewer it started for: another may be picked while it runs)
      const key = this.key();
      const ids = await this.ids(e, ep);
      const a = this.auth(key);
      const did = [];
      for (const [site, id, run] of [["anilist", ids.anilist, () => this.anilist(a, Number(ids.anilist), ep.episode)], ["mal", ids.mal, () => this.mal(a, Number(ids.mal), ep.episode)]]) {
        if (!a[site] || a[site].signedOut || !id) continue;
        try {
          if (await run()) did.push(site === "anilist" ? "AniList" : "MyAnimeList");
        } catch (err) {
          if (err.signedOut) a[site].signedOut = true;
          else console.warn(`[Hank] anime tracking: ${site}`, err);
        }
      }
      // Saved onto what's stored now: an account disconnected (or reconnected) meanwhile stays as the viewer left it
      const latest = this.auth(key);
      for (const site of ["anilist", "mal"]) {
        const same = latest[site] && a[site] && (site === "anilist" ? latest[site].token === a[site].token : latest[site].refresh === a[site].refresh || latest[site].refresh === a[site].was);
        if (same) latest[site] = { ...a[site], was: undefined };
      }
      if (did.length) latest.last = { text: t("Episode {n} marked watched on {sites}", { n: ep.episode, sites: did.length > 1 ? t("{a} and {b}", { a: did[0], b: did[1] }) : did[0] }), t: Date.now() };
      this.save(latest, key);
      this.render();
    },

    async anilistCall(token, query, variables) {
      const r = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(10000),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401 || (j.errors || []).some((x) => x.status === 401)) throw Object.assign(new Error("signed out"), { signedOut: true });
      if (!r.ok || j.errors) throw new Error(`AniList answered ${r.status}`);
      return j.data;
    },

    // true: moved on. Never moves a list back, and leaves finished and rewatched entries alone
    async anilist(a, id, episode) {
      const d = await this.anilistCall(a.anilist.token, "query($id:Int){Media(id:$id){episodes mediaListEntry{progress status}}}", { id });
      const media = d && d.Media;
      if (!media) return false;
      const entry = media.mediaListEntry;
      if (entry && (entry.progress >= episode || entry.status === "COMPLETED")) return false;
      // past its last episode: a season split into two entries (the next one's episode), not this one
      if (media.episodes && episode > media.episodes) return false;
      const status = media.episodes && episode >= media.episodes ? "COMPLETED" : entry && entry.status === "REPEATING" ? "REPEATING" : "CURRENT";
      await this.anilistCall(a.anilist.token, "mutation($id:Int,$p:Int,$s:MediaListStatus){SaveMediaListEntry(mediaId:$id,progress:$p,status:$s){id}}", { id, p: episode, s: status });
      return true;
    },

    async relay(path, { method = "GET", body, token } = {}) {
      const r = await fetch(ANIME_RELAY + path, {
        method,
        headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15000),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) throw Object.assign(new Error("signed out"), { signedOut: true });
      if (!r.ok) throw new Error(j.error || `The relay answered ${r.status}`);
      return j;
    },

    // MyAnimeList's tokens last an hour: a new one from the refresh token when it's nearly up
    // (was: the refresh token it replaced, so the save in update() knows it's the same sign-in)
    async malToken(a) {
      if (a.mal.until > Date.now() + 60000) return a.mal.access;
      const t = await this.relay("/mal/token", { method: "POST", body: { refresh: a.mal.refresh } });
      a.mal = { ...a.mal, access: t.access_token, refresh: t.refresh_token || a.mal.refresh, was: a.mal.refresh, until: Date.now() + (t.expires_in || 3600) * 1000 };
      return a.mal.access;
    },

    async mal(a, id, episode) {
      const token = await this.malToken(a);
      const m = await this.relay(`/mal/api/anime/${id}`, { token });
      const s = m.my_list_status || {};
      if ((s.num_episodes_watched || 0) >= episode || s.status === "completed") return false;
      const total = m.num_episodes || 0;
      if (total && episode > total) return false; // (a season split into two entries, as on AniList)
      await this.relay(`/mal/api/anime/${id}/my_list_status`, { method: "PATCH", token, body: { status: total && episode >= total ? "completed" : "watching", num_watched_episodes: episode } });
      return true;
    },

    // --- signing in: Hank shows a relay link (a QR code on the TV), the viewer signs in on any phone
    // or computer, and the relay hands the tokens back here. Nothing to paste.

    // The link to open; the sign-in is picked up for the viewer chosen now, for 10 minutes
    connect(site) {
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
      const id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => chars[b % 64]).join("");
      const c = { site, id, link: `${ANIME_RELAY}/${site === "anilist" ? "a" : "m"}/${id}`, key: this.key(), until: Date.now() + 10 * 60 * 1000 };
      this.connecting = c;
      this.wait(c);
      this.render();
      return c.link;
    },

    async wait(c) {
      while (this.connecting === c && Date.now() < c.until) {
        await new Promise((r) => setTimeout(r, 3000));
        if (this.connecting !== c) return;
        let tok;
        try { tok = await this.relay(`/handoff/${c.id}`); } catch (_) { continue; } // not yet (or offline for a moment)
        try {
          await this.finish(c, tok);
          this.connecting = null;
          this.render();
        } catch (_) {
          this.connecting = null;
          this.render(t("That sign-in didn't work. Try connecting again."));
        }
        return;
      }
      if (this.connecting === c) { this.connecting = null; this.render(t("The sign-in ran out of time. Try connecting again.")); }
    },

    async finish(c, t) {
      let account;
      if (c.site === "anilist") {
        const d = await this.anilistCall(t.access_token, "query{Viewer{id name}}", {});
        account = { token: t.access_token, name: d.Viewer.name };
      } else {
        const me = await this.relay("/mal/api/users/@me", { token: t.access_token });
        account = { access: t.access_token, refresh: t.refresh_token, until: Date.now() + (t.expires_in || 3600) * 1000, name: me.name || "" };
      }
      const a = this.auth(c.key);
      a[c.site] = account;
      this.save(a, c.key);
    },

    // For the phones' own screens (and the panel): who is connected, AniList and MyAnimeList here,
    // Trakt and Simkl in tracking. waiting: a sign-in on its way; code: what to type at link for it
    state() {
      const a = this.auth();
      const t = tracking.auth();
      const one = (id, name, ready, acc, c) => ({
        id, name, ready, connected: !!acc && !acc.signedOut, signedOut: !!acc?.signedOut, account: acc?.name || "",
        waiting: c?.site === id, code: (c?.site === id && c.code) || "", link: (c?.site === id && c.link) || "",
      });
      return {
        viewer: viewers.current().name,
        services: [
          one("anilist", "AniList", !!ANILIST_CLIENT_ID, a.anilist, this.connecting),
          one("mal", "MyAnimeList", !!MAL_CLIENT_ID, a.mal, this.connecting),
          ...Object.entries(tracking.SITES).map(([id, name]) => one(id, name, tracking.ready(id), t[id], tracking.connecting)),
        ],
        last: [a.last, t.last].filter(Boolean).sort((x, y) => y.t - x.t).map((x) => x.text).join("\n"),
      };
    },

    // The panel's and the phones' buttons, for any of the four
    connectAny(site) {
      this.cancel();
      return tracking.SITES[site] ? tracking.connect(site) : this.connect(site === "mal" ? "mal" : "anilist");
    },
    cancel() {
      this.connecting = null;
      tracking.connecting = null;
      this.render();
    },
    disconnectAny(site) {
      if (tracking.SITES[site]) tracking.disconnect(site);
      else this.disconnect(site === "mal" ? "mal" : "anilist");
      this.render();
    },

    disconnect(site) {
      const a = this.auth();
      delete a[site];
      this.save(a);
      this.render();
    },

    // --- the panel (profile menu → Anime tracking)

    open() {
      ensureExtrasStyle();
      this.close();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => {
        e.stopPropagation();
        if (e.type === "keydown" && e.key === "Escape") this.close();
      });
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-act]");
        if (e.target === el || b?.dataset.act === "close") return this.close();
        if (!b) return;
        // (Trakt and Simkl show a code to type at their address: that link is in the panel to click)
        if (b.dataset.act === "connect") { const link = this.connectAny(b.dataset.site); if (typeof link === "string" && !onTv()) window.open(link, "_blank", "noopener"); }
        if (b.dataset.act === "disconnect") this.disconnectAny(b.dataset.site);
        if (b.dataset.act === "cancel") this.cancel();
        if (b.dataset.act === "import") el.querySelector("[data-import]")?.click();
        if (b.dataset.act === "import-clear") importHistory.clear();
      });
      el.addEventListener("change", (e) => {
        if (e.target.matches("[data-import]") && e.target.files.length) importHistory.files([...e.target.files]);
      });
      document.body.append(el);
      this.el = el;
      this.render();
    },

    close() {
      this.el?.remove();
      this.el = null;
    },

    render(error = "") {
      if (!this.el) return;
      const st = this.state();
      const row = (x) => {
        const status = esc(!x.ready ? t("Not set up in this version of Hank yet") : x.waiting ? t("Waiting for the sign-in…") : x.signedOut ? t("Signed out: connect again") : x.connected ? (x.account ? t("Connected as {name}", { name: x.account }) : t("Connected")) : t("Not connected"));
        const button = !x.ready || x.waiting ? "" : x.connected ? `<button class="dxe-btn" data-act="disconnect" data-site="${x.id}">${esc(t("Disconnect"))}</button>` : `<button class="dxe-btn is-primary" data-act="connect" data-site="${x.id}">${esc(t("Connect"))}</button>`;
        return `<div class="dxe-anime-row"><b>${x.name}<small>${status}</small></b>${button}</div>`;
      };
      const w = st.services.find((x) => x.waiting);
      const anime = this.connecting;
      const link = w && (anime ? anime.link : w.link);
      const qr = link && onTv() && qrPath(link);
      const qrSvg = qr ? `<svg class="dxe-anime-qr" viewBox="-4 -4 ${qr.size + 8} ${qr.size + 8}" aria-hidden="true"><path d="${qr.d}"/></svg>` : "";
      // (a link inside a sentence goes in as a mark: the sentence is translated whole and escaped, then the link drops in)
      const withLink = (text, html) => esc(text).replace("\u0001", html);
      const asking = !w
        ? error ? `<p class="dxe-anime-error" role="alert">${esc(error)}</p>` : ""
        : `<div class="dxe-anime-code">${anime
            ? qr
              ? `<p>${esc(t("Scan this with your phone and sign in to {site} there:", { site: w.name }))}</p>${qrSvg}<p class="dxe-anime-link">${esc(link)}</p>`
              : `<p>${withLink(t("Sign in to {site} on the page that opened (or {link}). Hank picks it up by itself.", { site: w.name, link: "\u0001" }), `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(t("open it again"))}</a>`)}</p>`
            : !w.code
              ? `<p>${esc(t("Asking {site} for a code…", { site: w.name }))}</p>`
              : `<p>${withLink(qr ? t("On your phone or computer, go to {link} (or scan this) and enter:", { link: "\u0001" }) : t("On your phone or computer, go to {link} and enter:", { link: "\u0001" }), qr ? `<b>${esc(link)}</b>` : `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a>`)}</p><p class="dxe-track-code">${esc(w.code)}</p>${qrSvg}`}
           <div class="dxe-anime-btns"><button class="dxe-btn" data-act="cancel">${esc(t("Cancel"))}</button></div></div>`;
      const sheet = this.el.querySelector(".dxe-sheet") || this.el.appendChild(Object.assign(document.createElement("div"), { className: "dxe-sheet" }));
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-label", t("Tracking"));
      sheet.innerHTML = `
        <div class="dxe-head"><b>${esc(t("Tracking"))}<small>${esc(t("For {name}, on this device. What you watch past 80% is marked watched there, and what's watched there shows here when you open a title.", { name: st.viewer }))}</small></b><button class="dxe-btn" data-act="close">${esc(t("Close"))}</button></div>
        <div class="dxe-text">
          ${st.services.map(row).join("")}
          ${asking}
          ${onTv() ? "" : `<div class="dxe-anime-row"><b>${esc(t("Import history"))}<small>${esc(importHistory.summary())}</small></b>${importHistory.busy ? "" : `${importHistory.load().films.length || Object.keys(importHistory.load().shows).length ? `<button class="dxe-btn" data-act="import-clear">${esc(t("Forget"))}</button>` : ""}<button class="dxe-btn" data-act="import">${esc(t("Choose files"))}</button><input type="file" accept=".json,.csv" multiple hidden data-import>`}</div>`}
          ${st.last ? `<p class="dxe-anime-last">${esc(st.last).replace(/\n/g, "<br>")}</p>` : ""}
          <p class="dxe-anime-note">${esc(t("AniList and MyAnimeList: series from IMDb-based catalogs update for season 1 only, for now. Trakt and Simkl: titles from IMDb-based catalogs (Cinemeta and most others)."))}</p>
        </div>`;
    },
  };

