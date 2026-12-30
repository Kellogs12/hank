// How long Hank's desktop app takes to start, to fill Home and to list a title's streams. Hidden, with
// its own empty data, against the live web.stremio.com. Build app/ first, then:
//   app/node_modules/.bin/electron tools/speed-test.cjs [a video link or file, to time playback too]
// Prints one line of milliseconds: window, hank, rows and art count from launch, the rest from the click.
// It measures, it doesn't judge: fails only when Home never fills. Run it a few times; the first is slowest.
const { app, BrowserWindow } = require("electron");
const { createReadStream, existsSync, mkdtempSync, mkdirSync, rmSync, statSync } = require("node:fs");
const { createServer } = require("node:http");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

const launched = Date.now() - performance.now();
const dist = join(__dirname, "..", "app", "dist");
const clip = process.argv.slice(1).find((a) => /^https?:/.test(a) || (existsSync(a) && resolve(a) !== __filename));
const data = process.env.DXBI_SPEED_DATA || mkdtempSync(join(tmpdir(), "hank-speed-"));
mkdirSync(join(data, "user"), { recursive: true });
process.env.DXBI_DATA_DIR = join(data, "dxbi");
process.env.DXBI_IMPORT = "fresh";
process.argv.push("--no-stremio-server");
app.setPath("userData", join(data, "user"));
// nothing outside [data] changes, and no window shows
app.setPath = () => {};
app.getAppPath = () => dist;
app.setAsDefaultProtocolClient = () => true;
app.setLoginItemSettings = () => {};
for (const m of ["show", "focus", "showInactive", "maximize"]) BrowserWindow.prototype[m] = function () {};
if (app.dock) app.dock.hide();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const times = {};
const done = (code) => {
  console.log(`SPEED ${process.platform} ${JSON.stringify(times)}`);
  if (!process.env.DXBI_SPEED_DATA) try { rmSync(data, { recursive: true, force: true }); } catch { /* still open on Windows */ }
  app.exit(code);
};
setTimeout(() => done(1), 70000);

require(join(dist, "main.js"));
app.whenReady().then(async () => {
  let win;
  while (!(win = BrowserWindow.getAllWindows().find((w) => /stremio\.com/.test(w.webContents.getURL())))) await sleep(20);
  win.setContentSize(1440, 810);
  times.window = Math.round(Date.now() - launched);
  const js = (code) => win.webContents.executeJavaScript(code).catch(() => false);
  const until = async (name, code, from = launched) => {
    for (const end = Date.now() + 25000; Date.now() < end; await sleep(25)) {
      if (await js(code)) { times[name] = Math.round(Date.now() - from); return true; }
    }
    times[name] = null;
    return false;
  };
  await until("hank", "!!document.getElementById('dxbi.plugin.js')");
  const rows = await until("rows", "document.querySelectorAll('[class*=meta-item-container]').length > 10");
  await until("art", "[...document.querySelectorAll('[class*=meta-item-container] img')].filter((i) => i.complete && i.naturalWidth).length >= 6");
  await sleep(1500);
  let from = Date.now();
  await js("location.hash = '#/detail/movie/tt1254207/tt1254207'");
  await until("streams", "document.querySelectorAll('a[href*=\"#/player/\"]').length > 0", from);
  if (clip) {
    const server = createServer((q, r) => {
      const size = statSync(clip).size;
      const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || "");
      const [a, b] = m ? [Number(m[1]), m[2] ? Number(m[2]) : size - 1] : [0, size - 1];
      r.writeHead(m ? 206 : 200, { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": b - a + 1, ...(m ? { "Content-Range": `bytes ${a}-${b}/${size}` } : {}) });
      createReadStream(clip, { start: a, end: b }).pipe(r);
    });
    const url = existsSync(clip) ? await new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(`http://127.0.0.1:${server.address().port}/clip.mp4`))) : clip;
    from = Date.now();
    await js(`(async () => {
      const packed = await new Response(new Blob([JSON.stringify({ url: ${JSON.stringify(url)}, name: "Speed" })]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
      location.hash = "#/player/" + encodeURIComponent(btoa(String.fromCharCode(...new Uint8Array(packed))));
    })()`);
    await until("play", "(document.querySelector('video')?.currentTime || 0) > 0.05", from);
  }
  done(rows ? 0 : 1);
});
