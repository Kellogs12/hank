  // ---------------------------------------------------------------------------
  // Each viewer's own place in what they watch. Stremio keeps one resume point per title for the whole
  // account, so two viewers watching the same show moved each other's place (and Continue Watching
  // showed whoever watched last). dx.bi keeps each viewer's position beside it and shows them theirs:
  // in Continue Watching, the player's resume point and title pages. Synced with the rest of a viewer.
  // ---------------------------------------------------------------------------
  const viewerProgress = {
    playing: null, // { id, video } of what the player has open
    last: null, // { time, duration } from the player, not yet saved
    savedAt: 0,
    KEEP: 300,

    key(viewerId) { return `progress:${viewerId || viewers.current().id}`; },
    all(viewerId) { return store.get(this.key(viewerId), null) || {}; },
    get(id) { return this.all()[id] || null; },
    // (nearly at the end: Stremio moves the title on to its next episode itself, so its own state is the one to show)
    finished(r) { return !!r && (r.done || (r.d > 0 && r.t / r.d >= 0.92)); },

    save(force) {
      const p = this.playing;
      const l = this.last;
      if (!p || !l || !(l.time > 0)) return;
      if (!force && Date.now() - this.savedAt < 15000) return;
      this.savedAt = Date.now();
      const all = { ...this.all() };
      all[p.id] = { v: p.video, t: Math.round(l.time), d: Math.round(l.duration || 0), at: Date.now() };
      const ids = Object.keys(all);
      if (ids.length > this.KEEP) ids.sort((a, b) => all[a].at - all[b].at).slice(0, ids.length - this.KEEP).forEach((k) => delete all[k]);
      store.set(this.key(), all);
    },

    // What the player and Stremio's own actions say (called for every action dx.bi sees)
    observe(a) {
      if (!a || !a.args) return;
      if (a.action === "Load" && a.args.model === "Player") {
        const args = a.args.args || {};
        const id = args.metaRequest && args.metaRequest.path && args.metaRequest.path.id;
        const video = (args.streamRequest && args.streamRequest.path && args.streamRequest.path.id) || id;
        this.save(true);
        this.playing = typeof id === "string" ? { id, video } : null;
        this.last = null;
      } else if (a.action === "Player") {
        const { action: name, args } = a.args;
        if (name === "TimeChanged" && args) {
          this.last = { time: Number(args.time) || 0, duration: Number(args.duration) || 0 };
          this.save(false);
        } else if (name === "PausedChanged" && args && args.paused) this.save(true);
        else if (name === "Ended" && this.playing) {
          this.save(true);
          const all = { ...this.all() };
          if (all[this.playing.id]) { all[this.playing.id] = { ...all[this.playing.id], done: true, at: Date.now() }; store.set(this.key(), all); }
        }
      } else if (a.action === "Unload") {
        this.save(true);
        this.playing = null;
      }
    },

    // A library item's state as this viewer has it (shared titles only: a title just one viewer has is
    // already theirs). false: a shared title this viewer hasn't watched (kept out of their Continue Watching)
    apply(item) {
      if (!item || !item.state || typeof item._id !== "string") return true;
      if (!viewerLibrary.shared(item._id)) return true;
      const r = this.get(item._id);
      if (!r) return false;
      // finished: Stremio's own state moves on to the next episode, unless another viewer watched it
      // since, when that state is their place (left out of this viewer's Continue Watching instead)
      if (this.finished(r)) return !(Date.parse(item.state.lastWatched) > r.at + 60000);
      const was = item.state.video_id;
      item.state = { ...item.state, timeOffset: r.t, duration: r.d || item.state.duration, video_id: r.v, lastWatched: new Date(r.at).toISOString() };
      // the progress bar Stremio worked out, and links to the episode the other viewer is on
      if (typeof item.progress === "number" && item.state.duration > 0) item.progress = Math.min(1, r.t / item.state.duration);
      const links = item.deepLinks;
      if (links && typeof links === "object" && was && r.v && was !== r.v) {
        const out = { ...links };
        const from = encodeURIComponent(was);
        for (const k of Object.keys(out)) {
          if (typeof out[k] !== "string") continue;
          if (k === "player") out[k] = null; // (its stream is for the other episode: the episode's streams instead)
          else out[k] = out[k].split(from).join(encodeURIComponent(r.v));
        }
        item.deepLinks = out;
      }
      return true;
    },

    // Once per device: everyone keeps the place the account had, so nothing vanishes from anyone's
    // Continue Watching on the day this starts; from then on each viewer's place is their own
    seed(items) {
      if (localStorage.getItem("dxbi.progressSeeded")) return;
      const list = viewers.list().list;
      if (list.length < 2 || !Array.isArray(items) || !items.length) return;
      try { localStorage.setItem("dxbi.progressSeeded", "1"); } catch (_) { return; }
      for (const v of list) {
        const all = { ...this.all(v.id) };
        let added = 0;
        for (const item of items) {
          const st = item && item.state;
          if (!st || all[item._id] || !(st.timeOffset > 0) || !viewerLibrary.ownersOf(item._id).includes(v.id)) continue;
          all[item._id] = { v: st.video_id || item._id, t: st.timeOffset, d: st.duration || 0, at: Date.parse(st.lastWatched) || Date.now() };
          added++;
        }
        if (added) store.set(this.key(v.id), all);
      }
    },
  };

  const viewerLibrary = {
    paged: {},

    on() {
      return viewers.list().list.length > 1;
    },
    owners() {
      return store.get("libraryOwners", null) || {};
    },
    // The same viewer on every device: the order of the list can differ from one to the next
    base() {
      return viewers.list().list.map((v) => v.id).sort()[0];
    },
    // who has this title: its claimed owners, or the first viewer for an unclaimed one
    ownersOf(id) {
      return this.owners()[id] || [this.base()];
    },
    mine(id) {
      return !this.on() || this.ownersOf(id).includes(viewers.current().id);
    },
    shared(id) {
      const me = viewers.current().id;
      return this.ownersOf(id).some((x) => x !== me);
    },

    // The whole account library as Stremio keeps it (recent items, then the rest)
    raw() {
      const out = new Map();
      for (const key of ["library", "library_recent"]) {
        try {
          const saved = JSON.parse(localStorage.getItem(key) || "null");
          for (const item of Object.values((saved && saved.items) || {})) if (item && item._id) out.set(item._id, item);
        } catch (_) { /* not there */ }
      }
      return out;
    },

    // Always written down, even for the viewer who gets unclaimed titles anyway: another device
    // only knows whose this title is if it's on the list
    claim(id) {
      if (!this.on()) return;
      const owners = this.owners();
      const me = viewers.current().id;
      let next = owners[id];
      if (next && next.includes(me)) return;
      if (next) next = [...next, me];
      else {
        // Saved to the library already: the first viewer keeps it. Just watched and never saved says
        // nothing about who watched it, and viewers are private, so it's the one playing it now.
        const item = this.raw().get(id);
        next = item && !item.removed ? [...new Set([this.base(), me])] : [me];
      }
      store.set("libraryOwners", { ...owners, [id]: next });
    },
    // Takes the title out of this viewer's library; true when someone else still has it
    release(id) {
      const me = viewers.current().id;
      const rest = this.ownersOf(id).filter((x) => x !== me);
      store.set("libraryOwners", { ...this.owners(), [id]: rest });
      return rest.length > 0;
    },

    // Dismissed from Continue Watching by this viewer only (the title is shared): until played again
    dismissed(id) {
      const at = (store.get(viewers.key("cwDismissed"), null) || {})[id];
      if (!at) return false;
      const item = this.raw().get(id);
      return !item || Date.parse((item.state && item.state.lastWatched) || 0) <= at;
    },
    dismiss(id) {
      const key = viewers.key("cwDismissed");
      store.set(key, { ...(store.get(key, null) || {}), [id]: Date.now() });
    },

    // A viewer is removed: titles only they had leave the account library
    forget(id) {
      const owners = this.owners();
      const raw = this.raw();
      const { dispatch } = core();
      for (const [itemId, list] of Object.entries(owners)) {
        if (!list.includes(id)) continue;
        const rest = list.filter((x) => x !== id);
        owners[itemId] = rest;
        const item = raw.get(itemId);
        if (!rest.length && item && !item.removed && dispatch) {
          try { dispatch({ action: "Ctx", args: { action: "RemoveFromLibrary", args: itemId } }); } catch (_) { /* stays */ }
        }
        if (!rest.length) delete owners[itemId];
      }
      // (when the first viewer goes, the next one in line takes over the unclaimed titles)
      store.set("libraryOwners", owners);
    },

    // Wrap Stremio's core (the same object its UI reads through) once
    patch(live) {
      live.__dxViewers = true;
      const getState = live.getState.bind(live);
      const dispatch = live.dispatch.bind(live);
      this.dispatchRaw = dispatch;
      live.getState = async (model) => {
        const state = await getState(model);
        try { if (model === "ctx" && state) search.filter(state); } catch (err) { log("recent searches failed", err); }
        try { if (this.on() && state && typeof state === "object") this.filter(model, state); } catch (err) { log("viewer library filter failed", err); }
        return state;
      };
      live.dispatch = (action, ...rest) => {
        try { if (this.on()) viewerProgress.observe(action); } catch (err) { log("viewer progress failed", err); }
        try { if (this.on() && this.intercept(action) === false) return Promise.resolve(); } catch (err) { log("viewer library action failed", err); }
        return dispatch(action, ...rest);
      };
      setTimeout(() => this.refresh(), 0);
    },

    intercept(a) {
      if (!a || !a.args) return;
      if (a.action === "Ctx") {
        const { action: name, args } = a.args;
        if (name === "AddToLibrary" && args && typeof args.id === "string") this.claim(args.id);
        else if (name === "RemoveFromLibrary" && typeof args === "string") {
          if (this.release(args)) { this.refresh(); return false; }
        } else if ((name === "RewindLibraryItem" || name === "DismissNotificationItem") && typeof args === "string") {
          // Always this viewer's alone: rewinding would wipe the place of whoever is really watching it
          this.dismiss(args);
          this.refresh();
          return false;
        }
      } else if (a.action === "Load" && a.args.model === "Player") {
        const id = a.args.args && a.args.args.metaRequest && a.args.args.metaRequest.path && a.args.args.metaRequest.path.id;
        if (typeof id === "string") this.claim(id);
      }
    },

    filter(model, s) {
      const mine = (id) => this.mine(id);
      if ((model === "library" || model === "continue_watching") && Array.isArray(s.catalog)) {
        const all = s.catalog.length;
        s.catalog = s.catalog.filter((i) => mine(i._id) && (model === "library" || !this.dismissed(i._id)));
        // each viewer's own place: theirs on shared titles, and Continue Watching leaves out shared
        // titles they haven't watched, newest first
        if (model === "continue_watching") {
          viewerProgress.seed(s.catalog);
          s.catalog = s.catalog.filter((i) => viewerProgress.apply(i)).sort((x, y) => (Date.parse(y.state && y.state.lastWatched) || 0) - (Date.parse(x.state && x.state.lastWatched) || 0));
        } else s.catalog.forEach((i) => viewerProgress.apply(i));
        // Stremio pages its library 100 at a time: fetch on while this viewer's page is thin
        if (all && all % 100 === 0 && s.catalog.length < 40 && this.paged[model] !== all) {
          this.paged[model] = all;
          setTimeout(() => { try { this.dispatchRaw({ action: "LibraryWithFilters", args: { action: "LoadNextPage" } }, model); } catch (_) { /* scroll still loads */ } }, 0);
        }
      } else if (model === "continue_watching_preview" && Array.isArray(s.items)) {
        s.items = s.items.filter((i) => {
          const id = (i.libraryItem && i.libraryItem._id) || i._id || i.id;
          return mine(id) && !this.dismissed(id);
        });
        viewerProgress.seed(s.items.map((i) => i.libraryItem || i));
        s.items = s.items.filter((i) => viewerProgress.apply(i.libraryItem || i))
          .sort((x, y) => (Date.parse(((y.libraryItem || y).state || {}).lastWatched) || 0) - (Date.parse(((x.libraryItem || x).state || {}).lastWatched) || 0));
      } else if (model === "meta_details" || model === "player") {
        if (model === "meta_details" && s.libraryItem && !mine(s.libraryItem._id)) {
          s.libraryItem = null;
          this.unmark(s.metaItem, 0, true);
        }
        // this viewer's own resume point (from the start on a shared title they haven't watched)
        if (s.libraryItem && s.libraryItem.state && !viewerProgress.apply(s.libraryItem)) {
          s.libraryItem = { ...s.libraryItem, state: { ...s.libraryItem.state, timeOffset: 0 } };
        }
      } else if (model === "calendar" && Array.isArray(s.items)) {
        const raw = this.raw();
        const libId = (id) => {
          for (let x = String(id || ""); x; x = x.includes(":") ? x.slice(0, x.lastIndexOf(":")) : "") if (raw.has(x)) return x;
          return null;
        };
        for (const day of s.items) {
          if (!Array.isArray(day.items)) continue;
          day.items = day.items.filter((i) => {
            const id = libId(i.metaId || i.id);
            return !id || mine(id);
          });
        }
      } else if (model === "ctx" && s.notifications && s.notifications.items) {
        for (const id of Object.keys(s.notifications.items)) if (!mine(id) || this.dismissed(id)) delete s.notifications.items[id];
      } else if (model === "board" || model === "discover" || model === "search" || model === "local_search") {
        this.unmark(s, 0, false);
      }
    },

    // Titles in someone else's library don't show as in yours (or as watched by you)
    unmark(node, depth, all) {
      if (!node || typeof node !== "object" || depth > 8) return;
      if (Array.isArray(node)) {
        for (const x of node) this.unmark(x, depth + 1, all);
        return;
      }
      if (typeof node.inLibrary === "boolean" && typeof node.id === "string" && (all || !this.mine(node.id))) {
        node.inLibrary = false;
        if (node.watched === true) node.watched = false;
      }
      if (all && typeof node.watched === "boolean") {
        node.watched = false;
        if ("progress" in node) node.progress = null;
      }
      for (const v of Object.values(node)) if (v && typeof v === "object") this.unmark(v, depth + 1, all);
    },

    // Have Stremio's UI read its library models again
    refresh() {
      if (typeof window.onCoreEvent !== "function") return;
      try { window.onCoreEvent({ name: "NewState", args: ["ctx", "library", "continue_watching", "continue_watching_preview", "meta_details", "board", "discover", "search", "calendar"] }); } catch (_) { /* next state change */ }
    },

    switched() {
      this.paged = {};
      preview.library.at = 0;
      libraryWatched.at = 0;
      episodes.index.clear();
      episodes.at = 0;
      episodes.version++;
      this.refresh();
      scheduleSync();
    },
  };
  coreHook = (live) => {
    if (typeof live.getState === "function" && typeof live.dispatch === "function") viewerLibrary.patch(live);
  };

  function initials(name) {
    const parts = String(name || "?").trim().split(/\s+/);
    return ((parts[0] || "?")[0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
  }

  const whoIsWatching = {
    el: null,
    managing: false,
    confirming: null,

    // Once per app start, after the intro, when more than one person uses this dx.bi
    async maybeShow() {
      await store.ready;
      if (!settings.whoIsWatching || viewers.list().list.length < 2 || currentRoute() === "player") return;
      const { getState } = core();
      try {
        // Accounts with Stremio's own profiles get Stremio's profile lock screen instead
        const ctx = getState ? await getState("ctx") : null;
        if (ctx && Array.isArray(ctx.userProfiles) && ctx.userProfiles.length > 1) return;
      } catch (_) { /* fine: show ours */ }
      for (let i = 0; i < 40 && document.querySelector(".dx-splash"); i++) await new Promise((r) => setTimeout(r, 250));
      this.open();
    },

    open() {
      ensureExtrasStyle();
      this.close();
      const el = document.createElement("div");
      el.className = "dxe-who";
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => e.stopPropagation());
      el.addEventListener("click", (e) => this.onClick(e));
      document.body.append(el);
      this.el = el;
      this.render();
      requestAnimationFrame(() => el.classList.add("is-in"));
      // the menu it was opened from hands focus back a moment after closing: take it again
      for (const ms of [150, 450]) setTimeout(() => { if (this.el === el && !el.contains(document.activeElement)) this.takeFocus(); }, ms);
    },

    render() {
      if (!this.el) return;
      if (this.hiddenOf) {
        this.renderHidden();
        return;
      }
      // the remote keeps its place when the screen is redrawn
      const was = this.el.contains(document.activeElement) ? document.activeElement : null;
      const mark = was && [...was.attributes].find((a) => a.name.startsWith("data-"));
      const place = mark ? `[${mark.name}${mark.value ? `="${CSS.escape(mark.value)}"` : ""}]` : null;
      const v = viewers.list();
      const level = (x) => KID_LEVELS.find((l) => l.age === Number(x.kids));
      const tiles = v.list.map((x) => `
        <div class="dxe-who-opts">
        <button class="dxe-who-tile${x.id === v.current ? " is-current" : ""}${level(x) ? " is-kids" : ""}" data-viewer="${esc(x.id)}">
          <span class="dxe-who-avatar" style="background:${viewerColour(x)}">${esc(initials(x.name))}${this.managing ? `<i data-edit="${esc(x.id)}" title="${esc(t("Rename"))}">${ICONS.pencil}</i>` : ""}${level(x) ? `<b class="dxe-who-kids">${esc(t("Kids"))}</b>` : ""}</span>
          <span class="dxe-who-name">${esc(x.name)}</span>
        </button>
        ${this.managing ? `<button class="dxe-who-opt" data-kids="${esc(x.id)}" title="${esc(t(level(x) ? level(x).note : "Everything shows"))}">${esc(t("Kids: {level}", { level: t(level(x) ? level(x).label : "Off") }))}</button>
          <button class="dxe-who-opt" data-hiddenlist="${esc(x.id)}">${esc(t("Hidden titles ({n})", { n: (store.get(`hidden:${x.id}`, null) || []).length }))}</button>
          ${v.list.length > 1 ? `<button class="dxe-who-opt dxe-who-del" data-del="${esc(x.id)}">${esc(t(this.confirming === x.id ? "Press again to remove" : "Remove"))}</button>` : ""}` : ""}
        </div>`).join("");
      this.el.innerHTML = `
        <div class="dxe-who-inner">
          <h1>${esc(t(this.managing ? "Manage viewers" : "Who's watching?"))}</h1>
          <div class="dxe-who-grid">
            ${tiles}
            ${v.list.length < 8 ? `<button class="dxe-who-tile" data-add><span class="dxe-who-avatar is-add">${ICONS.plus}</span><span class="dxe-who-name">${esc(t("Add viewer"))}</span></button>` : ""}
          </div>
          <div class="dxe-who-actions">
            <button class="dxe-who-btn" data-manage>${esc(t(this.managing ? "Done" : "Manage viewers"))}</button>
            ${this.managing ? `<button class="dxe-who-btn" data-pin>${esc(t(parentPin.isSet() ? "Change parental PIN" : "Set parental PIN"))}</button>` : ""}
          </div>
          ${this.managing || v.list.length < 2 ? `<p class="dxe-who-note">${esc(t("Each viewer has their own watch stats, volume, subtitle style, hidden titles and watch-party name. A kids profile only shows titles rated for its age, without Settings or Addons. Each viewer also has their own library and Continue Watching (a new viewer starts empty); addons are shared. Set a parental PIN so kids can't switch profiles."))}</p>` : ""}
        </div>`;
      this.takeFocus(place);
    },

    takeFocus(place) {
      ((place && this.el.querySelector(place)) || this.el.querySelector(".dxe-who-tile.is-current") || this.el.querySelector("button"))?.focus({ preventScroll: true });
    },

    // The remote's Back button: one step out
    back() {
      if (this.hiddenOf) this.hiddenOf = null;
      else if (this.managing) {
        this.managing = false;
        this.confirming = null;
      } else {
        this.close();
        return;
      }
      this.render();
    },

    renderHidden() {
      const id = this.hiddenOf;
      const viewer = viewers.list().list.find((x) => x.id === id);
      const list = store.get(`hidden:${id}`, null) || [];
      this.el.innerHTML = `
        <div class="dxe-who-inner">
          <h1>${esc(t("Hidden for {name}", { name: viewer ? viewer.name : "" }))}</h1>
          <div class="dxe-hidden-list">
            ${list.length ? list.map((x) => `<div class="dxe-hidden-row">${x.poster ? `<img alt="" src="${esc(x.poster)}">` : ""}<span>${esc(x.name || x.id)}</span><button class="dxe-who-opt" data-unhide="${esc(x.key)}">${esc(t("Show again"))}</button></div>`).join("") : `<p class="dxe-who-note">${esc(t("Nothing hidden. Hide a title from its hover card or its page."))}</p>`}
          </div>
          <div class="dxe-who-actions"><button class="dxe-who-btn" data-hiddenback>${esc(t("Back"))}</button></div>
        </div>`;
      this.el.querySelector("[data-unhide], [data-hiddenback]")?.focus({ preventScroll: true });
    },

    async onClick(e) {
      if (this.hiddenOf) {
        const un = e.target.closest("[data-unhide]");
        if (un) {
          const key = `hidden:${this.hiddenOf}`;
          store.set(key, (store.get(key, null) || []).filter((x) => x.key !== un.dataset.unhide));
          restrict.apply();
        } else if (e.target.closest("[data-hiddenback]")) {
          this.hiddenOf = null;
        } else return;
        this.render();
        return;
      }
      const kidsBtn = e.target.closest("[data-kids]");
      if (kidsBtn) {
        const viewer = viewers.list().list.find((x) => x.id === kidsBtn.dataset.kids);
        if (!viewer) return;
        const ages = [0, ...KID_LEVELS.map((l) => l.age)];
        viewers.setKids(viewer.id, ages[(ages.indexOf(Number(viewer.kids) || 0) + 1) % ages.length]);
        this.render();
        this.el.querySelector(`[data-kids="${CSS.escape(viewer.id)}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (e.target.closest("[data-hiddenlist]")) {
        this.hiddenOf = e.target.closest("[data-hiddenlist]").dataset.hiddenlist;
        this.render();
        return;
      }
      if (e.target.closest("[data-pin]")) {
        await parentPin.set();
        this.render();
        return;
      }
      // (while managing, choosing a viewer renames them: the only way to with a remote)
      const edit = e.target.closest("[data-edit]") || (this.managing && e.target.closest("[data-viewer]"));
      const del = e.target.closest("[data-del]");
      if (edit || del) {
        e.stopPropagation();
        const id = del ? del.dataset.del : edit.dataset.edit || edit.dataset.viewer;
        const viewer = viewers.list().list.find((x) => x.id === id);
        if (!viewer) return;
        if (del) {
          // two clicks, so a viewer (and their stats) is never removed by accident
          if (this.confirming === id) {
            if ((await viewers.remove(id)) === false) return;
            store.set(`stats:${id}`, null);
            store.set(`playback:${id}`, null);
            store.set(`hidden:${id}`, null);
            store.set(`searches:${id}`, null);
            this.confirming = null;
          } else {
            this.confirming = id;
          }
        } else {
          const name = await this.ask(t("Rename viewer"), viewer.name);
          if (name && !viewers.rename(id, name)) await this.nameInUse(name);
        }
        this.render();
        return;
      }
      if (e.target.closest("[data-manage]")) {
        // with kids about, managing viewers needs the PIN
        if (!this.managing && viewers.anyKids() && !(await parentPin.check(t("Managing viewers needs the parental PIN.")))) return;
        this.managing = !this.managing;
        this.confirming = null;
        this.render();
        return;
      }
      if (e.target.closest("[data-add]")) {
        const name = await this.ask(t("Add viewer"), "");
        if (name && !viewers.add(name)) await this.nameInUse(name);
        this.render();
        return;
      }
      const tile = e.target.closest("[data-viewer]");
      if (tile && !this.managing) {
        if (!(await viewers.select(tile.dataset.viewer))) return;
        this.close();
      }
    },

    async ask(title, value) {
      const prompt = window.StremioEnhancedAPI && window.StremioEnhancedAPI.showPrompt;
      if (typeof prompt !== "function") return null;
      const answer = await prompt("dxbi-viewer", title, t("Name (up to 20 characters)"), value);
      return answer && answer.trim() ? answer.trim().slice(0, 20) : null;
    },

    nameInUse(name) {
      return window.StremioEnhancedAPI?.showAlert?.("warning", t("Name in use"), t("There's already a viewer called {name}. Pick another name.", { name }), [t("OK")]);
    },

    close() {
      if (this.el) this.el.remove();
      this.el = null;
      this.managing = false;
      this.hiddenOf = null;
    },
  };

