// Procedural canvas textures. Everything is generated at load time so the
// site needs no image files. Each generator is cached by its arguments.
//
// This file has no imports so it can also run inside a Web Worker: the
// heaviest textures are drawn in parallel worker threads (see prefetchHeavy)
// while the main thread builds geometry.

let ANISO = 8;
export function setAnisotropy(n) { ANISO = n; }

const REPEAT = 1000, CLAMP = 1001; // THREE.RepeatWrapping, CLAMP

// Turns a finished canvas into a texture. The page installs a three.js
// factory; the worker installs one that returns a transferable description.
let makeTexture = (c, p) => ({ __tex: true, canvas: c, p });
export function setTextureFactory(f) { makeTexture = f; }

const cache = new Map();
let peek = null; // when set, generators report their cache key instead of drawing
function cached(key, fn) {
  if (peek) { peek.key = key; return null; }
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

export function rng(seed = 1) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(c, { srgb = true, repeat = [1, 1], wrap = true } = {}) {
  return makeTexture(c, { srgb, repeat, wrapS: wrap ? REPEAT : CLAMP, wrapT: wrap ? REPEAT : CLAMP, anisotropy: ANISO });
}

// Tileable value noise, fbm. Returns Float32Array size*size in 0..1.
export function tileNoise(size, cells, octaves = 4, seed = 1) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const r = rng(seed * 131 + o * 17);
    const grid = new Float32Array(n * n);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * n, y0 = Math.floor(gy), fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      const y0w = y0 % n, y1w = (y0 + 1) % n;
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * n, x0 = Math.floor(gx), fx = gx - x0;
        const sx = fx * fx * (3 - 2 * fx);
        const x0w = x0 % n, x1w = (x0 + 1) % n;
        const a = grid[y0w * n + x0w], b = grid[y0w * n + x1w];
        const c = grid[y1w * n + x0w], d = grid[y1w * n + x1w];
        out[y * size + x] += amp * ((a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy);
      }
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

// '#rrggbb' to linear-light 0..255 channels (same values THREE.Color gives).
function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return [lin((n >> 16) & 255) * 255, lin((n >> 8) & 255) * 255, lin(n & 255) * 255];
}
function rgbStr(r, g, b) { return `rgb(${r | 0},${g | 0},${b | 0})`; }

// ---------------------------------------------------------------- pavers
// Grey granite pavers in a 90-degree herringbone. Cell = half a paver.
// Returns { map, bump, metersPerTile }.
export function paverTextures(cellMeters = 0.12) {
  return cached('pavers' + cellMeters, () => {
    const P = 16, S = 2048, c = S / P;
    const col = canvas(S), bmp = canvas(S);
    const g = col.getContext('2d', { willReadFrequently: true }), b = bmp.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#77756f'; g.fillRect(0, 0, S, S);
    b.fillStyle = '#000'; b.fillRect(0, 0, S, S);
    const r = rng(7);
    const bricks = [];
    for (let t = -P; t < 2 * P; t++) {
      for (let k = -P; k < P; k++) {
        const x = t + 2 * k, y = t - 2 * k;
        bricks.push([x, y, 2, 1]);
        bricks.push([x, y + 1, 1, 2]);
      }
    }
    const shade = new Map();
    const gap = 3;
    for (const [x, y, w, h] of bricks) {
      const key = `${((x % P) + P) % P},${((y % P) + P) % P},${w}`;
      if (!shade.has(key)) {
        const v = r();
        const base = 150 + v * 40 - (r() < 0.12 ? 24 : 0);
        const warm = 3 + (r() - 0.5) * 8;
        shade.set(key, [base + warm, base + warm * 0.5, base - warm * 0.6, 150 + r() * 70]);
      }
      const [cr, cg, cb, bv] = shade.get(key);
      for (const ox of [-P, 0, P]) for (const oy of [-P, 0, P]) {
        const px = (x + ox) * c, py = (y + oy) * c;
        if (px > S || py > S || px + w * c < 0 || py + h * c < 0) continue;
        g.fillStyle = rgbStr(cr, cg, cb);
        g.fillRect(px + gap, py + gap, w * c - 2 * gap, h * c - 2 * gap);
        // chamfered edge highlight / shadow
        g.fillStyle = 'rgba(255,255,255,0.06)';
        g.fillRect(px + gap, py + gap, w * c - 2 * gap, 3);
        g.fillStyle = 'rgba(0,0,0,0.10)';
        g.fillRect(px + gap, py + h * c - gap - 3, w * c - 2 * gap, 3);
        b.fillStyle = `rgb(${bv - 50},${bv - 50},${bv - 50})`;
        b.fillRect(px + gap, py + gap, w * c - 2 * gap, h * c - 2 * gap);
        b.fillStyle = `rgb(${bv},${bv},${bv})`;
        b.fillRect(px + gap + 6, py + gap + 6, w * c - 2 * gap - 12, h * c - 2 * gap - 12);
      }
    }
    // Granite grain: per-pixel speckle + broad mottling.
    const n = tileNoise(S, 8, 3, 3);
    const id = g.getImageData(0, 0, S, S), d = id.data;
    const bid = b.getImageData(0, 0, S, S), bd = bid.data;
    const rr = rng(11);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      let s = (rr() - 0.5) * 34 + (n[p] - 0.5) * 26;
      const q = rr();
      if (q < 0.035) s -= 45; else if (q > 0.985) s += 40;
      d[i] += s; d[i + 1] += s; d[i + 2] += s;
      bd[i] = bd[i + 1] = bd[i + 2] = Math.max(0, bd[i] + s * 0.4);
    }
    g.putImageData(id, 0, 0); b.putImageData(bid, 0, 0);
    return {
      map: tex(col), bump: tex(bmp, { srgb: false }),
      metersPerTile: P * cellMeters,
    };
  });
}

