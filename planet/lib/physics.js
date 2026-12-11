// The physics. No DOM and no WebGL, so the tests can run it.
// Units: the planet's radius, mass and gravity are all 1. A speed of 1 is a low circular orbit.
export const R_KM = 6371, KMS = 7.905, M_KG = 5.972e24;
export const BINDING = 2.24e32; // joules to pull an Earth apart against its own gravity
export const ESCAPE = Math.SQRT2;
export const DENSITY = { rock: 3000, ice: 1000, moon: 3340, planet: 3930 };

export const massKg = (km, rho) => rho * Math.PI / 6 * (km * 1e3) ** 3;
export const energyJ = (km, rho, kms) => .5 * massKg(km, rho) * (kms * 1e3) ** 2;
// Energy holding a uniform ball together, 3/5 G m² / r.
export const bindingJ = (km, rho) => .6 * 6.674e-11 * massKg(km, rho) ** 2 / (km * 500);

// Final crater width in km for a 45° hit on an Earth-like planet (Collins, Melosh and Marcus 2005).
export function craterKm(km, rho, kms) {
  const t = 1.161 * Math.cbrt(rho / 2700) * (km * 1e3) ** .78 * (kms * 1e3) ** .44 * 9.81 ** -.22 * Math.cbrt(Math.SQRT1_2) / 1e3;
  return t < 2.56 ? 1.25 * t : 1.17 * t ** 1.13 / 3.2 ** .13;
}
// Angular radius of that crater on the globe. A huge one melts a face of the planet but can't wrap it.
export const craterAngle = km => 1.1 * Math.tanh(km / 2 / R_KM / 1.1);

// Pull of the planet (mass m, solid out to radius R) and any moons, written into out.
export function pull(x, y, z, m, moons, skip, out) {
  const r2 = Math.max(x * x + y * y + z * z, .05), k = -m / (r2 * Math.sqrt(r2));
  out[0] = x * k; out[1] = y * k; out[2] = z * k;
  for (let i = 0; i < moons.length; i++) {
    const b = moons[i]; if (b === skip) continue;
    const dx = b.p[0] - x, dy = b.p[1] - y, dz = b.p[2] - z, d2 = dx * dx + dy * dy + dz * dz + b.r * b.r * .25, g = b.m / (d2 * Math.sqrt(d2));
    out[0] += dx * g; out[1] += dy * g; out[2] += dz * g;
  }
  return out;
}

const A = [0, 0, 0];
// One leapfrog step. It keeps orbits closed instead of letting them spiral.
export function step(b, dt, m, moons) {
  const { p, v } = b;
  pull(p[0], p[1], p[2], m, moons, b, A);
  v[0] += A[0] * dt / 2; v[1] += A[1] * dt / 2; v[2] += A[2] * dt / 2;
  p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
  pull(p[0], p[1], p[2], m, moons, b, A);
  v[0] += A[0] * dt / 2; v[1] += A[1] * dt / 2; v[2] += A[2] * dt / 2;
}
export const orbitEnergy = (p, v, m = 1) => .5 * (v[0] ** 2 + v[1] ** 2 + v[2] ** 2) - m / Math.hypot(...p);

// Where a body thrown from p at v goes. Returns points plus how it ends: "hit", "escape" or "orbit".
export function predict(p, v, m, moons, hitR = 1, T = 14, dt = .02, every = 3) {
  const b = { p: [...p], v: [...v] }, pts = [[...p]];
  for (let i = 1; i * dt < T; i++) {
    step(b, dt, m, moons);
    const r = Math.hypot(...b.p);
    if (i % every === 0 || r < hitR) pts.push([...b.p]);
    if (r < hitR) return { pts, end: "hit", t: i * dt };
    if (r > 9) break;
  }
  return { pts, end: orbitEnergy(b.p, b.v, m) > 0 ? "escape" : "orbit" };
}

// Launch velocity from p at this speed that lands on target (a function of flight time, so a spinning planet can be led).
export function aim(p, target, speed, m = 1, hitR = 1) {
  let aimAt = target(0), v;
  for (let k = 0; k < 8; k++) {
    const d = aimAt.map((a, i) => a - p[i]), l = Math.hypot(...d);
    v = d.map(x => x / l * speed);
    const b = { p: [...p], v: [...v] }; let t = 0, hit = false;
    while (t < 12) { step(b, .005, m, []); t += .005; if (Math.hypot(...b.p) < hitR) { hit = true; break; } }
    const want = target(t), err = want.map((w, i) => w - b.p[i]);
    if (!hit) { aimAt = aimAt.map(a => a * .8); continue; }
    if (Math.hypot(...err) < .01) break;
    aimAt = aimAt.map((a, i) => a + err[i] * .8);
  }
  return v;
}

