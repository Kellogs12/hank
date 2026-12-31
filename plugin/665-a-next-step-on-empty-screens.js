  // ---------------------------------------------------------------------------
  // Empty and failed screens say what happened and offer a next step. Stremio left a search with no
  // results blank, and showed its own error codes ("EmptyContent", "Env: Failed to fetch") with
  // nothing to press, which on a TV left the remote with nowhere to go.
  // ---------------------------------------------------------------------------
  const nextStep = {
    ACTIONS: {
      again: ["Try again", () => nextStep.again()],
      search: ["Search again", () => {
        const box = [...document.querySelectorAll('#app input[class*="search-input"]')].find((n) => n.checkVisibility());
        if (box) { box.focus(); box.select(); }
      }],
      whole: ["Show everything", () => { location.hash = location.hash.split("?")[0]; }],
      discover: ["Browse Discover", () => { location.hash = "#/discover"; }],
      back: ["Go back", () => history.back()],
    },

    // Stremio asks its addons again only when the page is opened again (without adding a step to Back)
    again() {
      const here = location.hash;
      if (currentRoute() === "board") { location.reload(); return; }
      location.replace("#/");
      setTimeout(() => { if (currentRoute() === "board") location.replace(here); }, 150);
    },

    // What Stremio says about each row: "loading", "failed" (nobody answered), "empty" or "full"
    rowsSay(state) {
      const says = (state && state.catalogs || []).flat().map((c) => {
        const content = c && c.content;
        if (!content || content.type === "Loading") return "loading";
        if (content.type === "Err") return /EmptyContent/.test(JSON.stringify(content.content)) ? "empty" : "failed";
        return Array.isArray(content.content) && content.content.length ? "full" : "empty";
      });
      if (says.includes("full")) return "full";
      if (says.includes("loading")) return "loading";
      return says.length && says.every((x) => x === "failed") ? "failed" : "empty";
    },

    // → { after or into (where it goes), key, text, note, actions } for the screen showing, or null
    async find() {
      // (Stremio's message is hidden once this has taken its place: it still counts)
      const shown = (q) => [...document.querySelectorAll(q)].find((n) => n.checkVisibility() || (n.nextElementSibling && n.nextElementSibling.matches(".dx-next") && n.nextElementSibling.checkVisibility())) || null;
      const offline = t("Check your internet connection, then try again.");
      const route = currentRoute();
      if (route === "search" || route === "board") {
        const query = new URLSearchParams(location.hash.split("?")[1] || "").get("search");
        const into = shown(route === "search" ? '#app [class*="search-content"]' : '#app [class*="board-content-"]:not([class*="board-content-container"])');
        if (!into || (route === "search" && !query) || [...into.querySelectorAll('[class*="meta-item-container"]')].some((n) => n.checkVisibility())) return null;
        const says = this.rowsSay(await core().getState(route).catch(() => null));
        if (says === "failed") return { into, text: t("Your addons didn't answer."), note: offline, actions: ["again"] };
        if (says !== "empty" || route === "board") return null;
        return { into, text: t("Nothing found for \"{query}\".", { query }), note: t("Check the spelling, or try fewer words."), actions: ["search", "discover"] };
      }
      if (route === "discover") {
        const after = shown('#app [class*="discover-content"] [class*="message-container"]');
        if (!after) return null;
        const said = after.textContent;
        const narrowed = location.hash.includes("?");
        if (/EmptyContent/.test(said)) return { after, text: t("This catalog has nothing for that choice."), actions: narrowed ? ["whole", "discover"] : ["discover"] };
        if (/^\s*(Env|Serde|UnexpectedResponse|Other)\b/.test(said)) return { after, text: t("This addon isn't answering."), note: offline, actions: ["again", "discover"] };
        return null;
      }
      if (route === "detail") {
        const after = shown('#app [class*="details-"] [class*="content-"] [class*="message-"]:not(section *), #app [class*="metadetails-container"] [class*="meta-message-container"]');
        if (after) return { after, text: t("Couldn't load this title."), note: offline, actions: ["again", "back"] };
        // (Stremio's own Install addons is there already)
        const none = shown('#app section[class*="streams-"] [class*="message-"] [class*="install-button-"]');
        return none && { after: none, actions: ["again"] };
      }
      if (route === "library") {
        const filtered = shown("#app .dxl-empty");
        if (filtered) return { after: filtered, actions: ["whole", "discover"] };
        const after = shown('#app [class*="library-container"] [class*="message-container"]');
        return after && !after.querySelector('a[href], [class*="button"]') ? { after, actions: ["discover"] } : null;
      }
      return null;
    },

    async ensure() {
      const hash = location.hash;
      const found = await this.find();
      if (location.hash !== hash) return; // moved on meanwhile: the next sync looks again
      const old = [...document.querySelectorAll(".dx-next")];
      const key = found && JSON.stringify([hash, found.text, found.actions]);
      const place = found && (found.into || found.after.parentElement);
      const kept = found && old.find((n) => n.dataset.key === key && n.parentElement === place);
      for (const n of old) if (n !== kept) n.remove();
      if (!found || kept) return;
      const el = document.createElement("div");
      el.className = "dx-next";
      el.dataset.key = key;
      if (found.text) el.dataset.instead = "";
      el.setAttribute("role", "status");
      el.innerHTML = `${found.text ? `<b>${esc(found.text)}</b>` : ""}${found.note ? `<p>${esc(found.note)}</p>` : ""}<div>${found.actions.map((a, i) => `<button type="button" class="dxe-btn${i ? "" : " is-primary"}" data-next="${a}">${esc(t(this.ACTIONS[a][0]))}</button>`).join("")}</div>`;
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-next]");
        if (b) this.ACTIONS[b.dataset.next][1]();
      });
      ensureExtrasStyle();
      if (found.into) found.into.prepend(el);
      else found.after.after(el);
    },
  };