// Lighter coping stone: large rectangles in running bond.
export function copingTextures() {
  return cached('coping', () => {
    const S = 1024, col = canvas(S), bmp = canvas(S);
    const g = col.getContext('2d', { willReadFrequently: true }), b = bmp.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#8f8c86'; g.fillRect(0, 0, S, S);
    b.fillStyle = '#000'; b.fillRect(0, 0, S, S);
    const r = rng(5);
    const rows = 4, cols = 2, h = S / rows, w = S / cols;
    for (let y = 0; y < rows; y++) for (let x = -1; x < cols + 1; x++) {
      const ox = (y % 2) * w / 2;
      const v = 176 + r() * 22;
      g.fillStyle = rgbStr(v, v - 3, v - 9);
      g.fillRect(x * w + ox + 3, y * h + 3, w - 6, h - 6);
      b.fillStyle = '#ccc'; b.fillRect(x * w + ox + 3, y * h + 3, w - 6, h - 6);
    }
    const id = g.getImageData(0, 0, S, S), d = id.data, rr = rng(9);
    const n = tileNoise(S, 4, 4, 21);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const s = (rr() - 0.5) * 20 + (n[p] - 0.5) * 30 - (rr() < 0.02 ? 25 : 0);
      d[i] += s; d[i + 1] += s; d[i + 2] += s;
    }
    g.putImageData(id, 0, 0);
    return { map: tex(col), bump: tex(bmp, { srgb: false }), metersPerTile: 1.2 };
  });
}

// ---------------------------------------------------------------- stucco
export function stuccoTextures() {
  return cached('stucco', () => {
    const S = 1024, col = canvas(S), bmp = canvas(S);
    const g = col.getContext('2d', { willReadFrequently: true }), b = bmp.getContext('2d', { willReadFrequently: true });
    const id = g.createImageData(S, S), d = id.data;
    const bid = b.createImageData(S, S), bd = bid.data;
    const big = tileNoise(S, 3, 4, 41), fine = tileNoise(S, 64, 2, 43);
    const rr = rng(3);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const m = (big[p] - 0.5) * 16, f = (fine[p] - 0.5) * 14 + (rr() - 0.5) * 6;
      d[i] = 236 + m + f; d[i + 1] = 231 + m + f; d[i + 2] = 218 + m * 1.1 + f; d[i + 3] = 255;
      const bv = 128 + (fine[p] - 0.5) * 160 + (rr() - 0.5) * 40;
      bd[i] = bd[i + 1] = bd[i + 2] = bv; bd[i + 3] = 255;
    }
    g.putImageData(id, 0, 0); b.putImageData(bid, 0, 0);
    // Stucco texture covers 3 m.
    return { map: tex(col), bump: tex(bmp, { srgb: false }), metersPerTile: 3 };
  });
}

// Stripe texture: n alternating colors across U. Each stripe is one 'unit'.
export function stripeTexture(colors = ['#12503c', '#f3f1ea'], weave = true) {
  return cached('stripe' + colors.join(), () => {
    const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    const sw = W / colors.length;
    colors.forEach((col, i) => { g.fillStyle = col; g.fillRect(i * sw, 0, sw + 1, H); });
    if (weave) {
      const id = g.getImageData(0, 0, W, H), d = id.data, r = rng(2);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const w = ((x + y) % 4 < 2 ? 6 : -6) + (r() - 0.5) * 8;
        d[i] += w; d[i + 1] += w; d[i + 2] += w;
      }
      g.putImageData(id, 0, 0);
    }
    return tex(c);
  });
}

// ---------------------------------------------------------------- zellige
export function zelligeTextures(base = '#1f8a5e') {
  return cached('zellige' + base, () => {
    const S = 1024, N = 10, ts = S / N;
    const col = canvas(S), rough = canvas(S), bmp = canvas(S);
    const g = col.getContext('2d', { willReadFrequently: true }), rg = rough.getContext('2d', { willReadFrequently: true }), b = bmp.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#8f9a8c'; g.fillRect(0, 0, S, S);
    rg.fillStyle = '#fff'; rg.fillRect(0, 0, S, S);
    b.fillStyle = '#000'; b.fillRect(0, 0, S, S);
    const [br, bg, bb] = hexToRgb(base);
    const r = rng(19);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = 0.65 + r() * 0.6;
      const hue = (r() - 0.5) * 30;
      const px = x * ts + 4, py = y * ts + 4, s = ts - 8;
      const grd = g.createRadialGradient(px + s * r(), py + s * r(), 2, px + s / 2, py + s / 2, s * 0.9);
      grd.addColorStop(0, rgbStr(br * k * 1.25 + hue * 0.3, bg * k * 1.2 + 10, bb * k * 1.15 + hue));
      grd.addColorStop(1, rgbStr(br * k * 0.7, bg * k * 0.75, bb * k * 0.8));
      g.fillStyle = grd; g.fillRect(px, py, s, s);
      // glaze pooling at edges
      g.strokeStyle = 'rgba(0,30,15,0.35)'; g.lineWidth = 5; g.strokeRect(px + 2, py + 2, s - 4, s - 4);
      const rv = 20 + r() * 40;
      rg.fillStyle = rgbStr(rv, rv, rv); rg.fillRect(px, py, s, s);
      // hand-made tiles are not flat
      const bgd = b.createRadialGradient(px + s / 2, py + s / 2, 0, px + s / 2, py + s / 2, s * 0.75);
      bgd.addColorStop(0, '#fff'); bgd.addColorStop(1, '#888');
      b.fillStyle = bgd; b.fillRect(px, py, s, s);
    }
    return {
      map: tex(col), roughness: tex(rough, { srgb: false }), bump: tex(bmp, { srgb: false }),
      metersPerTile: 1.0,
    };
  });
}

