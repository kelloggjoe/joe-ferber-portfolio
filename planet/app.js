import { View, SUN, norm, cross, dot, rotY } from "./lib/view.js?v=2";
import * as P from "./lib/physics.js?v=2";

const $ = s => document.querySelector(s), canvas = $("#view"), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const mobile = matchMedia("(pointer: coarse)").matches || innerWidth < 700;
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b), gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = a => Math.hypot(a[0], a[1], a[2]), ball = () => norm([gauss(), gauss(), gauss()]);
const perp = n => { const a = norm(cross(n, Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); return [a, cross(n, a)]; };
const RATE = .5; // simulation time per second: about 400 times real speed

let view;
try { view = new View(canvas, mobile); } catch { $("#fail").hidden = false; throw new Error("This page needs WebGL2."); }
const gl = view.gl;

// ---- world ----
const KINDS = [{ name: "Ocean world", land: .02, sea: 0, cover: 1, beta: [1.5, 3.6, 8.4] }, { name: "Red desert", land: .1, sea: -9, cover: 0, beta: [1.6, 1, .6] }, { name: "Ice world", land: 0, sea: -9, cover: .25, beta: [.8, 1.6, 3.2] }, { name: "Lava world", land: 0, sea: -9, cover: 0, beta: [.9, .3, .1] }];
const TOOLS = {
  asteroid: { km: 250, kms: 20, rho: P.DENSITY.rock, kind: 0, min: 20, max: 1500, word: "rock" },
  comet: { km: 120, kms: 45, rho: P.DENSITY.ice, kind: 2, min: 20, max: 800, word: "comet" },
  shower: { km: 50, kms: 22, rho: P.DENSITY.rock, kind: 0, min: 10, max: 150, word: "rock" },
  moon: { km: 2000, kms: 12, rho: P.DENSITY.moon, kind: 1, min: 800, max: 3500, word: "moon" },
  killer: { km: 6000, kms: 50, rho: P.DENSITY.planet, kind: 0, min: 4000, max: 7000, word: "planet" },
};
let tool = "asteroid", kind = 0, seed, spin = 0, time = 0, sim = 0, rocks = [], marks = [], shocks = [], flashes = [], rub = null, rubT = 0, rubMark = 0, melt = 0, radius = 1, sea = 0, cover = 1, dustAir = 0;
let taken = 0, hits = 0, paused = false, slow = 1, dip = 1, shake = 0, white = 0, regrow = false, sound = false;
const cam = { yaw: .25, pitch: .28, dist: 4, vy: 0, vp: 0, want: 4 };
const fit = () => { const a = canvas.clientWidth / canvas.clientHeight; const t = Math.tan(.37) * Math.min(a * .9, .7); return Math.sqrt(1 + 1 / (t * t)); };

function moonsOf() { return rocks.filter(b => b.m > 1e-5).sort((a, b) => b.m - a.m).slice(0, 6); }
function rock(p, v, km, rho, kind, role, heat = 0) { const b = { p, v, km, rho, kind, role, heat, r: km / 2 / P.R_KM, m: role === "clod" ? 0 : P.massKg(km, rho) / P.M_KG, seed: rnd(100), ang: 0, w: role === "moon" ? .1 : rnd(3, -3), hurt: 0 }; rocks.push(b); return b; }
function addMoon(km = 1700, d = 2.2) { const a = rnd(6.28), inc = rnd(.35, -.35), p = [Math.cos(a) * d, 0, Math.sin(a) * d], s = Math.sqrt(1 / d); rock(p, [-Math.sin(a) * s * Math.cos(inc), s * Math.sin(inc), Math.cos(a) * s * Math.cos(inc)], km, P.DENSITY.moon, 1, "moon"); }
function newWorld(k = kind) {
  kind = k; seed = [rnd(40), rnd(40), rnd(40)]; view.bake(seed, KINDS[k].land); view.clearDyn(); view.clearParticles();
  rocks = []; marks = []; shocks = []; flashes = []; rub = null; melt = 0; radius = 1; sea = KINDS[k].sea; cover = KINDS[k].cover; dustAir = 0; taken = hits = 0; regrow = false; addMoon(); report(); $("#hit").hidden = true;
}

// ---- particles ----
const CAP = 22000, st = new Float32Array(CAP * 8), mt = new Float32Array(CAP * 4); let en = 0, longest = 0;
const K = { spark: 0, smoke: 1, ring: 2, flash: 3, trail: 4, gas: 5 };
function put(p, v, life, heat, size, k) {
  if (en >= CAP) return; st[en * 8] = p[0]; st[en * 8 + 1] = p[1]; st[en * 8 + 2] = p[2]; st[en * 8 + 3] = life; st[en * 8 + 4] = v[0]; st[en * 8 + 5] = v[1]; st[en * 8 + 6] = v[2]; st[en * 8 + 7] = heat;
  mt[en * 4] = size; mt[en * 4 + 1] = k; mt[en * 4 + 2] = Math.random(); mt[en * 4 + 3] = life; en++; longest = Math.max(longest, life);
}
const many = mobile ? .4 : 1;
function ejecta(n, vel, a, count, hot = 1) {
  const [u, w] = perp(n), along = add(vel, n, -dot(vel, n)), top = Math.min(1.75, .5 + a * 2.1);
  count *= many;
  for (let i = 0; i < count; i++) {
    const t = rnd(6.283), dir = add(u.map(x => x * Math.cos(t)), w, Math.sin(t)), el = rnd(1.15, .55), s = top * (.12 + .88 * Math.random() ** 2.2);
    const off = a * .75 * Math.sqrt(Math.random()) * (1 - .5 * s / top);
    const p = norm(add(n, dir, off)).map(x => x * (1.004 + rnd(.01))), v = add(add(dir.map(x => x * Math.cos(el) * s), n, Math.sin(el) * s), along, .06);
    put(p, v, rnd(6, 1.2) * (1 + a), hot * rnd(2.6, .5) * (.5 + s / top), (.0019 + .0065 * Math.random() ** 5) * (1 + a * .6), K.spark);
  }
  const puffs = Math.min(120, 14 + a * 300) * many;
  for (let i = 0; i < puffs; i++) {
    const t = rnd(6.283), dir = add(u.map(x => x * Math.cos(t)), w, Math.sin(t)), q = Math.sqrt(Math.random()), col = i % 3 === 0;
    put(norm(add(n, dir, a * q * (col ? .35 : 1))).map(x => x * 1.01), add(dir.map(x => x * a * (col ? .25 : 1.3) * q), n, (col ? rnd(3, .4) : .2) * (a + .05)), rnd(3.2, 1), rnd(1.6, .2) * hot, Math.min(.07, a * rnd(.26, .1) + .006), K.smoke);
  }
}
function flash(p, size, power) { put(p, [0, 0, 0], .5 + size, power, size, K.flash); flashes.push({ p, i: power * size * .3, k: 3.2 }); if (flashes.length > 6) flashes.shift(); }

// ---- what happens when things meet ----
const sci = j => { const e = Math.floor(Math.log10(j)); return `${(j / 10 ** e).toFixed(1)} × 10${[...String(e)].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join("")} J`; };
const near = x => { const k = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1); return (Math.round(x / k) * k).toLocaleString("en-US"); };
function report(b, kms, E, cr) {
  const share = taken / P.BINDING; $("#meter i").style.transform = `scaleX(${Math.min(1, share) ** .35})`;
  $("#share").textContent = share < 1e-6 ? "0%" : share >= 1 ? "Broken apart" : share * 100 < .01 ? "under 0.01%" : (share * 100).toPrecision(2).replace(/\.0$/, "") + "%";
  if (!b) return; $("#hit").hidden = false; $("#hitName").textContent = `${Math.round(b.km).toLocaleString("en-US")} km ${b.kind === 2 ? "comet" : b.role === "moon" ? "moon" : "rock"} at ${Math.round(kms)} km/s`;
  $("#hitE").textContent = sci(E); $("#hitC").textContent = cr > 9000 ? "Melts a whole side" : `about ${near(cr)} km wide`;
}
function impact(b) {
  const n = norm(b.p), o = rotY(n, -spin), sp = len(b.v);
  if (b.role === "clod") { marks.push({ d: o, a: b.r * 1.3 + .004, depth: .05, heat: rnd(1.3, .5), soot: .35, seed: b.seed }); for (let i = 0; i < 14 * many; i++) put(n.map(x => x * 1.004), add(n.map(x => x * rnd(.16)), ball(), .1), rnd(1), 1.6, .002, K.spark); return; }
  const kms = sp * P.KMS, E = P.energyJ(b.km, b.rho, kms), cr = P.craterKm(b.km, b.rho, kms), a = Math.max(.008, P.craterAngle(cr));
  taken += E; hits++; if (b.role !== "chunk") report(b, kms, E, cr); else report();
  const p = n.map(x => x * 1.01);
  marks.push({ d: o, a, depth: Math.min(1.9, .12 + a * 5), heat: Math.min(2.2, .9 + a * 3), soot: Math.min(1, .5 + a), seed: rnd(50) });
  shocks.push({ d: o, age: 0, i: Math.min(1, .15 + a * 1.6), top: Math.min(3.1, a * 7) }); if (shocks.length > 6) shocks.shift();
  ejecta(n, b.v, a, Math.min(17000, 500 + a * 34000)); flash(p, Math.min(1.2, .05 + a * .95), Math.min(9, 4 + a * 7));
  dustAir = Math.min(1, dustAir + a * a * 1.4); shake = Math.max(shake, Math.min(1, a * 1.6)); thump(a);
  const [u, w] = perp(n), clods = Math.min(70, Math.round((a - .02) * 130)) * (rocks.length > 160 ? .2 : 1) * many;
  for (let i = 0; i < clods; i++) { const t = rnd(6.283), dir = add(u.map(x => x * Math.cos(t)), w, Math.sin(t)), s = Math.min(1.25, .3 + a * 1.1) * rnd(1, .4), el = rnd(1.1, .6); rock(add(n, dir, a * .5), add(dir.map(x => x * Math.cos(el) * s), n, Math.sin(el) * s), rnd(1, .25) * Math.min(170, 24 + a * 190), 3000, 0, "clod", rnd(2.6, 1.2)); }
  if (a > .4 && !reduce) { white = Math.min(.55, a * .5); dip = .3; }
  if (a > .6) melt = Math.min(1.1, melt + (a - .6) * .9);
  if (taken >= P.BINDING) shatter(n);
}
function shatter(n) {
  rub = new P.Rubble(mobile ? 380 : 760); rub.blast(n, .8); rub.heat = Float32Array.from({ length: rub.n }, (_, i) => rnd(.8, .25) + rub.depth[i] * 1.1 + Math.max(0, 1.2 - Math.hypot(rub.p[i * 3] - n[0], rub.p[i * 3 + 1] - n[1], rub.p[i * 3 + 2] - n[2]))); rub.seed = Float32Array.from({ length: rub.n }, () => rnd(100));
  rubT = 0; radius = 0; melt = 1.5; sea = -2; cover = 0; regrow = false; rocks = rocks.filter(b => b.role === "moon"); white = reduce ? .15 : .8; dip = reduce ? 1 : .3; shake = 1;
  for (let i = 0; i < 15000 * many; i++) { const j = Math.floor(rnd(rub.n)), q = [rub.p[j * 3], rub.p[j * 3 + 1], rub.p[j * 3 + 2]], v = [rub.v[j * 3], rub.v[j * 3 + 1], rub.v[j * 3 + 2]], k = rnd(1.5, .8); put(add(q, ball(), rnd(.1)), add(v.map(x => x * k), ball(), rnd(.25)), rnd(14, 3), rnd(3, .8), .002 + .005 * Math.random() ** 3, K.spark); }
  for (let i = 0; i < 60 * many; i++) { const d = ball(); put(d.map(x => x * rnd(.9)), d.map(x => x * rnd(.9, .2)), rnd(4, 1.5), rnd(2, .5), rnd(.12, .05), K.smoke); }
  flash([0, 0, 0], 2, 9); flash(n.map(x => x * .8), 1.1, 12); thump(1.4); $("#hitC").textContent = "The planet came apart"; say("The planet broke apart. Its gravity is pulling it back together.");
}
function breakMoon(b, push = .16) {
  rocks.splice(rocks.indexOf(b), 1); const N = Math.round(10 + 26 * many);
  for (let i = 0; i < N; i++) { const d = ball(), f = Math.cbrt(Math.random()); rock(add(b.p, d, b.r * f), add(b.v, d, push * rnd(1, .25)), b.km * rnd(.24, .07), b.rho, 0, "chunk", rnd(1.8, .3)); }
  for (let i = 0; i < 12000 * many; i++) { const d = ball(), f = Math.cbrt(Math.random()); put(add(b.p, d, b.r * f), add(b.v, d, push * rnd(1.1) * f), rnd(150, 50), rnd(1.4) ** 2, .0026 + .006 * Math.random() ** 3, K.ring); }
  for (let i = 0; i < 50 * many; i++) { const d = ball(); put(add(b.p, d, b.r * .6), add(b.v, d, rnd(.2)), rnd(2.5, 1), 1, b.r * rnd(.8, .3), K.smoke); }
  flash(b.p, b.r * 3.2, 18); shake = Math.max(shake, .3); thump(.4); say("The moon broke up. What's left spreads out into a ring.");
}

