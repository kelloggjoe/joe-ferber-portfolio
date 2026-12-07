import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { project } from "../trains/lib/route.js";
import { createCity, isoX, isoY, fromIso } from "../trains/lib/city.js";

const net = JSON.parse(readFileSync(new URL("../trains/data/network.json", import.meta.url)));
const city = createCity(net);
const at = (lat, lon) => project(lat, lon, net.origin);

test("iso projection round-trips on the ground", () => {
  for (const [x, y] of [[0, 0], [10135, -221], [-12000, 15000]]) {
    const p = fromIso(isoX(x, y), isoY(x, y));
    assert.ok(Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6);
  }
});

test("zones land where Chicago has them", () => {
  const zone = (lat, lon) => { const p = at(lat, lon); return city.zoneAt(p.x, p.y); };
  assert.equal(zone(41.8819, -87.6278), "loop");
  assert.equal(zone(41.93, -87.633), "park"); // Lincoln Park
  assert.equal(zone(41.90, -87.55), "water");
  assert.equal(zone(41.978, -87.91), "airport");
  assert.equal(zone(41.91, -87.68), "dense"); // Wicker Park
  assert.equal(zone(41.75, -87.72), "bungalow");
});

test("blocks grow the same buildings every time", () => {
  const b = city.block(-30, 12);
  const a = JSON.stringify(city.contents(b, 0).objs);
  b.content = [null, null, null, null];
  assert.equal(JSON.stringify(city.contents(b, 0).objs), a);
  assert.ok(city.contents(b, 0).objs.some((o) => o.k === "box"));
});

test("nothing is built in the lake or on the 'L'", () => {
  let checked = 0;
  for (let i = -40; i <= 15; i += 3) {
    for (let j = -60; j <= 60; j += 4) {
      const b = city.block(i, j);
      if (b.zone === "water") continue;
      for (const o of city.contents(b, 0).objs) {
        if (o.k !== "box" || o.z0) continue;
        const cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2;
        assert.ok(!city.inLake(cx, cy), `building in the lake at ${cx},${cy}`);
        assert.ok(city.clear(cx, cy, 0), `building on a corridor at ${cx},${cy}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 1000);
});

test("track levels: the State Street subway, Dan Ryan median, the Loop up top", () => {
  const near = (lat, lon, line) => {
    const p = at(lat, lon);
    let best = null, d = Infinity;
    for (const t of net.tracks) {
      if (!t.l.includes(line)) continue;
      for (let i = 0; i < t.pts.length; i += 2) {
        const e = Math.hypot(t.pts[i] - p.x, t.pts[i + 1] - p.y);
        if (e < d) { d = e; best = t; }
      }
    }
    return city.trackLevel(best);
  };
  assert.equal(near(41.8840, -87.6278, "red"), "sub");
  assert.equal(near(41.7800, -87.6305, "red"), "grade");
  assert.equal(near(41.8857, -87.6308, "brn"), "el");
});
