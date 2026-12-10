import { buildRoute, project } from "./lib/route.js";
import {
  SPRITES, PALETTE, LANDMARKS, NAVY_PIER, RIVER, BOATS, BOAT_RANGE,
  parseSprite, chicagoDate, greenRiver, holidaySeason, monsterPose, codeListener,
} from "./lib/eggs.js";
import { sampleTrains, sampleArrivals } from "./lib/sim.js";
import { parsePositions, parseArrivals } from "./lib/cta.js";
import { ICONS, PLACES } from "./lib/places.js";
import { sunElevation, skyPhase } from "./lib/sky.js";
import { toggleFavorite, loadFavorites, saveFavorites } from "./lib/favorites.js";
import { createCity, isoX, isoY, fromIso, ISO_Z, segDist } from "./lib/city.js";

const LINES = [
  ["red", "Red"], ["blue", "Blue"], ["brn", "Brown"], ["g", "Green"],
  ["o", "Orange"], ["p", "Purple"], ["pnk", "Pink"], ["y", "Yellow"],
].map(([code, name]) => ({ code, name }));
const LINE_ORDER = LINES.map((l) => l.code);
const LINE_NAME = Object.fromEntries(LINES.map((l) => [l.code, l.name]));

const FEED_URL = document.documentElement.dataset.feed;
const FEED_EVERY = 30_000;
const MILE = 1609;
// State St and Madison St, the zero lines of Chicago's address grid, in map meters.
const GRID_ORIGIN = { x: 10135, y: -221 };

const canvas = document.getElementById("map");
const ctx = canvas.getContext("2d", { alpha: false });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

const css = getComputedStyle(document.documentElement);
const color = (name) => css.getPropertyValue(name).trim();
const LINE_RGB = Object.fromEntries(LINE_ORDER.map((c) => [c, rgb(color(`--line-${c}`))]));
// Map colours come from CSS and change with the sky, so they're re-read
// whenever the phase does.
const COLORS = {};
const LAKE = new Set();
const SKY_VARS = {
  ground: "--ground", grid: "--grid", lakeA: "--lake-a", lakeB: "--lake-b", glint: "--lake-glint",
  shore: "--shore", station: "--station", ink: "--ink", pier: "--pier", river: "--river", riverGreen: "--river-green",
};
function readColors() {
  for (const [k, v] of Object.entries(SKY_VARS)) COLORS[k] = rgb(color(v));
  LAKE.clear();
  [COLORS.lakeA, COLORS.lakeB, COLORS.glint].forEach((c) => LAKE.add(c));
}

// ?sky=night (or day, dusk) previews a phase; otherwise follow the sun.
const SKY_PARAM = new URLSearchParams(location.search).get("sky");
function updateSky() {
  const phase = ["day", "dusk", "night"].includes(SKY_PARAM) ? SKY_PARAM : skyPhase(sunElevation(new Date(), 41.88, -87.63));
  const root = document.documentElement;
  if (root.dataset.sky === phase && LAKE.size) return;
  root.dataset.sky = phase;
  readColors();
  document.querySelector('meta[name="theme-color"]').content = color("--ground");
  state.bgDirty = true;
  state.city.tiles.clear();
}

const FRAMES = Object.fromEntries(Object.entries(SPRITES).map(([k, frames]) => [k, frames.map(parseSprite)]));
const ICON_FRAMES = Object.fromEntries(Object.entries(ICONS).map(([k, rows]) => [k, parseSprite(rows)]));
// Boats heading west face the other way.
FRAMES.boatWest = SPRITES.boat.map((rows) => parseSprite(rows.map((r) => [...r].reverse().join(""))));

// ?date=2026-03-14 previews the date-driven surprises.
const dateParam = new URLSearchParams(location.search).get("date");
const today = chicagoDate(dateParam ? new Date(`${dateParam}T12:00:00-06:00`) : new Date());
const SEASON = { green: greenRiver(today), holiday: holidaySeason(today) };
const KONAMI = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"];

const state = {
  net: null,
  routes: [],
  segsByLine: {},
  bounds: null,
  view: { cx: 0, cy: 0, mpp: 100 },
  fitMpp: 100,
  fb: { w: 0, h: 0, scale: 3 },
  bg: null,
  bgDirty: true,
  hidden: new Set(),
  trains: [],
  drawn: [], // [{train, px, py}] from the last frame, for hit testing
  eggs: [], // [{x0, y0, x1, y1, label, note}] sprites drawn in the last frame
  water: null, // projected river and pier
  monster: { at: 0, x: 0, y: 0, next: 0 },
  places: [], // station details and standalone spots, in map meters
  // dataAt: when list was true; askedAt: last request; failedAt: last live failure.
  favs: loadFavorites(),
  board: { open: false, line: "red", station: null, list: [], dataAt: 0, askedAt: 0, live: false, failedAt: 0, rows: [] },
  hover: null,
  selected: null,
  // The city view: an isometric model drawn in cached tiles (lib/city.js).
  city: { on: false, model: null, tiles: new Map(), phase: "", iso: null },
  live: { prev: new Map(), curr: new Map(), at: 0, ok: false, failed: false },
};

init().catch((err) => {
  document.getElementById("note").textContent = "The map data didn’t load. Try refreshing the page.";
  console.error(err);
});

async function init() {
  const res = await fetch(`data/network.json?v=${document.documentElement.dataset.version}`);
  if (!res.ok) throw new Error(`network.json ${res.status}`);
  const net = await res.json();
  state.net = net;
  state.routes = net.routes.map(buildRoute);
  indexTracks(net);
  const flat = (path) => path.flatMap(([lat, lon]) => { const p = project(lat, lon, net.origin); return [p.x, p.y]; });
  state.water = { river: RIVER.map(flat), pier: flat(NAVY_PIER) };
  state.places = PLACES.map((p) => ({ ...p, ...project(p.lat, p.lon, net.origin) })).sort((a, b) => a.tier - b.tier);
  state.monster.next = performance.now() + 9000;
  const summon = codeListener(KONAMI, () => spawnMonster(performance.now(), true));
  addEventListener("keydown", (e) => summon(e.key.toLowerCase()));
  updateSky();
  setInterval(updateSky, 60_000);
  buildLegend();
  buildBoard();
  bindInput();
  bindViewSwitch();
  resize();
  startView();
  addEventListener("resize", () => { resize(); clampView(); });
  if (FEED_URL) pollFeed();
  tickClock();
  setInterval(tickClock, 15_000);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Network prep

function indexTracks(net) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const code of LINE_ORDER) state.segsByLine[code] = [];
  for (const t of net.tracks) {
    const lines = LINE_ORDER.filter((c) => t.l.includes(c));
    // Lines sharing track run side by side, one map pixel apart.
    // Whole-pixel offsets, so two lanes never round onto the same pixel on a diagonal.
    t.lanes = lines.map((code, i) => ({ code, off: i - Math.floor((lines.length - 1) / 2) }));
    for (let i = 0; i < t.pts.length; i += 2) {
      minX = Math.min(minX, t.pts[i]); maxX = Math.max(maxX, t.pts[i]);
      minY = Math.min(minY, t.pts[i + 1]); maxY = Math.max(maxY, t.pts[i + 1]);
    }
    for (const lane of t.lanes) {
      for (let i = 0; i + 3 < t.pts.length; i += 2) {
        state.segsByLine[lane.code].push({ ax: t.pts[i], ay: t.pts[i + 1], bx: t.pts[i + 2], by: t.pts[i + 3], off: lane.off, t });
      }
    }
  }
  state.bounds = { minX, minY, maxX, maxY };
}

// ---------------------------------------------------------------------------
// View

function resize() {
  const dpr = devicePixelRatio || 1;
  const cssPx = state.city.on ? 1 : 2;
  const devPx = Math.max(1, Math.round(cssPx * dpr));
  const w = Math.ceil((innerWidth * dpr) / devPx);
  const h = Math.ceil((innerHeight * dpr) / devPx);
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = `${(w * devPx) / dpr}px`;
  canvas.style.height = `${(h * devPx) / dpr}px`;
  const oldW = state.fb.w;
  state.fb = { w, h, scale: devPx / dpr };
  state.bg = ctx.createImageData(w, h);
  state.bgDirty = true;
  if (oldW) state.fitMpp = fitMpp();
}

function fitMpp() {
  const { minX, minY, maxX, maxY } = state.bounds;
  const { w, h } = state.fb;
  // Leave room for the header and legend on small screens.
  const usableH = innerWidth < 700 ? h * 0.72 : h * 0.9;
  if (state.city.on) {
    const b = state.city.iso;
    return Math.max((b.x1 - b.x0) / (w * 0.9), (b.y1 - b.y0) / usableH);
  }
  return Math.max((maxX - minX) / (w * 0.9), (maxY - minY) / usableH);
}

