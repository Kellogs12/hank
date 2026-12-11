  // ---------------------------------------------------------------------------
  // Theme: built-in copy, and fix theme links on every OS
  // ---------------------------------------------------------------------------

  // Stremio Enhanced's Apply button sets the stylesheet href to a bare path ("/home/…/x.theme.css",
  // or "C:\Users\…\x.theme.css" on Windows), which resolves against web.stremio.com (or isn't a URL
  // at all), so a newly applied theme only showed after a restart. Point it at the file instead.
  function fileUrl(path) {
    const p = path.replace(/\\/g, "/");
    if (/^[A-Za-z]:\//.test(p)) return "file:///" + encodeURI(p).replace(/#/g, "%23");
    if (p.startsWith("//")) return "file:" + encodeURI(p).replace(/#/g, "%23");
    if (p.startsWith("/")) return "file://" + encodeURI(p).replace(/#/g, "%23");
    return null;
  }
  function fixThemeLink() {
    const link = document.getElementById("activeTheme");
    const raw = link && link.getAttribute("href");
    const url = raw && !/^[a-z][a-z0-9+.-]+:\/\//i.test(raw) && fileUrl(raw);
    if (url) link.setAttribute("href", url);
  }
  const themeLinkWatch = new MutationObserver(() => {
    fixThemeLink();
    builtInTheme.ensure();
  });