// ---- throwing ----
function throwAt(objDir, t = tool, spread = 0) {
  const T = TOOLS[t], r = T.km / 2 / P.R_KM, speed = T.kms / P.KMS, w0 = rotY(objDir, spin);
  if (radius < .9) { say("Wait for the planet to come back together."); return; }
  const side = Math.random() < .5 ? -1 : 1, cd = norm(view.eye);
  let from = norm(add(add(add(w0.map(x => x * .75), cd, .2), view.right, side * rnd(.85, .5)), view.up, rnd(.6, .15))).map(x => x * (3.1 + r + spread));
  const v = P.aim(from, s => rotY(objDir, spin + s * .02 / RATE).map(x => x * (1 + r * .3)), speed, 1, 1 + r * .3);
  // A slow throw still has to start far enough out to be seen coming.
  rock(from, v, T.km, T.rho, T.kind, t === "moon" ? "moon" : "impactor"); done();
}
function shower(objDir) { for (let i = 0; i < 16; i++) setTimeout(() => throwAt(norm(add(objDir, ball(), .22)), "shower", rnd(.4)), i * 70); }
const fire = d => tool === "shower" ? shower(d) : throwAt(d);

function speedNow(b) { return len(b.v) * P.KMS; }
function step(dt) {
  const moons = moonsOf(), mass = rub ? Math.max(.6, rub.core.m) : 1, hitR = rub ? Math.max(.05, rub.core.r) : 1;
  const sub = Math.max(1, Math.ceil(dt / .006));
  for (const b of rocks.slice()) {
    if (!rocks.includes(b)) continue;
    let gone = false;
    for (let i = 0; i < sub && !gone; i++) { P.step(b, dt / sub, mass, moons); if (len(b.p) < hitR + (b.role === "clod" ? 0 : b.r * .3)) gone = true; }
    const d = len(b.p); b.ang += b.w * dt; b.heat = Math.max(0, b.heat - dt * .25 * (b.heat + .1));
    if (gone) { rocks.splice(rocks.indexOf(b), 1); rub ? flash(b.p, .1, 6) : impact(b); if (rub) return; continue; }
    if (d > 10) { rocks.splice(rocks.indexOf(b), 1); continue; }
    if (b.r > .07 && d < 1.6 && b.role === "moon" && len(b.v) < 1.45) { breakMoon(b, .12); continue; }
    if (b.role === "impactor" || b.role === "chunk" || b.role === "clod" && Math.random() < .5) {
      const airy = Math.max(0, 1.32 - d - 0) / .32, k = b.role === "impactor" ? 1 : .3; if (airy > 0 && dot(b.p, b.v) < 0 && b.role !== "clod") b.heat = Math.min(3, b.heat + dt * 16 * airy);
      const n = (airy > 0 ? 10 : b.role === "impactor" ? 3 : b.heat > .4 ? 1 : 0) * k * many * Math.min(2, dt * 120);
      for (let i = 0; i < n; i++) { const q = add(b.p, ball(), b.r * .8); put(q, add(b.v.map(x => x * rnd(.9, .55)), ball(), .05), airy > 0 || b.heat > .4 ? rnd(.9, .2) : rnd(.6, .2), airy > 0 ? rnd(3, 1) : Math.max(.35, b.heat), b.r * (airy > 0 ? rnd(.28, .08) : rnd(.09, .02)) + .0015, K.trail); }
      if (b.kind === 2) { const away = add(SUN.map(x => -x), norm(b.v), -.5); for (let i = 0; i < 6 * many; i++) put(add(b.p, ball(), b.r * .7), add(b.v.map(x => x * .7), add(away, ball(), .15), rnd(.9, .4)), rnd(1.2, .4), 0, b.r * rnd(1.4, .5) + .006, K.gas); }
    }
  }
  // Rocks against moons
  for (const m of rocks.filter(b => b.role === "moon")) for (const b of rocks.slice()) {
    if (b === m || b.role === "clod" || !rocks.includes(m) || !rocks.includes(b) || b.role === "chunk" && b.km < m.km * .2) continue;
    const q = add(b.p, m.p, -1); if (len(q) > m.r + b.r * .5) continue;
    const E = .5 * P.massKg(b.km, b.rho) * (len(add(b.v, m.v, -1)) * P.KMS * 1e3) ** 2; m.hurt += E;
    if (b.role !== "moon") rocks.splice(rocks.indexOf(b), 1);
    if (m.hurt > P.bindingJ(m.km, m.rho) || b.role === "moon") { if (b.role === "moon") breakMoon(b, .25); breakMoon(m, .14 + Math.min(.25, b.km / m.km * .3)); }
    else { const n = norm(q), at = add(m.p, n, m.r); m.heat = Math.min(1.6, m.heat + .25 + m.hurt / P.bindingJ(m.km, m.rho)); flash(at, b.r * 2 + .04, 12); for (let i = 0; i < 700 * many; i++) put(at, add(m.v, norm(add(n, ball(), .8)), rnd(.3, .05)), rnd(14, 2), rnd(2.2, .3), .0015 + rnd(.002), K.spark); thump(.15); }
  }
  if (rub) {
    rubT += dt; const k = Math.max(1, Math.ceil(dt / .014)); let res;
    for (let i = 0; i < k; i++) { res = rub.step(dt / k, rubT > 2.2); for (const j of res.landed) { const p = [rub.p[j * 3], rub.p[j * 3 + 1], rub.p[j * 3 + 2]], n = norm(p); flash(p, .1, 2); for (let q = 0; q < 24 * many; q++) put(p, add(n.map(x => x * rnd(.5)), ball(), .25), rnd(2, .4), rnd(2.4, 1), .003, K.spark); } }
    for (let i = 0; i < rub.n; i++) rub.heat[i] = Math.max(.16, rub.heat[i] * Math.exp(-dt * .24));
    radius += ((rub.core.r > .22 ? rub.core.r : 0) - radius) * Math.min(1, dt * 6); if (rub.core.r > .22 && radius < .15) radius = .2;
    if (rubT > .5 && !rub.baked) { rub.baked = true; seed = [rnd(40), rnd(40), rnd(40)]; view.bake(seed, KINDS[kind].land); view.clearDyn(); }
    if (res.left < .02 || rubT > 9.5) {
      const left = []; for (let i = 0; i < rub.n; i++) if (rub.m[i]) left.push(i);
      left.sort((a, b) => rub.m[b] - rub.m[a]).slice(0, 30).forEach(i => { const p = [...rub.p.slice(i * 3, i * 3 + 3)]; if (len(p) > 1.5) rock(p, [...rub.v.slice(i * 3, i * 3 + 3)], rub.r[i] * .9 * P.R_KM, 4000, 0, "chunk", 1).m = 0; });
      rub = null; regrow = true; taken = 0; report(); say("A new planet. Give it a minute to cool.");
    }
  }
  for (const s of shocks) { s.age += dt; }
  shocks = shocks.filter(s => s.age < 2.2);
}

