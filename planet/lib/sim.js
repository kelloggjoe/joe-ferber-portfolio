// The planet engine. No DOM, so it runs in a worker and in the tests. Units: meters, °C, mm, days, years.
import { grid, prolong, restrict, R_PLANET as R } from "./grid.js?v=1";
import { terrain, noise } from "./terrain.js?v=1";

export const AIR = grid(5), GROUND = grid(6);
export const YEAR = 360;
export const DEFAULTS = { tilt: 23.5, day: 24, spin: 1, sun: 100, co2: 280, water: 2600, gravity: 9.8 };
export const SOLAR = 1361; // W/m², Earth
const N = GROUND.n, M = AIR.n, DEG = Math.PI / 180;
const A0 = 189.5, B = 2.09; // outgoing heat, W/m² and W/m²/K
const SPREAD = 0.62; // heat diffusion, W/m²/K
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const CELL = 4 * Math.PI * R * R / N; // m²
const DX = GROUND.spacing * R; // m between ground cells
export const lapse = (p) => 0.0065 * p.gravity / 9.8;

// Edge list for the air grid: pairs of cells and the unit direction between them.
const EA = [], EB = [], EX = [];
for (let i = 0; i < M; i++) for (let k = 0; k < AIR.deg[i]; k++) {
  const j = AIR.nbr[i * 6 + k];
  if (j < i) continue;
  const P = AIR.pos, d = [0, 1, 2].map((c) => P[j * 3 + c] - P[i * 3 + c]), l = Math.hypot(...d);
  EA.push(i); EB.push(j); EX.push(d[0] / l, d[1] / l, d[2] / l);
}
const E = EA.length, ea = Int32Array.from(EA), eb = Int32Array.from(EB), ex = Float32Array.from(EX);

// East and north at each air cell.
const EAST = new Float64Array(M * 3), NORTH = new Float64Array(M * 3);
for (let i = 0; i < M; i++) {
  const x = AIR.pos[i * 3], y = AIR.pos[i * 3 + 1], z = AIR.pos[i * 3 + 2], l = Math.hypot(x, z) || 1;
  const e = [z / l, 0, -x / l];
  EAST.set(e, i * 3);
  NORTH.set([y * e[2] - z * e[1], z * e[0] - x * e[2], x * e[1] - y * e[0]], i * 3);
}

// Daily mean sunlight at the top of the air, W/m².
export function sunlight(lat, decl, sunPct) {
  const c = -Math.tan(clamp(lat, -1.5607, 1.5607)) * Math.tan(clamp(decl, -1.5607, 1.5607)), h = Math.acos(clamp(c, -1, 1));
  return Math.max(0, SOLAR * sunPct / 100 / Math.PI * (h * Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.sin(h)));
}
export const declination = (p, day) => Math.asin(Math.sin(p.tilt * DEG) * Math.sin(2 * Math.PI * (day - 80) / YEAR));
// Width of one circulation cell in radians. Slow spin gives wide cells.
export const cellWidth = (p) => clamp(30 * Math.sqrt(p.day / 24), 14, 90) * DEG;
// Water a column of air can hold, mm.
const hold = (T, h) => 42 * Math.exp(0.065 * (T - 25) - h / 2600);

// Crater from a rocky asteroid of diameter L km at 20 km/s and 45° (Collins et al. 2005). km in, km out.
export function crater(L, gravity) {
  const v = 20000, d = L * 1000;
  const transient = 1.161 * Math.cbrt(3000 / 2700) * d ** 0.78 * v ** 0.44 * gravity ** -0.22 * Math.cbrt(Math.SQRT1_2) / 1000;
  const simple = 3.2 * 9.8 / gravity, D = Math.max(transient * 1.25, 1.17 * transient ** 1.13 / simple ** 0.13);
  const energy = Math.PI / 6 * 3000 * d ** 3 * v * v / 2;
  return { diameter: D, depth: 0.4 * D ** 0.3 * 1000, energy };
}

// Annual plant growth, g/m², from temperature and rain (Miami model).
export const miami = (T, P) => Math.max(0, Math.min(3000 * (1 - Math.exp(-0.000664 * P)), 3000 / (1 + Math.exp(1.315 - 0.119 * T))));

