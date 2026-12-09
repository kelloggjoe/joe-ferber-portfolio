import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Tank, GENES, G, crossover, mutate, mulberry32, describe, geneDistance, W, H,
  think, NW, NH, BRAIN_IN, BRAIN_OUT, crossoverBrain, mutateBrain, PLANS, planName, PARTS, hasPart,
} from "../fish/lib/sim.js";

const runs = [11, 22, 33].map((seed) => {
  const tank = new Tank({ seed });
  const founders = tank.fish.map((f) => f.g.slice());
  const pops = [];
  for (let m = 0; m < 8; m++) { tank.advance(60); pops.push(tank.fish.length + tank.eggs.length); }
  return { seed, tank, founders, pops };
});

test("the same seed grows the same tank", () => {
  const a = new Tank({ seed: 7 }), b = new Tank({ seed: 7 });
  a.advance(45); b.advance(45);
  assert.deepEqual(a.fish.map((f) => [f.id, f.x, f.y]), b.fish.map((f) => [f.id, f.x, f.y]));
  const c = new Tank({ seed: 8 });
  c.advance(45);
  assert.notDeepEqual(a.fish.map((f) => f.g), c.fish.map((f) => f.g));
});

test("tanks stay alive and breed for several generations", () => {
  for (const { seed, tank, pops } of runs) {
    assert.ok(pops.every((p) => p > 0), `seed ${seed} went empty: ${pops}`);
    assert.ok(tank.maxGen >= 8, `seed ${seed} only reached generation ${tank.maxGen}`);
    assert.ok(tank.counts.born > 100, `seed ${seed} had ${tank.counts.born} births`);
  }
});

test("the fish change: after eight minutes they no longer look like the founders", () => {
  for (const { seed, tank, founders } of runs) {
    const nearest = tank.fish.map((f) => Math.min(...founders.map((g) => geneDistance(f.g, g))));
    const avg = nearest.reduce((a, b) => a + b, 0) / nearest.length;
    assert.ok(avg > 0.06, `seed ${seed} average distance from founders ${avg.toFixed(3)}`);
  }
});

test("every living fish stays inside the tank with genes in range", () => {
  for (const { tank } of runs) {
    for (const f of tank.fish) {
      assert.ok(f.x >= 0 && f.x <= W && f.y >= 0 && f.y <= H, `fish ${f.id} at ${f.x},${f.y}`);
      assert.equal(f.g.length, GENES.length);
      for (const v of f.g) assert.ok(v >= 0 && v <= 1, `gene ${v}`);
    }
  }
});

test("babies inherit each gene from one parent before mutation", () => {
  const rng = mulberry32(3);
  const a = GENES.map(() => 0.1), b = GENES.map(() => 0.9);
  const kid = crossover(a, b, rng);
  assert.ok(kid.every((v) => v === 0.1 || v === 0.9));
  assert.ok(kid.includes(0.1) && kid.includes(0.9));
  const m = mutate(kid.slice(), mulberry32(4), 1, 0.05);
  assert.ok(m.some((v, i) => v !== kid[i]));
});

test("family records link babies to living or remembered parents", () => {
  const { tank } = runs[0];
  const born = tank.fish.filter((f) => f.rec.parents.length > 0);
  assert.ok(born.length > 0);
  for (const f of born) {
    for (const pid of f.rec.parents) assert.ok(tank.records.has(pid), `parent ${pid} of ${f.id} was forgotten`);
    assert.ok(f.gen >= 1);
  }
});

test("kinds get readable names and the history strip fills in", () => {
  for (const { tank } of runs) {
    assert.ok(tank.liveKinds().length >= 1);
    for (const k of tank.liveKinds()) assert.match(k.name, /^[a-z ]+$/);
    assert.ok(tank.history.length >= 30, `${tank.history.length} snapshots`);
  }
  const g = GENES.map(() => 0.5);
  g[G.hunter] = 0.9;
  assert.match(describe(g), /toothy/);
});

test("a brain turns senses into steering, the same way every time", () => {
  const rng = mulberry32(5);
  const w = Array.from({ length: NW }, () => rng() * 2 - 1);
  const input = [...BRAIN_IN.map(() => rng() * 2 - 1), 1];
  const a = think(w, input, new Array(NH), new Array(BRAIN_OUT.length));
  const b = think(w, input, new Array(NH), new Array(BRAIN_OUT.length));
  assert.deepEqual(a, b);
  assert.ok(a[0] >= -1 && a[0] <= 1 && a[1] >= -1 && a[1] <= 1 && a[2] >= 0 && a[2] <= 1);
  const x = w.map(() => 0.3), y = w.map(() => -0.3);
  const kid = crossoverBrain(x, y, mulberry32(6));
  assert.equal(kid.length, NW);
  assert.ok(kid.every((v) => v === 0.3 || v === -0.3) && kid.includes(0.3) && kid.includes(-0.3));
  const m = mutateBrain(kid.slice(), mulberry32(7));
  assert.equal(m.length, NW);
  assert.ok(m.some((v, i) => v !== kid[i]));
});

test("brains get better at finding food over ten minutes", () => {
  const avg = (a) => a.reduce((s, x) => s + x.skill, 0) / a.length;
  let early = 0, late = 0;
  for (const seed of [12, 16, 18, 21]) {
    const t = new Tank({ seed });
    t.advance(120); const e = avg(t.skill.slice(-8));
    t.advance(480); const l = avg(t.skill.slice(-8));
    assert.ok(l > e + 0.2, `seed ${seed}: ${e.toFixed(2)} -> ${l.toFixed(2)}`);
    early += e; late += l;
  }
  assert.ok(late > 2 * early, `early ${early.toFixed(2)}, late ${late.toFixed(2)}`);
});

test("tanks grow different body plans and parts", () => {
  const plans = new Set(), parts = new Set();
  for (const { tank } of runs) for (const f of tank.fish) {
    plans.add(planName(f.g));
    for (const p of PARTS) if (hasPart(f.g, p)) parts.add(p);
  }
  assert.ok(plans.size >= 3, `plans: ${[...plans]}`);
  assert.ok(parts.size >= 3, `parts: ${[...parts]}`);
  assert.ok(PLANS.length === 14);
});

test("the sim avoids built-in math that rounds differently between browsers", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = await readFile(new URL("../fish/lib/sim.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /Math\.(sin|cos|tan|exp|log|tanh|atan2?|hypot|pow|cbrt|expm1|log1p)\(/);
  assert.doesNotMatch(src, /\*\*/);
});
