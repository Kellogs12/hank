  // ---------------------------------------------------------------------------
  // Carousels (arrows + page dots)
  // ---------------------------------------------------------------------------

  function carouselRows() {
    return document.querySelectorAll('[class*="board-content-"]:not([class*="board-content-container"]) [class*="meta-row-container"], [class*="search-content"] [class*="meta-row-container"]');
  }

  function enhanceRow(row) {
    const track = row.querySelector(':scope > [class*="meta-items-container"]');
    if (!track) return;
    if (!row.querySelector(":scope > .dx-arrow")) {
      const prev = document.createElement("button");
      prev.className = "dx-arrow dx-arrow-prev is-hidden";
      prev.setAttribute("aria-label", t("Previous"));
      prev.innerHTML = ICONS.chevronLeft;
      const next = document.createElement("button");
      next.className = "dx-arrow dx-arrow-next";
      next.setAttribute("aria-label", t("Next"));
      next.innerHTML = ICONS.chevronRight;
      const pages = document.createElement("div");
      pages.className = "dx-row-pages";
      // the keyboard and remote move through the titles themselves (paging as they go)
      prev.tabIndex = next.tabIndex = -1;
      prev.addEventListener("click", () => page(row, -1));
      next.addEventListener("click", () => page(row, 1));
      row.append(prev, next, pages);
    }
  }

  // Only the row under the mouse is measured: arrows and page dots only show on hover, and measuring
  // makes the browser lay out the whole page. Every row on every sync was most of a TV's main loop,
  // and a TV has no mouse. (Way of working from Nathflix, by Lavagnou.)
  const rowMeasures = new WeakMap();
  let hoverRow = null;
  function updateAllArrows(force) {
    const rows = [...carouselRows()];
    rows.forEach(enhanceRow);
    if (!hoverRow || !hoverRow.isConnected || !rows.includes(hoverRow)) return;
    const track = hoverRow.querySelector(':scope > [class*="meta-items-container"]');
    const last = track && rowMeasures.get(track);
    if (!track || (force !== true && last && last.count === track.childElementCount && Date.now() - last.at <= 3000)) return;
    measureHover();
  }

  function measureHover() {
    const track = hoverRow.querySelector(':scope > [class*="meta-items-container"]');
    applyArrows(hoverRow, measureRow(hoverRow));
    if (track) rowMeasures.set(track, { count: track.childElementCount, at: Date.now() });
  }

  // The mouse comes onto a row: its arrows and dots are right before they show (same event)
  function arrowsHover(e) {
    const row = e.target.closest && e.target.closest('[class*="meta-row-container"]');
    if (row === hoverRow) return;
    hoverRow = row && row.querySelector(":scope > .dx-arrow") ? row : null;
    if (hoverRow) measureHover();
  }

  function page(row, dir) {
    const track = row.querySelector(':scope > [class*="meta-items-container"]');
    if (!track) return;
    const first = track.querySelector(':scope > [class*="meta-item"]');
    const step = first ? first.getBoundingClientRect().width : 200;
    const perPage = Math.max(1, Math.floor((track.clientWidth - 40) / step));
    track.scrollBy({ left: dir * perPage * step, behavior: "smooth" });
  }

  function measureRow(row) {
    const track = row && row.querySelector(':scope > [class*="meta-items-container"]');
    if (!track) return null;
    return { scrollWidth: track.scrollWidth, clientWidth: track.clientWidth, scrollLeft: track.scrollLeft, top: track.offsetTop, height: track.offsetHeight };
  }

  function updateArrows(row) {
    applyArrows(row, measureRow(row));
  }

  function applyArrows(row, m) {
    if (!m) return;
    const prev = row.querySelector(":scope > .dx-arrow-prev");
    const next = row.querySelector(":scope > .dx-arrow-next");
    const pages = row.querySelector(":scope > .dx-row-pages");
    if (!prev || !next || !pages) return;
    const max = m.scrollWidth - m.clientWidth;
    prev.classList.toggle("is-hidden", m.scrollLeft <= 4);
    next.classList.toggle("is-hidden", m.scrollLeft >= max - 4);
    // Arrows cover the cards exactly, whatever the row height (written only when it changes)
    const top = m.top + "px";
    const height = m.height + "px";
    for (const a of [prev, next]) {
      if (a.style.top !== top) a.style.top = top;
      if (a.style.height !== height) a.style.height = height;
      if (a.style.bottom !== "auto") a.style.bottom = "auto";
    }
    const count = max > 4 ? Math.ceil(m.scrollWidth / m.clientWidth) : 0;
    if (pages.childElementCount !== count) pages.innerHTML = "<span></span>".repeat(count);
    if (count) {
      const activePage = Math.round((m.scrollLeft / max) * (count - 1));
      [...pages.children].forEach((s, i) => s.classList.toggle("is-active", i === activePage));
    }
  }

