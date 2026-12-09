// Evolving fish tank. Each fish carries two things it passes on to its babies:
//   - a genome of numbers in [0, 1] for its body: size, body plan, fins, colors, pattern,
//     mouth, extra parts like whiskers or a lure, diet, clutch size and mate choice;
//   - a small neural network (its brain) that turns what it senses into where it swims.
// Nobody trains the brains. Fish that steer well eat, survive and breed, and their babies get
// a mix of both parents' genes and brain wiring plus small mutations. That is neuroevolution:
// learning by natural selection. Each body part helps in a particular spot (whiskers find food
// buried in the sand, lures pull in plankton in deep water, spines put hunters off), so
// different kinds of fish can live side by side.
// Everything here is deterministic for a given seed. Rendering lives in ../app.js.

export const W = 480, H = 270, SURFACE = 12, FLOOR = 232;
export const DT = 1 / 30;
export const REEF = 56; // depth band above the floor that counts as cluttered reef
export const MAX_FISH = 80;
let LOWPOP = 30, LOWREADY = 0.4, SICK = 2.5, YOLK = 0.3, GRACE = 20, CLUTCH = 3, CAPK = 36, LIFE0 = 70, LIFE1 = 50, FOUNDER_GROUPS = 6;

// [key, label, low end, high end]. Empty ends mean the gene picks from a list.
export const GENES = [
  ["size", "Size", "small", "big"],
  ["plan", "Body plan", "", ""],
  ["shape", "Build", "chunky", "slim"],
  ["tail", "Tail", "short", "long"],
  ["tailForm", "Tail shape", "", ""],
  ["fin", "Fins", "low", "tall"],
  ["hue", "Color", "", ""],
  ["light", "Shade", "dark", "pale"],
  ["hue2", "Accent", "", ""],
  ["pattern", "Pattern", "", ""],
  ["patternAmt", "Pattern strength", "faint", "bold"],
  ["eye", "Eyes", "small", "big"],
  ["mouth", "Mouth", "", ""],
  ["whisker", "Whiskers", "", ""],
  ["lure", "Lure", "", ""],
  ["spines", "Spines", "", ""],
  ["ribbon", "Ribbon fins", "", ""],
  ["frill", "Head frill", "", ""],
  ["speed", "Muscle", "lazy", "strong"],
  ["sense", "Senses", "dull", "sharp"],
  ["hunter", "Diet", "plankton", "other fish"],
  ["clutch", "Clutch", "few eggs", "many eggs"],
  ["picky", "Mate choice", "anyone", "own kind"],
];
export const G = Object.fromEntries(GENES.map(([k], i) => [k, i]));
const N = GENES.length;
const CIRCULAR = new Set([G.hue, G.hue2]);

export const PLANS = ["torpedo", "disc", "eel", "puffer", "kite", "flat", "shark", "seahorse", "angler", "boxfish", "swordfish", "lionfish", "ray", "catfish"];
export const MOUTHS = ["plain", "snout", "underbite", "sucker"];
export const PATTERNS = ["plain", "striped", "spotted", "saddled", "banded"];
export const TAIL_FORMS = ["round", "fan", "forked"];
const PART_AT = { whisker: 0.6, lure: 0.7, spines: 0.65, ribbon: 0.65, frill: 0.65 };
export const PARTS = Object.keys(PART_AT);

export const planName = (g) => PLANS[Math.min(PLANS.length - 1, Math.floor(g[G.plan] * PLANS.length))];
export const mouthName = (g) => MOUTHS[Math.min(MOUTHS.length - 1, Math.floor(g[G.mouth] * MOUTHS.length))];
export const hasPart = (g, part) => g[G[part]] > PART_AT[part];
export function patternName(g) { return g[G.patternAmt] < 0.25 ? "plain" : PATTERNS[Math.min(4, Math.floor(g[G.pattern] * 5))]; }
export function tailName(g) { return TAIL_FORMS[Math.min(2, Math.floor(g[G.tailForm] * 3))]; }

// How each body plan moves. reef = top-speed multiplier among the rocks and plants.
const PLAN_STATS = {
  torpedo: { len: 1, ht: 0.36, speed: 1.3, agility: 0.9, reef: 0.7 },
  disc: { len: 0.85, ht: 0.84, speed: 0.9, agility: 1.5, reef: 1 },
  eel: { len: 1.5, ht: 0.15, speed: 0.85, agility: 1, reef: 1.1 },
  puffer: { len: 0.8, ht: 0.74, speed: 0.72, agility: 1.1, reef: 0.95 },
  kite: { len: 0.8, ht: 0.7, speed: 0.85, agility: 1.4, reef: 0.95 },
  flat: { len: 1, ht: 0.4, speed: 0.82, agility: 0.85, reef: 1 },
  shark: { len: 1.2, ht: 0.3, speed: 1.35, agility: 0.85, reef: 0.7 },
  seahorse: { len: 0.5, ht: 1.5, speed: 0.5, agility: 1.3, reef: 1.15 },
  angler: { len: 0.85, ht: 0.62, speed: 0.62, agility: 0.85, reef: 0.9 },
  boxfish: { len: 0.75, ht: 0.62, speed: 0.7, agility: 1.2, reef: 1.05 },
  swordfish: { len: 1.4, ht: 0.25, speed: 1.5, agility: 0.8, reef: 0.65 },
  lionfish: { len: 0.8, ht: 0.55, speed: 0.72, agility: 1, reef: 1 },
  ray: { len: 1.1, ht: 0.5, speed: 1, agility: 1.15, reef: 1.05 },
  catfish: { len: 1.1, ht: 0.32, speed: 0.9, agility: 1, reef: 1.1 },
};
// What makes each newer body plan worth having (the first six have theirs in the code below).
//   shark: can swallow fish closer to its own size. angler: a huge mouth, even more so.
//   seahorse: hides in the kelp. boxfish: armored. lionfish: venomous spines, but showy.
//   swordfish: fastest in open water. ray: hides on the sand and feels buried food.
//   catfish: feels buried food with its barbels and gets more from it.

