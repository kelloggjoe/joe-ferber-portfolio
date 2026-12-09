import {
  Tank, W, H, SURFACE, FLOOR, DT, GENES, G, waterColor, SAND, bodyColor, accentColor,
  describe, patternName, tailName, colorName, mulberry32, traits, kindLabel,
  planName, mouthName, hasPart, PARTS, BRAIN_IN, BRAIN_OUT, NH, wIn, wOut, wSkip, outputSums,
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

// Body outline for each plan: how far the body reaches above and below the centre line at
// t (0 = tail end, 1 = nose), as a share of half the body height.
function profile(plan, t, shape) {
  const torp = (c, p) => (t < c ? 0.32 + 0.68 * Math.sin(((t / c) * Math.PI) / 2) : Math.sqrt(Math.max(0, 1 - Math.pow((t - c) / (1 - c), p))));
  const round = (c, lo) => Math.max(t < 0.12 ? lo : 0, Math.sqrt(Math.max(0, 1 - ((t - c) / (t < c ? c : 1 - c)) ** 2)));
  switch (plan) {
    case "disc": return [round(0.5, 0.3), round(0.5, 0.3)];
    case "puffer": return [round(0.55, 0.28), round(0.55, 0.28)];
    case "kite": { const v = t < 0.45 ? 0.3 + 0.7 * Math.sin(((t / 0.45) * Math.PI) / 2) : Math.pow(Math.max(0, 1 - Math.pow((t - 0.45) / 0.55, 1.5)), 0.6); return [v, v]; }
    case "eel": { const v = t < 0.22 ? 0.3 + 0.7 * (t / 0.22) : t > 0.9 ? Math.sqrt(Math.max(0, 1 - ((t - 0.9) / 0.1) ** 2)) : 1; return [v, v]; }
    case "flat": { const v = torp(0.55, 1.8); return [v * 1.5, v * 0.5]; }
    case "shark": { const v = t < 0.5 ? 0.22 + 0.78 * Math.sin(((t / 0.5) * Math.PI) / 2) : Math.pow(Math.max(0, 1 - Math.pow((t - 0.5) / 0.5, 1.15)), 0.75); return [v, v * 0.8]; }
    case "swordfish": { const v = t < 0.45 ? 0.2 + 0.8 * Math.sin(((t / 0.45) * Math.PI) / 2) : Math.pow(Math.max(0, 1 - Math.pow((t - 0.45) / 0.55, 1.2)), 0.7); return [v, v * 0.85]; }
    case "angler": { const head = Math.sqrt(Math.max(0, 1 - ((t - 0.64) / 0.36) ** 2)), body = t < 0.5 ? 0.3 + 0.45 * (t / 0.5) : 0; const v = Math.max(head, body); return [v * 0.95, v * 1.05]; }
    case "boxfish": { const e = Math.min(t * 1.4, 1 - t); const v = e < 0.12 ? 0.45 + 0.55 * (e / 0.12) : 1; return [v, v]; }
    case "lionfish": return [round(0.55, 0.32), round(0.55, 0.32)];
    case "ray": { const v = Math.max(0.1, t < 0.5 ? Math.pow(t / 0.5, 0.8) : Math.pow((1 - t) / 0.5, 0.6)); return [v * 1.25, v * 0.45]; }
    case "catfish": { const v = t > 0.72 ? 1 - ((t - 0.72) / 0.28) ** 2 * 0.45 : 0.3 + 0.7 * (t / 0.72); return [v * 0.9, v]; }
    default: { const v = torp(0.6, 1.6 + 2.4 * (1 - shape)); return [v, v]; }
  }
}

function fishSprite(g, len, ht, wag, id, flip) {
  const plan = planName(g), mouth = mouthName(g), shape = g[G.shape];
  if (plan === "seahorse") return seahorseSprite(g, len, ht, wag, id, flip);
  const has = Object.fromEntries(PARTS.map((p) => [p, hasPart(g, p)]));
  const amt = g[G.patternAmt], pattern = patternName(g), form = tailName(g);
  const hunter = g[G.hunter] > 0.5;

  const TL = { eel: 0.08, puffer: 0.2, shark: 0.34, swordfish: 0.26, angler: 0.18, boxfish: 0.14, lionfish: 0.2, ray: 0.75, catfish: 0.24 };
  const tl = Math.max(2, Math.round(len * (TL[plan] ?? 0.2 + 0.3 * g[G.tail])));
  const TH = { eel: 0.9, shark: 0.8, swordfish: 1.05, ray: 0.04, boxfish: 0.4, angler: 0.35, catfish: 0.45 };
  const tailHalf = Math.max(1, Math.round(ht * (TH[plan] ?? (0.32 + 0.38 * g[G.tail]) * (plan === "puffer" ? 0.7 : 1))));
  const fh = plan === "kite" ? Math.round(ht * (0.75 + 0.6 * g[G.fin]))
    : plan === "shark" || plan === "swordfish" ? Math.max(3, Math.round(ht * (0.7 + 0.4 * g[G.fin])))
    : plan === "lionfish" ? Math.max(4, Math.round(ht * (0.7 + 0.5 * g[G.fin])))
    : plan === "eel" || plan === "flat" || plan === "boxfish" || plan === "angler" || plan === "catfish" ? 1
    : plan === "ray" ? 0
    : Math.round(g[G.fin] * Math.max(1.5, ht * (plan === "puffer" ? 0.3 : 0.7)));
  const anal = plan === "kite" ? Math.round(fh * 0.8) : plan === "lionfish" ? Math.round(fh * 0.6) : plan === "flat" ? 1 : plan === "ray" ? 0 : ht >= 5 && plan !== "eel" ? 1 + Math.round(g[G.fin] * 1.5) : 0;
  const bill = plan === "swordfish" ? Math.max(3, Math.round(len * 0.32)) : 0;
  const barbels = plan === "catfish" ? Math.max(3, Math.round(len * 0.28)) : 0;
  const rib = has.ribbon ? Math.max(4, Math.round(len * 0.45)) : 0;
  const lureH = has.lure ? Math.max(4, Math.round(ht * 0.5) + 3) : 0;
  const prof0 = profile(plan, 0.5, shape);
  const upBody = (prof0[0] * ht) / 2, downBody = (prof0[1] * ht) / 2;
  const up = Math.ceil(Math.max(upBody + Math.max(fh + (has.spines ? 1 : 0), has.frill ? 3 : 0, lureH), tailHalf + 1.5)) + 2;
  const down = Math.ceil(Math.max(downBody + Math.max(anal, has.whisker ? 4 : 0, has.spines && plan === "puffer" ? 2 : 0, barbels * 0.6, plan === "lionfish" ? ht * 0.5 : 0) + 1, tailHalf + 1.5)) + 2;
  const bx0 = rib + tl + 2;
  const w = bx0 + len + 6 + bill + Math.round(barbels * 0.5), h = up + down + 1;
  const cy = up + 0.5;
  const px = new Uint8Array(w * h);
  const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c; };
  const get = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? px[y * w + x] : 0);

  // palette: 1 outline 2 dark 3 base 4 belly 5 accent 6 accent dark 7 eye white 8 pupil 9 fin
  // 10 shine 11 lure glow 12 spine
  const base = bodyColor(g), acc = accentColor(g);
  const pal = [null, mix(base, NAVY, 0.78), mix(base, [20, 30, 90], 0.32), base, mix(base, WHITE, 0.42), acc, mix(acc, NAVY, 0.4), [240, 248, 255], [10, 12, 30], mix(acc, WHITE, 0.28), mix(base, WHITE, 0.75), [255, 244, 150], [246, 238, 214]];

  // Body.
  const tops = [], bots = [];
  for (let i = 0; i < len; i++) {
    const t = len === 1 ? 1 : i / (len - 1);
    const [pu, pd] = profile(plan, t, shape);
    const hu = Math.max(0.5, (pu * ht) / 2), hd = Math.max(0.5, (pd * ht) / 2);
    let top = Infinity, bot = -Infinity;
    for (let y = 0; y < h; y++) {
      const dy = y + 0.5 - cy;
      if (dy < -hu || dy > hd) continue;
      top = Math.min(top, y); bot = Math.max(bot, y);
    }
    if (top === Infinity) top = bot = Math.floor(cy);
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
  const at = (t) => Math.min(len - 1, Math.max(0, Math.round(t * (len - 1))));
  const si = at(0.7);
  if (len >= 9 && bots[si] - tops[si] >= 3) set(bx0 + si, tops[si] + 1, 10);

  // Tail.
  for (let j = 1; j <= tl; j++) {
    const u = j / tl;
    const shift = Math.round(wag * u * 1.4);
    if (plan === "ray") { set(bx0 - j, Math.round(cy - 0.5 + shift * 0.5 + Math.sin(u * 3) * 0.6), j % 4 === 3 ? 6 : 2); continue; }
    if (plan === "shark") {
      // Upper lobe long and swept, lower lobe short.
      for (let y = 0; y < h; y++) {
        const dy = y + 0.5 - cy - shift;
        const upper = dy < 0 && -dy <= 0.8 + tailHalf * u && -dy >= tailHalf * u * 0.55 - 0.6;
        const lower = dy >= 0 && u > 0.25 && u < 0.7 && dy <= 0.6 + tailHalf * 0.55 * (1 - Math.abs(u - 0.47) / 0.23);
        if (upper || lower || Math.abs(dy) < 0.9 && u < 0.3) set(bx0 - j, y, u > 0.4 && y % 2 === 0 ? 2 : 3);
      }
      continue;
    }
    let half;
    if (plan === "eel") half = tailHalf * (1 - u * 0.7);
    else if (form === "round" || plan === "puffer" || plan === "boxfish" || plan === "angler" || plan === "lionfish") half = 1 + (tailHalf - 1) * Math.sin(u * Math.PI * 0.85);
    else half = 0.6 + (tailHalf - 0.6) * u;
    const deep = plan === "swordfish";
    const notch = (form === "forked" || deep) && !["eel", "puffer", "boxfish", "angler", "lionfish"].includes(plan) && u > (deep ? 0.2 : 0.4) ? ((u - (deep ? 0.2 : 0.4)) / (deep ? 0.8 : 0.6)) * tailHalf * (deep ? 0.95 : 0.8) : -1;
    for (let y = 0; y < h; y++) {
      const dy = Math.abs(y + 0.5 - cy - shift);
      if (dy > half + 0.25 || dy < notch) continue;
      set(bx0 - j, y, u > 0.35 && y % 2 === 0 ? 6 : 9);
    }
  }
  // Ribbon fins: long trailing streamers from the tail and the back.
  if (rib) {
    for (let j = 0; j < rib; j++) {
      const x = bx0 - tl - 1 - j, wave = Math.round(Math.sin(j * 0.7 + wag * 1.2) * 1.2);
      set(x, Math.round(cy) - Math.max(1, tailHalf - 1) + wave, j % 3 === 2 ? 5 : 9);
      set(x, Math.round(cy) + Math.max(1, tailHalf - 1) - wave, j % 3 === 2 ? 5 : 9);
    }
    const bi = at(0.3);
    for (let j = 0; j < Math.round(rib * 0.6); j++) set(bx0 + bi - j, tops[bi] - 1 - Math.round(j * 0.25 + Math.sin(j * 0.8 + wag) * 0.8), 9);
  }

  // Back and belly fins, by body plan.
  const fin = (i0, i1, height, dir, prof) => {
    for (let i = at(i0); i <= at(i1); i++) {
      const u = (i - at(i0)) / Math.max(1, at(i1) - at(i0));
      const fhh = Math.round(prof(u) * height);
      for (let k = 1; k <= fhh; k++) set(bx0 + i, dir < 0 ? tops[i] - k : bots[i] + k, k === fhh ? 5 : 9);
    }
  };
  const swept = (u) => (u < 0.72 ? u / 0.72 : (1 - u) / 0.28);
  const sail = (u) => (u < 0.55 ? u / 0.55 : Math.max(0, 1 - (u - 0.55) / 0.45) * 0.9 + 0.1);
  if (has.spines) {
    // Spines replace the back fin; on puffers they cover the whole body.
    const sh = Math.max(2, Math.min(fh + 1, 2 + Math.round(ht * 0.18)));
    for (let i = at(0.2); i <= at(0.8); i += 2) for (let k = 1; k <= sh; k++) set(bx0 + i, tops[i] - k, k === sh ? 1 : 12);
    if (plan === "puffer") for (let i = at(0.15); i <= at(0.85); i += 3) { set(bx0 + i, bots[i] + 1, 12); set(bx0 + i, bots[i] + 2, 12); }
  } else if (plan === "lionfish") {
    // A fan of long striped spines along the back and belly.
    for (let i = at(0.12); i <= at(0.8); i += 2) {
      const u = (i - at(0.12)) / Math.max(1, at(0.8) - at(0.12)), hgt = Math.round(fh * (0.55 + 0.45 * Math.sin(u * Math.PI)));
      for (let k = 1; k <= hgt; k++) set(bx0 + i - Math.round(k * 0.3), tops[i] - k, k % 3 === 0 ? 12 : 5);
    }
    for (let i = at(0.3); i <= at(0.6); i += 2) for (let k = 1; k <= anal; k++) set(bx0 + i - Math.round(k * 0.5), bots[i] + k, k % 3 === 0 ? 12 : 5);
    // Feathery chest fins fanning back from behind the head.
    const pi = at(0.62);
    for (let r = 0; r < 4; r++) for (let k = 1; k <= Math.round(ht * 0.55); k++) set(bx0 + pi - Math.round(k * (0.5 + r * 0.25)), Math.round(cy + k * (0.2 + r * 0.25)), k % 3 === 0 ? 12 : 9);
  } else if (plan === "shark" || plan === "swordfish") {
    // One tall triangular back fin; swordfish get a swept sickle.
    fin(0.42, 0.62, fh, -1, plan === "shark" ? (u) => (u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65) : (u) => (u < 0.2 ? u / 0.2 : Math.max(0.1, 1 - (u - 0.2) / 0.8) ** 0.6));
    fin(0.12, 0.2, Math.max(1, Math.round(fh * 0.3)), -1, (u) => 1 - u * 0.5);
  } else if (plan === "kite") fin(0.2, 0.72, fh, -1, sail);
  else if (plan === "eel" || plan === "flat") fin(0.08, 0.88, 1, -1, () => 1);
  else if (plan === "catfish") fin(0.55, 0.64, 2, -1, (u) => 1 - u * 0.5);
  else if (plan === "angler" || plan === "boxfish") fin(0.25, 0.4, 2, -1, (u) => 1 - u * 0.4);
  else if (fh > 0) fin(0.26, 0.76, fh, -1, swept);
  if (plan === "kite") fin(0.2, 0.62, anal, 1, sail);
  else if (plan === "flat") fin(0.1, 0.85, 1, 1, () => 1);
  else if (plan === "eel") fin(0.08, 0.45, 1, 1, () => 1);
  else if (plan === "lionfish" || plan === "ray") { /* drawn above, or none */ }
  else if (plan === "shark") { fin(0.3, 0.38, 2, 1, (u) => 1 - u * 0.5); fin(0.56, 0.68, Math.max(2, Math.round(ht * 0.4)), 1, (u) => (u < 0.3 ? 0.6 : 1 - (u - 0.3) / 0.7)); }
  else if (anal > 0) fin(0.36, 0.5, anal, 1, (u) => 1 - u * 0.6);
  if (plan === "shark" && len >= 12) for (let k = 0; k < 3; k++) { const gi = at(0.7 - k * 0.035); for (let y = Math.round(cy - ht * 0.15); y <= Math.round(cy + ht * 0.12); y++) set(bx0 + gi, y, 2); }
  if (plan === "boxfish") for (let i = at(0.12); i <= at(0.86); i++) for (let y = tops[i] + 1; y < bots[i]; y++) if ((i + (Math.floor(y / 3) % 2) * 2) % 4 === 0 && y % 3 === 0) set(bx0 + i, y, 5);
  if (plan === "ray") for (let k = 0; k < 4; k++) { const i = at(0.3 + 0.12 * k + 0.05 * hash3(k, 1, id)); set(bx0 + i, Math.round(cy - ht * 0.25), 5); }
  if (len >= 11 && !["eel", "ray", "lionfish", "boxfish"].includes(plan)) { const pi = at(0.6), py = Math.round(cy + (plan === "flat" ? -1 : 0)); set(bx0 + pi, py, 9); set(bx0 + pi - 1, py, 9); set(bx0 + pi - 1, py + 1, 9); }

  // Head frill: a ragged crest just behind the eyes.
  if (has.frill) for (let i = at(0.7); i <= at(0.9); i++) {
    const k = 1 + ((i * 7 + id) % 3);
    for (let s = 1; s <= k; s++) set(bx0 + i, tops[i] - s, s === k ? 10 : 5);
  }

  // Mouth.
  const tip = bx0 + len - 1;
  const my = Math.round(cy + ht * (plan === "flat" ? 0.05 : 0.12));
  let nose = tip;
  if (mouth === "snout") { const sl = Math.max(2, Math.round(len * 0.12)); for (let k = 1; k <= sl; k++) set(tip + k, my - 1, 3); set(tip + sl, my - 1, 1); nose = tip + sl; }
  else if (mouth === "underbite") { set(tip + 1, my, 3); set(tip + 1, my - 1, 7); set(tip, my - 1, 8); }
  else if (mouth === "sucker") { const sx = tip - Math.max(1, Math.round(len * 0.1)); set(sx, bots[sx - bx0] + 1, 8); set(sx - 1, bots[sx - bx0] + 1, 4); set(sx + 1, bots[sx - bx0] + 1, 4); }
  else if (len >= 9) set(tip - 1, my, 1);
  if (hunter) { set(nose + 1, my, 3); set(nose, my + 1, 7); }
  if (plan === "angler") {
    // A huge jaw full of teeth.
    const jl = Math.round(len * 0.32), jy = Math.round(cy + ht * 0.08);
    for (let k = 0; k < jl; k++) { set(tip - k, jy, 1); if (k % 2 === 0) set(tip - k, jy - 1, 7); if (k % 2 === 1 && k < jl - 1) set(tip - k, jy + 1, 7); }
    set(tip + 1, jy + 1, 3); set(tip + 1, jy, 3);
  }
  if (bill) for (let k = 1; k <= bill; k++) { set(tip + k, Math.round(cy - 0.5), k > bill * 0.7 ? 4 : 3); }
  if (barbels) {
    for (let k = 1; k <= barbels; k++) {
      set(tip + Math.round(k * 0.45), my + Math.round(k * 0.35), 6);
      set(tip - Math.round(k * 0.25), my + Math.round(k * 0.55), 6);
    }
  }

  // Whiskers hang from the chin.
  if (has.whisker) {
    const wx = mouth === "snout" ? nose - 1 : tip - 1;
    for (let k = 1; k <= 3; k++) { set(wx + Math.round(k * 0.4), my + k, 6); set(wx - 2 + Math.round(k * 0.2), my + k, 6); }
  }

  // Eyes. Flapjacks have both eyes on top.
  const big = g[G.eye] > 0.6 && ht >= 6;
  const eyeAt = (ex, ey) => {
    if (big) { set(ex - 1, ey - 1, 7); set(ex, ey - 1, 7); set(ex - 1, ey, 7); set(ex, ey, 8); }
    else { if (len >= 8) set(ex - 1, ey, 7); set(ex, ey, 8); }
  };
  const ex = tip - Math.max(1, Math.round(len * (plan === "disc" || plan === "puffer" ? 0.22 : 0.17)));
  let ey;
  if (plan === "flat" || plan === "ray") { ey = tops[ex - bx0] + 1; eyeAt(ex, ey); eyeAt(ex - 3, tops[ex - 3 - bx0] + 1); }
  else if (plan === "angler") { ey = Math.round(cy - ht * 0.28); eyeAt(ex, ey); }
  else if (plan === "catfish") { ey = tops[ex - bx0] + 1; eyeAt(ex, ey); }
  else { ey = Math.round(cy - ht * 0.16 - 0.5); eyeAt(ex, ey); }
  if (hunter) { set(ex - 1, ey - (big ? 2 : 1), 1); set(ex, ey - (big ? 2 : 1), 1); }

  // Lure: a stalk from the forehead that bends forward, with a glowing tip.
  let lx = -1, ly = -1;
  if (has.lure) {
    const sx = tip - Math.max(2, Math.round(len * 0.25));
    const top = tops[sx - bx0];
    for (let k = 1; k < lureH; k++) set(sx + Math.round((k / lureH) * 3), top - k, 6);
    lx = sx + 3; ly = top - lureH;
    set(lx, ly, 11); set(lx + 1, ly, 11); set(lx, ly - 1, 11); set(lx + 1, ly - 1, 11);
  }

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
  return { cv, w, h, ox: flip ? w - ox : ox, oy: cy, lure: has.lure ? { x: (flip ? w - 1 - lx : lx) + 0.5, y: ly } : null };
}

