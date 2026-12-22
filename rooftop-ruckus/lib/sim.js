// Rooftop Ruckus: match engine. No DOM and no rendering, so it runs in Node for tests.
// Pitch: x runs goal to goal, z runs across, y is up. Team 0 attacks +x, team 1 attacks -x.

export const L = 80, W = 34, GOAL_W = 4.2, GOAL_H = 3.3, CORNER = 7, NET = 2.6;
const HX = L / 2, HZ = W / 2, G = 20;
// Ball: DRAG is air resistance (grows with speed squared), ROLL is how fast a rolling ball slows, both per second.
const BR = .35, DRAG = .0075, ROLL = 2.6;
// One slice of flight. spin bends the path sideways, more when the ball is moving faster.
function fly(o, h) { const f = 1 - DRAG * Math.hypot(o.vx, o.vy, o.vz) * h, w = (o.spin || 0) * h, x = o.vx; o.vx = (x - o.vz * w) * f; o.vz = (o.vz + x * w) * f; o.vy = o.vy * f - G * h; o.x += o.vx * h; o.y += o.vy * h; o.z += o.vz * h; if (o.spin) o.spin *= 1 - .3 * h; }
// Finds the kick that puts the ball at (tx, ty, tz) after t seconds, with drag and curl accounted for.
function aim(b, tx, ty, tz, t) { const n = Math.ceil(t * 120), h = t / n; for (let i = 0; i < 6; i++) { const o = { ...b }; for (let j = 0; j < n; j++) fly(o, h); b.vx += (tx - o.x) / t; b.vy += (ty - o.y) / t; b.vz += (tz - o.z) / t; } }
// How much of a hold a charge counts as. A quick tap counts as none.
const held = p => Math.max(0, Math.min(1, (p.charge - .18) / .82));
const out = p => p.state === 'down' || p.state === 'shock' || p.state === 'ice';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = Math.hypot;
const dist = (a, b) => hyp(a.x - b.x, a.z - b.z);

export const ITEMS = ['lid', 'puddle', 'espresso', 'alarm', 'slush', 'glitter', 'sweeper'];
// How often each one turns up. The last three favour a team that's behind.
const ODDS = [4, 4, 4, 3, 3, 1, 1], BEHIND = [2, 2, 3, 4, 4, 4, 4];
export const ITEM_NAMES = { lid: 'Bin lid', puddle: 'Mop water', espresso: 'Espresso', alarm: 'Alarm clock', slush: 'Slushie', glitter: 'Glitter ball', sweeper: 'Runaway sweeper' };

export const TEAMS = [
  { name: 'Alley Raccoons', short: 'RAC', captain: 'Duchess',
    names: ['Duchess', 'Zip', 'Marlowe', 'Dumpling', 'Snacks'], cap: { speed: 7.7, shot: 1, pass: .9, hit: .9, mass: 1.05 },
    side: [{ speed: 8.15, shot: .76, pass: .82, hit: .72, mass: .84 }, { speed: 7.8, shot: .78, pass: 1, hit: .85, mass: .98 }, { speed: 7.45, shot: .9, pass: .8, hit: 1.12, mass: 1.25 }] },
  { name: 'Ledge Pigeons', short: 'PIG', captain: 'Big Coo',
    names: ['Big Coo', 'Dart', 'Professor', 'Girder', 'Fizz'], cap: { speed: 7.4, shot: .95, pass: .9, hit: 1.1, mass: 1.15 },
    side: [{ speed: 8.1, shot: .74, pass: .88, hit: .72, mass: .84 }, { speed: 7.75, shot: .76, pass: 1, hit: .85, mass: .98 }, { speed: 7.4, shot: .86, pass: .84, hit: 1.15, mass: 1.28 }] },
  // The campaign's teams. Everyone's built to roughly the same total, spent differently.
  { name: 'Boiler Rats', short: 'RAT', captain: 'Gasket',
    names: ['Gasket', 'Rivet', 'Soot', 'Clank', 'Fuse'], cap: { speed: 7.8, shot: .88, pass: .84, hit: 1.05, mass: .98 },
    side: [{ speed: 8.35, shot: .7, pass: .78, hit: .8, mass: .8 }, { speed: 8, shot: .74, pass: .88, hit: .95, mass: .92 }, { speed: 7.6, shot: .8, pass: .76, hit: 1.15, mass: 1.15 }] },
  { name: 'Laundry Cats', short: 'CAT', captain: 'Velvet',
    names: ['Velvet', 'Socks', 'Lint', 'Bleach', 'Spin'], cap: { speed: 7.95, shot: .92, pass: .94, hit: .75, mass: .95 },
    side: [{ speed: 8.3, shot: .74, pass: .86, hit: .62, mass: .8 }, { speed: 7.9, shot: .8, pass: 1, hit: .72, mass: .92 }, { speed: 7.55, shot: .9, pass: .82, hit: 1, mass: 1.18 }] },
  { name: 'Tank Frogs', short: 'FRG', captain: 'Bigmouth',
    names: ['Bigmouth', 'Skip', 'Moss', 'Puddle', 'Drip'], cap: { speed: 7.4, shot: 1, pass: .96, hit: .95, mass: 1.15 },
    side: [{ speed: 7.95, shot: .82, pass: .9, hit: .7, mass: .86 }, { speed: 7.6, shot: .84, pass: 1, hit: .82, mass: .98 }, { speed: 7.2, shot: .96, pass: .86, hit: 1.12, mass: 1.3 }] },
  { name: 'Harbor Gulls', short: 'GUL', captain: 'Commodore',
    names: ['Commodore', 'Chip', 'Salty', 'Anchor', 'Brine'], cap: { speed: 7.5, shot: 1, pass: .9, hit: 1, mass: 1.1 },
    side: [{ speed: 8.05, shot: .9, pass: .8, hit: .72, mass: .84 }, { speed: 7.7, shot: .92, pass: .92, hit: .82, mass: .98 }, { speed: 7.35, shot: 1, pass: .78, hit: 1.1, mass: 1.25 }] },
  { name: 'Midnight Owls', short: 'OWL', captain: 'Midnight',
    names: ['Midnight', 'Tick', 'Tock', 'Gong', 'Dozer'], cap: { speed: 7.85, shot: 1, pass: .96, hit: 1.1, mass: 1.15 },
    side: [{ speed: 8.2, shot: .84, pass: .9, hit: .8, mass: .88 }, { speed: 7.9, shot: .86, pass: 1, hit: .9, mass: 1 }, { speed: 7.55, shot: .95, pass: .86, hit: 1.18, mass: 1.28 }] },
];

// read is how often it spots a pass to cut out, save how leaky its keeper is (1 is even), wild spreads its shots, shy makes it hold off shooting, big is roughly how many seconds apart it goes for a Skyline Shot.
// range is how far out it will shoot from, chip how often a shot is lifted, loft how often a pass is
export const LEVELS = {
  easy:   { range: 26, chip: .3, loft: .1, read: .2, save: 1.4, think: .62, tackle: .14, deke: .05, volley: .15, meter: .18, speed: .82, react: .5, item: .15, wild: 4.2, shy: .55, big: 80, stop: -.2 },
  normal: { range: 26, chip: .3, loft: .1, read: .45, save: 1.1, think: .42, tackle: .34, deke: .15, volley: .3, meter: .13, speed: .89, react: .4, item: .4, wild: 3.2, shy: .33, big: 80, stop: 0 },
  hard:   { range: 26, chip: .3, loft: .1, read: 1, save: .9, think: .17, tackle: 1.5, deke: .55, volley: .85, meter: .055, speed: 1.04, react: .2, item: .9, wild: 2.1, shy: .1, big: 105, stop: .12 },
};

// Skyline Shot meter: the needle runs 0 to 1 and back. Press once on the way out, once on the way home.
// lead is the flash and the beat before the needle moves. He leaves the ground as the needle turns back, so the second press comes in the air, and hang is the pause before the kick.
export const METER = { lead: .41, out: .5, back: .5, hang: .33, z1: .8, z2: .2, green: .045, greenWide: .085, yellow: .13 };

const field0 = (m, tm, cap) => m.mates(tm).filter(q => q !== cap && !out(q)).sort((x, y) => dist(x, cap) - dist(y, cap));
// Catching a lob: up in JUMP seconds, a short hang, then down with the ball. RISE is how high the feet get, CATCH how high the ball is met.
export const JUMP = .32, HANG = .3, FALL = .34, RISE = 3.3, CATCH = 4.1;
export const blankInput = () => ({ x: 0, z: 0, pass: false, shoot: false, act: false, lob: false, turbo: false, item: false, swap: false });

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const REACH = .6; // how long a keeper is off the ground going up for a high ball
const HOME = [[-4, 0], [-9, -9.5], [-9, 9.5], [-22, 0]], AWAY = [[-13.5, 0], [-15, -8.5], [-15, 8.5], [-26, 0]], CIRCLE = 11; // kicking off, and waiting for it
// Everyone's running speed, set so crossing the pitch takes as long as it should.
const PACE = 1.3;

export class Match {
  // humans: [bool, bool], which teams take input from a person
  constructor({ minutes = 3, level = 'normal', humans = [true, false], seed = Date.now(), items = true, practice = false, teams = [0, 1] } = {}) {
    this.r = rng(seed); this.humans = humans; this.itemsOn = items; this.practice = practice; this.cine = 0; this.buf = [{}, {}]; this.still = 0;
    this.teams = teams; this.level = typeof level === 'string' ? LEVELS[level] : level; this.length = minutes * 60;
    this.clock = this.length; this.t = 0; this.overtime = false;
    this.score = [0, 0]; this.events = []; this.focus = null; this.tempo = 1;
    this.stats = [0, 1].map(() => ({ shots: 0, saves: 0, tackles: 0, passes: 0, perfect: 0, supers: 0, zaps: 0 }));
    this.items = [[], []]; this.props = [];
    this.input = [blankInput(), blankInput()]; this.prev = [blankInput(), blankInput()];
    this.players = [];
    for (let tm = 0; tm < 2; tm++) for (let i = 0; i < 5; i++) {
      const Q = TEAMS[teams[tm]];
      const keeper = i === 4, st = keeper ? { speed: 6, shot: .7, pass: 1, hit: 1, mass: 3 } : i === 0 ? Q.cap : Q.side[i - 1];
      this.players.push({ id: this.players.length, team: tm, idx: i, keeper, captain: i === 0, name: Q.names[i], goals: 0, st: { ...st, speed: st.speed * PACE }, x: 0, z: 0, vx: 0, vz: 0,
        face: tm ? Math.PI : 0, state: 'run', T: 0, cool: 0, charge: -1, buff: 0, star: 0, want: null, wantT: -9, ai: { t: this.r() * .3, x: 0, z: 0 }, hitSet: null });
    }
    this.active = [0, 5];
    this.ball = { x: 0, y: .35, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, lastT: -9, pass: null, shot: null, trail: 0 };
    this.kickoff(this.r() < .5 ? 0 : 1);
  }

  emit(type, d = {}) { this.events.push({ type, ...d }); }
  drain() { const e = this.events; this.events = []; return e; }
  dir(tm) { return tm ? -1 : 1; }
  mates(tm) { return this.players.slice(tm * 5, tm * 5 + 4); }
  keeper(tm) { return this.players[tm * 5 + 4]; }
  // Time slows a little while a green pass is on its way, and a lot once a shot is lined up on it, until it is struck, cut out, or the shooter is hit.
  get timeScale() { return this.tempo; }

  kickoff(tm) {
    this.phase = 'kickoff'; this.phaseT = 1.3; this.props = []; this.meter = null; this.slap = null; this.cine = 0; if (this.practice) tm = this.humans[0] ? 0 : 1;
    for (const p of this.players) {
      const d = this.dir(p.team), h = p.keeper ? [-HX + 3, 0] : (p.team === tm ? HOME : AWAY)[p.idx];
      p.x = h[0] * d; p.z = h[1]; p.vx = p.vz = 0; p.face = d > 0 ? 0 : Math.PI; p.state = 'run'; p.T = 0; p.charge = -1; p.h = p.hv = 0; p.want = null; p.cool = 0; p.buff = p.star = 0;
    }
    const c = this.players[tm * 5]; c.x = -.9 * this.dir(tm); c.z = 0;
    Object.assign(this.ball, { x: 0, y: .35, z: 0, vx: 0, vy: 0, vz: 0, owner: null, pass: null, shot: null, trail: 0, last: null });
    this.give(c); this.active = [0, 5]; this.opening = { tm, T: 1.6 };
    this.emit('kickoff', { team: tm });
  }

  give(p) {
    const b = this.ball;
    b.owner = p; b.spin = b.top = 0; b.pass = null; b.shot = null; b.vx = b.vy = b.vz = 0; b.trail = 0; p.charge = -1; p.holdT = 0; p.want = null;
    if (!p.keeper) this.active[p.team] = p.id;
  }
  release(p) { const b = this.ball; b.owner = null; b.spin = b.top = 0; b.last = p; b.lastT = this.t; p.charge = -1; }
  able(p) { return p.state === 'run' || p.state === 'deke'; }