// ---------- the brain ----------
// Inputs are what the fish senses, scaled to about -1..1. Directions are "how far left or
// right / up or down", divided by how far the fish can see.
export const BRAIN_IN = [
  "Food left or right", "Food up or down",
  "Hunter left or right", "Hunter up or down",
  "Mate left or right", "Mate up or down",
  "Hunger", "Depth",
];
export const BRAIN_OUT = ["Swim left or right", "Swim up or down", "Speed"];
const NI = BRAIN_IN.length + 1; // plus a constant bias input
export const NH = 4;
const NO = BRAIN_OUT.length;
const SKIP = NI * NH + (NH + 1) * NO; // direct sense-to-output wires start here
export const NW = SKIP + NI * NO;

export function think(w, input, hidden, out) {
  for (let j = 0; j < NH; j++) {
    let s = 0;
    for (let i = 0; i < NI; i++) s += w[j * NI + i] * input[i];
    hidden[j] = dtanh(s);
  }
  const o0 = NI * NH;
  for (let k = 0; k < NO; k++) {
    const b = o0 + k * (NH + 1);
    let s = w[b + NH];
    for (let j = 0; j < NH; j++) s += w[b + j] * hidden[j];
    for (let i = 0; i < NI; i++) s += w[SKIP + k * NI + i] * input[i];
    out[k] = k < 2 ? dtanh(s) : 1 / (1 + dexp(-s));
  }
  return out;
}

// Weight from input i to hidden j, and from hidden j to output k (for drawing the brain).
export const wIn = (w, i, j) => w[j * NI + i];
export const wOut = (w, j, k) => w[NI * NH + k * (NH + 1) + j];
export const wSkip = (w, i, k) => w[SKIP + k * NI + i];
// The raw sum each swimming control adds up before its curve squashes it (for drawing only).
export function outputSums(w, input, hidden) {
  const sums = [];
  for (let k = 0; k < NO; k++) {
    const b = NI * NH + k * (NH + 1);
    let s = w[b + NH];
    for (let j = 0; j < NH; j++) s += w[b + j] * hidden[j];
    for (let i = 0; i < NI; i++) s += w[SKIP + k * NI + i] * input[i];
    sums.push(s);
  }
  return sums;
}

function randomBrain(rng) {
  const w = new Array(NW);
  for (let i = 0; i < NW; i++) w[i] = gauss(rng) * (i < SKIP ? 0.5 : 0.9);
  // Every fish is born with an urge to swim, but not with any idea of where to go.
  w[NI * NH + 2 * (NH + 1) + NH] = 0.8 + gauss(rng) * 0.4;
  return w;
}

// Each hidden neuron comes whole from one parent, so working circuits stay together.
export function crossoverBrain(a, b, rng) {
  const w = a.slice();
  for (let j = 0; j < NH; j++) {
    if (rng() < 0.5) continue;
    for (let i = 0; i < NI; i++) w[j * NI + i] = b[j * NI + i];
    for (let k = 0; k < NO; k++) w[NI * NH + k * (NH + 1) + j] = b[NI * NH + k * (NH + 1) + j];
  }
  for (let k = 0; k < NO; k++) {
    if (rng() < 0.5) continue;
    w[NI * NH + k * (NH + 1) + NH] = b[NI * NH + k * (NH + 1) + NH];
    for (let i = 0; i < NI; i++) w[SKIP + k * NI + i] = b[SKIP + k * NI + i];
  }
  return w;
}

export function mutateBrain(w, rng, rate = 0.04, sd = 0.4) {
  for (let i = 0; i < w.length; i++) {
    const r = rng();
    if (r < 0.006) w[i] = gauss(rng);
    else if (r < rate) w[i] = clamp(w[i] + gauss(rng) * sd, -4, 4);
  }
  return w;
}

// ---------- helpers ----------
// ---------- math that gives the same answer in every browser ----------
// Math.sin, Math.exp and friends may round differently from one JavaScript engine to the
// next, and over thousands of steps that tiny difference grows into a different tank. These
// versions use only + - * / and sqrt, which every engine computes exactly the same way, so
// a tank's link replays the same in Chrome, Safari, Firefox and the tests.
const TAU = 2 * Math.PI, HALF_PI = Math.PI / 2, LN2 = 0.6931471805599453;
function dsin(x) {
  x -= Math.round(x / TAU) * TAU; // now in [-pi, pi]
  if (x > HALF_PI) x = Math.PI - x; else if (x < -HALF_PI) x = -Math.PI - x;
  const x2 = x * x;
  let term = x, sum = x;
  for (let n = 1; n <= 8; n++) { term *= -x2 / ((2 * n) * (2 * n + 1)); sum += term; }
  return sum;
}
const dcos = (x) => dsin(x + HALF_PI);
function dexp(x) {
  x = x < -60 ? -60 : x > 60 ? 60 : x;
  const k = Math.round(x / LN2), r = x - k * LN2;
  let term = 1, sum = 1;
  for (let n = 1; n <= 14; n++) { term *= r / n; sum += term; }
  for (let i = 0; i < k; i++) sum *= 2;
  for (let i = 0; i > k; i--) sum /= 2;
  return sum;
}
function dtanh(x) {
  if (x > 19) return 1;
  if (x < -19) return -1;
  const e = dexp(2 * x);
  return (e - 1) / (e + 1);
}
function dlog(x) {
  let k = 0;
  while (x >= 2) { x /= 2; k++; }
  while (x < 1) { x *= 2; k--; }
  const z = (x - 1) / (x + 1), z2 = z * z;
  let term = z, sum = z;
  for (let n = 3; n <= 41; n += 2) { term *= z2; sum += term / n; }
  return 2 * sum + k * LN2;
}
function datan(x) {
  if (x < 0) return -datan(-x);
  if (x > 1) return HALF_PI - datan(1 / x);
  // Halve the angle twice so the series converges fast.
  for (let i = 0; i < 2; i++) x = x / (1 + Math.sqrt(1 + x * x));
  const x2 = x * x;
  let term = x, sum = x;
  for (let n = 3; n <= 31; n += 2) { term *= -x2; sum += term / n; }
  return 4 * sum;
}
function datan2(y, x) {
  if (x > 0) return datan(y / x);
  if (x < 0) return datan(y / x) + (y >= 0 ? Math.PI : -Math.PI);
  return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;
}
const dhypot = (x, y) => Math.sqrt(x * x + y * y);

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
  return Math.sqrt(-2 * dlog(u)) * dcos(2 * Math.PI * rng());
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

