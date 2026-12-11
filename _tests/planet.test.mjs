import { test } from "node:test";
import assert from "node:assert/strict";
import { grid, nearest } from "../planet/lib/grid.js";
import { Planet, GROUND, AIR, sunlight, crater, miami, declination, cellWidth, lapse, DEFAULTS } from "../planet/lib/sim.js";
import { encode, decode, addEdit, replay } from "../planet/lib/share.js";

const run = (p, days) => { for (let i = 0; i < days; i++) p.step(); return p; };
const at = (lat, lon) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return nearest(GROUND, Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)); };
const band = (z, lo, hi) => { let s = 0, n = 0; z.forEach((v, i) => { const l = -87.5 + i * 5; if (l >= lo && l <= hi) { s += v; n++; } }); return s / n; };
const rock = (p) => { let v = 0; for (let i = 0; i < p.h.length; i++) v += p.h[i] * GROUND.area[i]; return v; };
const east = (p, lo, hi) => { let s = 0, n = 0; for (let i = 0; i < AIR.n; i++) { const l = AIR.lat[i] * 57.3; if (l < lo || l > hi) continue; const x = AIR.pos[i * 3], z = AIR.pos[i * 3 + 2], d = Math.hypot(x, z); s += (p.wind[i * 3] * z - p.wind[i * 3 + 2] * x) / d; n++; } return s / n; };
const base = run(new Planet(1), 360 * 6), S = base.stats(); // an Earth-like planet after six years

test("the grid covers the sphere and neighbors agree", () => {
  for (const g of [AIR, GROUND]) {
    assert.ok(Math.abs(g.area.reduce((a, b) => a + b) - 4 * Math.PI) < 1e-9);
    assert.equal([...g.deg].filter((d) => d === 5).length, 12);
    for (let i = 0; i < g.n; i += 97) for (let k = 0; k < g.deg[i]; k++) { const j = g.nbr[i * 6 + k]; assert.ok([...g.nbr.slice(j * 6, j * 6 + 6)].includes(i)); }
  }
  assert.equal(nearest(GROUND, ...GROUND.pos.slice(3000, 3003), 7), 1000);
});

test("sunlight follows tilt and season", () => {
  assert.ok(Math.abs(sunlight(0, 0, 100) - 1361 / Math.PI) < 1, "equator at equinox");
  assert.equal(sunlight(1.5, -0.4, 100), 0, "polar night");
  assert.ok(sunlight(1.5, 0.4, 100) > sunlight(0, 0.4, 100), "polar summer gets more than the equator");
  assert.ok(Math.abs(declination({ tilt: 30 }, 170) * 57.2958 - 30) < 0.01, "the sun reaches the tilt at solstice");
});

test("default planet settles near Earth's climate", () => {
  assert.ok(S.temp > 10 && S.temp < 19, `mean ${S.temp} °C`);
  assert.ok(S.ocean > 60 && S.ocean < 71, `ocean ${S.ocean}%`);
  assert.ok(S.rain > 600 && S.rain < 1400, `rain ${S.rain} mm`);
  assert.ok(Math.abs(S.inn - S.out) < 6, `imbalance ${S.inn - S.out}`);
  assert.ok(band(S.zt, -10, 10) - band(S.zt, 75, 90) > 25, "equator much warmer than pole");
  assert.ok(band(S.zp, -5, 5) > 1.6 * band(S.zp, 18, 32), "rain belt at the equator");
});

test("no field ever goes bad", () => {
  for (const k of ["h", "t", "T", "q", "snow", "ice", "veg", "Q", "wind"]) assert.ok(base[k].every(Number.isFinite), k);
  assert.ok(base.q.every((x) => x >= 0));
});

test("moisture is conserved: rain matches evaporation", () => {
  const p = new Planet(3); run(p, 60); p.evapTotal = p.rainTotal = 0;
  const held = () => p.q.reduce((s, x, i) => s + x * AIR.area[i], 0), q0 = held(); run(p, 120);
  assert.ok(Math.abs(p.evapTotal - p.rainTotal - (held() - q0)) / p.evapTotal < 1e-3);
});

test("a planet tipped past 54 degrees has warmer poles than equator", () => {
  const s = run(new Planet(1, { tilt: 90 }), 360 * 5).stats();
  assert.ok(band(s.zt, 70, 90) > band(s.zt, -10, 10) + 3);
});