// Sheer curtain behind glass (also used as emissive map at night).
export function curtainTexture(variant = 0) {
  return cached('curtain' + variant, () => {
    const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    const r = rng(31 + variant);
    g.fillStyle = '#3b3a38'; g.fillRect(0, 0, W, H);
    const grd = g.createLinearGradient(0, 0, W, 0);
    const folds = 9 + Math.floor(r() * 4);
    for (let i = 0; i <= folds * 2; i++) {
      const t = i / (folds * 2);
      const v = i % 2 ? 150 + r() * 30 : 205 + r() * 30;
      grd.addColorStop(t, rgbStr(v, v - 3, v - 10));
    }
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    // Darker interior showing through at the top and in the middle gap
    const v2 = g.createLinearGradient(0, 0, 0, H);
    v2.addColorStop(0, 'rgba(40,38,35,0.45)'); v2.addColorStop(0.25, 'rgba(40,38,35,0.05)');
    v2.addColorStop(1, 'rgba(40,38,35,0.15)');
    g.fillStyle = v2; g.fillRect(0, 0, W, H);
    if (variant % 3 === 1) { // curtains parted
      g.fillStyle = 'rgba(25,24,22,0.75)'; g.fillRect(W * 0.38, 0, W * 0.24, H);
    }
    return tex(c, { wrap: false });
  });
}

// ---------------------------------------------------------------- foliage
// Washington palm fan leaf: a fan of stiff segments with drooping tips.
export function fanLeafTexture(color = [84, 112, 52], seed = 1, dead = false) {
  return cached('fan' + color + seed + dead, () => {
    const S = 512, c = canvas(S * 2, S), g = c.getContext('2d', { willReadFrequently: true });
    const r = rng(seed);
    const cx = S, cy = S * 0.98;
    const segs = 46;
    for (let i = 0; i < segs; i++) {
      const a = Math.PI * (0.05 + 0.9 * (i / (segs - 1)));
      const len = S * (0.78 + r() * 0.18) * (dead ? 0.9 : 1);
      const ex = cx - Math.cos(a) * len, ey = cy - Math.sin(a) * len;
      const k = 0.75 + r() * 0.45;
      g.strokeStyle = rgbStr(color[0] * k, color[1] * k, color[2] * k);
      g.lineCap = 'round';
      g.lineWidth = S * 0.028;
      g.beginPath(); g.moveTo(cx, cy);
      g.lineTo(cx - Math.cos(a) * len * 0.6, cy - Math.sin(a) * len * 0.6);
      g.stroke();
      // split, thin tips
      g.lineWidth = S * 0.012;
      g.beginPath(); g.moveTo(cx - Math.cos(a) * len * 0.58, cy - Math.sin(a) * len * 0.58);
      g.quadraticCurveTo(cx - Math.cos(a) * len * 0.85, cy - Math.sin(a) * len * 0.85,
        ex + (r() - 0.5) * 20, ey + 18 + r() * 25);
      g.stroke();
    }
    // midrib highlight
    g.fillStyle = rgbStr(color[0] * 1.3, color[1] * 1.25, color[2] * 1.1);
    g.beginPath(); g.arc(cx, cy, S * 0.07, Math.PI, 0); g.fill();
    return tex(c, { wrap: false });
  });
}

// Pinnate frond (Christmas palm, etc.). U along the rachis, V across.
export function pinnateLeafTexture(color = [70, 120, 45], seed = 2) {
  return cached('pinnate' + color + seed, () => {
    const W = 1024, H = 256, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    const r = rng(seed);
    const mid = H / 2;
    const n = 44;
    for (let i = 0; i < n; i++) {
      const t = 0.04 + 0.94 * (i / n);
      const x = t * W;
      const taper = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.9 + 0.1;
      const len = (H / 2 - 6) * taper * (0.85 + r() * 0.2);
      const k = 0.75 + r() * 0.45;
      g.fillStyle = rgbStr(color[0] * k, color[1] * k, color[2] * k);
      for (const side of [-1, 1]) {
        const tipX = x + len * 0.9 + 10;
        g.beginPath();
        g.moveTo(x, mid);
        g.quadraticCurveTo(x + len * 0.3, mid + side * len * 0.55, tipX, mid + side * len);
        g.quadraticCurveTo(x + len * 0.5, mid + side * len * 0.35, x + 12, mid);
        g.closePath(); g.fill();
      }
    }
    g.strokeStyle = rgbStr(color[0] * 1.1, color[1] * 1.05, color[2] * 0.6);
    g.lineWidth = 6; g.beginPath(); g.moveTo(0, mid); g.lineTo(W, mid); g.stroke();
    return tex(c, { wrap: false });
  });
}

