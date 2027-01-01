  // ---------------------------------------------------------------------------
  // Report a problem: what dx.bi knows about this setup (version, device, settings, addons, library
  // counts, what each part is doing, recent errors) sent to dx.bi's developer in one press, with a
  // short code to mention in Discord. Never sent on its own. Links are cut to the site's name (debrid
  // and addon links can carry keys), e-mail addresses removed, and keys only say whether they're set.
  // ---------------------------------------------------------------------------

  // Reports go to dx.bi's relay (tools/report-relay, a Cloudflare Worker), which checks them and posts
  // them to a private Discord channel. The channel's webhook is the relay's secret, not in this code.
  // Hank's own report relay (tools/report-relay); empty turns Report a problem off
  const REPORT_ENDPOINT = "https://hank-reports.keeganlabutte77.workers.dev/report";

  function redact(text) {
    let out = String(text == null ? "" : text);
    // Debrid keys aren't all hex: the ones saved here are taken out wherever they turn up
    try { for (const k of debridAccounts.keys()) out = out.split(k).join("[key]"); } catch (_) { /* not set up yet */ }
    return out
      .replace(/\b(?:https?|wss?|stremio|magnet):\/\/[^\s"'<>)]*/gi, (u) => {
        try { return new URL(u.replace(/^stremio:/i, "https:")).host + "/…"; } catch (_) { return "[link]"; }
      })
      .replace(/magnet:\?[^\s"'<>)]*/gi, "[magnet]")
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
      .replace(/\b[0-9a-f]{32,}\b/gi, (h) => (h.length === 40 ? h : "[key]")); // (40: torrent hashes stay)
  }

  const report = {
    sentAt: 0,

    where() {
      // (the report relay knows these three: a phone's report says it's a phone in its device details)
      if (IN_TV) return "Hank TV";
      if (IN_APP) return "Hank app";
      return "Stremio Enhanced plugin";
    },

    async collect() {
      const out = {
        code: Math.random().toString(36).slice(2, 8).toUpperCase(),
        time: new Date().toISOString(),
        dxbi: PLUGIN_VERSION,
        where: this.where(),
        userAgent: navigator.userAgent,
        platform: navigator.userAgentData?.platform || navigator.platform || "",
        language: navigator.language,
        screen: `${screen.width}x${screen.height} @${window.devicePixelRatio || 1}, window ${innerWidth}x${innerHeight}`,
        route: currentRoute(),
        online: navigator.onLine,
      };
      const safe = async (name, fn) => {
        try { out[name] = await fn(); } catch (err) { out[name] = `unavailable: ${err && err.message}`; }
      };
      await safe("settings", () => {
        const copy = { ...settings };
        // (keys, the own sync server's address, which can carry a name or a key, and the Letterboxd name)
        for (const k of ["tmdbKey", "mdblistKey", "syncServer", "letterboxdUser"]) copy[k] = settings[k] && String(settings[k]).trim() ? "set" : "not set";
        return copy;
      });
      await safe("viewers", () => {
        const v = viewers.list();
        return {
          count: v.list.length,
          current: { kids: viewers.current().kids || 0, getsUnclaimed: viewers.current().id === viewerLibrary.base() },
          parentPin: parentPin.isSet(),
          hiddenTitles: restrict.hidden().length,
          sync: { on: cloudSync.on(), signedIn: !!cloudSync.auth(), minutesAgo: cloudSync.lastOk ? Math.round((Date.now() - cloudSync.lastOk) / 60000) : null, failures: cloudSync.failures, waiting: cloudSync.dirty.size, tooBig: [...cloudSync.tooBig], clockOffsetSeconds: Math.round(cloudSync.skew / 1000), titlesClaimed: Object.keys(viewerLibrary.owners()).length },
        };
      });
      const { getState } = core();
      await safe("account", async () => {
        const ctx = getState ? await getState("ctx") : null;
        const p = ctx && ctx.profile;
        return {
          signedIn: !!(p && p.auth),
          streamingServerUrl: p && p.settings && p.settings.streamingServerUrl ? redact(p.settings.streamingServerUrl) : null,
          playerType: p && p.settings && p.settings.playerType,
          addons: ((p && p.addons) || []).map((a) => ({
            name: a.manifest && a.manifest.name,
            id: a.manifest && a.manifest.id,
            version: a.manifest && a.manifest.version,
            host: (() => { try { return new URL(a.transportUrl).host; } catch (_) { return "?"; } })(),
            configured: (() => { try { return new URL(a.transportUrl).pathname.split("/").length > 2; } catch (_) { return false; } })(),
            catalogs: ((a.manifest && a.manifest.catalogs) || []).length,
            resources: ((a.manifest && a.manifest.resources) || []).map((r) => (typeof r === "string" ? r : r.name)),
          })),
        };
      });
      await safe("hevc", async () => {
        await convert.canDecodeHevc();
        let failedBefore = null;
        try { failedBefore = !!localStorage.getItem(HEVC_FAILED_KEY); } catch (_) { /* ignore */ }
        return { browserSays: convert.hevcBrowser, playedConvertedBefore: failedBefore, decodes: convert.hevc };
      });
      // The app's mpv player writes why a stream failed only to its own log (links and keys are
      // stripped by the app before the page sees it)
      if (window.__dxbiNativePlayer === "mpv" && window.StremioEnhancedAPI && typeof window.StremioEnhancedAPI.mpvLogTail === "function") {
        await safe("mpvLog", async () => String((await window.StremioEnhancedAPI.mpvLogTail()) || "").split("\n").filter(Boolean).map(redact));
      }
      await safe("streamingServer", async () => {
        const s = getState ? await getState("streaming_server") : null;
        return { state: s && s.settings && s.settings.type, version: s && s.settings && s.settings.content && s.settings.content.serverVersion };
      });
      await safe("library", () => {
        const items = stremioLibrary().filter((i) => !i.removed && !i.temp);
        const byKind = {};
        for (const i of items) {
          const prefix = (String(i._id).match(/^(tt|[a-z]+[:.])/i) || ["other"])[0];
          const key = `${i.type}:${prefix}`;
          byKind[key] = (byKind[key] || 0) + 1;
        }
        return { total: items.length, byTypeAndId: byKind };
      });
      await safe("episodes", () => ({
        showsIndexed: episodes.index.size,
        withDatedEpisodes: [...episodes.index.values()].filter((e) => e.all && e.all.length).length,
        failures: [...episodes.failures.entries()].slice(0, 30).map(([id, why]) => `${id}: ${why}`),
      }));
      if (currentRoute() === "calendar") {
        await safe("calendar", async () => {
          const st = getState ? await getState("calendar") : null;
          return {
            month: st && st.selected,
            stremioEpisodes: st ? (st.items || []).reduce((n, d) => n + (d.items || []).length, 0) : null,
            addedByDxbi: document.querySelectorAll(".dx-cal-item").length,
          };
        });
      }
      if (currentRoute() === "player") {
        await safe("player", async () => {
          const st = getState ? await getState("player") : null;
          const stream = st && st.selected && st.selected.stream;
          const video = document.querySelector('[class*="player-container"] video');
          return {
            kind: stream ? (stream.infoHash ? "torrent" : stream.url ? "url" : stream.externalUrl ? "external" : "?") : null,
            host: stream && stream.url ? redact(stream.url) : null,
            streamState: st && st.stream && st.stream.type,
            nativePlayer: window.__dxbiNativePlayer || (nativePlayer() ? "shell" : null),
            converted: convert.active() ? (convert.wasGuess() ? "up front" : "after a failure") : false,
            video: video ? { time: Math.round(video.currentTime), duration: Math.round(video.duration || 0), width: video.videoWidth, height: video.videoHeight, error: video.error && video.error.code, readyState: video.readyState } : null,
          };
        });
      }
      // dx.bi TV adds the device, its WebView and the torrent engine
      if (window.__dxbiTv && typeof window.__dxbiTv.deviceInfo === "function") await safe("tv", () => window.__dxbiTv.deviceInfo());
      await safe("memory", () => (performance.memory ? { usedMB: Math.round(performance.memory.usedJSHeapSize / 1048576), limitMB: Math.round(performance.memory.jsHeapSizeLimit / 1048576) } : null));
      out.recentErrors = recent.errors.map(redact);
      out.recentLog = recent.logs.map(redact);
      return out;
    },

    // Sends the report; resolves with its code, or throws with a message to show
    async send(description) {
      if (!REPORT_ENDPOINT) throw new Error(t("Reporting isn't set up in this version."));
      if (Date.now() - this.sentAt < 60000) throw new Error(t("A report was just sent: wait a minute before sending another."));
      // (reports saying only "h" or "." can't be matched to a problem)
      if (String(description || "").replace(/[^\p{L}\p{N}]/gu, "").length < 10) throw new Error(t("Say in a few words what went wrong and what you were doing, then send it."));
      const data = await this.collect();
      data.description = redact(String(description || "").slice(0, 1500));
      let body = JSON.stringify(data);
      // (the relay takes up to 256 KB: the log goes first if it's ever that long)
      if (body.length > 240000) { data.recentLog = data.recentLog.slice(-10); body = JSON.stringify(data); }
      const r = await fetch(REPORT_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(20000) });
      const answer = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(answer.error || t("Couldn't send the report ({status}).", { status: r.status }));
      this.sentAt = Date.now();
      return data.code;
    },

    // The desktop dialog (dx.bi TV draws its own, made for the remote)
    open() {
      // TV: its own dialog, made for the remote
      if (window.__dxbiTv && window.__dxbiTv.reportProblem) return window.__dxbiTv.reportProblem();
      ensureExtrasStyle();
      document.querySelectorAll(".dxe-report").forEach((n) => n.remove());
      const el = document.createElement("div");
      el.className = "dxe-report";
      for (const type of ["keydown", "keyup", "keypress"]) el.addEventListener(type, (e) => {
        e.stopPropagation();
        if (e.type === "keydown" && e.key === "Escape") el.remove();
      });
      el.innerHTML = `<div class="dxe-report-card" role="dialog" aria-label="${esc(t("Report a problem"))}">
        <h2>${esc(t("Report a problem"))}</h2>
        <p>${esc(t("Say what went wrong and what you were doing. Hank adds the details that help fix it: its version, your device, your settings, addon names, how many titles are in your library, and recent errors. No e-mail, passwords, keys or stream links are sent."))}</p>
        <textarea rows="5" maxlength="1500" aria-label="${esc(t("Report a problem"))}" placeholder="${esc(t("e.g. The calendar is empty, even though my library has shows that are airing"))}"></textarea>
        <div class="dxe-report-btns"><span class="dxe-report-status"></span><button class="dxe-btn" data-cancel>${esc(t("Cancel"))}</button><button class="dxe-btn is-primary" data-send>${esc(t("Send report"))}</button></div>
      </div>`;
      const status = el.querySelector(".dxe-report-status");
      el.addEventListener("click", async (e) => {
        if (e.target === el || e.target.closest("[data-cancel], [data-close]")) { el.remove(); return; }
        const send = e.target.closest("[data-send]");
        if (!send) return;
        send.disabled = true;
        status.textContent = t("Sending…");
        try {
          const code = await this.send(el.querySelector("textarea").value);
          // (the code goes in as a mark, so the sentence is translated whole and still escaped, then bolded)
          const thanks = esc(t("Thanks! Your report code is {code}. Post it in Hank's Discord (#bug-reports) so it can be matched to you.", { code: "\u0001" })).replace("\u0001", `<b class="dxe-report-code">${esc(code)}</b>`);
          el.querySelector(".dxe-report-card").innerHTML = `<h2>${esc(t("Report sent"))}</h2><p>${thanks}</p><div class="dxe-report-btns"><button class="dxe-btn is-primary" data-close>${esc(t("Done"))}</button></div>`;
        } catch (err) {
          status.textContent = err.message;
          send.disabled = false;
        }
      });
      document.body.append(el);
      el.querySelector("textarea").focus();
    },
  };

