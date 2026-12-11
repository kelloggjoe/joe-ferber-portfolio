import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../weather/lib/radar.js";
import { Scene, sunPosition, fromForecast, lab, rgb } from "../weather/lib/scene.js";
import { condition, wind, clock, rows, icon } from "../weather/lib/conditions.js";
import { Painter, STRIDE, broken } from "../weather/lib/painter.js";
import { sunElevation } from "../trains/lib/sky.js";

const block = (bearing, km, dbz, half = 8) => {
  const r = new Float32Array(R.RASTER ** 2), [px, py] = R.project(...R.destination(bearing, km)).map(Math.round);
  for (let y = py - half; y <= py + half; y++) for (let x = px - half; x <= px + half; x++) r[y * R.RASTER + x] = dbz;
  return r;
};

test("radar colors decode to the right reflectivity", () => {
  assert.equal(R.dbzOf(0x51, 0x8b, 0xbb), 13); // palette entry 90
  assert.equal(R.dbzOf(0xff, 0xe2, 0x00), -32 + 145 / 2); // first yellow
  assert.equal(R.dbzOf(0x52, 0x8c, 0xbb), 13, "a pixel with canvas noise still matches");
  assert.equal(R.dbzOf(0x9d, 0xa5, 0xb4), 0, "gray clutter is ignored");
  assert.equal(R.dbzOf(0xff, 0xe2, 0x00, 0), 0, "transparent is dry");
});

test("the four tiles cover 150 km around Chicago", () => {
  for (let b = 0; b < 360; b += 15) {
    const [x, y] = R.project(...R.destination(b, 150));
    assert.ok(x > 0 && y > 0 && x < R.RASTER && y < R.RASTER, `bearing ${b}: ${x}, ${y}`);
  }
});

test("rain is found where it is", () => {
  const n = R.nearestRain(block(225, 80, 40));
  assert.ok(n.km > 55 && n.km < 80, `${n.km}`);
  assert.equal(R.compass(n.bearing), "southwest");
  assert.equal(R.nearestRain(new Float32Array(R.RASTER ** 2)), null);
  const g = R.polar(block(270, 60, 50));
  assert.ok(R.samplePolar(g, 270, 60) > 0.7);
  assert.equal(R.samplePolar(g, 90, 60), 0);
});

test("clutter is dropped, rain patches are kept", () => {
  const lone = new Float32Array(R.RASTER ** 2);
  for (const i of [90000, 90003, 92560, 140000]) lone[i] = 42;
  assert.ok(R.despeckle(lone).every((v) => v === 0));
  const patch = R.despeckle(block(270, 60, 30, 5));
  assert.ok(R.nearestRain(patch));
});

test("storm motion comes out in the right direction and speed", () => {
  const before = block(270, 100, 45, 12), now = block(270, 70, 45, 12); // 30 km east in 30 minutes
  const [e, n] = R.motion(now, before, 30);
  assert.ok(e > 45 && e < 75 && Math.abs(n) < 16, `${e}, ${n}`);
  assert.equal(R.motion(new Float32Array(R.RASTER ** 2), before, 30), null);
});

test("the sun is where it should be", () => {
  const d = new Date(Date.UTC(2026, 5, 21, 17, 50));
  assert.ok(Math.abs(sunPosition(d).el - sunElevation(d, 41.884, -87.585)) < 0.6);
  assert.ok(sunPosition(new Date(Date.UTC(2026, 5, 21, 23, 0))).az > 260, "evening sun is in the west");
  assert.ok(sunPosition(new Date(Date.UTC(2026, 5, 21, 13, 0))).az < 100, "morning sun is in the east");
});

test("a storm darkens the sky where the radar says, and only there", () => {
  const A = 1.6, dry = new Scene(A, 3), wet = new Scene(A, 3), w = { el: 30, az: 180, cloud: 0.2 };
  dry.set(w); wet.set({ ...w, radar: R.polar(block(290, 40, 52, 12)) });
  const x = ((290 - 270) / wet.fov) * A, t = wet.tOf(40);
  assert.ok(wet.sky(x, t)[0] < dry.sky(x, t)[0] - 0.1);
  assert.ok(Math.abs(wet.sky(-0.6, t)[0] - dry.sky(-0.6, t)[0]) < 0.03);
  assert.ok(wet.grid(wet.curtain, x, 0.1) > 0.4, "rain hangs below the cloud");
  assert.ok(wet.grid(wet.curtain, x, 0.95) < 0.05, "but not above it");
});

