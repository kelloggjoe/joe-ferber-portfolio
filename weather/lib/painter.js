// Decides which brush strokes to lay. Every stroke is STRIDE floats, ready for the GPU:
// x, y, angle, length, half width, curve, r, g, b, r2, g2, b2, seed, opacity, thickness, dryness

import { lab, rgb, mix, clamp, mulberry32 } from "./scene.js";

export const STRIDE = 16;

// Broken color: nudge a dab around its target in hue while holding its value, and break grays into tints.
const GRAY_TINTS = [[0.018, -0.052], [0.022, 0.05], [-0.034, 0.012], [0.046, 0.008], [-0.012, -0.05]];
export function broken([L, a, b], r, amt = 1) {
  const C = Math.hypot(a, b), h = Math.atan2(b, a);
  const g = r() + r() + r() - 1.5;
  let h2 = h + g * 0.46 * amt, C2 = C * (0.96 + (r() - 0.35) * 0.4 * amt);
  let A = C2 * Math.cos(h2), B = C2 * Math.sin(h2);
  const grayness = clamp(1 - C / 0.09);
  if (r() < 0.3 + 0.4 * grayness) {
    const t = GRAY_TINTS[(r() * GRAY_TINTS.length) | 0], k = (0.14 + r() * 0.3) * amt * (0.45 + grayness * 0.75);
    A += t[0] * k; B += t[1] * k;
  }
  return [clamp(L + (r() + r() - 1) * 0.062 * amt, 0.12, 0.99), A, B];
}

export class Painter {
  constructor(scene, seed = 1) { this.s = scene; this.r = mulberry32(seed); }

  push(out, x, y, ang, len, wid, curve, c1, c2, alpha, thick, dry) {
    const p = rgb(c1), q = rgb(c2);
    out.push(x, y, ang, len, wid, curve, p[0], p[1], p[2], q[0], q[1], q[2], this.r(), alpha, thick, dry);
  }

  // One dab at (x, y). Strokes stop at edges: a sky stroke won't run across a tower.
  dab(out, x, y, size, opacity = 0.92, clip = false) {
    const s = this.s, r = this.r, g = s.at(x, y);
    let len, wid, ang = g.a, thick = 0.5, amt = 1, curve = (r() - 0.5) * 0.5;
    if (g.m === "sky") {
      len = 0.026 + 0.044 * r() * r(); wid = 0.0042 + 0.0048 * r();
      ang += (r() + r() - 1) * 0.95; curve = (r() - 0.5) * 1.5; thick = 0.22 + g.c[0] * 0.22;
      if (g.cloud > 0.35) { len *= 0.72; wid *= 1.2; thick = 0.4 + 0.45 * g.cloud; ang += (r() - 0.5) * 0.9; }
      if (g.rain > 0.16) { len *= 1.25; curve *= 0.3; }
      opacity *= 0.78 + 0.22 * r();
    }
    else if (g.m === "water") { len = (0.022 + 0.05 * g.k) * (0.6 + r() * 0.9); wid = 0.0026 + 0.0042 * g.k; curve *= 0.5; thick = 0.25 + g.c[0] * 0.35; amt = 1.1; opacity *= 0.75 + 0.25 * r(); }
    else if (g.m === "city") { len = 0.021 * (0.6 + r() * 0.8); wid = 0.0024 + 0.002 * r(); if (r() < 0.35) ang = r() * 0.9 - 0.45; else ang += (r() - 0.5) * 0.7; thick = 0.3 + g.c[0] * 0.3; amt = 0.85; opacity *= 0.65 + 0.35 * r(); }
    else { len = 0.014 * (0.7 + r() * 0.6); wid = 0.003; ang += (r() - 0.5) * 0.3; thick = 0.7; amt = 0.6; size = Math.min(size, 1); }
    if (s.portrait) { len *= 1.12; wid *= 1.15; }
    len *= size; wid *= size;
    if (g.m === "water" && size > 1.5) { wid *= 1.3; }
    // Pull in ends that cross onto something else.
    if (size > 5) { len = 0.15; wid = 0.034; thick = 0.12; opacity = 1; }
    if (clip || size < 1.7 || opacity < 0.5) for (const dir of [-1, 1]) for (let i = 0; i < 4; i++) {
      const ex = x + Math.cos(ang) * len * 0.5 * dir, ey = y + Math.sin(ang) * len * 0.5 * dir;
      const e = s.at(clamp(ex, -s.A / 2, s.A / 2), clamp(ey, 0, 0.999));
      if (e.m === g.m && (g.m !== "city" || size > 1.4 || e.id === g.id)) break;
      len *= 0.62; if (len < wid * 2.4) wid = len / 2.4;
    }
    const c = g.c, side = s.at(clamp(x + (r() - 0.5) * 0.02, -s.A / 2, s.A / 2), clamp(y + (r() - 0.5) * 0.01, 0, 0.999));
    let c1 = broken(c, r, amt), c2 = broken(side.m === g.m ? side.c : c, r, amt * 1.2);
    if (g.m === "city" && s.lights > 0.15 && size < 1.2 && r() < 0.24 * s.lights) {
      c1 = lab(r() < 0.8 ? "ffc871" : "fff0c4"); c2 = mix(c1, c, 0.3); len *= 0.34; wid *= 0.75; thick = 0.9; opacity = 0.95;
    }
    if (g.m === "water" && s.whitecaps > 0 && r() < 0.05 * s.whitecaps) { c1 = mix(lab("f4f6f8"), s.p.h, 0.25 + s.night * 0.5); thick = 0.9; }
    this.push(out, x, y, ang, len, wid, curve, c1, c2, clip && size < 2 ? Math.max(opacity, 0.92) : opacity, thick, clip ? 0.15 + 0.5 * r() : 0.35 + 0.65 * r());
  }

