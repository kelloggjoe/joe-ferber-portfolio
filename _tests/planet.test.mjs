import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../planet/lib/physics.js";
let s = 7; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;

test("a low circular orbit stays put", () => {
  const b = { p: [1.5, 0, 0], v: [0, 0, Math.sqrt(1 / 1.5)] }, e0 = P.orbitEnergy(b.p, b.v);
  for (let i = 0; i < 20000; i++) P.step(b, .005, 1, []);
  assert.ok(Math.abs(Math.hypot(...b.p) - 1.5) < .01); assert.ok(Math.abs(P.orbitEnergy(b.p, b.v) - e0) < 1e-3);
});
test("above escape speed leaves, below it comes back", () => {
  assert.equal(P.predict([0, 1.01, 0], [0, P.ESCAPE * 1.1, 0], 1, []).end, "escape");
  assert.equal(P.predict([0, 1.01, 0], [.1, .9, 0], 1, []).end, "hit");
  assert.equal(P.predict([0, 2, 0], [Math.sqrt(.5), 0, 0], 1, []).end, "orbit");
});
test("surface gravity and orbital speed match Earth's", () => { assert.ok(Math.abs(Math.sqrt(6.674e-11 * P.M_KG / (P.R_KM * 1e3)) / 1e3 - P.KMS) < .02); });
test("aimed throws land where they were aimed, even on a turning planet", () => {
  for (let i = 0; i < 40; i++) {
    const rot = t => [Math.sin(.6 + t * .04 + i), .3, Math.cos(.6 + t * .04 + i)].map(x => x / Math.hypot(1, .3));
    const n = rot(0), side = [n[2], 0, -n[0]], from = n.map((x, k) => x * 2.8 + side[k] * (i % 5 - 2) * .6), v = P.aim(from, rot, 1.5 + i * .12);
    const b = { p: [...from], v: [...v] }; let t = 0; while (Math.hypot(...b.p) > 1 && t < 12) { P.step(b, .005, 1, []); t += .005; }
    const want = rot(t); assert.ok(Math.hypot(...b.p.map((x, k) => x - want[k])) < .05, `throw ${i}`);
  }
});
test("crater sizes are in the published range", () => {
  const chicxulub = P.craterKm(14, 2600, 20); assert.ok(chicxulub > 100 && chicxulub < 220, String(chicxulub));
  assert.ok(P.craterKm(.05, 7800, 12.8) > .8 && P.craterKm(.05, 7800, 12.8) < 2); // Meteor Crater
  assert.ok(P.craterAngle(1e6) <= 1.1);
});
test("the planet preset breaks the planet and an asteroid doesn't", () => {
  assert.ok(P.energyJ(6000, P.DENSITY.planet, 50) > P.BINDING); assert.ok(P.energyJ(1500, P.DENSITY.rock, 70) < P.BINDING / 5);
  assert.ok(Math.abs(.6 * 6.674e-11 * P.M_KG ** 2 / (P.R_KM * 1e3) / P.BINDING - 1) < .02);
  assert.ok(P.energyJ(250, P.DENSITY.rock, 20) > P.bindingJ(1700, P.DENSITY.moon)); // one default asteroid breaks the starting moon
});
test("a shattered planet's core falls back together", () => {
  const r = new P.Rubble(300, rand); r.blast([0, 0, 1], .8, rand); let t = 0, res;
  assert.ok(Math.abs(r.m.reduce((a, b) => a + b) - 1) < 1e-4);
  while (t < 9.5) { res = r.step(.0083, t > 2.2); t += .0083; if (t < 2) r.centre(); if (res.left < .02) break; }
  assert.ok(r.core.m > .45, `core ${r.core.m}`); assert.ok([...r.p].every(Number.isFinite)); assert.ok(r.core.m + res.left <= 1.001);
});