// Generic leaf blob card for shrubs/trees: many small leaves, alpha.
export function leafClusterTexture(color = [52, 84, 38], seed = 3) {
  return cached('cluster' + color + seed, () => {
    const S = 512, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true }), r = rng(seed);
    for (let i = 0; i < 520; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * S * 0.45;
      const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
      const k = 0.6 + r() * 0.6 - d / S * 0.3;
      g.fillStyle = rgbStr(color[0] * k, color[1] * k, color[2] * k);
      g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2);
      g.beginPath(); g.ellipse(0, 0, 14 + r() * 10, 6 + r() * 4, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    return tex(c, { wrap: false });
  });
}

// Palm trunk bark: ring scars.
export function barkTexture(kind = 'washington') {
  return cached('bark' + kind, () => {
    const W = 256, H = 1024, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), r = rng(kind.length);
    const base = kind === 'washington' ? [128, 112, 92] : [150, 145, 132];
    g.fillStyle = rgbStr(...base); g.fillRect(0, 0, W, H);
    const rings = kind === 'washington' ? 70 : 40;
    for (let i = 0; i < rings; i++) {
      const y = (i / rings) * H + r() * 4;
      g.fillStyle = `rgba(40,32,24,${0.25 + r() * 0.25})`;
      g.fillRect(0, y, W, 2 + r() * 3);
      g.fillStyle = `rgba(255,250,240,${0.06 + r() * 0.06})`;
      g.fillRect(0, y + 4, W, 3);
    }
    const id = g.getImageData(0, 0, W, H), d = id.data, rr = rng(8);
    for (let i = 0; i < d.length; i += 4) {
      const s = (rr() - 0.5) * 30; d[i] += s; d[i + 1] += s; d[i + 2] += s;
    }
    g.putImageData(id, 0, 0);
    for (let x = 0; x < W; x += 6 + r() * 10) {
      g.fillStyle = `rgba(30,25,20,${r() * 0.18})`; g.fillRect(x, 0, 1 + r() * 2, H);
    }
    return tex(c);
  });
}

// ---------------------------------------------------------------- materials surfaces
export function terracottaTexture(hex = '#a4572c') {
  return cached('terra' + hex, () => {
    const S = 512, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    const [r0, g0, b0] = hexToRgb(hex);
    const id = g.createImageData(S, S), d = id.data;
    const n = tileNoise(S, 4, 5, 51), rr = rng(4);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const m = (n[p] - 0.5) * 0.45 + (rr() - 0.5) * 0.06;
      d[i] = r0 * (1 + m); d[i + 1] = g0 * (1 + m * 1.2); d[i + 2] = b0 * (1 + m * 1.4); d[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    return tex(c);
  });
}

export function gravelTexture() {
  return cached('gravel', () => {
    const S = 512, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true }), r = rng(12);
    g.fillStyle = '#6a625a'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 4000; i++) {
      const v = 90 + r() * 120;
      g.fillStyle = rgbStr(v, v * 0.96, v * 0.9);
      g.beginPath(); g.ellipse(r() * S, r() * S, 2 + r() * 5, 2 + r() * 4, r() * 3, 0, 7); g.fill();
    }
    return tex(c);
  });
}

