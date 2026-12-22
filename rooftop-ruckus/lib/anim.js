// Player animation. Every frame builds a target pose from what the engine says a player is doing, then eases the skeleton toward it.
// Joint signs: +z swings a limb forward, a knee bends with -z, an elbow with +z, and +x tips toward the player's right.
const sin = Math.sin, cos = Math.cos, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(sin(a), cos(a));
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, back = u => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
// channels: y lift, tz/tx whole-body tilt, ty extra turn, spine and head (z nod, y turn, x lean), then shoulders, elbows, hips, knees for each side
const CH = ['y', 'tz', 'tx', 'ty', 'sz', 'sy', 'sx', 'hz', 'hy', 'hx', 'a0', 'a0x', 'e0', 'a1', 'a1x', 'e1', 'l0', 'l0x', 'k0', 'l1', 'l1x', 'k1', 'lid', 'sq', 'st'], N = CH.length, I = Object.fromEntries(CH.map((c, i) => [c, i]));
// How springy each joint is. 1 settles without overshoot, lower swings past and comes back: loose arms and head, firm hips and legs.
const ZETA = CH.map(c => /^(a|e)[01]/.test(c) ? .62 : c === 'hz' || c === 'hx' ? .6 : c === 'sz' || c === 'sy' || c === 'sx' ? .72 : c === 'sq' ? .45 : c === 'st' || c === 'lid' || c === 'hy' || c === 'y' ? 1 : .86);
// Moves x toward to like a damped spring, exactly, so it's stable at any frame rate.
function spring(X, V, i, to, w, z, dt) {
  const d = X[i] - to, v = V[i]; if (z >= 1) { const q = (v + w * d) * dt, e = Math.exp(-w * dt); X[i] = to + (d + q) * e; V[i] = (v - w * q) * e; return; }
  const e = Math.exp(-z * w * dt), wd = w * Math.sqrt(1 - z * z), c = cos(wd * dt), s = sin(wd * dt), B = (v + z * w * d) / wd; X[i] = to + e * (d * c + B * s); V[i] = e * (v * c - (z * v + w * d) * w / wd * s);
}
const P = {}, zero = () => { for (const c of CH) P[c] = 0; }, set = o => { for (const k in o) P[k] = o[k]; };
// Limbs spread outward first and swing second, so 'outward' still means outward with the arms overhead.
export function setup(a, i) { for (const m of [...a.arms, ...a.legs]) m.up.rotation.order = 'ZYX'; a.cur = new Float32Array(N); a.vel = new Float32Array(N); a.id = i; a.run = i; a.face = null; a.turn = 0; a.was = ''; a.t0 = 0; a.v = 0; a.acc = 0; a.look = 0; }