  // Cover the canvas once, loosely ordered sky, then city, then water, the way it would be blocked in.
  // Yields strokes in small batches so a frame never waits on a whole pass.
  *pass(size, count, where, opacity) {
    const { A } = this.s, r = this.r, spots = [], cell = Math.sqrt(A / count), nx = Math.ceil(A / cell), ny = Math.ceil(1 / cell);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = ((i + r()) / nx - 0.5) * A, y = (j + r()) / ny;
      if (where && !where(x, y)) continue;
      spots.push([(y > this.s.H ? 2 : y < this.s.H - 0.3 ? 0 : 1) + y * 0.7 + r() * 0.9, x, y]);
    }
    spots.sort((a, b) => a[0] - b[0]);
    let out = [];
    for (const [, x, y] of spots) {
      this.dab(out, x, y, size * (0.7 + r() * 0.6), opacity);
      if (out.length >= 32 * STRIDE) { yield out; out = []; }
    }
    if (out.length) yield out;
  }

  // The whole painting, as steps to run in order so no single frame plans it all.
  // Each step is a function returning batches of strokes.
  stages() {
    const { A, H } = this.s, r = this.r;
    return [
      () => this.pass(9, A * 330),
      () => this.pass(3.6, A * 420),
      () => this.pass(2, A * 1500),
      () => this.pass(1.3, A * 4600),
      () => this.pass(2.4, A * 700, (x, y) => y < H, 0.3),
      () => this.pass(1, A * 2300),
      () => this.pass(0.7, A * 16000, (x, y) => y > 0.69 && y < 0.82 && x > this.s.pier.x0 && this.s.at(x, y).m === "fore"),
      () => this.pass(0.8, A * 3600, (x, y) => y > H - 0.3 * r()),
      () => this.pass(1.1, A * 4500, (x, y) => y > H - 0.32 && y < H && this.s.at(x, y).m === "city", 1),
      () => this.pass(0.72, A * 6500, (x, y) => y > H - 0.32 && y < H + 0.03 && this.s.at(x, y).m === "city"),
      () => [this.accents()],
      () => [this.weather(1)],
    ];
  }

  // Painting over the last picture: one sweep across the canvas, broad strokes leading and fine ones following.
  // Returns spots to dab, in order. `place` one at a time.
  sweep() {
    const { A, H } = this.s, r = this.r, out = [];
    const lay = (lag, size, count, where) => {
      const cell = Math.sqrt(A / count), nx = Math.ceil(A / cell), ny = Math.ceil(1 / cell);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        // Reach a little past the edges so no old paint is left along them.
        const u = clamp(((i + r()) / nx - 0.5) * 1.03 + 0.5), y = clamp(((j + r()) / ny - 0.5) * 1.03 + 0.5, 0, 0.999), x = (u - 0.5) * A;
        if (!where || where(x, y)) out.push([u * 0.72 + y * 0.12 + r() * 0.2 + lag, x, y, size]);
      }
    };
    const city = (x, y) => y > H - 0.32 && y < H && this.s.at(x, y).m === "city";
    // Sky close around the towers and shore, recut so nothing of the last picture shows between strokes.
    const rim = (x, y) => {
      if (y < H - 0.33 || y > H || this.s.at(x, y).m !== "sky") return false;
      if (y > H - 0.02) return true;
      for (const [dx, dy] of [[0.014, 0], [-0.014, 0], [0, 0.014], [0.01, 0.01], [-0.01, 0.01]]) if (this.s.at(clamp(x + dx, -A / 2, A / 2), y + dy).m === "city") return true;
      return false;
    };
    lay(0, 3.6, A * 420);
    lay(0.03, 2.3, A * 1700);
    lay(0.1, 1.5, A * 3000);
    lay(0.2, 1.1, A * 3800);
    lay(0.17, 1.9, A * 9000, city);
    lay(0.22, 1.45, A * 14000, city);
    lay(0.2, 1.2, A * 9000, (x, y) => y > H - 0.005 && y < H + 0.06);
    lay(0.2, 1, A * 9000, rim);
    lay(0.27, 0.65, A * 16000, rim);
    lay(0.3, 0.75, A * 7500, city);
    lay(0.28, 0.75, A * 9000, (x, y) => y > H - 0.012 && y < H + 0.02);
    lay(0.28, 0.75, A * 3000, (x, y) => y > H);
    lay(0.28, 0.7, A * 16000, (x, y) => y > 0.69 && y < 0.82 && x > this.s.pier.x0 && this.s.at(x, y).m === "fore");
    return out.sort((a, b) => a[0] - b[0]);
  }
  place(out, [, x, y, size]) { this.dab(out, x, y, size * (0.75 + this.r() * 0.5), size < 1 ? 1 : 0.92, size < 2); }

  // Rain and snow in the air, as paint.
  weather(share) {
    const s = this.s, r = this.r, out = [], A = s.A;
    if (s.near < 0.03) return out;
    const n = Math.round(share * A * s.near * (s.st.snow ? 2600 : 620));
    for (let i = 0; i < n; i++) this.drop(out);
    return out;
  }
  drop(out) {
    const s = this.s, r = this.r, x = (r() - 0.5) * s.A, y = r(), c = s.at(x, y).c;
    if (s.st.snow) {
      const near = r() ** 5, w = 0.001 + near * 0.0034;
      const col = mix(lab("fbfaff"), s.p.s, 0.2 + s.night * 0.4);
      this.push(out, x, y, r() * 3, w * (2.6 + r()), w, (r() - 0.5), broken(col, r, 0.5), broken(mix(col, c, 0.3), r, 0.5), 0.92, 0.95, 0.2);
    } else {
      const col = mix(mix(c, lab("dfe6f2"), 0.25 + r() * 0.35), s.storm.m, s.night * 0.4);
      this.push(out, x, y, 1.45 + s.lean * 0.9 + (r() - 0.5) * 0.12, 0.05 + r() * 0.06, 0.0011 + r() * 0.0013, 0.06, broken(col, r, 0.5), broken(mix(col, c, 0.5), r, 0.5), 0.75, 0.45, 1);
    }
  }

  afloat() { const { st, near } = this.s; return st.month >= 5 && st.month <= 10 && st.wind < 28 && near < 0.2; }

  // Small things a painter puts in last: antennas, the sun, boats.
  accents() {
    const s = this.s, r = this.r, out = [], H = s.H;
    const line = (x, y0, y1, c, w) => this.push(out, x, (y0 + y1) / 2, 1.57, Math.abs(y1 - y0), w, 0, broken(c, r, 0.5), broken(c, r, 0.7), 0.95, 0.6, 0.3);
    for (const b of s.towers) {
      const c = () => s.towerColor(b, 0, b.h, b.x);
      const mast = (dx, k, w = 0.0011) => line(b.x + dx * b.w, H - b.h - k, H - b.h + 0.006, c(), w);
      if (b.shape === "willis") { mast(-0.26, 0.058); mast(0.26, 0.052); }
      if (b.shape === "hancock") { mast(-0.28, 0.066); mast(0.28, 0.06); }
      if (b.shape === "trump") mast(0.1, 0.045);
      if (b.shape === "chisel" && b.d === 0.4 && b.h > 0.15) mast(0, 0.022);
    }
    if (s.sun && s.sun.clear > 0.12) {
      const { x, y, r: R, low, clear } = s.sun, hot = mix(lab("fff3cf"), lab("ff6a32"), low);
      for (let i = 0; i < 46; i++) {
        const a = r() * 6.28, d = Math.sqrt(r()) * R * 0.8;
        if (s.towerAt(x + Math.cos(a) * d, H - y - Math.sin(a) * d)) continue;
        const c = mix(s.sky(x, (H - y) / H), hot, 0.35 + 0.65 * clear);
        this.push(out, x + Math.cos(a) * d, y + Math.sin(a) * d, (r() - 0.5) * 1.4, 0.014, 0.0042, 0.5, broken(c, r, 0.4), broken(mix(c, lab("ffd08a"), 0.3), r, 0.4), 0.95, 0.95, 0.1);
      }
    }
    if (this.afloat()) for (const b of s.boats) {
      const dark = mix(lab("4a4568"), s.p.b, 0.5), sail = mix(mix(lab("fff6e4"), s.p.h, 0.35), s.p.b, s.night * 0.7), z = b.s;
      for (let i = 0; i < 9; i++) { const k = i / 9; this.push(out, b.x + z * 0.03 + k * z * 0.11, b.y - z * (0.95 - k * 0.85) / 2 - z * 0.1, 1.45, z * (0.95 - k * 0.8), z * 0.04, 0.08, broken(sail, r, 0.7), broken(mix(sail, s.p.u, 0.3), r, 0.7), 0.95, 0.8, 0.2); }
      for (let i = 0; i < 5; i++) { const k = i / 5; this.push(out, b.x - z * 0.01 - k * z * 0.09, b.y - z * (0.7 - k * 0.5) / 2 - z * 0.1, 1.75, z * (0.7 - k * 0.5), z * 0.045, -0.08, broken(mix(sail, s.p.u, 0.35), r, 0.7), broken(sail, r, 0.7), 0.95, 0.8, 0.2); }
      for (let i = 0; i < 4; i++) this.push(out, b.x + z * 0.04 + (r() - 0.5) * z * 0.12, b.y - z * 0.03 + i * z * 0.02, 0, z * (0.5 - i * 0.07), z * 0.036, 0.14, broken(dark, r, 0.7), broken(dark, r, 1), 0.95, 0.7, 0.2);
      for (let i = 0; i < 9; i++) { const k = i / 9; this.push(out, b.x + z * 0.08 + (r() - 0.5) * z * 0.2, b.y + z * (0.12 + k * 0.75), (r() - 0.5) * 0.2, z * (0.45 - k * 0.2), z * 0.03, 0.1, broken(mix(i % 3 ? sail : dark, s.p.w, 0.35 + k * 0.3), r, 0.8), broken(s.p.w, r, 1), 0.9, 0.5, 0.6); }
    }
    // The harbor light.
    const { lx, y: py } = s.pier, lamp = (dx, h0, h1, w, hx) => { const k = (s.foreAt(lx + hx, 0.05)); if (k) line(lx + dx, py - h1, py - h0, k, w); };
    for (let i = 0; i < 4; i++) lamp(-0.0058 + i * 0.0038 + (r() - 0.5) * 0.001, 0.024, 0.07 - r() * 0.005, 0.0022, i < 2 ? -0.004 : 0.006);
    const roof = s.foreAt(lx, 0.088);
    if (roof) for (const [h, l] of [[0.075, 0.014], [0.08, 0.01], [0.084, 0.006]]) this.push(out, lx + (r() - 0.5) * 0.002, py - h, (r() - 0.5) * 0.35, l, 0.0024, -0.1, broken(roof, r, 0.5), broken(roof, r, 0.8), 0.95, 0.7, 0.2);
    return out;
  }

  // A few more dabs on a finished canvas, mostly on the water. `busy` shifts effort to the sky when storms move.
  touch(n, busy = 0) {
    const s = this.s, r = this.r, out = [];
    for (let i = 0; i < n; i++) {
      const k = r(), x = (r() - 0.5) * s.A;
      if (s.near > 0.03 && r() < s.near * (s.st.snow ? 0.5 : 0.3)) { this.drop(out); continue; }
      const sky = 0.3 + busy * 0.45, water = sky + (1 - sky) * 0.62;
      if (k < sky) this.dab(out, x, r() ** 0.8 * s.H, busy && r() < 0.4 ? 1.6 : 1 + r() * 0.3);
      else if (k < water) {
        const y = s.H + r() * (1 - s.H);
        if (!this.afloat() || !s.boats.some((b) => Math.abs(x - b.x) < b.s * 0.3 && y > b.y - b.s * 1.1 && y < b.y + b.s * 0.1)) this.dab(out, x, y, 0.75 + r() * 0.4);
      }
      else for (let t = 0; t < 8; t++) {
        const cx = (r() - 0.5) * s.A, cy = r() < 0.12 ? s.pier.y - r() * 0.11 : s.H - r() ** 1.5 * 0.3, m = s.at(cx, cy).m;
        if (m === "city" || m === "fore") { this.dab(out, cx, cy, 0.72); break; }
      }
    }
    return out;
  }
}
