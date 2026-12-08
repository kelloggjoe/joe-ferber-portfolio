import {
  Tank, W, H, SURFACE, FLOOR, DT, GENES, G, waterColor, SAND, bodyColor, accentColor,
  describe, patternName, tailName, colorName, mulberry32, traits, kindLabel,
} from "./lib/sim.js";

// ---------- small helpers ----------
const $ = (s) => document.querySelector(s);
const mix = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
const rgb = (c, a = 1) => (a === 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`);
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function hash3(a, b, c) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1);
  h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ---------- fish sprites ----------
// Pixel-art fish built from the genome, facing right. wag in {-1, 0, 1} bends the tail.
const NAVY = [12, 16, 44], WHITE = [255, 255, 255];
function fishSprite(g, len, ht, wag, id, flip) {
  const shape = g[G.shape], amt = g[G.patternAmt];
  const pattern = patternName(g), form = tailName(g);
  const tl = Math.max(2, Math.round(len * (0.2 + 0.3 * g[G.tail])));
  const tailHalf = Math.max(1, Math.round(ht * (0.32 + 0.38 * g[G.tail])));
  const fh = Math.round(g[G.fin] * Math.max(1.5, ht * 0.7));
  const ph = ht >= 5 ? 1 + Math.round(g[G.fin] * 1.5) : 0;
  const up = Math.ceil(Math.max(ht / 2 + fh, tailHalf + 1.5)) + 1;
  const down = Math.ceil(Math.max(ht / 2 + ph, tailHalf + 1.5)) + 1;
  const w = tl + len + 4, h = up + down + 1;
  const cy = up + 0.5; // body centre line (pixel rows are centred at y + 0.5)
  const bx0 = tl + 2;
  const px = new Uint8Array(w * h);
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c; };
  const get = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? px[y * w + x] : 0);

  // palette: 1 outline 2 dark 3 base 4 belly 5 accent 6 accent dark 7 eye white 8 pupil 9 fin 10 shine
  const base = bodyColor(g), acc = accentColor(g);
  const pal = [null, mix(base, NAVY, 0.78), mix(base, [20, 30, 90], 0.32), base, mix(base, WHITE, 0.42), acc, mix(acc, NAVY, 0.4), [240, 248, 255], [10, 12, 30], mix(acc, WHITE, 0.28), mix(base, WHITE, 0.75)];

  // Body.
  const tops = [], bots = [];
  const p = 1.6 + 2.4 * (1 - shape);
  for (let i = 0; i < len; i++) {
    const t = len === 1 ? 1 : i / (len - 1);
    const c = 0.58;
    const prof = t < c ? 0.34 + 0.66 * Math.sin(((t / c) * Math.PI) / 2) : Math.sqrt(Math.max(0, 1 - Math.pow((t - c) / (1 - c), p)));
    const half = Math.max(0.5, (prof * ht) / 2);
    let top = Infinity, bot = -Infinity;
    for (let y = 0; y < h; y++) {
      if (Math.abs(y + 0.5 - cy) > half) continue;
      top = Math.min(top, y); bot = Math.max(bot, y);
    }
    if (top === Infinity) { top = bot = Math.floor(cy); }
    tops.push(top); bots.push(bot);
    for (let y = top; y <= bot; y++) {
      const rel = bot === top ? 0.5 : (y - top) / (bot - top);
      let col = rel < 0.26 ? 2 : rel > 0.72 ? 4 : 3;
      if (t > 0.1 && t < 0.9 && amt >= 0.25) {
        if (pattern === "striped") { const per = 3 + Math.round((1 - amt) * 2); if ((len - i) % per === 0) col = rel < 0.26 ? 6 : 5; }
        else if (pattern === "spotted") { if (rel > 0.12 && rel < 0.88 && hash3(i, y, id) < 0.08 + 0.22 * amt) col = 5; }
        else if (pattern === "saddled") { const per = 3 + Math.round((1 - amt) * 3); if (rel < 0.55 && Math.floor(i / per) % 2 === 0) col = 6; }
        else if (pattern === "banded") { if (Math.abs(rel - 0.5) < 0.1 + 0.12 * amt) col = 5; }
      }
      set(bx0 + i, y, col);
    }
  }
  // Shine on the back, near the head.
  const si = Math.round(len * 0.7);
  if (len >= 9 && bots[si] - tops[si] >= 3) set(bx0 + si, tops[si] + 1, 10);

  // Tail.
  for (let j = 1; j <= tl; j++) {
    const u = j / tl;
    const half = form === "round" ? 1 + (tailHalf - 1) * Math.sin(u * Math.PI * 0.85) : 0.6 + (tailHalf - 0.6) * u;
    const notch = form === "forked" && u > 0.4 ? ((u - 0.4) / 0.6) * tailHalf * 0.8 : -1;
    const shift = Math.round(wag * u * 1.4);
    for (let y = 0; y < h; y++) {
      const dy = Math.abs(y + 0.5 - cy - shift);
      if (dy > half + 0.25 || dy < notch) continue;
      set(bx0 - j, y, u > 0.35 && (y % 2 === 0) ? 6 : 9);
    }
  }

  // Dorsal fin, swept back.
  const i0 = Math.round(len * 0.26), i1 = Math.round(len * 0.76);
  if (fh > 0) for (let i = i0; i <= i1; i++) {
    const u = (i - i0) / Math.max(1, i1 - i0);
    const prof = u < 0.72 ? u / 0.72 : (1 - u) / 0.28;
    const fhh = Math.round(prof * fh);
    for (let k = 1; k <= fhh; k++) set(bx0 + i, tops[i] - k, k === fhh ? 5 : 9);
  }
  // Pelvic fin and pectoral fin.
  if (ph > 0) for (let i = Math.round(len * 0.36); i <= Math.round(len * 0.5); i++) {
    const u = (i - len * 0.36) / Math.max(1, len * 0.14);
    for (let k = 1; k <= Math.round(ph * (1 - u * 0.6)); k++) set(bx0 + i, bots[i] + k, 9);
  }
  if (len >= 11) { const pi = Math.round(len * 0.6), py = Math.round(cy); set(bx0 + pi, py, 9); set(bx0 + pi - 1, py, 9); set(bx0 + pi - 1, py + 1, 9); }

  // Eye, mouth, and a jaw for hunters.
  const tip = bx0 + len - 1;
  const ex = tip - Math.max(1, Math.round(len * 0.17));
  const ey = Math.round(cy - ht * 0.16 - 0.5);
  const big = g[G.eye] > 0.6 && ht >= 6;
  if (big) { set(ex - 1, ey - 1, 7); set(ex, ey - 1, 7); set(ex - 1, ey, 7); set(ex, ey, 8); }
  else { if (len >= 8) set(ex - 1, ey, 7); set(ex, ey, 8); }
  if (g[G.hunter] > 0.5) {
    set(ex - 1, ey - (big ? 2 : 1), 1); set(ex, ey - (big ? 2 : 1), 1); // brow
    const my = Math.round(cy + ht * 0.12);
    set(tip + 1, my, 3); set(tip, my - 1 >= 0 ? my : my, 8); set(tip, my + 1, 7); // jaw and a tooth
  } else if (len >= 9) set(tip - 1, Math.round(cy + ht * 0.1), 1);

  // Outline.
  const out = px.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (get(x, y)) continue;
    if (get(x - 1, y) || get(x + 1, y) || get(x, y - 1) || get(x, y + 1)) out[y * w + x] = 1;
  }

  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const cx = cv.getContext("2d");
  const img = cx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = out[y * w + x];
    if (!c) continue;
    const o = (y * w + (flip ? w - 1 - x : x)) * 4;
    const col = pal[c];
    img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = c === 9 ? 215 : 255;
  }
  cx.putImageData(img, 0, 0);
  const ox = bx0 + len / 2;
  return { cv, w, h, ox: flip ? w - ox : ox, oy: cy };
}

const spriteCache = new Map();
function spriteFor(f, frame) {
  const key = `${f.id}:${f.len}:${f.ht}`;
  let s = spriteCache.get(key);
  if (!s) {
    s = [-1, 0, 1].map((wag) => [fishSprite(f.g, f.len, f.ht, wag, f.id, false), fishSprite(f.g, f.len, f.ht, wag, f.id, true)]);
    spriteCache.set(key, s);
  }
  return s[frame][f.face > 0 ? 0 : 1];
}
function pruneSprites() {
  const live = new Set(tank.fish.map((f) => `${f.id}:${f.len}:${f.ht}`));
  for (const k of spriteCache.keys()) if (!live.has(k)) spriteCache.delete(k);
}

// A standalone canvas of a fish at full adult size, for the panels.
function portrait(g, id, scale, className = "") {
  const T = traits(g);
  const s = fishSprite(g, T.len, T.ht, 0, id, false);
  const cv = document.createElement("canvas");
  cv.width = s.w * scale; cv.height = s.h * scale;
  const c = cv.getContext("2d");
  c.imageSmoothingEnabled = false;
  c.drawImage(s.cv, 0, 0, cv.width, cv.height);
  if (className) cv.className = className;
  return cv;
}

// ---------- scenery ----------
function buildScenery(seed) {
  const r = mulberry32(seed ^ 0x5eed);
  const bg = document.createElement("canvas");
  bg.width = W; bg.height = H;
  const c = bg.getContext("2d");
  const dot = (x, y, col) => { c.fillStyle = rgb(col); c.fillRect(x, y, 1, 1); };

  // Water in bands, dithered where bands meet.
  const BANDS = 9;
  const bandOf = (y) => Math.min(BANDS - 1, Math.max(0, Math.floor(((y - SURFACE) / (FLOOR - SURFACE)) * BANDS)));
  const bandCol = (b) => waterColor(SURFACE + ((b + 0.5) / BANDS) * (FLOOR - SURFACE));
  for (let y = 0; y < H; y++) {
    const b = bandOf(y);
    c.fillStyle = rgb(bandCol(b));
    c.fillRect(0, y, W, 1);
    const yNext = SURFACE + ((b + 1) / BANDS) * (FLOOR - SURFACE);
    if (b < BANDS - 1 && yNext - y <= 2 && yNext - y > 0) {
      const nc = bandCol(b + 1);
      for (let x = (y % 2); x < W; x += 2) dot(x, y, nc);
    }
  }
  // Surface strip.
  c.fillStyle = rgb([176, 242, 255]); c.fillRect(0, 0, W, SURFACE - 3);
  c.fillStyle = rgb([150, 236, 255]); c.fillRect(0, SURFACE - 3, W, 3);

  // Far rocks, faded into the water.
  const ph = [r() * 6, r() * 6, r() * 6];
  for (let layer = 0; layer < 2; layer++) {
    for (let x = 0; x < W; x++) {
      const hgt = 18 + layer * -6 + 10 * Math.sin(x / (31 + layer * 9) + ph[0] + layer) + 6 * Math.sin(x / 13 + ph[1]) + 9 * Math.max(0, Math.sin(x / 57 + ph[2] + layer * 2)) * 2;
      for (let y = Math.round(FLOOR - hgt); y < FLOOR + 2; y++) dot(x, y, mix(waterColor(y), [16, 70, 150], layer === 0 ? 0.18 : 0.32));
    }
  }

  // Sand.
  const sp = [r() * 6, r() * 6];
  const sandTop = (x) => FLOOR - 1 + Math.round(1.6 * Math.sin(x / 23 + sp[0]) + 0.8 * Math.sin(x / 7 + sp[1]));
  const sandHi = [252, 232, 172], sandLo = [214, 172, 100], sandDeep = [196, 150, 86];
  for (let x = 0; x < W; x++) {
    const top = sandTop(x);
    for (let y = top; y < H; y++) {
      let col = y === top ? sandHi : y > H - 7 ? mix(SAND, sandDeep, (y - (H - 7)) / 7) : SAND;
      const n = r();
      if (y > top && n < 0.07) col = sandLo; else if (y > top + 1 && n < 0.1) col = sandHi;
      if (y > top + 4 && (x + 3 * y) % 23 === 0 && y < H - 3) col = sandLo;
      dot(x, y, col);
    }
  }

  // Decor goes on its own layer so it can get an outline.
  const deco = document.createElement("canvas");
  deco.width = W; deco.height = H;
  const d = deco.getContext("2d");
  const dd = (x, y, col) => { d.fillStyle = rgb(col); d.fillRect(Math.round(x), Math.round(y), 1, 1); };
  const used = [];
  const spot = (wd) => {
    for (let tries = 0; tries < 30; tries++) {
      const x = 12 + r() * (W - 24);
      if (used.every((u) => Math.abs(u - x) > wd)) { used.push(x); return Math.round(x); }
    }
    return Math.round(12 + r() * (W - 24));
  };

  // Rocks.
  const vents = [];
  const nRocks = 2 + Math.floor(r() * 2);
  for (let k = 0; k < nRocks; k++) {
    const rw = 14 + Math.floor(r() * 18), rh = 7 + Math.floor(r() * 9), x0 = spot(rw);
    const base = [[104, 116, 150], [118, 108, 138], [96, 124, 136]][Math.floor(r() * 3)];
    for (let y = -rh; y <= 0; y++) for (let x = -rw / 2; x <= rw / 2; x++) {
      const e = (x / (rw / 2)) ** 2 + ((y + rh * 0.1) / rh) ** 2 * (y < 0 ? 1 : 3);
      if (e > 1) continue;
      const rel = (y + rh) / rh;
      let col = rel < 0.3 ? mix(base, WHITE, 0.3) : rel > 0.75 ? mix(base, NAVY, 0.35) : base;
      if (rel < 0.25 && r() < 0.35) col = [90, 170, 100];
      dd(x0 + x, sandTop(x0) + 1 + y, col);
    }
    vents.push({ x: x0 + Math.round((r() - 0.5) * rw * 0.5), y: sandTop(x0) - rh });
  }

  // Branching corals.
  const CORALS = [[[255, 104, 146], [255, 186, 206]], [[255, 146, 60], [255, 210, 140]], [[170, 96, 222], [214, 170, 255]], [[255, 212, 76], [255, 240, 170]], [[236, 72, 80], [255, 150, 150]]];
  const nCoral = 3 + Math.floor(r() * 3);
  for (let k = 0; k < nCoral; k++) {
    const [col, tipc] = CORALS[Math.floor(r() * CORALS.length)];
    const x0 = spot(16);
    const branch = (x, y, ang, len, thick, depth) => {
      for (let s = 0; s < len; s++) {
        x += Math.cos(ang); y += Math.sin(ang);
        for (let t = 0; t < thick; t++) dd(x + t, y, t === 0 && thick > 1 ? mix(col, WHITE, 0.25) : col);
      }
      if (depth <= 0 || len < 3) { dd(x, y, tipc); dd(x + 1, y, tipc); return; }
      const spread = 0.35 + r() * 0.35;
      branch(x, y, ang - spread, len * (0.62 + r() * 0.15), Math.max(1, thick - 1), depth - 1);
      branch(x, y, ang + spread, len * (0.62 + r() * 0.15), Math.max(1, thick - 1), depth - 1);
    };
    branch(x0, sandTop(x0), -Math.PI / 2 + (r() - 0.5) * 0.3, 6 + r() * 7, 2, 2 + Math.floor(r() * 2));
  }

  // Tube sponges.
  const nTubes = 1 + Math.floor(r() * 2);
  for (let k = 0; k < nTubes; k++) {
    const col = [[150, 90, 200], [240, 130, 70], [80, 170, 190]][Math.floor(r() * 3)];
    const x0 = spot(12);
    const n = 2 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const tx = x0 + i * 4 - n * 2, th = 7 + Math.floor(r() * 14);
      const ty = sandTop(tx);
      for (let y = 0; y < th; y++) for (let x = 0; x < 3; x++) dd(tx + x, ty - y, x === 0 ? mix(col, WHITE, 0.25) : x === 2 ? mix(col, NAVY, 0.3) : col);
      dd(tx + 1, ty - th + 1, mix(col, NAVY, 0.7)); dd(tx + 1, ty - th + 2, mix(col, NAVY, 0.5));
    }
  }

  // Grass tufts and a few shells.
  for (let k = 0; k < 10; k++) {
    const x0 = Math.round(r() * W), n = 2 + Math.floor(r() * 3);
    for (let b = 0; b < n; b++) {
      const bh = 3 + Math.floor(r() * 6), lean = (r() - 0.5) * 0.6;
      for (let y = 0; y < bh; y++) dd(x0 + b * 2 + Math.round(lean * y), sandTop(x0) - y, y > bh - 2 ? [150, 225, 120] : [70, 170, 90]);
    }
  }
  for (let k = 0; k < 5; k++) {
    const x0 = Math.round(8 + r() * (W - 16)), y0 = sandTop(x0) + 4 + Math.floor(r() * (H - FLOOR - 10));
    const col = [[255, 220, 200], [250, 190, 170], [240, 240, 230]][k % 3];
    dd(x0, y0, col); dd(x0 + 1, y0, col); dd(x0 + 2, y0, mix(col, NAVY, 0.2)); dd(x0 + 1, y0 - 1, mix(col, WHITE, 0.4));
  }
  { // A small starfish.
    const x0 = Math.round(20 + r() * (W - 40)), y0 = sandTop(x0) + 6 + Math.floor(r() * 6), col = [255, 120, 90];
    for (const [a, b] of [[0, 0], [0, -1], [0, -2], [-1, 0], [-2, 1], [1, 0], [2, 1], [-1, 1], [1, 1], [-2, 2], [2, 2]]) dd(x0 + a, y0 + b, col);
    dd(x0, y0, [255, 190, 150]);
  }

  // Outline the decor, then lay it on the background.
  const img = d.getImageData(0, 0, W, H), a = img.data;
  const outline = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (a[(y * W + x) * 4 + 3]) continue;
    const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < W && yy < H && a[(yy * W + xx) * 4 + 3] > 0;
    if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1)) outline.push([x, y]);
  }
  d.fillStyle = rgb([34, 30, 70]);
  for (const [x, y] of outline) d.fillRect(x, y, 1, 1);
  c.drawImage(deco, 0, 0);

  // Light rays, drifting gently each frame.
  const rays = Array.from({ length: 5 }, (_, i) => ({ x: ((i + r() * 0.8) / 5) * W - 20, w: 10 + r() * 18, ph: r() * 6, sp: 0.15 + r() * 0.2 }));
  return { bg, vents, rays, sandTop };
}

// ---------- state ----------
const params = new URLSearchParams(location.search);
let seed = parseInt(params.get("tank"), 10) || 1 + Math.floor(Math.random() * 99999);
const firstSeed = seed;
let tank, scene;
let speed = 1, paused = false;
let selectedId = null;
const wagPhase = new Map();
let bubbles = [], particles = [];
let lastEffectT = 0;
const fxRng = mulberry32(Date.now() >>> 0);

const view = $("#tank");
const vctx = view.getContext("2d");
const world = document.createElement("canvas");
world.width = W; world.height = H;
const ctx = world.getContext("2d");

function start(newSeed) {
  seed = newSeed;
  tank = new Tank({ seed });
  // ?t=300 fast-forwards a linked tank, handy for checking how a tank turned out.
  const skip = Math.min(1800, Number(params.get("t")) || 0);
  if (skip && newSeed === firstSeed) tank.advance(skip);
  scene = buildScenery(seed);
  spriteCache.clear(); wagPhase.clear();
  bubbles = []; particles = []; lastEffectT = 0;
  selectedId = null;
  $("#seed").textContent = seed;
  $("#permalink").href = `?tank=${seed}`;
  history.replaceState(null, "", `?tank=${seed}`);
  renderPanel(); renderKinds(); renderHistory(); renderLog(); renderStats();
}

// ---------- drawing ----------
function draw(now) {
  const t = now / 1000;
  ctx.drawImage(scene.bg, 0, 0);

  // Light rays.
  for (const ray of scene.rays) {
    const a = 0.07 + 0.04 * Math.sin(t * ray.sp + ray.ph);
    const x = ray.x + Math.sin(t * 0.1 + ray.ph) * 8;
    ctx.fillStyle = `rgba(255,255,240,${a})`;
    ctx.beginPath();
    ctx.moveTo(Math.round(x), SURFACE); ctx.lineTo(Math.round(x + ray.w), SURFACE);
    ctx.lineTo(Math.round(x + ray.w + 70), FLOOR); ctx.lineTo(Math.round(x + 46), FLOOR);
    ctx.closePath(); ctx.fill();
  }
  // Surface glints.
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  for (let i = 0; i < 14; i++) {
    const x = Math.round(((i * 53 + t * 9) % (W + 20)) - 10);
    ctx.fillRect(x, SURFACE - 2 - (i % 2), 3 + (i % 3), 1);
  }

  // Kelp at the sim's plant spots (algae grows from these).
  for (let k = 0; k < tank.plants.length; k++) {
    const x0 = tank.plants[k], base = scene.sandTop(x0);
    const segs = 14 + ((seed + k * 7) % 12);
    for (let s = 0; s < segs; s++) {
      const sway = Math.round(Math.sin(t * 1.1 + s * 0.33 + k) * s * 0.14);
      const x = x0 + sway, y = base - s * 3;
      ctx.fillStyle = "rgb(22,82,60)"; ctx.fillRect(x - 1, y - 3, 4, 4);
      ctx.fillStyle = s % 2 ? "rgb(58,166,92)" : "rgb(72,184,104)"; ctx.fillRect(x, y - 2, 2, 3);
      if (s % 3 === 1 && s < segs - 1) {
        const side = s % 6 === 1 ? 1 : -1;
        ctx.fillStyle = "rgb(22,82,60)"; ctx.fillRect(side > 0 ? x + 2 : x - 4, y - 3, 4, 3);
        ctx.fillStyle = "rgb(118,212,120)"; ctx.fillRect(side > 0 ? x + 2 : x - 3, y - 2, 3, 1);
      }
    }
  }

  // Food.
  for (const p of tank.food) {
    ctx.fillStyle = p.kind === "plankton" ? "rgb(236,255,180)" : p.kind === "algae" ? "rgb(126,232,120)" : "rgb(232,170,120)";
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
  // Eggs.
  for (const e of tank.eggs) {
    ctx.fillStyle = "rgb(120,60,40)"; ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y), 3, 1); ctx.fillRect(Math.round(e.x), Math.round(e.y) - 1, 1, 3);
    ctx.fillStyle = (Math.floor(t * 3 + e.x) % 2) ? "rgb(255,236,190)" : "rgb(255,214,150)";
    ctx.fillRect(Math.round(e.x), Math.round(e.y), 1, 1);
  }

  // Fish.
  const sel = selectedId != null ? tank.fishById(selectedId) : null;
  for (const f of tank.fish) {
    let ph = wagPhase.get(f.id) ?? fxRng() * 4;
    ph += (paused ? 0 : 1) * (0.05 + Math.hypot(f.vx, f.vy) * 0.006) * Math.min(4, speed);
    wagPhase.set(f.id, ph);
    const frame = [1, 2, 1, 0][Math.floor(ph) % 4];
    const s = spriteFor(f, frame);
    ctx.drawImage(s.cv, Math.round(f.x - s.ox), Math.round(f.y - s.oy));
  }
  if (sel) {
    const bx = Math.round(sel.x - sel.len / 2 - 5), by = Math.round(sel.y - sel.ht / 2 - 4);
    const bw = sel.len + 10, bh = sel.ht + 8;
    ctx.fillStyle = Math.floor(t * 3) % 2 ? "rgb(255,214,64)" : "rgb(255,246,190)";
    for (const [x, y, dx, dy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]]) {
      ctx.fillRect(Math.min(x, x + dx * 3), y, 3, 1);
      ctx.fillRect(x, Math.min(y, y + dy * 3), 1, 3);
    }
  }

  // Bubbles and effects.
  if (!paused) {
    for (const v of scene.vents) if (fxRng() < 0.025) bubbles.push({ x: v.x, y: v.y, big: fxRng() < 0.4, ph: fxRng() * 6 });
    if (tank.fish.length && fxRng() < 0.01) { const f = tank.fish[Math.floor(fxRng() * tank.fish.length)]; bubbles.push({ x: f.x + f.face * f.len / 2, y: f.y - 1, big: false, ph: fxRng() * 6 }); }
    for (const e of tank.effects) {
      if (e.t <= lastEffectT) continue;
      const n = e.type === "bite" ? 8 : 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, life: 0.7, col: e.type === "bite" ? "rgb(255,120,110)" : "rgb(255,246,200)" });
      }
    }
    if (tank.effects.length) lastEffectT = Math.max(lastEffectT, ...tank.effects.map((e) => e.t));
  }
  ctx.fillStyle = "rgba(235,250,255,0.85)";
  bubbles = bubbles.filter((b) => b.y > SURFACE);
  for (const b of bubbles) {
    if (!paused) { b.y -= 0.35; b.ph += 0.08; }
    const x = Math.round(b.x + Math.sin(b.ph) * 1.2), y = Math.round(b.y);
    if (b.big) { ctx.fillRect(x, y - 1, 2, 1); ctx.fillRect(x - 1, y, 1, 2); ctx.fillRect(x + 2, y, 1, 2); ctx.fillRect(x, y + 2, 2, 1); }
    else ctx.fillRect(x, y, 1, 1);
  }
  particles = particles.filter((p) => p.life > 0);
  for (const p of particles) {
    p.x += p.vx / 60; p.y += p.vy / 60; p.vx *= 0.92; p.vy *= 0.92; p.life -= 1 / 60;
    ctx.fillStyle = p.col; ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }

  vctx.imageSmoothingEnabled = false;
  vctx.drawImage(world, 0, 0, view.width, view.height);
}

function fitCanvas() {
  const r = view.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
}

// ---------- side panels ----------
function rec(id) {
  return tank.records.get(id) || null;
}
function nameOf(r) { return cap(describe(r.g)); }

function statusLine(r) {
  if (r.died == null) {
    const f = tank.fishById(r.id);
    return `Alive, ${Math.round(tank.t - r.born)} seconds old`;
  }
  const at = clock(r.died);
  if (r.cause === "eaten") return `Eaten at ${at}`;
  if (r.cause === "starved") return `Starved at ${at}`;
  return `Died of old age at ${at}`;
}

function relativeButton(r, label) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "rel" + (r && r.died != null ? " gone" : "");
  if (!r) { b.disabled = true; b.innerHTML = `<span class="rel-empty">?</span><span class="rel-t">${label}<br><small>Forgotten</small></span>`; return b; }
  b.append(portrait(r.g, r.id, 2));
  const tx = document.createElement("span");
  tx.className = "rel-t";
  tx.innerHTML = `${nameOf(r)}<br><small>${r.died == null ? "Alive" : r.cause === "eaten" ? "Eaten" : r.cause === "starved" ? "Starved" : "Old age"} · gen ${r.gen}</small>`;
  b.append(tx);
  b.addEventListener("click", () => select(r.id, true));
  return b;
}

function geneRow(i) {
  const [key, label, lo, hi] = GENES[i];
  const r = rec(selectedId);
  const v = r.g[i];
  const row = document.createElement("div");
  row.className = "gene";
  let val;
  if (key === "hue") val = `<span class="sw" style="background:${rgb(bodyColor(r.g))}"></span>${colorName(r.g)}`;
  else if (key === "hue2") val = `<span class="sw" style="background:${rgb(accentColor(r.g))}"></span>${colorName([...r.g.slice(0, G.hue), r.g[G.hue2], 0.5])}`;
  else if (key === "pattern") val = patternName(r.g);
  else if (key === "tailForm") val = tailName(r.g);
  else val = `<span class="bar"><i style="width:${Math.round(v * 100)}%"></i></span><span class="ends">${v < 0.5 ? lo : hi}</span>`;
  row.innerHTML = `<span class="gl">${label}</span><span class="gv">${val}</span>`;
  return row;
}

function renderPanel() {
  const panel = $("#panel");
  panel.innerHTML = "";
  const r = selectedId != null ? rec(selectedId) : null;
  if (!r) {
    panel.innerHTML = `<h2>Fish</h2><p class="empty">Pick any fish in the tank to see its genes and family.</p>`;
    return;
  }
  const head = document.createElement("div");
  head.className = "fish-head";
  const pic = document.createElement("div");
  pic.className = "pic";
  pic.append(portrait(r.g, r.id, 5));
  head.append(pic);
  const kind = r.kind != null ? tank.kinds.get(r.kind) : null;
  const txt = document.createElement("div");
  txt.innerHTML = `<h2>${nameOf(r)}</h2>
    <p class="meta">Fish #${r.id} · generation ${r.gen}${kind ? ` · one of the ${kindLabel(kind)}` : ""}</p>
    <p class="meta" id="p-status">${statusLine(r)}</p>
    <p class="meta" id="p-kids">${r.kids} ${r.kids === 1 ? "baby" : "babies"}</p>`;
  head.append(txt);
  const close = document.createElement("button");
  close.type = "button"; close.className = "x"; close.setAttribute("aria-label", "Close"); close.textContent = "×";
  close.addEventListener("click", () => select(null));
  head.append(close);
  panel.append(head);

  const energy = document.createElement("div");
  energy.className = "energy"; energy.id = "p-energy";
  panel.append(energy);

  const genes = document.createElement("div");
  genes.className = "genes";
  genes.innerHTML = `<h3>Genes</h3>`;
  for (let i = 0; i < GENES.length; i++) genes.append(geneRow(i));
  panel.append(genes);

  const fam = document.createElement("div");
  fam.className = "family";
  if (!r.parents.length) fam.innerHTML = `<h3>Family</h3><p class="empty">One of the fish this tank started with, so it has no parents.</p>`;
  else {
    fam.innerHTML = `<h3>Parents</h3>`;
    const row = document.createElement("div"); row.className = "rels";
    for (const pid of r.parents) row.append(relativeButton(rec(pid), "Parent"));
    fam.append(row);
    const gps = r.parents.flatMap((pid) => rec(pid)?.parents ?? []);
    if (gps.length) {
      const h = document.createElement("h3"); h.textContent = "Grandparents"; fam.append(h);
      const row2 = document.createElement("div"); row2.className = "rels four";
      for (const gid of gps) row2.append(relativeButton(rec(gid), "Grandparent"));
      fam.append(row2);
    }
  }
  panel.append(fam);
  updatePanel();
}

function updatePanel() {
  const r = selectedId != null ? rec(selectedId) : null;
  if (!r) return;
  const st = $("#p-status"); if (st) st.textContent = statusLine(r);
  const kd = $("#p-kids"); if (kd) kd.textContent = `${r.kids} ${r.kids === 1 ? "baby" : "babies"}`;
  const en = $("#p-energy");
  const f = tank.fishById(r.id);
  if (en) en.innerHTML = f ? `<span class="gl">Food in its belly</span><span class="bar big"><i style="width:${Math.round((f.energy / f.cap) * 100)}%"></i></span><span class="mode">${{ wander: "Cruising", feed: "Eating", hunt: "Hunting", flee: "Fleeing", court: "Looking for a mate" }[f.mode]}</span>` : "";
}

function select(id, scroll = false) {
  selectedId = id;
  if (id != null) $("#hint").hidden = true;
  renderPanel();
  if (scroll && id != null && window.matchMedia("(max-width: 860px)").matches) $("#panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderKinds() {
  const ul = $("#kinds");
  ul.innerHTML = "";
  const kinds = tank.liveKinds();
  const max = Math.max(1, ...kinds.map((k) => k.count));
  for (const k of kinds) {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.append(portrait(k.g, k.id * 7919, 2));
    const s = document.createElement("span");
    s.className = "kt";
    s.innerHTML = `${cap(kindLabel(k))}<span class="kb"><i style="width:${Math.round((k.count / max) * 100)}%"></i></span>`;
    b.append(s);
    const n = document.createElement("b"); n.textContent = k.count; b.append(n);
    b.title = "Show one of these";
    b.addEventListener("click", () => { const f = tank.representative(k); if (f) select(f.id, true); });
    li.append(b);
    ul.append(li);
  }
  if (!kinds.length) ul.innerHTML = `<li class="empty">No settled kinds right now.</li>`;
}

let lastSnap;
function renderHistory() {
  const newest = tank.history[tank.history.length - 1] ?? null;
  if (newest === lastSnap && newest) return;
  lastSnap = newest;
  const box = $("#history");
  box.innerHTML = "";
  tank.history.forEach((h, i) => {
    const cell = document.createElement("div");
    cell.className = "hc";
    cell.title = `${clock(h.t)}: ${h.count} ${h.name} out of ${h.pop} fish`;
    cell.append(portrait(h.g, i + 1, 2));
    const lab = document.createElement("span"); lab.textContent = clock(h.t); cell.append(lab);
    box.append(cell);
  });
  box.scrollLeft = box.scrollWidth;
}

let lastEvent;
function renderLog() {
  const newest = tank.events[tank.events.length - 1] ?? null;
  if (newest === lastEvent && newest) return;
  lastEvent = newest;
  const ol = $("#log");
  const ev = tank.events.slice(-14).reverse();
  ol.innerHTML = ev.length ? ev.map((e) => `<li class="${e.type}"><time>${clock(e.t)}</time>${e.text}</li>`).join("") : `<li class="empty">Nothing yet. Give it a minute.</li>`;
}

function renderStats() {
  const s = tank.stats();
  $("#s-time").textContent = clock(s.t);
  $("#s-pop").textContent = s.pop;
  $("#s-kinds").textContent = s.kinds;
  $("#s-gen").textContent = s.gen;
  $("#s-born").textContent = s.born;
  $("#s-eaten").textContent = s.eaten;
}

// ---------- input ----------
function pick(ev) {
  const r = view.getBoundingClientRect();
  const x = ((ev.clientX - r.left) / r.width) * W, y = ((ev.clientY - r.top) / r.height) * H;
  const pad = ev.pointerType === "touch" ? 9 : 5;
  let best = null, bd = Infinity;
  for (const f of tank.fish) {
    const dx = Math.abs(f.x - x), dy = Math.abs(f.y - y);
    if (dx > f.len / 2 + pad || dy > f.ht / 2 + pad) continue;
    const d = dx + dy;
    if (d < bd) { bd = d; best = f; }
  }
  if (best) select(best.id);
}
view.addEventListener("pointerup", pick);
view.addEventListener("pointermove", (ev) => {
  const r = view.getBoundingClientRect();
  const x = ((ev.clientX - r.left) / r.width) * W, y = ((ev.clientY - r.top) / r.height) * H;
  view.style.cursor = tank.fish.some((f) => Math.abs(f.x - x) < f.len / 2 + 5 && Math.abs(f.y - y) < f.ht / 2 + 5) ? "pointer" : "default";
});

for (const b of document.querySelectorAll("[data-speed]")) {
  b.addEventListener("click", () => {
    speed = Number(b.dataset.speed);
    paused = false;
    for (const o of document.querySelectorAll("[data-speed]")) o.setAttribute("aria-pressed", String(o === b));
    $("#pause").setAttribute("aria-pressed", "false");
    $("#pause").textContent = "Pause";
  });
}
$("#pause").addEventListener("click", (e) => {
  paused = !paused;
  e.currentTarget.setAttribute("aria-pressed", String(paused));
  e.currentTarget.textContent = paused ? "Play" : "Pause";
});
$("#new").addEventListener("click", () => start(1 + Math.floor(Math.random() * 99999)));
window.addEventListener("resize", fitCanvas);

// ---------- loop ----------
let last = performance.now(), acc = 0, uiClock = 0, slowClock = 0;
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) {
    acc += real * speed;
    let steps = 0;
    while (acc >= DT && steps < 40) { tank.step(); acc -= DT; steps++; }
    if (steps === 40) acc = 0;
  }
  draw(now);
  uiClock += real; slowClock += real;
  if (uiClock > 0.25) { uiClock = 0; renderStats(); updatePanel(); renderLog(); renderHistory(); }
  if (slowClock > 1) { slowClock = 0; renderKinds(); pruneSprites(); }
  requestAnimationFrame(frame);
}

if (window.matchMedia("(pointer: coarse)").matches) $("#hint").textContent = "Tap a fish";
start(seed);
fitCanvas();
requestAnimationFrame((t) => { last = t; frame(t); });