test("draining half the sea dries the planet without freezing it", () => {
  const s = run(new Planet(1, { water: 1300 }), 360 * 6).stats();
  assert.ok(s.ocean < S.ocean - 8 && s.rain < S.rain && s.temp > -5, `${s.temp} °C, ${s.rain} mm, ${s.ocean}%`);
});

test("more CO2 warms it", () => {
  const s = run(new Planet(1, { co2: 560 }), 360 * 6).stats();
  assert.ok(s.temp - S.temp > 1.5 && s.temp - S.temp < 7, `${s.temp - S.temp} °C per doubling`);
});

test("a dim sun freezes it, and the old sun doesn't thaw it", () => {
  const p = run(new Planet(1, { sun: 82 }), 360 * 10);
  assert.ok(p.stats().ice > 95, `ice ${p.stats().ice}%`);
  p.p.sun = 100; run(p, 360 * 8);
  assert.ok(p.stats().temp < S.temp - 20, `still frozen at ${p.stats().temp}`);
});

test("high ground is colder by the lapse rate", () => {
  const p = new Planet(1), c = at(0, 0); for (let i = 0; i < p.h.length; i++) p.h[i] = -3000;
  p.h[c] = 4000; p.seaLevel(); p.surface(0);
  const low = p.t[GROUND.nbr[c * 6]];
  assert.ok(Math.abs(low - p.t[c] - lapse(p.p) * (p.h[c] - p.sea)) < 1.5);
});

test("trade winds blow from the east, mid-latitude winds from the west, and backward spin flips both", () => {
  assert.ok(east(base, 8, 20) < -0.5 && east(base, 38, 52) > 0.5, `${east(base, 8, 20)} ${east(base, 38, 52)}`);
  const b = run(new Planet(1, { spin: -1 }), 60);
  assert.ok(east(b, 8, 20) > 0.5 && east(b, 38, 52) < -0.5);
  assert.ok(cellWidth({ day: 240 }) > cellWidth({ day: 24 }) && cellWidth({ day: 8 }) < cellWidth({ day: 24 }));
});

// A north-south ridge on a flat continent in the westerlies.
const ridge = (tall) => {
  const p = new Planet(1), { pos, lat } = GROUND;
  for (let i = 0; i < p.h.length; i++) {
    const lon = Math.atan2(pos[i * 3], pos[i * 3 + 2]) * 57.3, la = lat[i] * 57.3;
    p.h[i] = Math.abs(lon) < 26 && la > 25 && la < 65 ? 200 + (Math.abs(lon + 12) < 4 ? tall : 0) : -3700;
  }
  p.pace = 0; p.seaLevel(); p.surface(0); run(p, 360 * 2);
  const side = (a, b) => { let s = 0, n = 0; for (let i = 0; i < p.h.length; i++) { const lon = Math.atan2(pos[i * 3], pos[i * 3 + 2]) * 57.3, la = lat[i] * 57.3; if (lon > a && lon < b && la > 36 && la < 54) { s += p.yP[i < AIR.n ? i : 0] * (i < AIR.n); n += i < AIR.n; } } return s / n; };
  return { crest: side(-18, -8), lee: side(-5, 8) };
};
test("raising mountains makes a rain shadow", () => {
  const flat = ridge(0), tall = ridge(4500);
  assert.ok(tall.lee < flat.lee * 0.8, `lee side ${flat.lee} to ${tall.lee} mm`);
});

test("water is conserved: raising the sea floor raises the sea", () => {
  const p = new Planet(2), before = p.sea, c = p.h.indexOf(Math.min(...p.h));
  for (let k = 0; k < 8; k++) p.dab("raise", c, 2500, 800);
  assert.ok(p.sea > before + 5);
  let v = 0; for (let i = 0; i < p.h.length; i++) v += Math.max(0, p.sea - p.h[i]) * GROUND.area[i];
  assert.ok(Math.abs(v / 4 / Math.PI + p.iceVolume() - p.p.water) < 1);
});

