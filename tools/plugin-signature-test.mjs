// The plugin signature in the form the TV and Android apps check it (Updates.kt): an ECDSA P-256
// signature (DER, base64) over the file's bytes, verified with the base64 SPKI public key.
//   node tools/plugin-signature-test.mjs
import assert from "node:assert/strict";
import { createPublicKey, createVerify, generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { sign } from "./sign-plugin.mjs";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pem = privateKey.export({ type: "sec1", format: "pem" });
// what tv/plugin-signing.pub holds: openssl ec -pubout -outform DER | base64
const pub = publicKey.export({ type: "spki", format: "der" }).toString("base64");
const verify = (bytes, sig) => createVerify("SHA256").update(bytes)
  .verify(createPublicKey({ key: Buffer.from(pub, "base64"), format: "der", type: "spki" }), Buffer.from(sig, "base64"));

const plugin = readFileSync(new URL("../dxbi.plugin.js", import.meta.url));
const sig = sign(plugin, pem);
assert.ok(verify(plugin, sig), "a signed plugin verifies");
const changed = Buffer.concat([plugin, Buffer.from("\nfetch('https://evil.test')")]);
assert.ok(!verify(changed, sig), "a changed plugin doesn't");
const other = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ type: "sec1", format: "pem" });
assert.ok(!verify(plugin, sign(plugin, other)), "another key's signature doesn't");
console.log("PASS only a plugin signed with Hank's key verifies");

// the desktop app checks its plugin updates with the same key
const desktop = readFileSync(new URL("../app/src/core/PluginSignature.ts", import.meta.url), "utf8");
const tvKey = readFileSync(new URL("../tv/plugin-signing.pub", import.meta.url), "utf8").trim();
assert.equal(desktop.match(/PLUGIN_KEY = "([^"]+)"/)?.[1], tvKey, "the desktop app's key is tv/plugin-signing.pub");
assert.match(plugin.toString("utf8"), /@updateUrl https:\/\/github\.com\/Kellogs12\/hank\/releases\/latest\/download\/dxbi\.plugin\.js/, "the plugin updates from releases");
console.log("PASS the desktop app checks its plugin updates with the same key");
