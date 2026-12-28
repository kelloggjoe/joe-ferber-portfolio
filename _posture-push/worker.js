// Cloudflare Worker that sends the reminders for /posture-trainer/.
//   GET  /key     public key a browser needs to subscribe
//   POST /on      { endpoint, times: ['07:15', '', ...] from Sunday, tz }
//   POST /later   { endpoint }   once more in ten minutes
//   POST /off     { endpoint }
// Every two minutes it looks for reminders that have come due and sends an empty push.
// The words are chosen on the device, so nothing about workouts is stored here.
// It makes its own signing key the first time it runs and keeps it in KV.

const ORIGINS = ["https://joeferber.com", "https://www.joeferber.com", "http://localhost:4173"];
const PUSH_HOSTS = /^(fcm\.googleapis\.com|web\.push\.apple\.com|[\w.-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com)$/;
const STEP = 2 * 60e3, KEEP = 60 * 86400, MOST = 500;
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const EC = { name: "ECDSA", namedCurve: "P-256" };

async function keys(env) {
  let k = await env.SUBS.get("vapid", "json");
  if (!k) {
    const pair = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]);
    k = { priv: await crypto.subtle.exportKey("jwk", pair.privateKey), pub: b64(await crypto.subtle.exportKey("raw", pair.publicKey)) };
    await env.SUBS.put("vapid", JSON.stringify(k));
  }
  return k;
}
const idOf = async (endpoint) => "s:" + b64(await crypto.subtle.digest("SHA-256", enc.encode(endpoint)));

async function send(endpoint, k, now) {
  const part = (o) => b64(enc.encode(JSON.stringify(o)));
  const head = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43200, sub: "https://joeferber.com" })}`;
  const key = await crypto.subtle.importKey("jwk", k.priv, EC, false, ["sign"]);
  const sig = b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head)));
  const r = await fetch(endpoint, { method: "POST", headers: { Authorization: `vapid t=${head}.${sig}, k=${k.pub}`, TTL: "3600", Urgency: "high", "Content-Length": "0" } });
  return r.status;
}

// The day (0 Sunday) and HH:MM on the subscriber's own clock
export function local(ms, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ms).map((x) => [x.type, x.value]));
  return { d: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), t: `${p.hour}:${p.minute}` };
}
export function isDue(m, tick) { // tick: start of this two-minute step
  if (m.again && m.again <= tick) return true;
  for (let i = 0; i < STEP; i += 60e3) { const { d, t } = local(tick - i, m.tz); if (m.times[d] === t) return true; }
  return false;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "", url = new URL(request.url);
    const head = { "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], Vary: "Origin" };
    const say = (status, text = "") => new Response(status === 204 ? null : text, { status, headers: head });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...head, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type" } });
    if (request.method === "GET" && url.pathname === "/key") return say(200, (await keys(env)).pub);
    if (request.method !== "POST" || !ORIGINS.includes(origin)) return say(404, "Not found");
    let b; try { const raw = await request.text(); if (raw.length > 2000) return say(413, "Too long"); b = JSON.parse(raw); const u = new URL(b.endpoint); if (u.protocol !== "https:" || u.port || !PUSH_HOSTS.test(u.hostname) || b.endpoint.length > 700) throw 0; } catch { return say(400, "Bad request"); }
    const id = await idOf(b.endpoint);
    if (url.pathname === "/off") { await env.SUBS.delete(id); return say(204); }
    const { value, metadata } = await env.SUBS.getWithMetadata(id);
    if (url.pathname === "/later") { if (!value) return say(404, "Not found"); await env.SUBS.put(id, value, { expirationTtl: KEEP, metadata: { ...metadata, again: Date.now() + 10 * 60e3 } }); return say(204); }
    if (url.pathname !== "/on") return say(404, "Not found");
    try { if (!Array.isArray(b.times) || b.times.length !== 7 || !b.times.every((t) => t === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) || typeof b.tz !== "string" || b.tz.length > 60) throw 0; local(Date.now(), b.tz); } catch { return say(400, "Bad request"); }
    if (!value && (await env.SUBS.list({ prefix: "s:", limit: MOST })).keys.length >= MOST) return say(503, "Full");
    await env.SUBS.put(id, b.endpoint, { expirationTtl: KEEP, metadata: { times: b.times, tz: b.tz } }); return say(204);
  },
  async scheduled(event, env) {
    const now = event.scheduledTime, { keys: all } = await env.SUBS.list({ prefix: "s:" }), due = all.filter((s) => s.metadata && isDue(s.metadata, now)); if (!due.length) return;
    const k = await keys(env);
    await Promise.all(due.map(async ({ name, metadata }) => {
      const endpoint = await env.SUBS.get(name); if (!endpoint) return;
      const status = await send(endpoint, k, now).catch(() => 0);
      if (status === 404 || status === 410) await env.SUBS.delete(name); // the device is gone or said no
      else if (metadata.again) { const { again, ...rest } = metadata; if (again <= now) await env.SUBS.put(name, endpoint, { expirationTtl: KEEP, metadata: rest }); }
    }));
  },
};