function fit() {
  const { minX, minY, maxX, maxY } = state.bounds;
  state.fitMpp = fitMpp();
  const shiftDown = innerWidth < 700 ? state.fitMpp * state.fb.h * 0.02 : 0;
  if (state.city.on) {
    const b = state.city.iso;
    const c = fromIso((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2 - shiftDown);
    setView(c.x, c.y, state.fitMpp);
    return;
  }
  setView((minX + maxX) / 2, (minY + maxY) / 2 - shiftDown, state.fitMpp);
}

// The city opens close in on downtown, the Loop and the river in front;
// the fit button still shows the whole system.
function startView() {
  if (!state.city.on || new URLSearchParams(location.search).has("fit")) return fit();
  state.fitMpp = fitMpp();
  const p = project(41.8850, -87.6290, state.net.origin);
  const cssMpp = Math.min(4, Math.max(1.8, 4200 / innerWidth));
  setView(p.x, p.y, cssMpp * state.fb.scale);
}

function setView(cx, cy, mpp) {
  state.view = { cx, cy, mpp };
  clampView();
}

function clampView() {
  const v = state.view;
  const { minX, minY, maxX, maxY } = state.bounds;
  v.mpp = clampMpp(v.mpp);
  v.cx = Math.min(Math.max(v.cx, minX), maxX);
  v.cy = Math.min(Math.max(v.cy, minY), maxY);
  state.bgDirty = true;
}

function clampMpp(mpp) {
  // The city lets you get close enough to count windows: 0.15 m per CSS pixel.
  const min = state.city.on ? 0.15 * state.fb.scale : 4;
  return Math.min(Math.max(mpp, min), state.fitMpp * 1.6);
}

function zoomAt(factor, fx = state.fb.w / 2, fy = state.fb.h / 2) {
  // Keep the point under the cursor fixed while zooming.
  const before = toWorld(fx, fy);
  state.view.mpp = clampMpp(state.view.mpp / factor);
  const after = toWorld(fx, fy);
  setView(state.view.cx + before.x - after.x, state.view.cy + before.y - after.y, state.view.mpp);
}

// Map meters to canvas pixels. In the city view, z lifts a point off the ground.
function toPx(x, y, z = 0) {
  const v = state.view;
  if (state.city.on) {
    return [(isoX(x, y) - isoX(v.cx, v.cy)) / v.mpp + state.fb.w / 2,
      (isoY(x, y, z) - isoY(v.cx, v.cy)) / v.mpp + state.fb.h / 2];
  }
  return [(x - v.cx) / v.mpp + state.fb.w / 2, (y - v.cy) / v.mpp + state.fb.h / 2];
}

function toWorld(px, py) {
  const v = state.view;
  if (state.city.on) {
    return fromIso((px - state.fb.w / 2) * v.mpp + isoX(v.cx, v.cy), (py - state.fb.h / 2) * v.mpp + isoY(v.cx, v.cy));
  }
  return { x: (px - state.fb.w / 2) * v.mpp + v.cx, y: (py - state.fb.h / 2) * v.mpp + v.cy };
}

// How far the map moves when the pointer drags (dx, dy) canvas pixels.
function panBy(cx, cy, dx, dy) {
  const a = toWorld(state.fb.w / 2, state.fb.h / 2);
  const b = toWorld(state.fb.w / 2 + dx, state.fb.h / 2 + dy);
  setView(cx - (b.x - a.x), cy - (b.y - a.y), state.view.mpp);
}

// ---------------------------------------------------------------------------
// Background: land, address grid, lake, track and stations, drawn into one
// pixel buffer and reused until the view changes.

function paintBackground() {
  const { w, h } = state.fb;
  const buf = new Uint32Array(state.bg.data.buffer);
  buf.fill(COLORS.ground);
  const v = state.view;
  // Integer world-pixel offset, so dither patterns stay put while panning.
  const ox = Math.round(v.cx / v.mpp - w / 2);
  const oy = Math.round(v.cy / v.mpp - h / 2);

  paintGrid(buf, w, h, ox, oy);
  paintLake(buf, w, h, ox, oy);
  paintWaterways(buf, w, h);
  const gap = laneGap();
  for (const t of state.net.tracks) {
    for (const lane of t.lanes) {
      const c = mix(LINE_RGB[lane.code], COLORS.ground, state.hidden.has(lane.code) ? 0.8 : 0.3);
      drawPolyline(buf, w, h, t.pts, lane.off * gap, c);
    }
  }
  paintStations(buf, w, h);
  state.bgBuf = buf;
  state.bgDirty = false;
}

function paintWaterways(buf, w, h) {
  const river = SEASON.green ? COLORS.riverGreen : COLORS.river;
  for (const path of state.water.river) {
    drawPolyline(buf, w, h, path, 0, river);
    if (state.view.mpp < 20) drawPolyline(buf, w, h, path, 1, river);
  }
  drawPolyline(buf, w, h, state.water.pier, 0, COLORS.pier);
  if (state.view.mpp < 60) drawPolyline(buf, w, h, state.water.pier, 1, COLORS.pier);
}

function paintGrid(buf, w, h, ox, oy) {
  // Chicago's mile streets (Madison, Roosevelt, North, ...) as dotted lines
  // across all the land on screen; the lake is painted over them. Far out
  // they'd crowd into static, so they drop away.
  if (MILE / state.view.mpp < 9) return;
  const tl = toWorld(0, 0);
  const br = toWorld(w, h);
  for (let k = Math.ceil((tl.x - GRID_ORIGIN.x) / MILE); k <= Math.floor((br.x - GRID_ORIGIN.x) / MILE); k++) {
    const px = Math.round(toPx(GRID_ORIGIN.x + k * MILE, 0)[0]);
    if (px < 0 || px >= w) continue;
    for (let py = 0; py < h; py++) if ((py + oy) % 3 === 0) buf[py * w + px] = COLORS.grid;
  }
  for (let k = Math.ceil((tl.y - GRID_ORIGIN.y) / MILE); k <= Math.floor((br.y - GRID_ORIGIN.y) / MILE); k++) {
    const py = Math.round(toPx(0, GRID_ORIGIN.y + k * MILE)[1]);
    if (py < 0 || py >= h) continue;
    for (let px = 0; px < w; px++) if ((px + ox) % 3 === 0) buf[py * w + px] = COLORS.grid;
  }
}

function paintLake(buf, w, h, ox, oy) {
  const ring = [];
  const lake = state.net.lake;
  for (let i = 0; i < lake.length; i += 2) ring.push(toPx(lake[i], lake[i + 1]));
  const xs = [];
  for (let y = 0; y < h; y++) {
    const sy = y + 0.5;
    xs.length = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xa, ya] = ring[i];
      const [xb, yb] = ring[j];
      if ((ya <= sy) !== (yb <= sy)) xs.push(xa + ((sy - ya) * (xb - xa)) / (yb - ya));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k]));
      const to = Math.min(w, Math.ceil(xs[k + 1]));
      const wy = y + oy;
      for (let x = from; x < to; x++) {
        const wx = x + ox;
        let c = (wx + wy) & 1 ? COLORS.lakeA : COLORS.lakeB;
        // Sparse wave crests: short dashes on a staggered lattice.
        const row = ((wy % 7) + 7) % 7;
        if (row === 0 && ((((wx + (Math.floor(wy / 7) * 5)) % 19) + 19) % 19) < 3) c = COLORS.glint;
        buf[y * w + x] = c;
      }
    }
  }
  // The shoreline is every lake vertex except the four that close it off out east.
  drawPolyline(buf, w, h, lake.slice(0, -8), 0, COLORS.shore);
}

// Close in, shared track splits into separate lanes and trains grow.
function laneGap() {
  return state.view.mpp < 40 ? 2 : 1;
}


function paintStations(buf, w, h) {
  const big = state.view.mpp < 40;
  for (const s of state.net.stations) {
    if (stationHidden(s)) continue;
    const [fx, fy] = toPx(s.x, s.y);
    const px = Math.round(fx);
    const py = Math.round(fy);
    if (big) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          setPx(buf, w, h, px + dx, py + dy, dx === 0 && dy === 0 ? COLORS.ground : COLORS.station);
        }
      }
    } else {
      setPx(buf, w, h, px, py, COLORS.station);
    }
  }
}

function stationHidden(s) {
  return s.l.every((c) => state.hidden.has(c));
}

function drawPolyline(buf, w, h, pts, off, c) {
  let prev = null;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const [ax, ay] = toPx(pts[i], pts[i + 1]);
    const [bx, by] = toPx(pts[i + 2], pts[i + 3]);
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-6) continue;
    const nx = (-(by - ay) / len) * off;
    const ny = ((bx - ax) / len) * off;
    const x0 = Math.round(ax + nx), y0 = Math.round(ay + ny);
    const x1 = Math.round(bx + nx), y1 = Math.round(by + ny);
    if (prev && (prev[0] !== x0 || prev[1] !== y0)) bresenham(buf, w, h, prev[0], prev[1], x0, y0, c);
    bresenham(buf, w, h, x0, y0, x1, y1, c);
    prev = [x1, y1];
  }
}

