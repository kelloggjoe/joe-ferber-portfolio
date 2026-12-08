// Evolving fish tank. Each fish carries a genome of numbers in [0, 1]. The genome sets how it
// looks (size, shape, fins, colors, pattern) and how it lives (speed, senses, diet, depth,
// clutch size, mate choice). Fish eat, breed and die. Babies get a gene-by-gene mix of both
// parents plus small mutations. Nothing is scripted: hunters chase fish they can see, colors
// that match the water or sand are harder to see, and the food shifts between the surface
// and the floor, so the look of the tank drifts toward whatever survives.
// Everything here is deterministic for a given seed. Rendering lives in ../app.js.

export const W = 384, H = 216, SURFACE = 10, FLOOR = 186;
export const DT = 1 / 30;
export const REEF = 46; // depth band above the floor that counts as cluttered reef
export const MAX_FISH = 60;

// [key, label, low end, high end]
export const GENES = [
  ["size", "Size", "small", "big"],
  ["shape", "Body", "round", "slender"],
  ["tail", "Tail", "short", "long"],
  ["tailForm", "Tail shape", "fan", "forked"],
  ["fin", "Fins", "low", "tall"],
  ["hue", "Color", "", ""],
  ["light", "Shade", "dark", "pale"],
  ["hue2", "Accent", "", ""],
  ["pattern", "Pattern", "", ""],
  ["patternAmt", "Pattern strength", "faint", "bold"],
  ["eye", "Eyes", "small", "big"],
  ["speed", "Muscle", "lazy", "strong"],
  ["sense", "Senses", "dull", "sharp"],
  ["hunter", "Diet", "plankton", "other fish"],
  ["depth", "Depth", "surface", "floor"],
  ["clutch", "Clutch", "few eggs", "many eggs"],
  ["picky", "Mate choice", "anyone", "own kind"],
];
export const G = Object.fromEntries(GENES.map(([k], i) => [k, i]));
const N = GENES.length;
const CIRCULAR = new Set([G.hue, G.hue2]);
// How much each gene counts toward "looks like the same kind of fish".
const KIND_WEIGHT = [1.2, 1, 0.5, 0.5, 0.5, 1.6, 1, 0.6, 0.8, 0.4, 0.3, 0.2, 0.2, 1.2, 0.6, 0.2, 0.2];
const KIND_WSUM = KIND_WEIGHT.reduce((a, b) => a + b, 0);
const KIND_THRESHOLD = 0.2;

export const PATTERNS = ["plain", "striped", "spotted", "saddled", "banded"];
export const TAIL_FORMS = ["round", "fan", "forked"];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => clamp(v, 0, 1);
const wrap01 = (v) => v - Math.floor(v);