test("a closer storm sits higher on the canvas", () => {
  const top = (km) => {
    const s = new Scene(1.6, 3);
    s.set({ radar: R.polar(block(270, km, 50, 10)) });
    for (let t = 1; t > 0; t -= 0.02) if (s.grid(s.base, 0, t) > 0.3) return t;
    return 0;
  };
  assert.ok(top(30) > top(70) && top(70) > top(110), `${top(30)} ${top(70)} ${top(110)}`);
});

test("rain overhead reaches the paint", () => {
  const s = new Scene(0.8, 1), p = new Painter(s, 5);
  assert.equal(p.weather(1).length, 0);
  s.set({ radar: R.polar(new Float32Array(R.RASTER ** 2).fill(40)) });
  assert.ok(p.weather(1).length / STRIDE > 100);
});

test("every stroke is finite, in every kind of weather", () => {
  const radar = R.polar(R.squall(20));
  for (const A of [2.1, 1.6, 0.8, 0.46]) for (const w of [{}, { el: -20 }, { el: 3, az: 284, fog: 0.8 }, { radar, snow: true, tempF: 5, wind: 40 }, { radar, cloud: 1 }]) {
    const s = new Scene(A, 2); s.set(w);
    const p = new Painter(s, 9);
    let n = 0;
    for (const stage of p.stages()) for (const q of stage()) { n += q.length / STRIDE; assert.equal(q.length % STRIDE, 0); assert.ok(q.every(Number.isFinite)); }
    assert.ok(n > 4000 && n < 40000, `${n} strokes`);
    assert.ok(p.touch(200, 1).every(Number.isFinite));
    const spots = p.sweep(), q = [];
    for (const sp of spots) p.place(q, sp);
    assert.ok(spots.length > 3000 && q.length === spots.length * STRIDE && q.every(Number.isFinite));
  }
});

test("broken color keeps its value", () => {
  let seed = 1; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const c = lab("8794ae");
  for (let i = 0; i < 500; i++) assert.ok(Math.abs(broken(c, r)[0] - c[0]) < 0.08);
  assert.deepEqual(rgb(lab("8794ae")).map((v) => Math.round(v * 255)), [0x87, 0x94, 0xae]);
});

test("Willis and Hancock stay in frame on any screen", () => {
  for (const A of [0.42, 0.46, 0.6, 0.8, 1.3, 1.6, 2.2]) {
    const s = new Scene(A);
    for (const shape of ["willis", "hancock"]) { const b = s.towers.find((t) => t.shape === shape); assert.ok(Math.abs(b.x) + b.w < A / 2, `${shape} at ${A}`); }
  }
});

test("a missing forecast still makes a scene", () => {
  const w = fromForecast(null, new Date(Date.UTC(2026, 11, 11, 18)));
  assert.equal(w.month, 12);
  new Scene(1.6).set(w);
});

test("the widget reads the weather in plain words", () => {
  assert.equal(condition(0).text, "Clear");
  assert.equal(condition(0, true).icon, "moon");
  assert.equal(condition(95).icon, "storm");
  assert.equal(wind(12.4, 350), "N 12 mph");
  assert.equal(clock("2026-12-11T16:19"), "4:19 PM");
  assert.equal(clock("2026-12-11T00:05"), "12:05 AM");
  const r = rows({ apparent_temperature: 21.6, visibility: 17000 }, { precipitation_probability_max: [0] }, "Here");
  assert.deepEqual(r, [["Feels like", "22°"], ["Visibility", "10+ miles"], ["Chance of rain or snow", "0%"], ["Rain nearby", "Here"]]);
  assert.deepEqual(rows(null, null, "Unavailable"), [["Rain nearby", "Unavailable"]]);
  for (const k of ["sun", "moon", "part", "cloud", "rain", "snow", "storm", "fog"]) assert.ok(!icon(k).includes("NaN"));
});

test("the homepage and the weather page load the same version of the engine", async () => {
  const { readFileSync } = await import("node:fs");
  const versions = (f) => new Set([...readFileSync(new URL(f, import.meta.url), "utf8").matchAll(/(?:lib\/\w+|preview|app)\.js\?v=(\d+)/g)].map((m) => m[1]));
  assert.deepEqual([...versions("../index.html")], [...versions("../weather/index.html")]);
});
