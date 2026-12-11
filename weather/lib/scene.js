// The motif: downtown Chicago from Lake Michigan, facing west. Answers "what color is this spot, and
// which way would the brush go?" for any point, given the weather. No drawing happens here.
//
// Coordinates: x runs -A/2..A/2 (A is width over height), y runs 0 at the top to 1 at the bottom.
// Colors are OKLab triples.

import { samplePolar, overhead, ringKm, NDIST } from "./radar.js";

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- color ----
export function lab(hex) {
  const n = parseInt(hex, 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function rgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}

// ---- noise ----
function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
  return s / n;
}

// ---- sun ----
export function sunPosition(date, lat = 41.884, lon = -87.585) {
  const rad = Math.PI / 180, d = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 864e5;
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 3.6e-7 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
  const ha = ((280.46061837 + 360.98564736629 * d + lon) * rad) - ra, p = lat * rad;
  const el = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(p) - Math.tan(dec) * Math.cos(p));
  return { el: el / rad, az: ((az / rad + 180) % 360 + 360) % 360 };
}

// ---- palettes: z zenith, m mid sky, h horizon, b building shade, l building light, w water, s cloud light, u cloud shade
const P = (el, str) => ({ el, c: Object.fromEntries("zmhblwsu".split("").map((k, i) => [k, lab(str.split(" ")[i])])) });
const DAY = P(38, "5590d8 93bfe8 e9ecd9 7688bd eadcc6 4f93ad fffaee b3bbd8");
const NIGHT = P(-14, "14204f 26376f 4f5c92 1a2552 2c386c 1a3058 59648f 26325f");
const EVENING = [NIGHT,
  P(-7, "2c4188 5f62a6 d08a8a 2b3369 4c4a84 30457f b08cac 434e8d"),
  P(-2, "4c69ac b48fb0 f59a5c 43487f 6f5a8c 5a6ea2 f7aa86 7672a8"),
  P(3, "688fc6 e3ada2 fec06a 5a5d99 a67c94 7f90b8 ffd29e 958cba"),
  P(12, "6a9bd4 b9cde4 fae0ac 6672aa bfa8ac 6f9cba fff0d4 a6a9ca"), DAY];
const MORNING = [NIGHT,
  P(-7, "33508f 5f74ae a394b8 35437a 515a90 3a5688 8f8fb8 4a5a92"),
  P(-2, "5878b8 a9a6cc efb4b0 5c659b 957fa8 748ebc f6c8be 8a8cba"),
  P(3, "78a2da c8c0da f8c8b2 7f7cb4 f6b488 80a4c8 ffdcc2 a3a3ca"),
  P(12, "6a9edc b2cfea f5decb 7482bd f3c795 68a2c0 fff2de adb3d2"), DAY];
const GRAY = P(0, "8794ae b0b8c4 dad5c6 6c7799 98a0b2 869caa dedcd6 828ba4").c;
const STORM = P(0, "3b4868 526079 bdb491 37426b 5a6488 43616f 77839a 333e60").c;

function palette(el, evening) {
  const K = evening ? EVENING : MORNING;
  let i = 0;
  while (i < K.length - 2 && el > K[i + 1].el) i++;
  const t = smooth(K[i].el, K[i + 1].el, el), out = {};
  for (const k of "zmhblwsu") {
    const c = mix(K[i].c[k], K[i + 1].c[k], t), q = "zmwbu".includes(k) ? 0.72 : 0.84;
    out[k] = [c[0], c[1] * q, c[2] * q];
  }
  return out;
}

