// Builds dxbi.plugin.js from its parts in plugin/, joined in file-name order. The plugin ships as
// one file (Stremio Enhanced installs a single .plugin.js, and the apps check one signature), so the
// parts are only for editing; the built file is committed too.
//   node tools/build-plugin.mjs          writes dxbi.plugin.js
//   node tools/build-plugin.mjs --check  fails if dxbi.plugin.js isn't what the parts build (CI)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
export const partsDir = root + "plugin/";
export const parts = () => readdirSync(partsDir).filter((f) => /^\d{3}-[a-z0-9-]+\.js$/.test(f)).sort();
export const build = () => parts().map((f) => readFileSync(partsDir + f, "utf8")).join("");

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = build();
  const file = root + "dxbi.plugin.js";
  if (process.argv.includes("--check")) {
    if (readFileSync(file, "utf8") !== out) {
      console.error("dxbi.plugin.js doesn't match plugin/: edit the parts, then run node tools/build-plugin.mjs");
      process.exit(1);
    }
    console.log(`dxbi.plugin.js matches its ${parts().length} parts`);
  } else {
    writeFileSync(file, out);
    console.log(`built dxbi.plugin.js from ${parts().length} parts`);
  }
}
