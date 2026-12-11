// Runs the planet off the main thread and posts frames for drawing.
import { Planet, GROUND, AIR } from "./sim.js?v=1";
import { encode, replay, addEdit, M_STEP } from "./share.js?v=1";

const N = GROUND.n, M = AIR.n, EX = 45 / 6.371e6; // height exaggeration used for shading
let pl = null, edits = [], playing = true, rate = 60, acc = 0, last = 0, burst = 0, burstAll = 0, waiting = false, dirty = true, sent = 0, n = 0, probe = -1, riverAt = -1, moved = true;
const undo = [], redo = [], spare = [];

const snap = () => ({ ...pl.save(), seed: pl.seed, edits: edits.map((e) => ({ ...e })) });
const restore = (s) => { pl.load(s); pl.seed = s.seed; edits = s.edits.map((e) => ({ ...e })); dirty = moved = true; tell(); };
const tell = () => postMessage({ type: "params", p: { ...pl.p }, seed: pl.seed, undo: undo.length, redo: redo.length });

function start(seed, p, list = []) {
  pl = new Planet(seed, p); edits = list.map((e) => ({ ...e })); replay(pl, edits); pl.slow(0);
  burst = burstAll = 360 * 5; dirty = moved = true; tell();
}

const on = {
  init: (m) => { undo.length = redo.length = 0; start(m.seed, m.p, m.edits); },
  fresh: (m) => { undo.push(snap()); redo.length = 0; const pace = pl.pace; start(m.seed, m.p); pl.pace = pace; tell(); },
  mark: () => { undo.push(snap()); if (undo.length > 30) undo.shift(); redo.length = 0; tell(); },
  undo: () => { if (undo.length) { redo.push(snap()); restore(undo.pop()); } },
  redo: () => { if (redo.length) { undo.push(snap()); restore(redo.pop()); } },
  params: (m) => { Object.assign(pl.p, m.p); pl.seaLevel(); dirty = true; },
  dab: (m) => { pl.dab(m.tool, m.cell, m.km, m.n * M_STEP); addEdit(edits, m); dirty = moved = true; },
  asteroid: (m) => { const c = pl.impact(m.cell, m.km); addEdit(edits, { tool: "asteroid", cell: m.cell, km: m.km, n: 1 }); dirty = moved = true; postMessage({ type: "impact", cell: m.cell, ...c }); },
  volcano: (m) => { pl.volcano(m.cell); addEdit(edits, { tool: "volcano", cell: m.cell, km: 20, n: 1 }); tell(); },
  play: (m) => { playing = m.on; acc = 0; },
  rate: (m) => { rate = m.rate; },
  pace: (m) => { pl.pace = m.pace; },
  skip: (m) => { burst = burstAll = m.days; },
  probe: (m) => { probe = m.cell; dirty = true; },
  share: () => postMessage({ type: "share", code: encode({ seed: pl.seed, p: pl.p, edits }), count: edits.length }),
  ack: (m) => { waiting = false; if (m.bufs) spare.push(m.bufs); },
};
onmessage = ({ data }) => { on[data.type]?.(data); };

function frame() {
  const f = spare.pop() || { A: new Float32Array(N * 4), B: new Float32Array(N * 4), C: new Float32Array(N), nrm: new Int8Array(N * 4), wind: new Float32Array(M * 3) };
  const { A, B, C, nrm } = f, { h, snow, heat, t, pAnn, tAnn, veg, ice, sea } = pl, top = pl.tmp;
  for (let i = 0, o = 0; i < N; i++, o += 4) {
    const w = pl.isLake(i) ? pl.fill[i] : sea;
    A[o] = h[i]; A[o + 1] = w; A[o + 2] = snow[i]; A[o + 3] = heat[i];
    B[o] = t[i]; B[o + 1] = pAnn[i]; B[o + 2] = veg[i]; B[o + 3] = ice[i]; C[i] = tAnn[i];
    top[i] = (h[i] > w ? h[i] : w) + ice[i] * 0.2;
  }
  const { pos, nbr, deg } = GROUND;
  for (let i = 0; i < N; i++) {
    const a = i * 3, d = deg[i]; let gx = 0, gy = 0, gz = 0;
    for (let k = 0; k < d; k++) {
      const j = nbr[i * 6 + k], b = j * 3, x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2], q = (top[j] - top[i]) / (x * x + y * y + z * z);
      gx += q * x; gy += q * y; gz += q * z;
    }
    const s = EX * 2 / d; let x = pos[a] - gx * s, y = pos[a + 1] - gy * s, z = pos[a + 2] - gz * s; const l = 127 / Math.sqrt(x * x + y * y + z * z);
    nrm[i * 4] = x * l; nrm[i * 4 + 1] = y * l; nrm[i * 4 + 2] = z * l;
  }
  f.wind.set(pl.wind);
  const msg = { type: "frame", ...f, day: pl.day, age: pl.age, decl: pl.decl(), stats: pl.stats(), burst: burstAll ? 1 - burst / burstAll : 1, p: pl.p };
  const move = [A.buffer, B.buffer, C.buffer, nrm.buffer, f.wind.buffer];
  if (probe >= 0) msg.month = pl.month(probe);
  if (moved || pl.day - riverAt >= 20) {
    riverAt = pl.day; moved = false;
    let c = 0; for (let k = 0; k < pl.count; k++) { const i = pl.order[k]; if (pl.Q[i] > 700 && pl.recv[i] >= 0 && ice[i] < 20) c++; }
    const riv = new Int32Array(c), to = new Int32Array(c), next = new Int32Array(c), q = new Float32Array(c); let o = 0;
    for (let k = 0; k < pl.count; k++) { const i = pl.order[k]; if (pl.Q[i] > 700 && pl.recv[i] >= 0 && ice[i] < 20) { riv[o] = i; const r = to[o] = pl.recv[i]; next[o] = h[r] >= sea ? pl.recv[r] : -1; q[o++] = pl.Q[i]; } }
    msg.riv = { from: riv, to, next, q }; move.push(riv.buffer, to.buffer, next.buffer, q.buffer);
  }
  postMessage(msg, move); waiting = true; sent = performance.now(); dirty = false;
}

function tick() {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (pl) {
    const end = now + (burst ? 45 : 22);
    if (burst) { while (burst > 0 && performance.now() < end) { pl.step(); burst--; dirty = true; } if (!burst) burstAll = 0; }
    else if (playing) {
      acc += dt * rate;
      while (acc >= 1 && performance.now() < end) { pl.step(); acc--; dirty = true; }
      if (acc > 4) acc = 4;
    }
    if (dirty && !waiting && now - sent > 60) frame();
  }
  setTimeout(tick, 4);
}
tick();