function bresenham(buf, w, h, x0, y0, x1, y1, c) {
  // Skip segments entirely off screen.
  if ((x0 < 0 && x1 < 0) || (y0 < 0 && y1 < 0) || (x0 >= w && x1 >= w) || (y0 >= h && y1 >= h)) return;
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    setPx(buf, w, h, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function setPx(buf, w, h, x, y, c) {
  if (x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = c;
}

// ---------------------------------------------------------------------------
// Trains

function currentTrains(now) {
  if (state.live.ok) return liveTrains(now);
  const trains = sampleTrains(state.routes, state.net.stations, now);
  if (SEASON.holiday) {
    // One train per line gets the lights, the way the CTA Holiday Train does.
    const lit = new Set(["y"]);
    for (const t of trains) {
      if (!lit.has(t.line)) { t.holiday = true; lit.add(t.line); }
    }
  }
  return trains;
}

function liveTrains(now) {
  // Glide each train from its previous reported spot to its latest one.
  const { prev, curr, at } = state.live;
  const u = Math.min(1, (now - at) / FEED_EVERY);
  const out = [];
  for (const t of curr.values()) {
    const p = prev.get(t.id);
    out.push(p ? { ...t, x: p.x + (t.x - p.x) * u, y: p.y + (t.y - p.y) * u } : t);
  }
  return out;
}

function laneOffset(train) {
  // Find the nearest piece of this line's track and borrow its lane.
  let best = null;
  let bestD = Infinity;
  for (const s of state.segsByLine[train.line] || []) {
    const dx = s.bx - s.ax, dy = s.by - s.ay;
    const den = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((train.x - s.ax) * dx + (train.y - s.ay) * dy) / den));
    const d = Math.hypot(s.ax + u * dx - train.x, s.ay + u * dy - train.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  if (!best || best.off === 0) return [0, 0];
  const len = Math.hypot(best.bx - best.ax, best.by - best.ay) || 1;
  const off = best.off * laneGap();
  return [(-(best.by - best.ay) / len) * off, ((best.bx - best.ax) / len) * off];
}

// Trains are little rotated sprites: a body in the line colour with a dark
// outline so they lift off the track, a headlight at the front and, close
// in, a row of lit windows. Stencils are worked out once per direction.
const TRAIN_STENCILS = new Map();
function trainStencil(dir, near) {
  const key = `${dir}:${near}`;
  if (TRAIN_STENCILS.has(key)) return TRAIN_STENCILS.get(key);
  const a = (dir * Math.PI) / 4;
  const c = Math.cos(a), sn = Math.sin(a);
  // Close in, two cars with a coupling between; far out, one short car.
  const halfLen = near ? 4 : 2;
  const halfWid = near ? 2.3 : 1.8;
  const out = { outline: [], body: [], window: [], light: [], halfLen };
  for (let y = -7; y <= 7; y++) {
    for (let x = -7; x <= 7; x++) {
      const u = x * c + y * sn; // along the direction of travel
      const v = -x * sn + y * c; // across it
      if (Math.abs(u) <= halfLen + 0.5 && Math.abs(v) <= halfWid) {
        const front = Math.round(u) === halfLen && Math.abs(v) < 1.3;
        const ru = Math.abs(Math.round(u));
        const win = near && Math.abs(v) < 0.6 && ru > 0 && ru < halfLen;
        out[front ? "light" : win ? "window" : "body"].push([x, y]);
      } else if (Math.abs(u) <= halfLen + 1.5 && Math.abs(v) <= halfWid + 1) {
        out.outline.push([x, y]);
      }
    }
  }
  TRAIN_STENCILS.set(key, out);
  return out;
}

const HEADLIGHT = "#fff6c9";
const WINDOW = "#e6ecf8";
const OUTLINE = "#0e1424";

function drawTrains(now) {
  const { w, h } = state.fb;
  state.drawn = [];
  const blinkOn = reduceMotion.matches || Math.floor(now / 350) % 2 === 0;
  const near = state.view.mpp < 60;
  const placed = [];
  for (const t of state.trains) {
    if (state.hidden.has(t.line)) continue;
    const [fx, fy] = toPx(t.x, t.y);
    if (fx < -10 || fy < -10 || fx > w + 10 || fy > h + 10) continue;
    const [ox, oy] = laneOffset(t);
    const px = Math.round(fx + ox);
    const py = Math.round(fy + oy);
    const dir = ((Math.round(t.angle / (Math.PI / 4)) % 8) + 8) % 8;
    placed.push({ t, px, py, st: trainStencil(dir, near) });
  }
  // Outlines first, so one train's outline never cuts into another's body.
  ctx.fillStyle = OUTLINE;
  for (const { px, py, st } of placed) for (const [x, y] of st.outline) ctx.fillRect(px + x, py + y, 1, 1);
  let selected = null;
  for (const { t, px, py, st } of placed) {
    const base = t.holiday ? HOLIDAY_LIGHTS[Math.floor(now / 400 + px) % HOLIDAY_LIGHTS.length] : LINE_RGB[t.line];
    // Fading trail behind the train shows which way it is heading.
    const bx = -Math.cos(t.angle), by = -Math.sin(t.angle);
    [[0.35, 2], [0.6, 3], [0.8, 4]].forEach(([fade, k]) => {
      const d = st.halfLen + k;
      ctx.fillStyle = css32(mix(base, COLORS.ground, fade));
      ctx.fillRect(Math.round(px + bx * d), Math.round(py + by * d), 1, 1);
    });
    ctx.fillStyle = css32(base);
    for (const [x, y] of st.body) ctx.fillRect(px + x, py + y, 1, 1);
    ctx.fillStyle = WINDOW;
    for (const [x, y] of st.window) ctx.fillRect(px + x, py + y, 1, 1);
    ctx.fillStyle = HEADLIGHT;
    for (const [x, y] of st.light) ctx.fillRect(px + x, py + y, 1, 1);
    state.drawn.push({ train: t, px, py });
    if (state.selected === t.id) selected = { px, py, half: st.halfLen + 1 };
  }
  const b = state.board;
  if (b.open && b.station && blinkOn) {
    const s = state.net.stations.find((x) => x.id === b.station);
    const [sx, sy] = toPx(s.x, s.y);
    ring(Math.round(sx), Math.round(sy), 1, css32(LINE_RGB[b.line]));
  }
  if (selected && blinkOn) ring(selected.px, selected.py, selected.half + 1, css32(COLORS.ink));
}

// A one-pixel square ring, one pixel clear of a box `size` wide.
function ring(px, py, half, fill, size = half * 2 + 1) {
  const x0 = px - half - 2;
  const y0 = py - half - 2;
  const span = size + 4;
  ctx.fillStyle = fill;
  ctx.fillRect(x0, y0, span, 1);
  ctx.fillRect(x0, y0 + span - 1, span, 1);
  ctx.fillRect(x0, y0 + 1, 1, span - 2);
  ctx.fillRect(x0 + span - 1, y0 + 1, 1, span - 2);
}

// ---------------------------------------------------------------------------
// Landmarks, boats and the lake monster. Sprites keep their size at every
// zoom: one sprite pixel is one map pixel.

const HOLIDAY_LIGHTS = ["#ff4a4a", "#4be08a", "#ffd166"].map(rgb);

function drawSprite(sprite, px, py, k = 1, rows = sprite.h) {
  // Anchored at the bottom centre, k map pixels per sprite pixel. rows < h
  // shows only the top of the sprite, sitting on py, so things can rise
  // out of the water.
  const x0 = px - ((sprite.w * k) >> 1);
  const y0 = py - rows * k + 1;
  for (const [x, y, ch] of sprite.pixels) {
    if (y >= rows) continue;
    ctx.fillStyle = PALETTE[ch];
    ctx.fillRect(x0 + x * k, y0 + y * k, k, k);
  }
  return { x0, y0, x1: x0 + sprite.w * k - 1, y1: py };
}

// Close in, sprites double up so they read as characters, not specks.
function spriteScale() {
  return state.view.mpp < 60 ? 2 : 1;
}

function drawEggs(now) {
  const { w, h } = state.fb;
  const still = reduceMotion.matches;
  state.eggs = [];
  const onScreen = (px, py) => px > -24 && py > -24 && px < w + 24 && py < h + 24;
  const k = spriteScale();

  for (const l of LANDMARKS) {
    if (state.view.mpp > l.maxMpp) continue;
    const p = project(l.lat, l.lon, state.net.origin);
    const [fx, fy] = toPx(p.x, p.y);
    const px = Math.round(fx), py = Math.round(fy);
    if (!onScreen(px, py)) continue;
    const frames = FRAMES[l.sprite];
    const f = still || !l.every ? 0 : Math.floor(now / l.every) % frames.length;
    state.eggs.push({ ...drawSprite(frames[f], px, py, k), label: l.label, note: l.note });
  }

  const t = Date.now() / 1000;
  const [xa, xb] = BOAT_RANGE.map((lon) => project(41.9, lon, state.net.origin).x);
  for (const b of BOATS) {
    const start = project(b.lat, b.lon0, state.net.origin);
    const span = xb - xa;
    const x = xa + ((((start.x - xa + b.speed * t) % span) + span) % span);
    const [fx, fy] = toPx(x, start.y);
    const px = Math.round(fx);
    const py = Math.round(fy) + (still ? 0 : Math.floor(t / 1.3) % 2);
    if (!onScreen(px, py) || !isLake(px, py + 1)) continue;
    state.eggs.push({ ...drawSprite(FRAMES[b.speed < 0 ? "boatWest" : "boat"][0], px, py, k), label: "Sailboat" });
  }

  drawPlaces();
  drawMonster(now);
}

// Landmarks sit on their real spot. Major ones show from the city-wide view
// and grow as you zoom; downtown ones wait until there's room. Most
// important first, and one that would land on another waits for a closer zoom.
function drawPlaces() {
  const mpp = state.view.mpp;
  const { w, h } = state.fb;
  const taken = [];
  for (const p of state.places) {
    const k = p.tier === 1 ? (mpp < 30 ? 2 : 1) : mpp < 12 ? 2 : mpp < 50 ? 1 : 0;
    if (!k) continue;
    const [fx, fy] = toPx(p.x, p.y);
    const px = Math.round(fx);
    const py = Math.round(fy) + 3 * k;
    if (px < -16 || py < -16 || px > w + 16 || py > h + 16) continue;
    const sprite = ICON_FRAMES[p.icon];
    const half = (sprite.w * k) >> 1;
    const box = { x0: px - half - 1, y0: py - sprite.h * k, x1: px + half + 1, y1: py + 1 };
    if (taken.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) continue;
    taken.push(box);
    state.eggs.push({ ...drawSprite(sprite, px, py, k), label: p.label, note: p.note });
  }
}

function isLake(px, py) {
  const { w, h } = state.fb;
  return px >= 0 && py >= 0 && px < w && py < h && LAKE.has(state.bgBuf[py * w + px]);
}

function drawMonster(now) {
  const m = state.monster;
  if (!m.at) {
    if (now >= m.next) spawnMonster(now);
    if (!m.at) return;
  }
  const pose = monsterPose((now - m.at) / 1000);
  if (pose.done) {
    m.at = 0;
    m.next = now + 40_000 + Math.random() * 80_000;
    return;
  }
  const [fx, fy] = toPx(m.x, m.y);
  const px = Math.round(fx), py = Math.round(fy);
  if (pose.foam >= 0) drawSprite(FRAMES.foam[pose.foam], px, py + 2, 2);
  if (pose.rows > 0) {
    const box = drawSprite(FRAMES.monster[pose.blink ? 1 : 0], px, py, 2, pose.rows);
    state.eggs.push({ ...box, label: "Lake Michigan monster", note: "probably just a log" });
  }
}

// Surface somewhere in open water that's on screen and not under a panel.
function spawnMonster(now, eager = false) {
  const m = state.monster;
  if (m.at) return;
  const { w, h } = state.fb;
  const blocked = panelRects();
  const tries = eager ? 400 : 60;
  for (let i = 0; i < tries; i++) {
    // The monster is drawn at double size: 24 by 14 map pixels plus foam.
    const px = 14 + Math.floor(Math.random() * (w - 28));
    const py = 16 + Math.floor(Math.random() * (h - 20));
    if (blocked.some((r) => px + 14 > r.x0 && px - 14 < r.x1 && py + 4 > r.y0 && py - 16 < r.y1)) continue;
    let open = true;
    for (let y = py - 15; y <= py + 3 && open; y++) {
      for (let x = px - 13; x <= px + 13 && open; x++) open = isLake(x, y);
    }
    if (!open) continue;
    const at = toWorld(px, py);
    Object.assign(m, { at: now, x: at.x, y: at.y });
    return;
  }
  m.next = now + 15_000;
}

function panelRects() {
  const c = canvas.getBoundingClientRect();
  const k = state.fb.w / c.width;
  return [...document.querySelectorAll(".panel")].filter((el) => !el.hidden).map((el) => {
    const r = el.getBoundingClientRect();
    return { x0: (r.left - c.left) * k, y0: (r.top - c.top) * k, x1: (r.right - c.left) * k, y1: (r.bottom - c.top) * k };
  });
}

// ---------------------------------------------------------------------------
// City view. The ground and buildings come from lib/city.js as 512-pixel
// tiles, cached per zoom level and drawn a few per frame; the track,
// stations and trains go on top every frame.

const TILE = 512;
const EL_Z = 8; // the 'L' structure, in meters
// Real CTA colours read better on the daytime city than the lifted ones.
const CTA_RGB = Object.fromEntries(Object.entries({
  red: "#c60c30", blue: "#00a1de", brn: "#62361b", g: "#009b3a", o: "#f9461c", p: "#522398", pnk: "#e27ea6", y: "#f9e300",
}).map(([k, v]) => [k, rgb(v)]));
const cityLine = (code) => (document.documentElement.dataset.sky === "day" ? CTA_RGB[code] : LINE_RGB[code]);

function ensureCity() {
  const c = state.city;
  if (c.model) return c.model;
  c.model = createCity(state.net);
  c.iso = c.model.isoBounds();
  for (const t of state.net.tracks) {
    t.level = c.model.trackLevel(t);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < t.pts.length; i += 2) {
      const X = isoX(t.pts[i], t.pts[i + 1]), Y = isoY(t.pts[i], t.pts[i + 1]);
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    t.iso = { x0, x1, y0: y0 - EL_Z, y1 };
  }
  for (const s of state.net.stations) {
    const seg = nearestSeg(s.l[0], s.x, s.y);
    s.level = seg ? seg.t.level : "el";
    s.ang = seg ? Math.atan2(seg.by - seg.ay, seg.bx - seg.ax) : 0;
  }
  return c.model;
}

function nearestSeg(line, x, y) {
  let best = null, bestD = Infinity;
  for (const s of state.segsByLine[line] || []) {
    const d = segDist(x, y, s.ax, s.ay, s.bx, s.by);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

const levelZ = (level) => (level === "el" ? EL_Z : level === "grade" ? 0.4 : 0);
function stationZ(s) { return levelZ(s.level) + (s.level === "sub" ? 0 : 0.6); }

function drawCity(now) {
  const model = ensureCity();
  const c = state.city;
  const phase = document.documentElement.dataset.sky || "day";
  if (c.phase !== phase) { c.tiles.clear(); c.phase = phase; }
  const { w, h } = state.fb;
  const v = state.view;
  const lvl = Math.floor(Math.log2(v.mpp));
  const VX = isoX(v.cx, v.cy), VY = isoY(v.cx, v.cy);
  ctx.fillStyle = phase === "night" ? "#1c2333" : phase === "dusk" ? "#6d6378" : "#b4b28c";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;

  const place = (lv, tx, ty) => {
    const span = TILE * 2 ** lv;
    const x0 = Math.round((tx * span - VX) / v.mpp + w / 2);
    const y0 = Math.round((ty * span - VY) / v.mpp + h / 2);
    const x1 = Math.round(((tx + 1) * span - VX) / v.mpp + w / 2);
    const y1 = Math.round(((ty + 1) * span - VY) / v.mpp + h / 2);
    return [x0, y0, x1 - x0, y1 - y0];
  };
  const span = TILE * 2 ** lvl;
  const tx0 = Math.floor((VX - (w / 2) * v.mpp) / span), tx1 = Math.floor((VX + (w / 2) * v.mpp) / span);
  const ty0 = Math.floor((VY - (h / 2) * v.mpp) / span), ty1 = Math.floor((VY + (h / 2) * v.mpp) / span);
  const missing = [];
  for (let tx = tx0; tx <= tx1; tx++) {
    for (let ty = ty0; ty <= ty1; ty++) {
      const key = `${lvl}:${tx}:${ty}`;
      const tile = c.tiles.get(key);
      if (tile) {
        c.tiles.delete(key); c.tiles.set(key, tile); // most recently used last
        ctx.drawImage(tile, ...place(lvl, tx, ty));
        continue;
      }
      missing.push({ tx, ty, key, d: Math.hypot(tx + 0.5 - (tx0 + tx1 + 1) / 2, ty + 0.5 - (ty0 + ty1 + 1) / 2) });
      // Until it's drawn, stretch a coarser tile we already have.
      for (let up = 1; up <= 4; up++) {
        const k = 2 ** up;
        const ptx = Math.floor(tx / k), pty = Math.floor(ty / k);
        const parent = c.tiles.get(`${lvl + up}:${ptx}:${pty}`);
        if (!parent) continue;
        const sub = TILE / k;
        ctx.drawImage(parent, (tx - ptx * k) * sub, (ty - pty * k) * sub, sub, sub, ...place(lvl, tx, ty));
        break;
      }
    }
  }
  // Draw what's missing, nearest the middle first, within a frame's budget.
  // With nothing coarser to stand in, a tile two levels up goes first:
  // it costs about one tile and covers sixteen.
  missing.sort((a, b) => a.d - b.d);
  const coarse = new Map();
  for (const t of missing) {
    const ptx = Math.floor(t.tx / 4), pty = Math.floor(t.ty / 4);
    const key = `${lvl + 2}:${ptx}:${pty}`;
    if (!c.tiles.has(key) && !c.tiles.has(`${lvl + 1}:${Math.floor(t.tx / 2)}:${Math.floor(t.ty / 2)}`)) {
      coarse.set(key, { tx: ptx, ty: pty, key, lv: lvl + 2 });
    }
  }
  missing.unshift(...coarse.values());
  const start = performance.now();
  for (const t of missing) {
    if (performance.now() - start > 12) break;
    const lv = t.lv ?? lvl;
    const tile = document.createElement("canvas");
    tile.width = tile.height = TILE;
    model.render(tile.getContext("2d", { alpha: false }), t.tx * TILE * 2 ** lv, t.ty * TILE * 2 ** lv, 2 ** lv, TILE, phase);
    c.tiles.set(t.key, tile);
    if (lv === lvl) ctx.drawImage(tile, ...place(lvl, t.tx, t.ty));
  }
  // A few screens' worth of tiles stay cached for panning back.
  const keep = ((tx1 - tx0 + 1) * (ty1 - ty0 + 1)) * 3 + 12;
  for (const key of c.tiles.keys()) {
    if (c.tiles.size <= keep) break;
    c.tiles.delete(key);
  }

  drawCityRail();
  drawCityStations();
  drawCityTrains(now);
  state.eggs = [];
}

// A screen polyline nudged sideways, for lines sharing track.
function offsetLine(pts, off) {
  if (!off) return pts;
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    out.push([pts[i][0] - ((b[1] - a[1]) / len) * off, pts[i][1] + ((b[0] - a[0]) / len) * off]);
  }
  return out;
}

function strokeLine(pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function cityLanePx() {
  return Math.max(2.4, 3.4 / state.view.mpp);
}

function drawCityRail() {
  const { w, h } = state.fb;
  const v = state.view;
  const mpp = v.mpp;
  const VX = isoX(v.cx, v.cy), VY = isoY(v.cx, v.cy);
  const X0 = VX - (w / 2) * mpp - 50, X1 = VX + (w / 2) * mpp + 50;
  const Y0 = VY - (h / 2) * mpp - 50, Y1 = VY + (h / 2) * mpp + 50;
  const night = document.documentElement.dataset.sky === "night";
  const gap = cityLanePx();
  const lw = Math.max(2, 1.5 / mpp);
  const shown = state.net.tracks.filter((t) => t.iso.x1 > X0 && t.iso.x0 < X1 && t.iso.y1 > Y0 && t.iso.y0 < Y1);
  const screen = (t, z) => {
    const out = [];
    for (let i = 0; i < t.pts.length; i += 2) out.push(toPx(t.pts[i], t.pts[i + 1], z));
    return out;
  };
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  // Shadows on the ground give the structure its height from far out.
  ctx.strokeStyle = night ? "rgba(0,0,0,0.35)" : "rgba(40,40,50,0.22)";
  for (const t of shown) {
    if (t.level !== "el") continue;
    ctx.lineWidth = t.lanes.length * gap + 1;
    strokeLine(screen(t, 0));
  }
  if (mpp < 1.8) {
    // Steel columns every 20 meters.
    ctx.strokeStyle = night ? "#2a3138" : "#4d554c";
    ctx.lineWidth = Math.max(1, 0.7 / mpp);
    ctx.beginPath();
    for (const t of shown) {
      if (t.level !== "el") continue;
      for (let i = 0; i + 3 < t.pts.length; i += 2) {
        const ax = t.pts[i], ay = t.pts[i + 1], bx = t.pts[i + 2], by = t.pts[i + 3];
        const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 20));
        for (let k = 0; k < n; k++) {
          const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n;
          const [gx, gy] = toPx(x, y, 0);
          const [ex, ey] = toPx(x, y, EL_Z);
          ctx.moveTo(gx, gy); ctx.lineTo(ex, ey);
        }
      }
    }
    ctx.stroke();
  }
  for (const t of shown) {
    if (t.level === "sub") continue;
    const z = levelZ(t.level);
    const pts = screen(t, z);
    if (mpp < 5) {
      ctx.strokeStyle = t.level === "el" ? (night ? "#262d33" : "#3f483f") : night ? "#3a3a3a" : "#8d877c";
      ctx.lineWidth = t.lanes.length * gap + Math.max(2, 3 / mpp);
      strokeLine(pts);
    }
    for (const lane of t.lanes) {
      const hidden = state.hidden.has(lane.code);
      const col = hidden ? mix(cityLine(lane.code), rgb("#8a8a8a"), 0.75) : cityLine(lane.code);
      ctx.strokeStyle = css32(col);
      ctx.lineWidth = lw;
      strokeLine(offsetLine(pts, lane.off * gap));
    }
  }
  // Subways show as dashes on the street above.
  ctx.setLineDash([4, 4]);
  for (const t of shown) {
    if (t.level !== "sub") continue;
    const pts = screen(t, 0);
    for (const lane of t.lanes) {
      ctx.strokeStyle = css32(mix(cityLine(lane.code), rgb("#ffffff"), state.hidden.has(lane.code) ? 0.75 : 0.25));
      ctx.lineWidth = Math.max(1.5, lw * 0.7);
      strokeLine(offsetLine(pts, lane.off * gap));
    }
  }
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
}

function worldQuad(x, y, ang, len, wid, z) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) =>
    toPx(x + (ca * u * len) / 2 - (sa * v * wid) / 2, y + (sa * u * len) / 2 + (ca * v * wid) / 2, z));
}

