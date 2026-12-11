  // ---------------------------------------------------------------------------
  // Shared lists: a folder sent to someone else with no server in between. The link (or code) is the
  // list itself: a name and IMDb ids, compressed and base64url-encoded. Opening one shows the titles
  // to add to My List. Whatever is decoded is untrusted: only ids shaped like IMDb's get through, the
  // name is only ever shown as text, and nothing in it becomes a link or an address to fetch.
  // ---------------------------------------------------------------------------
  const SHARED_ID = /^tt\d{1,10}$/;
  const SHARED_MAX = 100; // titles in a list
  const SHARED_CODE_MAX = 4000; // characters in a code (100 titles take about 900)
  const SHARED_JSON_MAX = 16384; // bytes once unpacked: a small code can't unpack into megabytes
  const SHARED_PARAM = "hank-list";

  // { code, count } for a name and [{ id, type }]. "1" codes are deflated; "0" is plain, for a
  // WebView too old for CompressionStream
  async function encodeSharedList(name, items) {
    const m = [], s = [];
    for (const x of items) {
      if (!x || !SHARED_ID.test(x.id) || m.includes(x.id) || s.includes(x.id) || m.length + s.length >= SHARED_MAX) continue;
      (x.type === "series" ? s : m).push(x.id);
    }
    let bytes = new TextEncoder().encode(JSON.stringify({ v: 1, n: String(name || "").trim().slice(0, 60), m, s }));
    let tag = "0";
    if (typeof CompressionStream === "function") {
      bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
      tag = "1";
    }
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return { code: tag + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), count: m.length + s.length };
  }

  // A pasted link or code → { name, items: [{ id, type }], dropped }. Throws with a sentence to show.
  async function decodeSharedList(text) {
    const raw = String(text || "").trim();
    const code = (raw.match(new RegExp(`[?&]${SHARED_PARAM}=([^&#\\s]*)`)) || [null, raw])[1];
    if (code.length > SHARED_CODE_MAX) throw new Error(t("That list is too big."));
    if (!/^[01][A-Za-z0-9_-]+$/.test(code)) throw new Error(t("That isn't a Hank list link or code."));
    let bytes;
    try {
      const b64 = code.slice(1).replace(/-/g, "+").replace(/_/g, "/");
      bytes = Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
    } catch (_) { throw new Error(t("That code is damaged: copy it again.")); }
    if (code[0] === "1") {
      if (typeof DecompressionStream !== "function") throw new Error(t("This app is too old to open shared lists: update it (or its WebView) first."));
      const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
      const parts = [];
      let size = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > SHARED_JSON_MAX) { reader.cancel().catch(() => {}); throw new Error(t("That list is too big.")); }
          parts.push(value);
        }
      } catch (err) {
        throw err.message === t("That list is too big.") ? err : new Error(t("That code is damaged: copy it again."));
      }
      bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    }
    if (bytes.length > SHARED_JSON_MAX) throw new Error(t("That list is too big."));
    let data;
    try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch (_) { data = null; }
    if (!data || typeof data !== "object" || !Array.isArray(data.m) || !Array.isArray(data.s)) throw new Error(t("That code is damaged: copy it again."));
    if (data.m.length + data.s.length > SHARED_MAX) throw new Error(t("That list is too big."));
    const items = [];
    let dropped = 0; // (ids that aren't IMDb's: a title listed twice is only shown once, not "left out")
    for (const [list, type] of [[data.m, "movie"], [data.s, "series"]]) {
      for (const id of list) {
        if (typeof id !== "string" || !SHARED_ID.test(id)) dropped++;
        else if (!items.some((x) => x.id === id)) items.push({ id, type });
      }
    }
    if (!items.length) throw new Error(t("That list has no titles Hank can open."));
    // (control characters out: the name is shown as text, never as markup)
    const name = (typeof data.n === "string" ? data.n.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60) : "") || t("Shared list");
    return { name, items, dropped };
  }

  // "A list someone shared with you: 3 titles (1 Hank couldn't read left out)." as whole sentences
  function sharedText(list) {
    const n = list.items.length;
    const dropped = list.dropped;
    if (dropped) return n === 1 ? t("A list someone shared with you: 1 title ({dropped} Hank couldn't read left out).", { dropped }) : t("A list someone shared with you: {n} titles ({dropped} Hank couldn't read left out).", { n, dropped });
    return n === 1 ? t("A list someone shared with you: 1 title.") : t("A list someone shared with you: {n} titles.", { n });
  }

  const sharedLists = {
    el: null,

    link: (code) => `https://web.stremio.com/#/?${SHARED_PARAM}=${code}`,

    // A folder's titles, with their types from the library (only IMDb titles can travel)
    async share(folder) {
      const types = new Map(stremioLibrary().map((i) => [i._id, i.type]));
      const items = folder.items.map((id) => ({ id, type: types.get(id) })).filter((x) => x.type === "movie" || x.type === "series");
      const { code, count } = await encodeSharedList(folder.name, items);
      if (!count) return this.sheet(t("Nothing to share"), `<p class="dxe-msg">${esc(t("Only titles with IMDb ids can be shared, and this folder has none."))}</p>`, "");
      const left = folder.items.length - count;
      const link = this.link(code);
      const copy = navigator.clipboard && typeof navigator.clipboard.writeText === "function";
      const send = typeof navigator.share === "function";
      // (one sentence per case, so each language can order its words)
      const counted = left > 0
        ? (count === 1 ? t("1 title ({left} without IMDb ids left out).", { left }) : t("{count} titles ({left} without IMDb ids left out).", { count, left }))
        : (count === 1 ? t("1 title.") : t("{count} titles.", { count }));
      this.sheet(t("Share “{name}”", { name: folder.name }),
        `<p class="dxe-msg">${esc(counted)} ${esc(t("Send this link: in Hank (or Stremio with Hank's plugin) it opens the list. Or paste it into Library → Open a shared list."))}</p>
        <input class="dxe-input dxe-share-link" readonly value="${esc(link)}" aria-label="${esc(t("Link to the list"))}">`,
        `${send ? `<button class="dxe-btn is-primary" data-act="send">${esc(t("Share…"))}</button>` : ""}${copy ? `<button class="dxe-btn${send ? "" : " is-primary"}" data-act="copy">${esc(t("Copy link"))}</button>` : ""}`,
        async (act) => {
          if (act === "send") navigator.share({ title: folder.name, url: link }).catch(() => { /* closed */ });
          if (act === "copy") navigator.clipboard.writeText(link).then(() => this.say(t("Copied."), "good"), () => this.say(t("Couldn't copy: select the link and copy it."), "bad"));
        });
      this.el?.querySelector(".dxe-share-link")?.addEventListener("focus", (e) => e.target.select());
    },

    // A link or code someone sent → the list, each title to add to My List
    async open(text) {
      let list;
      try { list = await decodeSharedList(text); } catch (err) {
        return this.sheet(t("Shared list"), `<p class="dxe-msg is-bad">${esc(err.message)}</p>`, "");
      }
      const have = () => new Set(stremioLibrary().filter((i) => !i.removed).map((i) => i._id));
      const names = new Map();
      const rows = () => {
        const mine = have();
        return list.items.map((x) => `<div class="dxe-row" data-id="${esc(x.id)}">
          <img class="dxe-logo dxe-share-poster" src="https://images.metahub.space/poster/small/${esc(x.id)}/img" alt="" loading="lazy">
          <div class="dxe-name">${esc(names.get(x.id) || x.id)}<span>${esc(x.type === "series" ? t("Series") : t("Film"))}</span></div>
          ${mine.has(x.id) ? `<span class="dxe-msg dxe-share-in">${esc(t("In My List"))}</span>` : `<button class="dxe-btn" data-act="add" data-id="${esc(x.id)}">${esc(t("Add to My List"))}</button>`}
        </div>`).join("");
      };
      const add = (x) => {
        const { dispatch } = core();
        if (!dispatch) return false;
        const poster = `https://images.metahub.space/poster/small/${x.id}/img`;
        dispatch({ action: "Ctx", args: { action: "AddToLibrary", args: { id: x.id, type: x.type, name: names.get(x.id) || x.id, poster, posterShape: "poster" } } });
        return true;
      };
      const redraw = () => { const l = this.el && this.el.querySelector(".dxe-list"); if (l) l.innerHTML = rows(); };
      this.sheet(list.name, `<div class="dxe-list">${rows()}</div>
        <p class="dxe-msg">${esc(sharedText(list))}</p>`,
        `<button class="dxe-btn is-primary" data-act="all">${esc(t("Add all to My List"))}</button>`,
        (act, b) => {
          const mine = have();
          const todo = act === "all" ? list.items.filter((x) => !mine.has(x.id)) : list.items.filter((x) => x.id === b.dataset.id);
          let n = 0;
          for (const x of todo) if (add(x)) n++;
          sfx.play("confirm");
          this.say(n === 1 ? t("Added 1 title to My List.") : n ? t("Added {n} titles to My List.", { n }) : t("They're all in My List already."), "good");
          // (Stremio writes the library a moment later)
          setTimeout(redraw, 600);
        });
      this.el?.querySelectorAll("img.dxe-share-poster").forEach((img) => img.addEventListener("error", () => img.replaceWith(Object.assign(document.createElement("div"), { className: "dxe-logo" })), { once: true }));
      // The names come from Cinemeta, by id (the list carries no names but its own)
      const el = this.el;
      await Promise.all(list.items.map((x) => fetch(`https://v3-cinemeta.strem.io/meta/${x.type}/${x.id}.json`, { signal: AbortSignal.timeout(10000) })
        .then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.meta && typeof j.meta.name === "string") names.set(x.id, j.meta.name.slice(0, 200)); }).catch(() => { /* the id shows instead */ })));
      if (this.el === el) redraw();
    },

    // A link that opened Hank: #/?hank-list=… shows the list over Home
    fromHash() {
      const m = location.hash.match(new RegExp(`^#/?\\?(?:.*&)?${SHARED_PARAM}=([^&]*)`));
      if (!m) return;
      history.replaceState(history.state, "", "#/");
      this.open(m[1]).catch((err) => log("shared list", err));
    },

    // The plugin's usual sheet: title, body, buttons; act(name, button) for [data-act] presses
    sheet(title, body, buttons, act) {
      ensureExtrasStyle();
      this.close();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      el.innerHTML = `<div class="dxe-sheet" role="dialog" aria-label="${esc(title)}">
        <div class="dxe-head"><b>${esc(title)}</b></div>
        <div class="dxe-share-body">${body}</div>
        <div class="dxe-foot">${buttons}<span class="dxe-spacer"></span><button class="dxe-btn" data-act="close">${esc(t("Close"))}</button><div class="dxe-msg dxe-share-say" role="status"></div></div>
      </div>`;
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => {
        e.stopPropagation();
        if (e.type === "keydown" && e.key === "Escape") this.close();
      });
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-act]");
        if (e.target === el || b?.dataset.act === "close") return this.close();
        if (b && act) act(b.dataset.act, b);
      });
      document.body.append(el);
      this.el = el;
      el.querySelector(".dxe-btn")?.focus({ preventScroll: true });
    },

    say(text, kind) {
      const msg = this.el && this.el.querySelector(".dxe-share-say");
      if (!msg) return;
      msg.textContent = text;
      msg.className = `dxe-msg dxe-share-say is-${kind}`;
    },

    close() {
      this.el?.remove();
      this.el = null;
    },
  };


  // Watched titles in Discover, Search and Home rows: Stremio marks them itself; CSS does the rest
  function applyWatchedTitles() {
    const mode = settings.watchedTitles;
    document.body.classList.toggle("dx-watched-dim", mode === "dim");
    document.body.classList.toggle("dx-watched-hide", mode === "hide");
  }