  // ---------- actions ----------
  passTarget(p, mx, mz) {
    const m = hyp(mx, mz); let best = null, bs = -1e9;
    const fx = m > .3 ? mx / m : Math.cos(p.face), fz = m > .3 ? mz / m : Math.sin(p.face);
    for (const q of this.mates(p.team)) {
      if (q === p || out(q)) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz) || 1, cos = (dx * fx + dz * fz) / d;
      // with the stick pushed, the angle decides and everything else only breaks near ties
      const lane = Math.min(1, this.lane(p, q, p.team)), s = m > .3 ? -Math.acos(clamp(cos, -1, 1)) * 4 - Math.abs(d - 16) * .014 - (1 - lane) * .3 : cos * 1.2 - Math.abs(d - 16) * .027 - (1 - lane) * .8;
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  }
  // The safest team mate for a keeper to throw to
  outlet(k) { let q = null, bv = -99; for (const o of this.mates(k.team)) if (!out(o)) { const v = Math.min(1, this.lane(k, o, k.team)) - this.pressure(o) * 1.6 + this.r() * .15 - Math.abs(dist(k, o) - 17) * .02; if (v > bv) { bv = v; q = o; } } return q || this.players[k.team * 5]; }
  // 1 means nobody is near the line from a to b, 0 means someone stands on it
  lane(a, b, team) {
    let m = 3; const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    for (const o of this.players) {
      if (o.team === team || o.keeper || out(o)) continue;
      const u = clamp(((o.x - a.x) * dx + (o.z - a.z) * dz) / l2, 0, 1);
      if (u > .05) m = Math.min(m, hyp(a.x + dx * u - o.x, a.z + dz * u - o.z));
    }
    return m / 3;
  }
  // A pass goes green when it finds someone with room to shoot: near goal, nobody tight on him, and nobody in the way.
  clean(p, q, lob) {
    const d = this.dir(p.team), D = hyp(HX * d - q.x, q.z), gap = dist(p, q);
    return !p.keeper && !q.keeper && D < 23 && gap > 5 && gap < 28 && this.pressure(q) < .12 && this.pressure(p) < .7 && (lob || this.lane(p, q, p.team) > .8);
  }
  pass(p, q, lob, perfect, touch = false) {
    if (!q) return;
    perfect ||= this.clean(p, q, lob) && (this.humans[p.team] || this.r() < this.level.volley);
    const b = this.ball, high = p.state === 'air' ? p.h : 0; this.release(p); if (high) { lob = false; p.airT = Math.max(p.airT, JUMP + HANG); }
    if (q.state === 'recover' || q.state === 'slide' || q.state === 'hit') { q.state = 'run'; q.T = 0; } // drops what he was doing, the ball's for him
    b.x = p.x + Math.cos(p.face) * .6; b.z = p.z + Math.sin(p.face) * .6; b.y = .35 + high;
    let d = dist(b, q), v = perfect ? 37 : touch ? 31 + d * .4 : 26 + d * .5, t = lob ? .72 + d * .014 : Math.max(high ? .3 : 0, d / v);
    const lx = clamp(q.x + q.vx * t * .75, -HX + 1.5, HX - 1.5), lz = clamp(q.z + q.vz * t * .75, -HZ + 1, HZ - 1);
    const err = (1.05 - p.st.pass) * d * .04;
    const tx = lx + (this.r() - .5) * err, tz = lz + (this.r() - .5) * err;
    const dx = tx - b.x, dz = tz - b.z; d = hyp(dx, dz) || 1;
    b.spin = 0; if (lob) { b.vx = dx / t; b.vz = dz / t; b.vy = G * t / 2; b.top = -.2 * d / t - 1; aim(b, tx, CATCH, tz, t); }
    else if (high) { b.vx = dx / t; b.vz = dz / t; b.vy = 0; aim(b, tx, .5, tz, t); } // out of the air, down to feet
    else { const v0 = Math.sqrt(((ROLL + DRAG * v * v) * Math.exp(2 * DRAG * d) - ROLL) / DRAG); b.vx = dx / d * v0; b.vz = dz / d * v0; b.vy = 0; }
    p.face = Math.atan2(dz, dx); p.kickT = .22; p.kickP = perfect ? .6 : lob ? .5 : .25;
    b.pass = { to: q, from: p, perfect, lob, t0: this.t, at: { x: tx, z: tz, t: this.t + t } }; b.shot = null; b.trail = perfect ? 2 : 1;
    const gk = this.keeper(1 - p.team); if (Math.abs(b.x - gk.x) < 22 && Math.abs(tz - b.z) > 5 && !high) gk.lagT = this.t + .16 + Math.min(.16, Math.abs(tz - b.z) * .012);
    q.want = null; if (!q.keeper) this.active[p.team] = q.id;
    this.stats[p.team].passes++; if (perfect) this.stats[p.team].perfect++;
    if (high) p.flickT = this.t;
    this.emit('pass', { lob, perfect, p, touch, high: high > 0 });
  }
  // Shots only count once you're over halfway. In your own half the button does nothing until you get there.
  past(p) { return p.x * this.dir(p.team) > 0; }
  shoot(p, power, { mz = 0, bend = 0, hold = 0, lob = false, volley = false, perfect = false, acro = false } = {}) {
    const b = this.ball, d = this.dir(p.team), k = this.keeper(1 - p.team), gx = HX * d; this.release(p);
    b.x = p.x + d * .5; b.z = p.z; b.y = acro ? Math.max(1.5, (p.h || 0) + .9) : volley ? .7 : .4;
    // With no stick he goes for whichever side of goal the keeper leaves open from here, and from out wide that's more often the near post.
    const seen = k.x * d > p.x * d + 2 ? p.z + (k.z - p.z) * (gx - p.x) / (k.x - p.x) : k.z, lean = Math.abs(p.z) > 5 ? -Math.sign(p.z) * .7 : 0;
    let side = Math.abs(mz) > .3 ? Math.sign(mz) : seen + lean > .15 ? -1 : seen + lean < -.15 ? 1 : this.r() < .5 ? -1 : 1;
    const D = hyp(gx - p.x, p.z), near = this.pressure(p);
    const err = (.25 + D * .024 + near * .5) * (1.45 - p.st.shot * .6) * (perfect ? .3 : 1) * (this.humans[p.team] ? 1 : this.level.wild);
    let tz = side * GOAL_W * .74 + (this.r() + this.r() - 1) * err * 1.4, ty = .4 + this.r() * 1.8 + (this.r() - .4) * err * .4;
    const dx = gx - b.x, dz = tz - b.z, dd = hyp(dx, dz) || 1;
    let v = (36 + 24 * power) * (.88 + p.st.shot * .12) * (perfect ? 1.12 : 1), t = dd / v;
    if (lob) { t = .62 + dd * .018; v = dd / t; ty = clamp(2.58 + (this.r() - .5) * 1.15 * (1.45 - p.st.shot * .6), 1.7, 3.2); }
    // A held shot leaves wide of its target and hooks back in behind the keeper. A tap goes straight. The longer the hold the more it bends,
    // and most of all from out wide and far away. Going for the far post there's less room to bend it round. From in front of goal there's hardly any, unless the stick is held over as well.
    // About one held, steered shot in ten curls the other way from the stick, which wrong-foots everyone.
    const flip = hold > .3 && Math.abs(bend) > .3 && !lob && this.r() < .1, wide = clamp((Math.abs(p.z) - 1) / 11, 0, 1), room = side * p.z < 0 ? 1 - .75 * wide : 1, swerve = lob ? 0 : room * clamp(side * dd * Math.min(1, dd / 18) * hold * hold * (.016 + .1 * wide) + clamp(bend, -1, 1) * Math.min(3.4, dd * .085), -4.8, 4.8) * (flip ? -1 : 1), hook = Math.min(1, Math.abs(swerve) / 3.2), curl = 8 * swerve / (t * t);
    b.vx = dx / dd * v; b.vz = dz / dd * v - curl * t / 2; b.vy = (Math.max(.3, ty) - b.y) / t + G * t / 2; b.spin = clamp(curl / v, -3.4, 3.4) * d; b.top = lob ? -2 : 1 + 2.5 * power; aim(b, gx, Math.max(BR, ty), tz, t);
    b.pass = null; b.shot = { team: p.team, by: p, power, lob, volley, perfect, flip, t0: this.t, tz, from: D, bend: hook, hold, steer: Math.abs(bend) * (this.humans[p.team] ? 1 : this.level.volley), react: (this.humans[1 - p.team] ? .14 : this.level.react * .8) * (perfect ? 1.7 : volley ? 1.25 : 1), wrong: perfect && this.r() < .85 };
    // How badly placed he was when it left the boot: off his line, moving the wrong way, still sliding across after a pass, or on the floor.
    b.shot.loose = clamp((k.state === 'run' ? 0 : 1) + Math.max(0, Math.abs(k.x - gx) - 4.2) * .55 + (this.t < (k.lagT ?? 0) + .12 ? .55 : 0) + Math.max(0, hyp(k.vx, k.vz) - 3.6) * .16 + (volley ? .25 : 0), 0, 1); b.shot.set = (k.set || 0) > .22 && b.shot.loose < .3; k.set = 0;
    b.trail = perfect ? 3 : hold > .3 || power > .75 ? 2 : 1; p.face = Math.atan2(dz, dx); p.kickT = .34; p.kickP = .45 + power * .55;
    if (acro) { p.state = 'volley'; p.T = .5; p.vx *= .4; p.vz *= .4; p.trick = Math.cos(p.inFace) * d < .2 ? 'overhead' : b.y > 1.4 && this.r() < .4 ? 'header' : 'scissor'; }
    this.stats[p.team].shots++;
    this.emit('shot', { power, volley, perfect, p, lob, hold, bend: hook, trick: acro ? p.trick : null });
  }
  clear(k, mz) {
    const b = this.ball, d = this.dir(k.team); this.release(k); Object.assign(b, { x: k.x + d, z: k.z, y: 1, vx: d * 38, vz: mz * 13, vy: 12, pass: null, shot: null, trail: 1 }); k.kickT = .28; this.emit('shot', { power: .6, p: k });
  }
  pressure(p) { let m = 9; for (const o of this.players) if (o.team !== p.team && !o.keeper && !out(o)) m = Math.min(m, dist(o, p)); return clamp(1 - m / 5, 0, 1); }

  startMeter(p) {
    p.state = 'wind'; p.T = 9; p.vx = p.vz = 0; p.charge = -1; p.face = this.dir(p.team) > 0 ? 0 : Math.PI;
    this.meter = { p, u: 0, t: 0, first: null, second: null, g2: METER.green,
      ai: this.isHuman(p) ? null : [this.noise() * this.level.meter, this.noise() * this.level.meter] };
    this.emit('meter', { p });
  }
  noise() { return this.r() + this.r() - 1; }
  isHuman(p) { return this.humans[p.team] && this.active[p.team] === p.id && this.ball.owner !== this.keeper(p.team); }
  meterPress() {
    const m = this.meter, n = m.t - METER.lead, grade = (d, g) => d <= g ? 2 : d <= g + METER.yellow - METER.green ? 1 : 0; if (n < .12) return;
    if (m.first === null && n < METER.out + .08) { m.first = grade(Math.abs(m.u - METER.z1), METER.green); m.at1 = m.u; if (m.first === 2) m.g2 = METER.greenWide; this.emit('tick', { grade: m.first }); }
    else if (n > METER.out && m.second === null) { m.second = grade(Math.abs(m.u - METER.z2), m.g2); m.at2 = m.u; m.perfect = m.first === 2 && m.second === 2; this.emit('tick', { grade: m.second }); }
  }
  // Up he goes, and only now is he out of reach.
  leap() { const m = this.meter; m.up = true; m.p.state = 'leap'; m.p.T = 9; m.p.lt = 0; this.emit('leap', { p: m.p }); }
  fireMeter() {
    const m = this.meter, p = m.p, s = (m.first || 0) + (m.second || 0), b = this.ball, d = this.dir(p.team), k = this.keeper(1 - p.team);
    this.meter = null; p.state = 'air'; p.T = 9; p.airT = JUMP + HANG; p.kickT = .34; p.kickP = 1; this.release(p);
    const gx = HX * d, D = hyp(gx - p.x, p.z), split = m.first === 1 && m.second === 1 && (m.at1 - METER.z1) * (m.at2 - METER.z2) < 0; // one just over and one just under still beats him
    const lv = this.humans[p.team] ? this.level.stop : 0, save = split || s === 4 ? 0 : m.first && m.second ? clamp([1, 1, .72, .34][s] + lv - (D > 22 ? .15 : 0), .1, .95) : .93, q = this.r();
    b.x = p.x + d * .5; b.z = p.z; b.y = p.h + .5;
    const tz = clamp(k.z, -GOAL_W + .6, GOAL_W - .6), dx = gx - b.x, dz = tz - b.z, dd = hyp(dx, dz), t = dd / 58;
    b.vx = dx / t; b.vz = dz / t; b.vy = (1.2 - b.y) / t; b.spin = 0; b.pass = null; b.trail = 4;
    b.shot = { team: p.team, by: p, power: 1, super: true, grade: s, saved: this.r() < save, how: s >= 2 ? (q < .45 ? 'stun' : q < .8 ? 'slap' : 'hold') : q < .4 ? 'slap' : 'hold', t0: this.t, tz, from: dd };
    this.stats[p.team].shots++; this.stats[p.team].supers++;
    this.emit('super', { grade: s, p });
  }