function backdrop(y) { return y > FLOOR - 16 ? SAND : waterColor(y); }

function colorDist(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

// Body and costs that follow from the genome. Lengths are tank pixels, speeds px/s.
export function traits(g) {
  const plan = planName(g), P = PLAN_STATS[plan];
  const parts = Object.fromEntries(PARTS.map((p) => [p, hasPart(g, p)]));
  const nParts = PARTS.filter((p) => parts[p]).length;
  const len = clamp(Math.round((6 + 24 * g[G.size]) * P.len), 5, 44);
  const ht = Math.max(2, Math.round(len * P.ht * (1.15 - 0.3 * g[G.shape])));
  // Upkeep follows overall size, not outline, so no body plan is cheap by default.
  const mass = 0.35 + 1.65 * g[G.size];
  const max = (20 + 48 * g[G.speed]) * P.speed * (0.85 + 0.3 * g[G.shape]) * (0.85 + 0.3 * g[G.tail]) * (0.85 + 0.35 * g[G.size])
    * (parts.spines ? 0.9 : 1) * (parts.ribbon ? 0.92 : 1);
  const life = LIFE0 + LIFE1 * g[G.size];
  return {
    plan, parts, mouth: mouthName(g), len, ht, mass, max, life,
    agility: (1.6 + 2.4 * g[G.fin]) * P.agility * (parts.frill ? 1.35 : 1),
    reef: P.reef,
    sense: 33 + 88 * g[G.sense] + 20 * g[G.eye],
    mature: life * 0.12,
    cap: CAPK * mass,
    basal: 0.22 * mass,
    brain: 0.14 * g[G.sense] + 0.06 * g[G.eye] + 0.04 * (g[G.fin] + g[G.tail]) + 0.05 * nParts + (parts.lure ? 0.08 : 0),
    hunter: g[G.hunter] > 0.5,
    plantEff: 1 - 0.75 * g[G.hunter],
    meatEff: g[G.hunter] > 0.5 ? 0.5 + 2 * (g[G.hunter] - 0.5) : 0,
    color: bodyColor(g),
  };
}

// What a bite of food is worth to this fish. Mouths specialize.
const MOUTH_VALUE = {
  plain: { plankton: 1, algae: 1, floor: 1 },
  snout: { plankton: 1.4, algae: 0.85, floor: 0.8 },
  underbite: { plankton: 0.85, algae: 1.45, floor: 1 },
  sucker: { plankton: 0.7, algae: 1.15, floor: 1.7 },
};
const onFloor = (p) => p.settled || p.y > FLOOR - 8;
function foodValue(T, p) {
  const m = MOUTH_VALUE[T.mouth];
  const v = p.e * T.plantEff * (onFloor(p) ? m.floor : p.kind === "algae" ? m.algae : m.plankton);
  return T.plan === "catfish" && onFloor(p) ? v * 1.3 : v;
}

// Gene distance for "looks like the same kind". Body plan, mouth and parts count by class,
// so a fish with whiskers and one without are different, however close the raw numbers.
const KIND_WEIGHT = { size: 1, plan: 2.2, shape: 0.6, tail: 0.4, tailForm: 0.4, fin: 0.5, hue: 1.6, light: 1, hue2: 0.6, pattern: 0.8, patternAmt: 0.4, eye: 0.3, mouth: 0.6, whisker: 0.6, lure: 0.8, spines: 0.7, ribbon: 0.6, frill: 0.5, speed: 0.2, sense: 0.2, hunter: 1.2, clutch: 0.2, picky: 0.2 };
const WEIGHTS = GENES.map(([k]) => KIND_WEIGHT[k]);
const WSUM = WEIGHTS.reduce((a, b) => a + b, 0);
const KIND_THRESHOLD = 0.22;
export function geneDistance(a, b) {
  let s = 0;
  for (let i = 0; i < N; i++) {
    let d;
    if (i === G.plan) d = planName(a) === planName(b) ? 0 : 1;
    else if (i === G.mouth) d = mouthName(a) === mouthName(b) ? 0 : 1;
    else if (PART_AT[GENES[i][0]] != null) { const k = GENES[i][0]; d = hasPart(a, k) === hasPart(b, k) ? 0 : 1; }
    else {
      d = Math.abs(a[i] - b[i]);
      if (CIRCULAR.has(i)) d = Math.min(d, 1 - d) * 2;
    }
    s += WEIGHTS[i] * d * d;
  }
  return Math.sqrt(s / WSUM);
}

export function colorDistance(a, b) {
  const hd = (i) => { const d = Math.abs(a[i] - b[i]); return Math.min(d, 1 - d) * 2; };
  const sq = (v) => v * v;
  const s = 1.6 * sq(hd(G.hue)) + sq(a[G.light] - b[G.light]) + 0.6 * sq(hd(G.hue2)) + 0.8 * (patternName(a) === patternName(b) ? 0 : 1);
  return Math.sqrt(s / 4);
}

// ---------- names ----------
const HUE_NAMES = ["red", "coral", "amber", "gold", "lime", "green", "jade", "teal", "sky", "blue", "indigo", "violet", "plum", "pink"];
export function colorName(g, gene = G.hue) {
  const h = g[gene];
  const name = HUE_NAMES[Math.floor(wrap01(h + 0.5 / HUE_NAMES.length) * HUE_NAMES.length) % HUE_NAMES.length];
  if (gene !== G.hue) return name;
  if (g[G.light] < 0.22) return "dusky " + name;
  if (g[G.light] > 0.82) return "pale " + name;
  return name;
}
const PART_WORD = { lure: "lantern", spines: "spiky", whisker: "whiskered", ribbon: "ribbon", frill: "frilled" };
export function bodyNoun(g) {
  const big = g[G.size] > 0.55;
  const noun = { torpedo: big ? "torpedo" : "dart", disc: "disc", eel: "wriggler", puffer: "puff", kite: "kite", flat: "flapjack", shark: "shark", seahorse: "seahorse", angler: "angler", boxfish: "boxfish", swordfish: "swordfish", lionfish: "lionfish", ray: "ray", catfish: "catfish" }[planName(g)];
  return g[G.hunter] > 0.5 ? `toothy ${noun}` : noun;
}
export function describe(g) {
  const part = ["lure", "spines", "whisker", "ribbon", "frill"].find((p) => hasPart(g, p));
  const p = patternName(g);
  const lead = part ? PART_WORD[part] + " " : p === "plain" ? "" : p + " ";
  return `${lead}${colorName(g)} ${bodyNoun(g)}`;
}
export function kindLabel(k) { return `${k.name}${/fish$/.test(k.name) ? "" : /o$/.test(k.name) ? "es" : "s"}${k.tag > 1 ? ` (${k.tag})` : ""}`; }

// ---------- genomes ----------
function randomGenome(rng) {
  const g = new Array(N);
  for (let i = 0; i < N; i++) g[i] = rng();
  g[G.hunter] = rng() * 0.62; // most founders graze; hunting has to evolve or get lucky
  for (const p of PARTS) g[G[p]] = rng() * 0.85; // parts start uncommon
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
    if (r < 0.012) g[i] = rng(); // a rare big jump, like a new body plan
    else if (r < rate) g[i] = CIRCULAR.has(i) ? wrap01(g[i] + gauss(rng) * sd) : clamp01(g[i] + gauss(rng) * sd);
  }
  return g;
}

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
const SKILL_MILESTONES = [[0.3, "The brains are getting better: almost a third of the fish that see food now swim straight at it."], [0.45, "Nearly half of the fish that see food now swim straight at it."], [0.6, "Most fish that see food now swim straight at it."]];

