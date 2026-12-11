  // ---------------------------------------------------------------------------
  // Watch stats: real viewing time, counted while a video is actually playing
  // ---------------------------------------------------------------------------

  function dayKey(date) {
    const d = date || new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function hoursText(sec) {
    const s = Math.round(sec || 0);
    if (s < 60) return s ? "<1m" : "0m";
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
  }