function fillPoly(pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function drawCityStations() {
  const { w, h } = state.fb;
  const mpp = state.view.mpp;
  const near = mpp < 2.2;
  const night = document.documentElement.dataset.sky === "night";
  const labels = [];
  for (const s of state.net.stations) {
    if (stationHidden(s)) continue;
    const z = stationZ(s);
    const [sx, sy] = toPx(s.x, s.y, z);
    if (sx < -80 || sy < -80 || sx > w + 80 || sy > h + 80) continue;
    const col = css32(cityLine(s.l[0]));
    if (near && s.level !== "sub") {
      const wid = s.l.length * 3.4 + 9;
      ctx.fillStyle = night ? "#5b5f66" : "#d9d3c6";
      ctx.strokeStyle = "rgba(30,30,40,0.5)";
      ctx.lineWidth = 1;
      fillPoly(worldQuad(s.x, s.y, s.ang, 120, wid, z));
      ctx.stroke();
      ctx.fillStyle = col;
      fillPoly(worldQuad(s.x, s.y, s.ang, 70, wid - 2, z + 3.6));
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      fillPoly(worldQuad(s.x, s.y, s.ang, 70, (wid - 2) * 0.35, z + 3.7));
    } else {
      const r = near ? 5 : mpp > 12 ? 1.5 : 3;
      ctx.fillStyle = "#0e1424";
      ctx.fillRect(Math.round(sx) - r - 1, Math.round(sy) - r - 1, r * 2 + 2, r * 2 + 2);
      ctx.fillStyle = s.level === "sub" ? col : "#ffffff";
      ctx.fillRect(Math.round(sx) - r, Math.round(sy) - r, r * 2, r * 2);
    }
    if (mpp < 1.3) labels.push({ s, x: sx, y: sy - (near ? 6 / mpp : 8) });
  }
  // Names close in, skipping any that would overlap one already placed.
  ctx.font = `${Math.round(1400 / 75)}px "Jersey 10", ui-monospace, monospace`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  const taken = [];
  for (const l of labels) {
    const tw = ctx.measureText(l.s.name).width;
    const box = { x0: l.x - tw / 2 - 5, x1: l.x + tw / 2 + 5, y0: l.y - 22, y1: l.y - 2 };
    if (taken.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) continue;
    taken.push(box);
    ctx.fillStyle = "rgba(14,20,36,0.88)";
    ctx.fillRect(Math.round(box.x0), Math.round(box.y0), Math.round(box.x1 - box.x0), 20);
    ctx.fillStyle = "#f2f5fc";
    ctx.fillText(l.s.name, Math.round(l.x), Math.round(box.y0 + 10));
  }
  ctx.textAlign = "start";
}

function drawCityTrains(now) {
  const { w, h } = state.fb;
  const mpp = state.view.mpp;
  const gap = cityLanePx();
  const blinkOn = reduceMotion.matches || Math.floor(now / 350) % 2 === 0;
  const night = document.documentElement.dataset.sky === "night";
  state.drawn = [];
  let selected = null;
  const list = [];
  for (const t of state.trains) {
    if (state.hidden.has(t.line)) continue;
    const seg = nearestSeg(t.line, t.x, t.y);
    const level = seg ? seg.t.level : "el";
    const z = levelZ(level) + 0.3;
    const [fx, fy] = toPx(t.x, t.y, z);
    if (fx < -60 || fy < -60 || fx > w + 60 || fy > h + 60) continue;
    // Lane offset, the same sideways nudge the track got.
    let ox = 0, oy = 0;
    if (seg && seg.off) {
      const [ax, ay] = toPx(seg.ax, seg.ay, z), [bx, by] = toPx(seg.bx, seg.by, z);
      const len = Math.hypot(bx - ax, by - ay) || 1;
      ox = (-(by - ay) / len) * seg.off * gap; oy = ((bx - ax) / len) * seg.off * gap;
    }
    list.push({ t, z, level, px: fx + ox, py: fy + oy });
  }
  // Back to front, so nearer trains overlap farther ones.
  list.sort((a, b) => a.py - b.py);
  for (const it of list) {
    const { t, z, px, py, level } = it;
    const base = t.holiday ? HOLIDAY_LIGHTS[Math.floor(now / 400) % HOLIDAY_LIGHTS.length] : cityLine(t.line);
    if (level === "sub") ctx.globalAlpha = 0.6;
    if (mpp < 1.2) {
      drawCar3D(t, px, py, z, base, night);
    } else {
      // A short capsule pointing the way the train runs, big enough to spot
      // among the buildings.
      const wid = mpp < 2.5 ? 11 : mpp < 8 ? 9 : 7, half = mpp < 2.5 ? 10 : mpp < 8 ? 7 : 5;
      const [ax, ay] = toPx(t.x, t.y, z);
      const [hx, hy] = toPx(t.x + Math.cos(t.angle) * 10 * mpp, t.y + Math.sin(t.angle) * 10 * mpp, z);
      const dl = Math.hypot(hx - ax, hy - ay) || 1;
      const ux = (hx - ax) / dl, uy = (hy - ay) / dl;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(px - ux * half, py - uy * half); ctx.lineTo(px + ux * half, py + uy * half);
      // A dark edge and a white rim keep it clear of the coloured track below.
      ctx.strokeStyle = "#0e1424"; ctx.lineWidth = wid + 5; ctx.stroke();
      ctx.strokeStyle = "#f2f5fc"; ctx.lineWidth = wid + 2; ctx.stroke();
      ctx.strokeStyle = css32(base); ctx.lineWidth = wid; ctx.stroke();
      ctx.lineCap = "butt";
      ctx.fillStyle = HEADLIGHT;
      ctx.beginPath(); ctx.arc(px + ux * half, py + uy * half, 2, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    state.drawn.push({ train: t, px, py });
    if (state.selected === t.id) selected = { px, py };
  }
  ctx.lineWidth = 2;
  const b = state.board;
  if (b.open && b.station && blinkOn) {
    const s = state.net.stations.find((x) => x.id === b.station);
    const [sx, sy] = toPx(s.x, s.y, stationZ(s));
    ctx.strokeStyle = css32(cityLine(b.line));
    ctx.beginPath(); ctx.arc(sx, sy, 11, 0, 7); ctx.stroke();
  }
  if (selected && blinkOn) {
    ctx.strokeStyle = night ? "#f2f5fc" : "#0e1424";
    ctx.beginPath(); ctx.arc(selected.px, selected.py, mpp < 1.2 ? Math.max(14, 32 / mpp) : mpp < 2.5 ? 17 : 14, 0, 7); ctx.stroke();
  }
}

// A train close in: a few stainless cars with a stripe in the line colour.
function drawCar3D(t, px, py, z, lineCol, night) {
  const cars = t.line === "y" ? 2 : 4;
  const L = 14.6, W = 2.9, H = 3.6;
  const ca = Math.cos(t.angle), sa = Math.sin(t.angle);
  // Cars are drawn wider and taller than life, more so as you zoom out, so
  // they stay easy to see. Length stays real so the train still fits the track.
  const kw = Math.min(2.2, Math.max(1.4, state.view.mpp / 0.45));
  const kh = Math.min(1.8, kw);
  // Work in meters around the train, then shift onto its lane.
  const [cx0, cy0] = toPx(t.x, t.y, z);
  const shiftX = px - cx0, shiftY = py - cy0;
  const P = (u, s, zz) => {
    const [x, y] = toPx(t.x + ca * u - sa * s * kw, t.y + sa * u + ca * s * kw, z + zz * kh);
    return [x + shiftX, y + shiftY];
  };
  const steel = night ? "#7d8590" : "#d3d7dc";
  const steelDark = night ? "#5a616b" : "#9aa0a8";
  for (let k = 0; k < cars; k++) {
    const u0 = (k - cars / 2) * (L + 0.8), u1 = u0 + L;
    const corners = [[u1, -W / 2], [u1, W / 2], [u0, W / 2], [u0, -W / 2]];
    for (let i = 0; i < 4; i++) {
      const [ua, s0] = corners[i], [ub, s1] = corners[(i + 1) % 4];
      const mu = (ua + ub) / 2, ms = (s0 + s1) / 2;
      const nx = ca * mu - sa * ms, ny = sa * mu + ca * ms;
      // Only the sides facing the viewer (toward +x +y) show.
      if (nx + ny <= 0) continue;
      ctx.fillStyle = nx - ny > 0 ? steelDark : steel;
      fillPoly([P(ua, s0, 0.6), P(ub, s1, 0.6), P(ub, s1, H), P(ua, s0, H)]);
      ctx.fillStyle = css32(lineCol);
      fillPoly([P(ua, s0, 1.1), P(ub, s1, 1.1), P(ub, s1, 1.6), P(ua, s0, 1.6)]);
      const q = Math.abs(ua - ub) > 3 ? 0.06 : 0.22;
      const a = (f) => [ua + (ub - ua) * f, s0 + (s1 - s0) * f];
      const [p0, p1] = [a(q), a(1 - q)];
      ctx.fillStyle = night ? "#ffe6a8" : "#3b4656";
      fillPoly([P(p0[0], p0[1], 2.0), P(p1[0], p1[1], 2.0), P(p1[0], p1[1], 2.9), P(p0[0], p0[1], 2.9)]);
    }
    // Roof in the line colour, so a train reads from above against the track.
    ctx.fillStyle = css32(lineCol);
    fillPoly(corners.map(([u, s]) => P(u, s, H)));
    if (k === cars - 1) {
      ctx.fillStyle = HEADLIGHT;
      const [hx, hy] = P(u1, 0, 1.4);
      ctx.fillRect(hx - 1.5, hy - 1.5, 3, 3);
    }
  }
}

const VIEW_KEY = "trains-view-2";

function bindViewSwitch() {
  const param = new URLSearchParams(location.search).get("view");
  let saved = null;
  try { saved = localStorage.getItem(VIEW_KEY); } catch {}
  // The city is the default; the flat map is one tap away and remembered.
  const start = param === "city" || param === "map" ? param : saved || "city";
  document.querySelectorAll("#view-switch button").forEach((b) =>
    b.addEventListener("click", () => setCityView(b.dataset.view === "city", true)));
  setCityView(start === "city", false);
}

function setCityView(on, save) {
  const c = state.city;
  document.documentElement.dataset.view = on ? "city" : "map";
  document.querySelectorAll("#view-switch button").forEach((b) =>
    b.setAttribute("aria-pressed", String((b.dataset.view === "city") === on)));
  if (save) { try { localStorage.setItem(VIEW_KEY, on ? "city" : "map"); } catch {} }
  if (c.on === on) return;
  if (on) ensureCity();
  // Keep the same spot and roughly the same zoom across the switch.
  const hadView = state.fb.w > 0;
  const wasFit = state.view.mpp >= state.fitMpp * 0.9;
  const cssMpp = state.view.mpp / (state.fb.scale || 1);
  const { cx, cy } = state.view;
  c.on = on;
  canvas.setAttribute("aria-label", on
    ? "Isometric model of Chicago with the ’L’ on its elevated tracks and a marker for each train"
    : "Map of Chicago’s ’L’ lines with a dot for each train");
  if (!hadView) return;
  resize();
  state.fitMpp = fitMpp();
  if (wasFit) fit();
  else setView(cx, cy, cssMpp * state.fb.scale);
  showTip(null);
}

// ---------------------------------------------------------------------------
// Frame loop

let lastCounts = "";
function frame(now) {
  const wall = Date.now();
  state.trains = currentTrains(wall);
  if (state.city.on) {
    drawCity(now);
  } else {
    if (state.bgDirty) paintBackground();
    ctx.putImageData(state.bg, 0, 0);
    drawEggs(now);
    drawTrains(now);
  }
  updateCounts();
  updateCard();
  updateBoard(wall);
  requestAnimationFrame(frame);
}

function updateCounts() {
  const counts = Object.fromEntries(LINE_ORDER.map((c) => [c, 0]));
  for (const t of state.trains) counts[t.line]++;
  const key = LINE_ORDER.map((c) => counts[c]).join(",");
  if (key === lastCounts) return;
  lastCounts = key;
  for (const c of LINE_ORDER) document.querySelector(`[data-line="${c}"] b`).textContent = counts[c];
  const total = state.trains.length;
  document.getElementById("count").textContent = `${total} train${total === 1 ? "" : "s"}`;
}

function tickClock() {
  document.getElementById("clock").textContent = new Intl.DateTimeFormat("en-US", {
    hour: "numeric", minute: "2-digit", timeZone: "America/Chicago",
  }).format(new Date()) + " CT";
}

// ---------------------------------------------------------------------------
// Live feed

async function pollFeed() {
  const live = state.live;
  try {
    const res = await fetch(FEED_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`feed ${res.status}`);
    const trains = parsePositions(await res.json(), state.net.origin);
    const now = Date.now();
    // Start the glide from where each train is now, even if the tab was hidden.
    live.prev = new Map(live.ok ? liveTrains(now).map((t) => [t.id, t]) : []);
    live.curr = new Map(trains.map((t) => [t.id, t]));
    live.at = now;
    live.ok = true;
    live.failed = false;
    live.misses = 0;
  } catch (err) {
    console.warn("Train feed unavailable", err);
    // Ride out a blip on the last good positions; give up after three misses.
    live.misses = (live.misses || 0) + 1;
    if (live.misses >= 3) {
      live.ok = false;
      live.failed = true;
    }
  }
  setMode();
  setTimeout(pollFeed, FEED_EVERY);
}

function setMode() {
  const mode = document.getElementById("mode");
  const note = document.getElementById("note");
  mode.classList.toggle("live", state.live.ok);
  mode.classList.toggle("down", state.live.failed);
  if (state.live.ok) {
    mode.textContent = "Live";
    note.textContent = "Positions from CTA Train Tracker, refreshed every 30 seconds.";
  } else if (state.live.failed) {
    mode.textContent = "Sample run";
    note.textContent = "Can’t reach the CTA feed right now. Showing simulated trains until it’s back.";
  }
}

// ---------------------------------------------------------------------------
// Next trains: pick a line and station (or click a station on the map).

const ARRIVALS_EVERY = 30_000;

function buildBoard() {
  const toggle = document.getElementById("board-toggle");
  const lineSel = document.getElementById("pick-line");
  const stationSel = document.getElementById("pick-station");
  for (const { code, name } of LINES) lineSel.add(new Option(`${name} Line`, code));
  toggle.addEventListener("click", () => {
    const b = state.board;
    if (b.open) closeBoard();
    else openBoard(b.station ? state.net.stations.find((s) => s.id === b.station) : null);
  });
  lineSel.addEventListener("change", () => {
    const keep = lineStations(lineSel.value).some((s) => s.id === state.board.station);
    setBoard(lineSel.value, keep ? state.board.station : lineStations(lineSel.value)[0].id);
  });
  stationSel.addEventListener("change", () => setBoard(state.board.line, stationSel.value));
  document.getElementById("fav-toggle").addEventListener("click", () => {
    const b = state.board;
    state.favs = toggleFavorite(state.favs, { line: b.line, station: b.station });
    saveFavorites(state.favs);
    renderFavs();
  });
  // Drop saved stops that no longer match the network, then open the first.
  const byId = new Map(state.net.stations.map((s) => [s.id, s]));
  state.favs = state.favs.filter((f) => byId.get(f.station)?.l.includes(f.line));
  renderFavs();
  if (state.favs.length) openBoard(byId.get(state.favs[0].station), state.favs[0].line);
}

function renderFavs() {
  const b = state.board;
  const byId = new Map(state.net.stations.map((s) => [s.id, s]));
  document.getElementById("board-favs").hidden = !state.favs.length;
  document.getElementById("fav-list").replaceChildren(...state.favs.map((f) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.setProperty("--c", `var(--line-${f.line})`);
    btn.innerHTML = `<i></i>${esc(byId.get(f.station).name)}`;
    btn.setAttribute("aria-label", `${byId.get(f.station).name}, ${LINE_NAME[f.line]} Line`);
    btn.setAttribute("aria-current", String(f.line === b.line && f.station === b.station));
    btn.addEventListener("click", () => setBoard(f.line, f.station));
    return btn;
  }));
  const saved = state.favs.some((f) => f.line === b.line && f.station === b.station);
  const toggle = document.getElementById("fav-toggle");
  toggle.setAttribute("aria-pressed", String(saved));
  document.getElementById("fav-toggle-label").textContent = saved ? "Saved to your stops" : "Save this stop";
}

// A line's stations in riding order, from its first terminal outward.
function lineStations(line) {
  // Every route on the line, so both Green Line branches are listed.
  const seen = new Set();
  const names = new Map(state.net.stations.map((s) => [s.id, s]));
  return state.routes.filter((r) => r.line === line).flatMap((r) => r.stops.map(([, id]) => id))
    .filter((id) => !seen.has(id) && seen.add(id)).map((id) => names.get(id));
}

function openBoard(station, preferLine) {
  const b = state.board;
  const want = preferLine || b.line;
  const line = station ? (station.l.includes(want) ? want : station.l[0]) : want;
  b.open = true;
  document.getElementById("board-toggle").setAttribute("aria-expanded", "true");
  document.getElementById("board-body").hidden = false;
  setBoard(line, station ? station.id : (b.station || lineStations(line)[0].id));
}

function closeBoard() {
  state.board.open = false;
  document.getElementById("board-toggle").setAttribute("aria-expanded", "false");
  document.getElementById("board-body").hidden = true;
}

function setBoard(line, stationId) {
  const b = state.board;
  const lineSel = document.getElementById("pick-line");
  const stationSel = document.getElementById("pick-station");
  if (b.line !== line || stationSel.options.length === 0) {
    stationSel.replaceChildren(...lineStations(line).map((s) => new Option(s.name, s.id)));
  }
  Object.assign(b, { line, station: stationId, list: [], dataAt: 0, askedAt: 0, rows: [], rowsKey: "" });
  lineSel.value = line;
  stationSel.value = stationId;
  renderFavs();
  refreshArrivals();
}

async function refreshArrivals() {
  const b = state.board;
  const asked = `${b.line}:${b.station}`;
  const now = Date.now();
  b.askedAt = now;
  // After a live failure, use the sample run for a minute, then try again.
  if (FEED_URL && now - b.failedAt > 60_000) {
    try {
      const res = await fetch(new URL(`arrivals?mapid=${b.station}`, FEED_URL), { cache: "no-store" });
      if (!res.ok) throw new Error(`arrivals ${res.status}`);
      const list = parseArrivals(await res.json()).filter((a) => a.line === b.line);
      if (asked !== `${b.line}:${b.station}`) return; // the pick changed mid-flight
      Object.assign(b, { list, dataAt: Date.now(), live: true, failedAt: 0 });
      return renderBoard();
    } catch (err) {
      if (asked !== `${b.line}:${b.station}`) return;
      console.warn("Arrivals unavailable", err);
      b.failedAt = Date.now();
    }
  }
  Object.assign(b, { live: false, dataAt: now, list: sampleArrivals(state.routes, state.net.stations, now, b.station, b.line) });
  renderBoard();
}

let boardTick = 0;
function updateBoard(now) {
  const b = state.board;
  if (!b.open || !b.station) return;
  if (now - b.askedAt > (b.live ? ARRIVALS_EVERY : 5000)) refreshArrivals();
  // Count down once a second between refreshes.
  const tick = Math.floor(now / 1000);
  if (tick !== boardTick) { boardTick = tick; updateTimes(); }
}

// Rows are rebuilt only when new data lands, so focus and clicks survive;
// the countdowns tick in place.
function renderBoard() {
  const b = state.board;
  const ol = document.getElementById("arrivals");
  const gone = (Date.now() - b.dataAt) / 1000;
  const list = b.list.filter((a) => a.inSec - gone > -30).slice(0, 8);
  const key = list.map((a) => `${a.id}>${a.dest}`).join("|");
  if (list.length && key === b.rowsKey) {
    // Same trains as before: refresh their times without touching the DOM.
    b.rows.forEach((r, i) => { r.a = list[i]; });
    updateTimes();
  } else if (!list.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No trains due in the next 45 minutes.";
    ol.replaceChildren(li);
    b.rows = [];
  } else {
    b.rows = list.map((a) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.style.setProperty("--c", `var(--line-${a.line})`);
      btn.innerHTML = `<i></i><span>To ${esc(a.dest)}${a.scheduled && b.live ? " <small>sched.</small>" : ""}</span><time></time>`;
      btn.addEventListener("click", () => showTrain(a.id));
      const li = document.createElement("li");
      li.append(btn);
      return { a, btn, li, time: btn.querySelector("time") };
    });
    ol.replaceChildren(...b.rows.map((r) => r.li));
    updateTimes();
  }
  b.rowsKey = key;
  document.getElementById("board-note").textContent = b.live
    ? "CTA predictions. “sched.” means the train hasn’t left its terminal yet."
    : b.failedAt
      ? "Can’t reach CTA arrivals right now, so these times come from the sample run."
      : "Times from the sample run, which follows the real routes and stops.";
}

function updateTimes() {
  const b = state.board;
  const gone = (Date.now() - b.dataAt) / 1000;
  for (const { a, btn, time } of b.rows) {
    const left = Math.max(0, a.inSec - gone);
    const mins = Math.round(left / 60);
    const label = left < 60 ? "Due" : `${mins} min`;
    if (time.textContent === label) continue;
    time.textContent = label;
    time.className = left < 60 ? "due" : "";
    btn.setAttribute("aria-label", `${LINE_NAME[a.line]} Line to ${a.dest}, ${left < 60 ? "due now" : `in ${mins} minutes`}. Show on map.`);
  }
}

function showTrain(id) {
  // Run numbers only line up when the board and the map use the same source.
  if (state.board.live !== state.live.ok) return;
  const t = state.trains.find((x) => x.id === id);
  if (!t) return;
  if (state.hidden.has(t.line)) document.querySelector(`[data-line="${t.line}"]`).click();
  setView(t.x, t.y, Math.min(state.view.mpp, 25));
  select(id);
}

// ---------------------------------------------------------------------------
// Legend, card, tooltip

function buildLegend() {
  const legend = document.getElementById("legend");
  for (const { code, name } of LINES) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.line = code;
    b.setAttribute("aria-pressed", "true");
    b.style.setProperty("--c", `var(--line-${code})`);
    b.innerHTML = `<i></i>${name}<b>0</b>`;
    b.addEventListener("click", () => {
      const showing = !state.hidden.has(code);
      if (showing) state.hidden.add(code);
      else state.hidden.delete(code);
      b.setAttribute("aria-pressed", String(!showing));
      if (showing && state.selected?.startsWith(`${code}-`)) select(null);
      state.bgDirty = true;
    });
    legend.append(b);
  }
}

