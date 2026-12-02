// Signs dxbi.plugin.js for the TV and Android apps, which only take a plugin update between app releases
// when it verifies against the public key built into them (tv/plugin-signing.pub).
//   HANK_PLUGIN_KEY="$(cat hank-plugin.pem)" node tools/sign-plugin.mjs [file]   → <file>.sig
// Make the key pair once (keep the .pem secret, as the HANK_PLUGIN_KEY repository secret):
//   openssl ecparam -name prime256v1 -genkey -noout -out hank-plugin.pem
//   openssl ec -in hank-plugin.pem -pubout -outform DER | base64 > tv/plugin-signing.pub
import { createSign } from "node:crypto";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function sign(bytes, privateKeyPem) {
  return createSign("SHA256").update(bytes).sign(privateKeyPem).toString("base64");
}

// run as a script (not imported by the test); compared as real paths, so spaces and symlinks work
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const key = process.env.HANK_PLUGIN_KEY;
  if (!key) { console.error("HANK_PLUGIN_KEY isn't set"); process.exit(1); }
  const file = process.argv[2] || "dxbi.plugin.js";
  writeFileSync(`${file}.sig`, sign(readFileSync(file), key) + "\n");
  console.log(`signed ${file}`);
}
