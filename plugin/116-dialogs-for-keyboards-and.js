  // ---------------------------------------------------------------------------
  // Hank's dialogs, for a keyboard or a screen reader: each has a name, takes the focus when it
  // opens, keeps Tab inside, and gives the focus back when it closes. (On a TV the remote's own
  // code does the moving: see highlight.)
  // ---------------------------------------------------------------------------
  const dialogs = {
    ROOT: ".dxe-modal, .dxe-report, .dxe-who, .dxtv-modal",
    CONTROLS: 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    outside: null, // what had the focus before the dialog
    observer: null,

    start() {
      document.addEventListener("focusin", dialogs.onFocus, true);
      window.addEventListener("keydown", dialogs.onKey, true);
      this.observer = new MutationObserver((records) => {
        for (const r of records) {
          for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches(this.ROOT)) this.opened(n);
          for (const n of r.removedNodes) if (n.nodeType === 1 && n.matches(this.ROOT)) this.closed();
        }
      });
      this.observer.observe(document.body, { childList: true });
    },

    stop() {
      if (this.observer) this.observer.disconnect();
      document.removeEventListener("focusin", dialogs.onFocus, true);
      window.removeEventListener("keydown", dialogs.onKey, true);
    },

    top() {
      return [...document.querySelectorAll(this.ROOT)].pop() || null;
    },

    onFocus: (e) => { if (!e.target.closest(dialogs.ROOT)) dialogs.outside = e.target; },

    opened(root) {
      const box = root.querySelector('[role="dialog"]') || root;
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      const heading = box.querySelector("h1, h2");
      if (!box.hasAttribute("aria-label") && heading) box.setAttribute("aria-label", heading.textContent.trim());
      if (IN_TV) return;
      // (most put the focus on their first field themselves)
      setTimeout(() => {
        if (!root.isConnected || root.contains(document.activeElement)) return;
        box.tabIndex = -1;
        box.style.outline = "none";
        box.focus({ preventScroll: true });
      }, 60);
    },

    closed() {
      const lost = !document.activeElement || document.activeElement === document.body;
      if (!IN_TV && lost && !this.top() && this.outside && this.outside.isConnected) this.outside.focus({ preventScroll: true });
    },

    onKey: (e) => {
      const root = e.key === "Tab" && dialogs.top();
      if (!root) return;
      const all = [...root.querySelectorAll(dialogs.CONTROLS)].filter((n) => n.getClientRects().length);
      const at = all.indexOf(document.activeElement);
      const inside = root.contains(document.activeElement);
      const last = all.length - 1;
      if (inside && (e.shiftKey ? at > 0 : at < last && (at >= 0 || last >= 0))) return;
      e.preventDefault();
      if (last >= 0) all[e.shiftKey ? last : 0].focus();
    },
  };
