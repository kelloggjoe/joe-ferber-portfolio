import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { isDue, local } from "../_posture-push/worker.js";

const kv = () => { const m = new Map(); return { m,
  get: async (k, as) => { const v = m.get(k)?.v ?? null; return v && as === "json" ? JSON.parse(v) : v; },
  getWithMetadata: async (k) => ({ value: m.get(k)?.v ?? null, metadata: m.get(k)?.meta ?? null }),
  put: async (k, v, o = {}) => { m.set(k, { v, meta: o.metadata }); }, delete: async (k) => { m.delete(k); },
  list: async ({ prefix }) => ({ keys: [...m].filter(([k]) => k.startsWith(prefix)).map(([name, x]) => ({ name, metadata: x.meta })) }) }; };
const E = "https://web.push.apple.com/abc", times = ["", "07:15", "17:30", "", "", "", ""], tz = "America/Chicago";
const post = (env, path, body, origin = "https://joeferber.com") => worker.fetch(new Request("https://p.test" + path, { method: "POST", headers: { Origin: origin }, body: JSON.stringify(body) }), env);
const subs = (env) => [...env.SUBS.m].filter(([k]) => k.startsWith("s:"));
const monday = Date.UTC(2026, 5, 1, 12, 15); // 07:15 in Chicago, summer time
const sent = async (fn, status = 201) => { const real = globalThis.fetch, calls = []; globalThis.fetch = async (u, o) => { calls.push([u, o]); return new Response(null, { status }); }; try { await fn(); } finally { globalThis.fetch = real; } return calls; };

test("reads the time on the subscriber's own clock, summer and winter", () => {
  assert.deepEqual(local(monday, tz), { d: 1, t: "07:15" });
  assert.deepEqual(local(Date.UTC(2026, 11, 7, 13, 15), tz), { d: 1, t: "07:15" });
});
test("each reminder falls in exactly one two-minute step", () => {
  for (const t of ["07:14", "07:15"]) { const m = { times: ["", t, "", "", "", "", ""], tz }; let n = 0; for (let i = -10; i <= 10; i++) n += isDue(m, Date.UTC(2026, 5, 1, 12, 14) + i * 120e3); assert.equal(n, 1, t); }
});
test("a device signs up, gets a signed empty push, and can leave", async () => {
  const env = { SUBS: kv() }, pub = await (await worker.fetch(new Request("https://p.test/key"), env)).text();
  assert.equal(pub, await (await worker.fetch(new Request("https://p.test/key"), env)).text(), "the key stays the same");
  assert.equal((await post(env, "/on", { endpoint: E, times, tz })).status, 204);
  const [[url, o]] = await sent(() => worker.scheduled({ scheduledTime: monday }, env)); assert.equal(url, E); assert.equal(o.body, undefined);
  const [, h, p, s, k] = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(o.headers.Authorization), un = (x) => Buffer.from(x, "base64url"); assert.equal(k, pub); assert.equal(JSON.parse(un(p)).aud, "https://web.push.apple.com");
  const key = await crypto.subtle.importKey("raw", un(pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, un(s), Buffer.from(`${h}.${p}`)));
  assert.equal((await sent(() => worker.scheduled({ scheduledTime: monday + 120e3 }, env))).length, 0, "not twice");
  await post(env, "/off", { endpoint: E }); assert.equal(subs(env).length, 0);
});
test("in ten minutes means once", async () => {
  const env = { SUBS: kv() }; await post(env, "/on", { endpoint: E, times: Array(7).fill(""), tz }); await post(env, "/later", { endpoint: E }); const go = (min) => sent(() => worker.scheduled({ scheduledTime: Date.now() + min * 60e3 }, env));
  assert.equal((await go(5)).length, 0); assert.equal((await go(11)).length, 1); assert.equal((await go(13)).length, 0); assert.equal(subs(env).length, 1);
});
test("forgets a device that is gone", async () => { const env = { SUBS: kv() }; await post(env, "/on", { endpoint: E, times, tz }); await sent(() => worker.scheduled({ scheduledTime: monday }, env), 410); assert.equal(subs(env).length, 0); });
test("turns away anything else", async () => {
  const env = { SUBS: kv() }; for (const b of [{ endpoint: "https://evil.test/x", times, tz }, { endpoint: "http://web.push.apple.com/x", times, tz }, { endpoint: E, times: ["9"], tz }, { endpoint: E, times, tz: "Nowhere/Land" }, null]) assert.equal((await post(env, "/on", b)).status, 400);
  assert.equal((await post(env, "/on", { endpoint: E, times, tz }, "https://evil.test")).status, 404); assert.equal(subs(env).length, 0);
});
