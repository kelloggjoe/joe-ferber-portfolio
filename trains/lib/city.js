// The city view: Chicago drawn as a little isometric model, block by block.
//
// Nothing here is real building data. The city is grown from rules on
// Chicago's street grid (8 blocks to the mile north-south, 16 east-west):
// towers in the Loop, a wall of high-rises along the lakefront, three-flats
// and storefronts near downtown, bungalows farther out, warehouses along
// the river. Parks, expressways, the river, the lake and a short list of
// landmarks are placed by hand (city-data.js). Every block is seeded from
// its grid position, so the same block always grows the same buildings.
//
// Positions are map meters (x east, y south), as in route.js. The iso
// plane: X = (x - y)·cos45, Y = (x + y)·cos45/2 - z·ISO_Z, so north runs up
// and to the right and the lake sits along the lower right.

import { project } from "./route.js";
import { RIVER } from "./eggs.js";
import {
  PARKS, LAKEFRONT, AIRPORTS, INDUSTRY, RAILYARDS, LOOP, CORE, EXPRESSWAYS, DIAGONALS, LANDMARKS,
  EVANSTON_CORE, CAMPUS, EVANSTON_SOUTH,
} from "./city-data.js";

export const ISO_C = Math.SQRT1_2;
export const ISO_Z = 0.85;
const MAX_Z = 540; // Willis Tower's antennas
const MILE = 1609;
const GX = 10135; // State Street
const GY = -221; // Madison Street
const SX = MILE / 16;
const SY = MILE / 8;

