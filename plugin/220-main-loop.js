  // ---------------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------------

  let syncQueued = false;
  // ---------------------------------------------------------------------------
  // dx.bi's settings in a web browser. The apps have their own settings screens; in a browser they're
  // a section at the top of Settings, saved in this browser.
  // ---------------------------------------------------------------------------
  const webSettings = {
    on: !API && !IN_APP && !IN_TV,
    // what only the apps can do: hand a stream to mpv/VLC, convert video through a streaming server,
    // and switch the dx.bi look off (a browser has no other look to fall back to)
    HIDDEN: new Set(["externalPlayer", "convertVideo", "builtInTheme"]),
    SECRET: new Set(["tmdbKey", "mdblistKey"]),

    ensure() {
      if (!this.on || currentRoute() !== "settings") return;
      const list = document.querySelector('#app [class*="settings-content"] [class*="sections-container"]');
      if (!list || list.firstElementChild?.classList.contains("dxw-settings")) return;
      list.querySelector(":scope > .dxw-settings")?.remove();
      this.style();
      list.prepend(this.build());
    },

    style() {
      if (document.getElementById("dxw-settings-style")) return;
      const st = document.createElement("style");
      st.id = "dxw-settings-style";
      st.textContent = `
        .dxw-settings { padding: 0 0 2.5rem; margin: 0 0 2.5rem; border-bottom: 1px solid var(--dx-line, rgba(255,255,255,.08)); color: #fff; font-family: Inter, system-ui, sans-serif; }
        .dxw-head { display: flex; align-items: baseline; gap: .75rem; flex-wrap: wrap; margin: 0 0 .5rem; }
        .dxw-settings .dxw-head h2 { margin: 0; font: 400 2.4rem/1 "Bebas Neue", Inter, sans-serif !important; letter-spacing: .02em; color: var(--dx-accent, #e50914); }
        .dxw-head span { color: #8d8d96; font-size: .85rem; }
        .dxw-group { margin: 1.75rem 0 .5rem; font-size: .75rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #8d8d96; }
        .dxw-row { display: flex; align-items: center; justify-content: space-between; gap: 1.5rem; padding: .85rem 0; border-top: 1px solid var(--dx-line, rgba(255,255,255,.06)); }
        .dxw-group + .dxw-row { border-top: 0; }
        .dxw-text { min-width: 0; }
        .dxw-label { font-size: .95rem; font-weight: 600; }
        .dxw-desc { margin-top: .25rem; color: #9a9aa3; font-size: .82rem; line-height: 1.45; max-width: 38rem; }
        .dxw-switch { flex: none; position: relative; width: 2.75rem; height: 1.6rem; border: 0; border-radius: 1rem; background: rgba(255,255,255,.18); cursor: pointer; transition: background-color .2s; }
        .dxw-switch::after { content: ""; position: absolute; top: .2rem; left: .2rem; width: 1.2rem; height: 1.2rem; border-radius: 50%; background: #fff; transition: transform .2s cubic-bezier(.2,.8,.2,1); }
        .dxw-switch[aria-checked="true"] { background: var(--dx-accent, #e50914); }
        .dxw-switch[aria-checked="true"]::after { transform: translateX(1.15rem); }
        .dxw-select, .dxw-input { flex: none; max-width: 15rem; padding: .55rem .75rem; border: 1px solid rgba(255,255,255,.16); border-radius: .5rem; background: #18181d; color: #fff; font: 500 .9rem Inter, system-ui, sans-serif; }
        .dxw-select { width: 13rem; cursor: pointer; }
        .dxw-input { width: 15rem; }
        .dxw-switch:focus-visible, .dxw-select:focus-visible, .dxw-input:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        @media (max-width: 640px) {
          .dxw-row { flex-wrap: wrap; gap: .6rem; }
          .dxw-select, .dxw-input { max-width: 100%; width: 100%; }
        }`;
      document.head.append(st);
    },

    build() {
      const el = document.createElement("div");
      el.className = "dxw-settings";
      let group = "";
      let html = `<div class="dxw-head"><h2>HANK</h2><span>${esc(t("Saved in this browser"))}</span></div>`;
      html += `<div class="dxw-row"><div class="dxw-text"><div class="dxw-label">${esc(t("Guided setup"))}</div><div class="dxw-desc">${esc(t("The first-run steps again: who's watching, Home rows, debrid and the look."))}</div></div><button type="button" class="dxw-select dxw-setup">${esc(t("Start"))}</button></div>`;
      for (const o of SCHEMA) {
        // (Stremio Enhanced can do what a browser can't: there every option is shown)
        if (o.tvOnly || o.phoneOnly || (!API && this.HIDDEN.has(o.key)) || (o.key === "profileSync" && !SYNC_ENDPOINT)) continue;
        if (o.group !== group) { group = o.group; html += `<h3 class="dxw-group">${esc(group)}</h3>`; }
        const v = settings[o.key];
        const id = `dxw-${o.key}`;
        let control;
        if (o.type === "toggle") control = `<button type="button" class="dxw-switch" role="switch" id="${id}" data-key="${o.key}" aria-checked="${v ? "true" : "false"}"></button>`;
        else if (o.type === "select") control = `<select class="dxw-select" id="${id}" data-key="${o.key}">${(o.options || []).map((x) => `<option value="${esc(x.value)}"${String(x.value) === String(v) ? " selected" : ""}>${esc(x.label)}</option>`).join("")}</select>`;
        else control = `<input class="dxw-input" id="${id}" data-key="${o.key}" type="${this.SECRET.has(o.key) ? "password" : "text"}" autocomplete="off" spellcheck="false" value="${esc(v || "")}">`;
        html += `<div class="dxw-row"><label class="dxw-text" for="${id}"><div class="dxw-label">${esc(o.label)}</div>${o.description ? `<div class="dxw-desc">${esc(o.description)}</div>` : ""}</label>${control}</div>`;
      }
      el.innerHTML = html;
      el.addEventListener("click", (e) => {
        if (e.target.closest(".dxw-setup")) return guidedSetup.open();
        const sw = e.target.closest(".dxw-switch");
        if (!sw) return;
        const next = sw.getAttribute("aria-checked") !== "true";
        sw.setAttribute("aria-checked", String(next));
        this.set(sw.dataset.key, next);
      });
      el.addEventListener("change", (e) => {
        const c = e.target.closest(".dxw-select, .dxw-input");
        if (c) this.set(c.dataset.key, c.classList.contains("dxw-input") ? c.value.trim() : c.value);
      });
      return el;
    },

    set(key, value) {
      settingsSaved({ ...settings, [key]: value });
      // Stremio Enhanced keeps the settings itself (turning viewer sync on is saved once it's confirmed)
      if (API && !IN_TV && !(key === "profileSync" && value === true)) API.saveSetting(key, value).catch((err) => log("setting not saved", err));
    },
  };