export class Planet {
  constructor(seed = 1, params = {}) {
    this.p = { ...DEFAULTS, ...params };
    this.seed = seed; this.pace = 100000; // geologic years per climate year
    this.h = terrain(GROUND, seed);
    this.T = new Float32Array(M); this.q = new Float32Array(M); this.P5 = new Float32Array(M);
    this.wind = new Float32Array(M * 3); this.alb = new Float32Array(M); this.sea5 = new Float32Array(M); this.ice5 = new Float32Array(M); this.h5 = new Float32Array(M); this.wet5 = new Float32Array(M);
    this.absorb = new Float32Array(M);
    this.mT = Array.from({ length: 12 }, () => new Float32Array(M)); this.mP = Array.from({ length: 12 }, () => new Float32Array(M));
    this.aT = new Float32Array(M); this.aP = new Float32Array(M); // current month
    this.yT = new Float32Array(M); this.yP = new Float32Array(M); // annual
    this.t = new Float32Array(N); this.tAnn = new Float32Array(N); this.pAnn = new Float32Array(N); this.gain = new Float32Array(N); this.melt = new Float32Array(N);
    this.snow = new Float32Array(N); this.ice = new Float32Array(N); this.veg = new Float32Array(N); this.heat = new Float32Array(N);
    this.fill = new Float32Array(N); this.recv = new Int32Array(N); this.Q = new Float32Array(N); this.order = new Int32Array(N);
    this.tmp = new Float32Array(N); this.tmp2 = new Float32Array(N); this.tmp5 = new Float32Array(M); this.dq = new Float32Array(M);
    this.spots = []; this.dust = 0; this.day = 0; this.age = 0; this.inMonth = 0; this.itcz = 0; this.sea = 0; this.lost = 0;
    this.evapTotal = 0; this.rainTotal = 0;
    const base = (this.p.sun - 100) * 0.9 + 5.35 * Math.log(this.p.co2 / 280) / B;
    for (let i = 0; i < M; i++) {
      const s = Math.sin(AIR.lat[i]);
      this.T[i] = 31 - 47 * s * s + base;
      this.q[i] = 0.5 * hold(this.T[i], 0);
      for (let m = 0; m < 12; m++) { this.mT[m][i] = this.T[i]; this.mP[m][i] = 2; }
    }
    this.seaLevel(); this.surface(0); this.annual(); this.drain(); this.grow(1e6);
  }

  // One day.
  step() {
    const d = this.day++;
    this.dust *= 1 - 1 / 240;
    if (d % 3 === 0) { this.surface(3); this.winds(); }
    this.heatStep(); this.moisture(4);
    for (let i = 0; i < M; i++) { this.aT[i] += this.T[i]; this.aP[i] += this.P5[i]; }
    this.inMonth++;
    if (this.day % 30 === 0) {
      const m = (Math.floor(this.day / 30) - 1) % 12, k = 1 / this.inMonth;
      for (let i = 0; i < M; i++) { this.mT[m][i] = this.aT[i] * k; this.mP[m][i] = this.aP[i] * k; }
      this.aT.fill(0); this.aP.fill(0); this.inMonth = 0;
      this.annual();
    }
    if (this.spots.length && d % 2 === 0) this.erupt();
    if (this.day % 10 === 0) this.slow(10 / YEAR * this.pace);
  }

  decl() { return declination(this.p, this.day); }
  isSea(i) { return this.h[i] < this.sea; }