// Fine sling mesh fabric for loungers.
export function slingTexture(hex = '#e0a593') {
  return cached('sling' + hex, () => {
    const S = 256, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    const [r0, g0, b0] = hexToRgb(hex);
    const id = g.createImageData(S, S), d = id.data, r = rng(6);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const w = ((x % 4 < 2) !== (y % 4 < 2)) ? 1.06 : 0.9;
      const k = w + (r() - 0.5) * 0.05;
      d[i] = r0 * k; d[i + 1] = g0 * k; d[i + 2] = b0 * k; d[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    return tex(c);
  });
}

export function rattanTexture(hex = '#c8a56e') {
  return cached('rattan' + hex, () => {
    const S = 256, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    const [r0, g0, b0] = hexToRgb(hex);
    g.fillStyle = rgbStr(r0 * 0.6, g0 * 0.6, b0 * 0.6); g.fillRect(0, 0, S, S);
    const step = 16;
    for (let y = 0; y < S; y += step) for (let x = 0; x < S; x += step) {
      const horiz = ((x + y) / step) % 2 === 0;
      const grd = horiz ? g.createLinearGradient(x, y, x, y + step) : g.createLinearGradient(x, y, x + step, y);
      grd.addColorStop(0, rgbStr(r0 * 0.75, g0 * 0.75, b0 * 0.75));
      grd.addColorStop(0.5, rgbStr(r0 * 1.1, g0 * 1.1, b0 * 1.05));
      grd.addColorStop(1, rgbStr(r0 * 0.7, g0 * 0.7, b0 * 0.7));
      g.fillStyle = grd; g.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
    return tex(c);
  });
}

export function woodTexture(hex = '#9b6a42') {
  return cached('wood' + hex, () => {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), r = rng(14);
    const [r0, g0, b0] = hexToRgb(hex);
    const id = g.createImageData(W, H), d = id.data;
    const n = tileNoise(W, 4, 3, 61);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, p = y * W + x;
      const grain = Math.sin((y + n[p] * 60) * 0.35) * 0.08 + Math.sin(y * 1.7 + n[p] * 20) * 0.03;
      const k = 1 + grain + (n[p] - 0.5) * 0.2;
      d[i] = r0 * k; d[i + 1] = g0 * k; d[i + 2] = b0 * k; d[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(30,15,5,0.25)'; g.fillRect(0, (i * H) / 4, W, 2); }
    return tex(c);
  });
}

// Marble with soft grey veins for bar tops.
export function marbleTexture() {
  return cached('marble', () => {
    const S = 1024, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    const id = g.createImageData(S, S), d = id.data;
    const n = tileNoise(S, 3, 6, 71);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const p = y * S + x, i = p * 4;
      const v = Math.abs(Math.sin((x * 0.006 + y * 0.003 + n[p] * 6) * Math.PI));
      const vein = Math.pow(1 - v, 14) * 90 + Math.pow(1 - v, 3) * 14;
      d[i] = 232 - vein; d[i + 1] = 228 - vein * 0.95; d[i + 2] = 220 - vein * 0.8; d[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    return tex(c);
  });
}

// Red brick (Flagler College towers).
export function brickTexture() {
  return cached('brick', () => {
    const S = 512, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true }), r = rng(15);
    g.fillStyle = '#c9b9a0'; g.fillRect(0, 0, S, S);
    const rows = 16, h = S / rows, w = S / 8;
    for (let y = 0; y < rows; y++) for (let x = -1; x < 9; x++) {
      const ox = (y % 2) * w / 2, k = 0.8 + r() * 0.35;
      g.fillStyle = rgbStr(168 * k, 72 * k, 50 * k);
      g.fillRect(x * w + ox + 2, y * h + 2, w - 3, h - 3);
    }
    return tex(c);
  });
}

// Coquina shell-stone / tabby concrete: speckled warm grey.
export function coquinaTexture() {
  return cached('coquina', () => {
    const S = 512, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    const id = g.createImageData(S, S), d = id.data, r = rng(16), n = tileNoise(S, 6, 4, 81);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const s = (r() - 0.5) * 40 + (n[p] - 0.5) * 40;
      d[i] = 178 + s; d[i + 1] = 172 + s; d[i + 2] = 158 + s; d[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    g.fillStyle = 'rgba(90,80,70,0.25)';
    for (let y = 0; y < S; y += S / 6) g.fillRect(0, y, S, 2);
    return tex(c);
  });
}

// Red barrel roof tiles. U across tiles, V down the slope.
export function roofTileTextures() {
  return cached('rooftile', () => {
    const W = 512, H = 512, c = canvas(W, H), b = canvas(W, H);
    const g = c.getContext('2d', { willReadFrequently: true }), bg = b.getContext('2d', { willReadFrequently: true }), r = rng(17);
    const cols = 8, rows = 8, cw = W / cols, rh = H / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const k = 0.78 + r() * 0.35;
      const grd = g.createLinearGradient(x * cw, 0, (x + 1) * cw, 0);
      grd.addColorStop(0, rgbStr(120 * k, 48 * k, 30 * k));
      grd.addColorStop(0.5, rgbStr(196 * k, 92 * k, 58 * k));
      grd.addColorStop(1, rgbStr(110 * k, 44 * k, 28 * k));
      g.fillStyle = grd; g.fillRect(x * cw, y * rh, cw, rh);
      g.fillStyle = 'rgba(40,15,8,0.45)'; g.fillRect(x * cw, (y + 1) * rh - 5, cw, 5);
      const bgr = bg.createLinearGradient(x * cw, 0, (x + 1) * cw, 0);
      bgr.addColorStop(0, '#222'); bgr.addColorStop(0.5, '#eee'); bgr.addColorStop(1, '#222');
      bg.fillStyle = bgr; bg.fillRect(x * cw, y * rh, cw, rh);
    }
    return { map: tex(c), bump: tex(b, { srgb: false }) };
  });
}

// Ornamental wrought iron band (quatrefoil lattice) with alpha.
export function ironLatticeTexture() {
  return cached('iron', () => {
    const W = 512, H = 128, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, W, H);
    g.strokeStyle = '#fff'; g.lineWidth = 7;
    g.strokeRect(4, 4, W - 8, H - 8);
    const n = 4, s = W / n;
    for (let i = 0; i < n; i++) {
      const cx = i * s + s / 2, cy = H / 2, rr = H * 0.26;
      g.lineWidth = 6;
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        g.beginPath(); g.arc(cx + Math.cos(a) * rr * 0.75, cy + Math.sin(a) * rr * 0.75, rr * 0.55, 0, 7); g.stroke();
      }
      g.beginPath(); g.moveTo(i * s, 4); g.lineTo(i * s, H - 4); g.stroke();
      g.beginPath(); g.moveTo(cx - s / 2, cy); g.quadraticCurveTo(cx - s / 4, cy - rr, cx - rr * 1.3, cy); g.stroke();
      g.beginPath(); g.moveTo(cx + s / 2, cy); g.quadraticCurveTo(cx + s / 4, cy + rr, cx + rr * 1.3, cy); g.stroke();
    }
    const t = tex(c, { srgb: false });
    t.wrapT = CLAMP;
    return t;
  });
}

