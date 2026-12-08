import { test } from "node:test";
import assert from "node:assert/strict";
import { Tank, GENES, G, crossover, mutate, mulberry32, describe, geneDistance, W, H } from "../fish/lib/sim.js";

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
  const born = tank.fish.filter((f) => f.rec.parents.length === 2);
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
  assert.match(describe(g), /jaw$/);
});