// ---- sound ----
let ac, noise;
function thump(a) {
  if (!sound) return; ac ??= new AudioContext(); if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd(1, -1); }
  const t = ac.currentTime, l = .6 + Math.min(3, a * 4), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), o = ac.createOscillator(), og = ac.createGain(); s.buffer = noise; f.type = "lowpass";
  f.frequency.setValueAtTime(900 - Math.min(500, a * 500), t); f.frequency.exponentialRampToValueAtTime(40, t + l); g.gain.setValueAtTime(Math.min(.7, .12 + a), t); g.gain.exponentialRampToValueAtTime(.001, t + l); s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + l);
  o.frequency.setValueAtTime(85, t); o.frequency.exponentialRampToValueAtTime(26, t + l); og.gain.setValueAtTime(Math.min(.6, .1 + a), t); og.gain.exponentialRampToValueAtTime(.001, t + l); o.connect(og).connect(ac.destination); o.start(t); o.stop(t + l);
}

// ---- pointer: tap the planet to hit it, drag the planet to turn it, drag from space to throw ----
let ptrs = new Map(), mode = null, start, aimV = null, line = null, lineC = [1, .8, .4], hold = 0, pinch = 0, moved = 0;
const at = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
function onPlanet([x, y]) { const d = view.ray(x, y), o = view.eye, b = dot(o, d), q = b * b - dot(o, o) + 1; if (q < 0) return null; return norm(rotY(add(o, d, -b - Math.sqrt(q)), -spin)); }
function inSpace([x, y]) { const d = view.ray(x, y), o = view.eye; return add(o, d, -dot(o, view.fwd) / dot(d, view.fwd)); }
canvas.addEventListener("contextmenu", e => e.preventDefault());
canvas.addEventListener("pointerdown", e => {
  try { canvas.setPointerCapture(e.pointerId); } catch {} ptrs.set(e.pointerId, [e.clientX, e.clientY]); cam.vy = cam.vp = 0;
  if (ptrs.size === 2) { mode = "pinch"; line = aimV = null; clearTimeout(hold); const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); return; }
  moved = 0; start = at(e); const hit = onPlanet(start); mode = e.button === 2 || hit ? "turn" : "throw"; if (mode === "turn" && hit && e.button === 0) { mode = "tap"; hold = setTimeout(stream, 420, e.pointerId); }
});
function stream(id) { if (mode !== "tap" && mode !== "stream" || !ptrs.has(id)) return; mode = "stream"; const r = canvas.getBoundingClientRect(), p = ptrs.get(id), d = onPlanet([(p[0] - r.left) / r.width, (p[1] - r.top) / r.height]); if (d && !paused) throwAt(norm(add(d, ball(), .06)), "shower", rnd(.3)); hold = setTimeout(stream, 130, id); }
canvas.addEventListener("pointermove", e => {
  const o = ptrs.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1];
  if (mode === "pinch") {
    const ids = [...ptrs.keys()], other = ptrs.get(ids.find(i => i !== e.pointerId)); ptrs.set(e.pointerId, [e.clientX, e.clientY]); const d = Math.hypot(e.clientX - other[0], e.clientY - other[1]); cam.want = Math.min(10, Math.max(1.8, cam.want * pinch / Math.max(d, 20))); pinch = d; turn(dx / 2, dy / 2); return;
  }
  ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
  if (mode === "tap" && moved > 9) { mode = "turn"; clearTimeout(hold); }
  if (mode === "turn") turn(dx, dy); else if (mode === "throw") plan(at(e));
});
function turn(dx, dy) { const k = .0042 * cam.dist / 3.6; cam.yaw -= dx * k; cam.pitch = Math.max(-1.35, Math.min(1.35, cam.pitch + dy * k)); cam.vy = -dx * k * 60; cam.vp = dy * k * 60; }
function plan(to) {
  if (moved < 9) return; const a = inSpace(start), b = inSpace(to), d = add(b, a, -1), l = len(d), s = Math.min(7.5, l * 1.5); aimV = { p: a, v: d.map(x => x / (l || 1) * s), s };
  const r = P.predict(a, aimV.v, 1, moonsOf()); const f = new Float32Array(r.pts.length * 4); r.pts.forEach((p, i) => f.set([...p, i / Math.max(60, r.pts.length)], i * 4)); line = f; lineC = r.end === "hit" ? [2.2, .7, .25] : r.end === "orbit" ? [.5, 1.6, .9] : [.9, 1, 1.2];
  const tip = $("#aim"); tip.hidden = false; tip.textContent = `${(s * P.KMS).toFixed(0)} km/s, ${r.end === "hit" ? "hits" : r.end === "orbit" ? "orbits" : "flies past"}`; tip.style.left = to[0] * 100 + "%"; tip.style.top = to[1] * 100 + "%";
}
function up(e) {
  if (!ptrs.delete(e.pointerId)) return; clearTimeout(hold);
  if (mode === "pinch") { if (!ptrs.size) mode = null; return; }
  if (e.type !== "pointercancel") {
    if (mode === "tap") { const d = onPlanet(at(e)); if (d) fire(d); }
    else if (mode === "throw" && aimV) { const T = TOOLS[tool]; if (radius < .9 && !rub) ; else if (tool === "shower") for (let i = 0; i < 14; i++) rock(add(aimV.p, ball(), .12), add(aimV.v, ball(), .12), T.km * rnd(1.3, .6), T.rho, 0, "impactor"); else rock([...aimV.p], [...aimV.v], T.km, T.rho, T.kind, tool === "moon" ? "moon" : "impactor"); done(); }
    else if (mode === "throw") say("Drag from here to throw one. Let go to launch.");
  }
  mode = null; aimV = line = null; $("#aim").hidden = true;
}
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
canvas.addEventListener("wheel", e => { e.preventDefault(); cam.want = Math.min(9, Math.max(1.8, cam.want * Math.exp(e.deltaY * .0012))); }, { passive: false });
canvas.addEventListener("keydown", e => {
  const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[e.key];
  if (k) { cam.yaw += k[0]; cam.pitch = Math.max(-1.35, Math.min(1.35, cam.pitch + k[1])); e.preventDefault(); } else if (e.key === "Enter") { const d = onPlanet([.5, .5]); if (d) fire(d); } else if (e.key === "+" || e.key === "=") cam.want = Math.max(1.8, cam.want * .9); else if (e.key === "-") cam.want = Math.min(9, cam.want * 1.1);
});
addEventListener("keydown", e => { if (e.target.matches("input,select,button") || document.querySelector("dialog[open]")) return; if (e.key === " ") { e.preventDefault(); $("#pause").click(); } const t = Object.keys(TOOLS)[+e.key - 1]; if (t) pick(t); });