  // ---------- contact ----------
  knock(v, nx, nz, force, T, by) {
    if (v.keeper || v.state === 'down' || v.state === 'shock' || v.state === 'leap' || v.state === 'air' || v.h > .6 || v.star > 0 || v.safe > this.t) return false;
    if (v.state === 'ice') { force *= 1.25; this.emit('shatter', { p: v }); }
    const had = this.ball.owner === v;
    if (this.meter && this.meter.p === v) { this.meter = null; this.emit('denied', { p: v }); }
    if (had) { this.release(v); Object.assign(this.ball, { vx: nx * 7 + this.noise() * 3, vz: nz * 7 + this.noise() * 3, vy: 5, pass: null, shot: null }); }
    // knocked down again soon after getting up: back on your feet quicker, and safe for longer
    v.grog = this.t - (v.upT ?? -9) < 2.5 ? Math.min(3, (v.grog || 0) + 1) : 0; v.state = 'down'; v.T = T * (1 - .17 * v.grog); v.vx = nx * force; v.vz = nz * force; v.zapped = false; v.charge = -1; v.want = null;
    if (by && !had && by.team !== v.team && this.t - (this.lastFoul?.[v.team] ?? -9) > 5) { (this.lastFoul ||= [])[v.team] = this.t; this.award(v.team); }
    return true;
  }
  award(tm) {
    if (!this.itemsOn || this.items[tm].length >= 2) return;
    const odds = this.score[tm] < this.score[1 - tm] ? BEHIND : ODDS; let n = this.r() * odds.reduce((a, b) => a + b), i = 0; while ((n -= odds[i]) > 0) i++; const it = ITEMS[i]; this.items[tm].push(it); this.emit('award', { team: tm, item: it });
  }
  lunge(p, kind, mx, mz) {
    if (p.state !== 'run' || p.cool > 0) return;
    p.inWay = p.face; if (hyp(mx, mz) > .3) p.face = Math.atan2(mz, mx);
    // light homing, so a lunge at someone close goes where the player meant
    let best = null, bd = 5;
    for (const o of this.players) if (o.team !== p.team && !o.keeper && o.state !== 'down') {
      const d = dist(o, p), a = Math.atan2(o.z - p.z, o.x - p.x), da = Math.abs(Math.atan2(Math.sin(a - p.face), Math.cos(a - p.face)));
      if (d < bd && da < .85) { bd = d; best = o; }
    }
    // For a person, anyone close to the ball carrier is helped onto him, whichever way they're facing if he's right there.
    const c = this.ball.owner; p.aid = null;
    if (this.humans[p.team] && c && c.team !== p.team && !c.keeper && !out(c) && c.state !== 'air') { const D = dist(c, p), a = Math.atan2(c.z - p.z, c.x - p.x), da = Math.abs(Math.atan2(Math.sin(a - p.face), Math.cos(a - p.face))); if (D < 3.4 || D < 6.6 && da < 1.75) { p.aid = c; best = null; const w = D / 17; p.face = Math.atan2(c.z + c.vz * w - p.z, c.x + c.vx * w - p.x); } }
    // A hit is for anybody, ball or no ball. It goes to whoever you're pointing at, or whoever is nearest if you aren't, and bends onto them.
    if (kind === 'hit' && this.humans[p.team] && this.isHuman(p)) {
      const m = hyp(mx, mz), way = m > .3 ? Math.atan2(mz, mx) : p.inWay ?? p.face; let bs = 1e9, pick = null;
      for (const o of this.players) if (o.team !== p.team && !o.keeper && !out(o) && o.state !== 'air' && o.state !== 'leap' && !(o.safe > this.t)) { const D = dist(o, p), a = Math.atan2(o.z - p.z, o.x - p.x), da = Math.abs(Math.atan2(Math.sin(a - way), Math.cos(a - way))); if (D > 5.6 || m > .3 && da > (D < 2.2 ? 2 : 1.3)) continue; const v = D + da * (m > .3 ? 3 : .7) - (o === c ? 1 : 0); if (v < bs) { bs = v; pick = o; } }
      if (pick) { best = null; p.aid = pick; const w = dist(pick, p) / 17; p.face = Math.atan2(pick.z + pick.vz * w - p.z, pick.x + pick.vx * w - p.x); }
    }
    if (best) p.face = Math.atan2(best.z + best.vz * .12 - p.z, best.x + best.vx * .12 - p.x);
    const run = clamp((p.vx * Math.cos(p.face) + p.vz * Math.sin(p.face)) / 13, 0, 1), s0 = kind === 'slide' ? 15.6 + run * 3.4 : 13.5 + run * 3.6, q = p.aid, s = kind === 'hit' && q ? clamp((dist(q, p) - .7) / .3 + (q.vx * Math.cos(p.face) + q.vz * Math.sin(p.face)) * 1.1, s0, 20) : s0; p.power = .84 + run * .3; // a run-up counts
    p.state = kind; p.T = kind === 'slide' ? .46 : p.aid ? clamp((dist(p.aid, p) - .4) / 13, .3, .44) : .3; p.vx = Math.cos(p.face) * s; p.vz = Math.sin(p.face) * s; p.hitSet = null; p.poked = false;
    this.emit(kind, { p });
  }
  // The reach is out in front: the feet in a slide, the shoulder in a hit. Nobody is caught by someone's back.
  contact(p) {
    const lead = p.state === 'slide' ? .62 : .42, hx = p.x + Math.cos(p.face) * lead, hz = p.z + Math.sin(p.face) * lead, b = this.ball;
    if (p.state === 'slide' && !p.poked && !b.owner && !b.shot?.super && b.y < .9 && hyp(b.x - hx, b.z - hz) < .8 && !(b.last === p && this.t - b.lastT < .3)) { // toe on a loose ball, or on someone's pass
      const v = 10 + hyp(p.vx, p.vz) * .45; p.poked = true; b.vx = Math.cos(p.face) * v; b.vz = Math.sin(p.face) * v; b.vy = 2.2; b.spin = b.top = 0; b.pass = null; b.shot = null; b.trail = 0; b.last = p; b.lastT = this.t; this.emit('poke', { p });
    }
    for (const o of this.players) {
      if (o.team === p.team || o.keeper || o.state === 'down' || o.state === 'shock' || p.hitSet === o) continue;
      if (hyp(o.x - hx, o.z - hz) > (p.state === 'slide' ? .86 : 1)) continue;
      p.hitSet = o;
      if (o.state === 'deke') { this.emit('dodge', { p: o }); p.T = 0; p.state = 'recover'; p.T = .55; return; }
      if (p.state === 'hit' && o.state === 'hit' && Math.cos(p.face - o.face) < -.3) { // shoulder to shoulder: clearly more weight and speed wins, otherwise both bounce off
        const mine = p.power * p.st.mass * hyp(p.vx, p.vz), his = o.power * o.st.mass * hyp(o.vx, o.vz), lose = mine > his * 1.22 ? o : his > mine * 1.22 ? p : null;
        if (!lose) { for (const q of [p, o]) { q.state = 'recover'; q.T = .4; q.cool = .2; q.vx = -Math.cos(q.face) * 7; q.vz = -Math.sin(q.face) * 7; q.hitSet = null; } p.clash = o.clash = this.t; this.emit('trade', { p, v: o }); return; }
        if (lose === p) continue;
      }
      const had = this.ball.owner === o, fx = Math.cos(p.face), fz = Math.sin(p.face), D = dist(o, p) || 1, ox = (o.x - p.x) / D, oz = (o.z - p.z) / D, sq = clamp(ox * fx + oz * fz, 0, 1); let nx = fx * .6 + ox * .4, nz = fz * .6 + oz * .4; { const q = hyp(nx, nz) || 1; nx /= q; nz /= q; }
      if (p.state === 'slide') {
        const behind = had && fx * Math.cos(o.face) + fz * Math.sin(o.face) > .8;
        if (!this.knock(o, nx, nz, 5, .75, p)) continue;
        if (behind) { p.state = 'down'; p.T = .7; p.vx *= .4; p.vz *= .4; this.emit('tackle', { p, v: o, had, behind }); return; } // a slide from behind takes both players down
        if (had) { this.stats[p.team].tackles++; p.state = 'run'; p.T = 0; p.vx *= .5; p.vz *= .5; this.give(p); }
        this.emit('tackle', { p, v: o, had });
      } else {
        const F = clamp(16.5 * p.power * (.55 + .45 * p.st.hit) * (.62 + .38 * sq) * (p.st.mass / o.st.mass) ** .55, 8, 23);
        if (!this.knock(o, nx, nz, F, clamp(.55 + F * .043, .9, 1.45), p)) continue;
        if (F < 11) { o.state = 'recover'; o.T = .55; o.cool = .1; o.stagger = this.t; } // too light to floor them, but they lose the ball and their balance
        if (had) this.stats[p.team].tackles++;
        const back = o.st.mass > p.st.mass * 1.2; p.state = 'recover'; p.T = back ? .3 : .16; p.vx *= back ? -.25 : .35; p.vz *= back ? -.25 : .35; this.emit('bighit', { p, v: o, had, F });
      }
      return;
    }
  }
  deke(p, mx, mz) {
    if (p.state !== 'run' || p.cool > 0) return;
    const m = hyp(mx, mz), v = hyp(p.vx, p.vz), k = this.keeper(1 - p.team), sold = p.charge > .12 ? .8 : .42; p.state = 'deke'; p.cool = .85; p.charge = -1;
    if (m < .3) { p.move = 'spin'; p.T = .42; p.vx = Math.cos(p.face) * Math.max(3, v * .8); p.vz = Math.sin(p.face) * Math.max(3, v * .8); }
    else { p.move = 'hop'; p.T = .36; p.vx = mx / m * 14; p.vz = mz / m * 14; }
    this.emit('deke', { p, move: p.move });
    if (this.ball.owner === p && k.state === 'run' && dist(k, p) < 9 && this.t - (k.baitT ?? -9) > 1.4) { k.baitT = this.t;
      if (this.r() < sold) { const a = Math.atan2(p.z - k.z, p.x - k.x), w = m > .3 && Math.abs(mz) > .3 ? -Math.sign(mz) : this.r() < .5 ? -1 : 1; k.state = 'dive'; k.T = .52; k.high = .2; k.vx = Math.cos(a) * 3; k.vz = w * 9; this.emit('dive', { p: k, fooled: true }); } }
  }
  freeze(p) {
    if (p.keeper || out(p) || p.star > 0 || p.state === 'leap' || p.state === 'air' || p.safe > this.t) return false;
    if (this.meter && this.meter.p === p) { this.meter = null; this.emit('denied', { p }); }
    if (this.ball.owner === p) { this.release(p); Object.assign(this.ball, { vx: this.noise() * 2, vz: this.noise() * 2, vy: 3, pass: null, shot: null }); }
    p.state = 'ice'; p.T = 2.2; p.vx = p.vz = 0; p.charge = -1; p.want = null; this.emit('freeze', { p }); return true;
  }
  useItem(tm) {
    if (out(this.players[this.active[tm]])) return;
    const it = this.items[tm].shift(); if (!it) return;
    const p = this.players[this.active[tm]], c = Math.cos(p.face), s = Math.sin(p.face);
    if (it === 'lid') this.props.push({ kind: 'lid', team: tm, x: p.x + c, z: p.z + s, vx: c * 27, vz: s * 27, T: 4, b: 3 });
    if (it === 'puddle') for (let i = -1; i <= 1; i++) this.props.push({ kind: 'puddle', team: tm, x: clamp(p.x - c * 2 - s * i * 2.2, -HX + 1, HX - 1), z: clamp(p.z - s * 2 + c * i * 2.2, -HZ + 1, HZ - 1), vx: 0, vz: 0, T: 11 });
    if (it === 'espresso') p.buff = 5.5;
    if (it === 'alarm') this.props.push({ kind: 'alarm', team: tm, x: p.x + c, z: p.z + s, vx: c * 16, vz: s * 16, T: 1.15 });
    if (it === 'glitter') p.star = 5;
    if (it === 'slush') this.props.push({ kind: 'slush', team: tm, x: p.x + c, z: p.z + s, vx: c * 26, vz: s * 26, T: 2.2 });
    if (it === 'sweeper') this.props.push({ kind: 'sweeper', team: tm, x: p.x + c * 1.5, z: p.z + s * 1.5, vx: c * 11, vz: s * 11, T: 6.5, last: null });
    this.emit('item', { item: it, team: tm, p });
  }

