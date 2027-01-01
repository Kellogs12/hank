  // ---------------------------------------------------------------------------
  // About Hank: its version, what it is and isn't, and the terms, privacy policy, licence and source.
  // (The phone apps have their own page with the same text: AboutScreen.kt, AboutView.swift)
  // ---------------------------------------------------------------------------
  const about = {
    version: PLUGIN_VERSION,
    REPO: "https://github.com/Kellogs12/hank",
    links: () => [
      [t("Terms of use"), "/blob/main/TERMS.md"],
      [t("Privacy"), "/blob/main/PRIVACY.md"],
      [t("Licence"), "/blob/main/LICENSE"],
      [t("Parts by others"), "/blob/main/NOTICE.md"],
      [t("Source code"), ""],
    ].map(([name, path]) => [name, about.REPO + path]),
    text: () => [
      t("Hank is a way to browse and play in Stremio. It hosts and links to no films, shows or streams: they come from the addons you install, and you're responsible for those."),
      t("Hank isn't affiliated with Stremio, Netflix, dx.bi or any service it works with."),
      "This product uses the TMDB API but is not endorsed or certified by TMDB.", // (TMDB's own wording)
      t("Free software under the GNU General Public License, version 3 or later, with no warranty. You can share and change it under the same licence.") + " " + t("Based on {name}.", { name: "dx.bi, Copyright (C) 2026 dx.bi" }),
    ],

    open() {
      if (window.__dxbiTv && window.__dxbiTv.about) return window.__dxbiTv.about();
      ensureExtrasStyle();
      document.querySelectorAll(".dxe-about").forEach((n) => n.remove());
      const el = document.createElement("div");
      el.className = "dxe-modal dxe-about";
      el.innerHTML = `
        <div class="dxe-sheet" role="dialog" aria-label="${esc(t("About Hank"))}">
          <div class="dxe-head"><b>${esc(t("About Hank"))}<small>${esc(t("Version {version}", { version: PLUGIN_VERSION }))}</small></b><button class="dxe-btn" data-act="close">${esc(t("Close"))}</button></div>
          <div class="dxe-section">${this.text().map((p) => `<p>${esc(p)}</p>`).join("")}</div>
          <div class="dxe-foot">${this.links().map(([name, url]) => `<a class="dxe-btn" href="${esc(url)}" target="_blank" rel="noreferrer">${esc(name)}</a>`).join("")}</div>
        </div>`;
      const close = () => el.remove();
      el.addEventListener("click", (e) => { if (e.target === el || e.target.closest("[data-act=close]")) close(); });
      el.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
      document.body.append(el);
    },
  };