// ---- skyline: [position, width m, height m, depth 0 near..1 far, tint, shape], south (left) to north (right)
const TOWERS = [
  [-0.93, 34, 221, 0.2, "blue", ""], [-0.85, 45, 273, 0.3, "blue", ""], [-0.76, 40, 190, 0.35, "", ""], [-0.67, 46, 165, 0.4, "", ""],
  [-0.56, 50, 150, 0.3, "warm", ""], [-0.47, 60, 183, 0.5, "red", ""], [-0.4, 46, 293, 0.75, "warm", "crown"],
  [-0.3, 76, 442, 0.7, "dark", "willis"], [-0.2, 48, 307, 0.6, "", "spire"], [-0.145, 44, 250, 0.35, "blue", ""], [-0.11, 60, 259, 0.6, "pale", "flare"],
  [-0.05, 50, 177, 0.35, "pale", "wedge"], [0.0, 44, 303, 0.4, "blue", "chisel"], [0.045, 50, 183, 0.35, "", ""], [0.1, 56, 346, 0.3, "pale", ""],
  [0.155, 42, 262, 0.2, "blue", ""], [0.215, 40, 290, 0.2, "blue", ""], [0.24, 34, 363, 0.25, "blue", ""], [0.265, 30, 240, 0.2, "blue", ""],
  [0.335, 50, 357, 0.55, "blue", "trump"], [0.395, 44, 191, 0.4, "warm", "spire"], [0.45, 42, 141, 0.4, "warm", "chisel"],
  [0.515, 46, 197, 0, "dark", ""], [0.59, 44, 170, 0.3, "", ""], [0.65, 40, 221, 0.45, "", ""], [0.7, 46, 257, 0.5, "warm", "chisel"],
  [0.755, 52, 262, 0.35, "pale", ""], [0.82, 74, 344, 0.3, "dark", "hancock"], [0.89, 50, 265, 0.45, "warm", "crown"], [0.95, 38, 205, 0.4, "", "wedge"],
  [1.02, 44, 120, 0.4, "", ""], [1.1, 50, 95, 0.5, "", ""],
];
const TINT = { "": [0, 0, 0], dark: [-0.07, 0.004, -0.012], pale: [0.06, 0.006, 0.02], blue: [0.02, -0.012, -0.022], red: [-0.01, 0.05, 0.03], warm: [0.02, 0.016, 0.03] };
const M = 0.00062; // painting heights per meter

export class Scene {
  constructor(aspect, seed = 7) {
    this.A = aspect;
    this.portrait = aspect < 1.1;
    this.H = this.portrait ? 0.66 : 0.655;
    this.half = Math.min(aspect * 0.31 + 0.17, aspect * 0.52); // keeps Willis and Hancock both in frame on a tall phone
    this.fov = this.portrait ? 86 : 112;
    const r = mulberry32(seed), list = [];
    const ms = M * (this.portrait ? Math.min(0.92, 0.6 + aspect * 0.4) : 1.03);
    for (const [sx, w, h, d, tint, shape] of TOWERS) list.push({ x: sx * this.half, w: (w * ms * 1.12) / 2, h: h * ms, d, tint, shape });
    const keys = Object.keys(TINT);
    for (let i = 0; i < 74; i++) {
      const sx = -1.35 + (i / 73) * 2.75 + (r() - 0.5) * 0.06, edge = smooth(1.45, 0.5, Math.abs(sx));
      list.push({ x: sx * this.half, w: ((28 + r() * 46) * ms) / 2, h: (22 + r() * 120 * edge + 16 * edge) * ms, d: 0.1 + r() * 0.9, tint: keys[(r() * 6) | 0], shape: "" });
    }
    list.sort((a, b) => a.d - b.d);
    this.towers = list;
    const bx = this.A * (this.portrait ? 0.2 : 0.25);
    this.pier = { y: 0.815, x0: bx - Math.min(0.17, this.A * 0.2), x1: this.A / 2 + 0.1, lx: bx };
    this.boats = [{ x: -this.A * 0.27, y: 0.765, s: 0.042 }, { x: -this.A * 0.09, y: 0.725, s: 0.024 }, { x: -this.A * 0.35, y: 0.87, s: 0.062 }];
    this.set({});
  }