  // Sunlight in, infrared out, heat spread sideways. Implicit, so it is stable at any resolution.
  heatStep() {
    const { p, T, alb, sea5, ice5 } = this, de = this.decl(), dt = 1 / YEAR, dim = Math.exp(-this.dust);
    const A = A0 - 5.35 * Math.log(p.co2 / 280), D = SPREAD * clamp(Math.sqrt(p.day / 24), 0.6, 2.2);
    const tab = this.table ||= new Float64Array(362);
    for (let k = 0; k < 362; k++) tab[k] = sunlight((k / 2 - 90) * DEG, de, p.sun);
    const rhs = this.tmp5, { nbr, deg, area, lat } = AIR; let inn = 0, out = 0;
    for (let i = 0; i < M; i++) {
      const x = (lat[i] / DEG + 90) * 2, k = x | 0, s = (tab[k] + (tab[k + 1] - tab[k]) * (x - k)) * dim;
      const a = s * (1 - alb[i]); this.absorb[i] = a;
      const C = this.capacity(i) / dt;
      rhs[i] = C * T[i] + a - A;
      inn += a * area[i]; out += (A + B * T[i]) * area[i];
    }
    this.inn = inn / 4 / Math.PI; this.out = out / 4 / Math.PI;
    const g = D / Math.sqrt(3);
    for (let sweep = 0; sweep < 6; sweep++) for (let n = 0; n < M; n++) {
      const i = sweep & 1 ? M - 1 - n : n, d = deg[i], w = g / area[i]; let s = 0;
      for (let k = 0; k < d; k++) s += T[nbr[i * 6 + k]];
      T[i] = (rhs[i] + w * s) / (this.capacity(i) / dt + B + w * d);
    }
  }
  // Stored heat, W·yr/m²/K: thin soil and air over land, 30 m of mixed water at sea, less under sea ice.
  capacity(i) { const s = this.sea5[i]; return 0.5 * (1 - s) + s * (4 - 2.8 * this.ice5[i]); }