  // ---------- step ----------
  step(dt) {
    if (this.focus) { const b = this.ball; if (this.phase !== 'play' || b.owner || !b.pass || b.pass.to !== this.focus || !this.able(this.focus)) this.focus = null; }
    const to = this.focus ? .34 : this.phase === 'play' && this.ball.pass?.perfect && !this.ball.owner ? .68 : 1; this.tempo += (to - this.tempo) * (1 - Math.exp(-dt * 22)); if (Math.abs(to - this.tempo) < .01 || this.ball.shot) this.tempo = to; /* the strike snaps straight back to full speed */ dt *= this.tempo;
    this.t += dt;
    if (this.phase === 'end') return;
    if (this.cine > 0) { this.cine -= dt; this.t -= dt; return this.latch(); }
    if (this.phase === 'goal') { this.phaseT -= dt; this.moveAll(dt, true); this.moveBall(dt); if (this.phaseT <= 0) this.overtime && this.score[0] !== this.score[1] ? this.finish() : this.kickoff(this.conceded); return this.latch(); }
    if (this.phase === 'kickoff') { this.phaseT -= dt; this.dribble(this.ball.owner, 1); if (this.phaseT <= 0) { this.phase = 'play'; this.emit('whistle'); } return this.latch(); }
    if (!this.practice) this.clock -= dt * (this.overtime ? -1 : 1);
    if (!this.overtime && this.clock <= 0) {
      if (this.score[0] !== this.score[1]) return this.finish();
      this.overtime = true; this.clock = 0; this.emit('overtime');
    }
    if (this.opening && ((this.opening.T -= dt) <= 0 || this.ball.owner?.id !== this.opening.tm * 5 || hyp(this.ball.x, this.ball.z) > 5)) this.opening = null;
    if (this.slap) this.slapped(); if (this.meter) this.runMeter(dt); this.idle = !this.ball.owner && hyp(this.ball.vx, this.ball.vz) < 1.5 ? (this.idle || 0) + dt : 0; // a ball nobody has gone for
    for (const tm of [0, 1]) if (this.humans[tm]) this.human(tm, dt);
    for (const p of this.players) {
      if (p.keeper) this.keeperAI(p, dt);
      else if (!this.isHuman(p)) { this.fieldAI(p, dt); const g = this.keeper(1 - p.team), D = dist(p, g); if (D < 3 && this.ball.owner !== p && this.ball.pass?.to !== p) { p.mx = (p.mx || 0) + (p.x - g.x) / (D || 1) * (3 - D); p.mz = (p.mz || 0) + (p.z - g.z) / (D || 1) * (3 - D); } } // gives him a wide berth
    }
    // Until the kick-off has been taken nobody on the other side steps into the circle.
    if (this.opening) for (const p of this.mates(1 - this.opening.tm)) { const D = hyp(p.x, p.z); if (D < CIRCLE && (p.mx * p.x + p.mz * p.z) < 0) { const q = (p.mx * p.x + p.mz * p.z) / (D * D); p.mx -= p.x * q; p.mz -= p.z * q; } }
    for (const tm of [0, 1]) if (!this.humans[tm]) this.pickActive(tm);
    this.moveAll(dt, false); this.moveProps(dt); this.moveBall(dt); this.latch();
  }
  // A mistimed Skyline Shot batted straight back lays out whoever hit it.
  slapped() { const { t, at } = this.slap; if (this.t < at) return; if (this.t > at + .8 || out(t)) { this.slap = null; return; } if (t.h > .6) return; this.slap = null; t.state = 'run'; if (this.knock(t, -this.dir(t.team), 0, 11, 1.5)) this.emit('bighit', { p: this.keeper(1 - t.team), v: t }); }
  latch() { for (const i of [0, 1]) this.prev[i] = { ...this.input[i] }; }
  finish() { this.phase = 'end'; this.emit('end'); }

  runMeter(dt) {
    const m = this.meter; m.t += dt; m.shake = (m.shake || 0) * Math.exp(-dt * 2.2); const n = m.t - METER.lead, end = METER.out + METER.back;
    m.u = n <= 0 ? 0 : clamp((n < METER.out ? n / METER.out : 1 - (n - METER.out) / METER.back) + (n < end ? Math.sin(m.t * 44) * m.shake : 0), 0, 1);
    if (m.ai) {
      if (m.first === null && n < METER.out && m.u >= METER.z1 + m.ai[0]) this.meterPress();
      else if (n > METER.out && m.second === null && m.u <= METER.z2 + m.ai[1]) this.meterPress();
    }
    if (!m.up && n > METER.out + .07) this.leap();
    if (n > end + METER.hang) { if (m.perfect && !m.held) { m.held = true; this.cine = 1; this.emit('hold', { p: m.p }); } else this.fireMeter(); }
  }