  // w: normalized weather. radar: polar grid or null.
  set(w) {
    const st = this.st = { el: 30, az: 180, cloud: 0.3, fog: 0, tempF: 50, wind: 8, windDir: 270, snow: false, month: 6, radar: null, drift: 0, ...w };
    const evening = st.az > 180;
    const base = palette(st.el, evening), day = smooth(-12, 8, st.el);
    this.day = day; this.night = 1 - day; this.evening = evening;
    this.near = st.radar ? clamp(overhead(st.radar) * (st.snow ? 2.1 : 1.25)) : 0;
    const gray = clamp(smooth(0.45, 1, st.cloud) * 0.8 + this.near * 0.4), storm = st.snow ? 0 : this.near;
    const dim = (c) => [c[0] * lerp(0.42, 1, day), c[1] * lerp(0.7, 1, day), c[2] * lerp(0.7, 1, day) - (1 - day) * 0.04];
    this.storm = {}; this.p = {};
    const fogC = mix(dim(lab("cfcbd4")), base.h, 0.28);
    for (const k of "zmhblwsu") {
      this.storm[k] = mix(dim(STORM[k]), base[k], 0.16);
      let c = mix(base[k], dim(GRAY[k]), gray * ("hs".includes(k) ? 0.62 : 0.85));
      c = mix(c, this.storm[k], storm * 0.5);
      this.p[k] = mix(c, fogC, st.fog * ("bl".includes(k) ? 0.55 : 0.75));
    }
    this.fogC = fogC;
    this.snowCloud = mix(dim(lab("8790aa")), this.p.u, 0.4);
    this.lights = smooth(2, -5, st.el) * (1 - st.fog * 0.4) + (1 - smooth(2, -5, st.el)) * this.near * 0.2;
    this.curtainC = st.snow ? mix(dim(lab("b4bbd0")), this.p.m, 0.2) : mix(dim(lab("56648c")), this.p.u, 0.2);
    const sx = (((st.az - 270 + 540) % 360) - 180) / this.fov * this.A;
    const clear = clamp(1 - smooth(0.6, 0.97, st.cloud)) * (1 - this.near);
    this.sun = st.el > -1.5 && Math.abs(sx) < this.A / 2 + 0.05 && st.el < 13
      ? { x: sx, y: this.H - 0.035 - (clamp(st.el + 1, 0, 30) / 30) * this.H * 0.85, r: 0.026, clear: Math.max(clear, 0), low: 1 - smooth(4, 20, st.el) } : null;
    this.ice = smooth(26, 8, st.tempF);
    this.whitecaps = smooth(12, 30, st.wind);
    this.lean = clamp((st.wind / 30) * -Math.sin((st.windDir - 0) * Math.PI / 180 - Math.PI / 2), -0.5, 0.5) || 0.15;
    this.buildRain();
  }

  // How far away the sky is at a height t (0 at the horizon, 1 overhead), and back.
  km(t) { return 1 + 149 * (1 - t) ** 2.2; }
  tOf(km) { return 1 - clamp((km - 1) / 149) ** (1 / 2.2); }
  bearing(x) { return 270 + (x / this.A) * this.fov; }