// Seahorses swim upright, so they get their own drawing: a curled body, a long snout and a
// little fin on the back. len is how wide it is, ht how tall.
function seahorseSprite(g, len, ht, wag, id, flip) {
  const base = bodyColor(g), acc = accentColor(g);
  const pal = [null, mix(base, NAVY, 0.78), mix(base, [20, 30, 90], 0.32), base, mix(base, WHITE, 0.42), acc, mix(acc, NAVY, 0.4), [240, 248, 255], [10, 12, 30], mix(acc, WHITE, 0.28)];
  const L = Math.max(5, len), Hh = Math.max(9, ht);
  const w = L + Math.round(L * 0.6) + 6, h = Hh + 6, x0 = 3, y0 = 3;
  const px = new Uint8Array(w * h);
  const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c; };
  const get = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? px[y * w + x] : 0);
  const striped = patternName(g) !== "plain";
  for (let r = 0; r <= Hh; r++) {
    const v = r / Hh;
    let c, hw;
    if (v < 0.2) { c = 0.5; hw = 0.24 * Math.sqrt(Math.max(0, 1 - ((v - 0.1) / 0.11) ** 2)) + 0.06; }
    else if (v < 0.3) { c = 0.44; hw = 0.14; }
    else if (v < 0.72) { const k = (v - 0.3) / 0.42; c = 0.46 + 0.08 * Math.sin(k * Math.PI); hw = 0.12 + 0.2 * Math.sin(k * Math.PI); }
    else { const k = (v - 0.72) / 0.28; c = 0.42 - 0.12 * k + (wag * k) * 0.06; hw = Math.max(0.04, 0.12 * (1 - k)); }
    const cx = x0 + c * L, half = Math.max(0.5, hw * L);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const rel = (x - (cx - half)) / (2 * half || 1);
      let col = rel < 0.3 ? 2 : rel > 0.7 ? 4 : 3;
      if (v > 0.25 && r % 3 === 0) col = striped ? 5 : 2;
      set(x, y0 + r, col);
    }
  }
  // Curled tail tip.
  const tx = x0 + 0.3 * L, ty = y0 + Hh - 1, rr = Math.max(1.5, L * 0.14);
  for (let a = 0; a < 5.5; a += 0.25) set(tx - rr * Math.cos(a) * (1 - a / 9), ty - rr + rr * Math.sin(a) * (1 - a / 9), 3);
  // Snout.
  const sy = y0 + Math.round(Hh * 0.12), sl = Math.max(2, Math.round(L * 0.55));
  for (let k = 1; k <= sl; k++) { set(x0 + 0.62 * L + k, sy, 3); if (k === sl) set(x0 + 0.62 * L + k, sy + 1, 3); }
  // Crown and back fin.
  set(x0 + 0.46 * L, y0 - 1, 5); set(x0 + 0.54 * L, y0 - 1, 5); set(x0 + 0.5 * L, y0 - 2, 5);
  for (let r = Math.round(Hh * 0.42); r < Math.round(Hh * 0.6); r++) for (let k = 1; k <= 2; k++) set(x0 + 0.3 * L - k - Math.round(0.4 * Math.sin(r)), y0 + r, 9);
  // Eye.
  set(x0 + 0.58 * L, y0 + Math.round(Hh * 0.08), 8); set(x0 + 0.52 * L, y0 + Math.round(Hh * 0.08), 7);
  const out = px.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!get(x, y) && (get(x - 1, y) || get(x + 1, y) || get(x, y - 1) || get(x, y + 1))) out[y * w + x] = 1;
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const cx2 = cv.getContext("2d"), img = cx2.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = out[y * w + x]; if (!c) continue;
    const o = (y * w + (flip ? w - 1 - x : x)) * 4, col = pal[c];
    img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = c === 9 ? 215 : 255;
  }
  cx2.putImageData(img, 0, 0);
  const ox = x0 + L * 0.5;
  return { cv, w, h, ox: flip ? w - ox : ox, oy: y0 + Hh / 2, lure: null };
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
// Draws a fish at a whole-pixel scale, no bigger than `scale` and fitting inside maxW x maxH.
function portrait(g, id, scale, maxW = Infinity, maxH = Infinity) {
  const T = traits(g);
  const s = fishSprite(g, T.len, T.ht, 0, id, false);
  scale = Math.max(1, Math.min(scale, Math.floor(maxW / s.w), Math.floor(maxH / s.h)));
  const cv = document.createElement("canvas");
  cv.width = s.w * scale; cv.height = s.h * scale;
  const c = cv.getContext("2d");
  c.imageSmoothingEnabled = false;
  c.drawImage(s.cv, 0, 0, cv.width, cv.height);
  return cv;
}

