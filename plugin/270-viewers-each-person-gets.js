  // ---------------------------------------------------------------------------
  // Viewers ("Who's watching?"). Each person gets their own watch stats, volume/speed,
  // watch-party name and library (see viewerLibrary). Addons stay shared.
  // ---------------------------------------------------------------------------

  const VIEWER_COLOURS = ["#e50914", "#2f80ff", "#1db954", "#f5a524", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];
  // A viewer's colour as a #rrggbb only: it comes in with synced data and goes into a style attribute
  const viewerColour = (x) => (/^#[0-9a-f]{6}$/i.test((x && x.colour) || "") ? x.colour : VIEWER_COLOURS[0]);

  const viewers = {
    list() {
      const saved = store.get("viewers", null);
      if (saved && Array.isArray(saved.list) && saved.list.length) return saved;
      let name = "";
      try { name = localStorage.getItem("dxParty.name") || ""; } catch (_) { /* ignore */ }
      return { list: [{ id: "main", name: name.trim().slice(0, 20) || "Me", colour: VIEWER_COLOURS[0] }], current: "main" };
    },
    current() {
      const v = this.list();
      return v.list.find((x) => x.id === v.current) || v.list[0];
    },
    key(section) {
      return `${section}:${this.current().id}`;
    },
    save(v) {
      store.set("viewers", v);
      subtitleLook.follow();
    },
    // Sync takes two viewers with the same name for one person and merges them, so one device
    // never has two (a rename to "Dad " next to "Dad" would lose one's progress and stats)
    nameTaken(name, except) {
      const n = name.trim().slice(0, 20).toLowerCase();
      return this.list().list.some((x) => x.id !== except && String(x.name || "").trim().toLowerCase() === n);
    },
    add(name) {
      if (this.nameTaken(name)) return null;
      const v = this.list();
      const used = new Set(v.list.map((x) => x.colour));
      const colour = VIEWER_COLOURS.find((c) => !used.has(c)) || VIEWER_COLOURS[v.list.length % VIEWER_COLOURS.length];
      const viewer = { id: "v" + Date.now().toString(36), name: name.trim().slice(0, 20), colour };
      v.list.push(viewer);
      this.save(v);
      return viewer;
    },
    async remove(id, pin) {
      // from a kids profile, removing any viewer needs the PIN (the phone calls this directly)
      if (!(await this.kidsMayLeave(t("Removing this viewer needs the parental PIN."), pin))) return false;
      const v = this.list();
      if (v.list.length < 2) return false;
      viewerLibrary.forget(id);
      v.list = v.list.filter((x) => x.id !== id);
      if (v.current === id) v.current = v.list[0].id;
      v.removed = [...(v.removed || []), id].slice(-50); // so another device doesn't bring them back
      this.save(v);
      return true;
    },
    rename(id, name) {
      const v = this.list();
      const viewer = v.list.find((x) => x.id === id);
      if (!viewer || !name.trim() || this.nameTaken(name, id)) return false;
      viewer.name = name.trim().slice(0, 20);
      this.save(v);
      return true;
    },
    // Leaving a kids profile needs the parental PIN, whichever screen asks (the phone passes the PIN it asked for)
    async kidsMayLeave(why, pin) {
      return !this.current().kids || await parentPin.check(why, pin);
    },
    async select(id, pin) {
      if (!this.list().list.some((x) => x.id === id)) return false;
      if (id !== this.list().current && !(await this.kidsMayLeave(t("Switching away from {name} needs the parental PIN.", { name: this.current().name }), pin))) return false;
      const v = this.list();
      stats.flush();
      v.current = id;
      this.save(v);
      // the watch party introduces you by this name
      try { localStorage.setItem("dxParty.name", this.current().name); } catch (_) { /* ignore */ }
      stats.load();
      playback.applied = null;
      // a kids profile (or leaving one) changes what's on show, the billboard included
      restrict.unlocked = false;
      hero.reset();
      restrict.apply();
      viewerLibrary.switched();
      return true;
    },
    setKids(id, age) {
      const v = this.list();
      const viewer = v.list.find((x) => x.id === id);
      if (!viewer) return;
      if (age) viewer.kids = age;
      else delete viewer.kids;
      this.save(v);
      if (id === v.current) { hero.reset(); restrict.apply(); }
    },
    anyKids() {
      return this.list().list.some((x) => x.kids);
    },
  };

  // How subtitles look, for each viewer ("subtitleLook:<viewer>"): Hank's style and font, and Stremio's
  // size, position and colours. The settings in use belong to one viewer ("subtitleLookOf"). When
  // another one is picked, theirs are kept and the new viewer's are put back; a viewer with none yet
  // starts with what's there. Not synced: the size that suits a TV is wrong on a phone.
  const subtitleLook = {
    HANK: ["subtitleStyle", "subtitleFont", "subtitleCustomFont"],
    STREMIO: ["subtitlesSize", "subtitlesOffset", "subtitlesBold", "subtitlesOpacity", "subtitlesFont",
      "subtitlesTextColor", "subtitlesBackgroundColor", "subtitlesOutlineColor", "assSubtitlesStyling"],
    queue: Promise.resolve(),

    // One at a time: a quick second switch waits for the first
    follow() {
      return (this.queue = this.queue.then(() => this.move()).catch((err) => log("subtitle look not switched", err)));
    },

    async move() {
      await store.ready;
      const id = viewers.current().id;
      const owner = store.get("subtitleLookOf", null);
      if (owner === id) return;
      if (!owner) return void store.set("subtitleLookOf", id);
      // (Stremio's core can still be starting when "Who's watching?" is answered)
      let current = null;
      for (let i = 0; i < 20 && !current; i++) {
        if (i) await new Promise((r) => setTimeout(r, 500));
        const { getState } = core();
        const ctx = getState ? await getState("ctx").catch(() => null) : null;
        current = ctx && ctx.profile && ctx.profile.settings;
      }
      if (!current) return; // the next start tries again
      const pick = (from, keys) => Object.fromEntries(keys.filter((k) => from[k] !== undefined).map((k) => [k, from[k]]));
      if (viewers.list().list.some((v) => v.id === owner)) {
        store.set(`subtitleLook:${owner}`, { hank: pick(settings, this.HANK), stremio: pick(current, this.STREMIO) });
      }
      const look = store.get(`subtitleLook:${id}`, null);
      if (look) {
        const hank = pick(look.hank || {}, this.HANK);
        Object.assign(settings, hank);
        persistSettings();
        if (API) for (const [k, v] of Object.entries(hank)) await Promise.resolve(API.saveSetting(k, v)).catch(() => {});
        applySubtitleStyle();
        await core().dispatch({ action: "Ctx", args: { action: "UpdateSettings", args: { ...current, ...pick(look.stremio || {}, this.STREMIO) } } });
      }
      store.set("subtitleLookOf", id);
    },
  };
