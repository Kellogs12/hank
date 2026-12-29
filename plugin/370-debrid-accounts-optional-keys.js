  // ---------------------------------------------------------------------------
  // Debrid accounts: optional keys for Real-Debrid, TorBox, AllDebrid and Premiumize. Kept on this
  // device only (never synced, scrubbed from reports), and sent only to their own provider's API.
  // ---------------------------------------------------------------------------

  const DEBRID_ACCOUNTS = {
    realdebrid: {
      name: "Real-Debrid", page: "https://real-debrid.com/apitoken",
      // (its terms: connections are recorded to detect sharing, which gets the account suspended)
      caution: () => t("Real-Debrid can suspend an account that looks shared. Don't play from two internet connections (home and away) at the same time."),
      // (it sends no CORS headers: only the desktop app, whose page skips that check, or the Android
      // TV app, which asks it itself (debridFetch), can read its answers)
      appOnly: true,
      check: (key) => ({ url: "https://api.real-debrid.com/rest/1.0/user", init: { headers: { Authorization: `Bearer ${key}` } } }),
      read: (j) => ({ ok: !!(j && j.username), name: j && j.username, until: j && j.expiration ? Date.parse(j.expiration) : 0 }),
    },
    torbox: {
      name: "TorBox", page: "https://torbox.app/settings",
      appOnly: true, // (as Real-Debrid: no CORS for other sites)
      check: (key) => ({ url: "https://api.torbox.app/v1/api/user/me", init: { headers: { Authorization: `Bearer ${key}` } } }),
      read: (j) => ({ ok: !!(j && j.success && j.data), name: j && j.data && j.data.email, until: j && j.data && j.data.premium_expires_at ? Date.parse(j.data.premium_expires_at) : 0 }),
    },
    alldebrid: {
      name: "AllDebrid", page: "https://alldebrid.com/apikeys/",
      check: (key) => ({ url: "https://api.alldebrid.com/v4/user?agent=hank", init: { headers: { Authorization: `Bearer ${key}` } } }),
      read: (j) => {
        const u = j && j.status === "success" && j.data && j.data.user;
        return { ok: !!u, name: u && u.username, until: u && u.premiumUntil ? u.premiumUntil * 1000 : 0 };
      },
    },
    premiumize: {
      name: "Premiumize", page: "https://www.premiumize.me/account",
      // (the key in the body, not the address, so it isn't in any log of addresses)
      check: (key) => ({ url: "https://www.premiumize.me/api/account/info", init: { method: "POST", body: new URLSearchParams({ apikey: key }) } }),
      read: (j) => ({ ok: !!(j && j.status === "success"), name: j && j.customer_id ? `Customer ${j.customer_id}` : "", until: j && j.premium_until ? j.premium_until * 1000 : 0 }),
    },
  };

  // A debrid API call: { status, json }, or throws when it didn't answer. Real-Debrid and TorBox send no
  // CORS headers, so on Android the app makes their calls (Bridge.debridFetch, those two hosts only).
  const NO_CORS_DEBRID = /^https:\/\/api\.(real-debrid\.com|torbox\.app)\//;
  async function debridFetch(url, init = {}) {
    const tv = typeof window !== "undefined" ? window.__dxbiTv : null;
    if (!NO_CORS_DEBRID.test(url) || !(tv && tv.debridFetch)) {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
      return { status: r.status, json: await r.json().catch(() => null) };
    }
    let body = init.body == null ? "" : init.body;
    const headers = { ...(init.headers || {}) };
    if (body instanceof URLSearchParams) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = body.toString();
    } else if (typeof FormData !== "undefined" && body instanceof FormData) {
      const b = `hank${Math.random().toString(36).slice(2)}`;
      headers["Content-Type"] = `multipart/form-data; boundary=${b}`;
      body = [...body].map(([k, v]) => `--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`).join("") + `--${b}--\r\n`;
    }
    const r = await tv.debridFetch({ url, method: init.method || "GET", headers, body: String(body) });
    if (!r || !r.status) throw new TypeError("Failed to fetch");
    let json = null;
    try { json = JSON.parse(r.body); } catch (_) { /* not JSON */ }
    return { status: r.status, json };
  }

  const debridAccounts = {
    KEY: "dxbi.debrid",
    el: null,
    busy: "",
    notes: {},

    all() {
      try { return JSON.parse(localStorage.getItem(this.KEY) || "{}") || {}; } catch (_) { return {}; }
    },
    save(a) {
      try { localStorage.setItem(this.KEY, JSON.stringify(a)); return true; } catch (_) { return false; }
    },
    // For other parts of Hank: the key for a provider, or "" (never shown, logged or sent elsewhere)
    key(id) {
      const acc = this.all()[id];
      return (acc && acc.key) || "";
    },
    keys() {
      return Object.values(this.all()).map((x) => x && x.key).filter(Boolean);
    },
    usable: (id) => !DEBRID_ACCOUNTS[id].appOnly || !!API || IN_APP || !!(typeof window !== "undefined" && window.__dxbiTv && window.__dxbiTv.debridFetch),

    // Asks the provider who the key belongs to. { ok, name, until } or throws when it didn't answer.
    async check(id, key) {
      const p = DEBRID_ACCOUNTS[id];
      const { url, init } = p.check(key);
      const r = await debridFetch(url, init);
      // busy or slow (429, 408, 5xx) says nothing about the key
      if (r.status === 429 || r.status === 408 || r.status >= 500) throw new Error(`${p.name} answered ${r.status}`);
      return p.read(r.json);
    },

    async add(id, raw) {
      const p = DEBRID_ACCOUNTS[id];
      const key = String(raw || "").trim();
      if (!p) return;
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) { this.notes[id] = t("That doesn't look like a key: copy it again from the page linked here."); return this.render(); }
      this.busy = id;
      this.render();
      try {
        const who = await this.check(id, key);
        if (!who.ok) this.notes[id] = t("{name} didn't accept that key.", { name: p.name });
        else {
          const a = this.all();
          a[id] = { key, name: String(who.name || "").slice(0, 80), until: who.until || 0, checked: Date.now() };
          this.notes[id] = this.save(a) ? "" : t("There's no room left on this device to keep it.");
        }
      } catch (_) {
        this.notes[id] = t("{name} didn't answer. Try again in a moment.", { name: p.name });
      }
      this.busy = "";
      this.render();
    },

    remove(id) {
      const a = this.all();
      delete a[id];
      this.save(a);
      this.notes[id] = "";
      this.render();
    },

    // Keeps the names and premium dates fresh, once a day; a key the provider turned down is noted
    async refresh() {
      const a = this.all();
      for (const id of Object.keys(a)) {
        if (!DEBRID_ACCOUNTS[id] || !this.usable(id) || Date.now() - (a[id].checked || 0) < 24 * 3600 * 1000) continue;
        try {
          const who = await this.check(id, a[id].key);
          const now = this.all();
          if (!now[id] || now[id].key !== a[id].key) continue;
          now[id] = who.ok ? { ...now[id], name: String(who.name || now[id].name || "").slice(0, 80), until: who.until || 0, checked: Date.now(), refused: false } : { ...now[id], refused: true, checked: Date.now() };
          this.save(now);
        } catch (_) { /* next time */ }
      }
    },

    status(id, acc, now = Date.now()) {
      const p = DEBRID_ACCOUNTS[id];
      if (!this.usable(id)) return t("Works in the Hank desktop, Android and iPhone apps");
      if (this.busy === id) return t("Checking with {name}…", { name: p.name });
      if (!acc) return t("Not added");
      if (acc.refused) return t("{name} no longer accepts this key: add it again", { name: p.name });
      const who = acc.name ? ` · ${acc.name}` : "";
      if (!acc.until) return t("Added") + who;
      if (acc.until < now) return t("Premium has ended") + who;
      const days = Math.ceil((acc.until - now) / 86400000);
      return (days === 1 ? t("Premium for 1 more day") : t("Premium for {n} more days", { n: days })) + who;
    },

    open() {
      ensureExtrasStyle();
      this.close();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => {
        e.stopPropagation();
        if (e.type === "keydown" && e.key === "Escape") this.close();
        if (e.type === "keydown" && e.key === "Enter" && e.target.matches("input[data-debrid]")) this.add(e.target.dataset.debrid, e.target.value);
      });
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-act]");
        if (e.target === el || b?.dataset.act === "close") return this.close();
        if (!b) return;
        if (b.dataset.act === "debrid-add") this.add(b.dataset.site, el.querySelector(`input[data-debrid="${b.dataset.site}"]`)?.value);
        if (b.dataset.act === "debrid-remove") this.remove(b.dataset.site);
      });
      document.body.append(el);
      this.el = el;
      this.render();
      this.refresh().then(() => this.render());
    },

    close() {
      this.el?.remove();
      this.el = null;
    },

    render() {
      if (!this.el) return;
      const a = this.all();
      const row = (id) => {
        const p = DEBRID_ACCOUNTS[id];
        const acc = a[id];
        const note = this.notes[id] ? `<p class="dxe-anime-error" role="alert">${esc(this.notes[id])}</p>` : "";
        const field = !this.usable(id) || this.busy === id ? "" : acc && !acc.refused
          ? `<button class="dxe-btn" data-act="debrid-remove" data-site="${id}">${esc(t("Remove"))}</button>`
          : `<input class="dxe-input" type="password" autocomplete="off" spellcheck="false" data-debrid="${id}" aria-label="${esc(t("{name} API key", { name: p.name }))}" placeholder="${esc(t("API key"))}"><button class="dxe-btn is-primary" data-act="debrid-add" data-site="${id}">${esc(t("Add"))}</button>`;
        const link = this.usable(id) && !acc ? ` · <a class="dxe-debrid-link" href="${p.page}" target="_blank" rel="noopener">${esc(t("Get your key"))}</a>` : "";
        return `<div class="dxe-anime-row"><b>${p.name}<small>${esc(this.status(id, acc))}${link}</small></b>${field}</div>${note}${p.caution ? `<p class="dxe-anime-note">${esc(p.caution())}</p>` : ""}`;
      };
      const sheet = this.el.querySelector(".dxe-sheet") || this.el.appendChild(Object.assign(document.createElement("div"), { className: "dxe-sheet" }));
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-label", t("Debrid accounts"));
      sheet.innerHTML = `
        <div class="dxe-head"><b>${esc(t("Debrid accounts"))}<small>${esc(t("Optional. Keys stay on this device: they aren't synced, and each goes only to its own service."))}</small></b><button class="dxe-btn" data-act="close">${esc(t("Close"))}</button></div>
        <div class="dxe-text">
          ${Object.keys(DEBRID_ACCOUNTS).map(row).join("")}
          <p class="dxe-anime-note">${esc(t("Your addons (Torrentio and others) keep their own debrid settings. These are for Hank's own debrid features, starting with caching progress."))}</p>
        </div>`;
    },
  };