export const isoX = (x, y) => (x - y) * ISO_C;
export const isoY = (x, y, z = 0) => (x + y) * ISO_C * 0.5 - z * ISO_Z;
export function fromIso(X, Y) {
  const a = X / ISO_C;
  const b = (2 * Y) / ISO_C;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

// ---------------------------------------------------------------------------
// Seeded randomness

export function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const mod = (a, n) => ((a % n) + n) % n;

// Smooth 0..1 noise on a 160 m lattice, for groves and lawns in the parks.
function noise(x, y) {
  const s = 160;
  const gx = Math.floor(x / s), gy = Math.floor(y / s);
  const fx = x / s - gx, fy = y / s - gy;
  const v = (i, j) => hash(gx + i, gy + j, 77) / 4294967296;
  const sm = (t) => t * t * (3 - 2 * t);
  const a = v(0, 0) + (v(1, 0) - v(0, 0)) * sm(fx);
  const b = v(0, 1) + (v(1, 1) - v(0, 1)) * sm(fx);
  return a + (b - a) * sm(fy);
}

// ---------------------------------------------------------------------------
// Colour

const WALLS = {
  brick: ["#b55b45", "#a44f3d", "#c06a4f", "#8e5440", "#c98f6b", "#b7704f", "#9b4c3c"],
  light: ["#d4b48a", "#e2d6bb", "#d9a79c", "#cdbb9c", "#e8dcc4"],
  grey: ["#bdb6a6", "#b2ab9b", "#c7c0b0"],
  frame: ["#d9cfb8", "#a9b8c4", "#c9b28f", "#8fa39a", "#d6a77a", "#e6e1d3", "#b7c4a4"],
  bungalow: ["#b5683f", "#9a5a3a", "#c48a5a", "#a86a4a", "#8a4d35", "#c79a6a"],
  glass: ["#6e9cc4", "#5b84ae", "#86b3d3", "#4c6d8c", "#7fa6a8", "#5f7e98"],
  concrete: ["#d8d3c8", "#c9c3b6", "#e6e1d6", "#b7b1a5", "#cfc6b4"],
  dark: ["#3a4049", "#454b52", "#2f353d"],
  leafy: ["#efe9dc", "#d9d2bf", "#b9c4b0", "#a9b8c4", "#c98f6b", "#e3d6b4", "#9fae9a", "#b55b45", "#d6c3a8"],
  plain: ["#b9b3a6", "#a99f8f", "#c8b89b", "#9da3a8", "#b2654b", "#c4bcae"],
};
const ROOFS = ["#8c8a85", "#9b9891", "#b3b0a8", "#7e7b76", "#c8c5bd", "#a7a39b"];
const SHINGLES = ["#7a5546", "#6a6e77", "#8b4a3a", "#5d5a55", "#7d6a5a"];
const AWNINGS = ["#c8463d", "#2f7d5b", "#2f5f9e", "#d99a2b", "#7b3d8c", "#2a2a2a"];
const LAMP = "#ffd98a";
const CARS = ["#c8463d", "#2f5f9e", "#e9e6df", "#3a3d42", "#9aa0a6", "#d99a2b", "#2f7d5b", "#6b2f3a"];

const GROUND = {
  street: "#a6a39c", parkway: "#9fc26b", sidewalk: "#d7d3ca", alley: "#b3afa7",
  yard: "#a8c777", yardB: "#9fc46e", plaza: "#cdc8be", ind: "#b8b3a8", rail: "#a89c88",
  grass: "#92c25b", cem: "#a2c57e", concrete: "#c6c3bb", runway: "#7a7874",
  water: "#4fb3c2", lake: "#5ab9d0", shallow: "#8bd3dc", wave: "#d2f2f3", sand: "#e9d8a6",
  xway: "#8c8a86", lane: "#f1eee6", field: "#5fae4a", dirt: "#c79363",
};

function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbHex([r, g, b]) {
  return `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)}`;
}

// Day is the palette as written. Dusk leans purple and warm; night drops
// everything toward navy so lit windows and streetlights carry the scene.
const PHASES = {
  day: { to: [0, 0, 0], k: 0, mul: 1 },
  dusk: { to: [74, 56, 110], k: 0.34, mul: 0.92 },
  night: { to: [10, 17, 40], k: 0.7, mul: 0.9 },
};
const PALETTES = new Map();
export function palette(phase = "day") {
  if (!PALETTES.has(phase)) PALETTES.set(phase, makePalette(phase));
  return PALETTES.get(phase);
}
function makePalette(phase) {
  const ph = PHASES[phase] || PHASES.day;
  const cache = new Map();
  const c = (hex, f = 1) => {
    const key = hex + f;
    let v = cache.get(key);
    if (v) return v;
    const rgb = hexRgb(hex).map((x) => Math.min(255, x * f * ph.mul));
    v = rgbHex(rgb.map((x, i) => x + (ph.to[i] - x) * ph.k));
    cache.set(key, v);
    return v;
  };
  return {
    phase, c,
    night: phase === "night",
    lit: phase === "night" ? "#ffd98a" : phase === "dusk" ? "#ffcf8a" : null,
    ink: phase === "night" ? "rgba(0,0,0,0.5)" : "rgba(48,40,56,0.42)",
    shadow: phase === "night" ? "rgba(0,0,0,0.25)" : "rgba(34,48,30,0.2)",
  };
}

// ---------------------------------------------------------------------------
// The city

export function createCity(net) {
  const origin = net.origin;
  const mLon = 111320 * Math.cos((origin[0] * Math.PI) / 180);
  const P = ([lat, lon]) => project(lat, lon, origin);
  const latOf = (y) => origin[0] - y / 110574;
  const rect = ([s, n, w, e]) => {
    const a = project(n, w, origin), b = project(s, e, origin);
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  };
  const inR = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

  // The lake polygon closes off far out east and south; push those corners
  // much farther so open water fills every view.
  const shore = net.lake.slice(0, -8);
  const lake = net.lake.map((v, i) => (i < net.lake.length - 8 ? v : Math.abs(v) > 50000 ? Math.sign(v) * 1e6 : v));
  const station = (name, line) => net.stations.find((s) => s.name === name && (!line || s.l.includes(line)));

  // The lake test runs for every block, so the polygon is cut into 25 m
  // bands of latitude, each holding where its edges cross.
  const bands = new Map();
  function crossings(y) {
    const k = Math.floor(y / 25);
    let xs = bands.get(k);
    if (xs) return xs;
    const yc = (k + 0.5) * 25;
    xs = [];
    for (let i = 0, j = lake.length - 2; i < lake.length; j = i, i += 2) {
      const xi = lake[i], yi = lake[i + 1], xj = lake[j], yj = lake[j + 1];
      if ((yi > yc) !== (yj > yc)) xs.push(((xj - xi) * (yc - yi)) / (yj - yi) + xi);
    }
    xs.sort((a, b) => a - b);
    bands.set(k, xs);
    return xs;
  }
  function inLake(x, y) {
    let n = 0;
    for (const cx of crossings(y)) if (cx < x) n++;
    return n % 2 === 1;
  }
  // Rough x of the shore at this latitude (the first edge from the west).
  const shoreX = (y) => crossings(y)[0] ?? Infinity;

  const SB = 500;
  const shoreCells = new Map();
  for (let i = 0; i + 3 < shore.length; i += 2) {
    const seg = [shore[i], shore[i + 1], shore[i + 2], shore[i + 3]];
    for (let cx = Math.floor(Math.min(seg[0], seg[2]) / SB); cx <= Math.floor(Math.max(seg[0], seg[2]) / SB); cx++) {
      for (let cy = Math.floor(Math.min(seg[1], seg[3]) / SB); cy <= Math.floor(Math.max(seg[1], seg[3]) / SB); cy++) {
        const k = cx * 100003 + cy;
        if (!shoreCells.has(k)) shoreCells.set(k, []);
        shoreCells.get(k).push(seg);
      }
    }
  }
  // Distance to the shoreline, looked up to 2 km away; farther is Infinity.
  function shoreDist(x, y) {
    let best = Infinity;
    const cx = Math.floor(x / SB), cy = Math.floor(y / SB);
    for (let dx = -4; dx <= 4; dx++) {
      for (let dy = -4; dy <= 4; dy++) {
        const segs = shoreCells.get((cx + dx) * 100003 + cy + dy);
        if (!segs) continue;
        for (const g of segs) {
          const d = segDist(x, y, g[0], g[1], g[2], g[3]);
          if (d < best) best = d;
        }
      }
    }
    return best;
  }

  function parkWidth(lat) {
    if (lat <= LAKEFRONT[0][0]) return LAKEFRONT[0][1];
    for (let i = 1; i < LAKEFRONT.length; i++) {
      const [la, wa] = LAKEFRONT[i - 1], [lb, wb] = LAKEFRONT[i];
      if (lat <= lb) return wa + ((wb - wa) * (lat - la)) / (lb - la);
    }
    return LAKEFRONT[LAKEFRONT.length - 1][1];
  }

  const parks = PARKS.map((p) => ({ ...rect(p.box), cemetery: !!p.cemetery, name: p.name }));
  const airports = AIRPORTS.map((a) => ({
    ...rect(a.box),
    runways: a.runways.map((r) => r.map(P).flatMap((q) => [q.x, q.y])),
    terminals: a.terminals.map(rect),
  }));
  const industry = INDUSTRY.map(rect);
  const rail = RAILYARDS.map(rect);
  const loop = rect(LOOP);
  const core = CORE.map(rect);
  const evCore = rect(EVANSTON_CORE);
  const campus = rect(CAMPUS);
  // The model covers the system plus a margin; beyond it is plain land.
  const aoi = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const t of net.tracks) {
    for (let i = 0; i < t.pts.length; i += 2) {
      aoi.x0 = Math.min(aoi.x0, t.pts[i] - 5000); aoi.x1 = Math.max(aoi.x1, t.pts[i] + 5000);
      aoi.y0 = Math.min(aoi.y0, t.pts[i + 1] - 5000); aoi.y1 = Math.max(aoi.y1, t.pts[i + 1] + 5000);
    }
  }
  const tallBox = [loop, ...core].reduce((a, r) => ({
    x0: Math.min(a.x0, r.x0), y0: Math.min(a.y0, r.y0), x1: Math.max(a.x1, r.x1), y1: Math.max(a.y1, r.y1),
  }), { ...loop });

  // Corridors: things buildings keep clear of. Ribbons also get drawn.
  const CB = 250;
  const corridors = new Map();
  const ribbons = [];
  function addCorridor(pts, hw, kind, draw = true) {
    if (draw) ribbons.push({ pts, hw, kind });
    const pad = hw + 60;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const seg = { ax: pts[i], ay: pts[i + 1], bx: pts[i + 2], by: pts[i + 3], hw, kind };
      const x0 = Math.floor((Math.min(seg.ax, seg.bx) - pad) / CB), x1 = Math.floor((Math.max(seg.ax, seg.bx) + pad) / CB);
      const y0 = Math.floor((Math.min(seg.ay, seg.by) - pad) / CB), y1 = Math.floor((Math.max(seg.ay, seg.by) + pad) / CB);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          const k = cx * 100003 + cy;
          if (!corridors.has(k)) corridors.set(k, []);
          corridors.get(k).push(seg);
        }
      }
    }
  }
  function clear(x, y, r) {
    const segs = corridors.get(Math.floor(x / CB) * 100003 + Math.floor(y / CB));
    if (!segs) return true;
    for (const s of segs) if (segDist(x, y, s.ax, s.ay, s.bx, s.by) < s.hw + r) return false;
    return true;
  }
  const flat = (path) => path.map(P).flatMap((q) => [q.x, q.y]);

  RIVER.forEach((path, i) => addCorridor(flat(path), i === 0 ? 30 : 22, "river"));
  EXPRESSWAYS.forEach((path) => addCorridor(flat(path), 20, "xway"));
  DIAGONALS.forEach((path) => addCorridor(flat(path), 9, "street"));
  // Lake Shore Drive runs through the lakefront parks, about halfway in.
  const lsd = [];
  for (let i = 0; i + 1 < shore.length; i += 2) {
    const lat = latOf(shore[i + 1]);
    if (lat < 41.776 || lat > 41.984) continue;
    lsd.push(shore[i] - Math.max(45, parkWidth(lat) * 0.5), shore[i + 1]);
  }
  if (lsd.length > 3) addCorridor(lsd, 13, "lsd");
  for (const t of net.tracks) addCorridor(t.pts, 5 + t.l.length * 1.6, "track", false);

  // Where each stretch of track runs: up on the structure, in a subway, or
  // at grade in an expressway median.
  const st = {
    nc: station("North/Clybourn"), roos: station("Roosevelt", "red"), cerm: station("Cermak-Chinatown"),
    div: station("Division", "blue"), clin: station("Clinton", "blue"), belm: station("Belmont", "blue"),
  };
  function trackLevel(t) {
    const n = t.pts.length / 2;
    const k = Math.floor(n / 2) * 2;
    const x = (t.pts[k - 2 >= 0 ? k - 2 : 0] + t.pts[k]) / 2;
    const y = (t.pts[(k - 2 >= 0 ? k - 2 : 0) + 1] + t.pts[k + 1]) / 2;
    if (t.l.includes("red") && st.nc && st.roos) {
      if (y > st.nc.y - 350 && y < st.roos.y + 300 && x > st.nc.x - 900) return "sub";
      if (st.cerm && y > st.cerm.y + 500) return "grade";
    }
    if (t.l.includes("blue") && st.div && st.clin) {
      if (x > st.clin.x - 150 && y > st.div.y - 250 && y < st.clin.y + 150) return "sub";
      if (x < st.clin.x - 150 && y > st.clin.y - 300) return "grade";
      if (st.belm && y < st.belm.y + 250) return "grade";
    }
    return "el";
  }

  // Landmarks: solids, keep-clear footprints, and ground (fields, pools, the pier).
  const features = [];
  const groundFeatures = [];
  const keepOut = [];
  for (const L of LANDMARKS) {
    const c = P(L.at);
    const [fw, fd] = L.foot;
    const fp = { x0: c.x - fw / 2, y0: c.y - fd / 2, x1: c.x + fw / 2, y1: c.y + fd / 2 };
    keepOut.push(fp);
    if (L.field) groundFeatures.push({ kind: "field", x: c.x, y: c.y, ...L.field });
    if (L.pool) groundFeatures.push({ kind: "pool", x: c.x, y: c.y, r: L.pool });
    if (L.pier) groundFeatures.push({ kind: "pier", ...fp });
    for (const part of L.parts) features.push(landmarkPart(part, c.x, c.y));
  }
  for (const a of airports) {
    a.terminals.forEach((t, i) => {
      features.push(withKey({ k: "box", ...t, z0: 0, h: 14, wall: "#d8d6d0", roof: "#b9c2c9", mat: "glass2", fh: 7 }));
      const r = rng(hash(i, t.x0 | 0, 9));
      for (let n = 0; n < 10; n++) {
        const side = n % 4;
        const x = side === 0 ? t.x0 - 45 : side === 1 ? t.x1 + 45 : t.x0 + r() * (t.x1 - t.x0);
        const y = side === 2 ? t.y0 - 45 : side === 3 ? t.y1 + 45 : t.y0 + r() * (t.y1 - t.y0);
        const ang = side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? Math.PI / 2 : -Math.PI / 2;
        features.push(withKey({ k: "plane", x, y, ang, len: 34 + r() * 30 }));
      }
    });
  }
  for (const f of features) f.bbox = isoBox(f);

  // -------------------------------------------------------------------------
  // Blocks

  const ZONE_MAX = { loop: 340, core: 240, highrise: 180, evcore: 110, campus: 45, park: 30, cemetery: 20, industrial: 50, airport: 20 };
  const blocks = new Map();
  let contentCount = 0;

  function halfStreet(k, ns) {
    if (ns) return mod(k, 16) === 0 ? 14 : mod(k, 8) === 0 ? 12 : 9;
    return mod(k, 8) === 0 ? 14 : mod(k, 4) === 0 ? 12 : 9;
  }

  function zoneAt(x, y) {
    if (inLake(x, y)) return "water";
    const lat = latOf(y);
    for (const a of airports) if (inR(a, x, y)) return "airport";
    for (const p of parks) if (inR(p, x, y)) return p.cemetery ? "cemetery" : "park";
    if (inR(campus, x, y)) return "campus";
    const sd = shoreDist(x, y);
    const pw = parkWidth(lat);
    if (sd < pw) return "park";
    for (const r of rail) if (inR(r, x, y)) return "rail";
    if (inR(loop, x, y)) return "loop";
    for (const r of core) if (inR(r, x, y)) return "core";
    if (inR(evCore, x, y)) return "evcore";
    if (lat > 41.895 && lat < 42.0 && sd < pw + 420) return "highrise";
    if (lat > 41.76 && lat < 41.8 && sd < pw + 220) return "highrise";
    for (const r of industry) if (inR(r, x, y)) return "industrial";
    if (lat > EVANSTON_SOUTH) return "leafy";
    return Math.hypot(x - GX, y - GY) < 10500 ? "dense" : "bungalow";
  }

  function block(i, j) {
    const key = i * 8192 + j;
    let b = blocks.get(key);
    if (b) return b;
    const x0 = GX + i * SX, x1 = x0 + SX, y0 = GY + j * SY, y1 = y0 + SY;
    const zone = zoneAt((x0 + x1) / 2, (y0 + y1) / 2);
    b = {
      i, j, x0, y0, x1, y1, zone,
      bx0: x0 + halfStreet(i, true), bx1: x1 - halfStreet(i + 1, true),
      by0: y0 + halfStreet(j, false), by1: y1 - halfStreet(j + 1, false),
      maxH: ZONE_MAX[zone] || 45, mixed: false, lms: null, content: [null, null, null, null],
      tone: hash(i, j, 3) % 4,
    };
    if (zone !== "water") {
      const wet = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].filter(([x, y]) => inLake(x, y)).length;
      b.mixed = wet > 0;
    }
    const lms = keepOut.filter((r) => r.x0 < x1 + 5 && r.x1 > x0 - 5 && r.y0 < y1 + 5 && r.y1 > y0 - 5);
    if (lms.length) b.lms = lms;
    blocks.set(key, b);
    return b;
  }

  function usable(b, fp, pad = 0.75) {
    const cx = (fp.x0 + fp.x1) / 2, cy = (fp.y0 + fp.y1) / 2;
    const r = Math.hypot(fp.x1 - fp.x0, fp.y1 - fp.y0) / 2;
    if (!clear(cx, cy, r * pad)) return false;
    if (b.zone !== "park" && b.zone !== "cemetery") {
      for (const p of parks) if (inR(p, cx, cy)) return false;
    }
    if (b.mixed && (inLake(cx, cy) || inLake(fp.x0, fp.y0) || inLake(fp.x1, fp.y1))) return false;
    if (b.lms) for (const r2 of b.lms) if (fp.x0 < r2.x1 + 4 && fp.x1 > r2.x0 - 4 && fp.y0 < r2.y1 + 4 && fp.y1 > r2.y0 - 4) return false;
    return true;
  }

  // What stands on a block at a level of detail: 0 is everything, 2 is
  // merged rows of houses, 3 is only the tall buildings.
  function contents(b, lod) {
    const have = b.content[lod];
    if (have) return have;
    if (++contentCount > 9000) {
      for (const x of blocks.values()) x.content = [null, null, null, null];
      contentCount = 1;
    }
    const out = { objs: [], ground: [] };
    const rnd = rng(hash(b.i, b.j, 1));
    const z = b.zone;
    if (z === "dense" || z === "bungalow" || z === "leafy") { if (lod < 3) growHouses(b, rnd, lod, out); }
    else if (z === "loop" || z === "core" || z === "highrise" || z === "evcore") growDowntown(b, rnd, lod, out);
    else if (z === "campus") { if (lod < 3) growCampus(b, rnd, lod, out); }
    else if (z === "industrial") { if (lod < 3) growIndustry(b, rnd, lod, out); }
    else if (z === "park" || z === "cemetery") { if (lod < 3) growPark(b, rnd, lod, out); }
    else if (z === "rail") growRail(b, rnd, lod, out);
    for (const o of out.objs) if (o.key === undefined) withKey(o);
    b.content[lod] = out;
    return out;
  }

  // Houses are built a row at a time, the way Chicago blocks mostly were:
  // one type and one brick down a side of the block, with the odd
  // exception, so neighborhoods read as calm texture rather than noise.
  // Evanston gets bigger lots, pitched roofs and a lot more trees.
  function growHouses(b, rnd, lod, out) {
    const z = b.zone;
    const dense = z === "dense", leafy = z === "leafy";
    const mid = (b.bx0 + b.bx1) / 2;
    const rows = [
      { x0: b.bx0, x1: mid - 2, face: "w", art: mod(b.i, 8) === 0 },
      { x0: mid + 2, x1: b.bx1, face: "e", art: mod(b.i + 1, 8) === 0 },
    ];
    const artN = mod(b.j, 4) === 0, artS = mod(b.j + 1, 4) === 0;
    const len = b.by1 - b.by0;
    const n = Math.max(1, Math.floor(len / (leafy ? 15 : dense ? 7.6 : 9.8)));
    const lw = len / n;
    const lotFp = (row, setback, depth, ly0, ly1) => row.face === "w"
      ? { x0: row.x0 + setback, x1: Math.min(row.x1 - 0.5, row.x0 + setback + depth), y0: ly0, y1: ly1 }
      : { x1: row.x1 - setback, x0: Math.max(row.x0 + 0.5, row.x1 - setback - depth), y0: ly0, y1: ly1 };
    const storeWall = pick(rnd, WALLS.brick);

    for (const row of rows) {
      const rowWall = dense ? (rnd() < 0.7 ? pick(rnd, WALLS.brick) : pick(rnd, WALLS.grey)) : pick(rnd, WALLS.bungalow);
      const rowRoof = pick(rnd, ROOFS);
      const rowShingle = pick(rnd, SHINGLES);
      const rowTall = rnd() < 0.5;
      const streetX = row.face === "w" ? b.bx0 : b.bx1;
      const out1 = row.face === "w" ? -1 : 1;
      const parkway = (k) => {
        const p = leafy ? 0.95 : dense ? 0.55 : 0.7;
        if (rnd() >= p) return;
        const tx = streetX + out1 * 3, ty = b.by0 + (k + 0.5) * lw + (rnd() - 0.5) * 3;
        const r = lod >= 2 ? 5.5 : leafy ? 4.5 + rnd() * 2 : 2.8 + rnd() * 1.6;
        if (clear(tx, ty, 2)) out.objs.push({ k: "tree", x: tx, y: ty, r, h: r * 2.2 + 3 });
      };
      if (lod >= 2) {
        // Far out, a run of houses reads as one long roofline.
        let k = 0;
        while (k < n) {
          const k1 = Math.min(n, k + (leafy ? 2 : 4) + Math.floor(rnd() * 3));
          const store = row.art || (artN && k < 2) || (artS && k1 > n - 2);
          const h = store ? 10 : leafy ? 7 : dense ? (rowTall ? 11 : 8) : 5.5;
          const fp = lotFp(row, store ? 0 : leafy ? 9 : dense ? 4 : 7, store ? 22 : leafy ? 13 : dense ? 19 : 15, b.by0 + k * lw + 0.6, b.by0 + k1 * lw - 0.6);
          if (usable(b, fp)) out.objs.push({ k: "box", ...fp, z0: 0, h, wall: store ? storeWall : leafy ? pick(rnd, WALLS.leafy) : rowWall, roof: leafy ? rowShingle : rowRoof, mat: "row" });
          if (rnd() < (leafy ? 0.9 : 0.5)) parkway(k + Math.floor(rnd() * (k1 - k)));
          k = k1;
        }
        continue;
      }
      for (let k = 0; k < n; k++) {
        const ly0 = b.by0 + k * lw, ly1 = ly0 + lw;
        const cy = (ly0 + ly1) / 2;
        const store = row.art || (artN && k < 2) || (artS && k >= n - 2);
        if (!store) parkway(k);
        let o;
        if (store) {
          o = { ...lotFp(row, 0, 22, ly0 + 0.15, ly1 - 0.15), h: (rowTall ? 3 : 2) * 3.7 + 0.8, wall: storeWall, mat: "brick", fh: 3.7, store: pick(rnd, AWNINGS), storeFace: row.face === "e" ? "e" : "w" };
          if (artS && k === n - 1) o.storeFace = "s";
        } else if (leafy) {
          o = { ...lotFp(row, 9, 13, ly0 + 2.5, ly1 - 2.5), h: 7, wall: pick(rnd, WALLS.leafy), mat: "frame", fh: 3.4, roofT: rnd() < 0.55 ? "gable" : "hip", rh: 4.2, roof: pick(rnd, SHINGLES) };
        } else if (dense) {
          const tall = rnd() < 0.85 ? rowTall : !rowTall;
          const wall = rnd() < 0.85 ? rowWall : pick(rnd, WALLS.grey);
          o = tall
            ? { ...lotFp(row, 4, 20, ly0 + 0.3, ly1 - 0.3), h: 11.4, wall, mat: "brick", fh: 3.5, roof: rowRoof }
            : { ...lotFp(row, 4.5, 19, ly0 + 0.4, ly1 - 0.4), h: 7.8, wall, mat: "brick", fh: 3.5, roof: rowRoof };
        } else {
          o = { ...lotFp(row, 7, 15, ly0 + 1.6, ly1 - 1.6), h: 4.4, wall: rnd() < 0.85 ? rowWall : pick(rnd, WALLS.bungalow), mat: "brick", fh: 3.6, roofT: "hip", rh: 3.0, roof: rowShingle };
        }
        o.k = "box"; o.z0 = 0; o.roof = o.roof || rowRoof; o.seed = hash(b.i, b.j, k * 2 + (row.face === "e" ? 1 : 0));
        if (!usable(b, o)) continue;
        out.objs.push(o);
        const yardTrees = leafy ? 1 + (rnd() < 0.6 ? 1 : 0) : rnd() < (dense ? 0.25 : 0.3) ? 1 : 0;
        for (let t = 0; t < yardTrees; t++) {
          const tx = row.face === "w" ? row.x1 - 6 - rnd() * 6 : row.x0 + 6 + rnd() * 6;
          const ty = cy + (rnd() - 0.5) * lw * 0.6;
          const r = leafy ? 4.5 + rnd() * 2.5 : 3.5 + rnd() * 2;
          if (clear(tx, ty, 3)) out.objs.push({ k: "tree", x: tx, y: ty, r, h: r * 2.2 + 4 });
        }
      }
    }
  }

  // Northwestern: collegiate Gothic halls in limestone with slate roofs,
  // set around lawns, and the odd newer building in glass.
  function growCampus(b, rnd, lod, out) {
    const STONE = ["#d9cfb3", "#cbbfa3", "#d4c8aa", "#c2b493"];
    const d = b.by1 - b.by0;
    const mx = (b.bx0 + b.bx1) / 2;
    if (lod <= 1) {
      out.ground.push({ x0: mx - 1.5, x1: mx + 1.5, y0: b.by0, y1: b.by1, c: "#dcd5c4" });
      out.ground.push({ x0: b.bx0, x1: b.bx1, y0: b.by0 + d / 2 - 1.5, y1: b.by0 + d / 2 + 1.5, c: "#dcd5c4" });
    }
    const halls = [
      { x0: b.bx0 + 2, x1: b.bx0 + 16, y0: b.by0 + 8, y1: b.by0 + d * 0.45 },
      { x0: b.bx0 + 2, x1: b.bx0 + 16, y0: b.by0 + d * 0.55, y1: b.by1 - 8 },
      { x0: b.bx1 - 16, x1: b.bx1 - 2, y0: b.by0 + 8, y1: b.by0 + d * 0.45 },
      { x0: b.bx0 + 22, x1: b.bx1 - 22, y0: b.by0 + 2, y1: b.by0 + 15 },
      { x0: b.bx0 + 22, x1: b.bx1 - 22, y0: b.by1 - 15, y1: b.by1 - 2 },
    ];
    for (const fp of halls) {
      if (rnd() < 0.3 || !usable(b, fp)) continue;
      const alongY = fp.y1 - fp.y0 > fp.x1 - fp.x0;
      const modern = rnd() < 0.15;
      out.objs.push(modern
        ? { k: "box", ...fp, z0: 0, h: 18 + rnd() * 10, wall: pick(rnd, ["#a9c2d2", "#e6e9ea", "#7fa6a8"]), roof: "#b3b0a8", mat: "glass", fh: 4.2, seed: hash(b.i, b.j, fp.x0 | 0) }
        : { k: "box", ...fp, z0: 0, h: 11 + rnd() * 7, wall: pick(rnd, STONE), roof: "#5a6470", mat: "brick", fh: 4.2, roofT: alongY ? "gable" : "hip", rh: 6, seed: hash(b.i, b.j, fp.y0 | 0) });
      if (!modern && rnd() < 0.25) {
        const tx = alongY ? (fp.x0 + fp.x1) / 2 : fp.x1 - 5, ty = alongY ? fp.y1 - 5 : (fp.y0 + fp.y1) / 2;
        out.objs.push({ k: "box", x0: tx - 3.5, x1: tx + 3.5, y0: ty - 3.5, y1: ty + 3.5, z0: 0, h: 24, wall: pick(rnd, STONE), roof: "#5a6470", mat: "brick", fh: 4.2, roofT: "hip", rh: 6, key: tx + ty + 0.5 });
      }
    }
    const trees = lod <= 1 ? 14 : 5;
    for (let k = 0; k < trees; k++) {
      const x = b.bx0 + 20 + rnd() * (b.bx1 - b.bx0 - 40), y = b.by0 + 18 + rnd() * (d - 36);
      if (Math.abs(x - mx) < 3 || !clear(x, y, 4) || (b.mixed && inLake(x, y))) continue;
      const r = lod >= 2 ? 7 : 3.5 + rnd() * 3;
      out.objs.push({ k: "tree", x, y, r, h: r * 2.3 + 3 });
    }
  }

  function growDowntown(b, rnd, lod, out) {
    const z = b.zone;
    const bw = b.bx1 - b.bx0, bd = b.by1 - b.by0;
    // Downtown blocks hold one or two big buildings, not a crowd of small ones.
    const nx = z === "highrise" && bw > 70 && rnd() < 0.3 ? 2 : 1;
    const ny = z === "loop" ? 1 + (rnd() < 0.6 ? 1 : 0) : 2;
    for (let gx = 0; gx < nx; gx++) {
      for (let gy = 0; gy < ny; gy++) {
        const fp = {
          x0: b.bx0 + (gx * bw) / nx + 1, x1: b.bx0 + ((gx + 1) * bw) / nx - 1,
          y0: b.by0 + (gy * bd) / ny + 1, y1: b.by0 + ((gy + 1) * bd) / ny - 1,
        };
        const r0 = rnd();
        if (r0 < 0.07) {
          if (lod < 3) {
            out.ground.push({ ...fp, c: GROUND.plaza });
            for (let t = 0; t < 3; t++) out.objs.push({ k: "tree", x: fp.x0 + 6 + rnd() * (fp.x1 - fp.x0 - 12), y: fp.y0 + 6 + rnd() * (fp.y1 - fp.y0 - 12), r: 3.5, h: 9 });
          }
          continue;
        }
        if (!usable(b, fp, 0.55)) continue;
        let H, mat;
        if (z === "loop") H = 70 + 230 * rnd() ** 1.5;
        else if (z === "core") H = 25 + 180 * rnd() ** 1.8;
        else if (z === "evcore") H = 12 + 75 * rnd() ** 2.2;
        else H = rnd() < 0.5 ? 35 + 130 * rnd() ** 1.5 : 12 + 14 * rnd();
        if (lod === 3 && H < 30) continue;
        const r1 = rnd();
        if (z === "highrise" || z === "evcore") mat = H > 30 ? (r1 < 0.5 ? "concrete" : r1 < 0.8 ? "glass" : "brick") : "brick";
        else if (H > 120) mat = r1 < 0.6 ? "glass" : r1 < 0.85 ? "concrete" : "dark";
        else mat = r1 < 0.35 ? "glass" : r1 < 0.7 ? "concrete" : "brick";
        const wall = mat === "brick" ? (rnd() < 0.6 ? pick(rnd, WALLS.brick) : pick(rnd, WALLS.light)) : pick(rnd, WALLS[mat]);
        const seed = hash(b.i, b.j, gx * 7 + gy);
        const w = fp.x1 - fp.x0, d = fp.y1 - fp.y0;
        let z0 = 0;
        let cur = fp;
        if (H > 50 && rnd() < 0.7) {
          const ph = 10 + rnd() * 14;
          out.objs.push({ k: "box", ...fp, z0: 0, h: ph, wall: rnd() < 0.5 ? pick(rnd, WALLS.concrete) : pick(rnd, WALLS.light), roof: pick(rnd, ROOFS), mat: "concrete", fh: 4.5, seed: seed + 1, store: lod === 0 && rnd() < 0.5 ? pick(rnd, AWNINGS) : null, storeFace: "s" });
          const s = 3 + rnd() * 0.18 * Math.min(w, d);
          cur = { x0: fp.x0 + s, x1: fp.x1 - s, y0: fp.y0 + s, y1: fp.y1 - s };
          z0 = ph;
        }
        const fh = mat === "brick" ? 3.6 : 3.9;
        if (H > 160 && rnd() < 0.55) {
          const h1 = H * (0.62 + rnd() * 0.15);
          out.objs.push({ k: "box", ...cur, z0, h: h1 - z0, wall, roof: pick(rnd, ROOFS), mat, fh, seed });
          const s = 0.12 * Math.min(cur.x1 - cur.x0, cur.y1 - cur.y0) + 2;
          cur = { x0: cur.x0 + s, x1: cur.x1 - s, y0: cur.y0 + s, y1: cur.y1 - s };
          out.objs.push({ k: "box", ...cur, z0: h1, h: H - h1, wall, roof: pick(rnd, ROOFS), mat, fh, seed: seed + 2 });
        } else {
          out.objs.push({ k: "box", ...cur, z0, h: H - z0, wall, roof: pick(rnd, ROOFS), mat, fh, seed, tank: mat === "brick" && H < 70 && rnd() < 0.3 });
        }
        if (lod <= 1 && H > 20 && rnd() < 0.5) {
          const cw = (cur.x1 - cur.x0) * (0.25 + rnd() * 0.2), cd = (cur.y1 - cur.y0) * (0.25 + rnd() * 0.2);
          const cx = (cur.x0 + cur.x1) / 2 + (rnd() - 0.5) * 4, cy = (cur.y0 + cur.y1) / 2 + (rnd() - 0.5) * 4;
          out.objs.push({ k: "box", x0: cx - cw / 2, x1: cx + cw / 2, y0: cy - cd / 2, y1: cy + cd / 2, z0: H, h: 3 + rnd() * 4, wall: "#c9c6bf", roof: "#a9a7a1", mat: "plain" });
          if (H > 180 && rnd() < 0.4) out.objs.push({ k: "spire", x: cx, y: cy, z0: H + 4, h: 20 + rnd() * 40 });
        }
      }
    }
  }

  function growIndustry(b, rnd, lod, out) {
    const bd = b.by1 - b.by0;
    const ny = 1 + Math.floor(rnd() * 3);
    for (let gy = 0; gy < ny; gy++) {
      const fp = { x0: b.bx0 + 2, x1: b.bx1 - 2, y0: b.by0 + (gy * bd) / ny + 2, y1: b.by0 + ((gy + 1) * bd) / ny - 2 };
      const r = rnd();
      if (r < 0.2) {
        out.ground.push({ ...fp, c: "#9c9a95", lines: true });
        if (lod === 0) {
          for (let c = 0; c < 12; c++) {
            const x = fp.x0 + 4 + rnd() * (fp.x1 - fp.x0 - 8), y = fp.y0 + 3 + rnd() * (fp.y1 - fp.y0 - 6);
            out.objs.push({ k: "car", x, y, dir: 0, color: pick(rnd, CARS) });
          }
        }
        continue;
      }
      const s = 3 + rnd() * 6;
      const w = { x0: fp.x0 + s, x1: fp.x1 - s, y0: fp.y0 + s * 0.5, y1: fp.y1 - s * 0.5 };
      if (!usable(b, w, 0.5)) continue;
      out.objs.push({ k: "box", ...w, z0: 0, h: 7 + rnd() * 8, wall: pick(rnd, WALLS.plain), roof: "#c9c6be", mat: "ind", fh: 5, seed: hash(b.i, b.j, gy), skylights: true });
      if (rnd() < 0.09) out.objs.push({ k: "cyl", x: w.x1 - 6, y: w.y1 - 6, r: 2.4, z0: 0, h: 30 + rnd() * 16, color: "#9b4c3c", stack: true });
    }
  }

  function growPark(b, rnd, lod, out) {
    const cem = b.zone === "cemetery";
    const count = lod <= 1 ? (cem ? 16 : 30) : 9;
    for (let k = 0; k < count; k++) {
      const x = b.x0 + rnd() * SX, y = b.y0 + rnd() * SY;
      const nz = noise(x, y);
      if (nz < (cem ? 0.35 : 0.42)) continue;
      if (b.mixed && inLake(x, y)) continue;
      if (!clear(x, y, 6)) continue;
      const r = lod >= 2 ? 8 + rnd() * 3 : 3.2 + rnd() * 3.2;
      out.objs.push({ k: "tree", x, y, r, h: r * 2.4 + 2, tone: rnd() < 0.2 ? 1 : 0 });
    }
    if (cem && lod === 0) {
      for (let k = 0; k < 90; k++) {
        const x = b.x0 + 4 + rnd() * (SX - 8), y = b.y0 + 4 + rnd() * (SY - 8);
        out.ground.push({ x0: x, x1: x + 1.2, y0: y, y1: y + 0.6, c: "#d9d6cf" });
      }
    }
    if (!cem && lod <= 1 && rnd() < 0.06 && !b.mixed) {
      const cx = (b.bx0 + b.bx1) / 2, cy = (b.by0 + b.by1) / 2;
      const fp = { x0: cx - 12, x1: cx + 12, y0: cy - 7, y1: cy + 7 };
      if (usable(b, fp)) out.objs.push({ k: "box", ...fp, z0: 0, h: 6, wall: "#b98a62", roof: "#7a5546", mat: "brick", fh: 3.5, roofT: "hip", rh: 3 });
    }
  }

  function growRail(b, rnd, lod, out) {
    if (lod >= 3) return;
    for (let x = b.x0 + 3; x < b.x1 - 2; x += 5) out.ground.push({ x0: x, x1: x + 0.9, y0: b.y0, y1: b.y1, c: "#6f665a" });
    if (lod <= 1) {
      for (let k = 0; k < 6; k++) {
        const x = b.x0 + 4 + Math.floor(rnd() * 18) * 5;
        const y = b.y0 + rnd() * (SY - 60);
        const n = 2 + Math.floor(rnd() * 4);
        for (let c = 0; c < n; c++) out.objs.push({ k: "box", x0: x - 1.5, x1: x + 1.5, y0: y + c * 16, y1: y + c * 16 + 15, z0: 0.5, h: 4, wall: pick(rnd, ["#8a4a32", "#3f5e7a", "#6b6f72", "#9a7a3a"]), roof: "#77746e", mat: "plain" });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Drawing one tile of the iso plane: (X0, Y0) is its top-left corner in
  // iso meters, m the meters per tile pixel and S the tile size in pixels.

  function render(ctx, X0, Y0, m, S, phase) {
    const lod = m <= 0.55 ? 0 : m <= 2.6 ? 1 : m <= 9 ? 2 : 3;
    const pal = palette(phase);
    const c = pal.c;
    const X1 = X0 + S * m, Y1 = Y0 + S * m;
    const px = (x, y) => ((x - y) * ISO_C - X0) / m;
    const py = (x, y, z = 0) => ((x + y) * ISO_C * 0.5 - z * ISO_Z - Y0) / m;
    // Far out at dusk and night, the city reads as lit streets and windows.
    const glow = pal.lit && lod >= 2 ? { dots: new Path2D(), hot: new Path2D(), streets: new Path2D() } : null;
    const R = { ctx, m, pal, lod, px, py, X0, Y0, glow };

    ctx.fillStyle = c(lod === 3 ? "#b4b28c" : GROUND.street);
    ctx.fillRect(0, 0, S, S);

    // Ground, batched by colour in drawing order.
    const layers = [new Map(), new Map(), new Map(), new Map(), new Map(), new Map()];
    const quad = (layer, col, x0, y0, x1, y1) => {
      let p = layers[layer].get(col);
      if (!p) layers[layer].set(col, (p = new Path2D()));
      p.moveTo(px(x0, y0), py(x0, y0));
      p.lineTo(px(x1, y0), py(x1, y0));
      p.lineTo(px(x1, y1), py(x1, y1));
      p.lineTo(px(x0, y1), py(x0, y1));
    };
    const blockRange = (Ya, Yb) => {
      const pts = [fromIso(X0, Ya), fromIso(X1, Ya), fromIso(X0, Yb), fromIso(X1, Yb)];
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      return {
        i0: Math.floor((Math.min(...xs) - GX) / SX) - 1, i1: Math.floor((Math.max(...xs) - GX) / SX) + 1,
        j0: Math.floor((Math.min(...ys) - GY) / SY) - 1, j1: Math.floor((Math.max(...ys) - GY) / SY) + 1,
      };
    };
    const hits = (b, top) => {
      const bx0 = (b.x0 - b.y1) * ISO_C, bx1 = (b.x1 - b.y0) * ISO_C;
      const by1 = (b.x1 + b.y1) * ISO_C * 0.5, by0 = (b.x0 + b.y0) * ISO_C * 0.5 - top * ISO_Z;
      return bx1 >= X0 && bx0 <= X1 && by1 >= Y0 && by0 <= Y1;
    };

    const gr = blockRange(Y0, Y1);
    const night = pal.night;
    const lamps = night && lod <= 2 ? new Path2D() : null;
    // Far out, blocks are a pixel or two: colour 4-by-2 groups at once.
    const coarse = lod === 3 && m > 14;
    const si = coarse ? (m > 40 ? 8 : 4) : 1, sj = coarse ? si / 2 : 1;
    for (let i = Math.floor(gr.i0 / si) * si; i <= gr.i1; i += si) {
      for (let j = Math.floor(gr.j0 / sj) * sj; j <= gr.j1; j += sj) {
        const x0 = GX + i * SX, y0 = GY + j * SY;
        if (!inR(aoi, x0, y0)) continue;
        if (x0 > shoreX(y0) + 400 && x0 > shoreX(y0 + SY * sj) + 400) continue;
        if (coarse) {
          const b = block(i + si / 2, j + sj / 2);
          if (b.zone === "water") continue;
          const big = { ...b, i, j, x0, y0, x1: x0 + SX * si, y1: y0 + SY * sj, bx0: x0, by0: y0, bx1: x0 + SX * si, by1: y0 + SY * sj };
          if (hits(big, 0)) groundBlock(big, lod, quad, null, R);
          continue;
        }
        const b = block(i, j);
        if (b.zone === "water" || !hits(b, 0)) continue;
        groundBlock(b, lod, quad, lamps, R);
      }
    }
    for (const L of layers) for (const [col, p] of L) { ctx.fillStyle = col === LAMP ? col : c(col); ctx.fill(p); }

    // Parks drawn whole, over the streets that stop at their edges.
    for (const p of parks) {
      if (!rectHits(p, 0)) continue;
      ctx.fillStyle = c(p.cemetery ? GROUND.cem : GROUND.grass);
      fillRect(R, p.x0, p.y0, p.x1, p.y1);
    }
    for (const a of airports) {
      if (!rectHits(a, 0)) continue;
      ctx.fillStyle = c(GROUND.concrete);
      fillRect(R, a.x0, a.y0, a.x1, a.y1);
      for (const rw of a.runways) {
        ctx.fillStyle = c(GROUND.runway);
        fillRibbon(R, rw, 30);
        if (lod <= 1) dashLine(R, rw, c("#f4f2ea"), 1.4, 20, 30);
      }
    }
    for (const f of groundFeatures) drawGroundFeature(R, f);
    for (const r of ribbons) {
      if (r.kind === "river") continue;
      if (r.kind === "street") {
        ctx.fillStyle = c(GROUND.sidewalk);
        fillRibbon(R, r.pts, r.hw + 1.5);
        ctx.fillStyle = c(GROUND.street);
        fillRibbon(R, r.pts, r.hw - 2);
        continue;
      }
      ctx.fillStyle = c(r.kind === "lsd" ? "#999791" : GROUND.xway);
      fillRibbon(R, r.pts, r.hw);
      if (lod <= 1) {
        dashLine(R, r.pts, c(GROUND.lane), 0.9, 6, 9, -r.hw * 0.5);
        dashLine(R, r.pts, c(GROUND.lane), 0.9, 6, 9, r.hw * 0.5);
        solidLine(R, r.pts, c("#d8c25a"), 0.8, 0);
      }
    }
    const waterC = c(GROUND.water);
    for (const r of ribbons) {
      if (r.kind !== "river") continue;
      ctx.fillStyle = waterC;
      fillRibbon(R, r.pts, r.hw);
    }
    if (lod <= 1) drawBridges(R);
    if (lamps) { ctx.fillStyle = "rgba(255,214,140,0.9)"; ctx.fill(lamps); }
    if (glow) {
      ctx.lineCap = "round";
      ctx.strokeStyle = night ? "rgba(255,170,80,0.42)" : "rgba(255,190,110,0.35)";
      ctx.lineWidth = 1.6;
      ctx.stroke(glow.streets);
      ctx.fillStyle = night ? "rgba(255,214,140,0.8)" : "rgba(255,214,150,0.55)";
      ctx.fill(glow.dots);
      ctx.fillStyle = night ? "#fff1c4" : "rgba(255,236,190,0.8)";
      ctx.fill(glow.hot);
    }

    // The lake, with a sandy edge, a lighter shelf and a few whitecaps.
    const lakePath = new Path2D();
    for (let i = 0; i < lake.length; i += 2) {
      const x = px(lake[i], lake[i + 1]), y = py(lake[i], lake[i + 1]);
      if (i === 0) lakePath.moveTo(x, y); else lakePath.lineTo(x, y);
    }
    lakePath.closePath();
    const shorePath = new Path2D();
    for (let i = 0; i < shore.length; i += 2) {
      const x = px(shore[i], shore[i + 1]), y = py(shore[i], shore[i + 1]);
      if (i === 0) shorePath.moveTo(x, y); else shorePath.lineTo(x, y);
    }
    ctx.lineJoin = "round";
    ctx.strokeStyle = c(GROUND.sand);
    ctx.lineWidth = Math.max(1.5, 34 / m);
    ctx.stroke(shorePath);
    ctx.fillStyle = c(GROUND.lake);
    ctx.fill(lakePath);
    ctx.save();
    ctx.clip(lakePath);
    ctx.strokeStyle = c(GROUND.shallow);
    ctx.lineWidth = Math.max(2, 150 / m);
    ctx.stroke(shorePath);
    ctx.strokeStyle = c("#76c8d8");
    ctx.lineWidth = Math.max(1, 60 / m);
    ctx.stroke(shorePath);
    if (lod <= 2) {
      ctx.strokeStyle = c(GROUND.wave);
      ctx.lineWidth = Math.max(1, 0.9 / m);
      const step = lod === 0 ? 30 : lod === 1 ? 90 : 300;
      const len = step * 0.35;
      ctx.beginPath();
      const ax = Math.floor(X0 / step) - 1, bx = Math.ceil(X1 / step) + 1;
      const ay = Math.floor(Y0 / (step * 0.5)) - 1, by = Math.ceil(Y1 / (step * 0.5)) + 1;
      for (let gx = ax; gx <= bx; gx++) {
        for (let gy = ay; gy <= by; gy++) {
          const hsh = hash(gx, gy, 5);
          if (hsh % 5) continue;
          const X = gx * step + (hsh % 97) / 97 * step, Y = gy * step * 0.5;
          const sx = (X - X0) / m, sy = (Y - Y0) / m;
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + len / m, sy);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
    for (const f of groundFeatures) if (f.kind === "pier") { ctx.fillStyle = c("#cfc6b4"); fillRect(R, f.x0, f.y0, f.x1, f.y1); }

    // Everything standing up, back to front.
    const or = blockRange(Y0, Y1 + MAX_Z * ISO_Z);
    const objs = [];
    for (let i = or.i0; i <= or.i1; i++) {
      for (let j = or.j0; j <= or.j1; j++) {
        if (!inR(aoi, GX + i * SX, GY + j * SY)) continue;
        if (lod === 3) {
          // Only downtown and the lakefront have anything tall enough to show.
          const x = GX + i * SX, y = GY + j * SY;
          if (!inR(tallBox, x, y) && Math.abs(x - shoreX(y)) > 1800) continue;
        }
        const b = block(i, j);
        if (b.zone === "water" || !hits(b, b.maxH)) continue;
        if (lod === 3 && !(b.zone === "loop" || b.zone === "core" || b.zone === "highrise" || b.zone === "evcore")) continue;
        const ct = contents(b, lod);
        if (lod < 3) for (const g of ct.ground) groundItem(R, g, b);
        for (const o of ct.objs) objs.push(o);
      }
    }
    for (const f of features) {
      const bb = f.bbox;
      if (bb.x1 < X0 || bb.x0 > X1 || bb.y1 < Y0 || bb.y0 > Y1) continue;
      if (lod === 3 && f.k === "plane") continue;
      objs.push(f);
    }
    objs.sort((a, b) => a.key - b.key);
    if (lod >= 2) {
      // Far out, houses and trees are a few pixels each: draw them as flat
      // batches by colour, then the tall buildings in order on top.
      const walls = new Map(), roofs = new Map(), trees = new Map();
      const add = (map, col, pts) => {
        let p = map.get(col);
        if (!p) map.set(col, (p = new Path2D()));
        p.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) p.lineTo(pts[k][0], pts[k][1]);
      };
      const tall = [];
      for (const o of objs) {
        if (o.k === "tree") {
          const tx = px(o.x, o.y), ty = py(o.x, o.y, o.h * 0.62), r = Math.max(0.8, o.r / m);
          const col = c(o.tone ? "#5d8f3c" : "#4c8a3b", 0.82);
          let p = trees.get(col);
          if (!p) trees.set(col, (p = new Path2D()));
          p.rect(tx - r, ty - r, r * 2, r * 2);
        } else if (o.k === "box" && (o.z0 || 0) + o.h + (o.rh || 0) <= 16) {
          const { x0, y0, x1, y1 } = o;
          const z0 = o.z0 || 0, z1 = z0 + o.h, zt = z1 + (o.rh || 0) * 0.6;
          const A = [px(x0, y1), py(x0, y1, z0)], B = [px(x1, y1), py(x1, y1, z0)], Cc = [px(x1, y0), py(x1, y0, z0)];
          const A2 = [A[0], py(x0, y1, z1)], B2 = [B[0], py(x1, y1, z1)], C2 = [Cc[0], py(x1, y0, z1)];
          add(walls, c(o.wall, 1), [A, B, B2, A2]);
          add(walls, c(o.wall, 0.76), [B, Cc, C2, B2]);
          add(roofs, c(o.roof || "#7a5546", o.roofT ? 0.95 : 1), [[A[0], py(x0, y1, zt)], [B[0], py(x1, y1, zt)], [Cc[0], py(x1, y0, zt)], [px(x0, y0), py(x0, y0, zt)]]);
        } else tall.push(o);
      }
      for (const [col, p] of walls) { ctx.fillStyle = col; ctx.fill(p); }
      for (const [col, p] of roofs) { ctx.fillStyle = col; ctx.fill(p); }
      for (const [col, p] of trees) { ctx.fillStyle = col; ctx.fill(p); }
      for (const o of tall) drawObj(R, o);
    } else for (const o of objs) drawObj(R, o);

    function rectHits(r, top) {
      const bx0 = (r.x0 - r.y1) * ISO_C, bx1 = (r.x1 - r.y0) * ISO_C;
      const by1 = (r.x1 + r.y1) * ISO_C * 0.5, by0 = (r.x0 + r.y0) * ISO_C * 0.5 - top * ISO_Z;
      return bx1 >= X0 && bx0 <= X1 && by1 >= Y0 && by0 <= Y1;
    }
  }

  function groundBlock(b, lod, quad, lamps, R) {
    const z = b.zone;
    if (z === "park" || z === "cemetery" || (z === "campus" && lod === 3)) { quad(0, z === "cemetery" ? GROUND.cem : GROUND.grass, b.x0, b.y0, b.x1, b.y1); return; }
    if (z === "airport") { quad(0, GROUND.concrete, b.x0, b.y0, b.x1, b.y1); return; }
    if (lod === 3) {
      const tones = {
        dense: ["#c2a98f", "#bca48c", "#c7b097", "#b9a68f"], bungalow: ["#b4b28c", "#aeb087", "#b9b591", "#a9ad84"],
        loop: ["#c9c4bb"], core: ["#c4beb3", "#c9c2b6"], highrise: ["#bfbcaa", "#c6c0ad"], evcore: ["#c4beb3"],
        leafy: ["#9db87c", "#a4bd82", "#98b478"], campus: ["#a3c27a"],
        industrial: ["#b5b1a8", "#aeaaa1"], rail: ["#a39884"],
      }[z] || ["#bdb6a6"];
      quad(1, tones[b.tone % tones.length], b.bx0 - 3, b.by0 - 3, b.bx1 + 3, b.by1 + 3);
      if (R.glow) glowBlock(b, R);
      return;
    }
    if (z === "campus") { quad(0, "#9cc66a", b.x0, b.y0, b.x1, b.y1); if (R.glow) glowBlock(b, R); return; }
    const green = z === "dense" || z === "bungalow" || z === "highrise" || z === "leafy";
    quad(1, green ? GROUND.parkway : GROUND.sidewalk, b.bx0 - 4, b.by0 - 4, b.bx1 + 4, b.by1 + 4);
    if (green) quad(2, GROUND.sidewalk, b.bx0 - 2, b.by0 - 2, b.bx1 + 2, b.by1 + 2);
    const lot = { dense: GROUND.yard, bungalow: GROUND.yardB, leafy: "#98c066", highrise: GROUND.yard, evcore: GROUND.plaza, loop: GROUND.plaza, core: GROUND.plaza, industrial: GROUND.ind, rail: GROUND.rail }[z] || GROUND.yard;
    if (z === "rail") quad(3, lot, b.x0, b.y0, b.x1, b.y1);
    else quad(3, lot, b.bx0, b.by0, b.bx1, b.by1);
    if (z === "dense" || z === "bungalow" || z === "leafy") {
      const mid = (b.bx0 + b.bx1) / 2;
      quad(4, GROUND.alley, mid - 2, b.by0, mid + 2, b.by1);
    }
    if (lod === 0 && (mod(b.i, 8) === 0 || mod(b.j, 4) === 0)) {
      // Crosswalks at the corner of an arterial.
      for (let s = -6; s <= 6; s += 1.6) quad(5, GROUND.lane, b.x0 - 4 + s, b.y0 - 8, b.x0 - 4 + s + 0.7, b.y0 - 5);
    }
    if (R.glow) glowBlock(b, R);
    if (lamps) {
      const { px, py } = R;
      const r = Math.max(1, 1.4 / R.m);
      if (mod(b.i, 8) === 0) for (let y = b.by0; y < b.by1; y += 40) { lamps.moveTo(px(b.bx0 - 3, y) + r, py(b.bx0 - 3, y, 6)); lamps.arc(px(b.bx0 - 3, y), py(b.bx0 - 3, y, 6), r, 0, 7); }
      if (mod(b.j, 4) === 0) for (let x = b.bx0; x < b.bx1; x += 40) { lamps.moveTo(px(x, b.by0 - 3) + r, py(x, b.by0 - 3, 6)); lamps.arc(px(x, b.by0 - 3), py(x, b.by0 - 3, 6), r, 0, 7); }
    }
  }

  // Lit windows and streetlights for a block (or a group of blocks) seen from
  // far out: a few dots by how busy the zone is, and the arterials as lines.
  const GLOW = { loop: 0.9, core: 0.9, evcore: 0.8, highrise: 0.8, dense: 0.8, bungalow: 0.6, leafy: 0.45, industrial: 0.3, rail: 0.15, campus: 0.35, airport: 0.4 };
  function glowBlock(b, R) {
    const { px, py, m, glow } = R;
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    const k = GLOW[b.zone] || 0;
    if (mod(b.i, 8) === 0) { glow.streets.moveTo(px(b.x0, b.y0), py(b.x0, b.y0)); glow.streets.lineTo(px(b.x0, b.y1), py(b.x0, b.y1)); }
    if (mod(b.j, 4) === 0) { glow.streets.moveTo(px(b.x0, b.y0), py(b.x0, b.y0)); glow.streets.lineTo(px(b.x1, b.y0), py(b.x1, b.y0)); }
    if (!k) return;
    const s = 2;
    const areaPx = (w * h) / (m * m);
    const n = Math.min(60, Math.floor((areaPx * k) / 130 + (hash(b.i, b.j, 7) % 100) / 100));
    for (let q = 0; q < n; q++) {
      const hsh = hash(b.i * 131 + q, b.j, 11);
      const x = b.x0 + 6 + ((hsh & 1023) / 1024) * (w - 12);
      const y = b.y0 + 6 + (((hsh >>> 10) & 1023) / 1024) * (h - 12);
      (hsh % 7 === 0 ? glow.hot : glow.dots).rect(Math.round(px(x, y)), Math.round(py(x, y)), s, s);
    }
  }

  function groundItem(R, g) {
    R.ctx.fillStyle = R.pal.c(g.c);
    fillRect(R, g.x0, g.y0, g.x1, g.y1);
    if (g.lines && R.lod === 0) {
      R.ctx.fillStyle = R.pal.c("#e9e6dc");
      for (let x = g.x0 + 2; x < g.x1 - 2; x += 2.8) fillRect(R, x, g.y0 + 1, x + 0.25, g.y0 + 5);
    }
  }

  function drawGroundFeature(R, f) {
    const { ctx, pal } = R;
    if (f.kind === "field") {
      ctx.fillStyle = pal.c(GROUND.field);
      fillRect(R, f.x - f.w / 2, f.y - f.d / 2, f.x + f.w / 2, f.y + f.d / 2);
      if (f.diamond) {
        // Home plate in the southwest corner, infield dirt toward centre.
        const hx = f.x - f.w / 2 + 18, hy = f.y + f.d / 2 - 18;
        ctx.fillStyle = pal.c(GROUND.dirt);
        polyFill(R, [[hx, hy], [hx + 28, hy], [hx + 28, hy - 28], [hx, hy - 28]]);
        ctx.fillStyle = pal.c(GROUND.field);
        polyFill(R, [[hx + 4, hy - 4], [hx + 24, hy - 4], [hx + 24, hy - 24], [hx + 4, hy - 24]]);
      } else if (R.lod <= 1) {
        ctx.fillStyle = pal.c("#eef2e6");
        for (let k = 1; k < 10; k++) {
          const y = f.y - f.d / 2 + (k * f.d) / 10;
          fillRect(R, f.x - f.w / 2, y - 0.3, f.x + f.w / 2, y + 0.3);
        }
      }
    } else if (f.kind === "pool") {
      ctx.fillStyle = pal.c("#cfc8b8");
      ellipseFill(R, f.x, f.y, 0, f.r + 4);
      ctx.fillStyle = pal.c("#7fd0e0");
      ellipseFill(R, f.x, f.y, 0, f.r);
    }
  }

  function drawBridges(R) {
    // Every street that meets the river crosses it on a bridge.
    const { ctx, pal, X0, Y0, m } = R;
    const X1 = X0 + 600 * m, Y1 = Y0 + 600 * m;
    ctx.fillStyle = pal.c("#8a8782");
    for (const r of ribbons) {
      if (r.kind !== "river") continue;
      for (let s = 0; s + 3 < r.pts.length; s += 2) {
        const ax = r.pts[s], ay = r.pts[s + 1], bx = r.pts[s + 2], by = r.pts[s + 3];
        const X = isoX((ax + bx) / 2, (ay + by) / 2), Y = isoY((ax + bx) / 2, (ay + by) / 2);
        if (X < X0 - 900 || X > X1 + 900 || Y < Y0 - 900 || Y > Y1 + 900) continue;
        const span = r.hw + 6;
        for (let k = Math.ceil((Math.min(ax, bx) - GX) / SX); k <= Math.floor((Math.max(ax, bx) - GX) / SX); k++) {
          const x = GX + k * SX;
          if (bx === ax) continue;
          const y = ay + ((by - ay) * (x - ax)) / (bx - ax);
          const hw = halfStreet(k, true) - 1.5;
          fillRect(R, x - hw, y - span, x + hw, y + span);
        }
        for (let k = Math.ceil((Math.min(ay, by) - GY) / SY); k <= Math.floor((Math.max(ay, by) - GY) / SY); k++) {
          const y = GY + k * SY;
          if (by === ay) continue;
          const x = ax + ((bx - ax) * (y - ay)) / (by - ay);
          const hw = halfStreet(k, false) - 1.5;
          fillRect(R, x - span, y - hw, x + span, y + hw);
        }
      }
    }
  }

  return {
    render, trackLevel, inLake, zoneAt, block, contents, clear, isoBounds,
    get blockCount() { return blocks.size; },
  };

  function isoBounds() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const t of net.tracks) {
      for (let i = 0; i < t.pts.length; i += 2) {
        const X = isoX(t.pts[i], t.pts[i + 1]), Y = isoY(t.pts[i], t.pts[i + 1]);
        x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
      }
    }
    return { x0, x1, y0, y1 };
  }
}

// ---------------------------------------------------------------------------
// Solids

function withKey(o) {
  let cx, cy;
  if (o.x0 !== undefined) { cx = (o.x0 + o.x1) / 2; cy = (o.y0 + o.y1) / 2; }
  else { cx = o.x; cy = o.y; }
  o.key = cx + cy + (o.z0 || 0) * 0.001;
  return o;
}

function landmarkPart(p, cx, cy) {
  const x = cx + (p.dx || 0), y = cy + (p.dy || 0);
  const z0 = p.z0 || 0;
  const STYLE = {
    dark: { wall: "#353b44", roof: "#2a2e35", mat: "dark", fh: 3.9 },
    white: { wall: "#e9e8e2", roof: "#c9c8c2", mat: "white", fh: 3.9 },
    silver: { wall: "#a9c3d6", roof: "#9aa9b5", mat: "glass", fh: 3.6 },
  };
  if (p.t === "box") {
    const s = STYLE[p.style] || { wall: p.color, roof: p.roof || "#a7a39b", mat: p.mat || (p.columns ? "columns" : "brick"), fh: p.fh || 4 };
    if (p.roofT) Object.assign(s, { roofT: p.roofT, rh: p.rh, roof: p.roof || s.roof });
    return withKey({ k: "box", x0: x - p.w / 2, x1: x + p.w / 2, y0: y - p.d / 2, y1: y + p.d / 2, z0, h: p.h, ...s, seed: hash(x | 0, y | 0) });
  }
  if (p.t === "frustum") return withKey({ k: "frustum", x, y, w: p.w, d: p.d, tw: p.tw, td: p.td, z0, h: p.h, xbrace: p.xbrace });
  if (p.t === "cyl") return withKey({ k: "cyl", x, y, r: p.r, z0, h: p.h, color: p.color, scallop: p.scallop, glass: p.glass, dome: p.dome, water: p.water });
  if (p.t === "spire") return withKey({ k: "spire", x, y, z0, h: p.h, color: p.color });
  if (p.t === "wheel") return withKey({ k: "wheel", x, y, r: p.r, z: p.z });
  if (p.t === "bean") return withKey({ k: "bean", x, y });
  return withKey({ k: "spire", x, y, z0, h: 1 });
}

function isoBox(o) {
  let x0, x1, y0, y1, top;
  if (o.x0 !== undefined) { ({ x0, x1, y0, y1 } = o); top = (o.z0 || 0) + o.h; }
  else {
    const r = o.r || o.len || Math.max(o.w || 0, o.d || 0) / 2 || 20;
    x0 = o.x - r; x1 = o.x + r; y0 = o.y - r; y1 = o.y + r;
    top = (o.z0 || 0) + (o.h || 0) + (o.z || 0) + (o.r || 0) + 10;
  }
  return {
    x0: (x0 - y1) * ISO_C, x1: (x1 - y0) * ISO_C,
    y0: (x0 + y0) * ISO_C * 0.5 - top * ISO_Z, y1: (x1 + y1) * ISO_C * 0.5,
  };
}

function drawObj(R, o) {
  switch (o.k) {
    case "box": return drawBox(R, o);
    case "tree": return drawTree(R, o);
    case "car": return drawCar(R, o);
    case "cyl": return drawCyl(R, o);
    case "frustum": return drawFrustum(R, o);
    case "spire": return drawSpire(R, o);
    case "wheel": return drawWheel(R, o);
    case "plane": return drawPlane(R, o);
    case "bean": return drawBean(R, o);
  }
}

function P2(R, x, y, z) { return [R.px(x, y), R.py(x, y, z)]; }

function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function drawBox(R, o) {
  const { ctx, pal, lod, m } = R;
  const { x0, y0, x1, y1 } = o;
  const z0 = o.z0 || 0, z1 = z0 + o.h;
  const a = P2(R, x0, y1, z0), b = P2(R, x1, y1, z0), c = P2(R, x1, y0, z0);
  const a2 = P2(R, x0, y1, z1), b2 = P2(R, x1, y1, z1), c2 = P2(R, x1, y0, z1), d2 = P2(R, x0, y0, z1);
  const glass = o.mat === "glass" || o.mat === "glass2";
  const light = glass ? 1.06 : 1, dark = glass ? 0.8 : 0.76;
  // Walls: the south face takes the light, the east face is in shade.
  ctx.fillStyle = pal.c(o.wall, light);
  poly(ctx, [a, b, b2, a2]); ctx.fill();
  ctx.fillStyle = pal.c(o.wall, dark);
  poly(ctx, [b, c, c2, b2]); ctx.fill();
  if (lod <= 1 || (lod === 2 && o.h > 40) || pal.lit) {
    faceDetail(R, o, x0, y1, x1, y1, z0, z1, "s");
    faceDetail(R, o, x1, y1, x1, y0, z0, z1, "e");
  }
  // Roof
  if (o.roofT === "hip" || o.roofT === "gable") drawPitched(R, o, z1);
  else {
    ctx.fillStyle = pal.c(o.roof || "#9b9891", 1.06);
    poly(ctx, [a2, b2, c2, d2]); ctx.fill();
    if (lod === 0 && o.h > 5 && (x1 - x0) > 3) {
      const i = 0.55;
      ctx.fillStyle = pal.c(o.roof || "#9b9891", 0.93);
      poly(ctx, [P2(R, x0 + i, y1 - i, z1), P2(R, x1 - i, y1 - i, z1), P2(R, x1 - i, y0 + i, z1), P2(R, x0 + i, y0 + i, z1)]); ctx.fill();
      if (o.skylights) {
        ctx.fillStyle = pal.c("#a9c6d8", 0.95);
        for (let x = x0 + 4; x < x1 - 4; x += 7) poly(ctx, [P2(R, x, y1 - 3, z1), P2(R, x + 1.6, y1 - 3, z1), P2(R, x + 1.6, y0 + 3, z1), P2(R, x, y0 + 3, z1)]), ctx.fill();
      }
    }
  }
  if (lod <= 1 && m < 1.6) {
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]);
    ctx.moveTo(b[0], b[1]); ctx.lineTo(b2[0], b2[1]);
    if (!o.roofT) { ctx.moveTo(a2[0], a2[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(c2[0], c2[1]); }
    ctx.moveTo(a[0], a[1]); ctx.lineTo(a2[0], a2[1]);
    ctx.moveTo(c[0], c[1]); ctx.lineTo(c2[0], c2[1]);
    ctx.stroke();
  }
  if (o.tank && lod === 0) drawTank(R, x0 + (x1 - x0) * 0.7, y0 + (y1 - y0) * 0.35, z1);
}

function faceDetail(R, o, ax, ay, bx, by, z0, z1, side) {
  const { ctx, pal, m } = R;
  const L = Math.hypot(bx - ax, by - ay);
  const fh = o.fh || 3.5;
  const at = (t, z) => P2(R, ax + (bx - ax) * t, ay + (by - ay) * t, z);
  if ((fh * ISO_Z) / m < 2.2 || L < 2) {
    // Too far out for windows; at night, scatter lit ones instead.
    if (!pal.lit || o.mat === "ind" || o.mat === "plain") return;
    // Lit windows as short strips on rows a couple of pixels apart, so they
    // read as floors and leave most of the wall dark enough to see its shape.
    const seed = (o.seed ?? o.x0 * 7 + o.y0 * 13) | 0;
    const sideK = side === "s" ? 3 : 4;
    const w = m >= 16 ? 2 : m >= 1.5 ? 3 : 2, hh = m >= 16 ? 2 : 1;
    const rowZ = (2.5 * m) / ISO_Z;
    const rows = Math.max(z1 - z0 >= 4 ? 1 : 0, Math.floor((z1 - z0 - 1.5) / rowZ));
    if (rows < 1) return;
    const rz = Math.min(rowZ, (z1 - z0 - 1) / rows);
    const cov = o.mat === "row" || o.roofT ? 0.1 : m >= 16 ? 0.22 : 0.1;
    const want = ((L / m) * rows * 2.5 * cov) / (w * hh);
    const n = Math.min(300, Math.floor(want + (hash(seed, 99, sideK) % 100) / 100));
    if (!n) return;
    const path = new Path2D();
    for (let k = 0; k < n; k++) {
      const hsh = hash(seed, k, sideK);
      const [x, y] = at(((hsh >>> 3) % 1000) / 1000, z0 + 1 + ((hsh % rows) + 0.5) * rz);
      path.rect(Math.round(x - w / 2), Math.round(y), w, hh);
    }
    ctx.fillStyle = pal.lit;
    ctx.fill(path);
    return;
  }
  const nF = Math.floor((z1 - z0 - 0.5) / fh);
  const shade = side === "s" ? 1 : 0.78;
  const lit = pal.lit;
  const storeHere = o.store && o.storeFace === side;

  if (storeHere && z0 === 0) {
    ctx.fillStyle = lit ? lit : pal.c("#3d4a5a", shade);
    poly(ctx, [at(0.04, 0.4), at(0.96, 0.4), at(0.96, 3.0), at(0.04, 3.0)]); ctx.fill();
    ctx.fillStyle = pal.c(o.store, shade);
    poly(ctx, [at(0, 3.0), at(1, 3.0), at(1, 3.8), at(0, 3.8)]); ctx.fill();
  }
  const f0 = storeHere && z0 === 0 ? 1 : 0;

  if (o.mat === "glass" || o.mat === "glass2" || o.mat === "dark") {
    // Curtain wall: a line at each floor, and mullions close in.
    ctx.strokeStyle = o.mat === "dark" ? pal.c("#5c6470", shade) : pal.c(o.wall, shade * 0.82);
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    const every = (fh * ISO_Z) / m < 4 ? 2 : 1;
    for (let f = 1; f <= nF; f += every) {
      const [p, q] = [at(0, z0 + f * fh), at(1, z0 + f * fh)];
      ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    }
    if (3 / m > 3) {
      for (let t = 3; t < L; t += 3) {
        const [p, q] = [at(t / L, z0), at(t / L, z1)];
        ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
      }
    }
    ctx.stroke();
    if (lit) {
      ctx.fillStyle = lit;
      ctx.beginPath();
      for (let f = f0; f < nF; f++) {
        const hsh = hash(o.seed | 0, f, side === "s" ? 1 : 2);
        if (hsh % 3) continue;
        const t0 = ((hsh >>> 4) % 70) / 100, t1 = Math.min(1, t0 + 0.1 + ((hsh >>> 12) % 30) / 100);
        const zb = z0 + f * fh + 0.4, zt = zb + fh - 0.9;
        const pts = [at(t0, zb), at(t1, zb), at(t1, zt), at(t0, zt)];
        ctx.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < 4; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      }
      ctx.fill();
    }
    return;
  }

  if (o.mat === "columns") {
    ctx.fillStyle = pal.c(o.wall, shade * 0.82);
    ctx.beginPath();
    for (let t = 2; t < L - 1; t += 4) {
      const pts = [at(t / L, z0 + 2), at((t + 1.6) / L, z0 + 2), at((t + 1.6) / L, z1 - 3), at(t / L, z1 - 3)];
      ctx.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < 4; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    }
    ctx.fill();
    return;
  }

  if (o.mat === "plain" || o.mat === "ind") {
    if (o.mat === "ind" && lit) return;
    // Warehouses get a band of clerestory windows.
    if (o.mat === "ind") {
      ctx.fillStyle = pal.c("#56606a", shade);
      poly(ctx, [at(0.03, z1 - 3), at(0.97, z1 - 3), at(0.97, z1 - 1.8), at(0.03, z1 - 1.8)]); ctx.fill();
    }
    return;
  }

  // Punched windows in brick, stone, concrete and siding.
  const ws = o.mat === "white" ? 2 : o.mat === "concrete" ? 2.6 : 3.0;
  const ww = o.mat === "white" ? 0.9 : o.mat === "concrete" ? 1.7 : 1.25;
  const wh = Math.min(fh - 1.1, 1.9);
  const k = Math.max(1, Math.floor(L / ws));
  const winPx = (ww * 0.7) / m;
  const dark = new Path2D(), on = new Path2D();
  for (let f = f0; f < nF; f++) {
    const zb = z0 + f * fh + (fh - wh) * 0.55, zt = zb + wh;
    if (winPx < 1.1) {
      // Too small for single windows: one band per floor.
      const pts = [at(0.08, zb), at(0.92, zb), at(0.92, zt), at(0.08, zt)];
      const target = lit && hash(o.seed | 0, f, side.charCodeAt(0)) % 2 === 0 ? on : dark;
      target.moveTo(pts[0][0], pts[0][1]); for (let q = 1; q < 4; q++) target.lineTo(pts[q][0], pts[q][1]);
      continue;
    }
    for (let cI = 0; cI < k; cI++) {
      const tc = (cI + 0.5) / k;
      const t0 = tc - ww / (2 * L), t1 = tc + ww / (2 * L);
      const pts = [at(t0, zb), at(t1, zb), at(t1, zt), at(t0, zt)];
      const target = lit && hash(o.seed | 0, f * 31 + cI, side.charCodeAt(0)) % 100 < 55 ? on : dark;
      target.moveTo(pts[0][0], pts[0][1]); for (let q = 1; q < 4; q++) target.lineTo(pts[q][0], pts[q][1]);
    }
  }
  ctx.fillStyle = pal.c(o.mat === "white" ? "#8c9aa8" : "#45536a", shade);
  ctx.fill(dark);
  if (lit) { ctx.fillStyle = lit; ctx.fill(on); }
}

function drawPitched(R, o, z1) {
  const { ctx, pal } = R;
  const { x0, y0, x1, y1 } = o;
  const top = z1 + o.rh;
  const cx = (x0 + x1) / 2;
  const roof = o.roof || "#7a5546";
  if (o.roofT === "gable") {
    // Ridge runs front to back (north-south).
    ctx.fillStyle = pal.c(roof, 1.1);
    poly(ctx, [P2(R, x0, y0, z1), P2(R, x0, y1, z1), P2(R, cx, y1, top), P2(R, cx, y0, top)]); ctx.fill();
    ctx.fillStyle = pal.c(roof, 0.8);
    poly(ctx, [P2(R, x1, y0, z1), P2(R, x1, y1, z1), P2(R, cx, y1, top), P2(R, cx, y0, top)]); ctx.fill();
    ctx.fillStyle = pal.c(o.wall, 1);
    poly(ctx, [P2(R, x0, y1, z1), P2(R, x1, y1, z1), P2(R, cx, y1, top)]); ctx.fill();
    return;
  }
  const r = Math.min(x1 - x0, y1 - y0) / 2;
  const alongY = y1 - y0 >= x1 - x0;
  const r1 = alongY ? [cx, y0 + r] : [x0 + r, (y0 + y1) / 2];
  const r2 = alongY ? [cx, y1 - r] : [x1 - r, (y0 + y1) / 2];
  const T1 = P2(R, r1[0], r1[1], top), T2 = P2(R, r2[0], r2[1], top);
  const A = P2(R, x0, y0, z1), B = P2(R, x1, y0, z1), C = P2(R, x1, y1, z1), D = P2(R, x0, y1, z1);
  if (alongY) {
    ctx.fillStyle = pal.c(roof, 1.12); poly(ctx, [A, D, T2, T1]); ctx.fill();
    ctx.fillStyle = pal.c(roof, 0.78); poly(ctx, [B, C, T2, T1]); ctx.fill();
    ctx.fillStyle = pal.c(roof, 1.0); poly(ctx, [D, C, T2]); ctx.fill();
  } else {
    ctx.fillStyle = pal.c(roof, 1.12); poly(ctx, [A, D, T1]); ctx.fill();
    ctx.fillStyle = pal.c(roof, 1.0); poly(ctx, [D, C, T2, T1]); ctx.fill();
    ctx.fillStyle = pal.c(roof, 0.78); poly(ctx, [B, C, T2]); ctx.fill();
  }
}

function drawTree(R, o) {
  const { ctx, pal, m, lod } = R;
  const r = o.r / m;
  const [gx, gy] = P2(R, o.x, o.y, 0);
  const [tx, ty] = P2(R, o.x, o.y, o.h * 0.62);
  const base = o.tone ? "#5d8f3c" : "#4c8a3b";
  if (lod <= 1 && r > 1.5) {
    ctx.fillStyle = pal.shadow;
    ctx.beginPath(); ctx.ellipse(gx + r * 0.6, gy + r * 0.1, r * 1.05, r * 0.5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = pal.c("#6b4a30");
    ctx.lineWidth = Math.max(0.8, 0.5 / m);
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(tx, ty); ctx.stroke();
  }
  ctx.fillStyle = pal.c(base, 0.82);
  ctx.beginPath(); ctx.arc(tx, ty, Math.max(0.8, r), 0, 7); ctx.fill();
  if (r > 1.6) {
    ctx.fillStyle = pal.c(base, 1.05);
    ctx.beginPath(); ctx.arc(tx - r * 0.18, ty - r * 0.2, r * 0.78, 0, 7); ctx.fill();
    ctx.fillStyle = pal.c("#7cb653", 1);
    ctx.beginPath(); ctx.arc(tx - r * 0.38, ty - r * 0.42, r * 0.36, 0, 7); ctx.fill();
  }
}

function drawCar(R, o) {
  const along = o.dir === 1;
  const hl = 2.2, hw = 0.9;
  const box = along
    ? { x0: o.x - hw, x1: o.x + hw, y0: o.y - hl, y1: o.y + hl }
    : { x0: o.x - hl, x1: o.x + hl, y0: o.y - hw, y1: o.y + hw };
  drawBox(R, { k: "box", ...box, z0: 0.2, h: 1.1, wall: o.color, roof: o.color, mat: "plain" });
  const c = { x0: box.x0 + (along ? 0.15 : 1), x1: box.x1 - (along ? 0.15 : 1.2), y0: box.y0 + (along ? 1 : 0.15), y1: box.y1 - (along ? 1.2 : 0.15) };
  drawBox(R, { k: "box", ...c, z0: 1.3, h: 0.5, wall: "#3a4656", roof: o.color, mat: "plain" });
}

function drawTank(R, x, y, z) {
  const { ctx, pal, m } = R;
  ctx.strokeStyle = pal.c("#4a3a30");
  ctx.lineWidth = Math.max(0.6, 0.3 / m);
  ctx.beginPath();
  for (const [dx, dy] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
    const [p, q] = [P2(R, x + dx, y + dy, z), P2(R, x + dx, y + dy, z + 3)];
    ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
  }
  ctx.stroke();
  drawCyl(R, { x, y, r: 2.1, z0: z + 3, h: 3.6, color: "#8a5a3c", cone: true });
}

function drawCyl(R, o) {
  const { ctx, pal, m } = R;
  const z0 = o.z0 || 0, z1 = z0 + o.h;
  const [bx, by] = P2(R, o.x, o.y, z0);
  const [tx, ty] = P2(R, o.x, o.y, z1);
  const rx = o.r / m, ry = (o.r * 0.5) / m;
  const g = ctx.createLinearGradient(tx - rx, 0, tx + rx, 0);
  g.addColorStop(0, pal.c(o.color, 1.08));
  g.addColorStop(0.45, pal.c(o.color, 0.95));
  g.addColorStop(1, pal.c(o.color, 0.68));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(tx + rx, ty);
  ctx.lineTo(bx + rx, by);
  ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(tx - rx, ty);
  ctx.ellipse(tx, ty, rx, ry, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();
  if (o.scallop && (o.scallop * ISO_Z) / m > 1.6) {
    // Marina City's balconies: a scalloped ring at every floor.
    ctx.strokeStyle = pal.c(o.color, 0.78);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let z = z0 + 18; z < z1; z += o.scallop) {
      const [cx, cy] = P2(R, o.x, o.y, z);
      ctx.moveTo(cx + rx, cy);
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
    }
    ctx.stroke();
  }
  if (o.glass && pal.lit) {
    ctx.fillStyle = pal.lit;
    for (let z = z0 + 4, f = 0; z < z1 - 2; z += 3.4, f++) {
      if (hash(o.x | 0, f) % 3) continue;
      const [cx, cy] = P2(R, o.x, o.y, z);
      ctx.fillRect(cx - rx * 0.6 + (hash(f, 2) % 10) * rx * 0.08, cy + ry * 0.6, Math.max(1, rx * 0.25), Math.max(0.8, 1.6 / m));
    }
  }
  if (o.stack) {
    ctx.fillStyle = pal.c("#2c2a28");
    ctx.beginPath(); ctx.ellipse(tx, ty, rx, ry, 0, 0, 7); ctx.fill();
    return;
  }
  ctx.fillStyle = pal.c(o.water ? "#9ad9e6" : o.color, o.water ? 1 : 1.12);
  ctx.beginPath(); ctx.ellipse(tx, ty, rx, ry, 0, 0, 7); ctx.fill();
  if (o.dome) {
    ctx.fillStyle = pal.c(o.dome);
    ctx.beginPath(); ctx.ellipse(tx, ty, rx * 0.8, rx * 0.7, 0, Math.PI, 0); ctx.fill();
  }
  if (o.cone) {
    ctx.fillStyle = pal.c("#5a4030");
    ctx.beginPath(); ctx.moveTo(tx - rx, ty); ctx.lineTo(tx, ty - 1.6 / m); ctx.lineTo(tx + rx, ty); ctx.closePath(); ctx.fill();
  }
}

function drawFrustum(R, o) {
  const { ctx, pal, m, lod } = R;
  const z0 = o.z0 || 0, z1 = z0 + o.h;
  const b = { x0: o.x - o.w / 2, x1: o.x + o.w / 2, y0: o.y - o.d / 2, y1: o.y + o.d / 2 };
  const t = { x0: o.x - o.tw / 2, x1: o.x + o.tw / 2, y0: o.y - o.td / 2, y1: o.y + o.td / 2 };
  const S = [P2(R, b.x0, b.y1, z0), P2(R, b.x1, b.y1, z0), P2(R, t.x1, t.y1, z1), P2(R, t.x0, t.y1, z1)];
  const E = [P2(R, b.x1, b.y1, z0), P2(R, b.x1, b.y0, z0), P2(R, t.x1, t.y0, z1), P2(R, t.x1, t.y1, z1)];
  ctx.fillStyle = pal.c("#353b44", 1.05); poly(ctx, S); ctx.fill();
  ctx.fillStyle = pal.c("#353b44", 0.72); poly(ctx, E); ctx.fill();
  ctx.fillStyle = pal.c("#2a2e35"); poly(ctx, [P2(R, t.x0, t.y1, z1), P2(R, t.x1, t.y1, z1), P2(R, t.x1, t.y0, z1), P2(R, t.x0, t.y0, z1)]); ctx.fill();
  if (lod <= 2) {
    // The X-braces that make the Hancock the Hancock.
    ctx.strokeStyle = pal.c("#6b737e");
    ctx.lineWidth = Math.max(0.7, 1.2 / m);
    ctx.beginPath();
    for (const F of [S, E]) {
      const lerp = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
      for (let s = 0; s < o.xbrace; s++) {
        const u0 = s / o.xbrace, u1 = (s + 1) / o.xbrace;
        const l0 = lerp(F[0], F[3], u0), r0 = lerp(F[1], F[2], u0), l1 = lerp(F[0], F[3], u1), r1 = lerp(F[1], F[2], u1);
        ctx.moveTo(l0[0], l0[1]); ctx.lineTo(r1[0], r1[1]);
        ctx.moveTo(r0[0], r0[1]); ctx.lineTo(l1[0], l1[1]);
        ctx.moveTo(l1[0], l1[1]); ctx.lineTo(r1[0], r1[1]);
      }
    }
    ctx.stroke();
  }
  if (pal.lit) {
    ctx.fillStyle = pal.lit;
    for (let f = 0; f < 90; f += 1) {
      if (hash(f, 11) % 4) continue;
      const u = f / 95;
      const p = [S[0][0] + (S[3][0] - S[0][0]) * u, S[0][1] + (S[3][1] - S[0][1]) * u];
      const q = [S[1][0] + (S[2][0] - S[1][0]) * u, S[1][1] + (S[2][1] - S[1][1]) * u];
      const a = (hash(f, 12) % 60) / 100;
      ctx.fillRect(p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a - 1, Math.max(1, (q[0] - p[0]) * 0.2), Math.max(0.8, 1.5 / m));
    }
  }
}

function drawSpire(R, o) {
  const { ctx, pal, m } = R;
  const [p, q] = [P2(R, o.x, o.y, o.z0), P2(R, o.x, o.y, o.z0 + o.h)];
  ctx.strokeStyle = pal.c(o.color || "#e4e4e0");
  ctx.lineWidth = Math.max(0.8, 1.6 / m);
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  if (pal.night) { ctx.fillStyle = "#ff4a4a"; ctx.fillRect(q[0] - 1, q[1] - 1, 2, 2); }
}

function drawWheel(R, o) {
  const { ctx, pal, m } = R;
  const pt = (a, r = o.r) => P2(R, o.x, o.y + Math.cos(a) * r, o.z + Math.sin(a) * r);
  ctx.strokeStyle = pal.c("#e8e4dc", 0.9);
  ctx.lineWidth = Math.max(0.8, 1.2 / m);
  ctx.beginPath();
  for (const s of [-1, 1]) {
    const [g, c] = [P2(R, o.x, o.y + s * o.r * 0.45, 0), P2(R, o.x, o.y, o.z)];
    ctx.moveTo(g[0], g[1]); ctx.lineTo(c[0], c[1]);
  }
  ctx.stroke();
  ctx.strokeStyle = pal.c("#f2efe8");
  ctx.lineWidth = Math.max(0.6, 0.7 / m);
  ctx.beginPath();
  const c = pt(0, 0);
  for (let k = 0; k < 16; k++) {
    const p = pt((k / 16) * Math.PI * 2);
    ctx.moveTo(c[0], c[1]); ctx.lineTo(p[0], p[1]);
  }
  ctx.stroke();
  ctx.lineWidth = Math.max(1, 1.8 / m);
  ctx.beginPath();
  for (let k = 0; k <= 48; k++) {
    const p = pt((k / 48) * Math.PI * 2);
    if (k === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
  }
  ctx.stroke();
  const cols = ["#ff5a7a", "#ffd166", "#34b8ff", "#4be08a"];
  for (let k = 0; k < 20; k++) {
    const p = pt((k / 20) * Math.PI * 2);
    ctx.fillStyle = pal.lit && k % 2 ? pal.lit : pal.c(cols[k % 4]);
    const s = Math.max(1.2, 2.4 / m);
    ctx.fillRect(p[0] - s / 2, p[1] - s / 2, s, s);
  }
}

function drawPlane(R, o) {
  const { ctx, pal } = R;
  const ca = Math.cos(o.ang), sa = Math.sin(o.ang);
  const L = o.len, W = L * 0.95;
  const at = (u, v, z = 4) => P2(R, o.x + ca * u - sa * v, o.y + sa * u + ca * v, z);
  ctx.fillStyle = pal.shadow;
  poly(ctx, [at(-L / 2, -2, 0), at(L / 2, -2, 0), at(L / 2, 2, 0), at(-L / 2, 2, 0)]); ctx.fill();
  ctx.fillStyle = pal.c("#f2f2ef");
  poly(ctx, [at(L * 0.05, -W / 2), at(L * 0.18, -W / 2), at(L * 0.2, 0), at(L * 0.18, W / 2), at(L * 0.05, W / 2), at(-L * 0.05, 0)]); ctx.fill();
  poly(ctx, [at(-L / 2, -W / 5), at(-L * 0.42, -W / 5), at(-L * 0.38, 0), at(-L * 0.42, W / 5), at(-L / 2, W / 5)]); ctx.fill();
  ctx.fillStyle = pal.c("#e6e8ec");
  poly(ctx, [at(-L / 2, -1.8), at(L / 2 - 2, -1.8), at(L / 2, 0), at(L / 2 - 2, 1.8), at(-L / 2, 1.8)]); ctx.fill();
  ctx.fillStyle = pal.c("#2f5f9e");
  poly(ctx, [at(-L / 2, -0.4, 4), at(-L * 0.42, -0.4, 4), at(-L * 0.46, -0.4, 11), at(-L / 2, -0.4, 11)]); ctx.fill();
}

function drawBean(R, o) {
  const { ctx, pal, m } = R;
  const [x, y] = P2(R, o.x, o.y, 2.5);
  const g = ctx.createLinearGradient(x - 10 / m, y - 3 / m, x + 10 / m, y + 3 / m);
  g.addColorStop(0, "#f4f6f8"); g.addColorStop(0.5, pal.c("#9fa9b5")); g.addColorStop(1, "#e2e6ea");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x, y, 10 / m, 4 / m, 0, 0, 7); ctx.fill();
}

// Ground helpers

function fillRect(R, x0, y0, x1, y1) {
  const { ctx, px, py } = R;
  ctx.beginPath();
  ctx.moveTo(px(x0, y0), py(x0, y0));
  ctx.lineTo(px(x1, y0), py(x1, y0));
  ctx.lineTo(px(x1, y1), py(x1, y1));
  ctx.lineTo(px(x0, y1), py(x0, y1));
  ctx.closePath();
  ctx.fill();
}

function polyFill(R, pts) {
  const { ctx, px, py } = R;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x, y), py(x, y)) : ctx.moveTo(px(x, y), py(x, y))));
  ctx.closePath();
  ctx.fill();
}

