  // ---------------------------------------------------------------------------
  // Remind me: a library show's new episodes, said the moment they're out, as a notification on
  // desktop and web (in the app on a TV). Each viewer's own, on this device, checked while Hank is open
  // (the phones also schedule them with the OS; the desktop app can stay in the tray).
  // ---------------------------------------------------------------------------
  const reminders = {
    version: 0,
    timer: null,
    told: new Set(), // "show|season|episode" already said here, this session

    key: (viewer = viewers.current().id) => `dxbi.reminders:${viewer}`,
    load(viewer) {
      try { const v = JSON.parse(localStorage.getItem(this.key(viewer)) || "{}"); return v && typeof v === "object" ? v : {}; } catch (_) { return {}; }
    },
    save(all) {
      try { localStorage.setItem(this.key(), JSON.stringify(all)); } catch (_) { /* full: not kept */ }
      this.version++;
    },
    has(id) {
      return !!this.load()[id];
    },

    // On: from now, so an episode that came out before the press isn't said
    toggle(id, name) {
      const all = this.load();
      if (all[id]) delete all[id];
      else {
        all[id] = { name: String(name || "").slice(0, 120), since: Date.now() };
        // (a browser asks once, and only after a press; the desktop app and TVs don't ask)
        if (!IN_TV && typeof Notification !== "undefined" && Notification.permission === "default") Promise.resolve(Notification.requestPermission()).catch(() => {});
      }
      this.save(all);
    },

    // Episodes out since each reminder last said one: the newest per show is said, at most a day late
    due(all, index, now = Date.now()) {
      const out = [];
      for (const [id, r] of Object.entries(all)) {
        const e = index.get(id);
        const eps = ((e && (e.all || e.upcoming)) || []).filter((ep) => ep.t <= now && ep.t > (r.since || 0) && now - ep.t < 86400000);
        if (!eps.length) continue;
        const ep = eps.reduce((a, b) => (b.t > a.t ? b : a));
        out.push({ id, name: (e && e.name) || r.name || t("A show"), ep, count: eps.length });
      }
      return out;
    },

    check() {
      if (!this.timer) this.timer = setInterval(() => this.check(), 60000);
      const all = this.load();
      if (!Object.keys(all).length) return;
      episodes.refresh(true); // (reminders keep working with the New episodes and Airing row settings off)
      const due = this.due(all, episodes.index);
      if (!due.length) return;
      for (const d of due) {
        all[d.id] = { ...all[d.id], since: d.ep.t };
        const k = `${d.id}|${d.ep.s}|${d.ep.e}`;
        if (this.told.has(k)) continue;
        this.told.add(k);
        this.notify(d);
      }
      this.save(all);
    },

    words(d) {
      const episode = `S${d.ep.s} · E${d.ep.e}${d.ep.n && !/^episode\s*\d+$/i.test(d.ep.n) ? ` · ${d.ep.n}` : ""}`;
      return {
        title: t(d.count > 1 ? "{name}: new episodes" : "{name}: new episode", { name: d.name }),
        body: d.count > 1 ? t("{episode} is out now (+{n} more)", { episode, n: d.count - 1 }) : t("{episode} is out now", { episode }),
      };
    },

    // The reminded shows' episodes still to come, for the phones to hand to the OS so they're said
    // with Hank closed: [{ id, t, title, body }], soonest first (episodes out together are one)
    upcoming(index, now = Date.now(), within = 14 * 86400000) {
      const at = new Map();
      for (const [id, r] of Object.entries(this.load())) {
        const e = index.get(id);
        for (const ep of ((e && (e.all || e.upcoming)) || [])) {
          if (!(ep.t > now && ep.t - now <= within && ep.t > (r.since || 0))) continue;
          const k = `${id}|${ep.t}`;
          const had = at.get(k);
          if (had) { had.count++; if (ep.s < had.ep.s || (ep.s === had.ep.s && ep.e < had.ep.e)) had.ep = ep; } else at.set(k, { id, name: (e && e.name) || r.name || t("A show"), ep, count: 1 });
        }
      }
      return [...at.values()].sort((a, b) => a.ep.t - b.ep.t).slice(0, 50).map((d) => ({ id: d.id, t: d.ep.t, ...this.words(d) }));
    },

    notify(d) {
      const { title, body } = this.words(d);
      const open = () => navigate(`/detail/series/${encodeURIComponent(d.id)}`);
      if (IN_TV) {
        if (window.__dxbiTv && window.__dxbiTv.toast) window.__dxbiTv.toast(`${title}. ${body}`);
        return;
      }
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          const n = new Notification(title, { body, tag: `hank-${d.id}-${d.ep.s}-${d.ep.e}` });
          n.onclick = () => { window.focus(); open(); n.close(); };
          return;
        } catch (_) { /* (a browser that only notifies from a service worker): said on the page instead */ }
      }
      ensureExtrasStyle();
      document.querySelectorAll(".dxe-toast.dxe-remind").forEach((x) => x.remove());
      const el = document.createElement("div");
      el.className = "dxe-toast dxe-remind";
      el.setAttribute("role", "status");
      el.innerHTML = `<span><b>${esc(title)}</b> ${esc(body)}</span><button>${esc(t("Open"))}</button>`;
      el.querySelector("button").addEventListener("click", () => { el.remove(); open(); });
      document.body.append(el);
      setTimeout(() => el.remove(), 15000);
    },
  };

