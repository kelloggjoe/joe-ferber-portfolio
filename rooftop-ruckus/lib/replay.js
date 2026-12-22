// Keeps the last few seconds of play so a goal can be shown again from another angle.
const N = 220, PF = ['x', 'z', 'vx', 'vz', 'face', 'state', 'T', 'move', 'trick', 'kickT', 'kickP', 'stagger', 'clash', 'poked', 'saveT', 'h', 'airT', 'saveS', 'high', 'charge', 'buff', 'star', 'turbo', 'wallN'], BF = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'trail'];
const slot = () => ({ dt: 0, players: Array.from({ length: 10 }, () => ({})), ball: {}, owner: -1, sup: -1, green: false, meter: -1, mt: 0, fire: undefined });
export class Replay {
  constructor() { this.ring = Array.from({ length: N }, slot); this.n = 0; this.head = 0; this.on = false; }
  clear() { this.n = 0; this.on = false; }
  add(M, dt) {
    const s = this.ring[this.head]; this.head = (this.head + 1) % N; this.n = Math.min(N, this.n + 1); s.dt = dt; s.t = M.t;
    for (let i = 0; i < 10; i++) { const a = M.players[i], b = s.players[i]; for (const f of PF) b[f] = a[f]; } for (const f of BF) s.ball[f] = M.ball[f];
    const b = M.ball; s.owner = b.owner ? b.owner.id : -1; s.sup = b.shot && b.shot.super ? b.shot.team : -1; s.shot = b.shot ? b.shot.team : -1; s.green = !!(b.pass && b.pass.perfect); s.meter = M.meter ? M.meter.p.id : -1; s.mt = M.meter ? M.meter.t : 0; s.fire = M.meter ? M.meter.fire : undefined;
  }
  // Builds a stand-in match that the renderer can draw exactly like the real one.
  start(M, seconds) {
    let k = 0, t = 0; while (k < this.n && t < seconds) { t += this.at(this.n - 1 - k).dt; k++; } if (k < 30) return false;
    this.i = this.n - k; this.acc = 0; this.on = true; this.side = Math.sign(M.ball.x) || 1; this.kind = (this.kind || 0) + 1;
    this.M = { players: M.players.map(p => ({ id: p.id, team: p.team, idx: p.idx, keeper: p.keeper, captain: p.captain })), ball: {}, props: [], magnet: null, meter: null, phase: 'play', cine: 0, timeScale: 1, active: M.active, humans: [false, false], score: M.score, isHuman: () => false, dir: M.dir, replay: this }; this.load(); return true;
  }
  at(i) { return this.ring[(this.head - this.n + i + N * 2) % N]; }
  load() {
    const s = this.at(this.i), R = this.M; R.t = s.t; for (let i = 0; i < 10; i++) Object.assign(R.players[i], s.players[i]); Object.assign(R.ball, s.ball); R.ball.owner = s.owner < 0 ? null : R.players[s.owner]; R.ball.shot = s.sup >= 0 ? { super: true, team: s.sup } : s.shot >= 0 ? { team: s.shot } : null; R.ball.pass = s.green ? { perfect: true, to: R.players[0] } : null; R.meter = s.meter < 0 ? null : { p: R.players[s.meter], t: s.mt, fire: s.fire };
  }
  step(dt) { this.acc += dt; while (this.on && this.acc > this.at(this.i).dt) { this.acc -= this.at(this.i).dt; if (++this.i >= this.n) { this.on = false; this.n = 0; return; } } if (this.on) this.load(); }
}