// A planet in pieces: every chunk pulls on every other, and they jostle and lose speed when they touch.
export class Rubble {
  constructor(n, rand = Math.random) {
    const pts = [], c = Math.cbrt(4.19 / n) * .98, k = Math.ceil(1 / c) + 1;
    for (let x = -k; x <= k; x++) for (let y = -k; y <= k; y++) for (let z = -k; z <= k; z++) {
      const p = [x, y, z].map(a => (a + (rand() - .5) * .5) * c);
      if (Math.hypot(...p) < 1) pts.push(p);
    }
    const N = this.n = pts.length;
    this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.a = new Float32Array(N * 3);
    this.r = new Float32Array(N); this.m = new Float32Array(N); this.depth = new Float32Array(N);
    let tot = 0;
    for (let i = 0; i < N; i++) {
      this.p.set(pts[i], i * 3); this.depth[i] = 1 - Math.hypot(...pts[i]);
      const s = .5 + rand() ** 1.7 * 1.0; this.r[i] = c * .5 * s; this.m[i] = s ** 3; tot += this.m[i];
    }
    for (let i = 0; i < N; i++) this.m[i] /= tot;
    this.core = { m: 0, r: 0 }; // what has come back together
  }
  // Shock from the point hit: fastest there, with the far side pushed out least.
  blast(dir, push, rand = Math.random) {
    for (let i = 0; i < this.n; i++) {
      const j = i * 3, x = this.p[j], y = this.p[j + 1], z = this.p[j + 2];
      const d = Math.hypot(x - dir[0], y - dir[1], z - dir[2]) + .15, r = Math.hypot(x, y, z) + 1e-4;
      const s = push * (.35 + .75 * r) * (.62 + .5 / (d + .35)) * (.8 + .4 * rand());
      const q = [x / r * .75 + (x - dir[0] * .6) / (d + .4) * .4, y / r * .75 + (y - dir[1] * .6) / (d + .4) * .4, z / r * .75 + (z - dir[2] * .6) / (d + .4) * .4];
      for (let k = 0; k < 3; k++) this.v[j + k] = q[k] * s + (rand() - .5) * .16;
    }
    this.centre();
  }
  // Keep the bound mass at the origin, so what reassembles does it in view.
  centre(k = 1) {
    for (const f of [this.v, this.p]) {
      let M = 0; const s = [0, 0, 0];
      for (let i = 0; i < this.n; i++) if (this.m[i] && Math.hypot(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]) < 4) { M += this.m[i]; for (let k = 0; k < 3; k++) s[k] += f[i * 3 + k] * this.m[i]; }
      if (M) for (let i = 0; i < this.n; i++) for (let j = 0; j < 3; j++) f[i * 3 + j] -= s[j] / M * k;
    }
  }
  step(dt, gather) {
    const { n, p, v, a, r, m, core } = this; a.fill(0);
    // The middle of the swarm is where the new planet starts.
    this.centre(Math.min(1, dt * 4));
    if (gather && !core.m) for (let i = 0; i < n; i++) if (m[i] && Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) < .35) { core.m += m[i]; m[i] = 0; }
    for (let i = 0; i < n; i++) {
      if (!m[i]) continue;
      const I = i * 3, x = p[I], y = p[I + 1], z = p[I + 2];
      let ax = 0, ay = 0, az = 0;
      for (let j = i + 1; j < n; j++) {
        if (!m[j]) continue;
        const J = j * 3, dx = p[J] - x, dy = p[J + 1] - y, dz = p[J + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
        const s2 = d2 + .006, g = 1 / (s2 * Math.sqrt(s2));
        let fi = m[j] * g, fj = m[i] * g;
        const rr = r[i] + r[j];
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) + 1e-5, push = (rr - d) / rr * (gather ? 12 : 60), vn = ((v[J] - v[I]) * dx + (v[J + 1] - v[I + 1]) * dy + (v[J + 2] - v[I + 2]) * dz) / d;
          const f = (push - Math.min(vn, 0) * 9) / d, w = m[i] + m[j];
          fi -= f * m[j] / w; fj -= f * m[i] / w;
        }
        ax += dx * fi; ay += dy * fi; az += dz * fi;
        a[J] -= dx * fj; a[J + 1] -= dy * fj; a[J + 2] -= dz * fj;
      }
      a[I] += ax; a[I + 1] += ay; a[I + 2] += az;
    }
    let left = 0; const landed = [];
    for (let i = 0; i < n; i++) {
      if (!m[i]) continue;
      const I = i * 3, x = p[I], y = p[I + 1], z = p[I + 2], d = Math.hypot(x, y, z) + 1e-5;
      const g = core.m / (Math.max(d, core.r * .6) ** 3 || 1);
      for (let k = 0; k < 3; k++) { v[I + k] += (a[I + k] - p[I + k] * g) * dt; p[I + k] += v[I + k] * dt; }
      if (gather && d < Math.max(core.r, .12) + r[i] * .4) { core.m += m[i]; m[i] = 0; landed.push(i); }
      else if (d > 14) m[i] = 0;
      else left += m[i];
    }
    core.r = Math.cbrt(core.m) * .98;
    return { left, landed };
  }
}