function select(id) {
  state.selected = id;
  document.getElementById("card").hidden = !id;
  updateCard(true);
}

let cardKey = "";
function updateCard(force) {
  if (!state.selected) return;
  const t = state.trains.find((x) => x.id === state.selected);
  if (!t) {
    // The train finished its run or dropped out of the feed.
    select(null);
    return;
  }
  const key = `${t.id}|${t.dest}|${t.next}|${t.approaching}|${t.delayed}|${t.holiday}`;
  if (!force && key === cardKey) return;
  cardKey = key;
  document.getElementById("card-swatch").style.setProperty("--c", `var(--line-${t.line})`);
  document.getElementById("card-title").textContent = `${LINE_NAME[t.line]} Line · Run ${t.rn}`;
  document.getElementById("card-dest").textContent = t.dest ?? "Not reported";
  document.getElementById("card-next").textContent = t.next || "Not reported";
  const flag = document.getElementById("card-flag");
  flag.hidden = !(t.delayed || t.approaching || t.holiday);
  flag.textContent = t.delayed ? "Running late"
    : t.holiday ? "The Holiday Train, lit up for December"
    : `Pulling into ${t.next}`;
}

function hitTest(px, py) {
  let best = null;
  let bestD = state.city.on ? 14 : 7;
  for (const d of state.drawn) {
    const dist = Math.hypot(d.px - px, d.py - py);
    if (dist < bestD) { bestD = dist; best = d.train; }
  }
  if (best) return { kind: "train", train: best };
  for (const s of state.net.stations) {
    if (stationHidden(s)) continue;
    const [sx, sy] = state.city.on ? toPx(s.x, s.y, stationZ(s)) : toPx(s.x, s.y);
    if (Math.hypot(sx - px, sy - py) < (state.city.on ? Math.max(6, 30 / state.view.mpp) : 3)) return { kind: "station", station: s };
  }
  for (let i = state.eggs.length - 1; i >= 0; i--) {
    const e = state.eggs[i];
    if (px >= e.x0 - 1 && px <= e.x1 + 2 && py >= e.y0 - 1 && py <= e.y1 + 2) return { kind: "egg", egg: e };
  }
  return null;
}