// ---- controls ----
let sayT; function say(t, ms = 4200) { const s = $("#say"); s.textContent = t; s.classList.add("on"); clearTimeout(sayT); sayT = setTimeout(() => s.classList.remove("on"), ms); }
let first = true; function done() { if (first) { first = false; $("#say").classList.remove("on"); } }
function pick(t) { tool = t; document.querySelectorAll("[data-tool]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tool === t)); const T = TOOLS[t], s = $("#size"); s.value = 1000 * Math.log(T.km / T.min) / Math.log(T.max / T.min); $("#speed").value = T.kms; show(); }
function show() {
  const T = TOOLS[tool], E = P.energyJ(T.km, T.rho, T.kms); $("#sizeV").textContent = `${T.km.toLocaleString("en-US")} km`; $("#speedV").textContent = `${T.kms} km/s`;
  $("#does").textContent = E >= P.BINDING ? "Enough to break the planet apart" : `Crater about ${near(P.craterKm(T.km, T.rho, T.kms))} km wide` + (tool === "shower" ? " each" : "");
}
document.querySelectorAll("[data-tool]").forEach(b => b.addEventListener("click", () => pick(b.dataset.tool)));
$("#size").addEventListener("input", e => { const T = TOOLS[tool], k = T.min * (T.max / T.min) ** (e.target.value / 1000); T.km = +k.toPrecision(2); show(); });
$("#speed").addEventListener("input", e => { TOOLS[tool].kms = +e.target.value; show(); });
$("#pause").addEventListener("click", e => { paused = !paused; $("#pause").textContent = paused ? "Play" : "Pause"; });
$("#slow").addEventListener("click", e => { slow = slow === 1 ? .2 : 1; e.currentTarget.setAttribute("aria-pressed", slow !== 1); });
$("#sound").addEventListener("click", e => { sound = !sound; e.currentTarget.setAttribute("aria-pressed", sound); if (sound) thump(.15); });
$("#new").addEventListener("click", () => newWorld()); $("#kind").addEventListener("change", e => newWorld(+e.target.value));
$("#moonBtn").addEventListener("click", () => { if (rocks.filter(b => b.role === "moon").length < 6) addMoon(rnd(2200, 1000), rnd(2.9, 1.95)); });
$("#help").addEventListener("click", () => $("#how").showModal()); $("#how").addEventListener("click", e => { if (e.target.id === "how" || e.target.closest("[data-close]")) $("#how").close(); });

// ---- loop ----
const R = new Float32Array(260 * 8), C = new Float32Array(900 * 8), shock = new Float32Array(24), shockI = new Float32Array(12), light = new Float32Array(24), lightC = new Float32Array(18), moonU = new Float32Array(24);
let last = 0, ema = 16, good = 0, wait = 4, coolT = 0, pushLift = 0;
function frame(now) { requestAnimationFrame(frame); tick(now); }
function tick(now) {
  if (document.hidden) { last = now; return; }
  const raw = Math.max(0, now - last); last = now; const real = Math.min(.05, raw / 1000); tune(raw);
  dip += (1 - dip) * Math.min(1, real * 1.1); const run = paused ? 0 : real * RATE * slow * (reduce ? 1 : dip); time += real; sim += run;
  const pace = run / RATE; // seconds of play
  if (run) { spin += pace * .02; step(run);
    melt *= Math.exp(-pace * (melt > .5 ? .1 : .15)); if (melt < .003) melt = 0; dustAir *= Math.exp(-pace * .03);
    if (regrow) { radius += (1 - radius) * Math.min(1, pace * 1.2); if (melt < .3) { sea = Math.max(KINDS[kind].sea, -.9) === KINDS[kind].sea ? Math.min(0, Math.max(sea, -.9) + pace * .05) : KINDS[kind].sea; cover = Math.min(KINDS[kind].cover, cover + pace * .04); if (melt < .01 && sea >= KINDS[kind].sea && cover >= KINDS[kind].cover) { regrow = false; radius = 1; } } }
    coolT += pace; if (coolT > .05) { view.cool(coolT); coolT = 0; }
  }
  if (marks.length) { view.stamp(marks); marks = []; }
  if (en) { view.emit(st, mt, en, sim, longest); en = 0; longest = 0; }
  // camera
  if (!ptrs.size) { const k = Math.exp(-real * 3); cam.yaw += cam.vy * real + (reduce ? 0 : real * .012); cam.pitch = Math.max(-1.35, Math.min(1.35, cam.pitch + cam.vp * real)); cam.vy *= k; cam.vp *= k; }
  cam.dist += (cam.want * (rub ? 1.35 : 1) - cam.dist) * Math.min(1, real * (rub ? 1.5 : 7)); shake *= Math.exp(-real * 2.6); white *= Math.exp(-real * 4.5);
  const sh = reduce ? 0 : shake * .028, wob = [Math.sin(time * 61) * sh, Math.sin(time * 73 + 2) * sh, Math.sin(time * 53 + 4) * sh];
  const eye = [Math.cos(cam.pitch) * Math.sin(cam.yaw) * cam.dist, Math.sin(cam.pitch) * cam.dist, Math.cos(cam.pitch) * Math.cos(cam.yaw) * cam.dist];
  view.resize(); view.shift = shift; view.camera(add(eye, wob), wob, .74); 
  // pack
  let rn = 0, cn = 0; const put8 = (A, i, p, r, sd, h, k, g) => { A[i * 8] = p[0]; A[i * 8 + 1] = p[1]; A[i * 8 + 2] = p[2]; A[i * 8 + 3] = r; A[i * 8 + 4] = sd; A[i * 8 + 5] = h; A[i * 8 + 6] = k; A[i * 8 + 7] = g; };
  for (const b of rocks) { if (b.r > .03 && rn < 259) put8(R, rn++, b.p, b.r, b.seed, b.heat, b.kind, b.ang); else if (cn < 899) put8(C, cn++, b.p, Math.max(b.r, b.role === "impactor" ? .006 : .0025), b.seed, b.heat, b.kind, b.ang); }
  if (rub) for (let i = 0; i < rub.n && cn < 899; i++) if (rub.m[i]) put8(C, cn++, [rub.p[i * 3], rub.p[i * 3 + 1], rub.p[i * 3 + 2]], rub.r[i] * 1.18, rub.seed[i], rub.heat[i], 0, rub.seed[i] + rubT * (rub.seed[i] % 2 - 1));
  shock.fill(0); shockI.fill(0); shocks.forEach((s, i) => { shock.set([...s.d, s.age * 1.6], i * 4); shockI[i * 2] = s.i * Math.max(0, 1 - s.age * 1.6 / s.top) ** 1.5; });
  light.fill(0); lightC.fill(0); let li = 0; for (const f of flashes) f.i *= Math.exp(-real * f.k * (run ? 1 : 0)); flashes = flashes.filter(f => f.i > .003);
  const L = (p, i, c) => { if (li > 5) return; light.set([...rotY(p, -spin), i], li * 4); lightC.set(c, li * 3); li++; };
  for (const f of flashes) L(f.p.map(x => x * 1.12), f.i, [1, .62, .32]); for (const b of rocks) if (b.role === "impactor" && b.heat > .3 && li < 6) L(b.p, b.heat * .004 + b.r * b.heat * .05, [1, .5, .2]);
  moonU.fill(0); moonsOf().forEach((b, i) => moonU.set([...b.p, b.m], i * 4));
  view.moveParticles(run, { mass: 1, solid: rub ? radius : 1, moons: moonU, now: sim });
  const bt = KINDS[kind].beta, murk = Math.min(1, dustAir + melt * .7), beta = [bt[0] + (4.2 - bt[0]) * murk, bt[1] + (2.3 - bt[1]) * murk, bt[2] + (1.1 - bt[2]) * murk].map(x => x * (regrow || rub ? .8 : 1));
  view.draw({ spin, radius, sea, melt, time, kind, cover: cover * (1 - .6 * dustAir), cloudSpin: -time * .004, beta, rocks: R, rockN: rn, chunks: C, chunkN: cn, shock, shockI, light, lightC, line, lineC, white });
}
// Keep it smooth: drop resolution when frames run long, and try going back up after a while.
const cap = () => { view.maxScale = Math.min(devicePixelRatio || 1, mobile ? 1.75 : 2, Math.sqrt((mobile ? 1.1e6 : 2.6e6) / (innerWidth * innerHeight))); view.scale = Math.min(view.scale, view.maxScale); }; cap(); addEventListener("resize", cap);
function tune(ms) {
  if (ms > 250 || ms < 1) return; ema += (ms - ema) * .06;
  if (ema > 21 && view.scale > .7) { view.scale = Math.max(.7, view.scale * .85); ema = 16; good = 0; wait = Math.min(60, wait * 2); }
  else if (ema < 17.6) { good += ms / 1000; if (good > wait && view.scale < view.maxScale) { view.scale = Math.min(view.maxScale, view.scale * 1.12); good = 0; } } else good = 0;
}
canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); $("#fail").hidden = false; });
let shift = 0; const lift = () => { shift = ($(".dock").offsetHeight + 16 - 50) / innerHeight * .85; }; addEventListener("resize", lift);
let wasPort = null; addEventListener("resize", () => { const p = innerWidth < innerHeight; if (p !== wasPort) { wasPort = p; cam.want = fit(); } }); wasPort = innerWidth < innerHeight; cam.want = fit(); cam.dist = cam.want * 1.25;
if (location.hostname === "localhost") window.__planet = { view, cam, TOOLS, throwAt, fire, shatter, newWorld, pick, get rocks() { return rocks; }, get rub() { return rub; }, get melt() { return melt; }, get radius() { return radius; }, set paused(v) { paused = v; }, step, run: (s, fps = 60) => { for (let i = 0; i < s * fps; i++) tick(last + 1000 / fps); last = performance.now(); }, bench: n => { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < n; i++) { tick(last + 16.7); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } last = performance.now(); return Math.round((performance.now() - t) / n * 10) / 10; }, stats: () => ({ ema, scale: view.scale, live: view.live, rocks: rocks.length, radius, melt, taken, sea }) };
newWorld(0); pick("asteroid"); lift(); last = performance.now(); requestAnimationFrame(frame);
say("Tap the planet to hit it. Drag from empty space to throw one.", 9000);
if (!reduce) setTimeout(() => { if (first) { view.resize(); const d = onPlanet([.56, .46]); if (d) { throwAt(d, "asteroid"); first = true; } } }, 1200);
