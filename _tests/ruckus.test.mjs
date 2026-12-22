import test from "node:test";
import assert from "node:assert/strict";
import { Match, METER, L, W, GOAL_W, GOAL_H } from "../rooftop-ruckus/lib/sim.js";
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
function meter(press) { const m = open(); park(m); const p = wake(m.players[0], 10, 0); m.give(p); m.input[0].shoot = true; run(m, .8); assert.ok(m.meter, "meter opens"); m.input[0].shoot = false; m.step(DT);
  const ev = run(m, 4, m => { m.input[0].shoot = !!m.meter && press(m.meter); }); return { m, ev }; }
test("two greens on the captain's meter is worth two goals", () => {
  const { m, ev } = meter(k => k.first === null ? Math.abs(k.u - METER.z1) < .02 : k.t > METER.lead + METER.out && Math.abs(k.u - METER.z2) < .02);
  assert.equal(ev.find(e => e.type === "super").grade, 4); assert.ok(has(ev, "blown")); assert.equal(m.score[0], 2);
});
test("a hit during the windup cancels it", () => {
  const m = open(); park(m); const p = wake(m.players[0], 10, 0); m.give(p); m.input[0].shoot = true; run(m, .8); assert.ok(m.meter);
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
test("the live rail adds to a knockdown", () => { const m = open(); park(m); const v = wake(m.players[1], 0, -14.5), h = wake(m.players[6], 0, -13); m.ball.owner = null; m.lunge(h, "hit", 0, -1); assert.ok(has(run(m, .5), "zap")); assert.equal(v.state, "shock"); run(m, 1); assert.equal(v.state, "down", "drops off the rail after the shock"); });
test("a big hit in the open knocks them down with no shock", () => { const m = open(); park(m); const v = wake(m.players[1], 0, 0), h = wake(m.players[6], 0, 1.5); m.ball.owner = null; m.lunge(h, "hit", 0, -1); const ev = run(m, .6); assert.equal(v.state, "down"); assert.ok(!has(ev, "zap")); });
test("the longer you hold shoot with the stick over, the more it bends, and it still lands on target", () => {
  const bulge = hold => {
    const m = open(); park(m); m.r = () => .5; const p = wake(m.players[1], 6, 0); m.give(p); Object.assign(m.keeper(1), { x: 0, z: 14, state: "daze", T: 99 });
    m.input[0].shoot = true; m.input[0].z = 1; run(m, hold, m => { p.x = 6; p.z = 0; }); m.input[0].shoot = false; m.step(DT); assert.ok(m.ball.shot);
    const path = []; for (let i = 0; i < 300 && m.phase === "play"; i++) { path.push([m.ball.x, m.ball.z]); m.step(DT); }
    assert.equal(m.phase, "goal"); const [x0, z0] = path[0], [x1, z1] = path.at(-1); assert.ok(z1 > .5, "finishes on the side the stick was held");
    return Math.max(...path.map(([x, z]) => Math.abs(z - z0 - (z1 - z0) * (x - x0) / (x1 - x0))));
  };
  const a = bulge(.05), b = bulge(.4), c = bulge(.85); assert.ok(a < .2 && b > .6 && c > b * 1.4, `${a} ${b} ${c}`);
});
test("trick button spins on the spot, or hops with the stick", () => { for (const [z, move] of [[0, "spin"], [1, "hop"]]) { const m = open(); park(m); const p = wake(m.players[1], 0, 0); m.give(p); m.deke(p, 0, z); assert.equal(p.move, move); run(m, .3); assert.equal(Math.abs(p.z) > 1.5, move === "hop"); assert.equal(m.ball.owner, p); } });
test("sliding in from behind takes both players down", () => { const m = open(); park(m); const v = wake(m.players[1], 1.5, 0), h = wake(m.players[6], 0, 0); v.face = 0; m.give(v); m.lunge(h, "slide", 1, 0); run(m, .25); assert.equal(v.state, "down"); assert.equal(h.state, "down"); assert.notEqual(m.ball.owner, h); });
test("shooting a lob out of the air leaves the ground, and only a green pass slows time", () => {
  for (const green of [false, true]) { const m = open(); park(m); const a = wake(m.players[1], 2, 0), b = wake(m.players[2], 13, 2); m.give(a); m.pass(a, b, true, green); let slow = 0, ev = []; for (let i = 0; i < 500 && !has(ev, "shot"); i++) { m.input[0].shoot = Math.hypot(m.ball.x - b.x, m.ball.z - b.z) < 5; m.step(DT); slow += m.timeScale < 1; ev.push(...m.drain()); } const s = ev.find(e => e.type === "shot"); assert.ok(s.trick, "airborne"); assert.equal(b.state, "volley"); assert.equal(slow > 0, green); m.step(DT); assert.equal(m.timeScale, 1); }
});
test("shots off target rebound and stay in play", () => { const m = open(); park(m); m.release(m.players[0]); Object.assign(m.ball, { owner: null, x: 15, z: 5, vx: 35, vz: 3, vy: 0 }); run(m, 1); assert.deepEqual(m.score, [0, 0]); assert.ok(GOAL_W < 5); });

test("the captain can be hit all through the windup, then leaves the ground for the second press", () => {
  const go = () => { const m = open(); park(m); const p = wake(m.players[0], 10, 0); m.give(p); m.input[0].shoot = true; let t = 0; while (!m.meter) { m.step(DT); t += DT; } m.input[0].shoot = false; return { m, p, t }; };
  const a = go(); run(a.m, METER.lead + METER.out); assert.equal(a.p.state, "wind"); assert.ok(a.m.knock(a.p, 1, 0, 9, 1), "still hittable late in the windup"); assert.equal(a.m.meter, null);
  const b = go(); let up = b.t; while (b.p.state === "wind") { b.m.step(DT); up += DT; } assert.ok(Math.abs(up - 1.7) < .1, "leaves the ground after " + up); assert.equal(b.m.meter.second, null); assert.equal(b.m.knock(b.p, 1, 0, 9, 1), false); run(b.m, .3); assert.ok(b.p.h > 2.5); assert.ok(b.m.meter);
});
test("mashing hit rattles the other side's needle", () => { const m = open(); park(m); m.give(wake(m.players[0], 10, 0)); m.input[0].shoot = true; run(m, .8); for (let i = 0; i < 12; i++) { m.input[1].act = i % 2 === 0; m.step(DT); } assert.ok(m.meter.shake > .03); });
test("a keeper holding the ball answers to the stick and throws to a free team mate", () => {
  const m = open(); park(m); const k = m.keeper(0), a = wake(m.players[1], -12, 6), foe = wake(m.players[6], -14, -6), b = wake(m.players[2], -12, -6); m.give(k); const z = k.z; m.input[0].z = 1; run(m, .5); assert.ok(k.z > z + 1, "keeper moves"); assert.ok(Math.abs(k.z) <= 6.5); m.input[0].z = 0; m.input[0].pass = true; m.step(DT); assert.equal(m.ball.pass.to, a, "picks the open one"); m.input[0].pass = false; const ev = run(m, 1.5); assert.ok(!ev.some(e => e.type === "trap" && e.steal)); assert.equal(m.ball.owner, a);
});
test("nobody can pick the keeper's pocket or freeze the match by standing there", () => { const m = open(); park(m); const k = m.keeper(0); wake(m.players[1], -10, 5); wake(m.players[6], -22, 0); m.give(k); run(m, 7); assert.notEqual(m.ball.owner, k, "throws it out on its own in the end"); });
test("slushie freezes, glitter ball shrugs off hits, sweeper knocks down", () => {
  let m = open(); park(m); let a = wake(m.players[1], 0, 0), v = wake(m.players[6], 5, 0); m.give(v); a.face = 0; m.active[0] = 1; m.items[0] = ["slush"]; m.useItem(0); run(m, .5); assert.equal(v.state, "ice"); assert.notEqual(m.ball.owner, v); run(m, 2.3); assert.equal(v.state, "run");
  m = open(); park(m); a = wake(m.players[1], 0, 0); m.active[0] = 1; m.items[0] = ["glitter"]; m.useItem(0); assert.equal(m.knock(a, 1, 0, 9, 1), false);
  m = open(); park(m); a = wake(m.players[1], 0, 0); a.face = 0; v = wake(m.players[6], 8, 4); m.active[0] = 1; m.items[0] = ["sweeper"]; m.useItem(0); assert.ok(has(run(m, 5), "bighit"));
});
test("a hit pressed a moment early still comes out", () => { const m = open(); park(m); const p = wake(m.players[1], 0, 0); m.active[0] = 1; m.ball.owner = null; m.ball.x = 20; p.state = "recover"; p.T = .1; m.input[0].act = true; m.step(DT); m.input[0].act = false; assert.ok(has(run(m, .2), "hit")); });

test("fouls hand out items, but not in a flood", () => { const m = open(); park(m); const v = wake(m.players[6], 0, 0), by = m.players[1]; for (let i = 0; i < 6; i++) { v.state = "run"; v.safe = 0; m.knock(v, 1, 0, 9, .1, by); run(m, .2); } assert.equal(m.items[1].length, 1); });
test("a goal replay shows the goal again and leaves the match alone", async () => {
  const { Replay } = await import("../rooftop-ruckus/lib/replay.js"); const m = open(), tape = new Replay(); for (let i = 0; i < 300; i++) { m.step(DT); m.step(DT); tape.add(m, 1 / 60); } const before = JSON.stringify(m.players.map(p => [p.x, p.z, p.state])), end = [m.ball.x, m.ball.z];
  assert.ok(tape.start(m, 3)); let t = 0, last; while (tape.on && t < 9) { last = [tape.M.ball.x, tape.M.ball.z]; tape.step(1 / 60); t += 1 / 60; } assert.ok(Math.abs(t - 3) < .1, `ran ${t}`); assert.deepEqual(last, end); assert.equal(JSON.stringify(m.players.map(p => [p.x, p.z, p.state])), before);
});
test("every practice drill sets up cleanly for both teams and finishes", async () => {
  const { Practice, DRILLS } = await import("../rooftop-ruckus/lib/practice.js");
  for (const me of [0, 1]) { const m = new Match({ practice: true, humans: [me === 0, me === 1], items: false, seed: 2 }), d = new Practice(m, me), p = () => m.mates(me)[0], us = { p: p() }; let over = false;
    m.input[me].pass = true; m.step(DT); m.input[me].pass = false; assert.equal(d.events(m.drain()), "one", "a real pass counts"); d.set();
    const fake = [{ type: "pass", ...us }, { type: "pass", touch: true, ...us }, { type: "goal", team: me, by: p() }, { type: "shot", bend: .5, ...us }, { type: "shot", volley: true, ...us }, { type: "shot", perfect: true, ...us }, { type: "deke", ...us }, { type: "pass", touch: true, high: true, ...us }, { type: "shot", trick: "header", ...us }, { type: "zap", p: m.mates(1 - me)[0] }, { type: "super", grade: 3, ...us }];
    DRILLS.forEach((D, i) => { assert.equal(d.i, i); if (D.foe) { const v = m.mates(1 - me)[1]; assert.ok(Math.abs(v.z) > 11); } else assert.equal(m.ball.owner, p()); let n = 0; while (d.events([fake[i]]) !== "done") assert.ok(n++ < 5); for (let k = 0; k < 200; k++) { m.step(DT); m.drain(); over = d.step(DT); if (over || d.i > i) break; } }); assert.ok(over); }
});

const loose = (m, o) => Object.assign(m.ball, { owner: null, pass: null, shot: null, spin: 0, top: 0, vx: 0, vy: 0, vz: 0, y: .35, x: 0, z: 0, last: null }, o);
test("hard shots slow down in the air, and passes still reach their man", () => { const m = open(); park(m); loose(m, { x: -20, vx: 36, y: 1, vy: 6 }); const v = m.ball.vx; run(m, .5); assert.ok(m.ball.vx < v * .92 && m.ball.vx > v * .6); });
test("a lob checks up when it lands", () => { const m = open(); park(m); const a = wake(m.players[1], -14, 0), b = wake(m.players[2], 4, 0); m.give(a); m.pass(a, b, true, false); b.state = "down"; b.T = 99; b.z = 13; const v = Math.hypot(m.ball.vx, m.ball.vz); assert.ok(has(run(m, 1.7), "bounce")); assert.ok(Math.hypot(m.ball.vx, m.ball.vz) < v * .75); });
test("sidespin comes off the rail differently from a straight ball", () => { const go = spin => { const m = open(); park(m); loose(m, { z: 5, vz: 18, spin }); while (m.ball.vz > 0) m.step(DT); return m.ball.vx; }; assert.ok(Math.abs(go(0)) < .5); assert.ok(Math.abs(go(1.5) - go(-1.5)) > 2); });
test("the post and the crossbar keep the ball out", () => {
  for (const o of [{ z: GOAL_W + .1, y: 1 }, { z: 0, y: GOAL_H + .05 }]) { const m = open(); park(m); Object.assign(m.keeper(1), { x: 5, z: 12, state: "daze", T: 99 }); loose(m, { x: 35, vx: 30, vy: 1.5, ...o }); const ev = run(m, .4); assert.ok(has(ev, "post"), JSON.stringify(o)); assert.equal(m.score[0], 0); assert.ok(m.ball.x < L / 2); }
});
test("a loose ball bounces off someone lying in its way", () => { const m = open(); park(m); const p = wake(m.players[1], 0, 0); p.state = "down"; p.T = 9; loose(m, { x: -4, vx: 14 }); assert.ok(has(run(m, .6), "thud")); assert.ok(m.ball.vx < 0); });

test("heavier players and run-ups throw people further", () => { const go = (h, v, sp) => { const m = open(); park(m); m.ball.owner = null; m.ball.x = 20; const a = wake(m.players[h], -2.2, 0), b = wake(m.players[v], 0, 0); a.vx = sp; m.lunge(a, "hit", 1, 0); run(m, 1.2); return b.x; }; assert.ok(go(3, 6, 0) > go(1, 8, 0) * 1.5); assert.ok(go(2, 7, 9) > go(2, 7, 0) * 1.15); });
test("head-on hits don't favour a team", () => { const go = (i, j) => { const m = open(); park(m); m.ball.owner = null; m.ball.x = 20; const a = wake(m.players[i], -1.8, 0), b = wake(m.players[j], 1.8, 0); m.lunge(a, "hit", 1, 0); m.lunge(b, "hit", -1, 0); const ev = run(m, .25); return [a.state === "down", b.state === "down", has(ev, "trade")]; }; assert.deepEqual(go(2, 7), [false, false, true]); assert.deepEqual(go(1, 8), [true, false, false]); assert.deepEqual(go(3, 6), [false, true, false]); });
test("sliding into a loose ball knocks it on", () => { const m = open(); park(m); const p = wake(m.players[1], 0, 0); loose(m, { x: 2.5 }); m.lunge(p, "slide", 1, 0); assert.ok(has(run(m, .4), "poke")); assert.ok(m.ball.x > 4 || m.ball.vx > 5); });

test("a light hit only staggers a heavy player, and still jars the ball loose", () => { const m = open(); park(m); const a = wake(m.players[1], -1.8, 0), v = wake(m.players[8], 0, 0); m.give(v); m.lunge(a, "hit", 1, 0); run(m, .16); assert.equal(v.state, "recover"); assert.notEqual(m.ball.owner, v); run(m, .7); assert.equal(v.state, "run"); });
test("being floored twice in a row gets shorter", () => { const m = open(); park(m); const v = wake(m.players[6], 0, 0); m.ball.x = 20; m.ball.owner = null; const down = () => { let t = 0; while (v.state === "down" && t < 3) { m.step(DT); t += DT; } return t; }; m.knock(v, 1, 0, 4, 1.2); const a = down(); run(m, .55); m.knock(v, -1, 0, 4, 1.2); assert.ok(down() < a * .9); });
test("a pass goes to whoever the stick points at", () => { const m = open(); park(m); const a = wake(m.players[0], 0, 0), near = wake(m.players[1], 9, 3), far = wake(m.players[2], 14, -9); m.give(a); assert.equal(m.passTarget(a, .8, -.6), far); assert.equal(m.passTarget(a, 1, .3), near); });
test("tapping switch goes round every team mate", () => { const m = open(); for (const p of m.mates(0)) wake(p, p.id * 4 - 8, p.id * 3 - 4); m.give(wake(m.players[6], 6, 0)); m.active[0] = 0; const seen = new Set([0]); for (let i = 0; i < 3; i++) { m.input[0].pass = true; m.step(DT); m.input[0].pass = false; m.step(DT); seen.add(m.active[0]); } assert.equal(seen.size, 4); });
test("sprinting with the ball turns wider than jogging", () => { const go = turbo => { const m = open(); park(m); const p = wake(m.players[1], -10, 0); m.give(p); m.active[0] = 1; Object.assign(m.input[0], { x: 1, turbo }); run(m, .8); const x = p.x; Object.assign(m.input[0], { x: 0, z: 1 }); run(m, .5); return p.x - x; }; assert.ok(go(true) > go(false) * 1.4, go(true) + ' ' + go(false)); });
const shots = (x, z, power, o = {}) => { let g = 0; const styles = {}; for (let s = 1; s <= 60; s++) { const m = new Match({ seed: s, humans: [true, false] }); m.phase = "play"; park(m); const p = wake(m.players[1], x, z); m.give(p); run(m, .5); m.shoot(p, power, o); for (const e of run(m, .8)) { if (e.type === "goal") g++; if (e.type === "save") styles[e.style] = 1; } } return { g: g / 60, styles }; };
test("keepers save the easy ones and get beaten by the good ones", () => { const weak = shots(22, 0, .15), hard = shots(22, 0, 1), long = shots(3, 0, 1), flat = shots(22, 0, .8), bent = shots(22, 0, .8, { bend: 1, mz: 1 }); assert.ok(weak.g < .4 && hard.g > .45 && long.g < .4, JSON.stringify([weak.g, hard.g, long.g])); assert.ok(bent.g > 0 && flat.g > 0); assert.ok(Object.keys({ ...weak.styles, ...long.styles }).length > 1); });
test("a keeper smothers the ball at your feet, unless you trick past", () => { const go = trick => { const m = open(); park(m); const p = wake(m.players[1], L / 2 - 10, 0), k = m.keeper(1); m.give(p); for (let i = 0; i < 120 && m.ball.owner === p; i++) { p.mx = 1; m.active[0] = 1; m.input[0].x = 1; if (trick && Math.hypot(k.x - m.ball.x, k.z - m.ball.z) < 1.5 && p.state === "run") { p.cool = 0; m.deke(p, 0, 0); } m.step(DT); } return [m.ball.owner === k, k.state === "daze"]; }; assert.deepEqual(go(false), [true, false]); assert.deepEqual(go(true)[1], true); });
test("a hard computer team steps in front of passes", () => { let n = 0; for (let s = 1; s <= 4; s++) { const m = new Match({ seed: s, level: "hard", minutes: 1, humans: [false, false] }); while (m.phase !== "end") { m.step(DT); for (const e of m.drain()) if (e.type === "trap" && e.steal) n++; } } assert.ok(n / 4 > 5, String(n)); });
test("the keeper can throw it out while everyone else is on the floor", () => { const m = open(); park(m); const k = m.keeper(0); m.give(k); k.holdT = 1; m.input[0].x = 1; m.input[0].pass = true; m.step(DT); assert.notEqual(m.ball.owner, k); });
test("mashing every button at random never breaks a match", () => { let q = 7; const r = () => (q = q * 16807 % 2147483647) / 2147483647; for (let s = 1; s <= 6; s++) { const m = new Match({ seed: s, minutes: 1, level: ["easy", "normal", "hard"][s % 3], humans: [true, s % 2 === 0] }); for (let n = 0; n < 120 * 100 && m.phase !== "end"; n++) { if (n % 9 === 0) for (const I of m.input) { I.x = r() * 2 - 1; I.z = r() * 2 - 1; for (const k of ["pass", "shoot", "act", "lob", "turbo", "item", "swap"]) I[k] = r() < .35; } m.step(DT); m.events.length = 0; assert.ok(Number.isFinite(m.ball.x + m.ball.y + m.ball.z)); } } });
test("a pass always finds a person, even facing your own goal", () => { let q = 9; const r = () => (q = q * 16807 % 2147483647) / 2147483647; for (let s = 1; s <= 80; s++) { const m = open(); park(m); for (const p of m.mates(0)) wake(p, r() * 44 - 22, r() * 24 - 12); const p = m.players[s % 4]; m.give(p); m.ball.x = p.x; m.ball.z = p.z; const a = r() * 6.28, I = m.input[0]; I.x = Math.cos(a); I.z = Math.sin(a); I.pass = true; I.lob = s % 2 === 0; m.step(DT); I.pass = I.lob = false; const to = m.ball.pass.to; for (let i = 0; i < 400 && !m.ball.owner; i++) m.step(DT); assert.equal(m.ball.owner, to, "seed " + s); assert.equal(m.score[1], 0); } });
const lobbed = () => { const m = open(); park(m); const a = wake(m.players[1], -8, 0), b = wake(m.players[2], 6, 2); m.give(a); m.pass(a, b, true, false); return { m, a, b }; };
test("a lob lifts the catcher into the air, out of reach, and he lands with the ball", () => { const { m, b } = lobbed(); for (let i = 0; i < 400 && m.ball.owner !== b; i++) m.step(DT); assert.equal(b.state, "air"); assert.ok(b.h > 1.6, String(b.h)); assert.equal(m.knock(b, 1, 0, 14, 1), false); run(m, 1); assert.equal(b.state, "run"); assert.equal(b.h, 0); assert.equal(m.ball.owner, b); });
test("the catcher can be hit before jumping", () => { const { m, b } = lobbed(); run(m, .3); assert.equal(b.state, "run"); assert.equal(m.knock(b, 1, 0, 14, 1), true); const ev = run(m, .8); assert.ok(!has(ev, "jump")); assert.notEqual(m.ball.owner, b); });
test("from the air a pass goes down to feet and a shot is a volley", () => { for (const k of ["pass", "shoot"]) { const { m, a, b } = lobbed(); for (let i = 0; i < 400 && m.ball.owner !== b; i++) m.step(DT); run(m, .05); m.drain(); m.input[0].x = k === "pass" ? -1 : 0; m.input[0][k] = true; m.step(DT); m.input[0][k] = false; const e = m.drain().find(e => e.type === (k === "pass" ? "pass" : "shot")); assert.ok(e); if (k === "pass") { assert.equal(e.lob, false); for (let i = 0; i < 300 && !m.ball.owner; i++) m.step(DT); assert.equal(m.ball.owner, a); assert.equal(a.state, "run"); } else assert.ok(e.volley && e.trick); } });
test("a slide near the ball carrier goes to him wherever you point", () => { const m = open(); park(m); const p = wake(m.players[1], 0, 0), c = wake(m.players[6], 2.4, 1.2); m.give(c); m.lunge(p, "slide", -.4, -1); assert.ok(has(run(m, .4), "tackle")); const f = open(); park(f); const q = wake(f.players[1], 0, 0), d = wake(f.players[6], 9, 0); f.give(d); f.lunge(q, "slide", 0, 1); assert.ok(Math.abs(q.face - Math.PI / 2) < .01); });

// where a held shot goes, with no stick: how far it bows off the straight line
const bow = (x, z, hold) => { const m = open(); park(m); m.r = () => .5; const p = wake(m.players[1], x, z); m.give(p); Object.assign(m.keeper(1), { x: 39, z: 0, state: "daze", T: 99 }); m.input[0].shoot = true; run(m, hold, () => { p.x = x; p.z = z; }); m.input[0].shoot = false; m.step(DT); const pts = []; for (let i = 0; i < 300 && m.phase === "play"; i++) { pts.push([m.ball.x, m.ball.z]); m.step(DT); } assert.equal(m.phase, "goal"); const [x0, z0] = pts[0], [x1, z1] = pts.at(-1); return Math.max(...pts.map(([x, z]) => Math.abs(z - z0 - (z1 - z0) * (x - x0) / (x1 - x0)))); };
test("a held shot bends more the wider and longer it is, and a tap goes straight", () => { const wide = bow(12, 12, .7), mid = bow(12, 0, .7), half = bow(12, 12, .4), tap = bow(12, 12, .03), near = bow(28, 12, .7); assert.ok(wide > 1.8 && wide > mid * 3 && wide > half * 1.8 && wide > near * 1.5 && tap < .25, JSON.stringify([wide, mid, half, tap, near])); });
test("holding a shot plants your feet", () => { const m = open(); park(m); const p = wake(m.players[1], 0, 0); m.give(p); m.input[0].x = 1; run(m, .6); const v = p.vx; m.input[0].shoot = true; run(m, .5); assert.ok(v > 6 && p.vx < v * .35, `${v} ${p.vx}`); });
// passes from a to b, presses the button when the ball is this many seconds away, and says what happened
const play2 = (from, to, first, then, left, also) => { const m = open(); park(m); const a = wake(m.players[1], ...from), b = wake(m.players[2], ...to); if (also) wake(m.players[3], ...also); m.give(a); const D = Math.hypot(to[0] - from[0], to[1] - from[1]), I = m.input[0]; Object.assign(I, { x: (to[0] - from[0]) / D, z: (to[1] - from[1]) / D, ...first }); m.step(DT); Object.assign(I, { x: 0, z: 0, pass: false, lob: false }); m.step(DT); const ev = m.drain(); let slow = 0, down = 0; for (let i = 0; i < 300 && m.phase === "play"; i++) { const ps = m.ball.pass, eta = !ps ? 9 : ps.lob ? ps.at.t - m.t : Math.hypot(b.x - m.ball.x, b.z - m.ball.z) / Math.hypot(m.ball.vx, m.ball.vz); if (!down && ps?.to === b && eta < left) { Object.assign(I, then); down = 1; } else if (down === 1) { for (const k in then) I[k] = k.length > 1 ? false : 0; down = 2; } m.step(DT); slow += m.timeScale < 1; ev.push(...m.drain()); } return { m, a, b, ev, slow }; };
test("first-touch pass: a second press moves it on without a trap", () => { const { ev, slow } = play2([-14, 0], [-2, 0], { pass: true }, { pass: true, x: 1, z: .3 }, .2, [10, 4]); assert.ok(ev.some(e => e.type === "pass" && e.touch && e.p.id === 2)); assert.ok(ev.findIndex(e => e.type === "trap" && e.p.id === 2) < 0); assert.equal(slow, 0); });
test("lob touch pass: headed on from the air", () => { const { ev } = play2([-14, 0], [-2, 0], { pass: true, lob: true }, { pass: true, x: 1, z: .3 }, .5, [10, 4]); assert.ok(has(ev, "jump")); assert.ok(ev.some(e => e.type === "pass" && e.touch && e.high)); });
test("one-timers work off the ground and off a lob, however early you press", () => { for (const lob of [false, true]) for (const left of [.15, .3, 2]) { const { ev, slow } = play2([-6, 0], [9, 3], { pass: true, lob }, { shoot: true }, left); const s = ev.find(e => e.type === "shot"); assert.ok(s?.volley, `${lob} ${left}`); assert.equal(!!s.trick, lob); assert.equal(slow, 0); } });
test("a pass to a free man near goal is green, and a late tap makes it a perfect shot", () => {
  const late = play2([8, -4], [23, 4], { pass: true }, { shoot: true }, .2), early = play2([8, -4], [23, 4], { pass: true }, { shoot: true }, .42); const g = r => [r.ev.find(e => e.type === "pass").perfect, !!r.ev.find(e => e.type === "shot").perfect, r.slow > 0]; assert.deepEqual(g(late), [true, true, true]); assert.deepEqual(g(early), [true, false, false]);
  const m = open(); park(m); const a = wake(m.players[1], 8, -4), b = wake(m.players[2], 23, 4); wake(m.players[7], 24, 5); m.give(a); m.pass(a, b, false, false); assert.equal(m.ball.pass.perfect, false, "not when he's marked");
});
test("keepers stand off their line, follow the ball across, and stay down a moment after a dive", () => {
  const at = (x, z) => { const m = open(); park(m); const p = wake(m.players[1], x, z); m.give(p); run(m, 2, () => { p.x = x; p.z = z; }); return m.keeper(1); }; const mid = at(10, 0), left = at(20, -12), right = at(20, 12), close = at(35, 0); assert.ok(L / 2 - mid.x > 4 && L / 2 - mid.x < 8, String(mid.x)); assert.ok(left.z < -2.5 && right.z > 2.5); assert.ok(close.x > mid.x || close.saveS === "smother");
  let n = 0; for (let s = 1; s < 30; s++) { const m = new Match({ seed: s, humans: [true, false] }); m.phase = "play"; park(m); const p = wake(m.players[1], 18, 6); m.give(p); run(m, .5); m.shoot(p, 1, { hold: 1 }); let was = ""; run(m, 1.4, m => { const k = m.keeper(1); if (was === "dive" && k.state === "recover") n++; was = k.state; }); } assert.ok(n > 5, String(n));
});