// Perforated metal for side-table bases (alpha).
export function perforatedTexture() {
  return cached('perf', () => {
    const S = 256, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'destination-out';
    for (let y = 0; y < S; y += 16) for (let x = (y / 16) % 2 * 8; x < S; x += 16) {
      g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
    return tex(c, { srgb: false });
  });
}

// White ground with red blossoms and green vines (tent and canopy undersides).
export function floralTexture(bg = '#f4f1ea', flower = '#c4452c', leaf = '#3e6b45') {
  return cached('floral' + bg + flower, () => {
    const S = 1024, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true }), r = rng(23);
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    const draw = (fn) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); fn(); g.restore(); } };
    for (let i = 0; i < 70; i++) {
      const x0 = r() * S, y0 = r() * S, a = r() * 6.28, l = 60 + r() * 80;
      draw(() => {
        g.strokeStyle = leaf; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(x0, y0);
        g.bezierCurveTo(x0 + Math.cos(a) * l, y0 + Math.sin(a) * l, x0 + Math.cos(a + 1.5) * l, y0 + Math.sin(a + 1.5) * l, x0 + Math.cos(a + 0.7) * l * 1.3, y0 + Math.sin(a + 0.7) * l * 1.3);
        g.stroke();
      });
    }
    for (let i = 0; i < 240; i++) {
      const x = r() * S, y = r() * S, big = r() < 0.4, rad = big ? 11 + r() * 5 : 5 + r() * 3;
      draw(() => {
        g.fillStyle = r() < 0.15 ? '#1c3a2a' : (r() < 0.5 ? leaf : flower);
        if (big) {
          g.fillStyle = flower;
          for (let k = 0; k < 5; k++) {
            const a = k * 1.2566;
            g.beginPath(); g.arc(x + Math.cos(a) * rad * 0.6, y + Math.sin(a) * rad * 0.6, rad * 0.55, 0, 7); g.fill();
          }
          g.fillStyle = '#e9b04a'; g.beginPath(); g.arc(x, y, rad * 0.3, 0, 7); g.fill();
        } else {
          g.beginPath(); g.ellipse(x, y, rad, rad * 0.5, r() * 3, 0, 7); g.fill();
        }
      });
    }
    return tex(c);
  });
}

// Beige ruched drape stripes (pavilion ceiling).
export function drapeTexture() {
  return cached('drape', () => {
    const W = 512, H = 64, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    const grd = g.createLinearGradient(0, 0, W, 0), r = rng(29);
    for (let i = 0; i <= 64; i++) {
      const v = 0.82 + 0.18 * Math.sin(i * 1.7) + (r() - 0.5) * 0.08;
      grd.addColorStop(i / 64, rgbStr(226 * v, 205 * v, 172 * v));
    }
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    return tex(c);
  });
}

// Scalloped valance with a trimmed edge. Returns an alpha-tested texture
// covering exactly `count` scallops across U. style: 'ogee' | 'round'.
export function valanceTexture({ fill = '#f4f2ec', trim = '#111', pipe = null, style = 'ogee', band = 0.08 } = {}) {
  return cached('val' + fill + trim + pipe + style + band, () => {
    const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, W, H);
    const path = new Path2D();
    const top = 0, depth = H * 0.55, base = H * 0.35;
    path.moveTo(0, top); path.lineTo(W, top); path.lineTo(W, base);
    if (style === 'ogee') {
      // Points hang down at the centre of each unit, with reversed curves.
      path.bezierCurveTo(W * 0.82, base, W * 0.68, base + depth * 0.15, W * 0.6, base + depth * 0.55);
      path.quadraticCurveTo(W * 0.55, base + depth * 0.95, W * 0.5, base + depth);
      path.quadraticCurveTo(W * 0.45, base + depth * 0.95, W * 0.4, base + depth * 0.55);
      path.bezierCurveTo(W * 0.32, base + depth * 0.15, W * 0.18, base, 0, base);
    } else {
      path.quadraticCurveTo(W * 0.5, base + depth * 1.3, 0, base);
    }
    path.closePath();
    g.fillStyle = fill; g.fill(path);
    g.save(); g.clip(path);
    g.strokeStyle = trim; g.lineWidth = W * band; g.stroke(path);
    if (pipe) { g.strokeStyle = pipe; g.lineWidth = W * 0.025; g.stroke(path); }
    g.fillStyle = trim; g.fillRect(0, 0, W, H * 0.06);
    g.restore();
    const t = tex(c, { srgb: true });
    t.wrapT = CLAMP;
    return t;
  });
}

// Text label (depth markers, signs).
export function textTexture(text, { w = 512, h = 128, bg = null, fg = '#1a1a1a', font = 'bold 64px Arial', border = null } = {}) {
  return cached('txt' + text + w + h + bg + fg + font + border, () => {
    const c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (border) { g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); }
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = text.split('\n');
    lines.forEach((ln, i) => g.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * parseInt(font.match(/(\d+)px/)[1]) * 1.15));
    return tex(c, { wrap: false });
  });
}

// Tileable normal map for water ripples, built from integer-frequency waves.
export function waterNormalTexture() {
  return cached('waternormal', () => {
    const S = 256, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    const h = new Float32Array(S * S), r = rng(91);
    const waves = [];
    for (let i = 0; i < 24; i++) {
      const fx = Math.round((r() - 0.5) * 14), fy = Math.round((r() - 0.5) * 14);
      if (!fx && !fy) continue;
      waves.push([fx, fy, r() * 6.28, 1 / Math.hypot(fx, fy)]);
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let v = 0;
      for (const [fx, fy, ph, a] of waves) v += a * Math.sin(2 * Math.PI * (fx * x + fy * y) / S + ph);
      h[y * S + x] = v;
    }
    const id = g.createImageData(S, S), d = id.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)];
      const dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
      const nx = -dx * 2.2, ny = -dy * 2.2, nz = 1, l = Math.hypot(nx, ny, nz);
      d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (nz / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    return tex(c, { srgb: false });
  });
}