export function pose(a, p, M, dt, t, calm) {
  const v = Math.hypot(p.vx, p.vz), b = M.ball, st = p.state, has = b.owner === p, id = a.id;
  if (a.was !== st) { a.t0 = 0; a.T0 = Math.max(p.T, .01); if ((a.was === 'deke' || a.was === 'volley' || a.was === 'air' || a.was === 'leap') && st === 'run') a.landT = .18; a.was = st; a.fresh = true; } if (a.landT > 0) a.landT -= dt; a.t0 += dt;
  if (st === 'ice') { a.root.position.set(p.x + (p.T < .6 ? sin(t * 70) * .04 : 0), 0, p.z); return; } // frozen exactly as they were
  if (a.face === null) a.face = p.face; const df = wrap(p.face - a.face); a.face = p.face; if (dt > 0) { a.turn += (clamp(df / dt, -9, 9) - a.turn) * (1 - Math.exp(-dt * 9)); a.acc += (clamp((v - a.v) / dt, -40, 40) - a.acc) * (1 - Math.exp(-dt * 8)); a.v = v; }
  const fwd = p.vx * cos(p.face) + p.vz * sin(p.face), side = p.vz * cos(p.face) - p.vx * sin(p.face), gait = Math.min(1, v / 5.5), fast = clamp((v - 7) / 3, 0, 1);
  a.run += (Math.abs(fwd) * (2.25 - fast * .35) + Math.abs(side) * 2.4) * dt; const f = a.run, S = sin(f), C = cos(f);
  zero(); let k = 16;
  // legs: planted leg straight, swinging leg folds. Arms oppose.
  const idle = 1 - gait, br = sin(t * 2.2 + id * 1.7), shift = sin(t * .7 + id * 2.3);
  const A = (.92 + fast * .4) * gait, sg = fwd < -.5 ? -1 : 1, q = Math.min(1, Math.abs(side) / 4) * (p.keeper ? 1 : 0);
  set({ l0: S * A * sg * (1 - q) + idle * .1, l1: -S * A * sg * (1 - q) - idle * .06, k0: -(.14 + Math.max(0, C) * (1.45 + fast * .6)) * gait - idle * .14, k1: -(.14 + Math.max(0, -C) * (1.45 + fast * .6)) * gait - idle * .1,
    l0x: -.06 - idle * .1 - Math.max(0, S) * q * .6, l1x: .06 + idle * .1 + Math.max(0, S) * q * .6,
    a0: -S * (1.05 + fast * .4) * gait * sg + idle * .08 * br, a1: S * (1.05 + fast * .4) * gait * sg - idle * .08 * br, a0x: -.18 - idle * .1 - gait * .22, a1x: .18 + idle * .1 + gait * .22, e0: .3 + gait * (.55 + fast * .4) + Math.max(0, -S) * .35 * gait, e1: .3 + gait * (.55 + fast * .4) + Math.max(0, S) * .35 * gait,
    y: Math.abs(C) * (.1 + fast * .09) * gait, tz: -Math.min(.42, v * .026 + fast * .16) * (sg > 0 ? 1 : .3) - clamp(a.acc * .008, -.22, .2), tx: clamp(a.turn * .055 * gait, -.34, .34) + shift * .035 * idle,
    sy: S * .34 * gait, sx: C * .09 * gait, sz: br * .025 * idle + .03, hz: Math.min(.22, v * .02), lid: 0, sq: br * .012 * idle - Math.abs(S) * .055 * gait });
  if (!p.keeper && st === 'run' && M.phase === 'play') extras(a, p, M, t, v, fwd, gait, idle, id, set);
  // eyes on the ball
  const rel = wrap(Math.atan2(b.z - p.z, b.x - p.x) - p.face); a.look += ((has ? 0 : clamp(rel, -1.15, 1.15)) - a.look) * (1 - Math.exp(-dt * 7)); P.hy = -a.look * (p.keeper ? .3 : 1) - P.sy; P.hz += clamp((b.y - 1.6) * .12, -.12, .45);
  const bl = (t * .31 + id * .37) % 1; if (bl < .035) P.lid = 1;
  if (has && !p.keeper && gait > .3) { P.sz -= .06; P.hz -= .1; const tap = Math.max(0, S) ** 3 * gait; P.l0 += .3 * tap; P.k0 += .35 * tap; P.a0x -= .2; P.a1x += .2; } // taps it on every other stride
  if (p.keeper && !has && st === 'run') { // low and wide, arms out, rocking on his toes, and lower still when someone is about to shoot
    const foe = b.owner && b.owner.team !== p.team && Math.hypot(b.x - p.x, b.z - p.z) < 26, c = foe ? b.owner.charge >= 0 ? 1 : .7 : .35, bob = sin(t * 7 + id) * .035 * c;
    set({ a0: .75 + .2 * c, a1: .75 + .2 * c, a0x: -.55 - .45 * c, a1x: .55 + .45 * c, e0: .7, e1: .7, y: P.y - .05 - .16 * c + bob, tz: -.1 - .12 * c + P.tz * .4, l0: P.l0 + .42 * c, l1: P.l1 + .42 * c, k0: P.k0 - .75 * c, k1: P.k1 - .75 * c, l0x: P.l0x - .2 * c, l1x: P.l1x + .2 * c, hz: P.hz + .18 * c });
  }
  const since = p.keeper ? M.t - (p.saveT ?? -9) : 9;
  if (p.keeper && has) set({ a0: 1.15, a1: 1.15, a0x: .22, a1x: -.22, e0: .75, e1: .75 });

  // ---- actions
  if (st === 'run' && p.charge >= 0) { const c = Math.min(1, p.charge), j = c > .8 && !calm ? sin(t * 60) * .03 : 0; set({ l1: -.5 - .95 * c, k1: -.7 - 1.25 * c, l0: .2 + .1 * c, k0: -.3 - .25 * c, sy: -.65 * c, sz: .16 * c + j, tz: -.05 - .16 * c, y: -.05 * c, hy: .5 * c, a0: 1.1 * c + .3, a0x: -.7 * c, a1: -1.1 * c, a1x: .5, e0: .5, e1: .4, lid: .3 * c }); if (p.team) set({ tz: -.1 - .3 * c, a0: -.5 * c, a0x: -.4 - .8 * c, a1x: .4 + .8 * c, l1: -.6 - 1.05 * c, st: .35 * c }); k = 20; }
  if (st === 'run' && a.landT > 0 && !(p.kickT > 0)) { const u = a.landT / .18; P.sq = -.16 * u; P.y -= .1 * u; P.k0 -= .5 * u; P.k1 -= .5 * u; P.l0 += .25 * u; P.l1 += .2 * u; P.a0x -= .5 * u; P.a1x += .5 * u; k = 26; } // knees take the landing
  if (st === 'run' && a.dizzy > 0) { a.dizzy -= dt; P.hx += sin(t * 26) * .3 * a.dizzy / .5; P.lid = .4; }
  if (st === 'down') a.dizzy = .5;
  if (st === 'recover' && M.t - (p.clash ?? -9) < .45) { const u = clamp((M.t - p.clash) / .4, 0, 1), q = 1 - u; set({ tz: .5 * q, sz: .3 * q, y: .1 * sin(u * PI), l0: .7 * q, k0: -.9 * q, l1: -.3 * q, k1: -.5, a0: 1.5 * q, a1: 1.5 * q, a0x: -1 * q, a1x: 1 * q, e0: .4, e1: .4, hz: .5 * q, hx: sin(t * 24) * .2 * q, lid: .5 }); k = 30; } // bounced off each other
  else if (st === 'recover' && M.t - (p.stagger ?? -9) < .6) { const u = clamp((M.t - p.stagger) / .55, 0, 1), q = 1 - u, w = sin(u * 15); set({ tz: .38 * q, tx: w * .3 * q, sx: -w * .3 * q, y: Math.abs(w) * .06, l0: .3 + w * .8 * q, k0: -.4 - Math.max(0, w) * .8, l1: .1 - w * .8 * q, k1: -.4 - Math.max(0, -w) * .8, a0: 1 + w * .9 * q, a1: 1 - w * .9 * q, a0x: -1.1 * q, a1x: 1.1 * q, e0: .4, e1: .4, hz: .25 * q, hx: w * .2, lid: .2 }); k = 26; } // windmilling to stay up
  else if (st === 'recover' && p.keeper) { const u = smooth(a.t0 / a.T0), h = sin(u * PI); set({ tx: (a.lean || 1) * 1.3 * (1 - smooth(u * 1.5)), tz: -.35 * h, y: .14 * (1 - u) - .12 * h, l0: .3 + .8 * h, k0: -.4 - 1.3 * h, l1: .9 * h, k1: -.3 - 1.2 * h, a0: 2.4 * (1 - u) + .8 * u, a1: 2.4 * (1 - u) + .8 * u, a0x: -.5 * u, a1x: .5 * u, e0: .3, e1: .3, hz: .15, lid: .4 * (1 - u) }); k = 24; } // up off the floor
  else if (st === 'recover') { const u = a.t0 / a.T0; set({ tz: -.35 * (1 - u), sz: -.25 * (1 - u), a0: sin(t * 22) * 1.1 + .6, a1: cos(t * 22) * 1.1 + .6, a0x: -.8, a1x: .8, hz: .3, lid: .4 }); }
  if (st === 'slide') { const u = Math.min(1, a.t0 / .09); set({ tz: 1.02 * u, y: -.02, l1: .55, k1: -.03, l1x: .12, l0: .75, k0: -1.75, a0: -1.25, a0x: -.6, a1: .5, a1x: 1.2, e0: .15, e1: .4, sz: -.32, sy: .2, hz: -.42, hy: 0, lid: .25 }); k = 30; }
  if (st === 'hit') { const u = clamp(a.t0 / .14, 0, 1); set({ tz: -.42 - .3 * u, y: .12 * sin(u * PI), l0: .8, k0: -.9, l1: -.95, k1: -.35, a0: .6, a0x: -.5, e0: 1.6, a1: .5 + u * .7, a1x: .5, e1: 1.9 - u * .4, sy: .75 * u, sz: -.18, hz: .5, hy: -.4, lid: .35 }); k = 30; }
  if (st === 'down') down(a, p, v, t);
  if (st === 'shock') { const j = () => (Math.random() - .5) * .5; set({ tz: .12 + j() * .2, y: .42, a0: 2 + j(), a1: 2 + j(), a0x: -1 + j(), a1x: 1 + j(), e0: .2, e1: .2, l0: .25 + j(), l1: -.1 + j(), l0x: -.55, l1x: .55, k0: -.2 + j(), k1: -.2 + j(), hx: j(), hz: .35 + j() * .4, lid: 0, sq: .08 + j() * .1 }); k = 60; }
  if (st === 'deke') {
    if (p.move === 'spin') { const u = 1 - p.T / .42; set({ ty: -smooth(u) * PI * 2, y: sin(u * PI) * .16, tx: .22 * sin(u * PI), a0: .4, a1: .4, a0x: -1.25, a1x: 1.25, e0: .3, e1: .3, l0: .25, k0: -.6, l1: -.35 + u * .7, k1: -.7, hy: .5 * sin(u * PI * 2), sq: -.05 }); k = 34; }
    else { const u = 1 - p.T / .36, s = Math.sign(side) || 1, up = sin(u * PI); set({ y: up * .85, tx: s * (.4 * cos(u * PI)), l0: .9 * up, l1: .7 * up, k0: -1.7 * up - .2, k1: -1.5 * up - .2, l0x: -.35 * up, l1x: .35 * up, a0: .7, a1: .7, a0x: -1.5 * up - .2, a1x: 1.5 * up + .2, e0: .4, e1: .4, sx: -s * .2 * up, hz: -.15, sq: u < .15 || u > .85 ? -.1 : .06 }); k = 30; }
  }
  if (st === 'air') { const u = p.airT, up = Math.min(1, u / .44), dn = smooth((u - .74) / .36), s = sin(t * 9 + id), bird = p.team;
    set({ y: p.h, tz: .12 * (1 - up) - .16 * up * (1 - dn), sz: -.12, l0: .75 * up - .35 * dn, k0: -1.35 * up + .8 * dn, l1: -.3 * up + .5 * dn, k1: -.95 * up + .55 * dn, a0: bird ? 1.5 + sin(t * 26) * .55 : 2.3 - 1.1 * up + .3 * dn, a1: bird ? 1.5 + sin(t * 26) * .55 : 2.3 - 1.1 * up + .3 * dn, a0x: -1.05 + s * .08, a1x: 1.05 + s * .08, e0: .25, e1: .25, hz: has ? .3 : -.45, hy: 0, lid: 0, sq: .09 * (1 - up) }); k = 26;
    const f = M.t - (p.flickT ?? -9); if (f < .34) { const q = f / .34, n = q < .25 ? q * 4 : 1 - (q - .25) / .75; set({ sz: -.5 * n, hz: -.75 * n + .1, tz: P.tz - .3 * n, l0: -.6 * n, l1: -.8 * n, k0: -1.1, k1: -1.3, a0: -.7 * n, a1: -.7 * n, e0: .8, e1: .8 }); k = 44; } } // nods it on
  if (st === 'volley') { volley(a, p, side); P.y += p.h || 0; }
  if (st === 'wind') { // over the ball, feet planted, building up. Nothing leaves the ground until the kick.
    const u = M.meter ? Math.min(1, M.meter.t / .9) : 0, j = calm ? 0 : sin(t * 55) * (.012 + .035 * u);
    set({ y: -.05 - .05 * u, tz: -.16 - .1 * u, tx: j, sz: -.1 + j, sy: -.4 - .3 * u + j, l0: .5, k0: -.75 - .2 * u, l1: -.55 - .3 * u, k1: -.85 - .3 * u, l0x: -.2, l1x: .2, a0: .9, a0x: -.8 - .3 * u, e0: 1, a1: -1.2 - .5 * u, a1x: .55, e1: .9, hz: -.05, hy: .35 + .2 * u, lid: .45, sq: -.05 - .05 * u + j }); k = 12;
  }
  if (st === 'leap') { const e = p.lt || 0, u = clamp(e / .34, 0, 1), w = clamp((e - .3) / .2, 0, 1); set({ y: p.h || 0, ty: -PI * 2 * smooth(u), tz: .35, sz: .2, sy: -.7 + w * .4, l1: -1.5 - .2 * w, k1: -1.7, l0: .6, k0: -1.1, a0: 1.8, a0x: -1, e0: .3, a1: -1.4, a1x: 1, e1: .3, hz: -.2, lid: .3, sq: .07 }); k = 26; }
  if (p.kickT > 0 && st === 'run') {
    if (p.keeper) { const u = 1 - p.kickT / .28; set({ a0: 2.7 - u * 2.4, a1: 2.7 - u * 2.4, a0x: -.1, a1x: .1, e0: .5 - u * .4, e1: .5 - u * .4, tz: .15 - u * .4 }); k = 32; }
    else { // through the ball, up, then back under control. Pigeons have short legs, so they throw the whole body and both wings into it.
      const w = p.kickP ?? .5, len = w > .44 ? .34 : .22, u = clamp(1 - p.kickT / len, 0, 1), up = back(Math.min(1, u * 1.9)), off = smooth((u - .55) / .45), bird = p.team ? 1 : 0;
      set({ l1: (1 + w * .75 + bird * .25) * up * (1 - off * .55), k1: -.9 * (1 - u) ** 2 - off * .5, l0: -.15 - w * .35, k0: -.25 - w * .2, tz: (.05 + w * (.24 + bird * .22)) * up * (1 - off * .8), sz: .1 + w * .2, sy: (.35 + w * .4) * u, a0: bird ? 1.1 : -.7 - w * .6, a0x: bird ? -.7 - w * .9 : -.6 - w * .3, a1: bird ? .6 : .8 + w * .5, a1x: bird ? .7 + w * .9 : .7, e0: .3, e1: .4, y: P.y + (.06 + w * (.14 + bird * .16)) * sin(u * PI), hz: -.05 - w * .12, lid: w > .8 ? .4 : 0, st: (.12 + w * (.2 + bird * .55)) * sin(Math.min(1, u * 1.35) * PI) }); k = 40; }
  }
  if (st === 'run' && !(p.kickT > 0) && a.cur[I.y] > .55 && !p.keeper) set({ l0: .5, l1: 1.1, k0: -1.1, k1: -.4, a0: 1.6, a1: 1.6, a0x: -.9, a1x: .9 }); // still coming down
  if (since < .42 && st !== 'dive' && st !== 'daze' && st !== 'reach') { const u = clamp(since / .42, 0, 1), q = 1 - smooth(u), z = sin(Math.min(1, u * 1.6) * PI);
    if (p.saveS === 'parry') { set({ a0: 1.5 + .5 * q, a1: 1.5 + .5 * q, a0x: -.1, a1x: .1, e0: .1, e1: .1, tz: .32 * q, y: P.y + .22 * z, l0: .5 * q, l1: -.4 * q, k0: -.4 * q, lid: 0 }); k = 42; } // both fists
    else if (p.saveS === 'smother') { set({ tz: -.85 * q, y: .1 * z, a0: 1.7, a1: 1.7, a0x: .3, a1x: -.3, e0: .5, e1: .5, l0: -.7 * q, l1: -.9 * q, k0: -.4, k1: -.4, lid: .5 * q }); k = 34; } // falls on it
    else { set({ a0: 1.35, a1: 1.35, a0x: .3, a1x: -.3, e0: .9, e1: .9, tz: .22 * q - .1 * z, sq: -.12 * q, y: P.y - .06 * q, lid: .6 * q }); k = 34; } } // into the chest
  if (st === 'dive') { if (a.t0 <= dt * 1.5) a.lean = Math.sign(side) || 1; const s = a.lean || 1, u = clamp(a.t0 / .5, 0, 1); set({ tx: s * 1.25 * Math.min(1, u * 3), y: .16 + sin(Math.min(1, u * 1.2) * PI) * (.3 + (p.high ?? .5) * .6), a0: 2.75, a1: 2.75, a0x: 0, a1x: 0, e0: .05, e1: .05, l0: .25, l1: -.25, k0: -.5, k1: -.3, hx: -s * .35, lid: 0 }); k = 30; }
  if (st === 'reach') { const u = clamp(a.t0 / .6, 0, 1), up = sin(u * PI); set({ y: p.h || 0, tz: .1 * up, sz: .1, a0: 2.95, a1: 2.95, a0x: -.12 + .1 * up, a1x: .12 - .1 * up, e0: .05, e1: .05, l0: .9 * up, k0: -1.4 * up - .1, l1: -.35 * up, k1: -.5 * up - .1, hz: .5, hy: 0, lid: 0, sq: u < .12 ? -.12 : .1 * up }); k = 34; } // both hands, off the floor
  if (st === 'pounce') { const u = clamp(a.t0 / .16, 0, 1); set({ y: .35 * sin(Math.min(1, a.t0 / .45) * PI) + .1, tz: .5 * u, sy: .3, l1: 1.55 * u, k1: -.05, l0: -.5, k0: -1.3, a0: -.9, a0x: -1.1, a1: 1.4, a1x: 1, e0: .3, e1: .3, hz: -.3, hy: 0, lid: .2 }); k = 34; } // boot first
  if (st === 'blown') { const u = clamp(a.t0 / .2, 0, 1), w = Math.max(0, 1 - a.t0 / .7); set({ tz: 1.35 * u, y: .35 * sin(Math.min(1, a.t0 / .5) * PI) + .1, a0: 1.7 + sin(t * 24) * w, a1: 1.7 - sin(t * 24) * w, a0x: -1, a1x: 1, e0: .2, e1: .2, l0: 1.1 + sin(t * 20) * .4 * w, l1: .8 - sin(t * 20) * .4 * w, k0: -.5, k1: -.6, hz: .2, hx: sin(t * 7) * .3 * u, lid: .5 * u }); k = 26; } // off his feet and into the net
  if (st === 'daze') set({ tz: .26 + sin(t * 5) * .1, tx: cos(t * 5) * .16, hx: sin(t * 6) * .35, hz: .25, a0: -.2 + sin(t * 5) * .3, a1: -.2 - sin(t * 5) * .3, a0x: -.4, a1x: .4, e0: .1, e1: .1, lid: .55 });
  if (p.star > 0 && st === 'run' && !(p.kickT > 0)) { P.a0x -= .5; P.a1x += .5; P.y += Math.abs(S) * .1; }
  mood(a, p, M, t, id, set); if (P.mood) { k = 14; P.mood = 0; }

  // ---- ease the skeleton to the pose
  const c = a.cur, vel = a.vel, W = k * 1.5, exact = st === 'reach' || st === 'volley' || st === 'air' || st === 'deke' || st === 'leap';
  if (Math.abs(c[I.ty]) > .01 && P.ty === 0) c[I.ty] = wrap(c[I.ty]); if (P.tz === 0 || Math.abs(c[I.tz]) > 3.2 && st !== 'volley') c[I.tz] = wrap(c[I.tz]);
  if (dt > 0) for (let i = 0; i < N; i++) {
    const to = P[CH[i]]; if (exact && (i === I.ty || (i === I.tz || i === I.y) && (st === 'volley' || (st === 'air' || st === 'leap' || st === 'reach') && i === I.y))) { vel[i] = 0; c[i] = to; continue; }
    spring(c, vel, i, to, i === I.y ? Math.max(W, 36) : i === I.sq ? Math.max(W, 26) : W, ZETA[i], dt); } if (c[I.lid] < 0) c[I.lid] = 0; for (const j of [I.k0, I.k1]) if (c[j] > .06) c[j] = .06; for (const j of [I.e0, I.e1]) if (c[j] < 0) c[j] = 0; // knees and elbows don't bend backward
  const r = (j, x, y, z) => j.rotation.set(x, y, z), sq = c[I.sq];
  a.root.position.set(p.x, 0, p.z); a.root.rotation.y = -(st === 'volley' && p.trick === 'overhead' ? (p.team ? 0 : PI) : p.face) + c[I.ty];
  a.tilt.position.y = c[I.y]; r(a.tilt, c[I.tx], 0, c[I.tz]);
  r(a.spine, c[I.sx], c[I.sy], c[I.sz]); r(a.head, c[I.hx], c[I.hy], c[I.hz]); a.lids.scale.y = Math.max(.02, c[I.lid]);
  a.arms.forEach((m, i) => { const n = i ? I.a1 : I.a0; r(m.up, c[n + 1] * -1, 0, c[n]); m.lo.rotation.z = c[n + 2]; });
  a.legs.forEach((m, i) => { const n = i ? I.l1 : I.l0; r(m.up, c[n + 1] * -1, 0, c[n]); m.lo.rotation.z = c[n + 2]; m.up.scale.y = i ? 1 + Math.max(0, c[I.st]) : 1; });
  if (a.tail) { const w = sin(t * (3 + gait * 5) + id), l = clamp(-a.turn * .09, -.7, .7); r(a.tail[0], 0, w * (.18 + .1 * gait) + l, -gait * .25 + c[I.y] * -.3); r(a.tail[1], 0, sin(t * (3 + gait * 5) + id - .9) * .3 + l, gait * .2); }
  a.g.scale.set(a.k * (1 - sq * .5), a.k * (1 + sq), a.k * (1 - sq * .5)); a.air = c[I.y];
}
// small things that give a player some life between touches
function extras(a, p, M, t, v, fwd, gait, idle, id, set) {
  const o = M.ball.owner; if (a.acc < -14 && v > 2 && fwd > 0) { const u = clamp(-a.acc / 34, 0, 1); set({ tz: .26 * u, l0: .75 * u, k0: -.25, l1: -.1, k1: -.75 * u, a0: -.5 * u, a1: .9 * u, a0x: -.8 * u, a1x: .8 * u }); return; } // digging the heels in
  if (o && o !== p && o.team === p.team && gait < .75 && Math.hypot(o.x - p.x, o.z - p.z) < 15 && (t * .23 + id * .37) % 1 < .24) { set({ a1: 2.65, a1x: .3 + sin(t * 13) * .28, e1: .15, hz: .14, sz: .08 }); return; } // calling for it
  if (idle > .85 && a.t0 > 2.4) { const c = (t * .16 + id * .41) % 1; if (c > .3) return; const u = sin(c / .3 * PI), s = Math.abs(sin(t * 9));
    if (p.captain) set({ a1: 2.3 * u, a1x: -.25 * u, e1: 1.5 * u, hz: -.15 * u, tz: .05 * u }); else if (p.idx === 1) set({ y: s * .13 * u, l0: s * .7 * u, k0: -s * 1.2 * u, a0: .8 * u, a1: .8 * u, e0: 1.5, e1: 1.5 }); else if (p.idx === 2) set({ l1: .45 * u, k1: -.2 - s * .35 * u, l1x: .2, a0: .5 * u, a0x: -.7 * u, e0: 1.9 * u, a1: .5 * u, a1x: .7 * u, e1: 1.9 * u }); else set({ a0: 1.15 * u, a1: 1.15 * u, a0x: .35 * u, a1x: -.35 * u, e0: 1.5, e1: 1.5, hx: sin(t * 3) * .3 * u }); }
}
// knocked over: thrown back, a bounce, a moment on the floor, then up
function down(a, p, v, t) {
  a.landT = 0; const el = a.t0, left = p.T, fly = clamp(el / .42, 0, 1), heavy = v > 6 || a.big; if (a.fresh) { a.big = v > 7; a.fresh = false; const into = v > .5 ? (p.vx * cos(p.face) + p.vz * sin(p.face)) / v : -1, across = v > .5 ? (p.vz * cos(p.face) - p.vx * sin(p.face)) / v : 0; a.fall = into > .35 ? -1 : 1; a.roll = Math.abs(into) < .6 ? Math.sign(across) || 1 : 0; } // shoved from behind lands on the face, from the side rolls over
  const arc = sin(fly * PI) * (a.big ? .95 : .4) + (el > .42 && el < .62 ? sin((el - .42) / .2 * PI) * .16 : 0), up = clamp(1 - left / .34, 0, 1);
  Object.assign(P, { tz: 1.45 * smooth(fly * 1.8), y: .3 + arc, a0: 1.6 + sin(t * 16) * .5 * (1 - fly), a1: 1.4 + cos(t * 16) * .5 * (1 - fly), a0x: -1.1, a1x: 1.1, e0: .3, e1: .3, l0: .5 + .6 * (1 - fly), l1: .2 + .7 * (1 - fly), k0: -.6, k1: -.9, sz: -.15, hz: -.2 + (1 - fly) * .5, hx: el > .5 ? sin(t * 7) * .22 : 0, hy: 0, lid: el > .4 ? .8 : 0, sy: 0, sx: 0, tx: 0, sq: el > .4 && el < .5 ? -.12 : 0 });
  if (a.roll) { P.tx = a.roll * 1.3 * smooth(fly * 1.8) * (1 - smooth(up)); P.tz *= .3; P.y += .12; P.sx = -a.roll * .2; }
  else if (a.fall < 0) Object.assign(P, { tz: -1.42 * smooth(fly * 1.8), y: .34 + arc, a0: 2.5 + sin(t * 16) * .4 * (1 - fly), a1: 2.3 + cos(t * 16) * .4 * (1 - fly), a0x: -.5, a1x: .5, l0: -.25 - .5 * (1 - fly), l1: .1, k0: -.5 - .7 * (1 - fly), k1: -.3, sz: .12, hz: .35 - .2 * fly });
  if (up > 0 && (a.roll || a.fall < 0)) { const u = smooth(up), h = sin(u * PI); if (!a.roll) P.tz = -1.42 * (1 - u); P.y = .34 * (1 - u); Object.assign(P, { l0: 1.1 * h, k0: -1.6 * h - .1, l1: .5 * h, k1: -1.3 * h, a0: 1 * (1 - u) + .4 * h, a1: 1 * (1 - u) + .4 * h, a0x: -.4, a1x: .4, sz: -.35 * h, hz: .1, lid: .5, hx: 0 }); }
  else if (up > 0) { const u = smooth(up); Object.assign(P, { tz: 1.45 * (1 - u) - .25 * sin(u * PI), y: .3 * (1 - u) - .12 * sin(u * PI), l0: .5 + .7 * sin(u * PI), k0: -.6 - 1.2 * sin(u * PI), l1: .2, k1: -.9 * (1 - u) - .9 * sin(u * PI), a0: -.6, a1: -.4, a0x: -.4, a1x: .4, lid: .5, hx: 0 }); }
}
function volley(a, p, side) {
  const u = clamp(1 - p.T / .5, 0, 1), up = sin(Math.min(1, u * 1.12) * PI), snap = smooth((u - .02) / .22);
  if (p.trick === 'overhead') { const r = (1 - (1 - u) ** 1.7) * PI * 2; Object.assign(P, { ty: 0, tz: r, y: up * .85 + (1 - cos(r)) * 1.18, tx: 0, sz: .25, sy: 0, l1: 1.75 * snap, k1: -.1, st: p.team ? .5 * snap : .15 * snap, l0: .9 - 1.2 * snap, k0: -1.4, a0: 1.2, a1: 1.2, a0x: -1.3, a1x: 1.3, e0: .3, e1: .3, hz: .35, hy: 0, lid: 0 }); }
  else if (p.trick === 'header') Object.assign(P, { ty: 0, tz: u < .12 ? .3 : -.55 * up, y: 1.05 * up, tx: 0, sz: u < .12 ? .4 : -.35, l0: -.7, l1: -.5, k0: -1.3, k1: -1.1, a0: -1, a1: -1, a0x: -.6, a1x: .6, e0: .9, e1: .9, hz: u < .12 ? .5 : -.45, hy: 0, lid: u < .3 ? .7 : 0 });
  else Object.assign(P, { ty: -up * .75, tz: .1, tx: -up * 1.2, y: 1.2 * up, sz: .1, sy: .5 * snap, l1: 1.7 * snap - .3, k1: -.1 - .9 * (1 - snap), st: p.team ? .6 * snap : .15 * snap, l0: -.9 * snap + .5, k0: -.6, l1x: .3, a0: 1.5, a1: -.8, a0x: -1.4, a1x: 1, e0: .2, e1: .2, hz: .1, hy: 0, lid: .2 });
}
// goal celebrations, and the other side feeling it
function mood(a, p, M, t, id, set) {
  if (M.phase === 'lineup' && Math.abs(p.vx) + Math.abs(p.vz) < .6) return stand(p, M, t, id, set);
  const end = M.phase === 'end', goal = M.phase === 'goal'; if (!end && !goal || p.state !== 'run') { a.party = 0; return; }
  const win = goal ? p.team === M.scoredBy : M.score[p.team] > M.score[1 - p.team], star = M.scorer === p; a.party = (a.party || 0) + .016; P.mood = 1;
  const s = t * 7 + id, h = Math.abs(sin(s));
  if (!win) { const w = sin(t * 1.6 + id) * .06; if (p.keeper) set({ tz: -.16, a0: .2, a1: .2, hz: -.3, lid: .6 }); else if (id % 3 === 1) set({ sz: -.22, hz: -.4, a0: 2.5, a1: 2.5, a0x: .35, a1x: -.35, e0: 1.9, e1: 1.9, hy: w * 4, lid: .5 }); else if (id % 3 === 2) set({ y: -.24, sz: -.35, l0: 1.1, k0: -1.7, l1: .2, k1: -1.7, a0: .9, a1: .5, hz: -.35, hy: 0, lid: .7 }); else set({ sz: -.28 + w, hz: -.45, a0: .1, a1: .1, e0: .1, e1: .1, hy: sin(t * 2.4) * .4, lid: .55 }); return; }
  if (star) { const u = (t * 1.05) % 2; if (u < .62) { const q = u / .62; set({ y: sin(q * PI) * .95 + (1 - cos(q * PI * 2)) * 1.12, tz: q * PI * 2, l0: 1.2, l1: 1.2, k0: -1.8, k1: -1.8, a0: 1, a1: 1, e0: 1, e1: 1, hy: 0 }); a.cur[I.tz] = q * PI * 2; a.cur[I.y] = P.y; a.vel[I.y] = a.vel[I.tz] = 0; } else set({ y: h * .12, a0: 2.7, a1: .6, a0x: -.35, a1x: .7, e0: .1 + h * .3, e1: 1.9, hz: .3, l0: .2, l1: -.2, k0: -.2 - h * .3, k1: -.2 - h * .3, hy: 0 }); return; }
  const kind = p.keeper ? 0 : id % 4;
  if (kind === 0) set({ y: h * .6, a0: 2.7, a1: 2.7, a0x: -.4, a1x: .4, e0: .15, e1: .15, l0: .5 * h, k0: -1.1 * h, l1: .2 * h, k1: -.9 * h, hz: .3, hy: 0, sq: h < .15 ? -.12 : .05 });
  if (kind === 1) set({ ty: (t * 5) % (PI * 2), y: h * .15, a0: 1.5, a1: 1.5, a0x: -1.3, a1x: 1.3, e0: .2, e1: .2, l1: .7 * h, k1: -1, hy: 0 });
  if (kind === 2) set({ sx: sin(s) * .3, tx: -sin(s) * .16, y: h * .16, a0: 1.7 + sin(s) * 1.2, a1: 1.7 - sin(s) * 1.2, a0x: -.5, a1x: .5, e0: .5, e1: .5, l0: Math.max(0, sin(s)) * .8, k0: -Math.max(0, sin(s)) * 1.2, l1: Math.max(0, -sin(s)) * .8, k1: -Math.max(0, -sin(s)) * 1.2, hx: -sin(s) * .3, hy: 0 });
  if (kind === 3) set({ tz: .18, y: -.02 + h * .06, a0: 1.3 + h * .9, a1: 1.3 + h * .9, a0x: -.8, a1x: .8, e0: 1.8 - h, e1: 1.8 - h, sz: h * .2, hz: .35, l0: .3, k0: -.55, l1: -.15, k1: -.4, hy: 0 });
}
// the squad on the setup screen, everyone in character
function stand(p, M, t, id, set) {
  if (p.team !== M.show) return; P.mood = 1; const s = sin(t * 2 + id), h = Math.abs(sin(t * 3.2 + id));
  if (p.keeper) set({ a0: .5, a1: 2.2 + s * .35, a0x: -.5, a1x: .5, e0: 1.3, e1: .7, hy: 0, tx: s * .03 });
  else if (p.captain) set({ a0: .35, a0x: -.75, e0: 1.9, a1: .35, a1x: .75, e1: 1.9, tz: .06, sz: .06, hz: .12 + s * .03, hy: s * .2, l0x: -.22, l1x: .22, lid: .3 });
  else if (p.idx === 1) set({ y: h * .07, a0: .9 + s * .2, a1: .9 - s * .2, e0: 1.5, e1: 1.5, l0: h * .35, k0: -h * .8, hy: s * .15 });
  else if (p.idx === 2) set({ a1: 2.5 + s * .2, a1x: .35, e1: .3, a0: .1, a0x: -.4, e0: .6, sx: .06, hz: .1, hy: 0 });
  else set({ a0: .9, a1: .9, a0x: .3, a1x: -.3, e0: 1.75, e1: 1.75, sq: s * .015, tz: .08, l0x: -.25, l1x: .25, lid: .4, hy: s * .1 });
}
