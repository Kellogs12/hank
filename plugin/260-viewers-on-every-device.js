  // ---------------------------------------------------------------------------
  // Viewers on every device. The Stremio account has one library, and who owns what lived on each
  // device, so a title Mum watched on the TV landed in the first viewer's Continue Watching on the
  // computer. With two or more viewers, the viewers and what's theirs follow the account through
  // tools/profile-sync (way of working from Nathflix, by Lavagnou). The session key goes to that Worker
  // only, which checks it with Stremio and never keeps it. The parental PIN goes too, as its hash.
  // ---------------------------------------------------------------------------

  // Hank's own sync server (tools/profile-sync); empty turns viewer sync off
  const SYNC_ENDPOINT = "https://hank-sync.keeganlabutte77.workers.dev/sync";
  // The server set in "your own server", else Hank's. Anything but https syncs nowhere: the login key goes with it
  const syncEndpoint = () => {
    const own = String(settings.syncServer || "").trim();
    if (!own) return SYNC_ENDPOINT;
    try { return new URL(own).protocol === "https:" ? own : ""; } catch { return ""; }
  };
  const SYNCED = /^(viewers|libraryOwners|kidsAllow|parentPin|(homeLayout|hidden|cwDismissed|progress|folders):[\w-]{1,40})$/;
  const SYNC_MAX_VALUE = 100 * 1024;

  // Two copies of the same thing, from two devices. Nothing here touches the page or the store.
  const syncMerge = {
    // (whatever order the keys came in, or two devices would answer each other for ever)
    same(a, b) {
      const sorted = (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v);
      return JSON.stringify(a, sorted) === JSON.stringify(b, sorted);
    },

    // Which viewer is picked belongs to each device
    shared(viewers) {
      const { current, ...rest } = viewers || {};
      return rest.removed ? { ...rest, removed: [...rest.removed].sort() } : rest;
    },

    // Devices made their viewers apart, so one person can have two ids: the same name is the same
    // person, and both devices settle on the smaller id. { value, aliases: { old id: kept id } }
    viewers(mine, theirs, theirsNewer) {
      const older = theirsNewer ? mine : theirs;
      const newer = theirsNewer ? theirs : mine;
      const removed = [...new Set([...((older && older.removed) || []), ...((newer && newer.removed) || [])])].sort().slice(-50);
      const byId = new Map();
      for (const v of [...((newer && newer.list) || []), ...((older && older.list) || [])]) {
        if (v && v.id && !byId.has(v.id) && !removed.includes(v.id)) byId.set(v.id, v);
      }
      const aliases = {};
      const byName = new Map();
      for (const v of byId.values()) {
        const name = String(v.name || "").trim().toLowerCase();
        const other = byName.get(name);
        if (!other) { byName.set(name, v); continue; }
        const [keep, drop] = other.id < v.id ? [other, v] : [v, other];
        aliases[drop.id] = keep.id;
        byId.set(keep.id, { ...drop, ...keep });
        byId.delete(drop.id);
        byName.set(name, byId.get(keep.id));
      }
      const list = [...byId.values()];
      const here = aliases[mine && mine.current] || (mine && mine.current);
      const value = { list, current: list.some((v) => v.id === here) ? here : list[0] && list[0].id };
      if (removed.length) value.removed = removed;
      return { value, aliases };
    },

    // Title by title: the newer copy wins a title both have; a title only one has stays
    owners(mine, theirs, theirsNewer, aliases = {}) {
      const rename = (list) => [...new Set((list || []).map((id) => aliases[id] || id))];
      const out = {};
      for (const [id, list] of Object.entries((theirsNewer ? mine : theirs) || {})) out[id] = rename(list);
      for (const [id, list] of Object.entries((theirsNewer ? theirs : mine) || {})) out[id] = rename(list);
      return out;
    },

    // Latest time of each title
    latest(mine, theirs) {
      const out = { ...(theirs || {}) };
      for (const [id, at] of Object.entries(mine || {})) out[id] = Math.max(Number(out[id]) || 0, Number(at) || 0);
      return out;
    },

    // Hidden titles or titles allowed for kids, changed on two devices at once: a title hidden on either
    // stays hidden, and a title stays allowed only if both allow it
    restrictions(key, mine, theirs) {
      if (key === "kidsAllow") return theirs.filter((k) => mine.includes(k));
      const out = [...theirs];
      for (const x of mine) if (x && !out.some((y) => y && y.key === x.key)) out.push(x);
      return out;
    },

    // Folders changed on two devices at once: the newer copy wins a folder both have, a folder only
    // one has is kept (so a folder deleted on one device comes back, but a new one is never lost)
    folders(mine, theirs, theirsNewer) {
      const [newer, older] = theirsNewer ? [theirs, mine] : [mine, theirs];
      const list = [...((newer && newer.list) || [])];
      for (const f of (older && older.list) || []) if (f && !list.some((g) => g && g.id === f.id)) list.push(f);
      return { list };
    },

    // A viewer's places from two devices: the newest place per title wins
    progress(mine, theirs) {
      const out = { ...(theirs || {}) };
      for (const [id, r] of Object.entries(mine || {})) if (r && (!out[id] || (Number(r.at) || 0) > (Number(out[id].at) || 0))) out[id] = r;
      return out;
    },
  };

  const cloudSync = {
    dirty: new Set(),
    timer: 0,
    firstDirty: 0,
    busy: false,
    lastTry: 0,
    retryAt: 0,
    failures: 0,
    rejectedKey: "",
    // how far the sync server's clock is ahead of this device's: a device running slow still stamps its
    // changes at the server's time, or every one of them would lose to an older change from another device
    skew: 0,
    clock() { return Date.now() + this.skew; },
    // keys too big to send (over SYNC_MAX_VALUE): kept here, logged and in problem reports, not lost quietly
    tooBig: new Set(),
    // keys the sync service doesn't know yet (a newer dx.bi than the service): left out, so the rest still syncs
    unknownKeys: new Set(),

    // Nothing leaves a device with a single viewer: there's nothing to keep apart. (Unless it's down to
    // one because a viewer was removed: the other devices have to hear of that.)
    on() {
      const v = viewers.list();
      return settings.profileSync === true && (v.list.length > 1 || !!(v.removed && v.removed.length));
    },

    auth() {
      try {
        const profile = JSON.parse(localStorage.getItem("profile") || "null");
        const a = profile && profile.auth;
        return a && a.key && a.user && a.user._id ? { key: a.key, id: a.user._id } : null;
      } catch (_) { return null; }
    },

    local(name, value) {
      try {
        if (value === undefined) return localStorage.getItem(name);
        if (value === null) localStorage.removeItem(name);
        else localStorage.setItem(name, value);
      } catch (_) { /* storage full or blocked */ }
      return null;
    },

    changed(key) {
      if (!SYNCED.test(key) || !this.on()) return;
      this.loadDirty();
      this.dirty.add(key);
      this.keepDirty();
      this.schedule();
    },

    // What's still to send is kept on the device: a change made just before the app closed (or while
    // offline) still goes out next time
    loadDirty() {
      if (this.dirtyLoaded) return;
      this.dirtyLoaded = true;
      try { for (const k of JSON.parse(this.local("dxbi.syncDirty") || "[]")) if (typeof k === "string" && SYNCED.test(k)) this.dirty.add(k); } catch (_) { /* unreadable: nothing waiting */ }
    },
    keepDirty() {
      this.local("dxbi.syncDirty", this.dirty.size ? JSON.stringify([...this.dirty]) : null);
    },

    // 20 s after the last change, and never more than a minute after the first one
    schedule() {
      const now = Date.now();
      if (!this.firstDirty) this.firstDirty = now;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.run(), Math.max(0, Math.min(20000, this.firstDirty + 60000 - now)));
    },

    // Another account on this device: its viewers replace the last one's, never the other way round
    switchAccount() {
      for (const k of Object.keys(store.data)) {
        if (SYNCED.test(k)) store.put(k, { t: 1 });
      }
      this.dirty.clear();
    },

    async run({ keepalive = false } = {}) {
      clearTimeout(this.timer);
      const endpoint = syncEndpoint();
      if (!endpoint || !this.on() || this.busy) return;
      const auth = this.auth();
      if (!auth || this.rejectedKey === auth.key) return;
      if (Date.now() < this.retryAt && !keepalive) return;
      this.busy = true;
      this.lastTry = Date.now();
      this.loadDirty();
      try {
        const previous = this.local("dxbi.syncAccount");
        if (previous && previous !== auth.id) {
          this.switchAccount();
          this.local("dxbi.syncSince:" + previous, null);
        }
        this.local("dxbi.syncAccount", auth.id);
        // (another server has seen none of this account's changes: start over with it)
        const sinceKey = "dxbi.syncSince:" + auth.id + (endpoint === SYNC_ENDPOINT ? "" : ":" + endpoint);
        const first = !this.local(sinceKey);
        const entries = [];
        for (const k of [...this.dirty]) {
          if (entries.length >= 200) break;
          this.dirty.delete(k);
          if (this.unknownKeys.has(k)) continue;
          const entry = store.data[k];
          if (entry && JSON.stringify(entry.v === undefined ? null : entry.v).length <= SYNC_MAX_VALUE) {
            entries.push({ k, t: entry.t, v: entry.v === undefined ? null : entry.v });
            this.tooBig.delete(k);
          } else if (entry && !this.tooBig.has(k)) {
            this.tooBig.add(k);
            log("too big to sync, kept on this device only", k);
          }
        }
        const body = JSON.stringify({ since: Number(this.local(sinceKey)) || 0, entries });
        const r = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Stremio ${auth.key}` },
          body,
          signal: AbortSignal.timeout(15000),
          keepalive: keepalive && body.length < 60000,
        }).catch(() => null);
        if (!r || !r.ok) {
          for (const e of entries) this.dirty.add(e.k); // goes again next time
          const unknown = r && r.status === 400 ? String(((await r.json().catch(() => null)) || {}).error || "").match(/^Not something (?:dx\.bi|Hank) syncs: (\S+)$/) : null;
          if (r && r.status === 401) this.rejectedKey = auth.key;
          else if (unknown && entries.some((e) => e.k === unknown[1])) {
            this.unknownKeys.add(unknown[1]);
            this.dirty.delete(unknown[1]);
            this.schedule();
          } else {
            this.failures++;
            this.retryAt = Date.now() + (r && r.status === 413 ? 60 : r && r.status === 429 ? 5 : [1, 5, 15][Math.min(2, this.failures - 1)]) * 60000;
          }
          return;
        }
        const answer = await r.json().catch(() => ({}));
        this.lastOk = Date.now();
        // (a few seconds either way is the trip there and back, not the clock)
        if (Number(answer.now)) { const skew = Number(answer.now) - Date.now(); this.skew = Math.abs(skew) > 5000 ? skew : 0; }
        this.failures = 0;
        this.retryAt = 0;
        const received = Array.isArray(answer.entries) ? answer.entries : [];
        // a PIN set here before this device first synced doesn't replace the account's
        if (first && received.some((e) => e && e.k === "parentPin" && e.v)) delete store.data.parentPin;
        this.capTimes(Number(answer.now));
        this.merge(received, new Set(entries.map((e) => e.k)));
        if (Number(answer.now)) this.local(sinceKey, String(answer.now));
        // this device's first sync with this account: what it already has goes up too
        if (first) {
          const came = new Set(received.map((e) => e && e.k));
          for (const k of Object.keys(store.data)) if (SYNCED.test(k) && store.data[k].v !== undefined && !came.has(k)) this.dirty.add(k);
        }
      } catch (err) {
        log("viewer sync failed", err);
      } finally {
        this.busy = false;
        this.firstDirty = 0;
        this.keepDirty();
        if (this.dirty.size && !this.retryAt) this.schedule();
      }
    },

    // One id for one person: everything saved under the old id moves to the kept one
    rekey(aliases) {
      for (const [from, to] of Object.entries(aliases)) {
        for (const k of Object.keys(store.data)) {
          const i = k.lastIndexOf(":");
          if (i < 0 || k.slice(i + 1) !== from) continue;
          const target = `${k.slice(0, i)}:${to}`;
          if (!store.data[target] || store.data[target].t < store.data[k].t) store.put(target, store.data[k]);
          if (SYNCED.test(target)) this.dirty.add(target);
          delete store.data[k];
        }
      }
      // (the look in use is still that person's)
      const look = aliases[store.get("subtitleLookOf", null)];
      if (look) store.set("subtitleLookOf", look);
      store.saveLocal();
    },

    // The merged copy is kept. If it isn't what came, it goes back out with a new time (even when it's
    // what this device already had: the server holds the other copy, and the other device needs this one)
    keep(key, entry, before, merged, shared = (v) => v) {
      const ours = !syncMerge.same(shared(merged), shared(entry.v));
      const same = syncMerge.same(merged, before);
      if (same && !ours) return this.dirty.delete(key), false;
      store.put(key, { t: ours ? this.clock() : entry.t, v: merged });
      if (ours) this.dirty.add(key);
      else this.dirty.delete(key);
      return !same;
    },

    // A clock running fast stamps changes ahead of the server's, which keeps them at its own time:
    // bring them back to it too, or this device would never take a later change from another one
    capTimes(now) {
      if (!(now > 0)) return;
      for (const [k, entry] of Object.entries(store.data)) if (SYNCED.test(k) && entry.t > now) entry.t = now;
    },

    // [sent]: keys this device just sent, which lost to the copy that came back: both changed
    merge(list, sent = new Set()) {
      if (!list.length) return;
      const changed = new Set();
      let aliases = {};
      const incoming = [...list].filter((e) => e && SYNCED.test(e.k) && Number(e.t)).sort((a, b) => (b.k === "viewers") - (a.k === "viewers"));
      for (const e of incoming) {
        const i = e.k.lastIndexOf(":");
        const key = i > 0 && aliases[e.k.slice(i + 1)] ? `${e.k.slice(0, i)}:${aliases[e.k.slice(i + 1)]}` : e.k;
        const mine = store.data[key];
        const before = mine && mine.v;
        const newer = !mine || e.t > mine.t;
        if (key === "viewers" && e.v && Array.isArray(e.v.list)) {
          const merged = syncMerge.viewers(before, e.v, newer);
          aliases = merged.aliases;
          this.rekey(aliases);
          if (!this.keep(key, e, before, merged.value, syncMerge.shared)) continue;
        } else if (key === "libraryOwners" && e.v && typeof e.v === "object") {
          const merged = syncMerge.owners(before, e.v, newer, aliases);
          if (!this.keep(key, e, before, merged)) continue;
        } else if (/^cwDismissed:/.test(key) && e.v && typeof e.v === "object") {
          if (!this.keep(key, e, before, syncMerge.latest(before, e.v))) continue;
        } else if (/^progress:/.test(key) && e.v && typeof e.v === "object") {
          if (!this.keep(key, e, before, syncMerge.progress(before, e.v))) continue;
        } else if ((/^hidden:/.test(key) || key === "kidsAllow") && Array.isArray(e.v) && Array.isArray(before) && (sent.has(key) || this.dirty.has(key))) {
          // both devices changed it: neither change is lost the unsafe way
          if (!this.keep(key, e, before, syncMerge.restrictions(key, before, e.v))) continue;
        } else if (/^folders:/.test(key) && e.v && Array.isArray(e.v.list) && before && Array.isArray(before.list) && (sent.has(key) || this.dirty.has(key))) {
          if (!this.keep(key, e, before, syncMerge.folders(before, e.v, newer))) continue;
        } else {
          if (!newer) continue;
          store.put(key, { t: e.t, v: e.v });
          this.dirty.delete(key);
        }
        changed.add(key);
      }
      const renamed = Object.keys(aliases).length > 0;
      if (renamed && store.data.libraryOwners) {
        const owners = syncMerge.owners(store.data.libraryOwners.v, {}, false, aliases);
        if (!syncMerge.same(owners, store.data.libraryOwners.v)) {
          store.put("libraryOwners", { t: this.clock(), v: owners });
          this.dirty.add("libraryOwners");
        }
      }
      if (!changed.size && !renamed) return;
      stats.load();
      restrict.apply();
      viewerLibrary.switched();
      subtitleLook.follow();
      if ([...changed].some((k) => /^(viewers|kidsAllow|hidden:)/.test(k))) hero.reset();
      if (whoIsWatching.el) whoIsWatching.render();
      scheduleSync();
    },

    // Signing in doesn't reload the page: looked at now and then from the main loop
    seenKey: "",
    nextLook: 0,
    watch() {
      if (this.busy || Date.now() < this.nextLook || !this.on()) return;
      this.nextLook = Date.now() + 5000;
      const auth = this.auth();
      const key = auth ? auth.key : "";
      if (key === this.seenKey) return;
      this.seenKey = key;
      if (auth) {
        this.retryAt = 0;
        this.run();
      }
    },

    start() {
      const auth = this.auth();
      this.seenKey = auth ? auth.key : "";
      // back in front: what other devices did (every 15 s at most); going to the back: send now
      this.onVisible = () => {
        if (!this.on()) return;
        if (document.hidden) {
          if (this.dirty.size) this.run({ keepalive: true });
        } else if (Date.now() - this.lastTry > 15000) this.run();
      };
      document.addEventListener("visibilitychange", this.onVisible);
      // Stremio fetches the library when the window gets focus, and a window left open is never
      // hidden: without this a title watched on the TV arrives before the note of whose it is
      this.onFocus = () => {
        if (this.on() && Date.now() - this.lastTry > 15000) this.run();
      };
      window.addEventListener("focus", this.onFocus);
      this.poll = setInterval(() => {
        if (this.on() && !document.hidden) this.run();
      }, 180000);
      setTimeout(() => this.run(), 3000);
    },

    stop() {
      clearTimeout(this.timer);
      clearInterval(this.poll);
      if (this.onVisible) document.removeEventListener("visibilitychange", this.onVisible);
      if (this.onFocus) window.removeEventListener("focus", this.onFocus);
    },
  };