  // Radar, seen from the side: `base` is cloud underside at that distance, `curtain` is rain falling below it.
  buildRain() {
    const NX = this.NX = 64, NT = this.NT = 44;
    this.base = new Float32Array(NX * NT); this.curtain = new Float32Array(NX * NT); this.anyRain = 0;
    this.rainShare = 0;
    const g = this.st.radar, gain = this.st.snow ? 1.7 : 1.25;
    if (!g) return;
    for (let i = 0; i < NX; i++) {
      const x = ((i / (NX - 1)) - 0.5) * this.A, b = this.bearing(x);
      for (let j = 0; j < NT; j++) {
        const t = j / (NT - 1), km = this.km(t);
        let wide = 0;
        for (const [db, f] of [[0, 1], [-4, 0.9], [4, 0.9], [0, 0.82], [0, 1.2]]) wide += samplePolar(g, b + db, km * f + (f < 1 ? 1 : 0));
        this.base[j * NX + i] = clamp((wide / 5) * 1.2 * gain);
        let cur = 0;
        for (let d = 0; d < NDIST; d++) {
          const k = ringKm(d), tb = this.tOf(k) * 0.94 + 0.05 + (fbm(x * 9, k * 0.2, 2) - 0.5) * 0.1;
          if (t > tb) continue;
          const lean = this.lean * (tb - t) * 22;
          const p = samplePolar(g, b + lean, k) * lerp(1, 0.62, k / 150) * smooth(tb, tb - 0.09, t);
          if (p > cur) cur = p;
        }
        cur = clamp(cur * gain);
        this.curtain[j * NX + i] = cur;
        this.rainShare += (cur * 3.2) / (NX * NT);
        if (cur > this.anyRain) this.anyRain = cur;
      }
    }
  }
  grid(a, x, t) {
    if (!this.anyRain) return 0;
    const u = clamp(x / this.A + 0.5) * (this.NX - 1.001), v = clamp(t) * (this.NT - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, n = this.NX;
    return lerp(lerp(a[j * n + i], a[j * n + i + 1], f), lerp(a[(j + 1) * n + i], a[(j + 1) * n + i + 1], f), g);
  }

  sky(x, t) {
    const p = this.p, st = this.st;
    this.cover = 0;
    const n2 = fbm(x * 2.3 + 3, t * 3.1 + st.drift * 0.4, 3);
    const tt = clamp(t + (n2 - 0.5) * 0.22);
    let c = tt < 0.42 ? mix(p.h, p.m, smooth(0, 0.42, tt)) : mix(p.m, p.z, smooth(0.36, 1, tt));
    // Clouds flatten toward the horizon and slide with the wind.
    const s = 1 / (0.28 + t * 0.95), nx = x * 1.5 * s + st.drift + 40, ny = 3.1 * s + 3;
    const n = fbm(nx, ny, 5), below = fbm(nx + 0.12, ny + 0.22, 4);
    const th = 0.74 - 0.5 * st.cloud;
    const cover = smooth(th - 0.04, th + 0.13, n) * lerp(0.35, 1, smooth(0.02, 0.2, t)) * (st.cloud > 0.04 ? 1 : 0.25);
    const lit = clamp(0.55 + (n - below) * 4.2 + (t - 0.5) * 0.15 - (st.cloud - 0.5) * 0.25);
    this.cover = cover * lit;
    c = mix(c, mix(p.u, p.s, lit), cover * lerp(0.92, 0.55, st.cloud));
    if (this.sun) {
      const d = Math.hypot(x - this.sun.x, (this.H * (1 - t) - this.sun.y) * 1.3);
      const g = Math.exp(-d / 0.2) * lerp(0.25, 0.8, this.sun.clear) * (1 - st.fog * 0.3);
      c = mix(c, lab(this.sun.low > 0.5 ? "ffae57" : "fff0c0"), g * 0.8);
      if (Math.hypot(x - this.sun.x, this.H * (1 - t) - this.sun.y) < this.sun.r * 0.75) c = mix(c, mix(lab("fff3cf"), lab("ff6a32"), this.sun.low), 0.3 + 0.6 * this.sun.clear);
    }
    if (this.night > 0.5) c = mix(c, lab("c98f5a"), 0.2 * this.night * Math.exp(-t * 7));
    if (this.anyRain) {
      const wob = (fbm(x * 5, t * 7 + 5, 4) - 0.5) * 0.13;
      const b = this.grid(this.base, x + wob, t + wob), cu = this.grid(this.curtain, x + wob, t);
      const cloud = st.snow ? this.snowCloud : mix(this.storm.z, this.storm.m, clamp(fbm(x * 6, t * 9, 3) * 1.6 - 0.3));
      // Rain falls in shafts with lighter gaps between them, palest near the horizon.
      const shaft = smooth(0.22, 0.75, fbm((x + (1 - t) * this.lean * 0.3) * 13, 3 + t * 0.8, 3));
      c = mix(c, mix(this.curtainC, p.h, 0.34 * (1 - smooth(0, 0.2, t)) * (1 - this.night)), clamp(cu * 1.5) * lerp(0.34, 0.9, shaft));
      // The anvil spreads out pale above the dark base.
      const anvil = clamp(this.grid(this.curtain, x + wob * 2, t - 0.16 - wob) * 1.3) * (1 - b);
      c = mix(c, mix(p.u, st.snow ? this.snowCloud : this.storm.m, 0.4), anvil * 0.85);
      c = mix(c, cloud, smooth(0.02, 0.85, b) * lerp(0.7, 0.97, fbm(x * 11, t * 13 + 2, 3)));
      this.cover *= 1 - Math.max(b, cu);
    }
    if (st.fog) c = mix(c, this.fogC, st.fog * lerp(0.75, 0.3, t));
    return c;
  }

  // Which tower covers (x, height z above the horizon)?
  towerAt(x, z) {
    for (const b of this.towers) {
      if (z > b.h) continue;
      const q = (x - b.x) / b.w, a = Math.abs(q), f = z / b.h;
      if (a > 1) continue;
      let lim = 1;
      if (b.shape === "willis") lim = f > 0.82 ? 0.46 : f > 0.6 ? 0.76 : 1;
      else if (b.shape === "hancock") lim = 1 - 0.42 * f;
      else if (b.shape === "trump") lim = f > 0.9 ? 0.45 : f > 0.6 ? 0.72 : 1;
      else if (b.shape === "chisel" || b.shape === "spire") lim = f > 0.84 ? (1 - f) / 0.16 : 1;
      else if (b.shape === "crown") lim = f > 0.88 ? 0.6 : 1;
      else if (b.shape === "flare") lim = 1 - 0.3 * smooth(0, 0.7, f);
      else if (b.shape === "wedge") { if (f > 0.78 + 0.22 * (q + 1) / 2) continue; }
      if (a <= lim) return { b, q };
    }
    return null;
  }
  towerColor(b, q, z, x) {
    const p = this.p, st = this.st;
    const left = this.evening ? 0.05 : 0.75; // morning sun comes from the southeast, over the viewer's left shoulder
    const lit = clamp((this.evening ? 0.12 : 0.2) + (q < 0.1 ? left : 0) * 0.62 - (st.cloud > 0.7 ? 0.25 : 0)) * this.day;
    let c = mix(mix(p.b, p.l, lit), this.storm.b, st.snow ? 0 : clamp(this.rainShare) * 0.6), t = TINT[b.tint];
    const dm = lerp(0.35, 1, this.day) * 0.5;
    c = [c[0] + t[0] * dm, c[1] + t[1] * dm, c[2] + t[2] * dm];
    const n = fbm(x * 60, z * 45, 2) - 0.5;
    c = [c[0] + n * 0.07, c[1] + n * 0.02, c[2] - n * 0.02];
    const haze = clamp(0.06 + b.d * 0.28 + smooth(0.12, 0, z) * 0.26 + st.fog * 0.34 + this.near * 0.42);
    const back = this.sky(x, clamp(z / this.H) * 0.6);
    c = mix(c, back, haze);
    if (this.sun && this.evening) c = mix(c, lab("ff9a55"), 0.35 * Math.exp(-Math.hypot(x - this.sun.x, (this.H - z - this.sun.y)) / 0.07) * this.sun.clear);
    return c;
  }

  // Foreground breakwater and harbor lighthouse. h is height above the waterline.
  foreAt(x, h) {
    const { x0, x1, lx } = this.pier, d = x - lx, snow = (this.st.snow && this.near > 0.02) || this.ice > 0.4;
    const dk = (hex) => { let c = lab(hex); c = mix([c[0] * lerp(0.4, 1, this.day), c[1], c[2]], this.p.b, 0.2 + this.night * 0.45); return mix(c, mix(this.fogC, this.p.h, 0.4), 0.14 + this.st.fog * 0.35 + this.near * 0.12); };
    if (h >= 0 && h < 0.014 && x > x0 + h && x < x1) return dk(snow && h > 0.006 ? "eef0f4" : h > 0.009 ? "8f86a0" : "5a5478");
    const a = Math.abs(d);
    if (h < 0.078 && a < 0.0115 - h * 0.04) return dk(h > 0.068 ? "8d4a52" : d < 0.001 ? "efe4d8" : "8f97bd");
    if (h >= 0.078 && h < 0.089 && a < (0.089 - h) * 1.0) return dk("a8564c");
    if (h < 0.029 && a < 0.027) return h > 0.021 ? (a < 0.027 - (h - 0.021) * 1.2 ? dk(snow ? "f2f2f6" : "b5523f") : null) : dk(d < 0.004 ? "efe2d2" : "a9aecb");
    return null;
  }

  // Everything at a point: { c: color, m: material, a: brush angle, k: stroke scale }
  at(x, y) {
    const H = this.H, st = this.st;
    const f = this.pier.y - y;
    if (f >= 0 && f < 0.12) { const c = this.foreAt(x, f); if (c) return { c, m: "fore", a: f < 0.014 ? 0 : 1.57, k: 1 }; }
    if (y < H) {
      const z = H - y, hit = this.towerAt(x, z);
      if (hit) return { c: this.towerColor(hit.b, hit.q, z, x), m: "city", a: 1.57, k: 1, id: hit.b };
      const t = z / H;
      const cu = this.anyRain ? this.grid(this.curtain, x, t) : 0, bs = this.anyRain ? this.grid(this.base, x, t) : 0;
      let a = (fbm(x * 1.9 + 11, t * 2.6 + 4, 2) - 0.5) * 2 * lerp(0.2, 1, smooth(0, 0.5, t)) - 0.15;
      if (cu > 0.16 && bs < cu * 0.8) a = 1.5 + this.lean * 0.9;
      const c = this.sky(x, t);
      return { c, m: "sky", a, k: 1, cloud: this.cover, rain: cu };
    }
    const w = (y - H) / (1 - H);
    let c = this.sky(clamp(x + (hash((x * 900) | 0, (y * 900) | 0) - 0.5) * 0.05, -this.A / 2, this.A / 2), 0.03 + w * 0.8);
    c = mix(c, this.p.w, 0.36 + 0.26 * w);
    const rip = fbm(x * 5 / (0.35 + w), (y - H) * 60 / (0.25 + w), 3) - 0.5;
    c = [c[0] - 0.02 - w * 0.035 + rip * 0.2 * lerp(1, 0.55, this.night), c[1] - 0.008 - rip * 0.02, c[2] - 0.004 + rip * 0.015];
    // Broken reflection of the towers.
    const wob = (fbm(x * 8, y * 70, 2) - 0.5) * 0.035 * (0.3 + w);
    const hit = this.towerAt(x + wob, (y - H) * 1.25);
    if (hit) c = mix(c, this.towerColor(hit.b, hit.q, (y - H) * 1.25, x), 0.52 * (1 - w * 0.6) * clamp(0.65 + rip * 2));
    const fr = y - this.pier.y;
    if (fr > 0 && fr < 0.13) { const fc = this.foreAt(x + wob * 0.8, fr * 0.85); if (fc) c = mix(c, fc, 0.55 * clamp(0.6 + rip * 2.4)); }
    if (this.sun) {
      const dx = Math.abs(x - this.sun.x + (fbm(x * 4, y * 34, 3) - 0.5) * 0.12), wd = 0.014 + w * 0.045;
      c = mix(c, lab(this.sun.low > 0.5 ? "ff9c4f" : "fff2cc"), 0.8 * Math.exp(-((dx / wd) ** 2)) * this.sun.clear * smooth(0.42, 0.58, fbm(x * 12, y * 90, 2)));
    }
    if (this.lights > 0.3) {
      const col = hash(Math.floor(x * 70), 5);
      if (col > 0.62) c = mix(c, lab(col > 0.93 ? "ff8f6a" : "ffc06a"), 0.6 * this.lights * Math.exp(-w * 2.6) * smooth(0.5, 0.62, fbm(x * 20, y * 110, 2)));
    }
    if (this.ice > 0.02) {
      const e = fbm(x * 5.2 / (0.4 + w), 9 + (y - H) * 40 / (0.3 + w), 4), k = smooth(0.62 - this.ice * 0.16, 0.66 - this.ice * 0.14, e);
      c = mix(c, mix(mix(lab("f1f2f6"), lab("b9c6e4"), smooth(0.4, 0.6, fbm(x * 30, y * 80, 2))), this.p.h, 0.2 + this.night * 0.6), k * 0.85);
    }
    if (st.fog) c = mix(c, this.fogC, st.fog * 0.5 * (1 - w));
    return { c, m: "water", a: (hash((x * 777) | 0, (y * 777) | 0) - 0.5) * 0.28, k: w };
  }
}

// Open-Meteo's `current` block to scene weather.
export function fromForecast(cur, date = new Date()) {
  const sun = sunPosition(date), code = cur?.weather_code ?? 0;
  const vis = cur?.visibility ?? 20000;
  const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "numeric" }).format(date));
  return {
    el: sun.el, az: sun.az, month,
    cloud: clamp((cur?.cloud_cover ?? 35) / 100),
    fog: Math.max(code === 45 || code === 48 ? 0.75 : 0, smooth(5000, 400, vis) * 0.9),
    tempF: cur?.temperature_2m ?? 50, wind: cur?.wind_speed_10m ?? 8, windDir: cur?.wind_direction_10m ?? 270,
    snow: (cur?.temperature_2m ?? 50) <= 34 || [71, 73, 75, 77, 85, 86].includes(code),
    code, precip: cur?.precipitation ?? 0,
  };
}