// Planks for cabana platforms.
export function plankTexture(hex = '#f1efe9') {
  return cached('plank' + hex, () => {
    const S = 256, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = hex; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < S; y += S / 5) g.fillRect(0, y, S, 3);
    return tex(c);
  });
}

// Pillow pattern (small geometric print).
export function pillowTexture(hex = '#d8cbb4', ink = '#7a6a52') {
  return cached('pillow' + hex + ink, () => {
    const S = 128, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = hex; g.fillRect(0, 0, S, S);
    g.strokeStyle = ink; g.lineWidth = 3;
    for (let y = 0; y < S; y += 32) for (let x = 0; x < S; x += 32) {
      g.beginPath(); g.moveTo(x + 16, y + 4); g.lineTo(x + 28, y + 16); g.lineTo(x + 16, y + 28); g.lineTo(x + 4, y + 16); g.closePath(); g.stroke();
    }
    return tex(c);
  });
}

// Pierced brass pattern for Moroccan lanterns (alpha).
export function piercedTexture() {
  return cached('pierced', () => {
    const S = 256, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'destination-out';
    for (let y = 16; y < S; y += 32) for (let x = 16; x < S; x += 32) {
      g.beginPath(); g.ellipse(x, y, 7, 11, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(x + 16, y + 16, 4, 0, 7); g.fill();
    }
    return tex(c, { srgb: false });
  });
}

// Window of a distant building: simple dark grid on wall color.
export function distantFacadeTexture(wall = '#e9e1cf') {
  return cached('distfac' + wall, () => {
    const S = 256, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true }), r = rng(wall.length * 7);
    g.fillStyle = wall; g.fillRect(0, 0, S, S);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = 50 + r() * 40;
      g.fillStyle = rgbStr(v, v + 5, v + 12);
      g.fillRect(x * 64 + 20, y * 64 + 14, 24, 36);
    }
    return tex(c);
  });
}

// Color bands along V (vertical=true) or U. stops: [[t, '#hex'], ...] hard edges.
export function bandTexture(stops, vertical = true) {
  return cached('band' + JSON.stringify(stops) + vertical, () => {
    const L = 512, c = vertical ? canvas(8, L) : canvas(L, 8), g = c.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < stops.length; i++) {
      const t0 = stops[i][0], t1 = i + 1 < stops.length ? stops[i + 1][0] : 1;
      g.fillStyle = stops[i][1];
      if (vertical) g.fillRect(0, t0 * L, 8, (t1 - t0) * L + 1); else g.fillRect(t0 * L, 0, (t1 - t0) * L + 1, 8);
    }
    const t = tex(c);
    if (vertical) t.wrapT = CLAMP; else t.wrapS = CLAMP;
    return t;
  });
}

// Textures drawn with web fonts register here and are redrawn once the font
// arrives, so loading never waits on a font.
const fontRedraws = [];
export function redrawFontTextures() { for (const f of fontRedraws) f(); }

// Monogram artwork for the custom pool floats and cabana pillows.
// kind: 'float' (round, white vinyl) or 'pillow' (square, linen).
export function monogramTexture(initials = ['J', 'C'], { kind = 'float', ink = '#14513d', accent = '#e8a48f', ground = '#f8f6f1' } = {}) {
  return cached('mono' + initials.join() + kind + ink + accent + ground, () => {
    const S = 1024, c = canvas(S), g = c.getContext('2d', { willReadFrequently: true });
    const draw = () => {
    g.fillStyle = ground; g.fillRect(0, 0, S, S);
    if (kind === 'pillow') {
      // linen weave
      const id = g.getImageData(0, 0, S, S), d = id.data, r = rng(44);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4, w = ((x >> 1) % 2 ? 4 : -4) + ((y >> 1) % 2 ? 3 : -3) + (r() - 0.5) * 8;
        d[i] += w; d[i + 1] += w; d[i + 2] += w;
      }
      g.putImageData(id, 0, 0);
      g.strokeStyle = ink; g.lineWidth = 26; g.strokeRect(70, 70, S - 140, S - 140);
      g.lineWidth = 6; g.strokeRect(118, 118, S - 236, S - 236);
    } else {
      // stripes around the rim, plain centre
      for (let i = 0; i < 24; i++) {
        g.fillStyle = i % 2 ? ground : accent;
        g.beginPath(); g.moveTo(S / 2, S / 2);
        g.arc(S / 2, S / 2, S / 2, (i / 24) * Math.PI * 2, ((i + 1) / 24) * Math.PI * 2); g.closePath(); g.fill();
      }
      g.fillStyle = ground; g.beginPath(); g.arc(S / 2, S / 2, S * 0.36, 0, 7); g.fill();
      g.strokeStyle = ink; g.lineWidth = 12; g.beginPath(); g.arc(S / 2, S / 2, S * 0.345, 0, 7); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.arc(S / 2, S / 2, S * 0.315, 0, 7); g.stroke();
    }
    // interlaced initials with a small ampersand
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    const big = kind === 'pillow' ? 380 : 330;
    g.font = `italic 600 ${big}px "Cormorant Garamond", "Playfair Display", Didot, "Bodoni 72", Georgia, "Times New Roman", serif`;
    g.fillText(initials[0], S / 2 - big * 0.42, S / 2 + 10);
    g.fillText(initials[1], S / 2 + big * 0.42, S / 2 + 10);
    g.fillStyle = accent === ground ? ink : (kind === 'pillow' ? ink : accent);
    g.font = `italic 400 ${big * 0.42}px Georgia, "Times New Roman", serif`;
    g.fillText('&', S / 2, S / 2 + big * 0.08);
    // little leaf flourishes under the letters
    g.strokeStyle = ink; g.lineWidth = 6;
    for (const sgn of [-1, 1]) {
      g.beginPath(); g.moveTo(S / 2, S / 2 + big * 0.55);
      g.quadraticCurveTo(S / 2 + sgn * big * 0.4, S / 2 + big * 0.7, S / 2 + sgn * big * 0.75, S / 2 + big * 0.5); g.stroke();
      g.beginPath(); g.ellipse(S / 2 + sgn * big * 0.45, S / 2 + big * 0.62, 18, 8, sgn * 0.5, 0, 7); g.fill();
    }
    };
    draw();
    const t = tex(c, { wrap: false });
    fontRedraws.push(() => { draw(); t.needsUpdate = true; });
    return t;
  });
}

