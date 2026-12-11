  // ---------------------------------------------------------------------------
  // Library folders: each viewer's own folders of library titles (synced as folders:<viewer>), shown
  // as a row under the library's filters, with every title in one marked watched or unwatched at once.
  // ---------------------------------------------------------------------------

  const FOLDERS_MAX = 50;
  const FOLDER_ITEMS_MAX = 2000; // (all of them stay well under the sync service's 100 KB a value)

  // A viewer's folders as saved, with anything malformed or over the limits left out
  function cleanFolders(v) {
    const list = Array.isArray(v && v.list) ? v.list : [];
    return list
      .filter((f) => f && typeof f.id === "string" && typeof f.name === "string" && Array.isArray(f.items))
      .slice(0, FOLDERS_MAX)
      .map((f) => ({ id: f.id.slice(0, 20), name: f.name.trim().slice(0, 40) || "Folder", items: [...new Set(f.items.filter((x) => typeof x === "string" && x.length <= 200))].slice(0, FOLDER_ITEMS_MAX) }));
  }

  const libraryFolders = {
    pick: "", // the folder shown ("": all of the library)
    editing: false, // picking which titles are in it
    asking: "", // "new" or "rename" while the name field shows
    confirming: "", // "watched", "unwatched" or "delete": waiting for the second press
    confirmTimer: null,
    busy: false,
    note: "",
    sig: "",
    wired: false,

    list() {
      return cleanFolders(store.get(viewers.key("folders"), null));
    },
    save(list) {
      store.set(viewers.key("folders"), { list: cleanFolders({ list }) });
      this.sig = "";
      scheduleSync();
    },
    current() {
      return this.list().find((f) => f.id === this.pick) || null;
    },

    create(name) {
      const list = this.list();
      if (list.length >= FOLDERS_MAX) { this.note = t("{n} folders at most", { n: FOLDERS_MAX }); return; }
      const id = `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      this.save([...list, { id, name, items: [] }]);
      this.pick = id;
      this.editing = true; // a new folder starts with picking what goes in it
    },
    rename(name) {
      this.save(this.list().map((f) => (f.id === this.pick ? { ...f, name } : f)));
    },
    remove() {
      this.save(this.list().filter((f) => f.id !== this.pick));
      this.pick = "";
      this.editing = false;
    },
    toggle(itemId) {
      this.save(this.list().map((f) => {
        if (f.id !== this.pick) return f;
        const has = f.items.includes(itemId);
        if (!has && f.items.length >= FOLDER_ITEMS_MAX) { this.note = t("{n} titles a folder at most", { n: FOLDER_ITEMS_MAX }); return f; }
        return { ...f, items: has ? f.items.filter((x) => x !== itemId) : [...f.items, itemId] };
      }));
    },

    // Every title of the folder that's still in the library, through Stremio's own Mark as watched
    async mark(watched) {
      const f = this.current();
      const { getState, dispatch } = core();
      if (!f || !dispatch || this.busy) return;
      this.busy = true;
      try {
        const state = getState && await getState("library").catch(() => null);
        const inLibrary = new Set(((state && state.catalog) || []).map((x) => x._id));
        const ids = f.items.filter((id) => inLibrary.has(id));
        for (const id of ids) await dispatch({ action: "Ctx", args: { action: "LibraryItemMarkAsWatched", args: { id, is_watched: watched } } });
        this.note = ids.length === 1 ? t(watched ? "1 title marked watched" : "1 title marked unwatched")
          : t(watched ? "{n} titles marked watched" : "{n} titles marked unwatched", { n: ids.length });
        libraryWatched.at = 0; // (its watched filter asks Stremio again)
      } finally {
        this.busy = false;
        this.sig = "";
        scheduleSync();
      }
    },

    // Bulk changes and deleting take a second press within 4 s
    confirm(what, run) {
      if (this.confirming === what) {
        clearTimeout(this.confirmTimer);
        this.confirming = "";
        run();
        return;
      }
      this.confirming = what;
      clearTimeout(this.confirmTimer);
      this.confirmTimer = setTimeout(() => { this.confirming = ""; this.sig = ""; scheduleSync(); }, 4000);
    },

    onBar(e) {
      const b = e.target.closest("[data-f]");
      if (!b) return;
      const act = b.dataset.f;
      this.note = "";
      if (act === "all") { this.pick = ""; this.editing = false; this.asking = ""; }
      else if (act === "pick") { this.pick = b.dataset.id; this.editing = false; this.asking = ""; }
      else if (act === "new" || act === "rename" || act === "open") this.asking = act;
      else if (act === "share") { const f = this.current(); if (f) sharedLists.share(f).catch((err) => log("share list", err)); }
      else if (act === "cancel") this.asking = "";
      else if (act === "save") this.saveName(b.closest(".dxl-folders").querySelector(".dxl-name"));
      else if (act === "edit") this.editing = !this.editing;
      else if (act === "watched" || act === "unwatched") this.confirm(act, () => this.mark(act === "watched"));
      else if (act === "delete") this.confirm("delete", () => this.remove());
      this.sig = "";
      this.ensure(); // (now, not at the next page pass: the name field is there to type in at once)
    },

    saveName(input) {
      if (this.asking === "open") {
        const text = String((input && input.value) || "").trim();
        this.asking = "";
        if (text) sharedLists.open(text).catch((err) => log("shared list", err));
        return;
      }
      const name = String((input && input.value) || "").trim().slice(0, 40);
      if (!name) return;
      if (this.asking === "new") this.create(name);
      else this.rename(name);
      this.asking = "";
    },

    // Picking which titles are in the folder: a press on a poster puts it in or takes it out
    onCard: (e) => {
      const self = libraryFolders;
      if (!self.editing || currentRoute() !== "library") return;
      const card = e.target.closest('#app [class*="library-container"] [class*="meta-items-container"] > [class*="meta-item-container"]');
      const info = card && cardInfo(card);
      if (!info) return;
      e.preventDefault();
      e.stopPropagation();
      self.toggle(info.id);
      scheduleSync();
    },

    render(bar) {
      const list = this.list();
      const f = this.current();
      if (this.pick && !f) { this.pick = ""; this.editing = false; }
      const sig = JSON.stringify([list, this.pick, this.editing, this.asking, this.confirming, this.busy, this.note]);
      if (sig === this.sig && bar.firstChild) return;
      this.sig = sig;
      const btn = (act, label, on = false, extra = "") => `<button class="dxl-opt${on ? " is-on" : ""}" data-f="${act}"${extra}>${esc(label)}</button>`;
      if (this.asking) {
        const value = this.asking === "rename" && f ? f.name : "";
        bar.innerHTML = this.asking === "open"
          ? `<input class="dxe-input dxl-name" maxlength="${SHARED_CODE_MAX + 200}" aria-label="${esc(t("Shared list link or code"))}" placeholder="${esc(t("Paste a shared list link or code"))}">${btn("save", t("Open"))}${btn("cancel", t("Cancel"))}`
          : `<input class="dxe-input dxl-name" maxlength="40" aria-label="${esc(t("Folder name"))}" placeholder="${esc(t("Folder name"))}" value="${esc(value)}">${btn("save", t("Save"))}${btn("cancel", t("Cancel"))}`;
        const input = bar.querySelector(".dxl-name");
        input.focus();
        input.select(); // (a rename starts with the old name selected, so typing replaces it)
        return;
      }
      const sure = (what, label) => t(this.confirming === what ? "Press again to confirm" : label);
      bar.innerHTML = [
        btn("all", t("All"), !this.pick),
        ...list.map((x) => btn("pick", `${x.name} (${x.items.length})`, x.id === this.pick, ` data-id="${esc(x.id)}"`)),
        btn("new", t("+ New folder")),
        btn("open", t("Open a shared list")),
        ...(f ? [
          '<span class="dxl-sep" aria-hidden="true"></span>',
          btn("edit", t(this.editing ? "Done" : "Add or remove titles"), this.editing),
          this.busy ? `<span class="dxl-note">${esc(t("Marking…"))}</span>` : `${btn("watched", sure("watched", "Mark all watched"))}${btn("unwatched", sure("unwatched", "Mark all unwatched"))}`,
          btn("rename", t("Rename")),
          btn("share", t("Share")),
          btn("delete", sure("delete", "Delete folder")),
        ] : []),
        this.editing ? `<span class="dxl-note">${esc(t("Press a title to put it in this folder or take it out"))}</span>` : "",
        this.note ? `<span class="dxl-note" role="status">${esc(this.note)}</span>` : "",
      ].join("");
    },

    ensure() {
      const lib = currentRoute() === "library" ? document.querySelector('#app [class*="library-container"]') : null;
      const inputs = lib && lib.querySelector('[class*="selectable-inputs-container"]');
      if (!inputs) { this.editing = false; this.asking = ""; return; }
      let bar = lib.querySelector(".dxl-folders");
      if (!bar) {
        ensureExtrasStyle();
        bar = document.createElement("div");
        bar.className = "dxl-folders";
        bar.addEventListener("click", (e) => this.onBar(e));
        for (const type of ["keydown", "keyup", "keypress"]) bar.addEventListener(type, (e) => {
          if (!e.target.matches(".dxl-name")) return;
          e.stopPropagation(); // (Stremio's own shortcuts stay out of the name field)
          if (e.type !== "keydown") return;
          if (e.key === "Enter") { this.saveName(e.target); this.sig = ""; this.ensure(); }
          if (e.key === "Escape") { this.asking = ""; this.sig = ""; this.ensure(); }
        });
        (lib.querySelector(".dxl-tools") || inputs).after(bar);
        this.sig = "";
      }
      if (!this.wired) {
        this.wired = true;
        document.addEventListener("click", this.onCard, true);
      }
      this.render(bar);
      const f = this.current();
      const inside = new Set(f ? f.items : []);
      const cards = [...lib.querySelectorAll('[class*="meta-items-container"] > [class*="meta-item-container"]')];
      for (const c of cards) {
        const info = cardInfo(c);
        const has = !!info && inside.has(info.id);
        // picking: every title shows, with the ones in the folder ticked; otherwise only the folder's
        c.classList.toggle("dxl-folder-off", !!f && !this.editing && !has);
        c.classList.toggle("dxl-in-folder", !!f && this.editing && has);
      }
      lib.classList.toggle("dxl-picking", !!f && this.editing);
    },
  };