export class Tank {
  // The options exist for tuning experiments; the page always uses the defaults.
  constructor({ seed = 1, foodRate = 18, readyAt = 0.75, capK = 16, life = [45, 35], groups = 10, sick = 2.5, yolk = 0.3, grace = 20, clutch = 3, lowPop = 30, lowReady = 0.4 } = {}) {
    LOWPOP = lowPop; LOWREADY = lowReady;
    YOLK = yolk; GRACE = grace; CLUTCH = clutch;
    SICK = sick;
    FOUNDER_GROUPS = groups;
    [LIFE0, LIFE1] = life;
    CAPK = capK;
    this.seed = seed >>> 0;
    this.foodRate = foodRate;
    this.readyAt = readyAt;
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
    this.effects = [];
    this.maxGen = 0;
    this.counts = { born: 0, eaten: 0, starved: 0, old: 0 };
    this.best = [];
    // Skill tracking: of the fish that can see food, how many are swimming toward it.
    this.aim = { seen: 0, toward: 0, threat: 0, away: 0 };
    this.skill = [];
    this.skillHit = 0;
    this.fishGrid = new Grid(32);
    this.foodGrid = new Grid(32);
    this.input = new Array(NI).fill(0);
    this.out = new Array(NO).fill(0);
    const r = this.rng;
    const nPlants = 3 + Math.floor(r() * 3);
    this.plants = Array.from({ length: nPlants }, (_, i) => Math.round(((i + 0.25 + r() * 0.5) / nPlants) * (W - 40) + 20));
    this.feedPhase = r() * Math.PI * 2;
    this.seasonPhase = r() * Math.PI * 2;
    this.batches = 0;
    this._founders();
    for (let i = 0; i < 9; i++) this._bloom(true);
    this._classify(true);
    this._snapshot();
  }


  _founders() {
    const r = this.rng;
    this.batches++;
    for (let k = 0; k < FOUNDER_GROUPS; k++) {
      const base = randomGenome(r);
      for (let i = 0; i < 6; i++) {
        // Founders share a look within each group, but every brain starts out random.
        this._addFish(vary(base, r, 0.03), randomBrain(r), [], 0, 30 + r() * (W - 60), SURFACE + 20 + r() * (FLOOR - SURFACE - 40), 0.3 + r() * 0.5);
      }
    }
  }