function ellipseFill(R, x, y, z, r) {
  const { ctx, px, py, m } = R;
  ctx.beginPath();
  ctx.ellipse(px(x, y), py(x, y, z), r / m, r / (2 * m), 0, 0, 7);
  ctx.fill();
}

// A polyline thickened to a band of half-width hw, offset sideways by `off`.
function ribbon(pts, hw, off = 0) {
  const n = pts.length / 2;
  const L = [], Rr = [];
  for (let i = 0; i < n; i++) {
    const xa = pts[Math.max(0, i - 1) * 2], ya = pts[Math.max(0, i - 1) * 2 + 1];
    const xb = pts[Math.min(n - 1, i + 1) * 2], yb = pts[Math.min(n - 1, i + 1) * 2 + 1];
    const len = Math.hypot(xb - xa, yb - ya) || 1;
    const nx = -(yb - ya) / len, ny = (xb - xa) / len;
    const x = pts[i * 2], y = pts[i * 2 + 1];
    L.push([x + nx * (off - hw), y + ny * (off - hw)]);
    Rr.push([x + nx * (off + hw), y + ny * (off + hw)]);
  }
  return L.concat(Rr.reverse());
}

function fillRibbon(R, pts, hw) {
  polyFill(R, ribbon(pts, hw));
}

function solidLine(R, pts, color, width, off) {
  const { ctx, px, py, m } = R;
  const side = ribbon(pts, 0, off).slice(0, pts.length / 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.5, width / m);
  ctx.beginPath();
  side.forEach(([x, y], i) => (i ? ctx.lineTo(px(x, y), py(x, y)) : ctx.moveTo(px(x, y), py(x, y))));
  ctx.stroke();
}

function dashLine(R, pts, color, width, dash, gap, off = 0) {
  const { ctx, m } = R;
  ctx.setLineDash([dash / m, gap / m]);
  solidLine(R, pts, color, width, off);
  ctx.setLineDash([]);
}

export function segDist(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const den = dx * dx + dy * dy || 1;
  const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / den));
  return Math.hypot(ax + u * dx - x, ay + u * dy - y);
}