test("rivers always run downhill and gather water", () => {
  let n = 0;
  for (let k = 0; k < base.count; k++) {
    const i = base.order[k], r = base.recv[i]; if (r < 0) continue; n++;
    assert.ok(base.h[r] < base.sea || base.fill[r] <= base.fill[i] + 1e-3);
  }
  assert.ok(n > 5000); assert.ok(S.river > 10000, `biggest river ${S.river} m³/s`);
});

test("erosion moves rock without making or losing any, and lowers peaks", () => {
  const p = run(new Planet(4), 360), v = rock(p), peak = Math.max(...p.h);
  for (let k = 0; k < 60; k++) { p.drain(); p.erode(50000); }
  assert.ok(Math.abs(rock(p) - v) < 0.5, `${rock(p) - v}`);
  assert.ok(Math.max(...p.h) < peak - 50);
});

test("wet land erodes faster than dry land", () => {
  const cut = (mm) => { const p = new Planet(4); p.pAnn.fill(mm); p.drain(); const h = p.h.slice(); p.erode(50000); let s = 0; for (let i = 0; i < h.length; i++) if (h[i] > p.sea) s += Math.max(0, h[i] - p.h[i]); return s; };
  assert.ok(cut(2000) > 1.5 * cut(200));
});

test("asteroids: bigger rock, bigger crater; weaker gravity, bigger crater; rock conserved; dust cools", () => {
  assert.ok(crater(100, 9.8).diameter > crater(50, 9.8).diameter && crater(50, 4).diameter > crater(50, 9.8).diameter);
  const ten = crater(10, 9.8).diameter; assert.ok(ten > 90 && ten < 220, `10 km rock leaves ${ten} km`);
  const p = run(new Planet(1), 360), v = rock(p), t = p.stats().now, c = at(20, 40), h = p.h[c];
  p.impact(c, 60);
  assert.ok(p.h[c] < h - 500); assert.ok(Math.abs(rock(p) - v) < 0.5);
  run(p, 200); assert.ok(p.stats().now < t - 1.5, `${t} to ${p.stats().now}`);
  for (let i = 0; i < GROUND.n; i++) assert.ok(Number.isFinite(p.h[i]));
});

test("plants need both warmth and rain", () => {
  assert.ok(miami(25, 2000) > 5 * miami(25, 150) && miami(25, 2000) > 5 * miami(-10, 2000));
});

test("extreme settings don't break it", () => {
  for (const o of [{ water: 0 }, { water: 6000 }, { tilt: 90, day: 480, sun: 150, co2: 10000, gravity: 3 }, { tilt: 0, day: 6, sun: 50, co2: 10, gravity: 20 }]) {
    const p = run(new Planet(5, o), 120), s = p.stats();
    for (const k of ["temp", "now", "ocean", "ice", "rain", "sea"]) assert.ok(Number.isFinite(s[k]), `${k} ${JSON.stringify(o)}`);
    assert.ok(p.h.every(Number.isFinite));
  }
});

test("the same seed and edits give the same land, and a link carries them", () => {
  const edits = []; addEdit(edits, { tool: "raise", cell: 900, km: 800, n: 3 }); addEdit(edits, { tool: "raise", cell: 900, km: 800, n: 3 }); addEdit(edits, { tool: "asteroid", cell: 40000, km: 45, n: 1 }); addEdit(edits, { tool: "volcano", cell: 12000, km: 20, n: 1 });
  assert.equal(edits.length, 3, "repeat dabs merge");
  const back = decode(encode({ seed: 4000000000, p: { ...DEFAULTS, tilt: 61.5, spin: -1 }, edits }));
  assert.deepEqual(back, { seed: 4000000000, p: { ...DEFAULTS, tilt: 61.5, spin: -1 }, edits });
  const a = new Planet(9), b = new Planet(9); replay(a, edits); replay(b, back.edits); assert.deepEqual(a.h, b.h);
  assert.notDeepEqual(new Planet(9).h, new Planet(10).h);
  assert.equal(decode("nonsense!"), null); assert.equal(decode(""), null);
});

test("undo restores the land exactly", () => {
  const p = new Planet(6), h = p.h.slice(), s = p.save(); p.dab("raise", 500, 900, 900); p.impact(800, 40); p.load(s);
  let worst = 0; for (let i = 0; i < h.length; i++) worst = Math.max(worst, Math.abs(h[i] - p.h[i]));
  assert.ok(worst < 1, `${worst}`);
});