function showTip(hit, clientX, clientY) {
  const tip = document.getElementById("tip");
  if (!hit) { tip.hidden = true; return; }
  if (hit.kind === "train") {
    const t = hit.train;
    tip.innerHTML = `<b>${LINE_NAME[t.line]} ${esc(t.rn)}</b> to ${esc(t.dest ?? "Not reported")}`;
  } else if (hit.kind === "egg") {
    const e = hit.egg;
    tip.innerHTML = `<b>${esc(e.label)}</b>${e.note ? ` · ${esc(e.note)}` : ""}`;
  } else {
    const s = hit.station;
    tip.innerHTML = `<b>${esc(s.name)}</b> · ${s.l.map((c) => LINE_NAME[c]).join(", ")} · click for next trains`;
  }
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  const x = Math.min(clientX + 14, innerWidth - r.width - 8);
  const y = clientY - r.height - 12 < 8 ? clientY + 18 : clientY - r.height - 12;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}

// ---------------------------------------------------------------------------
// Input: drag to pan, wheel or pinch to zoom, tap a train for details.

function bindInput() {
  const pointers = new Map();
  let drag = null;
  let pinch = null;

  const fbPoint = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * state.fb.w, ((e.clientY - r.top) / r.height) * state.fb.h];
  };

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    if (pointers.size === 1) {
      drag = { x: e.clientX, y: e.clientY, cx: state.view.cx, cy: state.view.cy, moved: false };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), mpp: state.view.mpp };
      drag = null;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const mid = fbPoint({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 });
      zoomAt(state.view.mpp / ((pinch.mpp * pinch.d) / d), mid[0], mid[1]);
      return;
    }
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (drag.moved) {
        canvas.classList.add("dragging");
        panBy(drag.cx, drag.cy, dx / state.fb.scale, dy / state.fb.scale);
        showTip(null);
      }
      return;
    }
    if (e.pointerType === "mouse") {
      const hit = hitTest(...fbPoint(e));
      canvas.classList.toggle("pointing", hit?.kind === "train");
      showTip(hit, e.clientX, e.clientY);
    }
  });

  const end = (e) => {
    const wasTap = drag && !drag.moved && pointers.size === 1;
    pointers.delete(e.pointerId);
    if (pinch && pointers.size === 1) {
      // One finger lifted from a pinch: keep panning with the other.
      const [rest] = pointers.values();
      drag = { x: rest.clientX, y: rest.clientY, cx: state.view.cx, cy: state.view.cy, moved: true };
      pinch = null;
      return;
    }
    if (pointers.size < 2) pinch = null;
    canvas.classList.remove("dragging");
    if (wasTap && e.type === "pointerup") {
      const hit = hitTest(...fbPoint(e));
      if (hit?.kind === "train") select(hit.train.id);
      else if (hit?.kind === "station") { openBoard(hit.station); showTip(null); }
      else if (hit && e.pointerType !== "mouse") showTip(hit, e.clientX, e.clientY);
      else { select(null); showTip(null); }
    }
    drag = null;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("pointerleave", () => showTip(null));

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const [fx, fy] = fbPoint(e);
    zoomAt(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025)), fx, fy);
  }, { passive: false });

  canvas.addEventListener("keydown", (e) => {
    const v = state.view;
    const moves = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] };
    if (moves[e.key]) panBy(v.cx, v.cy, ...moves[e.key]);
    else if (e.key === "+" || e.key === "=") zoomAt(1.5);
    else if (e.key === "-") zoomAt(1 / 1.5);
    else if (e.key === "0") fit();
    else if (e.key === "Escape") select(null);
    else return;
    e.preventDefault();
  });

  document.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => {
    const z = b.dataset.zoom;
    if (z === "in") zoomAt(1.5);
    else if (z === "out") zoomAt(1 / 1.5);
    else fit();
  }));
  document.getElementById("card-close").addEventListener("click", () => select(null));
}

// ---------------------------------------------------------------------------
// Colour helpers. Pixels are stored as little-endian ABGR uint32.

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (255 << 24 | (n & 0xff) << 16 | (n & 0xff00) | (n >> 16) & 0xff) >>> 0;
}

function mix(a, b, t) {
  const ch = (c, s) => (c >> s) & 0xff;
  const m = (s) => Math.round(ch(a, s) * (1 - t) + ch(b, s) * t);
  return (255 << 24 | m(16) << 16 | m(8) << 8 | m(0)) >>> 0;
}

function css32(c) {
  return `rgb(${c & 0xff} ${(c >> 8) & 0xff} ${(c >> 16) & 0xff})`;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
}
