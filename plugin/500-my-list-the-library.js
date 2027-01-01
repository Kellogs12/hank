  // ---------------------------------------------------------------------------
  // My List: the library as Home rows, under Continue Watching. Built from Stremio's own class names
  // so it looks, scrolls, previews and takes the remote like any other row.
  // ---------------------------------------------------------------------------
  const myList = {
    els: [],
    built: null,
    MAX: 40,

    ensure() {
      const content = document.querySelector('[class*="board-content-"]:not([class*="board-content-container"])');
      if (settings.myList === "off" || !content || currentRoute() !== "board") {
        if (settings.myList === "off") this.remove();
        return;
      }
      const sig = `${settings.myList}|${viewers.current().id}|${localStorage.getItem("library_recent")}`;
      if (sig !== this.built || this.els.some((el) => el.parentElement !== content)) {
        const looks = this.looks();
        if (!looks) return; // no row of Stremio's to copy from yet: the next pass will
        this.remove();
        this.built = sig;
        this.els = this.groups().map((g) => this.row(g, looks));
      }
      const cw = content.querySelector(':scope > [class*="continue-watching-row"]');
      const after = cw || content.querySelector(":scope > .dxe-airing") || content.querySelector(":scope > .dx-hero");
      let at = after;
      for (const el of this.els) {
        if (at ? at.nextElementSibling !== el : content.firstElementChild !== el) {
          if (at) at.after(el);
          else content.prepend(el);
        }
        at = el;
      }
    },

    groups() {
      const items = stremioLibrary()
        .filter((i) => !i.removed && !i.temp && (i.type === "movie" || i.type === "series"))
        .sort((a, b) => Date.parse(b._mtime || 0) - Date.parse(a._mtime || 0));
      const groups = settings.myList === "split"
        ? [[t("My Films"), items.filter((i) => i.type === "movie")], [t("My Shows"), items.filter((i) => i.type === "series")]]
        : [[t("My List"), items]];
      return groups.filter(([, list]) => list.length).map(([name, list]) => [name, list.slice(0, this.MAX)]);
    },

    // The class names of a row and a poster card (Stremio's change with every build)
    looks() {
      const link = document.querySelector('[class*="board-row-poster"]:not(.dxe-mylist) [class*="meta-item-container"] > a[class*="meta-item-link"]');
      const card = link && link.parentElement;
      const row = card && card.closest('[class*="meta-row-container"]');
      if (!row) return null;
      const name = (el) => (el ? el.className : "");
      return {
        row: name(row).replace(/\bdx-\S+/g, ""), // (without Top 10's numbers)
        head: name(row.querySelector('[class*="header-container"]')),
        titles: name(row.querySelector('[class*="title-container"]')),
        title: name(row.querySelector('[class*="title-container"] > [class*="title-"]')),
        all: name(row.querySelector('[class*="see-all-container"]')),
        allLabel: name(row.querySelector('[class*="see-all-container"] [class*="label-"]')),
        track: name(row.querySelector('[class*="meta-items-container"]')),
        card: name(card).replace(/\bdx-\S+/g, ""),
        link: name(link),
        poster: name(link.querySelector('[class*="poster-container"]')),
        layer: name(link.querySelector('[class*="poster-image-layer"]')),
        image: name(link.querySelector('img[class*="poster-image"]')),
        bar: name(link.querySelector('[class*="title-bar-container"]')),
        label: name(link.querySelector('[class*="title-label"]')),
      };
    },

    row([name, list], c) {
      const el = document.createElement("div");
      el.className = `${c.row} dxe-mylist`;
      el.innerHTML = `
        <div class="${esc(c.head)}">
          <div class="${esc(c.titles)}"><div class="${esc(c.title)}" title="${esc(name)}">${esc(name)}</div></div>
          <a tabindex="-1" title="${esc(t("See All"))}" class="${esc(c.all)}" href="#/library"><div class="${esc(c.allLabel)}">${esc(t("See All"))}</div>${ICONS.chevronRight}</a>
        </div>
        <div class="${esc(c.track)}">${list.map((i) => {
          const poster = i.poster || (/^tt/.test(i._id) ? `https://images.metahub.space/poster/small/${i._id}/img` : "");
          const id = encodeURIComponent(i._id);
          return `<div class="${esc(c.card)}"><a tabindex="0" title="${esc(i.name)}" class="${esc(c.link)}" href="#/detail/${esc(i.type)}/${id}${i.type === "series" ? "" : `/${id}`}">
            <div class="${esc(c.poster)}"><div class="${esc(c.layer)}"><img class="${esc(c.image)}" src="${esc(poster)}" alt=" " loading="lazy"></div></div>
            <div class="${esc(c.bar)}"><div class="${esc(c.label)}">${esc(i.name)}</div></div>
          </a></div>`;
        }).join("")}</div>`;
      return el;
    },

    remove() {
      this.els.forEach((el) => el.remove());
      this.els = [];
      this.built = null;
    },
  };

