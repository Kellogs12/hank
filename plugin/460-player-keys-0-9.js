  // ---------------------------------------------------------------------------
  // Player keys: 0–9 jump through the video, ? shows every shortcut
  // ---------------------------------------------------------------------------

  const SHORTCUTS = [
    ["Player", [
      ["Space", "Play / pause"],
      ["← / →", "Back / forward"],
      ["Shift + ← / →", "Back / forward (short)"],
      ["↑ / ↓", "Volume"],
      ["M", "Mute"],
      ["0 – 9", "Jump to 0% – 90%", true],
      ["Shift + N", "Next episode"],
      ["F", "Fullscreen"],
      ["C", "Subtitles on / off"],
      ["S", "Subtitles menu"],
      ["A", "Audio menu"],
      ["- / =", "Subtitle size"],
      ["G / H", "Subtitle delay"],
      ["[ / ]", "Speed"],
      ["R", "Speed menu"],
      ["I", "Info"],
      ["D", "Stream stats", true],
      ["V", "Video scale"],
      ["Enter", "Step into the controls (Esc steps out)", true],
      ["Esc", "Leave the player"],
    ]],
    ["Everywhere", [
      ["← ↑ → ↓", "Move around (titles preview as you land on them)", true],
      ["↓ on a preview", "Its buttons: play, My List, trailer", true],
      ["Enter", "Open / press"],
      ["1 – 6", "Switch tabs"],
      ["0", "Search"],
      ["Backspace", "Go back"],
      ["Ctrl + − / + / 0", "Zoom"],
      ["Ctrl + /", "Stremio's shortcut list"],
      ["?", "This list", true],
    ]],
  ];

  const keys = {
    el: null,

    onKey: (e) => keys.handle(e),

    typing(e) {
      const t = e.target;
      return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    },

    handle(e) {
      if (!settings.playerKeys || e.defaultPrevented || this.typing(e)) return;
      if (this.el && e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.close();
        return;
      }
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (this.el) this.close();
        else this.open();
        return;
      }
      if (currentRoute() !== "player" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !/^Digit\d$|^Numpad\d$/.test(e.code)) return;
      const v = document.querySelector('[class*="player-container"] video');
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      // Stremio would switch tab on 1–6 and open search on 0: in the player, numbers seek instead
      e.preventDefault();
      e.stopImmediatePropagation();
      const n = parseInt(e.code.slice(-1), 10);
      v.currentTime = (v.duration * n) / 10;
      playerToast(`${n * 10}% · ${formatClock(v.currentTime)}`);
    },

    open() {
      ensureExtrasStyle();
      const el = document.createElement("div");
      el.className = "dxe-modal";
      el.innerHTML = `
        <div class="dxe-sheet is-keys" role="dialog" aria-label="${esc(t("Keyboard shortcuts"))}">
          <div class="dxe-head"><b>${esc(t("Keyboard shortcuts"))}<small>${esc(t("Press ? any time to open this list"))}</small></b><button class="dxe-btn" data-act="close">${esc(t("Close"))}</button></div>
          <div class="dxe-keys">${SHORTCUTS.map(([group, rows]) => `
            <div class="dxe-section"><div class="dxe-label">${esc(t(group))}</div>
              ${rows.map(([k, label, dx]) => `<div class="dxe-key"><span>${esc(t(label))}${dx ? '<em>Hank</em>' : ""}</span><kbd>${esc(t(k))}</kbd></div>`).join("")}
            </div>`).join("")}
          </div>
        </div>`;
      el.addEventListener("click", (e) => {
        if (e.target === el || e.target.closest("[data-act=close]")) this.close();
      });
      document.body.append(el);
      this.el = el;
    },

    close() {
      if (this.el) this.el.remove();
      this.el = null;
    },
  };

