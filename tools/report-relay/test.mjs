// Checks the report relay without Cloudflare or Discord: the webhook is answered here.
//   node tools/report-relay/test.mjs
import assert from "node:assert/strict";
import worker from "./worker.js";

let posted = [];
globalThis.fetch = async (url, init) => { posted.push({ url, init }); return new Response("{}", { status: 200 }); };
const env = { DISCORD_WEBHOOK: "https://discord.test/webhook" };
const send = (report) => worker.fetch(new Request("https://relay.test/report", {
  method: "POST", headers: { "Content-Type": "application/json", Origin: "https://web.stremio.com" }, body: JSON.stringify(report),
}), env);
const report = (where) => ({ code: "AB12CD", dxbi: "2.39.0", where, route: "player", recentErrors: [], description: "hi @everyone" });

// Every place the plugin reports from is accepted (the week 1 rename broke the app and TV here)
for (const where of ["Hank app", "Hank TV", "Stremio Enhanced plugin", "dx.bi app", "dx.bi TV"]) {
  posted = [];
  assert.equal((await send(report(where))).status, 200, where);
  assert.equal(posted.length, 1, where);
}
assert.equal((await send(report("somewhere else"))).status, 400);
assert.equal((await send({ ...report("Hank app"), code: "nope" })).status, 400);

// Nobody gets pinged
posted = [];
await send(report("Hank app"));
const payload = JSON.parse(posted[0].init.body.get("payload_json"));
assert.ok(!payload.content.includes("@everyone"));
assert.deepEqual(payload.allowed_mentions, { parse: [] });

console.log("PASS report relay accepts Hank's reports and pings nobody");