  human(tm, dt) {
    const I = this.input[tm], P = this.prev[tm], b = this.ball, k = this.keeper(tm), B = this.buf[tm];
    // A button pressed a moment too early, during a recovery or a trick, is remembered and used as soon as it can be.
    const busy = q => q.state === 'recover' || q.state === 'deke' || q.state === 'run' && q.cool > 0, who = this.players[this.active[tm]];
    for (const n of ['shoot', 'act']) if (I[n] && !P[n] && busy(who) && b.owner !== who) B[n] = this.t;
    const hit = n => { if (I[n] && !P[n]) return true; if (B[n] !== undefined && !busy(who)) { const ok = this.t - B[n] < .2; delete B[n]; return ok && !!who && b.owner !== who; } return false; };
    if (hit('swap')) this.items[tm].reverse();
    if (hit('item')) this.useItem(tm);
    let p = this.players[this.active[tm]];
    if (this.meter && this.meter.p.team === tm) { if (hit('shoot')) this.meterPress(); return; }
    if (this.meter && !this.meter.up && (I.act && !P.act || I.pass && !P.pass)) this.meter.shake = Math.min(.08, (this.meter.shake || 0) + .028); // mashing rattles their needle
    // The keeper has it, so the stick, pass and shoot belong to the keeper until it's gone.
    if (b.owner === k) {
      k.mx = k.mz = 0; const m = hyp(I.x, I.z), way = m > .3 ? Math.atan2(I.z, I.x) : this.dir(tm) > 0 ? 0 : Math.PI, df = Math.atan2(Math.sin(way - k.face), Math.cos(way - k.face)); k.face += df * (1 - Math.exp(-dt * 12)); if (k.holdT < .2) return;
      if (hit('pass')) { const q = m > .3 && this.passTarget(k, I.x, I.z) || this.outlet(k); this.pass(k, q, I.lob || this.lane(k, q, tm) < .4, false); } else if (hit('shoot')) this.clear(k, I.z); return;
    }
    const theirs = b.owner && b.owner.team !== tm, receiving = b.pass && b.pass.to === p && !b.owner;
    if (b.owner !== p && !receiving && hit('pass') && b.owner !== k) {
      p = this.switchTo(tm, p, I); this.active[tm] = p.id;
    } else if (b.owner !== p && out(p) && !receiving) { p = this.nearest(tm, b, p); this.active[tm] = p.id; }
    let mx = I.x, mz = I.z; const m = hyp(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    p.turbo = I.turbo;
    if (receiving) {
      const [ax, az] = this.toBall(p); const mine = b.pass.lob || m < .25 ? 0 : .2; mx = mx * mine + ax * (1 - mine); mz = mz * mine + az * (1 - mine); p.turbo = I.turbo || dist(p, b.pass.at) > 1.5;
      if (hit('shoot')) this.want(p, 'shoot', I); else if (hit('pass')) this.want(p, 'pass', I);
      p.mx = mx; p.mz = mz; return;
    }
    p.mx = mx; p.mz = mz;
    if (b.owner === p && p.state === 'air') { // nobody can touch you up here: play it down to a team mate, hit it, or land with it
      if (hit('pass')) this.pass(p, this.passTarget(p, mx, mz), false, false); else if (hit('shoot')) this.past(p) ? this.shoot(p, .8, { mz: I.z, volley: true, acro: true }) : this.emit('early', { p }); return;
    }
    if (!I.shoot) p.early = false;
    if (b.owner === p) {
      if (hit('pass')) this.pass(p, this.passTarget(p, mx, mz), I.lob, false);
      else if (hit('act')) this.deke(p, mx, mz);
      else if (p.state === 'run' && p.charge < 0 && this.past(p) && (hit('shoot') || I.shoot && p.early)) { p.early = false; p.charge = 0; p.bend = 0; this.emit('charge', { p }); } // still holding it as you cross the line counts
      else if (p.charge < 0 && hit('shoot')) { if (!this.past(p)) { p.early = true; this.emit('early', { p }); } }
      else if (p.charge >= 0) {
        if (I.shoot) { p.charge = Math.min(p.charge + dt * 1.5, 1.25); p.bend = clamp(p.bend + clamp(I.z, -1, 1) * dt * 1.65, -1, 1); if (p.captain && p.charge >= 1.1 && p.x * this.dir(tm) > 1 && p.state === 'run') this.startMeter(p); }
        else if (!this.past(p)) p.charge = -1; // pushed back over the line
        else this.shoot(p, Math.min(1, p.charge), { mz: Math.abs(p.bend) > .12 ? p.bend : I.z, bend: Math.abs(p.bend) > .12 ? p.bend : 0, hold: held(p), lob: I.lob });
      }
    } else if (hit('shoot')) this.lunge(p, 'slide', mx, mz);
    else if (hit('act')) this.lunge(p, 'hit', mx, mz);
    else if (!theirs && !b.owner && m < .25 && dist(p, b) < 5) [p.mx, p.mz] = this.toBall(p);
  }
  want(p, kind, I) {
    if (p.want === kind) return; // the first press is the one that's timed
    p.want = kind; p.wantT = this.t; p.lined = false; p.wantLob = I.lob;
    const b = this.ball; if (kind === 'shoot' && this.past(p) && b.pass.perfect && dist(p, b) < 10) { this.focus = p; p.lined = true; this.emit('focus', { p }); }
  }
  nearest(tm, at, not) { let r = null, bd = 1e9; for (const q of this.mates(tm)) if (q !== not && !out(q)) { const d = dist(q, at) + (q.x * this.dir(tm) > at.x * this.dir(tm) ? 3 : 0); if (d < bd) { bd = d; r = q; } } return r || not || this.players[tm * 5]; }
  // Who takes over on a switch: whoever gets in the ball's way soonest, leaning towards where the stick points. Quick repeat taps go round everyone.
  switchTo(tm, from, I) {
    const b = this.ball, d = this.dir(tm), S = (this.swaps ||= [{ t: -9 }, { t: -9 }])[tm], o = b.owner, carried = o && o.team !== tm && !o.keeper; if (this.t - S.t > .9) S.seen = new Set(); S.t = this.t; S.seen.add(from);
    const at = carried ? o : b, m = hyp(I.x, I.z), reach = q => { const v = q.st.speed * 1.2, vx = carried ? o.vx * .5 - d * 4 : b.vx * .8, vz = carried ? o.vz : b.vz * .8; for (let t = 0; t < 3; t += .1) if (hyp(at.x + vx * t - q.x, at.z + vz * t - q.z) < v * t + 1) return t; return 3 + dist(q, at) / 20; };
    const pick = skip => { let r = null, bs = 1e9; for (const q of this.mates(tm)) { if (q === from || out(q) || skip && S.seen.has(q)) continue; const s = reach(q) - (m > .4 ? ((q.x - from.x) * I.x + (q.z - from.z) * I.z) / (dist(q, from) * m || 1) * .45 : 0); if (s < bs) { bs = s; r = q; } } return r; };
    return pick(true) || pick(false) || from;
  }
  pickActive(tm) { const b = this.ball; if (b.owner && b.owner.team === tm) { if (!b.owner.keeper) this.active[tm] = b.owner.id; } else if (!(b.pass && b.pass.from.team === tm)) this.active[tm] = this.nearest(tm, b, null).id; }
  toBall(p) {
    const b = this.ball; if (b.pass && b.pass.to === p && b.pass.lob && b.pass.at.t > this.t) { const x = b.pass.at.x - p.x, z = b.pass.at.z - p.z, m = hyp(x, z); return m < .15 ? [0, 0] : [x / Math.max(m, .8), z / Math.max(m, .8)]; } let t = clamp(dist(p, b) / (p.st.speed + hyp(b.vx, b.vz)), 0, .8);
    if (b.y > 1.8 || b.vy > 2) t = Math.max(t, (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * G * Math.max(0, b.y - 1)))) / G);
    const dx = clamp(b.x + b.vx * t, -HX + .7, HX - .7) - p.x, dz = clamp(b.z + b.vz * t, -HZ + .7, HZ - .7) - p.z, m = hyp(dx, dz);
    return m < .15 ? [0, 0] : [dx / Math.max(m, .8), dz / Math.max(m, .8)];
  }

  // ---------- computer players ----------
  steer(p, tx, tz, turbo) { const dx = tx - p.x, dz = tz - p.z, m = hyp(dx, dz), s = Math.min(1, m / 1.2); p.mx = m < .3 ? 0 : dx / m * s; p.mz = m < .3 ? 0 : dz / m * s; p.turbo = turbo && m > 3; if (!this.isHuman(p)) this.dodgeSpills(p); }
  dodgeSpills(p) { for (const q of this.props) if (q.kind === 'puddle' && q.team !== p.team) { const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz); if (d < 3.4 && dx * p.mx + dz * p.mz > 0) { const s = Math.sign(p.mx * dz - p.mz * dx) || 1, w = (3.4 - d) / 3.4 * 1.4 * (this.humans[p.team] ? 1 : this.level.volley), x = p.mx; p.mx += p.mz * s * w; p.mz -= x * s * w; } } }

  fieldAI(p, dt) {
    const b = this.ball, tm = p.team, d = this.dir(tm), cpu = !this.humans[tm], lv = this.level;
    if (p.state === 'wind' || p.state === 'leap') { p.mx = p.mz = 0; return; }
    if (this.practice && cpu) { p.mx = p.mz = 0; return; }
    if (b.owner === p) return this.carrierAI(p, dt);
    p.ai.t -= dt;
    if (b.pass && b.pass.to === p && !b.owner) {
      [p.mx, p.mz] = this.toBall(p); p.turbo = true;
      if (cpu && !p.want && dist(p, b) < 8) {
        const D = hyp(HX * d - p.x, p.z), roll = this.r();
        p.want = 'none';
        if (D < 24 && roll < lv.volley * (b.pass.perfect ? 1.1 : .75)) this.want(p, 'shoot', {}); else if (D < 35 && roll < lv.volley * .45) this.want(p, 'pass', {});
      }
      return;
    }
    const ours = b.owner ? b.owner.team === tm : b.pass ? b.pass.from.team === tm : null;
    // The captain is winding up: everyone else gets between them and trouble, and takes out whoever is closing in.
    const cap = b.owner && b.owner.team === tm && (b.owner.state === 'wind' || b.owner.goSuper && b.owner.charge > .3) ? b.owner : null;
    if (cap && cpu) {
      const foes = this.mates(1 - tm).filter(o => !out(o)).sort((x, y) => dist(x, cap) - dist(y, cap)), us = field0(this, tm, cap), i = us.indexOf(p), o = foes[i % Math.max(1, foes.length)];
      if (o) { const D = dist(p, o); this.steer(p, o.x + (cap.x - o.x) * .25, o.z + (cap.z - o.z) * .25, true); if (D < 3.2 && dist(o, cap) < 12 && this.r() < (.8 + lv.tackle * 3) * dt * 2) this.lunge(p, 'hit', o.x - p.x, o.z - p.z); return; }
    }
    if (ours === null && !b.shot && (this.nearest(tm, b, null) === p || this.idle > 1 && this.nearest(tm, b, this.players[this.active[tm]]) === p) || (!b.owner && dist(p, b) < 3)) { [p.mx, p.mz] = this.toBall(p); p.turbo = dist(p, b) > 2; return; }
    // Reads a rival's pass: anyone who can step across its path first goes for it, once they've had time to see it.
    if (ours === false && b.pass && !b.owner && cpu && this.t - b.pass.t0 > .1 + lv.think * .5 && (p.ai.read === b.pass || p.ai.seen !== b.pass && (p.ai.seen = b.pass, this.r() < lv.read) && (p.ai.read = b.pass))) { const c = this.cutOff(p); if (c) { this.steer(p, c.x, c.z, true); p.turbo = true; return; } }
    if (p.ai.t <= 0) { p.ai.t = lv.think + this.r() * .25; this.spot(p, ours); }
    this.steer(p, p.ai.x, p.ai.z, hyp(p.ai.x - p.x, p.ai.z - p.z) > (ours ? 5 : 3.5));
    if (cpu && ours === false) {
      const o = b.owner; 
      if (o && !o.keeper && dist(p, o) < 3) { // picks the moment: in front or from the side, when the ball is showing, and not all at once
        const D = dist(p, o) || 1, front = ((p.x - o.x) * Math.cos(o.face) + (p.z - o.z) * Math.sin(o.face)) / D, showing = o.turbo || o.charge >= 0 || o.state !== 'run', crowd = this.mates(tm).some(q => q !== p && (q.state === 'slide' || q.state === 'hit') && dist(q, o) < 4);
        const w = (front < -.6 ? .35 : front > .2 ? 1.35 : .9) * (showing ? 1.4 : .75) * (crowd ? .15 : 1) * (D < 2.3 ? 1.15 : .8) * (o.state === 'deke' ? .2 : 1);
        if (this.r() < Math.min(lv.tackle, 1.05) * w * dt * 1.5) this.lunge(p, front < -.6 || this.r() < .4 ? 'hit' : 'slide', o.x + o.vx * .15 - p.x, o.z + o.vz * .15 - p.z);
      }
      else if (this.r() < lv.tackle * dt * .05) for (const q of this.mates(1 - tm)) if (dist(p, q) < 2) { this.lunge(p, 'hit', q.x - p.x, q.z - p.z); break; }
    }
    if (cpu && this.active[tm] === p.id && this.items[tm].length && this.r() < lv.item * dt * .7) {
      const it = this.items[tm][0], foe = this.nearest(1 - tm, p, null);
      if (it === 'espresso' || it === 'puddle' || it === 'glitter' || it === 'sweeper') this.useItem(tm);
      else if (dist(p, foe) < 14) { p.face = Math.atan2(foe.z - p.z, foe.x - p.x); this.useItem(tm); }
    }
  }
  // Where p can meet the ball before the player it's meant for, or null
  cutOff(p) {
    const b = this.ball, to = b.pass.to, v = p.st.speed * 1.25 * this.level.speed; if (b.pass.lob && b.y > 1.5 && b.vy > -2) return null;
    for (let t = .05; t < 1; t += .07) { const x = b.x + b.vx * t, z = b.z + b.vz * t, h = b.y + b.vy * t - (b.pass.lob ? G * t * t / 2 : 0); if (Math.abs(x) > HX - 1 || Math.abs(z) > HZ - 1) return null; if (hyp(to.x + to.vx * t - x, to.z + to.vz * t - z) < 1.1) return null; if (h < 2 && hyp(x - p.x, z - p.z) < v * t + .5) return { x, z }; }
    return null;
  }
  spot(p, ours) {
    const b = this.ball, tm = p.team, d = this.dir(tm), field = this.mates(tm), others = field.filter(q => q !== b.owner && !(b.pass && b.pass.to === q));
    const jig = () => (this.r() - .5) * 4;
    if (ours) {
      const i = others.indexOf(p), bx = b.x * d; let best = -1e9;
      // One player at a time breaks for the space behind the last defender, timed for when the carrier can see the pass.
      if (b.owner && !b.owner.keeper && i === (this.runner?.[tm] ?? 0) % Math.max(1, others.length) && i !== others.length - 1 && this.pressure(b.owner) < .7) {
        let last = -HX; for (const o of this.mates(1 - tm)) if (!out(o)) last = Math.max(last, o.x * d); let bz = 0, bl = -9;
        for (const z of [-10.5, -5, 0, 5, 10.5]) { const c = { x: clamp(Math.max(last, bx) + 7, -HX + 9, HX - 8) * d, z: z + jig() * .5 }, l = Math.min(1, this.lane(b, c, tm)) * 2 - Math.abs(c.z - p.z) * .05 - Math.abs(c.z) * .025 + (Math.min(...this.mates(1 - tm).map(o => dist(o, c))) > 5 ? .6 : 0); if (l > bl) { bl = l; bz = c.z; p.ai.x = c.x; } }
        p.ai.z = bz; p.ai.t = .55; (this.runner ||= [0, 1])[tm] += this.r() < .3 ? 1 : 0; return;
      }
      const base = i === others.length - 1 && others.length > 2 ? [bx - 12, -b.z * .3] : [Math.min(bx + 12, HX - 9), (i ? 1 : -1) * 7.5];
      for (let n = 0; n < 6; n++) {
        const x = clamp(base[0] + jig() * 2, -HX + 9, HX - 6) * d, z = clamp(base[1] + jig() * 1.6, -HZ + 2, HZ - 2), c = { x, z };
        let near = 11; for (const o of this.mates(1 - tm)) near = Math.min(near, dist(o, c));
        const s = near * .26 + this.lane(b, c, tm) * 3 - dist(p, c) * .07; if (s > best) { best = s; p.ai.x = x; p.ai.z = z; }
      }
      return;
    }
    const order = field.filter(q => !out(q)).sort((a, c) => (dist(a, b) + (a.x * d > b.x * d ? 6 : 0)) - (dist(c, b) + (c.x * d > b.x * d ? 6 : 0)));
    // a person may be pressing already, in which case teammates hold shape
    const press = this.humans[tm] ? this.players[this.active[tm]] : order[0], rest = order.filter(q => q !== press), gx = -HX * d;
    if (b.owner && b.owner.keeper) { const i = order.indexOf(p); p.ai.x = b.x - Math.sign(b.x) * (15 + i * 4.5); p.ai.z = (i % 2 ? -1 : 1) * (2 + i * 2); return; } // give the keeper room to throw it out
    if (p === press) { const o = b.owner || b, t = .25; p.ai.x = o.x + (o.vx || 0) * t - d * .6; p.ai.z = o.z + (o.vz || 0) * t; p.ai.t = Math.min(p.ai.t, .14); return; }
    if (p === rest[0]) { p.ai.x = b.x + (gx - b.x) * .38; p.ai.z = b.z * .62; return; }
    const foes = this.mates(1 - tm).filter(o => o !== b.owner).sort((a, c) => a.x * d - c.x * d), f = foes[Math.max(0, rest.indexOf(p) - 1)] || foes[0];
    // marks a man from the goal side, shading towards the ball so he can step into the pass
    const bx = b.x - f.x, bz = b.z - f.z, bd = hyp(bx, bz) || 1, tight = this.humans[tm] ? 1.4 : 1.2 + this.level.think * 2.5; p.ai.x = f.x + (gx - f.x) * .1 + bx / bd * tight * .7; p.ai.z = f.z * .93 + bz / bd * tight;
  }
  carrierAI(p, dt) {
    const tm = p.team, d = this.dir(tm), lv = this.level, D = hyp(HX * d - p.x, p.z), near = this.nearest(1 - tm, p, null), nd = dist(near, p);
    p.ai.t -= dt; p.holdT += dt;
    if (p.state === 'air') { // one decision at the top of the jump
      if (p.airT < JUMP + .12 || p.ai.air === this.ball.lastT) return; p.ai.air = this.ball.lastT;
      if (D < 23 && this.r() < .3 + lv.volley * .4) return this.shoot(p, .45 + this.r() * .4, { mz: this.r() < .5 ? 1 : -1, volley: true, acro: true });
      if (nd < 4 && this.r() < lv.volley) { const q = this.passTarget(p, d, -p.z / 12); if (q && this.lane(p, q, tm) > .4) this.pass(p, q, false, false); } return;
    }
    if (p.charge >= 0) { p.charge += dt * 1.5; p.mx = d * .6; p.mz = -Math.sign(p.z) * .2;
      if (p.goSuper) { if (p.charge >= 1.1) { p.goSuper = false; this.startMeter(p); } }
      else if (p.charge >= p.ai.pow || nd < 2.2) this.shoot(p, Math.min(1, p.charge), { lob: p.ai.lob, mz: p.ai.bend || p.ai.aim || 0, bend: p.ai.bend * Math.min(1, p.charge), hold: held(p) });
      return; }
    if (nd < 3.3 && (near.state === 'slide' || near.state === 'hit') && this.r() < lv.deke * dt * 14) { const s = this.r() < .5 ? 1 : -1; this.r() < .35 ? this.deke(p, 0, 0) : this.deke(p, -Math.sin(near.face) * s, Math.cos(near.face) * s); }
    if (p.ai.t > 0) return;
    p.ai.t = lv.think * (.7 + this.r() * .6);
    const k = this.keeper(1 - tm);
    if (p.captain && D < 36 && dist(p, k) > 11 && p.x * d > 3 && nd > 5 - lv.volley * 1.3 && this.t > (this.bigT?.[tm] ?? 12) && this.r() < .45 + lv.volley * .4) { p.charge = 0; p.goSuper = true; (this.bigT ||= [12, 12])[tm] = this.t + lv.big * (.7 + this.r() * .6); return; }
    p.goSuper = false;
    if (D < lv.range + 2) { // looks for the open side before shooting, and lifts or bends it when someone is in the way
      const L = [-1, 1].map(z => Math.min(1, this.lane(p, { x: HX * d, z: z * 3.1 }, tm)) + Math.abs(k.z - z * 3.1) * .06), side = L[0] > L[1] ? -1 : 1, open = Math.max(...L), care = .25 + lv.volley * .75;
      const v = (lv.range - D) / 21 + Math.min(.35, Math.abs(k.z - p.z) * .06) - Math.abs(p.z) / 32 - lv.shy - (open < .45 ? .55 * care : 0) + (open > .9 ? .22 * care : 0);
      if (this.r() < v) { p.charge = 0; p.ai.pow = nd < 3 ? .3 + this.r() * .3 : .45 + this.r() * .5; p.ai.lob = Math.abs(k.x) < HX - 4.6 && D > 11 && this.r() < lv.chip; p.ai.aim = this.r() < care ? side : 0; p.ai.bend = this.r() < .4 ? (p.ai.aim || (k.z > 0 ? -1 : 1)) * (.4 + this.r() * .6) : 0; return; } }
    let best = null, bv = this.pressure(p) * -1.3 + .9;
    for (const q of this.mates(tm)) if (q !== p && !out(q)) {
      const Q = hyp(HX * d - q.x, q.z), ln = Math.min(1, this.lane(p, q, tm)), v = ln * 1.1 - (ln < .5 ? .25 + lv.volley * .3 : 0) - this.pressure(q) * .7 + (D - Q) * .03 + (Q < 20 ? .3 : 0) - (dist(p, q) < 5 ? .8 : 0) + this.noise() * .3 + (q.captain && Q < 36 && q.x * d > 1 && this.pressure(q) < .05 ? lv.volley * .5 : 0);
      if (v > bv) { bv = v; best = q; best.lobIt = ln < .35; }
    }
    if (best && p.holdT > (this.pressure(p) > .45 ? Math.min(.4, lv.think * 1.2) : .55 + lv.think)) return this.pass(p, best, best.lobIt || this.r() < lv.loft, false);
    // drive at goal, bending away from whoever is ahead
    let ax = HX * d - p.x, az = -p.z * .7; const m = hyp(ax, az) || 1; ax /= m; az /= m;
    for (const o of this.mates(1 - tm)) { const q = dist(o, p); if (q < 6.5 && o.state !== 'down') { const w = (6.5 - q) / 5.2; ax -= (o.x - p.x) / q * w * .7; az -= (o.z - p.z) / q * w * 1.1; } }
    const n = hyp(ax, az) || 1; p.mx = ax / n; p.mz = az / n; p.turbo = nd > 4.8; this.dodgeSpills(p);
  }

  keeperAI(k, dt) {
    const b = this.ball, d = this.dir(k.team), gx = -HX * d; let s = b.shot; k.turbo = false;
    // a deflection flying at goal is treated like any other shot
    if (!s && !b.owner && !b.pass && b.vx * d < -10 && Math.abs(b.x - gx) < 24 && Math.abs(b.z + b.vz * (gx - b.x) / b.vx) < GOAL_W + .4) s = { team: 1 - k.team, t0: this.t - (this.t - b.lastT > .12 ? 1 : 0), power: .4, react: .36 };
    if (k.state === 'pounce') { // on his way to boot a captain who wound up too close
      const v = this.meter?.p; if (!v || v.team === k.team || v.state !== 'wind') { k.state = 'recover'; k.T = .4; return; }
      const D = dist(v, k) || 1; k.vx = (v.x - k.x) / D * 14; k.vz = (v.z - k.z) / D * 14; k.face = Math.atan2(v.z - k.z, v.x - k.x);
      if (D < 1.5) { this.knock(v, d * .96, (v.z - k.z) / D * .4, 21, 1.6); this.emit('bighit', { p: k, v, F: 24 }); k.state = 'recover'; k.T = .55; k.vx *= .2; k.vz *= .2; } return;
    }
    if (k.state === 'daze' || k.state === 'blown') { k.mx = k.mz = 0; return; }
    if (this.meter && this.meter.p.team !== k.team && this.meter.p.state === 'wind' && k.state === 'run' && b.owner !== k && dist(k, this.meter.p) < 8) { k.state = 'pounce'; k.T = .8; this.emit('pounce', { p: k }); return; }
    if (b.owner === k) {
      k.holdT += dt; const mine = this.humans[k.team];
      if (!mine) { k.mx = k.mz = 0; k.face = d > 0 ? 0 : Math.PI; }
      if (k.holdT > (mine ? 4 : 1)) { const q = this.outlet(k); this.pass(k, q, this.lane(k, q, k.team) < .55, false); }
      return;
    }
    if (k.state === 'reach') return;
    // A lob or a chip coming over him is his. He gets under it and goes up with both arms.
    const foePass = b.pass && b.pass.from.team !== k.team, air = !b.owner && !s?.super && (foePass ? b.pass.lob || b.y > 1.8 : !b.pass && (s?.lob || b.y > 2)) && (b.vy < 6 || dist(k, b) < 5);
    if (air && k.state === 'run' && !(s && s.team === k.team) && Math.abs(b.x - gx) < 26 && this.t - (b.pass?.t0 ?? s?.t0 ?? b.lastT) > (this.humans[1 - k.team] ? .16 : this.level.react * .6)) {
      if (foePass && b.y > 1.7) { // right on top of him already: straight up
        const u = .13, x = b.x + b.vx * u, z = b.z + b.vz * u, y = Math.max(2.2, b.y + b.vy * u - G * u * u / 2), D = hyp(x - k.x, z - k.z); if (D < 2.3 && y < 5.4) return this.goUp(k, { x, y, z, t: u, D });
      }
      const c = foePass ? this.claim(k, .8, 5.4) : s ? this.t - s.t0 < (s.slow ??= .07 + (s.loose || 0) * (.48 + this.r() * .2)) ? null : this.claim(k, .7 - (s.loose || 0) * .55, 4.5, 1.05) : this.claim(k, .9);
      if (c && Math.abs(c.x - gx) < 13.5 && Math.abs(c.z) < 8.5) {
        if (c.y > 1.9 && c.t < .3 && c.D < 2.6) return this.goUp(k, c); k.turbo = c.D > 1.5; // turns and runs back for it
        if (c.y < 1.9 && c.t < .25 && b.y < 2.4 && c.D > 1.1 && c.D < 3) { k.state = 'dive'; k.T = .45; k.high = clamp(c.y / 2.4, 0, 1); const v = Math.min(12, c.D / c.t); k.vx = (c.x - k.x) / c.D * v; k.vz = (c.z - k.z) / c.D * v; this.emit('dive', { p: k }); return; }
        const m = Math.max(.6, c.D); k.mx = (c.x - k.x) / m; k.mz = (c.z - k.z) / m; return;
      }
    }
    if (s && s.team !== k.team && !b.owner && b.vx * d < 0) {
      // Goes to meet it where its path runs closest to him, then throws himself at it. He only half reads the bend, so a big hook gets round him.
      const v = hyp(b.vx, b.vz) || 1, ux = b.vx / v, uz = b.vz / v, tt = Math.max(0, ((k.x - b.x) * ux + (k.z - b.z) * uz) / v), at = b.z + b.vz * (gx - b.x) / b.vx, w = s.wrong ? -1 : 1, hook = .5 * v * (b.spin || 0) * tt * tt * (clamp(.5 + ((s.from ?? 20) - 14) * .035, .5, .97) - .34 * (s.steer || 0)); /* the further out it's hit, the longer he has to read the bend */
      const cx = (b.x + b.vx * tt - uz * hook - k.x) * w, cz = (b.z + b.vz * tt + ux * hook - k.z) * w; const gap = hyp(cx, cz), high = b.y + b.vy * tt - G * tt * tt / 2;
      if (k.state !== 'run') return;
      s.late ??= s.by && this.t < (k.lagT ?? 0) + .15 ? 1.4 : s.by && hyp(k.vx, k.vz) > 4.5 ? 1.15 : 1; // caught mid-shuffle, he's slower to set himself
      if (this.t - s.t0 < (s.react ?? .15) * s.late * (s.set ? .42 : .6) * (.6 + .4 * (s.power || 0))) { s.hunch ??= this.r() < .5 ? Math.sign(cz) * (this.r() < .75 ? .8 : -.8) : 0; k.mz = s.hunch; k.mx = 0; return; } // leaning early, usually the right way
      if (s.lob && high > 2.3) { if (this.t - s.t0 < (s.slow ??= .1)) { k.mx = k.mz = 0; return; } k.turbo = true; this.steer(k, gx + d * .7, clamp(at, -GOAL_W + .4, GOAL_W - .4), true); return; } // gets back under the bar for a chip
      if (Math.abs(at) > GOAL_W + 2.6) { k.mx = 0; k.mz = clamp(cz, -.5, .5); return; } // it's going wide
      if (gap > .7 && tt < (s.from < 16 ? .42 : .36)) {
        k.state = 'dive'; k.T = .52; k.high = clamp(high / 2.4, 0, 1); const go = Math.min(14.2, Math.max(4, (gap - .45) / Math.max(tt, .09))); k.vx = cx / gap * go; k.vz = cz / gap * go; this.emit('dive', { p: k });
      } else { k.mx = clamp(cx * 1.5, -1, 1); k.mz = clamp(cz * 1.5, -1, 1); }
      return;
    }
    const bd = hyp(b.x - gx, b.z);
    if (!b.owner && !b.pass && (bd < 10 || Math.abs(b.x - gx) < 13.8 && Math.abs(b.z) < 7) && hyp(b.vx, b.vz) < 18 && b.y < 2.2) { let nd = 9; for (const o of this.mates(1 - k.team)) if (o.state !== 'down') nd = Math.min(nd, dist(o, b)); if (dist(k, b) < nd + 1.2 || Math.abs(b.x) > HX - 2.6 && hyp(b.vx, b.vz) < 3) {
      const D = dist(k, b); if (k.state === 'run' && nd < 3 && D > 1.3 && D < 3 && b.y < 1.2) { k.state = 'dive'; k.T = .4; k.high = 0; k.vx = (b.x + b.vx * .2 - k.x) / D * 10; k.vz = (b.z + b.vz * .2 - k.z) / D * 10; this.emit('dive', { p: k }); return; } /* throws himself on it before anyone gets a toe in */ [k.mx, k.mz] = this.toBall(k); return; } }
    // One on one he comes off his line to smother it at your feet. A trick at the right moment leaves him on the floor.
    const o = b.owner, foe = o && o.team !== k.team && !o.keeper; let alone = false;
    if (foe && bd < 14) { alone = true; for (const q of this.mates(k.team)) if (!out(q) && (q.x - o.x) * d < 0 && dist(q, o) < 5) alone = false; }
    if (foe && k.state === 'run' && dist(k, b) < 1.05 && this.t - (k.smT ?? -9) > .8 && !(o.star > 0) && o.state !== 'wind' && o.state !== 'leap' && o.state !== 'air') {
      k.smT = this.t; if (o.state === 'deke') { k.state = 'daze'; k.T = .8; this.emit('dodge', { p: o }); return; }
      this.release(o); o.cool = .3; this.give(k); k.saveT = this.t; k.saveS = 'smother'; this.emit('catch', { p: k }); return;
    }
    // Otherwise he keeps on the line between the ball and the middle of the goal and shuffles across as it moves. A few steps out
    // when it's far away, closer in as it comes near, and tight to his post when it's out wide, so nothing drops in behind him.
    if (this.t < (k.lagT ?? 0) && !b.owner) { k.mx = k.mz = 0; return; }
    const a = Math.atan2(b.z, Math.max(.5, Math.abs(b.x - gx))), wide = clamp(Math.abs(a) - .5, 0, 1), off = Math.min(clamp(1.9 + bd * .055, 2.2, 3.9) * (1 - wide * .35), bd * .5) + (alone ? clamp((15 - bd) * .28, 0, 2.6) : 0);
    this.steer(k, gx + d * Math.max(.9, off * Math.cos(a)), clamp(Math.sin(a) * off * 1.15 + Math.sign(a) * wide * 1.1, -4.4, 4.4), false);
    const ready = foe && bd < 32 && (o.charge >= 0 || o.state === 'air'), slow = ready && !alone ? .5 : 1; // someone's winding up: small steps, weight even, ready to go either way
    k.set = ready ? Math.min(.4, (k.set || 0) + dt) : 0; if (k.state === 'run') { k.mx *= .93 * slow; k.mz *= .93 * slow; } // a shuffle, not a run
  }

  // Where he could get a hand to a ball in the air: soonest first, on his feet or at full stretch off the ground.
  claim(k, slack, top = 4.4, quick = .95) {
    const o = { ...this.ball }, v = k.st.speed * quick; let best = null, bs = slack;
    for (let t = .03; t < .95; t += .03) { fly(o, .03); if (o.y < .3 || Math.abs(o.x) > HX - .2) break; if (o.y > top) continue; const D = hyp(o.x - k.x, o.z - k.z), q = D - v * Math.max(0, t - .06); if (q < bs) { bs = q; best = { x: o.x, y: o.y, z: o.z, t, D }; if (q < .5) break; } }
    return best;
  }
  goUp(k, c) { // timed so he's at the top as it arrives
    const x = c.x - k.x, z = c.z - k.z, D = hyp(x, z) || 1, v = Math.min(8, Math.max(0, D - .35) / Math.max(.08, c.t)); k.state = 'reach'; k.T = REACH; k.up = clamp(c.y - 2.1, .5, this.ball.shot ? 2.3 : 3); k.vx = x / D * v; k.vz = z / D * v; k.face = Math.atan2(this.ball.z - k.z, this.ball.x - k.x); this.emit('dive', { p: k, up: true });
  }

  // ---------- movement ----------
  moveAll(dt, idle) {
    for (const p of this.players) {
      if (p.kickT > 0) p.kickT -= dt; if (p.cool > 0) p.cool -= dt; if (p.buff > 0) p.buff -= dt; if (p.star > 0) p.star -= dt;
      if (p.state !== 'run' && p.state !== 'air') {
        p.T -= dt;
        if (p.T <= 0) {
          const was = p.state; p.state = 'run';
          if (was === 'slide' || was === 'hit') { p.state = 'recover'; p.T = was === 'slide' ? (p.poked ? .22 : .46) : .34; p.cool = .25; } // missing costs you
          if (was === 'pounce') { p.state = 'recover'; p.T = .5; }
          if (was === 'dive') { p.state = 'recover'; p.T = p.high > .5 ? .42 : .5; } // flat out on the floor, then up
          if (was === 'shock') { p.state = 'down'; p.T = .75; p.vx = -p.wallN[0] * 3.5; p.vz = -p.wallN[1] * 3.5; }
          if (was === 'down') { p.safe = this.t + .5 + .3 * (p.grog || 0); p.upT = this.t; }
        }
      }
      if (p.aid && (p.state === 'slide' || p.state === 'hit')) { // keeps bending towards him if he moves off the line, up to a point
        const c = p.aid, D = dist(c, p); if (c.state === 'air' || out(c) || D < .7) p.aid = null; else { let v = hyp(p.vx, p.vz); if (p.state === 'hit' && D < 6) v = Math.max(v, Math.min(19, (D - .8) / Math.max(.08, p.T) + c.vx * Math.cos(p.face) + c.vz * Math.sin(p.face))); const a = Math.atan2(c.z + c.vz * D / 14 - p.z, c.x + c.vx * D / 14 - p.x), df = Math.atan2(Math.sin(a - p.face), Math.cos(a - p.face)); if (Math.abs(df) < 1.5) { p.face += clamp(df, -5.5 * dt, 5.5 * dt); p.vx = Math.cos(p.face) * v; p.vz = Math.sin(p.face) * v; } }
      }
      if (p.state === 'air') { // up for a lob, hang, and back down
        p.T = 9; p.airT += dt; const u = p.airT; p.h = RISE * (u < JUMP ? 1 - (1 - u / JUMP) ** 2 : u < JUMP + HANG ? 1 : 1 - ((u - JUMP - HANG) / FALL) ** 2);
        if (p.h <= 0 || u >= JUMP + HANG + FALL) { p.h = 0; p.state = 'run'; p.T = 0; this.emit('land', { p }); }
      } else if (p.state === 'reach') { p.h = (p.up || 1) * Math.sin(Math.PI * clamp(1 - p.T / REACH, 0, 1)) ** .7;
      } else if (p.state === 'leap') { p.lt = (p.lt || 0) + dt; p.h = RISE * (1 - (1 - Math.min(1, p.lt / .3)) ** 2);
      } else if (p.h > 0) { p.hv = (p.hv || 0) + G * dt; p.h = Math.max(0, p.h - p.hv * dt); if (!p.h) p.hv = 0; }
      if (p.state === 'run') {
        const mx = idle ? 0 : p.mx || 0, mz = idle ? 0 : p.mz || 0, m = hyp(mx, mz), has = this.ball.owner === p;
        let v = p.st.speed * (p.turbo ? 1.3 : 1) * (has ? .93 : 1) * (p.charge >= 0 ? .2 : 1) * (p.buff > 0 ? 1.35 : p.star > 0 ? 1.15 : 1);
        if (!this.humans[p.team] && !p.keeper) v *= this.level.speed;
        if (p.kickT > 0) v *= .6; // a kick plants the standing foot
        // Heavy players take longer to get going and to turn. Sprinting with the ball swings wide, jogging with it turns on the spot.
        const heavy = p.keeper ? 1 : p.st.mass ** .7, sp = hyp(p.vx, p.vz), turn = sp > 8 && m > .15 ? (p.vx * mx + p.vz * mz) / (sp * m) : 1;
        let gx = mx, gz = mz; if (has && p.turbo && !p.keeper && m > .15 && turn > -.2) { gx = mx * .45 + Math.cos(p.face) * m * .55; gz = mz * .45 + Math.sin(p.face) * m * .55; }
        const a = 1 - Math.exp(-dt * (m < .15 ? 12 : turn < -.2 ? 7.5 : p.turbo ? 5.6 : 10) / heavy); p.vx += (gx * v - p.vx) * a; p.vz += (gz * v - p.vz) * a;
        if (m > .15 && !(p.keeper && !has)) { const t = Math.atan2(mz, mx), df = Math.atan2(Math.sin(t - p.face), Math.cos(t - p.face)); p.face += df * (1 - Math.exp(-dt * (p.turbo && has ? 8 : 15))); }
        else if (p.keeper && this.ball.owner !== p) p.face = Math.atan2(this.ball.z - p.z, this.ball.x - p.x);
      } else if (p.state === 'wind' || p.state === 'leap' || p.state === 'ice') p.vx = p.vz = 0; else { const f = Math.exp(-dt * (p.state === 'down' ? 2.6 : p.state === 'recover' ? (this.t - (p.stagger ?? -9) < .6 ? 3.5 : 9) : 1)); p.vx *= f; p.vz *= f; }
      p.x += p.vx * dt; p.z += p.vz * dt;
      if (p.state === 'blown') { p.x = clamp(p.x, -HX - 1.7, HX + 1.7); p.z = clamp(p.z, -GOAL_W + .8, GOAL_W - .8); continue; } // carried into the net with it
      const n = this.wall(p, .55, false);
      if (n && p.state === 'down' && !p.zapped && Math.abs(p.vx * n[0] + p.vz * n[1]) > 2) {
        p.zapped = true; p.state = 'shock'; p.T = 1.05; p.vx = p.vz = 0; p.wallN = n; p.face = Math.atan2(-n[1], -n[0]); this.stats[1 - p.team].zaps++; this.emit('zap', { p });
      }
      if (p.keeper && this.ball.owner === p) { p.x = clamp(p.x * this.dir(p.team), -HX + .8, -HX + 8) * this.dir(p.team); p.z = clamp(p.z, -6.5, 6.5); }
      // nobody but the keeper may camp on the goal line
      if (!p.keeper) { const e = Math.abs(p.x) - (HX - 1.6); if (e > 0 && Math.abs(p.z) < GOAL_W) p.x -= Math.sign(p.x) * e; }
    }
    // contact is settled once everyone has moved, taking turns on who is looked at first, so neither side gets an edge
    this.flip = !this.flip; for (let i = 0; i < 10; i++) { const p = this.players[this.flip ? 9 - i : i]; if (p.state === 'slide' || p.state === 'hit') this.contact(p); }
    for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) {
      const a = this.players[i], c = this.players[j]; if (a.state === 'down' || c.state === 'down' || a.state === 'shock' || c.state === 'shock' || a.state === 'leap' || c.state === 'leap' || a.state === 'air' || c.state === 'air') continue;
      const dx = c.x - a.x, dz = c.z - a.z, d = hyp(dx, dz) || .01;
      if (a.team !== c.team && d < 1.1 && this.phase === 'play' && a.keeper !== c.keeper) { // his box, his rules: run into him and you're on the floor
        const [g, v, w] = a.keeper ? [a, c, 1] : [c, a, -1]; if (g.state !== 'daze' && g.state !== 'blown' && g.state !== 'recover' && v.state !== 'deke' && HX - Math.abs(g.x) < 13.8 && Math.abs(g.z) < 7.5 && this.knock(v, dx / d * w, dz / d * w, 11, 1)) this.emit('bighit', { p: g, v, F: 13 });
      }
      if (d < 1.05) { const o = (1.05 - d) / 2, wa = a.keeper ? 0 : c.keeper ? 2 : 2 * c.st.mass / (a.st.mass + c.st.mass); if (a.team !== c.team && !a.keeper && !c.keeper && a.state === 'run' && c.state === 'run') { const nx = dx / d, nz = dz / d, vr = (a.vx - c.vx) * nx + (a.vz - c.vz) * nz; if (vr > 0) { const J = vr * .6; a.vx -= J * wa * nx * .5; a.vz -= J * wa * nz * .5; c.vx += J * (2 - wa) * nx * .5; c.vz += J * (2 - wa) * nz * .5; if (vr > 12 && this.phase === 'play' && this.t - (a.bumpT || 0) > .5) { a.bumpT = this.t; this.emit('bump', { p: a, v: c }); } } } a.x -= dx / d * o * wa; a.z -= dz / d * o * wa; c.x += dx / d * o * (2 - wa); c.z += dz / d * o * (2 - wa); }
      if (a.team !== c.team && d < 1.5) for (const [u, v] of [[a, c], [c, a]]) if (u.star > 0 && !v.keeper && this.phase === 'play' && this.knock(v, (v.x - u.x) / d, (v.z - u.z) / d, 14, 1.1)) this.emit('bighit', { p: u, v });
    }
  }
  // Keeps a body inside the cage with rounded corners. Returns the outward normal it touched, or null.
  wall(o, rad, ball) {
    const mx = HX - rad, mz = HZ - rad, cx = HX - CORNER, cz = HZ - CORNER, ax = Math.abs(o.x), az = Math.abs(o.z), sx = Math.sign(o.x) || 1, sz = Math.sign(o.z) || 1;
    if (ax > cx && az > cz) { const dx = ax - cx, dz = az - cz, d = hyp(dx, dz), R = CORNER - rad; if (d > R) { o.x = sx * (cx + dx / d * R); o.z = sz * (cz + dz / d * R); return [sx * dx / d, sz * dz / d]; } return null; }
    if (az > mz) { o.z = sz * mz; return [0, sz]; }
    if (ax > mx && !(ball && az < GOAL_W && o.y < GOAL_H)) { o.x = sx * mx; return [sx, 0]; }
    return null;
  }
  dribble(p, dt) {
    // On the run it's nudged ahead with each stride and he catches it up. Standing still it sits at his feet.
    const b = this.ball, sp = hyp(p.vx, p.vz), fast = p.turbo && sp > 8, on = p.state === 'run' && !p.keeper && p.charge < 0; p.tap = on ? ((p.tap || 0) + sp * dt / (fast ? 4.6 : 3)) % 1 : 0; const push = on ? Math.sin(Math.PI * Math.sqrt(p.tap)) * Math.min(1, sp / 7) * (fast ? .55 : .36) : 0, r = (fast ? 1.3 : .78) + push, k = p.state === 'leap' || p.state === 'air' ? .5 : r, a = 1 - Math.exp(-dt * 18);
    b.x += (p.x + Math.cos(p.face) * k - b.x) * a; b.z += (p.z + Math.sin(p.face) * k - b.z) * a;
    b.y += ((p.state === 'air' ? p.h + .75 : p.state === 'leap' ? p.h + .7 : p.state === 'wind' && this.meter ? .35 + (RISE + .8) * (1 - (1 - clamp((this.meter.t - METER.lead - .1) / .32, 0, 1)) ** 2) : p.keeper ? 1.2 : .35) - b.y) * a; b.vx = p.vx; b.vz = p.vz; b.vy = 0;
    this.wall(b, .35, false);
  }
  moveBall(dt) {
    const b = this.ball;
    if (b.owner) {
      this.dribble(b.owner, dt); return; // only a tackle, a hit or a poor pass takes it off him
    }
    if (b.pass && this.phase === 'play') this.guide(dt);
    for (let n = 0; n < 2; n++) this.ballStep(dt / 2);
  }
  // A pass is for somebody. It bends to where he's going, he jumps to meet a lob, and if he gets flattened the next man takes it.
  guide(dt) {
    const b = this.ball, ps = b.pass; let q = ps.to;
    if (out(q)) {
      let r = null, bd = 17; for (const o of this.mates(ps.from.team)) if (o !== ps.from && o !== q && !out(o)) { const x = o.x - b.x, z = o.z - b.z, D = hyp(x, z); if (x * b.vx + z * b.vz < D * hyp(b.vx, b.vz) * .87) continue; /* only someone it was heading for anyway */ const s = D - (x * b.vx + z * b.vz) / (hyp(b.vx, b.vz) || 1) * .5; if (s < bd) { bd = s; r = o; } }
      if (!r || ps.lob) { b.pass = null; return; } q = ps.to = r; r.want = null; if (r.state !== 'deke') { r.state = 'run'; r.T = 0; } this.active[r.team] = r.id;
    }
    if (q.keeper) return;
    if (ps.lob) {
      const left = ps.at.t - this.t; if (q.state === 'air') { if (left > .02) { const g = Math.min(1, dt * 14); b.vx += ((q.x - b.x) / left - b.vx) * g; b.vz += ((q.z - b.z) / left - b.vz) * g; } return; }
      const D = dist(q, ps.at); if (left <= JUMP && left > JUMP * .4 && D < 4.2 && this.able(q)) { q.state = 'air'; q.airT = JUMP - left; q.h = 0; q.T = 9; q.charge = -1; q.vx = (ps.at.x - q.x) / left; q.vz = (ps.at.z - q.z) / left; this.emit('jump', { p: q }); return; }
      if (left > -.1) return;
    }
    const v = hyp(b.vx, b.vz), D = dist(q, b), w = Math.min(.5, D / Math.max(v, 8)), a = Math.atan2(clamp(q.z + q.vz * w * .8, -HZ + .8, HZ - .8) - b.z, clamp(q.x + q.vx * w * .8, -HX + 1, HX - 1) - b.x), f = v > .5 ? Math.atan2(b.vz, b.vx) : a, df = Math.atan2(Math.sin(a - f), Math.cos(a - f)), turn = (this.humans[q.team] ? (D < 9 ? 15 : 6) : D < 9 ? 9 : 2.5) * dt /* a person's passes get more help than the computer's */, step = clamp(df, -turn, turn), n = f + step; ps.bent = (ps.bent || 0) + Math.abs(step);
    if (Math.abs(df) > 1.4 && D > 1.3 || ps.bent > .9 && !ps.lob || v < 4) { b.pass = null; return; } // it's gone past him, so it's loose and anybody can have it
    b.vx = Math.cos(n) * v; b.vz = Math.sin(n) * v; b.spin = 0;
  }
  ballStep(h) {
    const b = this.ball, s = b.shot;
    if (s?.super) { b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; } else fly(b, h);
    if (b.y < BR) { b.y = BR; if (b.vy < -1.1) this.bounce(); else b.vy = 0; }
    if (b.y <= .36) { const v = hyp(b.vx, b.vz), f = Math.max(0, v - (ROLL + (b.pass || b.shot || v > 7 ? 0 : (7 - v) * .35)) * h) / (v || 1); // slows more as it dies
 b.vx *= f; b.vz *= f; if (b.spin) b.spin *= 1 - 3 * h; }
    if (s && !s.super && b.y <= .36 && hyp(b.vx, b.vz) < 5) { b.shot = null; b.trail = 0; } // run out of legs: it's a loose ball now
    if (this.phase === 'play' && Math.abs(b.x) > HX - .6 && this.woodwork()) return;
    const inNet = Math.abs(b.x) > HX;
    if (inNet) {
      if (this.phase === 'play') return this.goal(b.x > 0 ? 0 : 1);
      if (Math.abs(b.x) > HX + NET - .3) { b.x = Math.sign(b.x) * (HX + NET - .3); b.vx *= -.15; b.vz *= .3; }
      b.z = clamp(b.z, -GOAL_W + .3, GOAL_W - .3); b.y = Math.min(b.y, GOAL_H - .3); return;
    }
    const n = this.wall(b, .35, true);
    if (n) { const v = b.vx * n[0] + b.vz * n[1]; if (v > 0) { this.carom(n, v); if (v > 5) this.emit('wall', { v, x: b.x, z: b.z }); b.pass = null; if (s) { b.shot = null; b.trail = 0; } } }
    if (this.phase !== 'play') return;
    for (const p of this.players) {
      if (b.last === p && this.t - b.lastT < .3) continue;
      const d = dist(p, b);
      if (p.keeper) { if (this.keeperTouch(p, d)) return; continue; }
      const ps = b.pass; if (ps && p !== ps.to && (p.team === ps.from.team || p.state === 'down')) continue; // nobody else on the team gets in the way of it
      if (ps && p === ps.to && p.state === 'air') { if (d < 1.5 && b.y < p.h + 2.6 && b.y > p.h - .4 && p.airT > JUMP * .55) return this.receive(p); continue; }
      if (!this.able(p) && p.state !== 'air' && p.state !== 'leap' && p.state !== 'volley' && p.state !== 'slide' && !b.shot?.super && this.deflect(p, d)) return;
      if (!this.able(p) || b.y > (b.pass && b.pass.to === p && p.want === 'shoot' ? 2.9 : 2.3) || d > (b.pass && b.pass.to === p ? 1.15 : .85)) continue;
      const v = hyp(b.vx, b.vz);
      if (b.shot && b.shot.team === p.team) continue;
      if (b.shot?.super) { this.knock(p, Math.sign(b.vx), .3 * this.noise(), 11, 1.4); continue; }
      if (b.shot && v > 30) { // blocked with the body
        const pw = b.shot.power, D = d || 1; this.glance((b.x - p.x) / D, 0, (b.z - p.z) / D, .3); b.vx *= .75; b.vz = b.vz * .75 + this.noise() * 2.5; b.vy = 3 + pw * 4; b.y = Math.max(b.y, .6); b.shot = null; b.trail = 0; b.last = p; b.lastT = this.t; this.emit('block', { p });
        if (pw > .8) this.knock(p, this.dir(1 - p.team), 0, 6, .8); return;
      }
      return this.receive(p);
    }
  }
  // Bounces the ball off something round at an exact contact angle. n points from the thing to the ball.
  glance(nx, ny, nz, e) { const b = this.ball, v = b.vx * nx + b.vy * ny + b.vz * nz; if (v >= 0) return 0; b.vx -= (1 + e) * v * nx; b.vy -= (1 + e) * v * ny; b.vz -= (1 + e) * v * nz; b.spin *= -.3; b.top = 0; return -v; }
  // Posts and crossbar are real. The ball can come back into play or go in off them.
  woodwork() {
    const b = this.ball, sx = Math.sign(b.x), dx = b.x - sx * HX, R = BR + .12; let v = 0;
    if (b.shot?.super) return false;
    if (b.y < GOAL_H + .1) { const dz = Math.abs(b.z) - GOAL_W, d = hyp(dx, dz); if (d < R) v = this.glance(dx / (d || 1), 0, dz / (d || 1) * Math.sign(b.z), .62); }
    if (!v && Math.abs(b.z) < GOAL_W) { const dy = b.y - GOAL_H, d = hyp(dx, dy); if (d < R) v = this.glance(dx / (d || 1), dy / (d || 1), 0, .62); }
    if (!v) return false;
    this.emit('post', { v, x: b.x, z: b.z, near: !!b.shot }); b.pass = null; if (b.shot && dx * sx < 0) { b.lastT = this.t - .2; b.shot = null; b.trail = 0; } return true;
  }
  // Loose balls come off anyone in no state to control them
  deflect(p, d) {
    const b = this.ball, low = p.state === 'down', R = BR + (low ? .5 : .4); if (d > R || b.y > (low ? .8 : 1.9)) return false;
    const v = this.glance((b.x - p.x) / (d || 1), 0, (b.z - p.z) / (d || 1), .35); if (v > 4) { b.vy += Math.min(3, v * .15); this.emit('thud', { p, v }); if (b.shot) { b.shot = null; b.trail = 0; } b.pass = null; } return v > 0;
  }
  // The turf grabs the ball: it loses a little speed, backspin checks it, topspin skids it on, sidespin kicks it across.
  bounce() {
    const b = this.ball, v = hyp(b.vx, b.vz) || 1, x = b.vx / v, z = b.vz / v, hard = clamp((-b.vy - 1.1) / 13, 0, 1), n = Math.max(0, v * (.93 - .07 * hard) + (b.top || 0)), k = b.spin * v * .16;
    b.vx = x * n - z * k; b.vz = z * n + x * k; b.vy *= -(.62 - .08 * hard); b.top = (b.top || 0) * .3; b.spin *= .55; if (this.phase === 'play' && hard > .12) this.emit('bounce', { hard });
  }
  // Off the rail: springy when it's slow, deader when it's hit hard, and any spin bites.
  carom(n, v) {
    const b = this.ball, e = clamp(.86 - v * .006, .54, .82), tx = -n[1], tz = n[0], vt = b.vx * tx + b.vz * tz, k = clamp(b.spin * v * .2, -5, 5) - vt * .1;
    b.vx += -(1 + e) * v * n[0] + tx * k; b.vz += -(1 + e) * v * n[1] + tz * k; b.spin *= -.35; b.top = 0; if (v > 9) b.vy += Math.min(4, v * .13);
  }
  receive(p) {
    const b = this.ball, ps = b.pass, mine = ps && ps.to === p, w = mine && !(p.want === 'shoot' && !this.past(p)) ? p.want : null, age = this.t - p.wantT, I = this.isHuman(p) ? this.input[p.team] : { x: 0, z: 0 }, high = b.y > 1.05 || p.state === 'air'; p.inFace = p.face;
    this.give(p); if (!mine) this.emit('trap', { p, steal: ps && ps.from.team !== p.team });
    else if (w === 'shoot') {
      const sharp = age < .3; this.shoot(p, clamp(.62 + (sharp ? .18 : 0) + (high ? .1 : 0) + (ps.perfect && p.lined ? .25 : 0), 0, 1), { mz: I.z, volley: true, perfect: ps.perfect && p.lined, acro: high });
    } else if (w === 'pass') {
      this.pass(p, this.passTarget(p, I.x, I.z), p.wantLob && p.state !== 'air', age < .28 || !this.isHuman(p) && this.r() < this.level.volley, true);
    } else this.emit('trap', { p });
  }
  keeperTouch(k, d) {
    const b = this.ball, s = b.shot, live = s && s.team !== k.team;
    if (k.state === 'daze' || k.state === 'blown' || k.state === 'pounce' || k.state === 'recover' && d > .75 || d > (live && s.super ? 2.2 : k.state === 'dive' ? 1.65 : k.state === 'reach' ? 1.4 : live && s.set ? 1.5 /* set and spread, he gets an arm or a leg to close ones */ : 1.15) || b.y > (k.state === 'dive' ? 2.3 : k.state === 'reach' ? k.h + 2.6 : 2.6)) return false;
    if (s && s.beat) return false;
    if (live && s.super) {
      if (!s.saved) { s.beat = true; k.state = 'blown'; k.T = 9; k.vx = b.vx * .5; k.vz = b.vz * .3; this.emit('blown', { p: k }); return false; }
      this.stats[k.team].saves++; const t = s.by, D = dist(t, k) || 1, dk = this.dir(k.team);
      if (s.how === 'hold') { k.state = 'run'; k.T = 0; k.vz = 0; this.give(k); k.saveT = this.t; k.saveS = 'hold'; this.emit('save', { p: k, style: 'hold' }); return true; }
      b.shot = null; b.last = k; b.lastT = this.t;
      if (s.how === 'stun') { this.stun(k, 2.4); Object.assign(b, { vx: dk * (3 + this.r() * 3), vz: this.noise() * 4, vy: 5, trail: 0 }); this.emit('save', { p: k, style: 'parry' }); return true; } // kept out, but he's seeing stars and it's sitting there
      this.emit('swat', { p: k }); b.trail = 2; b.vx = (t.x - k.x) / D * 34; b.vz = (t.z - k.z) / D * 34; b.vy = 2; this.slap = { t, at: this.t + D / 34 }; return true;
    }
    if (live) {
      // Straight at him is a save. The further he has to stretch, the harder it is to keep out.
      const gap = Math.abs(b.z - k.z), edge = clamp((gap - .3) / .6, 0, 1);
      const beat = s.lob ? clamp(edge * .1 + (s.loose || 0) * .6, .01, .65) : clamp((edge * (.03 + s.power * .4 + s.bend * .22 + (s.volley ? .3 : 0) + (s.late > 1.2 ? .12 : 0)) + s.bend * .07) * (s.set ? .75 : 1) * (this.humans[k.team] ? .9 : this.level.save) * clamp(1.1 - s.from * .022, .45, .9) + (s.volley ? .03 : 0) + (s.flip ? .2 : 0) + s.steer * .12 + (s.perfect ? .6 : 0) + (s.power > .8 && s.from < 15 ? .07 : 0) - s.from * .003, .01, .93);
      if (this.r() < beat) { s.beat = true; if (edge < .4 || s.perfect) { k.state = 'daze'; k.T = .9; k.vx = b.vx * .14; k.vz = (k.z > b.z ? 1 : -1) * 4; } this.emit('beaten', { p: k }); b.vx *= .84; b.vz *= .9; return false; }
      this.stats[k.team].saves++; const w = Math.sign(b.z - k.z) || (this.r() < .5 ? -1 : 1), style = s.lob ? (edge > .75 && k.state === 'reach' ? 'tip' : 'hold') : edge > .55 ? 'tip' : s.perfect || (s.power > .6 || s.hold > .45) && s.from < 30 ? 'parry' : 'hold'; this.emit('save', { p: k, style }); k.saveT = this.t; k.saveS = style;
      if (style !== 'hold') { // it's knocked loose a few steps away, to the side off a stretch and back out in front off his chest
        const wide = style === 'tip' || s.power < .8 && !s.volley && !s.perfect && edge > .2; /* pushes it round the side when he can, and only spills the fierce ones back out in front */ b.vx = this.dir(k.team) * (wide ? 2 + this.r() * 4 : 6 + s.power * 2 + this.r() * 3); b.vz = w * (wide ? 7 + this.r() * 5 : 2 + this.r() * 6); b.vy = 4 + this.r() * 2.5; b.spin = b.top = 0;
        b.shot = null; b.trail = 0; b.last = k; b.lastT = this.t;
        // The hardest shots leave him dazed with the ball at his feet. One with a real bend on it doesn't, unless it's from right on top of him.
        if (this.r() < (s.perfect ? .75 : s.hold > .8 && (s.bend < .4 || s.from < 9) && s.from < 26 ? .4 : 0)) { this.stun(k, 1.9); b.vx *= .55; b.vz *= .5; } return true;
      }
    }
    // his own side's pass goes by, unless it's heading for his own net
    if (b.last && b.last.team === k.team && b.pass && !(b.vx * this.dir(k.team) < -1 && Math.abs(b.z) < GOAL_W + .6 && Math.abs(b.x) > HX - 4 && b.pass.to !== k && (b.pass.to.x - b.x) * this.dir(k.team) > 0)) return false;
    k.state = 'run'; k.T = 0; k.vz = 0; this.give(k); this.emit('catch', { p: k }); return true;
  }
  stun(k, T) { k.state = 'daze'; k.T = T; k.vx = -this.dir(k.team) * 2; k.vz = 0; this.emit('stun', { p: k }); }
  goal(tm) {
    const s = this.ball.shot, pts = s?.super && s.team === tm ? 2 : 1, by = s && s.team === tm ? s.by : this.ball.last && this.ball.last.team === tm ? this.ball.last : null;
    this.score[tm] += pts; this.phase = 'goal'; this.phaseT = 3.2; this.conceded = 1 - tm; this.meter = null; this.scorer = by; this.scoredBy = tm; if (by) by.goals += pts;
    this.award(tm); this.emit('goal', { team: tm, pts, by });
  }
  moveProps(dt) {
    for (const q of this.props) {
      q.T -= dt; q.x += q.vx * dt; q.z += q.vz * dt;
      if (q.kind === 'puddle') { for (const p of this.players) if (p.team !== q.team && !p.keeper && p.state === 'run' && dist(p, q) < 1.2) { const v = hyp(p.vx, p.vz) || 1; if (v > 3 && this.knock(p, p.vx / v, p.vz / v, 8, .9)) { q.T = 0; this.emit('slip', { p }); } } continue; }
      if (q.kind === 'sweeper') {
        const foe = this.nearest(1 - q.team, q, q.last); if (foe) { const d = dist(foe, q) || 1, a = 1 - Math.exp(-dt * 3.2); q.vx += ((foe.x - q.x) / d * 13.6 - q.vx) * a; q.vz += ((foe.z - q.z) / d * 13.6 - q.vz) * a; }
        for (const p of this.players) if (p.team !== q.team && dist(p, q) < 1.35) { const v = hyp(q.vx, q.vz) || 1; if (this.knock(p, q.vx / v, q.vz / v, 13, 1.2)) { q.last = p; this.emit('bighit', { p, v: p }); } }
      }
      const n = this.wall(q, .5, false);
      if (n && q.kind === 'slush') { q.T = 0; this.emit('splash', { x: q.x, z: q.z }); continue; }
      if (q.kind === 'slush') { for (const p of this.players) if (p.team !== q.team && dist(p, q) < 1.15) { if (p.keeper) { q.T = 0; this.emit('splash', { x: q.x, z: q.z }); } else if (p.state !== 'deke' && this.freeze(p)) q.T = 0; } continue; }
      if (n) { const v = q.vx * n[0] + q.vz * n[1]; q.vx -= 2 * v * n[0]; q.vz -= 2 * v * n[1]; if (q.kind === 'sweeper') continue; if (q.kind === 'lid' && --q.b < 0) q.T = 0; this.emit('clang'); }
      if (q.kind === 'lid') { for (const p of this.players) if (p.team !== q.team && dist(p, q) < 1.1) { const v = hyp(q.vx, q.vz); if (p.keeper) { q.T = 0; continue; } if (p.state !== 'deke' && this.knock(p, q.vx / v, q.vz / v, 10, 1.1)) { q.T = 0; this.emit('bighit', { p, v: p }); } } }
      if (q.kind === 'alarm') { const f = Math.exp(-dt * 1.4); q.vx *= f; q.vz *= f; if (q.T <= 0) { this.emit('boom', { x: q.x, z: q.z });
        for (const p of this.players) { const D = dist(p, q) || .1; if (p.team !== q.team && D < 5) this.knock(p, (p.x - q.x) / D, (p.z - q.z) / D, 15 - D * 1.5, 1.3); } } }
    }
    this.props = this.props.filter(q => q.T > 0);
  }
}
