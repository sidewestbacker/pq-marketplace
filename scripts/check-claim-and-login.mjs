process.env.TELEGRAM_ADMIN_IDS = process.env.TELEGRAM_ADMIN_IDS || "1000000001";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { isVerifiedAdminIdentity } from "../src/lib/config.ts";
import { verifyInitData, verifyTelegramLogin } from "../src/lib/telegram-verify.ts";

const base = process.env.PQ_BASE_URL ?? "http://127.0.0.1:3000";
const fixture = JSON.parse(await readFile("/tmp/pq-claim-race.json", "utf8"));

assert.equal(isVerifiedAdminIdentity("1000000001"), true);
assert.equal(isVerifiedAdminIdentity("admin"), false);

const token = "123456:TESTTOKEN";
const authDate = String(Math.floor(Date.now() / 1000));
const widget = {
  id: "1000000001",
  first_name: "Owner",
  username: "admin",
  auth_date: authDate,
};
const widgetCheck = Object.entries(widget).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join("\n");
widget.hash = createHmac("sha256", createHash("sha256").update(token).digest()).update(widgetCheck).digest("hex");
assert.equal(verifyTelegramLogin(widget, token)?.id, "1000000001");
assert.equal(verifyTelegramLogin({ ...widget, hash: "00".repeat(32) }, token), null);

const initPairs = [
  ["auth_date", authDate],
  ["user", JSON.stringify({ id: 1000000001, first_name: "Owner", username: "admin" })],
];
const initCheck = initPairs.map(([key, value]) => `${key}=${value}`).join("\n");
const initSecret = createHmac("sha256", "WebAppData").update(token).digest();
const initHash = createHmac("sha256", initSecret).update(initCheck).digest("hex");
const initData = `auth_date=${authDate}&user=${encodeURIComponent(initPairs[1][1])}&hash=${initHash}`;
assert.equal(verifyInitData(initData, token)?.user.includes("1000000001"), true);
assert.equal(verifyInitData(initData.replace(initHash, "11".repeat(32)), token), null);

const signup = await fetch(`${base}/api/session`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ create: true, displayName: "admin", handle: "admin" }),
});
assert.equal(signup.status, 403);
assert.equal((await signup.json()).error, "telegram_login_required");

const spoof = await fetch(`${base}/api/session`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ create: true, displayName: "Buyer", handle: "admin" }),
});
assert.equal(spoof.status, 403);

const listings = await fetch(`${base}/api/listings`);
assert.equal(listings.status, 200);

const output = { amount: 8, id: fixture.keysetId, B_: fixture.blinded };
async function claim() {
  const response = await fetch(`${base}/api/orders/ord_race_claim/claim`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `pq_session=${fixture.buyerSession}` },
    body: JSON.stringify({ outputs: [output] }),
  });
  return { status: response.status, body: await response.json() };
}

const claims = await Promise.all([claim(), claim(), claim()]);
const claimOk = claims.filter((item) => item.status === 200);
const claimConflict = claims.filter((item) => item.status === 409);
assert.equal(claimOk.length, 1, JSON.stringify(claims));
assert.equal(claimConflict.length, 2, JSON.stringify(claims));
assert.equal(claimOk[0].body.signatures.length, 1);

async function mint() {
  const response = await fetch(`${base}/v1/mint/bolt11`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ quote: "qt_race_mint", outputs: [output] }),
  });
  return { status: response.status, body: await response.json() };
}
const mints = await Promise.all([mint(), mint()]);
assert.equal(mints.filter((item) => item.status === 200).length, 1, JSON.stringify(mints));
assert.equal(mints.filter((item) => item.status === 409).length, 1, JSON.stringify(mints));

async function swap() {
  const response = await fetch(`${base}/v1/swap`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ inputs: [fixture.proof], outputs: [output] }),
  });
  return { status: response.status, body: await response.json() };
}
const swaps = await Promise.all([swap(), swap()]);
assert.equal(swaps.filter((item) => item.status === 200).length, 1, JSON.stringify(swaps));
assert.equal(swaps.filter((item) => item.status === 409).length, 1, JSON.stringify(swaps));

console.log("claim, mint, swap, and telegram login checks ok");
