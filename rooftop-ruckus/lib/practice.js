// Practice: one move at a time on an empty rooftop, moving on when it's done.
export const DRILLS = [
  { name: 'Passing', need: 3, say: k => `Pass to a team mate: ${k('pass')}`, hit: e => e.type === 'pass' },
  { name: 'First-touch pass', need: 1, say: k => `Pass, then press ${k('pass')} again before it's controlled`, hit: e => e.type === 'pass' && e.touch },
  { name: 'Shooting', need: 1, say: k => `Hold ${k('shoot')} to charge, let go to shoot. Score one`, hit: e => e.type === 'goal' },
  { name: 'Bending it', need: 1, wide: true, say: k => `Out wide, hold ${k('shoot')} for a full charge, then let go`, hit: e => e.type === 'shot' && e.bend > .3 },
  { name: 'One-timer', need: 1, say: k => `Pass, then press ${k('shoot')} before the ball gets there`, hit: e => e.type === 'shot' && e.volley },
  { name: 'Green pass and shot', need: 1, green: true, say: k => `Pass to a free team mate near goal. Tap ${k('shoot')} just before it arrives`, hit: e => e.type === 'shot' && e.perfect },
  { name: 'Tricks', need: 2, say: k => `${k('trick')} spins on the spot. Hold a direction to hop that way`, hit: e => e.type === 'deke' },
  { name: 'Lob touch pass', need: 1, say: k => `${k('lob') === 'Lob' ? 'Tap Lob' : `Hold ${k('lob')} and press ${k('pass')}`}, then ${k('pass')} again while the ball's in the air`, hit: e => e.type === 'pass' && e.touch && e.high },
  { name: 'Out of the air', need: 1, say: k => `${k('lob') === 'Lob' ? 'Tap Lob' : `Hold ${k('lob')} and press ${k('pass')}`}, then ${k('shoot')} while they're up there`, hit: e => e.type === 'shot' && e.trick },
  { name: 'The rail', need: 1, foe: true, say: k => `Run at the pigeon by the rail and press ${k('act')}`, alt: k => `Run at the raccoon by the rail and press ${k('act')}`, hit: e => e.type === 'zap' },
  { name: 'Skyline Shot', need: 1, cap: true, say: k => `Hold ${k('shoot')} until the meter opens. Press on the left green, then on the right one in the air`, hit: e => e.type === 'super' && e.grade >= 2 },
];
export class Practice {
  constructor(M, me) { this.M = M; this.me = me; this.i = 0; this.done = 0; this.wait = 0; this.idle = 0; this.set(); }
  get drill() { return DRILLS[this.i]; }
  set() {
    const M = this.M, d = M.dir(this.me), D = this.drill, put = (p, x, z) => Object.assign(p, { x: x * d, z, vx: 0, vz: 0, state: 'run', T: 0, cool: 0, charge: -1, want: null, face: d > 0 ? 0 : Math.PI, safe: 0, h: 0, hv: 0, star: 0, buff: 0, kickT: 0 });
    M.phase = 'play'; M.meter = null; M.cine = 0; M.props = []; M.magnet = null; M.focus = null; M.items = [[], []]; this.idle = 0;
    const us = M.mates(this.me), them = M.mates(1 - this.me); put(us[0], D.cap ? 16 : D.wide || D.green ? 12 : 6, D.wide ? 11 : 0); put(us[1], D.cap ? 6 : D.green ? 24 : 18, -5.5); put(us[2], D.cap ? 6 : D.green ? 24 : 18, 5.5); put(us[3], -8, 0); them.forEach((p, i) => put(p, -33, -9 + i * 6)); put(M.keeper(1 - this.me), 38.6, 0); put(M.keeper(this.me), -38.6, 0);
    if (D.foe) { put(them[1], 7, -14.6); put(us[0], 0, -7); Object.assign(M.ball, { owner: null, x: -14 * d, z: 9, y: .35, vx: 0, vz: 0, vy: 0, pass: null, shot: null, trail: 0 }); M.active[this.me] = us[0].id; } else { M.give(us[0]); }
  }
  events(list) { if (this.wait > 0) return null; for (const e of list) { const who = e.p || e.by; if (who && who.team !== this.me && e.type !== 'zap') continue; if (this.drill.hit(e)) { this.done++; if (this.done >= this.drill.need) { this.wait = 1.5; return 'done'; } return 'one'; } } return null; }
  // Returns true once every drill is finished.
  step(dt) {
    const M = this.M, b = M.ball; if (M.phase === 'kickoff') this.set();
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { if (++this.i >= DRILLS.length) return true; this.done = 0; this.set(); } return false; }
    const lost = b.owner && b.owner.team !== this.me || !b.owner && !b.pass && !b.shot && Math.hypot(b.vx, b.vz) < 1 && !this.drill.foe; this.idle = lost && !(this.drill.foe && !b.owner?.keeper) ? this.idle + dt : 0; if (this.idle > 1.6) this.set(); return false;
  }
}