// ---------- scenery ----------
// ---------- background decor ----------
// Things people put in fish tanks, drawn with canvas shapes on their own layer and then
// faded toward the water color, more for things further back, so the tank has depth.
function decorLayer() {
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  return { cv, c: cv.getContext("2d") };
}
function flatten(layer, haze, outlineCol) {
  // Snap soft canvas edges to whole pixels, fade into the water, and outline.
  const { cv, c } = layer;
  const im = c.getImageData(0, 0, W, H), d = im.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (d[i + 3] < 110) { d[i + 3] = 0; continue; }
    const col = mix([d[i], d[i + 1], d[i + 2]], waterColor(y), haze);
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  if (outlineCol) {
    const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] === 255;
    const add = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) add.push(y * W + x);
    for (const k of add) { const y = Math.floor(k / W), col = mix(outlineCol, waterColor(y), haze); d[k * 4] = col[0]; d[k * 4 + 1] = col[1]; d[k * 4 + 2] = col[2]; d[k * 4 + 3] = 255; }
  }
  c.putImageData(im, 0, 0);
  return cv;
}
const poly = (c, pts, col) => { c.fillStyle = rgb(col); c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
const box = (c, x, y, w, h, col) => { c.fillStyle = rgb(col); c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const disc = (c, x, y, r, col) => { c.fillStyle = rgb(col); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };

const FAR = {
  ship(c, x, y, r) {
    const wood = [112, 74, 52], dark = [70, 44, 34], sail = [214, 204, 176];
    poly(c, [[x - 58, y - 22], [x + 52, y - 34], [x + 46, y + 2], [x - 50, y + 4]], wood);
    poly(c, [[x - 58, y - 22], [x + 52, y - 34], [x + 52, y - 30], [x - 58, y - 18]], dark);
    for (let k = 0; k < 6; k++) disc(c, x - 38 + k * 15, y - 14 - k * 1.6, 2.2, dark);
    for (let k = 0; k < 5; k++) box(c, x - 46 + k * 20, y - 30 + k * -2.2, 2, 6, dark);
    box(c, x - 4, y - 78, 4, 50, wood); box(c, x - 18, y - 70, 30, 3, wood);
    poly(c, [[x - 16, y - 67], [x + 10, y - 67], [x + 4, y - 44], [x - 12, y - 48]], sail);
    box(c, x + 30, y - 58, 3, 28, wood);
    poly(c, [[x + 30, y - 56], [x + 30, y - 40], [x + 44, y - 44]], sail);
  },
  castle(c, x, y, r) {
    const stone = [158, 156, 178], dark = [90, 86, 118], roof = [210, 110, 140];
    const tower = (tx, tw, th) => {
      box(c, tx - tw / 2, y - th, tw, th + 4, stone);
      for (let k = 0; k < tw; k += 4) box(c, tx - tw / 2 + k, y - th - 3, 2, 3, stone);
      poly(c, [[tx - tw / 2 - 2, y - th - 3], [tx + tw / 2 + 2, y - th - 3], [tx, y - th - 3 - tw * 0.9]], roof);
      box(c, tx - 1.5, y - th + 8, 3, 5, dark);
    };
    box(c, x - 34, y - 34, 68, 38, stone);
    for (let k = 0; k < 68; k += 6) box(c, x - 34 + k, y - 38, 3, 4, stone);
    tower(x - 34, 16, 58); tower(x + 34, 16, 52); tower(x, 14, 74);
    poly(c, [[x - 8, y + 4], [x - 8, y - 12], [x, y - 20], [x + 8, y - 12], [x + 8, y + 4]], dark);
    for (let k = 0; k < 3; k++) box(c, x - 26 + k * 21, y - 26, 4, 6, dark);
  },
  arch(c, x, y, r) {
    const rock = [96, 104, 138];
    c.fillStyle = rgb(rock); c.beginPath(); c.ellipse(x, y + 4, 50, 58, 0, Math.PI, 0); c.ellipse(x, y + 4, 28, 38, 0, 0, Math.PI, true); c.fill();
    for (let k = 0; k < 6; k++) disc(c, x - 44 + k * 18, y - 34 - Math.sin(k) * 14, 6 + r() * 5, rock);
  },
  kelpforest(c, x, y, r) {
    for (let k = 0; k < 7; k++) {
      const kx = x - 40 + k * 13 + r() * 6, hgt = 60 + r() * 70;
      for (let s = 0; s < hgt; s += 2) box(c, kx + Math.sin(s / 14 + k) * 4, y - s, 3, 3, [40, 120, 90]);
    }
  },
};
const MID = {
  chest(c, x, y, r) {
    const wood = [146, 88, 50], band = [236, 190, 70], dark = [70, 40, 26];
    box(c, x - 13, y - 12, 26, 14, wood);
    box(c, x - 13, y - 12, 26, 2, band); box(c, x - 9, y - 12, 2, 14, band); box(c, x + 7, y - 12, 2, 14, band);
    poly(c, [[x - 13, y - 12], [x + 13, y - 12], [x + 15, y - 24], [x - 11, y - 22]], wood);
    poly(c, [[x - 11, y - 22], [x + 15, y - 24], [x + 15, y - 21], [x - 11, y - 19]], band);
    box(c, x - 11, y - 14, 22, 3, [255, 214, 80]);
    for (let k = 0; k < 6; k++) disc(c, x + 16 + k * 3 + r() * 2, y + 1 - (k % 2), 1.6, [255, 214, 80]);
    box(c, x - 1, y - 9, 3, 4, dark);
  },
  helmet(c, x, y, r) {
    const brass = [204, 150, 64], dark = [120, 80, 34], glass = [40, 70, 110];
    box(c, x - 14, y - 6, 28, 8, dark);
    disc(c, x, y - 18, 14, brass);
    disc(c, x, y - 18, 6, dark); disc(c, x, y - 18, 4.5, glass); box(c, x - 2, y - 21, 2, 2, [200, 230, 255]);
    disc(c, x - 11, y - 20, 3.5, dark); disc(c, x - 11, y - 20, 2.4, glass);
    disc(c, x + 11, y - 20, 3.5, dark); disc(c, x + 11, y - 20, 2.4, glass);
    box(c, x - 2, y - 34, 4, 3, dark);
  },
  columns(c, x, y, r) {
    const stone = [226, 222, 206], shade = [180, 174, 156];
    box(c, x - 18, y - 40, 10, 42, stone); for (let k = 0; k < 10; k += 3) box(c, x - 17 + k, y - 38, 1, 38, shade);
    box(c, x - 21, y - 44, 16, 4, stone); box(c, x - 21, y - 2, 16, 4, stone);
    poly(c, [[x - 18, y - 44], [x - 8, y - 44], [x - 10, y - 50], [x - 15, y - 47]], stone);
    box(c, x - 4, y - 8, 30, 9, stone); for (let k = 0; k < 9; k += 3) box(c, x - 4, y - 7 + k, 30, 1, shade);
    disc(c, x + 26, y - 3.5, 4.5, shade);
  },
  amphora(c, x, y, r) {
    const clay = [200, 104, 66], dark = [130, 60, 40];
    c.fillStyle = rgb(clay); c.beginPath(); c.ellipse(x, y - 7, 14, 8, -0.15, 0, 7); c.fill();
    poly(c, [[x + 12, y - 12], [x + 22, y - 14], [x + 23, y - 9], [x + 13, y - 5]], clay);
    box(c, x + 21, y - 15, 3, 7, dark);
    box(c, x - 8, y - 9, 16, 2, dark);
  },
};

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

  // Far decor: a shipwreck, a castle, a rock arch or a kelp forest, faded into the water.
  {
    const L = decorLayer(), names = Object.keys(FAR), picks = [];
    while (picks.length < 2) { const n = names[Math.floor(r() * names.length)]; if (!picks.includes(n)) picks.push(n); }
    picks.forEach((n, i) => FAR[n](L.c, Math.round(((i + 0.3 + r() * 0.4) / 2) * W), FLOOR + 2, r));
    c.drawImage(flatten(L, 0.6, null), 0, 0);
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

  // Ripples in the sand, and a darker band along the back glass for depth.
  for (let x = 0; x < W; x++) for (let y = sandTop(x) + 3; y < H - 4; y++) if ((x + Math.round(Math.sin(y * 0.9) * 3)) % 17 === 0 && r() < 0.6) dot(x, y, [218, 180, 112]);

  // Middle decor: a treasure chest, a diver's helmet, old columns or a clay pot.
  const midVents = [];
  {
    const L = decorLayer(), names = Object.keys(MID), picks = [];
    while (picks.length < 2) { const n = names[Math.floor(r() * names.length)]; if (!picks.includes(n)) picks.push(n); }
    picks.forEach((n, i) => {
      const x = Math.round(((i + 0.25 + r() * 0.5) / 2) * W);
      MID[n](L.c, x, sandTop(x) + 3, r);
      if (n === "helmet") midVents.push({ x, y: sandTop(x) - 30 });
      if (n === "chest") midVents.push({ x: x + 2, y: sandTop(x) - 20 });
    });
    c.drawImage(flatten(L, 0.16, [34, 30, 70]), 0, 0);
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
  // Specks drifting in the water, at two depths.
  const motes = Array.from({ length: 40 }, () => ({ x: r() * W, y: SURFACE + r() * (FLOOR - SURFACE), z: r() < 0.5 ? 0.4 : 1, ph: r() * 6 }));
  return { bg, vents: [...vents, ...midVents], rays, sandTop, motes };
}

// ---------- state ----------
const params = new URLSearchParams(location.search);
let seed = parseInt(params.get("tank"), 10) || 1 + Math.floor(Math.random() * 99999);
const firstSeed = seed;
let tank, scene;
let speed = 1, paused = false;
let selectedId = null;
const wagPhase = new Map();
let bubbles = [], particles = [], pops = [], skulls = [];
// Little pixel sprites for births and deaths, drawn with a soft outline.
function pixelSprite(rows, fill, edge, shine) {
  const cv = document.createElement("canvas"); cv.width = rows[0].length + 2; cv.height = rows.length + 2;
  const c = cv.getContext("2d");
  const on = (x, y) => rows[y] && rows[y][x] && rows[y][x] !== ".";
  c.fillStyle = edge;
  rows.forEach((row, y) => [...row].forEach((v, x) => { if (on(x, y)) for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) if (!on(x + dx - 1, y + dy - 1)) c.fillRect(x + dx, y + dy, 1, 1); }));
  rows.forEach((row, y) => [...row].forEach((v, x) => { if (v === "1") { c.fillStyle = fill; c.fillRect(x + 1, y + 1, 1, 1); } else if (v === "2") { c.fillStyle = shine; c.fillRect(x + 1, y + 1, 1, 1); } else if (v === "3") { c.fillStyle = edge; c.fillRect(x + 1, y + 1, 1, 1); } }));
  return cv;
}
// A small rounded skull in soft grey-blue, with eyes but no harsh black.
const SKULL = pixelSprite(["01110", "11111", "13131", "11111", "01010"].map((r) => r.replace(/0/g, ".")), "rgb(226,234,246)", "rgb(120,138,176)", "");
// A heart for each new fish.
const HEART = pixelSprite([".1.1.", "12111", "11111", ".111.", "..1.."], "rgb(255,120,160)", "rgb(170,50,100)", "rgb(255,214,228)");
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
  bubbles = []; particles = []; pops = []; skulls = []; lastEffectT = 0;
  selectedId = null;
  $("#seed").textContent = seed;
  $("#permalink").href = `?tank=${seed}`;
  history.replaceState(null, "", `?tank=${seed}`);
  lastSkill = undefined;
  renderPanel(); renderKinds(); renderHistory(); renderLog(); renderStats(); renderSkill();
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
  // Drifting specks, and light dancing on the sand.
  for (const m of scene.motes) {
    const x = Math.round((m.x + t * 2 * m.z + Math.sin(t * 0.5 + m.ph) * 3) % W), y = Math.round(m.y + Math.sin(t * 0.3 + m.ph) * 4);
    ctx.fillStyle = m.z < 1 ? "rgba(220,245,255,0.25)" : "rgba(240,252,255,0.5)";
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = "rgba(255,255,230,0.28)";
  for (let i = 0; i < 26; i++) {
    const x = Math.round(((i * 37.3 + Math.sin(t * 0.7 + i) * 6 + t * 3) % (W + 10)) - 5), y = scene.sandTop(Math.max(0, Math.min(W - 1, x))) + 2 + (i % 5) * 4;
    ctx.fillRect(x, y, 3 + (i % 3), 1);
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
    const sx = Math.round(f.x - s.ox), sy = Math.round(f.y - s.oy);
    ctx.drawImage(s.cv, sx, sy);
    if (s.lure) {
      // The lure glows, brighter in the darker water where it pulls in food.
      const glow = (f.y > SURFACE + 88 ? 0.35 : 0.15) * (0.75 + 0.25 * Math.sin(t * 5 + f.id));
      ctx.fillStyle = `rgba(255,246,170,${glow})`;
      ctx.fillRect(Math.round(sx + s.lure.x) - 2, sy + s.lure.y - 3, 5, 5);
      ctx.fillRect(Math.round(sx + s.lure.x) - 3, sy + s.lure.y - 2, 7, 3);
    }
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
      // At high speeds show only some, so the tank doesn't fill up with them.
      const show = speed <= 1 || fxRng() < 1 / speed;
      if (e.type === "hatch") { if (show) pops.push({ x: e.x, y: e.y, age: 0 }); }
      else if (e.type === "death") { if (show) skulls.push({ x: e.x, y: e.y, age: 0 }); }
      else {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, life: 0.7, col: "rgb(255,120,110)" });
        }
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
  // A new fish: a little heart pops up and floats away.
  pops = pops.filter((p) => p.age < 1.4);
  for (const p of pops) {
    if (!paused) p.age += 1 / 60;
    const k = p.age / 1.4, grow = Math.min(1, p.age / 0.15);
    const x = Math.round(p.x + Math.sin(p.age * 5) * 1.5) - 3, y = Math.round(p.y - 3 - p.age * 10);
    ctx.globalAlpha = grow * Math.min(1, (1 - k) / 0.4);
    ctx.drawImage(HEART, x, y);
    ctx.globalAlpha = 1;
  }
  // A fish died: a little skull floats up and fades.
  skulls = skulls.filter((s) => s.age < 1.8);
  for (const s of skulls) {
    if (!paused) s.age += 1 / 60;
    const a = 0.6 * Math.min(1, s.age / 0.25, (1.8 - s.age) / 0.8), x = Math.round(s.x + Math.sin(s.age * 3) * 1.5) - 3, y = Math.round(s.y - 4 - s.age * 6);
    ctx.globalAlpha = a;
    ctx.drawImage(SKULL, x, y);
    ctx.globalAlpha = 1;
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
  b.append(portrait(r.g, r.id, 2, 64, 44));
  const tx = document.createElement("span");
  tx.className = "rel-t";
  tx.innerHTML = `${nameOf(r)}<br><small>${r.died == null ? "Alive" : r.cause === "eaten" ? "Eaten" : r.cause === "starved" ? "Starved" : "Old age"} · gen ${r.gen}</small>`;
  b.append(tx);
  b.addEventListener("click", () => select(r.id, true));
  return b;
}

const PLAN_LABEL = { torpedo: "Torpedo", disc: "Round and flat", eel: "Long and thin", puffer: "Puffer", kite: "Tall sail fins", flat: "Flat, lies on the sand", shark: "Shark, fast and bites bigger fish", seahorse: "Seahorse, hides in the kelp", angler: "Angler, swallows big prey", boxfish: "Boxfish, hard to swallow", swordfish: "Swordfish, the fastest", lionfish: "Lionfish, venomous spines", ray: "Ray, hides on the sand", catfish: "Catfish, finds food in the sand" };
const MOUTH_LABEL = { plain: "Plain", snout: "Long snout, good for algae", underbite: "Underbite, good for prey", sucker: "Sucker, eats off the bottom" };
const PART_WHY = {
  whisker: "finds food buried in the sand",
  lure: "glows and pulls food in, deep down",
  spines: "much harder to swallow",
  ribbon: "easy to see, but mates like it",
  frill: "turns faster",
};
const MODE_LABEL = { explore: "Looking around", feed: "Going for food", hunt: "Hunting", flee: "Fleeing", court: "Going after a mate" };

// ---------- brain diagram ----------
const IN_LABEL = ["Food x", "Food y", "Hunter x", "Hunter y", "Mate x", "Mate y", "Hunger", "Depth"];
const OUT_LABEL = ["Left/right", "Up/down", "Speed"];
const BX = { in: 78, hid: 180, out: 270 };
const by = (i, n) => 14 + ((i + 0.5) * 176) / n;
function brainSvg(w) {
  const ni = IN_LABEL.length, no = OUT_LABEL.length;
  const wire = (x1, y1, x2, y2, v, cls = "") => {
    const a = Math.min(1, Math.abs(v) / 2.2);
    if (a < 0.12) return "";
    return `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${v > 0 ? "#2f7fd8" : "#e0782a"}" stroke-width="${(0.5 + a * 2.6).toFixed(2)}" stroke-opacity="${(0.25 + a * 0.6).toFixed(2)}"/>`;
  };
  let lines = "";
  // Direct wires from a sense to a swim output, drawn as faint curves behind the rest.
  for (let i = 0; i < ni; i++) for (let k = 0; k < no; k++) {
    const v = wSkip(w, i, k), a = Math.min(1, Math.abs(v) / 2.2);
    if (a < 0.35) continue;
    lines += `<path d="M${BX.in} ${by(i, ni)} C ${BX.hid} ${by(i, ni) + (i < ni / 2 ? 30 : -30)}, ${BX.hid} ${by(k, no)}, ${BX.out} ${by(k, no)}" fill="none" stroke="${v > 0 ? "#2f7fd8" : "#e0782a"}" stroke-width="${(0.5 + a * 2).toFixed(2)}" stroke-opacity="${(0.15 + a * 0.35).toFixed(2)}" stroke-dasharray="3 2"/>`;
  }
  for (let i = 0; i < ni; i++) for (let j = 0; j < NH; j++) lines += wire(BX.in, by(i, ni), BX.hid, by(j, NH), wIn(w, i, j));
  for (let j = 0; j < NH; j++) for (let k = 0; k < no; k++) lines += wire(BX.hid, by(j, NH), BX.out, by(k, no), wOut(w, j, k));
  let nodes = "";
  for (let i = 0; i < ni; i++) nodes += `<circle class="n-in" cx="${BX.in}" cy="${by(i, ni)}" r="5"/><text x="${BX.in - 9}" y="${by(i, ni) + 3}" text-anchor="end">${IN_LABEL[i]}</text>`;
  for (let j = 0; j < NH; j++) nodes += `<circle class="n-hid" cx="${BX.hid}" cy="${by(j, NH)}" r="6"/>`;
  for (let k = 0; k < no; k++) nodes += `<circle class="n-out" cx="${BX.out}" cy="${by(k, no)}" r="6"/><text x="${BX.out + 10}" y="${by(k, no) + 3}">${OUT_LABEL[k]}</text>`;
  return `<svg class="brain-svg" viewBox="0 0 340 204" role="img" aria-label="Diagram of this fish's brain: ${ni} senses wired through ${NH} hidden cells to ${no} swimming controls">${lines}${nodes}</svg>`;
}
// Light up each cell by how strongly it is firing right now.
function litBrain(f) {
  const svg = document.querySelector("#panel .brain-svg");
  if (!svg) return;
  const fill = (el, v) => { const a = Math.min(1, Math.abs(v)); el.style.fill = f ? (v >= 0 ? `rgba(47,127,216,${0.15 + 0.85 * a})` : `rgba(224,120,42,${0.15 + 0.85 * a})`) : ""; };
  svg.querySelectorAll(".n-in").forEach((el, i) => fill(el, f ? f.sensed[i] : 0));
  svg.querySelectorAll(".n-hid").forEach((el, j) => fill(el, f ? f.hidden[j] : 0));
  svg.querySelectorAll(".n-out").forEach((el, k) => fill(el, f ? (k === 2 ? f.act[k] * 2 - 1 : f.act[k]) : 0));
}

// ---------- live neuron curves ----------
// One small chart per swimming control: the curve it uses, and a dot at this fish's
// current sum and output. Updated every frame for the selected fish.
const CV = { w: 150, h: 92, x0: 8, x1: 142, y0: 8, y1: 74, r: 4 };
const CURVES = [
  { label: "Left or right", fn: "tanh", f: Math.tanh, lo: -1, hi: 1, word: (v) => (v > 0.2 ? "right" : v < -0.2 ? "left" : "straight on") },
  { label: "Up or down", fn: "tanh", f: Math.tanh, lo: -1, hi: 1, word: (v) => (v > 0.2 ? "down" : v < -0.2 ? "up" : "level") },
  { label: "Speed", fn: "sigmoid", f: (x) => 1 / (1 + Math.exp(-x)), lo: 0, hi: 1, word: (v) => `${Math.round(v * 100)}%` },
];
const cvx = (x) => CV.x0 + ((Math.max(-CV.r, Math.min(CV.r, x)) + CV.r) / (2 * CV.r)) * (CV.x1 - CV.x0);
const cvy = (c, v) => CV.y1 - ((v - c.lo) / (c.hi - c.lo)) * (CV.y1 - CV.y0);
function curvesHtml() {
  return `<div class="curves">${CURVES.map((c) => {
    let d = "";
    for (let i = 0; i <= 48; i++) { const x = -CV.r + (2 * CV.r * i) / 48; d += `${i ? "L" : "M"}${cvx(x).toFixed(1)} ${cvy(c, c.f(x)).toFixed(1)}`; }
    const mid = cvy(c, (c.lo + c.hi) / 2);
    return `<figure class="curve"><figcaption><span>${c.label}</span><b>…</b></figcaption>
      <svg viewBox="0 0 ${CV.w} ${CV.h}" aria-hidden="true">
        <path class="ax" d="M${CV.x0} ${mid}H${CV.x1}M${cvx(0)} ${CV.y0}V${CV.y1}"/>
        <path class="cu" d="${d}"/>
        <path class="drop" d=""/>
        <rect class="dot" width="6" height="6"/>
        <text x="${CV.x0}" y="${CV.h - 4}">${c.fn}</text><text class="sum" x="${CV.x1}" y="${CV.h - 4}" text-anchor="end"></text>
      </svg></figure>`;
  }).join("")}</div>`;
}
const curveState = { id: null, x: [0, 0, 0] };
function liveCurves() {
  const box = document.querySelector("#panel .curves");
  if (!box) return;
  const f = selectedId != null ? tank.fishById(selectedId) : null;
  box.classList.toggle("off", !f);
  if (!f) return;
  const sums = outputSums(f.w, f.sensed, f.hidden);
  if (curveState.id !== f.id) { curveState.id = f.id; curveState.x = sums.slice(); }
  box.querySelectorAll(".curve").forEach((el, k) => {
    const c = CURVES[k];
    curveState.x[k] += (sums[k] - curveState.x[k]) * (paused ? 1 : 0.2);
    const x = curveState.x[k], v = c.f(x), px = Math.round(cvx(x)), py = Math.round(cvy(c, v));
    const dot = el.querySelector(".dot");
    dot.setAttribute("x", px - 3); dot.setAttribute("y", py - 3);
    el.querySelector(".drop").setAttribute("d", `M${px} ${CV.y1}V${py}`);
    el.querySelector(".sum").textContent = `sum ${x.toFixed(1)}`;
    el.querySelector("b").textContent = c.word(v);
  });
}

function geneRow(i) {
  const [key, label, lo, hi] = GENES[i];
  const r = rec(selectedId);
  const v = r.g[i];
  const row = document.createElement("div");
  row.className = "gene";
  let val;
  if (key === "hue") val = `<span class="sw" style="background:${rgb(bodyColor(r.g))}"></span>${colorName(r.g)}`;
  else if (key === "hue2") val = `<span class="sw" style="background:${rgb(accentColor(r.g))}"></span>${colorName(r.g, G.hue2)}`;
  else if (key === "plan") val = PLAN_LABEL[planName(r.g)];
  else if (key === "mouth") val = MOUTH_LABEL[mouthName(r.g)];
  else if (PARTS.includes(key)) val = hasPart(r.g, key) ? `<b class="yes">Yes</b> <span class="why">${PART_WHY[key]}</span>` : `<span class="no">No</span>`;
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
  pic.append(portrait(r.g, r.id, 5, 150, 100));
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

  const brain = document.createElement("div");
  brain.className = "brain";
  brain.innerHTML = `<h3>Brain</h3><p class="note">Its senses on the left, its swimming on the right. Blue wires push, orange wires pull back, and thicker wires matter more. The wiring is inherited from its parents with small random changes.</p>${brainSvg(r.w)}
    <h3>How it decides</h3><p class="note">Each swimming control adds up everything wired into it, then squashes that sum onto a curve. The dot shows where this fish is on each curve right now. Out at the flat ends it has made up its mind.</p>${curvesHtml()}`;
  panel.append(brain);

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
  if (en) en.innerHTML = f ? `<span class="gl">Food in its belly</span><span class="bar big"><i style="width:${Math.round((f.energy / f.cap) * 100)}%"></i></span><span class="mode">${MODE_LABEL[f.mode] ?? ""}</span>` : "";
  litBrain(f);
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
    b.append(portrait(k.g, k.id * 7919, 2, 64, 48));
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
    cell.append(portrait(h.g, i + 1, 2, 64, 48));
    const lab = document.createElement("span"); lab.textContent = clock(h.t); cell.append(lab);
    box.append(cell);
  });
  box.scrollLeft = box.scrollWidth;
}

