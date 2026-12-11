  // ---------------------------------------------------------------------------
  // Trakt and Simkl: what's watched in Hank is scrobbled there (started, paused, finished past 80%),
  // and opening a title marks the episodes watched there as watched here. Both sign in with a code
  // typed on any phone or computer, so a TV needs no keyboard; neither needs a client secret.
  // ---------------------------------------------------------------------------

  const TRAKT_CLIENT_ID = "hDP6AvJK840B8SHopQ4fGBV-4MFaojeuGrH8-6S2pZo"; // app.trakt.tv → Settings → Your API apps (redirect URI urn:ietf:wg:oauth:2.0:oob)
  const SIMKL_CLIENT_ID = "b7a15150b856388f3e9ea38a42758ebe92801cf7766c609ff1dfce4620c3052c"; // simkl.com → Settings → Developer → New app
  const TRAKT_AUTH = "https://auth.trakt.tv";
  const TRAKT_API = "https://api.trakt.tv";
  const SIMKL_API = "https://api.simkl.com";

  // What Trakt and Simkl call a Stremio video: by IMDb or TMDB id, an episode by its season and number
  function trackedItem(e) {
    const tmdb = /^tmdb:(\d+)$/.exec(e.metaId || "");
    const ids = /^tt\d+$/.test(e.metaId || "") ? { imdb: e.metaId } : tmdb ? { tmdb: Number(tmdb[1]) } : null;
    if (!ids) return null;
    if (e.type === "movie") return { movie: { ids } };
    const parts = String(e.videoId || "").split(":");
    const [season, number] = parts.slice(-2).map((n) => parseInt(n, 10));
    return parts.length >= 3 && season >= 0 && number > 0 ? { show: { ids }, episode: { season, number } } : null;
  }

  const tracking = {
    SITES: { trakt: "Trakt", simkl: "Simkl" },
    off: null,
    connecting: null, // { site, code, link, key } while a sign-in code is shown
    refreshing: new Map(),
    pulled: new Set(),
    films: new Map(), // viewer key → { at, ids }: Trakt's watched films, asked once in a while

    key: () => `dxbi.tracking:${viewers.current().id}`,
    auth(key = this.key()) {
      try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (_) { return {}; }
    },
    save(a, key = this.key()) {
      try { localStorage.setItem(key, JSON.stringify(a)); } catch (_) { /* private mode: not kept */ }
    },
    ready: (site) => !!(site === "trakt" ? TRAKT_CLIENT_ID : SIMKL_CLIENT_ID),
    sites(a) {
      return Object.keys(this.SITES).filter((s) => this.ready(s) && a[s] && !a[s].signedOut);
    },

    start() {
      if (!this.off) this.off = scrobble.on((e) => this.onScrobble(e));
    },
    stop() {
      if (this.off) this.off();
      this.off = null;
    },

    // --- calls

    async send(url, { method = "GET", body, form, headers = {} } = {}) {
      const r = await fetch(url, {
        method,
        headers: { ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : body ? { "Content-Type": "application/json" } : {}), ...headers },
        body: form ? new URLSearchParams(form) : body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15000),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw Object.assign(new Error(`${url.split("?")[0]} answered ${r.status}`), { status: r.status, body: j, signedOut: r.status === 401 });
      return j;
    },

    api(site, token, path, opts = {}) {
      if (site === "trakt") {
        return this.send(TRAKT_API + path, { ...opts, headers: { "trakt-api-version": "2", "trakt-api-key": TRAKT_CLIENT_ID, Authorization: `Bearer ${token}` } });
      }
      const q = `client_id=${encodeURIComponent(SIMKL_CLIENT_ID)}&app-name=hank&app-version=${encodeURIComponent(PLUGIN_VERSION)}`;
      return this.send(`${SIMKL_API}${path}${path.includes("?") ? "&" : "?"}${q}`, { ...opts, headers: { Authorization: `Bearer ${token}` } });
    },

    // A call as the viewer signed in on key, with a fresh token when the old one is nearly up
    async call(site, key, path, opts) {
      try {
        return await this.api(site, await this.token(site, key), path, opts);
      } catch (err) {
        if (err.signedOut) this.signedOut(site, key);
        throw err;
      }
    },

    async token(site, key) {
      const acc = this.auth(key)[site];
      if (!acc || acc.signedOut) throw Object.assign(new Error("signed out"), { signedOut: true });
      if (!acc.until || acc.until > Date.now() + 3600 * 1000) return acc.access;
      // One refresh at a time: a refresh token works once, so a second one would sign the viewer out
      const k = `${key}|${site}`;
      if (!this.refreshing.has(k)) this.refreshing.set(k, this.refresh(site, key, acc).finally(() => this.refreshing.delete(k)));
      return this.refreshing.get(k);
    },

    async refresh(site, key, acc) {
      let t;
      try {
        t = site === "trakt"
          ? await this.send(`${TRAKT_AUTH}/oauth/token`, { method: "POST", body: { refresh_token: acc.refresh, client_id: TRAKT_CLIENT_ID, redirect_uri: "urn:ietf:wg:oauth:2.0:oob", grant_type: "refresh_token" } })
          : await this.send(`${SIMKL_API}/oauth2/token`, { method: "POST", form: { grant_type: "refresh_token", refresh_token: acc.refresh, client_id: SIMKL_CLIENT_ID } });
      } catch (err) {
        if (err.status === 400 || err.status === 401) err.signedOut = true; // the refresh token was turned down
        throw err;
      }
      const a = this.auth(key);
      if (a[site]?.refresh !== acc.refresh) return a[site]?.access; // disconnected, or signed in again, meanwhile
      a[site] = { ...a[site], access: t.access_token, refresh: t.refresh_token || acc.refresh, until: t.expires_in ? Date.now() + t.expires_in * 1000 : 0 };
      this.save(a, key);
      return t.access_token;
    },

    signedOut(site, key) {
      const a = this.auth(key);
      if (!a[site]) return;
      a[site].signedOut = true;
      this.save(a, key);
      animeSync.render();
    },

    // --- scrobbling

    onScrobble(e) {
      const item = trackedItem(e);
      const key = this.key();
      const sites = item ? this.sites(this.auth(key)) : [];
      if (!sites.length || (e.action === "stop" && e.progress < 1)) return; // (under 1%: both turn it down)
      Promise.all(sites.map((site) => this.call(site, key, `/scrobble/${e.action}`, { method: "POST", body: { ...item, progress: e.progress } })
        .then((r) => (r && r.action === "scrobble" ? this.SITES[site] : null))
        .catch((err) => { if (err.status !== 409) console.warn("[Hank] scrobble", site, err.message); return null; })))
        .then((done) => {
          done = done.filter(Boolean);
          if (!done.length) return;
          const a = this.auth(key);
          a.last = { text: t("{what} marked watched on {sites}", { what: item.episode ? `S${item.episode.season} E${item.episode.number}` : t("Film"), sites: done.length > 1 ? t("{a} and {b}", { a: done[0], b: done[1] }) : done[0] }), t: Date.now() };
          this.save(a, key);
          animeSync.render();
        });
    },

    // --- watched elsewhere → watched here (on opening a title)

    async ensure() {
      const key = this.key();
      // shortcut: IMDb ids only (Trakt's addresses take no TMDB id), the ones Cinemeta and most catalogs use
      const id = decodeURIComponent(String(location.hash).split("?")[0].split("/")[3] || "");
      const k = `${key}|${id}`;
      if (!/^tt\d+$/.test(id) || this.pulled.has(k)) return;
      const sites = this.sites(this.auth(key));
      const imported = importHistory.seen(id);
      if (!sites.length && !imported) return;
      const state = await core().getState?.("meta_details").catch(() => null);
      const content = state && state.metaItem && state.metaItem.content;
      const meta = content && content.type === "Ready" && content.content;
      if (!meta || meta.id !== id || this.pulled.has(k)) return; // (not loaded yet: the next pass looks again)
      this.pulled.add(k);
      const seen = imported || { film: false, episodes: new Set() };
      await Promise.all(sites.map((site) => this.watchedOn(site, key, meta, seen).catch((err) => console.warn("[Hank] watched on", site, err.message))));
      await this.mark(meta.id, seen);
    },

    async watchedOn(site, key, meta, seen) {
      if (site === "trakt" && meta.type === "movie") {
        let films = this.films.get(key);
        if (!films || Date.now() - films.at > 10 * 60 * 1000) {
          const list = await this.call(site, key, "/sync/watched/movies");
          films = { at: Date.now(), ids: new Set((list || []).map((x) => x.movie && x.movie.ids && x.movie.ids.imdb).filter(Boolean)) };
          this.films.set(key, films);
        }
        if (films.ids.has(meta.id)) seen.film = true;
        return;
      }
      let seasons;
      if (site === "trakt") {
        seasons = ((await this.call(site, key, `/shows/${meta.id}/progress/watched?specials=false`)) || {}).seasons || [];
        for (const s of seasons) for (const e of s.episodes || []) if (e.completed) seen.episodes.add(`${s.number}:${e.number}`);
      } else {
        const r = ((await this.call(site, key, `/sync/watched${meta.type === "movie" ? "" : "?extended=episodes"}`, { method: "POST", body: [{ ids: { imdb: meta.id } }] })) || [])[0] || {};
        if (meta.type === "movie" && (r.result === true || r.list === "completed")) seen.film = true;
        for (const s of r.seasons || []) for (const e of s.episodes || []) if (e.watched) seen.episodes.add(`${s.number}:${e.number}`);
      }
    },

    // Only ever adds: a title unwatched elsewhere stays as it is here
    async mark(id, seen) {
      const { getState, dispatch } = core();
      const state = getState && await getState("meta_details").catch(() => null);
      const content = state && state.metaItem && state.metaItem.content;
      const meta = content && content.type === "Ready" && content.content;
      if (!dispatch || !meta || meta.id !== id) return; // the viewer moved on
      const num = (v, i) => (v[i === 0 ? "season" : "episode"] ?? parseInt((/:(\d+):(\d+)$/.exec(v.id || "") || [])[i + 1], 10));
      const todo = (meta.videos || []).filter((v) => !v.watched && seen.episodes.has(`${num(v, 0)}:${num(v, 1)}`));
      for (const v of todo) await dispatch({ action: "MetaDetails", args: { action: "MarkVideoAsWatched", args: [v, true] } }, "meta_details");
      const lib = state.libraryItem && state.libraryItem.state;
      const film = meta.type === "movie" && seen.film && !(lib && (lib.flaggedWatched || lib.timesWatched > 0));
      if (film) await dispatch({ action: "MetaDetails", args: { action: "MarkAsWatched", args: true } }, "meta_details");
      if (todo.length || film) log("tracking", `marked ${film ? "the film" : `${todo.length} episodes`} watched, as on Trakt/Simkl`);
    },

    // --- signing in: a code to type at the site's address, on any phone or computer

    async connect(site) {
      const key = this.key();
      const c = { site, key, code: "", link: "" };
      this.connecting = c;
      animeSync.render();
      try {
        const d = site === "trakt"
          ? await this.send(`${TRAKT_AUTH}/oauth/device/code`, { method: "POST", body: { client_id: TRAKT_CLIENT_ID } })
          : await this.send(`${SIMKL_API}/oauth2/device`, { method: "POST", form: { client_id: SIMKL_CLIENT_ID, scope: "media:read media:write" } });
        if (this.connecting !== c) return "";
        Object.assign(c, { code: d.user_code, link: d.verification_url || d.verification_uri, device: d.device_code, every: (d.interval || 5) * 1000, until: Date.now() + (d.expires_in || 600) * 1000 });
        animeSync.render();
        this.wait(c);
        return c.link;
      } catch (err) {
        if (this.connecting === c) this.connecting = null;
        animeSync.render(t("{name} didn't answer. Try again in a moment.", { name: this.SITES[site] }));
        return "";
      }
    },

    async wait(c) {
      while (this.connecting === c && Date.now() < c.until) {
        await new Promise((r) => setTimeout(r, c.every));
        if (this.connecting !== c) return;
        let t;
        try {
          t = c.site === "trakt"
            ? await this.send(`${TRAKT_AUTH}/oauth/device/token`, { method: "POST", body: { code: c.device, client_id: TRAKT_CLIENT_ID } })
            : await this.send(`${SIMKL_API}/oauth2/token`, { method: "POST", form: { grant_type: "urn:ietf:params:oauth:grant-type:device_code", client_id: SIMKL_CLIENT_ID, device_code: c.device } });
        } catch (err) {
          const why = err.body && err.body.error;
          if (err.status === 429 || why === "slow_down") c.every += 5000;
          // (Trakt: 400 while waiting. Simkl: 400 authorization_pending. Anything else ends it)
          if (err.status === 429 || why === "slow_down" || why === "authorization_pending" || (c.site === "trakt" && err.status === 400) || !err.status) continue;
          break;
        }
        if (this.connecting !== c) return;
        try {
          const me = await this.api(c.site, t.access_token, "/users/settings");
          const a = this.auth(c.key);
          a[c.site] = { access: t.access_token, refresh: t.refresh_token || "", until: t.expires_in ? Date.now() + t.expires_in * 1000 : 0, name: (me && me.user && (me.user.username || me.user.name)) || "" };
          this.save(a, c.key);
          this.connecting = null;
          animeSync.render();
        } catch (_) { break; }
        return;
      }
      if (this.connecting === c) { this.connecting = null; animeSync.render(t("The sign-in didn't go through, or ran out of time. Try connecting again.")); }
    },

    disconnect(site) {
      const a = this.auth();
      delete a[site];
      this.save(a);
    },
  };