  _addFish(g, w, parents, gen, x, y, ageFrac = 0, energy = null) {
    const id = this.nextId++;
    const T = traits(g);
    const rec = { id, g, w, parents, gen, born: this.t, died: null, cause: null, kids: 0, kind: null, meals: 0 };
    this.records.set(id, rec);
    const f = {
      id, g, w, T, rec, gen, x, y, vx: 0, vy: 0, face: this.rng() < 0.5 ? -1 : 1,
      age: ageFrac * T.mature * 1.5, energy: 0, breedCd: 4 + this.rng() * 6, courtCd: 0,
      mode: "explore", len: T.len, ht: T.ht, mass: T.mass, cap: T.cap, digest: 0,
      hidden: new Array(NH).fill(0), act: new Array(NO).fill(0), sensed: new Array(NI).fill(0),
    };
    this._grow(f);
    f.energy = energy == null ? f.cap * 0.8 : Math.min(energy, f.cap);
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

  // Hunters need to be a good deal bigger than their prey, more so for spiny fish and puffers.
  canEat(a, b) {
    if (a === b || !a.T.hunter) return false;
    const pb = b.T.plan;
    let need = b.T.parts.spines ? 2.2 : pb === "puffer" ? 1.9 : pb === "lionfish" ? 2.1 : pb === "boxfish" ? 1.75 : 1.3;
    if (a.T.plan === "angler") need *= 0.72; else if (a.T.plan === "shark") need *= 0.85;
    return Math.sqrt(a.len * a.ht) >= need * Math.sqrt(b.len * b.ht);
  }

  nearPlant(f) { return f.y > FLOOR - 110 && this.plants.some((x) => Math.abs(x - f.x) < 10); }

  // 0 = blends into what is behind it, 1 = stands out.
  visibility(f) {
    let v = clamp01(colorDist(f.T.color, backdrop(f.y)) / 190);
    if (f.T.plan === "flat" && f.y > FLOOR - f.ht - 4) v *= 0.3; // lying on the sand
    if (f.T.plan === "kite" && this.nearPlant(f)) v *= 0.55; // tall fins among the kelp
    if (f.T.plan === "seahorse" && this.nearPlant(f)) v *= 0.3; // looks like a kelp stalk
    if (f.T.plan === "ray" && f.y > FLOOR - f.ht - 4) v *= 0.35; // flat on the sand
    if (f.T.plan === "lionfish") v = Math.min(1, v + 0.15); // bold warning stripes
    if (f.T.parts.ribbon) v = Math.min(1, v + 0.25); // showy, for mates and hunters alike
    if (f.T.parts.lure && f.y > SURFACE + 88) v = Math.min(1, v + 0.2); // the glow gives it away
    return v;
  }

  step() {
    this.t += DT;
    this.lures = this.fish.filter((f) => f.T.parts.lure && f.y > SURFACE + 88);
    // How common each body plan is right now, for the sickness rule in _move.
    this.planShare = {};
    for (const f of this.fish) this.planShare[f.T.plan] = (this.planShare[f.T.plan] || 0) + 1 / this.fish.length;
    this._spawnFood();

    this.fishGrid.clear();
    for (const f of this.fish) this.fishGrid.add(f);
    this.foodGrid.clear();
    for (const p of this.food) if (!p.gone) this.foodGrid.add(p);

    const babies = [];
    for (const f of this.fish) if (!f.dead) this._think(f, babies);
    for (const f of this.fish) if (!f.dead) this._move(f);

    for (const f of this.fish) {
      if (f.dead) continue;
      if (f.energy <= 0) this._die(f, "starved");
      else if (f.age > f.T.life) this._die(f, "old");
    }
    this.fish = this.fish.filter((f) => !f.dead);
    this.food = this.food.filter((p) => !p.gone);

    for (const e of this.eggs) {
      e.t += DT;
      if (e.y < FLOOR - 3) e.y += 3 * DT;
      if (e.t >= e.hatch && this.fish.length < MAX_FISH) {
        const f = this._addFish(e.g, e.w, e.parents, e.gen, e.x, e.y, 0, e.energy);
        // Babies hatch with a little yolk, so they get a fair chance to find their first meal.
        f.energy = Math.min(f.cap, f.energy + YOLK * f.cap);
        e.done = true;
        this.counts.born++;
        for (const pid of e.parents) { const p = this.records.get(pid); if (p) p.kids++; }
        this.effects.push({ type: "hatch", x: f.x, y: f.y, t: this.t });
      } else if (e.t > e.hatch + 20) e.done = true;
    }
    this.eggs = this.eggs.filter((e) => !e.done);
    for (const b of babies) this.eggs.push(b);

    if (this.fish.length + this.eggs.length < 4) this._rescue();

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

  // Plankton comes in blooms: a cloud of food appears somewhere in open water and drifts
  // slowly, so fish have to go and find it. Which depth the blooms favor shifts over time.
  _bloom(anywhere = false) {
    const r = this.rng;
    const deep = anywhere ? r() : clamp01(0.5 - 0.45 * dsin((2 * Math.PI * this.t) / 160 + this.seasonPhase) + gauss(r) * 0.22);
    const cx = 20 + r() * (W - 40), cy = SURFACE + 14 + deep * (FLOOR - SURFACE - 40);
    const n = 5 + Math.floor(r() * 6);
    for (let i = 0; i < n; i++) {
      this.food.push({ x: clamp(cx + gauss(r) * 9, 4, W - 4), y: clamp(cy + gauss(r) * 6, SURFACE + 3, FLOOR - 8), vy: 0.6 + r() * 1.2, e: 5, kind: "plankton", age: 0, life: 24 + r() * 14, settled: false, ph: r() * 6.28 });
    }
  }

  _algae() {
    const r = this.rng;
    const px = this.plants[Math.floor(r() * this.plants.length)];
    this.food.push({ x: clamp(px + gauss(r) * 6, 4, W - 4), y: FLOOR - 6 - r() * 32, vy: -(1.5 + r() * 2), top: FLOOR - 50 - r() * 75, e: 4.5, kind: "algae", age: 0, life: 45, settled: false, ph: r() * 6.28 });
  }

  _spawnFood() {
    const r = this.rng;
    // Plankton blooms more when fewer fish are grazing it, so a thin tank recovers and a
    // full tank has to compete.
    const rate = this.foodRate * (1.7 - (1.1 * this.fish.length) / MAX_FISH);
    if (this.food.length < 400) {
      if (r() < (rate * 0.6 / 7.5) * DT) this._bloom();
      if (r() < rate * 0.4 * DT) this._algae();
    }
    for (const p of this.food) {
      p.age += DT;
      if (p.age > p.life) { p.gone = true; continue; }
      p.x += dsin(this.t * 0.9 + p.ph) * 2 * DT;
      // A glowing lure in the darker water pulls nearby food toward it.
      if (!p.settled) for (const f of this.lures) {
        const lx = f.x + f.face * (f.len / 2 + 2), ly = f.y - f.ht / 2 - 2;
        const dx = lx - p.x, dy = ly - p.y, d = dhypot(dx, dy);
        if (d < 26 && d > 0.5) { p.x += (dx / d) * 6 * DT; p.y += (dy / d) * 6 * DT; }
      }
      if (p.kind === "algae") { if (p.y > p.top) p.y += p.vy * DT; }
      else if (!p.settled) {
        p.y += p.vy * DT;
        if (p.y >= FLOOR - 2) { p.y = FLOOR - 2; p.settled = true; p.age = Math.max(p.age, p.life - 35); }
      }
    }
  }

  _think(f, babies) {
    const T = f.T, r = this.rng;
    f.age += DT;
    if (f.breedCd > 0) f.breedCd -= DT;
    if (f.courtCd > 0) f.courtCd -= DT;
    if (f.digest > 0) f.digest -= DT;
    this._grow(f);

    // 1. Sense.
    let sepX = 0, sepY = 0, crowd = 0;
    let threat = null, threatD = Infinity, prey = null, preyScore = 0, mate = null, mateD = Infinity;
    const ready = this._ready(f);
    const hunting = T.hunter && f.digest <= 0;
    this.fishGrid.query(f.x, f.y, T.sense, (o) => {
      if (o === f || o.dead) return;
      const dx = o.x - f.x, dy = o.y - f.y, d = dhypot(dx, dy);
      if (d > T.sense) return;
      if (d < (f.len + o.len) / 3 && d > 0.01) { sepX -= dx / d; sepY -= dy / d; }
      if (d < 32 && geneDistance(f.g, o.g) < 0.18) crowd++;
      if (this.canEat(o, f) && d < threatD) { threat = o; threatD = d; }
      if (hunting && this.canEat(f, o) && d < T.sense * (0.3 + 0.7 * this.visibility(o))) {
        const s = ((o.energy * 0.5 + o.mass * 10) * T.meatEff) / (d + 12);
        if (s > preyScore) { preyScore = s; prey = o; }
      }
      if (ready && d < mateD && this._ready(o) && this._compatible(f, o)) { mate = o; mateD = d; }
    });
    let food = null, foodScore = 0;
    this.foodGrid.query(f.x, f.y, T.sense, (p) => {
      if (p.gone) return;
      const d = dhypot(p.x - f.x, p.y - f.y);
      // Food on the sand is half-buried: only whiskers find it from any distance.
      const feels = T.parts.whisker || T.plan === "catfish" || T.plan === "ray";
      const range = onFloor(p) && !feels ? T.sense * 0.3 : T.sense;
      if (d > range) return;
      const s = foodValue(T, p) / (d + 12);
      if (s > foodScore) { foodScore = s; food = p; }
    });

    // 2. Think. The brain gets the senses and decides where to swim.
    const inp = f.sensed;
    // Direction to each thing it notices, as a unit vector (0, 0 when it sees nothing).
    const dir = (o, i) => {
      const dx = o ? o.x - f.x : 0, dy = o ? o.y - f.y : 0, d = dhypot(dx, dy) || 1;
      inp[i] = o ? dx / d : 0; inp[i + 1] = o ? dy / d : 0;
    };
    // For a hunter, a fish it could eat counts as food if it is the better meal.
    const target = prey && preyScore > foodScore ? prey : food;
    f.aim = target; // only read by the 3D view, to give the fish a depth near what it's after
    dir(target, 0);
    dir(threat, 2);
    dir(mate, 4);
    inp[6] = 1 - 2 * clamp01(f.energy / f.cap);
    inp[7] = ((f.y - SURFACE) / (FLOOR - SURFACE)) * 2 - 1;
    inp[8] = 1;
    const out = think(f.w, inp, f.hidden, f.act);
    const want = out[2] * T.max;
    let dvx = out[0] * want, dvy = out[1] * want * 0.7;
    // A fish that bumps into the glass turns around and swims the other way for a moment.
    const edge = f.len / 2 + 4;
    if (f.turnT > 0) { f.turnT -= DT; dvx = f.turnDir * Math.max(want, T.max * 0.5); }
    else if ((f.x < edge && out[0] < 0) || (f.x > W - edge && out[0] > 0)) { f.turnT = 0.6; f.turnDir = f.x < W / 2 ? 1 : -1; }
    dvx += sepX * 6; dvy += sepY * 6;
    const k = Math.min(1, T.agility * DT);
    f.vx += (dvx - f.vx) * k;
    f.vy += (dvy - f.vy) * k;

    // How well is it steering? Count fish swimming within about 45 degrees of food they can see.
    const sp = dhypot(f.vx, f.vy);
    const toward = (o) => o && sp > 2 && ((o.x - f.x) * f.vx + (o.y - f.y) * f.vy) / (dhypot(o.x - f.x, o.y - f.y) * sp + 1e-9) > 0.7;
    if (target && f.energy < f.cap * 0.85) { this.aim.seen++; if (toward(target)) this.aim.toward++; }
    if (threat) { this.aim.threat++; if (sp > 2 && ((f.x - threat.x) * f.vx + (f.y - threat.y) * f.vy) > 0) this.aim.away++; }
    f.mode = threat && sp > 2 && ((f.x - threat.x) * f.vx + (f.y - threat.y) * f.vy) > 0 ? "flee"
      : toward(prey) ? "hunt" : toward(food) ? "feed" : toward(mate) ? "court" : "explore";

    // 3. Act on whatever it bumps into.
    // Food is eaten at the mouth, not anywhere along the body.
    const hx = f.x + f.face * f.len * 0.42, reach = Math.max(3, f.ht / 2 + 2) + (T.mouth === "snout" ? 2 : 0);
    if (food && dhypot(food.x - hx, food.y - f.y) < reach && f.energy < f.cap) {
      food.gone = true;
      f.energy = Math.min(f.cap, f.energy + foodValue(T, food));
      f.rec.meals++;
    }
    if (prey && !prey.dead && dhypot(prey.x - f.x, prey.y - f.y) < (f.len + prey.len) / 4 + 1) {
      f.energy = Math.min(f.cap, f.energy + (prey.energy * 0.5 + prey.mass * 10) * T.meatEff);
      f.digest = 5;
      f.rec.meals++;
      this._die(prey, "eaten", f);
    }
    // Like many real fish, they spawn near each other rather than touching.
    if (mate && f.courtCd <= 0 && mateD < 40 + (f.len + mate.len) / 2) {
      // Each picks the other with a chance that rises with flashy ribbon fins.
      const yes = (a) => r() < 0.35 + 0.65 * a.g[G.ribbon];
      if (yes(mate) && yes(f)) this._spawn(f, mate, babies);
      else { f.courtCd = 1.2; mate.courtCd = 1.2; }
    }

    // Lookalikes want the same food and space, so a crowd of them wears every member down.
    // Young fish are spared the crowding and sickness costs for their first few seconds.
    const grown = f.age >= GRACE;
    if (grown) f.energy -= Math.max(0, crowd - 2) * 0.2 * f.mass * DT;
    // Sickness spreads among fish of the same body plan, so whichever shape fills the tank
    // gets sick more often and rarer shapes get room to come back.
    const share = this.planShare[f.T.plan] || 0;
    if (grown && this.fish.length > 12) f.energy -= SICK * Math.max(0, share - 0.2) * f.mass * DT;
  }

  _move(f) {
    const T = f.T;
    const top = f.y > FLOOR - REEF ? T.max * T.reef : T.max;
    const sp = dhypot(f.vx, f.vy);
    if (sp > top) { f.vx *= top / sp; f.vy *= top / sp; }
    f.x += f.vx * DT; f.y += f.vy * DT;
    const hx = f.len / 2 + 2, hy = f.ht / 2 + 1;
    if (f.x < hx) { f.x = hx; f.vx = Math.abs(f.vx) * 0.3; }
    if (f.x > W - hx) { f.x = W - hx; f.vx = -Math.abs(f.vx) * 0.3; }
    if (f.y < SURFACE + hy) { f.y = SURFACE + hy; f.vy = 0; }
    if (f.y > FLOOR - hy) { f.y = FLOOR - hy; f.vy = 0; }
    if (f.vx > 1.5) f.face = 1; else if (f.vx < -1.5) f.face = -1;
    const s = sp / 62;
    f.energy -= (T.basal * (f.mass / T.mass) + 0.9 * f.mass * s * s + T.brain) * DT;
  }

  // Fish breed once they're well fed, but in a nearly empty tank a little less food will do.
  _ready(f) { return f.breedCd <= 0 && f.age > f.T.mature && f.energy > f.cap * (this.fish.length < LOWPOP ? LOWREADY : this.readyAt) && this.fish.length + this.eggs.length < MAX_FISH; }

  // Fish choose mates by color and pattern, like many real fish, so one population can carry
  // several body plans. Picky fish only accept close color matches.
  _compatible(a, b) {
    const picky = (a.g[G.picky] + b.g[G.picky]) / 2;
    return colorDistance(a.g, b.g) < 0.12 + 0.55 * (1 - picky);
  }

  _spawn(a, b, out) {
    const r = this.rng;
    const pay = (f) => { const c = f.cap * 0.32; f.energy -= c; f.breedCd = 7 + r() * 5; return c; };
    const total = (pay(a) + pay(b)) * 0.85;
    const n = 1 + Math.round(((a.g[G.clutch] + b.g[G.clutch]) / 2) * CLUTCH);
    const gen = Math.max(a.gen, b.gen) + 1;
    for (let i = 0; i < n; i++) {
      const g = mutate(crossover(a.g, b.g, r), r);
      const w = mutateBrain(crossoverBrain(a.w, b.w, r), r);
      out.push({ x: (a.x + b.x) / 2 + gauss(r) * 3, y: (a.y + b.y) / 2 + gauss(r) * 2, g, w, parents: [a.id, b.id], gen, energy: total / n, t: 0, hatch: 4 + r() * 2 });
    }
  }

  // When a tank nearly dies out, eggs laid earlier by its best eaters hatch, so what the
  // brains learned isn't lost. If there is nobody to draw on, a fresh batch arrives.
  _rescue() {
    const r = this.rng;
    const pool = this.best.filter((x) => x.meals > 0);
    if (pool.length < 2) {
      if (this.fish.length) return;
      this._event("Every fish died. A new batch of fish with fresh, untrained brains was added.", "reset");
      this._founders();
      this.skillHit = 0;
      return;
    }
    this._event("The tank nearly died out, but a few eggs hidden in the rocks hatched.", "reset");
    for (let i = 0; i < 10; i++) {
      const a = pool[Math.floor(r() * pool.length)], b = pool[Math.floor(r() * pool.length)];
      const g = mutate(crossover(a.g, b.g, r), r), w = mutateBrain(crossoverBrain(a.w, b.w, r), r);
      const gen = Math.max(a.gen, b.gen) + 1;
      const f = this._addFish(g, w, a === b ? [a.id] : [a.id, b.id], gen, 30 + r() * (W - 60), FLOOR - 12 - r() * 30, 0.3);
      this.counts.born++;
      this.effects.push({ type: "hatch", x: f.x, y: f.y, t: this.t });
    }
    this.best = [];
  }

  _die(f, cause, by = null) {
    if (f.dead) return;
    // Remember the best eaters of the last while, for _rescue.
    this.best.push({ id: f.id, g: f.g, w: f.w, gen: f.gen, meals: f.rec.meals / Math.max(10, f.age), t: this.t });
    this.best = this.best.filter((x) => this.t - x.t < 90).sort((a, b) => b.meals - a.meals).slice(0, 12);
    f.dead = true;
    f.rec.died = this.t;
    f.rec.cause = cause;
    if (by) f.rec.by = by.id;
    this.counts[cause]++;
    this.effects.push({ type: "death", x: f.x, y: f.y - f.ht / 2, t: this.t, cause });
    if (cause === "eaten") this.effects.push({ type: "bite", x: f.x, y: f.y, t: this.t });
    else {
      const n = 1 + Math.round(f.mass * 1.5);
      for (let i = 0; i < n; i++) this.food.push({ x: f.x + gauss(this.rng) * 3, y: f.y, vy: 3 + this.rng() * 3, e: 3.5, kind: "bit", age: 0, life: 50, settled: false, ph: this.rng() * 6.28 });
    }
  }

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
        // Rename only after a real, lasting change, so names don't flicker at boundaries.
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
    for (const f of loose) if (f.rec.kind == null || this.kinds.get(f.rec.kind)?.gone) f.rec.kind = null;
  }

  _tag(name, id) {
    let tag = 1;
    const taken = new Set([...this.kinds.values()].filter((k) => !k.gone && k.id !== id && k.name === name).map((k) => k.tag));
    while (taken.has(tag)) tag++;
    return tag;
  }

  liveKinds() { return [...this.kinds.values()].filter((k) => !k.gone && k.count > 0).sort((a, b) => b.count - a.count); }

  representative(kind) {
    let best = null, bd = Infinity;
    for (const f of this.fish) if (f.rec.kind === kind.id) { const d = geneDistance(f.g, kind.g); if (d < bd) { bd = d; best = f; } }
    return best;
  }

  // Share of fish that see food and swim straight at it, over the last snapshot window.
  _snapshot() {
    const a = this.aim;
    const skill = a.seen > 200 ? a.toward / a.seen : null;
    const dodge = a.threat > 60 ? a.away / a.threat : null;
    this.aim = { seen: 0, toward: 0, threat: 0, away: 0 };
    if (skill != null) {
      this.skill.push({ t: this.t, skill, dodge, gen: this.maxGen });
      if (this.skill.length > 150) this.skill.shift();
      // Milestones use a short average so one lucky window doesn't count.
      const recent = this.skill.slice(-3);
      const avg = recent.reduce((s, x) => s + x.skill, 0) / recent.length;
      while (this.skillHit < SKILL_MILESTONES.length && recent.length === 3 && avg >= SKILL_MILESTONES[this.skillHit][0]) {
        this._event(SKILL_MILESTONES[this.skillHit][1], "smart");
        this.skillHit++;
      }
    }
    const top = this.liveKinds()[0];
    if (!top) return;
    const rep = this.representative(top);
    this.history.push({ t: this.t, g: (rep ? rep.g : top.g).slice(), name: kindLabel(top), count: top.count, pop: this.fish.length, gen: this.maxGen });
    if (this.history.length > 60) this.history.splice(1, 1);
  }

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
    const last = this.skill[this.skill.length - 1];
    return { t: this.t, pop: this.fish.length, eggs: this.eggs.length, kinds: this.liveKinds().length, gen: this.maxGen, skill: last ? last.skill : null, ...this.counts };
  }
}

function centroid(list) {
  const g = new Array(N).fill(0);
  for (let i = 0; i < N; i++) {
    if (CIRCULAR.has(i)) {
      let sx = 0, sy = 0;
      for (const f of list) { sx += dcos(f.g[i] * 2 * Math.PI); sy += dsin(f.g[i] * 2 * Math.PI); }
      g[i] = wrap01(datan2(sy, sx) / (2 * Math.PI));
    } else {
      for (const f of list) g[i] += f.g[i];
      g[i] /= list.length;
    }
  }
  return g;
}
