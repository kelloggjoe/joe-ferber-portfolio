import test from "node:test";
import assert from "node:assert/strict";
import { Match, METER, L, W, GOAL_W } from "../rooftop-ruckus/lib/sim.js";
const DT = 1 / 120;
const open = (o = {}) => { const m = new Match({ seed: 5, humans: [true, true], ...o }); while (m.phase !== "play") m.step(DT); m.drain(); return m; };
const run = (m, s, f) => { const ev = []; for (let i = 0; i < s / DT; i++) { f?.(m, i); m.step(DT); ev.push(...m.drain()); } return ev; };
const park = m => { for (const p of m.players) if (!p.keeper) { p.x = -20 + p.id * 2; p.z = 13; p.state = "down"; p.T = 99; } }; // everyone out of the way
const wake = (p, x, z) => { Object.assign(p, { x, z, vx: 0, vz: 0, state: "run", T: 0, cool: 0 }); return p; };
const has = (ev, t) => ev.some(e => e.type === t);

test("computer matches always finish, never tie, and stay in the cage", () => {
  let goals = 0; const N = 10;
  for (let s = 1; s <= N; s++) {
    const m = new Match({ seed: s, minutes: 2, humans: [false, false] }); let n = 0;
    while (m.phase !== "end" && n++ < 120 * 900) { m.step(DT); m.events.length = 0; for (const p of [m.ball, ...m.players]) assert.ok(Math.abs(p.x) < L / 2 + 2.5 && Math.abs(p.z) < W / 2 && Number.isFinite(p.y ?? 0), "out of bounds"); }
    assert.equal(m.phase, "end"); assert.notEqual(m.score[0], m.score[1]); goals += m.score[0] + m.score[1];
  }
  assert.ok(goals / N > 1.5 && goals / N < 9, `goals per match ${goals / N}`);
});
function meter(press) { const m = open(); park(m); const p = wake(m.players[0], 10, 0); m.give(p); m.input[0].shoot = true; run(m, 1.1); assert.ok(m.meter, "meter opens"); m.input[0].shoot = false; m.step(DT);
  const ev = run(m, 4, m => { m.input[0].shoot = !!m.meter && press(m.meter); }); return { m, ev }; }
test("two greens on the captain's meter is worth two goals", () => {
  const { m, ev } = meter(k => k.first === null ? Math.abs(k.u - METER.z1) < .02 : k.t > METER.out && Math.abs(k.u - METER.z2) < .02);
  assert.equal(ev.find(e => e.type === "super").grade, 4); assert.ok(has(ev, "blown")); assert.equal(m.score[0], 2);
});
test("a hit during the windup cancels it", () => {
  const m = open(); park(m); const p = wake(m.players[0], 10, 0); m.give(p); m.input[0].shoot = true; run(m, 1.1); assert.ok(m.meter);
  const q = wake(m.players[5], 12, 0); m.lunge(q, "hit", -1, 0); const ev = run(m, .4); assert.ok(has(ev, "denied")); assert.equal(m.meter, null); assert.equal(p.state, "down");
});
test("sidekicks can't open the meter", () => { const m = open(); park(m); m.give(wake(m.players[1], 10, 0)); m.input[0].shoot = true; run(m, 1.5); assert.equal(m.meter, null); });
test("hitting someone off the ball pays the victim's team, hitting the carrier doesn't", () => {
  for (const carrying of [false, true]) { const m = open(); park(m); const v = wake(m.players[1], 0, 0), h = wake(m.players[6], 1.5, 0); if (carrying) m.give(v); else Object.assign(m.ball, { owner: null, x: -15, z: 8 }); m.lunge(h, "hit", -1, 0); const ev = run(m, .3); assert.ok(has(ev, "bighit")); assert.equal(m.items[0].length, carrying ? 0 : 1); assert.equal(m.items[1].length, 0); }
});
test("a slide wins the ball cleanly, a dodge beats it", () => {
  for (const dodge of [false, true]) { const m = open(); park(m); const v = wake(m.players[1], 0, 0), h = wake(m.players[6], 2, 0); m.give(v); m.lunge(h, "slide", -1, 0); if (dodge) m.deke(v, 0, 1); const ev = run(m, .25); assert.equal(m.ball.owner, dodge ? v : h); assert.equal(has(ev, "tackle"), !dodge); }
});
test("timing a one-touch as the ball arrives makes a perfect pass, and shooting off it slows time", () => {
  const m = open(); park(m); const a = wake(m.players[1], -12, 0), b = wake(m.players[2], 0, 0), c = wake(m.players[3], 10, 5); m.give(a); m.pass(a, b, false, false); c.state = "run";
  const near = () => Math.hypot(m.ball.x - b.x, m.ball.z - b.z) < 3.5; m.input[0].x = .9; m.input[0].z = .4; let ev = [];
  for (let i = 0; i < 200 && !has(ev, "pass"); i++) { m.input[0].pass = !m.ball.owner && near(); m.step(DT); ev.push(...m.drain()); if (ev[0]?.type === "pass" && !ev[0].perfect) ev = []; }
  assert.ok(ev.some(e => e.type === "pass" && e.perfect)); m.input[0].pass = false; ev = run(m, 1.2, m => { m.input[0].shoot = !m.ball.owner && Math.hypot(m.ball.x - m.ball.pass?.to.x, m.ball.z - m.ball.pass?.to.z) < 5; });
  assert.ok(has(ev, "focus")); assert.ok(ev.some(e => e.type === "shot" && e.perfect));
});
test("the live rail adds to a knockdown", () => { const m = open(); park(m); const v = wake(m.players[1], 0, -12.5), h = wake(m.players[6], 0, -11); m.ball.owner = null; m.lunge(h, "hit", 0, -1); assert.ok(has(run(m, .5), "zap")); assert.ok(v.T > .9); });
test("shots off target rebound and stay in play", () => { const m = open(); park(m); m.release(m.players[0]); Object.assign(m.ball, { owner: null, x: 15, z: 5, vx: 35, vz: 3, vy: 0 }); run(m, 1); assert.deepEqual(m.score, [0, 0]); assert.ok(GOAL_W < 5); });