function gauss(rng) {
  const u = Math.max(1e-9, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

export function hsl(h, s, l) {
  const k = (n) => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

export function bodyColor(g) { return hsl(g[G.hue], 0.78, 0.3 + 0.48 * g[G.light]); }
export function accentColor(g) { return hsl(g[G.hue2], 0.85, 0.42 + 0.3 * (1 - g[G.light])); }

const WATER_STOPS = [[0, [138, 230, 255]], [0.45, [54, 168, 236]], [1, [28, 104, 206]]];
export const SAND = [236, 203, 132];

// Water color at depth y. The renderer paints the same gradient, so camouflage is honest.
export function waterColor(y) {
  const t = clamp01((y - SURFACE) / (FLOOR - SURFACE));
  for (let i = 1; i < WATER_STOPS.length; i++) {
    const [t1, c1] = WATER_STOPS[i];
    if (t <= t1) {
      const [t0, c0] = WATER_STOPS[i - 1];
      const f = (t - t0) / (t1 - t0);
      return c0.map((v, j) => Math.round(v + (c1[j] - v) * f));
    }
  }
  return WATER_STOPS[WATER_STOPS.length - 1][1];
}

// What a fish is seen against: water, or sand when it hugs the floor.
function backdrop(y) {
  if (y > FLOOR - 16) return SAND;
  return waterColor(y);
}

function colorDist(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

// Body plan and costs that follow from the genome. Lengths are in tank pixels, speeds in px/s.
export function traits(g) {
  const len = 7 + Math.round(g[G.size] * 14);
  const ht = Math.max(3, Math.round(len * (0.8 - 0.48 * g[G.shape])));
  const mass = (len * ht) / 98;
  const max = (16 + 40 * g[G.speed]) * (0.75 + 0.5 * g[G.shape]) * (0.8 + 0.35 * g[G.tail]) * (0.85 + 0.3 * g[G.size]);
  const agility = (1.4 + 3.2 * (1 - g[G.shape])) * (0.75 + 0.6 * g[G.fin]);
  const sense = 26 + 76 * g[G.sense] + 16 * g[G.eye];
  const life = 70 + 50 * g[G.size];
  return {
    len, ht, mass, max, agility, sense, life,
    mature: life * 0.22,
    cap: 36 * mass,
    basal: 0.22 * mass,
    brain: 0.16 * g[G.sense] + 0.07 * g[G.eye] + 0.05 * (g[G.fin] + g[G.tail]),
    hunter: g[G.hunter] > 0.5,
    plantEff: 1 - 0.75 * g[G.hunter],
    meatEff: g[G.hunter] > 0.5 ? 0.5 + 2 * (g[G.hunter] - 0.5) : 0,
    homeY: SURFACE + 10 + g[G.depth] * (FLOOR - SURFACE - 22),
    color: bodyColor(g),
  };
}

export function geneDistance(a, b) {
  let s = 0;
  for (let i = 0; i < N; i++) {
    let d = Math.abs(a[i] - b[i]);
    if (CIRCULAR.has(i)) d = Math.min(d, 1 - d) * 2;
    s += KIND_WEIGHT[i] * d * d;
  }
  return Math.sqrt(s / KIND_WSUM);
}

const HUE_NAMES = ["red", "coral", "amber", "gold", "lime", "green", "jade", "teal", "sky", "blue", "indigo", "violet", "plum", "pink"];
export function colorName(g) {
  const name = HUE_NAMES[Math.floor(wrap01(g[G.hue] + 0.5 / HUE_NAMES.length) * HUE_NAMES.length) % HUE_NAMES.length];
  if (g[G.light] < 0.22) return "dusky " + name;
  if (g[G.light] > 0.82) return "pale " + name;
  return name;
}
export function patternName(g) { return g[G.patternAmt] < 0.25 ? "plain" : PATTERNS[Math.min(4, Math.floor(g[G.pattern] * 5))]; }
export function tailName(g) { return TAIL_FORMS[Math.min(2, Math.floor(g[G.tailForm] * 3))]; }

export function bodyNoun(g) {
  const big = g[G.size] > 0.5, slim = g[G.shape];
  if (g[G.hunter] > 0.5) return slim > 0.5 ? "spearjaw" : "snapjaw";
  if (slim > 0.62) return big ? "glider" : "dart";
  if (slim < 0.35) return big ? "puff" : "button";
  return big ? "drifter" : "minnow";
}

export function describe(g) {
  const p = patternName(g);
  return `${p === "plain" ? "" : p + " "}${colorName(g)} ${bodyNoun(g)}`;
}

function randomGenome(rng) {
  const g = new Array(N);
  for (let i = 0; i < N; i++) g[i] = rng();
  g[G.hunter] = rng() * 0.62; // most founders graze; hunting has to evolve or get lucky
  return g;
}

function vary(g, rng, sd) {
  return g.map((v, i) => (CIRCULAR.has(i) ? wrap01(v + gauss(rng) * sd) : clamp01(v + gauss(rng) * sd)));
}

export function crossover(a, b, rng) {
  const g = new Array(N);
  for (let i = 0; i < N; i++) g[i] = rng() < 0.5 ? a[i] : b[i];
  return g;
}

export function mutate(g, rng, rate = 0.14, sd = 0.07) {
  for (let i = 0; i < N; i++) {
    const r = rng();
    if (r < 0.012) g[i] = rng();
    else if (r < rate) g[i] = CIRCULAR.has(i) ? wrap01(g[i] + gauss(rng) * sd) : clamp01(g[i] + gauss(rng) * sd);
  }
  return g;
}

// Uniform grid for neighbor lookups.
class Grid {
  constructor(cell) { this.cell = cell; this.cols = Math.ceil(W / cell); this.rows = Math.ceil(H / cell); this.cells = Array.from({ length: this.cols * this.rows }, () => []); }
  clear() { for (const c of this.cells) c.length = 0; }
  add(o) {
    const cx = clamp(Math.floor(o.x / this.cell), 0, this.cols - 1), cy = clamp(Math.floor(o.y / this.cell), 0, this.rows - 1);
    this.cells[cy * this.cols + cx].push(o);
  }
  query(x, y, r, fn) {
    const c = this.cell;
    const x0 = clamp(Math.floor((x - r) / c), 0, this.cols - 1), x1 = clamp(Math.floor((x + r) / c), 0, this.cols - 1);
    const y0 = clamp(Math.floor((y - r) / c), 0, this.rows - 1), y1 = clamp(Math.floor((y + r) / c), 0, this.rows - 1);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) for (const o of this.cells[cy * this.cols + cx]) fn(o);
  }
}

const MILESTONES = [5, 10, 25, 50, 100, 200, 500];

export class Tank {
  constructor({ seed = 1 } = {}) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.t = 0;
    this.nextId = 1;
    this.nextKind = 1;
    this.fish = [];
    this.food = [];
    this.eggs = [];
    this.events = [];
    this.history = [];
    this.records = new Map();
    this.kinds = new Map();
    this.effects = []; // short-lived things for the renderer to draw (bites, hatchings)
    this.maxGen = 0;
    this.counts = { born: 0, eaten: 0, starved: 0, old: 0 };
    this.fishGrid = new Grid(32);
    this.foodGrid = new Grid(32);
    const r = this.rng;
    const nPlants = 3 + Math.floor(r() * 3);
    this.plants = Array.from({ length: nPlants }, (_, i) => Math.round(((i + 0.25 + r() * 0.5) / nPlants) * (W - 40) + 20));
    this.feedPhase = r() * Math.PI * 2;
    this.seasonPhase = r() * Math.PI * 2;
    this.batches = 0;
    this._founders();
    this._classify(true);
    this._snapshot();
  }

  // Share of food that falls from the surface right now (the rest grows on the floor).
  surfaceShare() { return 0.5 + 0.42 * Math.sin((2 * Math.PI * this.t) / 160 + this.seasonPhase); }
  feederX() { return W / 2 + (W / 2 - 50) * Math.sin((2 * Math.PI * this.t) / 97 + this.feedPhase); }

  _founders() {
    const r = this.rng;
    const groups = 4;
    this.batches++;
    for (let k = 0; k < groups; k++) {
      const base = randomGenome(r);
      for (let i = 0; i < 6; i++) {
        const g = vary(base, r, 0.04);
        this._addFish(g, [], 0, 30 + r() * (W - 60), SURFACE + 20 + r() * (FLOOR - SURFACE - 40), 0.3 + r() * 0.5);
      }
    }
  }

  _addFish(g, parents, gen, x, y, ageFrac = 0, energy = null) {
    const id = this.nextId++;
    const T = traits(g);
    const rec = { id, g, parents, gen, born: this.t, died: null, cause: null, kids: 0, kind: null };
    this.records.set(id, rec);
    const f = {
      id, g, T, rec, gen, x, y, vx: 0, vy: 0, face: this.rng() < 0.5 ? -1 : 1,
      age: ageFrac * T.mature * 1.5, energy: 0, breedCd: 4 + this.rng() * 6,
      wx: x, wy: T.homeY, wt: 0, mode: "wander", len: T.len, ht: T.ht, mass: T.mass, cap: T.cap, digest: 0,
    };
    this._grow(f);
    f.energy = energy == null ? f.cap * 0.7 : Math.min(energy, f.cap);
    this.fish.push(f);
    if (gen > this.maxGen) {
      this.maxGen = gen;
      if (MILESTONES.includes(gen)) this._event(`Generation ${gen} was born.`, "gen");
    }
    return f;
  }

  _grow(f) {
    const k = Math.min(1, 0.5 + (0.5 * f.age) / f.T.mature);
    f.len = Math.max(4, Math.round(f.T.len * k));
    f.ht = Math.max(2, Math.round(f.T.ht * k));
    f.mass = f.T.mass * k * k;
    f.cap = f.T.cap * k * k;
  }

  _event(text, type = "note") {
    this.events.push({ t: this.t, text, type });
    if (this.events.length > 80) this.events.shift();
  }

  canEat(a, b) { return a !== b && a.T.hunter && a.len >= 1.3 * b.len; }

  // 0 = blends into what is behind it, 1 = stands out.
  visibility(f) { return clamp01(colorDist(f.T.color, backdrop(f.y)) / 190); }

  step() {
    const r = this.rng;
    this.t += DT;
    this._spawnFood();

    this.fishGrid.clear();
    for (const f of this.fish) this.fishGrid.add(f);
    this.foodGrid.clear();
    for (const p of this.food) if (!p.gone) this.foodGrid.add(p);

    const babies = [];
    for (const f of this.fish) if (!f.dead) this._think(f, babies);
    for (const f of this.fish) if (!f.dead) this._move(f);

    // Deaths, then cleanup.
    for (const f of this.fish) {
      if (f.dead) continue;
      if (f.energy <= 0) this._die(f, "starved");
      else if (f.age > f.T.life) this._die(f, "old");
    }
    this.fish = this.fish.filter((f) => !f.dead);
    this.food = this.food.filter((p) => !p.gone);

    // Eggs sink, then hatch.
    for (const e of this.eggs) {
      e.t += DT;
      if (e.y < FLOOR - 3) e.y += 3 * DT;
      if (e.t >= e.hatch && this.fish.length < MAX_FISH) {
        const f = this._addFish(e.g, e.parents, e.gen, e.x, e.y, 0, e.energy);
        e.done = true;
        this.counts.born++;
        for (const pid of e.parents) { const p = this.records.get(pid); if (p) p.kids++; }
        this.effects.push({ type: "hatch", x: f.x, y: f.y, t: this.t });
      } else if (e.t > e.hatch + 20) e.done = true; // tank too full; the egg doesn't make it
    }
    this.eggs = this.eggs.filter((e) => !e.done);
    for (const b of babies) this.eggs.push(b);

    if (this.fish.length === 0 && this.eggs.length === 0) {
      this._event("Every fish died. A new batch of fish was added.", "reset");
      this._founders();
    }

    this.effects = this.effects.filter((e) => this.t - e.t < 1.2);
    const tick = Math.round(this.t / DT);
    if (tick % 30 === 0) this._classify(false);
    if (tick % 300 === 0) this._prune();
    if (tick % 360 === 0) this._snapshot();
  }

  advance(seconds) {
    const n = Math.round(seconds / DT);
    for (let i = 0; i < n; i++) this.step();
  }

  _spawnFood() {
    const r = this.rng;
    if (this.food.length > 260) return;
    const rate = 7.5; // food items per second across the whole tank
    const share = this.surfaceShare();
    if (r() < rate * share * DT) {
      const x = clamp(this.feederX() + gauss(r) * 40, 6, W - 6);
      this.food.push({ x, y: SURFACE + 1 + r() * 4, vy: 4 + r() * 5, e: 5, kind: "plankton", age: 0, life: 70, settled: false, ph: r() * 6.28 });
    }
    if (r() < rate * (1 - share) * DT) {
      const px = this.plants[Math.floor(r() * this.plants.length)];
      this.food.push({ x: clamp(px + gauss(r) * 6, 4, W - 4), y: FLOOR - 6 - r() * 26, vy: -(1.5 + r() * 2), top: FLOOR - 40 - r() * 60, e: 4.5, kind: "algae", age: 0, life: 45, settled: false, ph: r() * 6.28 });
    }
    for (const p of this.food) {
      p.age += DT;
      if (p.age > p.life) { p.gone = true; continue; }
      p.x += Math.sin(this.t * 0.9 + p.ph) * 2.5 * DT;
      if (p.kind === "algae") { if (p.y > p.top) p.y += p.vy * DT; }
      else if (!p.settled) {
        p.y += p.vy * DT;
        if (p.y >= FLOOR - 2) { p.y = FLOOR - 2; p.settled = true; p.age = Math.max(p.age, p.life - 30); }
      }
    }
  }

  _think(f, babies) {
    const T = f.T, r = this.rng;
    f.age += DT;
    if (f.breedCd > 0) f.breedCd -= DT;
    if (f.digest > 0) f.digest -= DT;
    this._grow(f);

    let tx = f.wx, ty = f.wy, want = T.max * 0.3, mode = "wander";
    let sepX = 0, sepY = 0, crowd = 0;

    // Look around: predators to flee, fish to eat, mates, crowding.
    let threat = null, threatD = Infinity, prey = null, preyScore = 0, mate = null, mateD = Infinity;
    const hungry = f.energy < f.cap * 0.8 && f.digest <= 0;
    const ready = this._ready(f);
    this.fishGrid.query(f.x, f.y, T.sense, (o) => {
      if (o === f || o.dead) return;
      const dx = o.x - f.x, dy = o.y - f.y, d = Math.hypot(dx, dy);
      if (d > T.sense) return;
      if (d < (f.len + o.len) / 3 && d > 0.01) { sepX -= dx / d; sepY -= dy / d; }
      if (d < 28 && geneDistance(f.g, o.g) < 0.16) crowd++;
      if (this.canEat(o, f) && d < threatD) { threat = o; threatD = d; }
      if (hungry && T.hunter && this.canEat(f, o) && d < T.sense * (0.3 + 0.7 * this.visibility(o))) {
        const s = ((o.energy * 0.5 + o.mass * 10) * T.meatEff) / (d + 12);
        if (s > preyScore) { preyScore = s; prey = o; }
      }
      if (ready && d < mateD && this._ready(o) && this._compatible(f, o)) { mate = o; mateD = d; }
    });

    if (threat) {
      mode = "flee"; want = T.max;
      tx = f.x + (f.x - threat.x) * 4; ty = f.y + (f.y - threat.y) * 4;
      if (ty > FLOOR - 4 || ty < SURFACE + 4) tx += (f.x < W / 2 ? 1 : -1) * 60; // cornered: run sideways
    } else {
      let best = null, bestScore = preyScore;
      if (hungry) {
        this.foodGrid.query(f.x, f.y, T.sense, (p) => {
          if (p.gone) return;
          const d = Math.hypot(p.x - f.x, p.y - f.y);
          if (d > T.sense) return;
          const s = (p.e * T.plantEff) / (d + 12);
          if (s > bestScore) { bestScore = s; best = p; }
        });
      }
      if (best) {
        mode = "feed"; want = T.max * 0.65; tx = best.x; ty = best.y;
        if (Math.hypot(best.x - f.x, best.y - f.y) < f.len / 2 + 2) {
          best.gone = true;
          f.energy = Math.min(f.cap, f.energy + best.e * T.plantEff);
        }
      } else if (prey) {
        mode = "hunt"; want = T.max; tx = prey.x; ty = prey.y;
        if (Math.hypot(prey.x - f.x, prey.y - f.y) < (f.len + prey.len) / 4 + 1) {
          f.energy = Math.min(f.cap, f.energy + (prey.energy * 0.5 + prey.mass * 10) * T.meatEff);
          f.digest = 5;
          this._die(prey, "eaten", f);
        }
      } else if (mate) {
        mode = "court"; want = T.max * 0.5; tx = mate.x; ty = mate.y;
        if (mateD < (f.len + mate.len) / 2 + 2 && f.id < mate.id) this._spawn(f, mate, babies);
      } else {
        f.wt -= DT;
        if (f.wt <= 0 || Math.hypot(f.wx - f.x, f.wy - f.y) < 6) {
          f.wx = clamp(f.x + gauss(r) * 90, 12, W - 12);
          f.wy = clamp(T.homeY + gauss(r) * 14, SURFACE + 6, FLOOR - 6);
          f.wt = 3 + r() * 5;
        }
      }
    }
    f.mode = mode;
    // Lookalikes want the same food and space, so a crowd of them wears every member down.
    f.crowd = crowd;
    f.energy -= Math.max(0, crowd - 2) * 0.1 * f.mass * DT;
    let dx = tx - f.x, dy = ty - f.y;
    const d = Math.hypot(dx, dy) || 1;
    let dvx = (dx / d) * want + sepX * 8, dvy = (dy / d) * want * 0.7 + sepY * 8;
    if (mode === "wander" && d < 10) { dvx *= d / 10; dvy *= d / 10; }
    const k = Math.min(1, T.agility * DT);
    f.vx += (dvx - f.vx) * k;
    f.vy += (dvy - f.vy) * k;
  }

  _move(f) {
    const T = f.T;
    // Down among the rocks and plants, long bodies can't open up. Round fish handle the clutter.
    const top = f.y > FLOOR - REEF ? T.max * (1 - 0.5 * f.g[G.shape]) : T.max;
    const sp = Math.hypot(f.vx, f.vy);
    if (sp > top) { f.vx *= top / sp; f.vy *= top / sp; }
    f.x += f.vx * DT; f.y += f.vy * DT;
    const hx = f.len / 2 + 2, hy = f.ht / 2 + 1;
    if (f.x < hx) { f.x = hx; f.vx = Math.abs(f.vx) * 0.3; }
    if (f.x > W - hx) { f.x = W - hx; f.vx = -Math.abs(f.vx) * 0.3; }
    if (f.y < SURFACE + hy) { f.y = SURFACE + hy; f.vy = 0; }
    if (f.y > FLOOR - hy) { f.y = FLOOR - hy; f.vy = 0; }
    if (f.vx > 1.5) f.face = 1; else if (f.vx < -1.5) f.face = -1;
    const s = sp / 50;
    f.energy -= (T.basal * (f.mass / T.mass) + 0.9 * f.mass * s * s + T.brain) * DT;
  }

  _ready(f) { return f.breedCd <= 0 && f.age > f.T.mature && f.energy > f.cap * 0.6 && this.fish.length + this.eggs.length < MAX_FISH; }

  _compatible(a, b) {
    const picky = (a.g[G.picky] + b.g[G.picky]) / 2;
    return geneDistance(a.g, b.g) < 0.12 + 0.5 * (1 - picky);
  }

  _spawn(a, b, out) {
    const r = this.rng;
    const pay = (f) => { const c = f.cap * 0.32; f.energy -= c; f.breedCd = 10 + r() * 6; return c; };
    const total = (pay(a) + pay(b)) * 0.85;
    const n = 1 + Math.round(((a.g[G.clutch] + b.g[G.clutch]) / 2) * 4);
    const gen = Math.max(a.gen, b.gen) + 1;
    for (let i = 0; i < n; i++) {
      const g = mutate(crossover(a.g, b.g, r), r);
      out.push({ x: (a.x + b.x) / 2 + gauss(r) * 3, y: (a.y + b.y) / 2 + gauss(r) * 2, g, parents: [a.id, b.id], gen, energy: total / n, t: 0, hatch: 4 + r() * 2 });
    }
  }

  _die(f, cause, by = null) {
    if (f.dead) return;
    f.dead = true;
    f.rec.died = this.t;
    f.rec.cause = cause;
    if (by) f.rec.by = by.id;
    this.counts[cause]++;
    if (cause === "eaten") this.effects.push({ type: "bite", x: f.x, y: f.y, t: this.t });
    else {
      const n = 1 + Math.round(f.mass * 1.5);
      for (let i = 0; i < n; i++) this.food.push({ x: f.x + gauss(this.rng) * 3, y: f.y, vy: 3 + this.rng() * 3, e: 3.5, kind: "bit", age: 0, life: 50, settled: false, ph: this.rng() * 6.28 });
    }
  }

  // Group fish into kinds by how alike they look, keeping ids stable between passes.
  _classify(initial) {
    const alive = [...this.kinds.values()].filter((k) => !k.gone);
    const loose = [];
    const members = new Map(alive.map((k) => [k.id, []]));
    for (const f of this.fish) {
      let best = null, bd = KIND_THRESHOLD;
      for (const k of alive) { const d = geneDistance(f.g, k.g); if (d < bd) { bd = d; best = k; } }
      if (best) members.get(best.id).push(f); else loose.push(f);
    }
    const groups = [];
    for (const f of loose) {
      const grp = groups.find((g) => geneDistance(g[0].g, f.g) < KIND_THRESHOLD);
      if (grp) grp.push(f); else groups.push([f]);
    }
    for (const grp of groups) {
      if (grp.length < 3) continue;
      const k = { id: this.nextKind++, g: centroid(grp), name: "", since: this.t, peak: 0, count: 0, gone: false, pending: null };
      k.name = describe(k.g);
      k.namedG = k.g;
      k.tag = this._tag(k.name, k.id);
      this.kinds.set(k.id, k);
      members.set(k.id, grp);
      if (!initial) this._event(`A new kind of fish appeared: ${kindLabel(k)}.`, "new");
    }
    for (const [id, list] of members) {
      const k = this.kinds.get(id);
      k.count = list.length;
      for (const f of list) f.rec.kind = id;
      if (list.length) {
        if (k.tag > 1) k.tag = this._tag(k.name, k.id);
        k.g = centroid(list);
        k.last = this.t;
        k.peak = Math.max(k.peak, list.length);
        // Rename only after a real, lasting change, so names don't flicker at color boundaries.
        const name = describe(k.g);
        if (name !== k.name && geneDistance(k.g, k.namedG) > 0.09) {
          if (!k.pending || k.pending.name !== name) k.pending = { name, since: this.t };
          else if (this.t - k.pending.since > 15) {
            const before = kindLabel(k);
            k.name = name; k.namedG = k.g; k.pending = null; k.tag = this._tag(name, k.id);
            this._event(`The ${before} have turned into ${kindLabel(k)}.`, "change");
          }
        } else k.pending = null;
      } else if (this.t - (k.last ?? 0) > 6) {
        k.gone = true;
        k.ended = this.t;
        if (k.peak >= 3) this._event(`The last of the ${kindLabel(k)} died out.`, "gone");
      }
    }
    // Fish too unusual for any kind keep their nearest kind for color-coding only.
    for (const f of loose) if (f.rec.kind == null || this.kinds.get(f.rec.kind)?.gone) f.rec.kind = null;
  }

  // Two living kinds can earn the same name; number the later ones.
  _tag(name, id) {
    let tag = 1;
    const taken = new Set([...this.kinds.values()].filter((k) => !k.gone && k.id !== id && k.name === name).map((k) => k.tag));
    while (taken.has(tag)) tag++;
    return tag;
  }

  liveKinds() { return [...this.kinds.values()].filter((k) => !k.gone && k.count > 0).sort((a, b) => b.count - a.count); }

  // The fish that best stands for a kind right now.
  representative(kind) {
    let best = null, bd = Infinity;
    for (const f of this.fish) if (f.rec.kind === kind.id) { const d = geneDistance(f.g, kind.g); if (d < bd) { bd = d; best = f; } }
    return best;
  }

  _snapshot() {
    const top = this.liveKinds()[0];
    if (!top) return;
    const rep = this.representative(top);
    this.history.push({ t: this.t, g: (rep ? rep.g : top.g).slice(), name: kindLabel(top), count: top.count, pop: this.fish.length, gen: this.maxGen });
    if (this.history.length > 60) this.history.splice(1, 1);
  }

  // Keep records for living fish, eggs, and two generations of their ancestors.
  _prune() {
    const keep = new Set();
    const walk = (id, depth) => {
      if (keep.has(id) && depth > 0) return;
      keep.add(id);
      if (depth >= 2) return;
      const r = this.records.get(id);
      if (r) for (const p of r.parents) walk(p, depth + 1);
    };
    for (const f of this.fish) walk(f.id, 0);
    for (const e of this.eggs) for (const p of e.parents) walk(p, 1);
    for (const id of this.records.keys()) if (!keep.has(id) && this.t - (this.records.get(id).died ?? this.t) > 30) this.records.delete(id);
  }

  fishById(id) { return this.fish.find((f) => f.id === id) || null; }

  stats() {
    return { t: this.t, pop: this.fish.length, eggs: this.eggs.length, kinds: this.liveKinds().length, gen: this.maxGen, ...this.counts };
  }
}

export function kindLabel(k) { return `${k.name}s${k.tag > 1 ? ` (${k.tag})` : ""}`; }

function centroid(list) {
  const g = new Array(N).fill(0);
  for (let i = 0; i < N; i++) {
    if (CIRCULAR.has(i)) {
      let sx = 0, sy = 0;
      for (const f of list) { sx += Math.cos(f.g[i] * 2 * Math.PI); sy += Math.sin(f.g[i] * 2 * Math.PI); }
      g[i] = wrap01(Math.atan2(sy, sx) / (2 * Math.PI));
    } else {
      for (const f of list) g[i] += f.g[i];
      g[i] /= list.length;
    }
  }
  return g;
}