// Wine label: cream paper with a crest and a word.
export function wineLabelTexture(word = 'RESERVE', ground = '#efe7d6', ink = '#3a2a1c') {
  return cached('label' + word + ground, () => {
    const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = ground; g.fillRect(0, 0, W, H);
    g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(150, 30, 212, 196);
    g.fillStyle = ink; g.textAlign = 'center'; g.font = 'bold 30px Georgia, serif'; g.fillText(word, 256, 150);
    g.font = 'italic 22px Georgia, serif'; g.fillText('St. Augustine', 256, 190);
    g.beginPath(); g.arc(256, 85, 22, 0, 7); g.stroke();
    return tex(c, { wrap: false });
  });
}

// ---------------------------------------------------------------- worker prefetch
// The slowest generators, with the arguments the default scene uses, and the
// shape of what each returns (1 = a texture, numbers = plain values).
const HEAVY = [
  ['paverTextures', [], { map: 1, bump: 1, metersPerTile: 1.92 }],
  ['marbleTexture', [], 1],
  ['stuccoTextures', [], { map: 1, bump: 1, metersPerTile: 3 }],
  ['copingTextures', [], { map: 1, bump: 1, metersPerTile: 1.2 }],
  ['waterNormalTexture', [], 1],
  ['coquinaTexture', [], 1],
  ['zelligeTextures', ['#1f8a5e'], { map: 1, roughness: 1, bump: 1, metersPerTile: 1.0 }],
  ['woodTexture', ['#9b6a42'], 1],
  ['woodTexture', ['#4a3a2c'], 1],
  ['terracottaTexture', ['#ad7552'], 1],
  ['gravelTexture', [], 1],
  ['slingTexture', ['#ecb6a4'], 1],
];
const GEN = {
  paverTextures, marbleTexture, stuccoTextures, copingTextures, waterNormalTexture, coquinaTexture,
  zelligeTextures, woodTexture, terracottaTexture, gravelTexture, slingTexture,
};
export { GEN as generators };

// Start drawing the heavy textures in worker threads. Placeholders go into the
// cache at once, so code that asks for them keeps working; each fills in when
// its worker finishes. Resolves when all are ready (or at once if workers are
// not available, in which case textures are drawn on demand as before).
export function prefetchHeavy(fill) {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof document === 'undefined') return Promise.resolve();
  let workers;
  try {
    const n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    workers = Array.from({ length: n }, () => new Worker(new URL('./texworker.js?v=a3ffe510ed', import.meta.url), { type: 'module' }));
  } catch { return Promise.resolve(); }
  const jobs = [];
  HEAVY.forEach(([name, args, shape], i) => {
    peek = {}; GEN[name](...args); const key = peek.key; peek = null;
    if (cache.has(key)) return;
    const holder = shape === 1 ? makeTexture(null, null) : Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, v === 1 ? makeTexture(null, null) : v]));
    cache.set(key, holder);
    jobs.push({ id: i, name, args, key, holder });
  });
  const done = jobs.map((job, i) => new Promise((resolve) => {
    const w = workers[i % workers.length];
    const onMsg = (e) => {
      if (e.data.id !== job.id) return;
      w.removeEventListener('message', onMsg);
      const r = e.data.result;
      if (!r) { cache.delete(job.key); resolve(); return; } // fall back to drawing on demand
      if (r.__tex) fill(job.holder, r);
      else for (const k of Object.keys(r)) if (r[k] && r[k].__tex) fill(job.holder[k], r[k]);
      resolve();
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ id: job.id, name: job.name, args: job.args, aniso: ANISO });
  }));
  return Promise.all(done).then(() => workers.forEach(w => w.terminate()));
}

// Generic cached canvas texture drawn by a callback (signs, rugs, menus).
// fonts: true redraws it once web fonts finish loading.
export function drawnTexture(key, w, h, draw, { srgb = true, wrap = false, fonts = false } = {}) {
  return cached('drawn' + key, () => {
    const c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
    draw(g, w, h);
    const t = tex(c, { srgb, wrap });
    if (fonts) fontRedraws.push(() => { g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; });
    return t;
  });
}
