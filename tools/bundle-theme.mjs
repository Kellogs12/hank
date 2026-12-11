// Copies dxbi.theme.css into the plugin (bundledThemeCss), so it carries the whole look on its own,
// syncs PLUGIN_VERSION and the desktop app's version (app/version, app/package.json) with @version,
// then builds dxbi.plugin.js from plugin/. Run before every release: node tools/bundle-theme.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build, parts, partsDir } from "./build-plugin.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const css = readFileSync(root + "dxbi.theme.css", "utf8").replace(/^\/\*\*[\s\S]*?\*\/\s*/, "");
const re = /\/\*@bundled-theme\*\/"(?:[^"\\]|\\.)*"/;
const themePart = parts().find((f) => re.test(readFileSync(partsDir + f, "utf8")));
if (!themePart) throw new Error("bundledThemeCss marker not found in plugin/");
const header = partsDir + parts()[0];
const head = readFileSync(header, "utf8");
const version = /@version\s+([\d.]+)/.exec(head)[1];
writeFileSync(header, head.replace(/const PLUGIN_VERSION = "[^"]*";/, `const PLUGIN_VERSION = "${version}";`));
writeFileSync(partsDir + themePart, readFileSync(partsDir + themePart, "utf8").replace(re, () => "/*@bundled-theme*/" + JSON.stringify(css)));
writeFileSync(root + "dxbi.plugin.js", build());
console.log(`bundled ${css.length} bytes of theme into plugin/${themePart}, and built dxbi.plugin.js`);

// The desktop app ships with this plugin built in and shares its version number
writeFileSync(root + "app/version", version + "\n");
const pkgFile = root + "app/package.json";
const pkg = readFileSync(pkgFile, "utf8");
writeFileSync(pkgFile, pkg.replace(/("version":\s*")[^"]*"/, `$1${version}"`));
console.log(`app version ${version}`);
