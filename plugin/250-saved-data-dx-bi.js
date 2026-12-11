  // ---------------------------------------------------------------------------
  // Saved data. dx.bi keeps its own data (viewers, watch stats, playback prefs) in a separate
  // file next to its settings (dxbi-data.plugin.json), so it survives Stremio clearing its
  // storage. localStorage holds a copy for instant reads; the newer copy of each section wins.
  // ---------------------------------------------------------------------------

  const DATA_FILE = PLUGIN_KEY + "-data";
  const DATA_LOCAL = "dxbi.data";

  const store = {
    data: {},
    dirty: new Set(),
    timer: null,
    ready: null,

    load() {
      try { this.data = JSON.parse(localStorage.getItem(DATA_LOCAL) || "{}") || {}; } catch (_) { this.data = {}; }
      const bridge = window.StremioEnhancedAPI;
      if (!bridge || typeof bridge.getSettings !== "function") return (this.ready = Promise.resolve());
      this.ready = Promise.resolve(bridge.getSettings(DATA_FILE))
        .catch(() => ({})) // first run: Stremio Enhanced creates the empty file
        .then((disk) => {
          disk = disk && typeof disk === "object" ? disk : {};
          for (const [key, entry] of Object.entries(disk)) {
            if (!entry || typeof entry.t !== "number") continue;
            const mine = this.data[key];
            if (!mine || mine.t < entry.t) this.data[key] = entry;
          }
          // anything only this machine's localStorage knew about goes to disk too
          for (const [key, entry] of Object.entries(this.data)) {
            if (!disk[key] || disk[key].t < entry.t) this.dirty.add(key);
          }
          this.saveLocal();
          if (this.dirty.size) this.schedule();
        });
      return this.ready;
    },

    get(key, fallback) {
      const entry = this.data[key];
      return entry && entry.v !== undefined ? entry.v : fallback;
    },

    set(key, value) {
      this.data[key] = { t: cloudSync.clock(), v: value };
      this.saveLocal();
      this.dirty.add(key);
      this.schedule();
      cloudSync.changed(key);
    },

    // An entry from another device: its own time, not sent back
    put(key, entry) {
      this.data[key] = entry;
      this.saveLocal();
      this.dirty.add(key);
      this.schedule();
    },

    // Storage full: the per-title caches make room first (a browser has no disk copy, so the viewers
    // and the parental PIN would be gone after a reload)
    saveLocal() {
      const json = JSON.stringify(this.data);
      try { localStorage.setItem(DATA_LOCAL, json); } catch (_) {
        pruneCache(0);
        try { localStorage.setItem(DATA_LOCAL, json); } catch (err) { log("viewers couldn't be saved on this device", err); }
      }
    },

    schedule() {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush(), 2500);
    },

    async flush() {
      const bridge = window.StremioEnhancedAPI;
      if (!bridge || typeof bridge.saveSetting !== "function") return;
      const keys = [...this.dirty];
      this.dirty.clear();
      for (const key of keys) {
        try { await bridge.saveSetting(DATA_FILE, key, this.data[key]); } catch (_) { this.dirty.add(key); }
      }
    },
  };