let lastSkill;
function renderSkill() {
  const newest = tank.skill[tank.skill.length - 1] ?? null;
  if (newest === lastSkill && newest) return;
  lastSkill = newest;
  const box = $("#skill");
  const pts = tank.skill;
  if (pts.length < 2) { box.innerHTML = `<p class="empty">Give it a minute.</p>`; $("#skill-now").textContent = ""; return; }
  const Wd = 340, Ht = 120, t0 = pts[0].t, t1 = Math.max(t0 + 60, pts[pts.length - 1].t);
  const X = (t) => 26 + ((t - t0) / (t1 - t0)) * (Wd - 32), Y = (v) => 8 + (1 - v) * (Ht - 26);
  // Smooth over three snapshots so a single busy moment doesn't spike the line.
  const sm = pts.map((p, i) => { const a = pts.slice(Math.max(0, i - 2), i + 1); return { t: p.t, v: a.reduce((s, q) => s + q.skill, 0) / a.length }; });
  const path = sm.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(" ");
  const grid = [0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="26" x2="${Wd - 6}" y1="${Y(v)}" y2="${Y(v)}" class="g"/><text x="22" y="${Y(v) + 3}" text-anchor="end">${v * 100}%</text>`).join("");
  box.innerHTML = `<svg viewBox="0 0 ${Wd} ${Ht}" role="img" aria-label="Line chart of how many fish swim straight at food they can see, over tank time">${grid}<path d="${path} L${X(sm[sm.length - 1].t).toFixed(1)} ${Y(0)} L${X(sm[0].t).toFixed(1)} ${Y(0)} Z" class="area"/><path d="${path}" class="ln"/><text x="26" y="${Ht - 3}">${clock(t0)}</text><text x="${Wd - 6}" y="${Ht - 3}" text-anchor="end">${clock(pts[pts.length - 1].t)}</text></svg>`;
  $("#skill-now").textContent = `${Math.round(sm[sm.length - 1].v * 100)}% now`;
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

// ---------- 3D swim mode ----------
// Loaded only when asked for, so the 2D page stays light. It always runs at normal speed.
let swim = null;
$("#swim").addEventListener("click", async (e) => {
  if (swim) return;
  const btn = e.currentTarget;
  btn.disabled = true; btn.textContent = "Loading…";
  try {
    const { createSwim } = await import("./swim.js?v=1");
    speed = 1; paused = false;
    for (const o of document.querySelectorAll("[data-speed]")) o.setAttribute("aria-pressed", String(o.dataset.speed === "1"));
    $("#pause").setAttribute("aria-pressed", "false"); $("#pause").textContent = "Pause";
    swim = createSwim({
      getTank: () => tank, fishSprite, sandTop: scene.sandTop, plants: tank.plants, heart: HEART, skull: SKULL, seed,
      onExit: () => { swim = null; lastEffectT = tank.t; pops = []; skulls = []; btn.focus(); },
    });
  } catch (err) {
    console.error(err);
  } finally {
    btn.disabled = false; btn.textContent = "Swim in 3D";
  }
});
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
  if (swim) { swim.render(real); requestAnimationFrame(frame); return; }
  draw(now);
  liveCurves();
  uiClock += real; slowClock += real;
  if (uiClock > 0.25) { uiClock = 0; renderStats(); updatePanel(); renderLog(); renderHistory(); renderSkill(); }
  if (slowClock > 1) { slowClock = 0; renderKinds(); pruneSprites(); }
  requestAnimationFrame(frame);
}

if (window.matchMedia("(pointer: coarse)").matches) $("#hint").textContent = "Tap a fish";
start(seed);
fitCanvas();
requestAnimationFrame((t) => { last = t; frame(t); });