  // Surface pressure, then wind from pressure, Coriolis force and drag.
  winds() {
    const { p, T, wind } = this, { lat, nbr, deg, pos } = AIR;
    const z = new Float64Array(37), w = new Float64Array(37);
    for (let i = 0; i < M; i++) { const b = Math.round(lat[i] / DEG / 5) + 18; z[b] += T[i]; w[b]++; }
    let max = -1e9, min = 1e9;
    for (let b = 0; b < 37; b++) { if (w[b]) z[b] /= w[b]; }
    z[0] = z[1]; z[36] = z[35];
    for (let b = 0; b < 37; b++) { max = Math.max(max, z[b]); min = Math.min(min, z[b]); }
    let s = 0, c = 0;
    for (let b = 0; b < 37; b++) { const k = Math.exp((z[b] - max) / 2) * Math.cos((b - 18) * 5 * DEG); s += k * (b - 18) * 5 * DEG; c += k; }
    this.itcz += (s / c - this.itcz) * 0.06;
    const H = cellWidth(p), amp = 600 * clamp((max - min) / 45, 0.15, 1.6), pr = this.tmp5;
    for (let i = 0; i < M; i++) {
      const x = (lat[i] / DEG + 90) / 5, b = Math.min(35, x | 0), zonal = z[b] + (z[b + 1] - z[b]) * (x - b);
      pr[i] = -amp * Math.cos(Math.PI * (lat[i] - this.itcz) / H) - 55 * clamp(T[i] - zonal, -15, 15);
    }
    const om = p.spin * 2 * Math.PI / (p.day * 3600), drag = 3.2e-5;
    for (let i = 0; i < M; i++) {
      let gx = 0, gy = 0, gz = 0, a = i * 3; const d = deg[i];
      for (let k = 0; k < d; k++) {
        const j = nbr[i * 6 + k], b = j * 3, dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2], q = (pr[j] - pr[i]) / (dx * dx + dy * dy + dz * dz);
        gx += q * dx; gy += q * dy; gz += q * dz;
      }
      const k = -2 / d / R / 1.2;
      const fe = k * (gx * EAST[a] + gy * EAST[a + 1] + gz * EAST[a + 2]), fn = k * (gx * NORTH[a] + gy * NORTH[a + 1] + gz * NORTH[a + 2]);
      const f = 2 * om * Math.sin(lat[i]), den = drag * drag + f * f;
      let u = (drag * fe + f * fn) / den, v = (drag * fn - f * fe) / den;
      const m = 1 / (1 + Math.hypot(u, v) / 45); u *= m; v *= m;
      for (let c2 = 0; c2 < 3; c2++) wind[a + c2] = u * EAST[a + c2] + v * NORTH[a + c2];
    }
  }

  // Moisture carried between cells by the wind, gained by evaporation and lost as rain.
  moisture(sub) {
    const { q, T, wind, dq, P5, sea5, ice5, h5, wet5 } = this, { area } = AIR;
    const dt = 9000, days = dt / 86400, rt3 = Math.sqrt(3); P5.fill(0);
    const caps = this.caps ||= new Float32Array(M); for (let i = 0; i < M; i++) caps[i] = hold(T[i], h5[i]);
    const edge = AIR.spacing * R, mix = 1.1e6 / edge * (edge / rt3) * dt / R / R, carry = 0.17 * (edge / rt3) * dt / R / R;
    for (let s = 0; s < sub; s++) {
      dq.fill(0);
      for (let e = 0; e < E; e++) {
        const i = ea[e], j = eb[e], a = i * 3, b = j * 3, c = e * 3;
        const u = (wind[a] + wind[b]) * ex[c] + (wind[a + 1] + wind[b + 1]) * ex[c + 1] + (wind[a + 2] + wind[b + 2]) * ex[c + 2];
        const f = u * carry * (u > 0 ? q[i] : q[j]) + mix * (q[i] - q[j]);
        dq[i] -= f; dq[j] += f;
      }
      for (let i = 0; i < M; i++) {
        let x = q[i] + dq[i] / area[i]; if (x < 0) x = 0;
        const cap = caps[i], sea = sea5[i] * (1 - ice5[i]);
        const ev = (sea + (1 - sea5[i]) * wet5[i]) * 0.4 * Math.max(0, 0.9 * cap - x) * days;
        x += ev;
        const rh = x / cap; let r = x * 0.36 * rh * rh * rh * rh * days;
        if (rh > 0.8) r += (x - 0.8 * cap) * days;
        if (r > x) r = x;
        q[i] = x - r; P5[i] += r / days / sub;
        this.evapTotal += ev * area[i]; this.rainTotal += r * area[i];
      }
    }
  }

  // Ground temperature, snow and the reflectivity the air sees.
  surface(days) {
    const { h, t, snow, ice, veg, sea, tmp, tmp2, heat } = this, L = lapse(this.p);
    prolong(GROUND, this.T, t); const rain = prolong(GROUND, this.P5, tmp2), cool = Math.exp(-days / 200);
    const s = this.seaF ||= new Float32Array(N), f = this.iceF ||= new Float32Array(N), up = this.upF ||= new Float32Array(N), wet = this.wetF ||= new Float32Array(N);
    for (let i = 0; i < N; i++) {
      if (heat[i] > 0.002) heat[i] *= cool; else heat[i] = 0;
      const y = GROUND.pos[i * 3 + 1], zen = 0.06 * (1.5 * y * y - 0.5);
      if (h[i] < sea) {
        t[i] -= L * (sea - this.ref);
        const c = clamp((-1.5 - t[i]) / 4, 0, 1);
        s[i] = 1; f[i] = c; up[i] = 0; wet[i] = 0; snow[i] = 0; tmp[i] = 0.285 + 0.295 * c + zen;
      } else {
        const e = h[i] - this.ref; t[i] -= L * e;
        if (t[i] < 1) snow[i] = Math.min(400, snow[i] + rain[i] * days);
        if (t[i] > 0) snow[i] = Math.max(0, snow[i] - 4 * t[i] * days);
        const c = Math.max(ice[i] > 20 ? 0.9 : 0, snow[i] / (snow[i] + 15)), bare = 0.37 - 0.075 * veg[i];
        s[i] = 0; f[i] = 0; up[i] = Math.max(0, e); wet[i] = 0.12 + 0.7 * veg[i]; tmp[i] = bare + (0.57 - bare) * c * (1 - 0.25 * veg[i]) + zen;
      }
    }
    restrict(GROUND, tmp, this.alb, M); restrict(GROUND, s, this.sea5, M); restrict(GROUND, f, this.ice5, M); restrict(GROUND, up, this.h5, M); restrict(GROUND, wet, this.wet5, M);
  }

  // Yearly averages and the snow and melt that decide where ice sheets live.
  annual() {
    const { yT, yP, gain, melt, tmp, tmp2 } = this, L = lapse(this.p);
    yT.fill(0); yP.fill(0); gain.fill(0); melt.fill(0);
    for (let m = 0; m < 12; m++) {
      const a = this.mT[m], b = this.mP[m];
      for (let i = 0; i < M; i++) { yT[i] += a[i] / 12; yP[i] += b[i] * 30; }
      prolong(GROUND, a, tmp); prolong(GROUND, b, tmp2);
      for (let i = 0; i < N; i++) {
        const t = tmp[i] - L * this.above(i);
        gain[i] += tmp2[i] * 30 * clamp((3 - t) / 5, 0, 1); // some days in a near-freezing month still snow
        melt[i] += (t > 4 ? t : t > -6 ? (t + 6) * 0.4 : 0) * 120;
      }
    }
    prolong(GROUND, yP, this.pAnn);
  }

  slow(years) {
    this.age += years;
    this.seaLevel();
    const L = lapse(this.p); prolong(GROUND, this.yT, this.tAnn);
    for (let i = 0; i < N; i++) this.tAnn[i] -= L * this.above(i);
    this.drain(); this.erode(years); this.iceFlow(years); this.grow(years);
  }

  iceVolume() { let v = 0; for (let i = 0; i < N; i++) v += this.ice[i] * GROUND.area[i]; return 0.9 * v / 4 / Math.PI; }

  // Sea level from the volume of water that isn't locked in ice.
  seaLevel() { this.solveSea(); this.datum(); }
  // Air rests on the average surface, so drained basins get thick warm air instead of every plain turning alpine.
  // The offset puts the starting datum near sea level.
  datum() {
    const { h, sea } = this, { area } = GROUND; let s = 0;
    for (let i = 0; i < N; i++) s += (h[i] > sea ? h[i] : sea) * area[i];
    this.ref = s / 4 / Math.PI - 650;
  }
  above(i) { return (this.h[i] > this.sea ? this.h[i] : this.sea) - this.ref; }
  solveSea() {
    const { h } = this, { area } = GROUND, want = Math.max(0, this.p.water - this.iceVolume()) * 4 * Math.PI;
    let lo = Infinity; for (let i = 0; i < N; i++) if (h[i] < lo) lo = h[i];
    if (want <= 0) { this.sea = lo - 1; return; }
    let s = Math.max(this.sea, lo + 1);
    for (let it = 0; it < 30; it++) {
      let v = 0, a = 0;
      for (let i = 0; i < N; i++) if (h[i] < s) { v += (s - h[i]) * area[i]; a += area[i]; }
      const ds = a ? (want - v) / a : 500; s = Math.max(lo + 0.01, s + ds);
      if (Math.abs(ds) < 0.02) break;
    }
    this.sea = s;
  }

  // Priority-flood: every land cell gets a downhill route to the sea, and basins get a fill level.
  drain() {
    const { h, fill, recv, order, Q, sea, pAnn, tAnn } = this, { nbr, deg, area } = GROUND;
    const heap = this.heap ||= new Int32Array(N + 1), done = this.done ||= new Uint8Array(N); done.fill(0);
    let size = 0, count = 0;
    const push = (i) => { let k = ++size; while (k > 1) { const u = k >> 1; if (fill[heap[u]] <= fill[i]) break; heap[k] = heap[u]; k = u; } heap[k] = i; };
    const pop = () => {
      const r = heap[1], x = heap[size--]; let k = 1;
      for (;;) { let c = k * 2; if (c > size) break; if (c < size && fill[heap[c + 1]] < fill[heap[c]]) c++; if (fill[heap[c]] >= fill[x]) break; heap[k] = heap[c]; k = c; }
      heap[k] = x; return r;
    };
    for (let i = 0; i < N; i++) if (h[i] < sea) { fill[i] = sea; recv[i] = -1; done[i] = 1; }
    for (let i = 0; i < N; i++) if (!done[i]) for (let k = 0; k < deg[i]; k++) {
      const j = nbr[i * 6 + k]; if (h[j] < sea) { fill[i] = h[i]; recv[i] = j; done[i] = 2; push(i); break; }
    }
    if (!size) { let low = 0; for (let i = 1; i < N; i++) if (h[i] < h[low]) low = i; if (!done[low]) { fill[low] = h[low]; recv[low] = -1; done[low] = 2; push(low); } }
    while (size) {
      const i = pop(); order[count++] = i;
      let best = recv[i], bf = best >= 0 ? (done[best] === 1 ? Math.min(sea, h[best]) : fill[best]) : Infinity;
      for (let k = 0; k < deg[i]; k++) {
        const j = nbr[i * 6 + k];
        if (!done[j]) { fill[j] = Math.max(h[j], fill[i]); recv[j] = i; done[j] = 2; push(j); }
        else { const fj = done[j] === 1 ? Math.min(sea, h[j]) : fill[j]; if (fj < fill[i] && fj < bf) { bf = fj; best = j; } }
      }
      recv[i] = best;
    }
    this.count = count; Q.fill(0);
    const toFlow = CELL / 1000 / 3.156e7; // mm/yr over a cell to m³/s
    const mean = 4 * Math.PI / N;
    for (let n = count - 1; n >= 0; n--) {
      const i = order[n], pet = Math.max(40, 45 * (tAnn[i] + 5)), p = pAnn[i];
      let own = p * p / (p + pet) * toFlow * area[i] / mean;
      const loss = fill[i] - h[i] > 15 ? pet * 0.8 * toFlow * area[i] / mean : 0; // basins lose water to the air
      Q[i] = Math.max(0, Q[i] + own - loss);
      if (recv[i] >= 0) Q[recv[i]] += Q[i];
    }
  }
  isLake(i) { return this.h[i] >= this.sea && this.fill[i] - this.h[i] > 15 && this.Q[i] > 0; }

  // Rivers cut by flow and slope. What they remove settles in lakes and on the sea floor.
  erode(years) {
    const { h, fill, recv, order, Q, count, sea } = this, { nbr, deg, area } = GROUND;
    const load = this.tmp, basin = this.done; load.fill(0);
    for (let n = 0; n < count; n++) { const i = order[n]; basin[i] = fill[i] - h[i] > 1 ? 1 : 0; }
    const K = 1.6e-3 * years / DX, limit = 4500 * 9.8 / this.p.gravity;
    for (let n = 0; n < count; n++) {
      const i = order[n], r = recv[i];
      if (r < 0) continue;
      const base = Math.max(h[r], h[r] < sea ? sea - 5 : -1e9);
      if (basin[i] || h[i] <= base) continue;
      const F = K * Math.sqrt(Q[i]), x = (h[i] + F * base) / (1 + F);
      load[i] = (h[i] - x) * area[i]; h[i] = x;
    }
    for (let n = count - 1; n >= 0; n--) {
      const i = order[n], r = recv[i];
      let m = load[i];
      if (basin[i]) { const d = Math.min(m / area[i], fill[i] - h[i]); h[i] += d; m -= d * area[i]; }
      if (r >= 0) load[r] += m; else h[i] += m / area[i];
      load[i] = 0;
    }
    for (let i = 0; i < N; i++) {
      let m = load[i], c = i; if (!m) continue;
      for (let hop = 0; hop < 12; hop++) {
        let low = c; for (let k = 0; k < deg[c]; k++) { const j = nbr[c * 6 + k]; if (h[j] < h[low]) low = j; }
        const room = Math.max(0, Math.min((sea - 30 - h[c]) * 0.4, 150)), d = hop === 11 || low === c ? m / area[c] : Math.min(m / area[c], room);
        h[c] += d; m -= d * area[c];
        if (m <= 1e-12) break; c = low;
      }
    }
    // Slopes too steep to stand slide, sooner under stronger gravity.
    const soft = years > 0 ? 0.08 : 0;
    for (let i = 0; i < N; i++) for (let k = 0; k < deg[i]; k++) {
      const j = nbr[i * 6 + k], d = h[i] - h[j] - limit;
      if (d > 0) { const m = d * soft; h[i] -= m; h[j] += m * area[i] / area[j]; }
    }
  }

  iceFlow(years) {
    const { ice, gain, melt, h, sea } = this, { nbr, deg, area } = GROUND, g = this.p.gravity;
    const top = 3200 * Math.sqrt(9.8 / g), dt = Math.min(years, 2000), spare = this.p.water * 0.97 > this.iceVolume();
    for (let i = 0; i < N; i++) {
      if (h[i] < sea) { ice[i] = 0; continue; }
      const b = (gain[i] - melt[i]) / 1000 * dt;
      if (b > 0 && !spare) continue;
      ice[i] = clamp(ice[i] + clamp(b, -150, 110), 0, top);
    }
    if (years < 5) return;
    const yieldH = 1e5 / (917 * g) * DX; // m² : the drop per cell times thickness that ice can hold
    for (let s = 0; s < 4; s++) for (let i = 0; i < N; i++) if (ice[i] > 30) {
      const hold = yieldH / ice[i];
      for (let k = 0; k < deg[i]; k++) {
        const j = nbr[i * 6 + k], d = h[i] + ice[i] - Math.max(h[j] + ice[j], sea) - hold;
        if (d > 0) { const m = Math.min(ice[i] * 0.15, d * 0.15); ice[i] -= m; if (h[j] >= sea) ice[j] += m * area[i] / area[j]; }
      }
    }
  }

  grow(years) {
    const k = 1 - Math.exp(-years / 150), { veg, ice, h, sea, tAnn, pAnn, heat } = this;
    for (let i = 0; i < N; i++) {
      const want = h[i] < sea || ice[i] > 20 || heat[i] > 0.05 ? 0 : Math.min(1, miami(tAnn[i], pAnn[i]) / 1500);
      veg[i] += (want - veg[i]) * (want ? Math.min(k, 0.06) : 1);
    }
    if (years >= 1e6) for (let i = 0; i < N; i++) veg[i] = h[i] < sea ? 0 : Math.min(1, miami(tAnn[i], pAnn[i]) / 1500);
  }

  // ---- things people do ----
  dab(tool, cell, km, strength) {
    const { pos, n } = GROUND, { h, sea } = this, r = km * 1000 / R, cr = Math.cos(Math.min(Math.PI, r)), a = cell * 3, x = pos[a], y = pos[a + 1], z = pos[a + 2];
    const cap = 12000 * 9.8 / this.p.gravity, hit = [];
    for (let i = 0; i < n; i++) {
      const d = pos[i * 3] * x + pos[i * 3 + 1] * y + pos[i * 3 + 2] * z;
      if (d > cr) { const s = Math.acos(Math.min(1, d)) / r; hit.push(i, (1 - s * s) ** 2); }
    }
    const old = tool === "smooth" ? Float32Array.from(h) : null;
    for (let k = 0; k < hit.length; k += 2) {
      const i = hit[k], w = hit[k + 1];
      if (old) {
        let s = 0; const d = GROUND.deg[i]; for (let c = 0; c < d; c++) s += old[GROUND.nbr[i * 6 + c]];
        h[i] += (s / d - old[i]) * w * Math.min(1, strength / 400);
      } else {
        const rough = 1 + 0.55 * noise(pos[i * 3] * 12, pos[i * 3 + 1] * 12, pos[i * 3 + 2] * 12, this.seed + 5) + 0.35 * noise(pos[i * 3] * 30, pos[i * 3 + 1] * 30, pos[i * 3 + 2] * 30, this.seed + 6);
        const deep = tool === "raise" && h[i] < sea ? 1 + (sea - h[i]) / 1200 : 1; // the sea floor rises faster, so land breaks the surface soon
        h[i] = clamp(h[i] + (tool === "lower" ? -1 : 1) * strength * w * rough * deep, -11000, Math.max(cap, h[i]));
      }
      this.ice[i] *= 1 - w * 0.5;
    }
    this.seaLevel();
  }

  impact(cell, L) {
    const { pos, n, area } = GROUND, { h, veg, ice, heat, snow } = this, c = crater(L, this.p.gravity), a = cell * 3;
    const r = c.diameter * 500 / R, depth = Math.min(c.depth, 9000), wide = Math.max(r, GROUND.spacing * 0.9);
    let dug = 0, piled = 0; const rim = [];
    const avg = h[cell];
    for (let i = 0; i < n; i++) {
      const s = Math.acos(clamp(pos[i * 3] * pos[a] + pos[i * 3 + 1] * pos[a + 1] + pos[i * 3 + 2] * pos[a + 2], -1, 1)) / wide;
      if (s > 4) continue;
      if (s < 1) {
        const peak = c.diameter > 250 ? 0.35 * Math.exp(-s * s * 40) : 0, bowl = depth * (1 - s ** 4) * (1 - peak) * Math.min(1, r / wide);
        const x = h[i] + (avg - h[i]) * 0.25 * (1 - s) - bowl; dug += (h[i] - x) * area[i]; h[i] = x;
        heat[i] = Math.max(heat[i], 1.2 - s * 0.6); veg[i] = 0; ice[i] = 0; snow[i] = 0;
      } else {
        const w = s ** -3.2 * Math.min(1, (s - 0.8) * 4); rim.push(i, w); piled += w * area[i];
        const burn = clamp((2.6 - s) / 1.6, 0, 1); veg[i] *= 1 - burn; heat[i] = Math.max(heat[i], burn * burn * 0.5); ice[i] *= 1 - burn;
      }
    }
    if (piled) for (let k = 0; k < rim.length; k += 2) h[rim[k]] += rim[k + 1] * dug / piled;
    this.dust = Math.min(1.4, this.dust + c.energy / 1.2e26);
    this.seaLevel(); this.drain();
    return c;
  }

  volcano(cell) { this.spots.push({ cell, left: 150 }); this.p.co2 = Math.min(10000, Math.round(this.p.co2 + 100)); this.dust = Math.min(1.4, this.dust + 0.03); }
  erupt() {
    const { pos, n } = GROUND, { h, heat, veg, ice, snow } = this, cap = 9500 * 9.8 / this.p.gravity;
    for (const s of this.spots) {
      s.left--; const a = s.cell * 3, r = 0.05;
      for (let i = 0; i < n; i++) {
        const d = pos[i * 3] * pos[a] + pos[i * 3 + 1] * pos[a + 1] + pos[i * 3 + 2] * pos[a + 2];
        if (d < 0.996) continue;
        const w = Math.exp(-((Math.acos(Math.min(1, d)) / r) ** 2) * 1.2);
        if (h[i] < cap) h[i] += 62 * w;
        if (w > 0.5) { heat[i] = Math.max(heat[i], w * 0.9); veg[i] = 0; ice[i] = 0; snow[i] = 0; }
      }
    }
    this.spots = this.spots.filter((s) => s.left > 0); this.seaLevel();
  }

  save() { return { h: this.h.slice(), ice: this.ice.slice(), veg: this.veg.slice(), p: { ...this.p }, dust: this.dust }; }
  load(s) { this.h.set(s.h); this.ice.set(s.ice); this.veg.set(s.veg); this.heat.fill(0); this.spots = []; this.p = { ...s.p }; this.dust = s.dust; this.seaLevel(); this.surface(0); this.annual(); this.slow(0); }

  month(cell) { // twelve months at one ground cell
    const L = lapse(this.p), n0 = M, e = L * this.above(cell), p = GROUND.parents;
    const at = (f) => cell < n0 ? f[cell] : (f[p[(cell - n0) * 2]] + f[p[(cell - n0) * 2 + 1]]) / 2;
    return { t: this.mT.map((f) => at(f) - e), p: this.mP.map((f) => at(f) * 30) };
  }

  stats() {
    let T = 0, sea = 0, ice = 0, land = 0, veg = 0, rain = 0, hi = -1e9, flow = 0;
    const { area, lat } = GROUND, zt = new Float32Array(36), zp = new Float32Array(36), zw = new Float32Array(36);
    for (let i = 0; i < N; i++) {
      const a = area[i]; T += this.tAnn[i] * a; rain += this.pAnn[i] * a;
      if (this.h[i] < this.sea) { sea += a; ice += a * this.iceF[i]; }
      else { land += a; veg += a * this.veg[i]; const s = this.ice[i] > 20 ? 1 : this.snow[i] / (this.snow[i] + 15); ice += a * s; if (this.h[i] > hi) hi = this.h[i]; if (this.Q[i] > flow) flow = this.Q[i]; }
      const b = Math.min(35, Math.floor((lat[i] / DEG + 90) / 5)); zt[b] += this.tAnn[i] * a; zp[b] += this.pAnn[i] * a; zw[b] += a;
    }
    const W = 4 * Math.PI; for (let b = 0; b < 36; b++) { zt[b] /= zw[b]; zp[b] /= zw[b]; }
    let now = 0; for (let i = 0; i < N; i++) now += this.t[i] * area[i];
    return { temp: T / W, now: now / W, ocean: sea / W * 100, ice: ice / W * 100, plants: land ? veg / land * 100 : 0, rain: rain / W, sea: this.sea, peak: land ? hi - this.sea : 0, river: flow, inn: this.inn, out: this.out, dust: this.dust, zt, zp };
  }
}
