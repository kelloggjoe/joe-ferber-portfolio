// All camera work lives here: play, the Skyline Shot, goals, replays, the walk-on and the menus.
import { T } from './kit.js?v=10';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export class Camera {
  constructor(calm) { this.calm = calm; this.cam = new T.PerspectiveCamera(36, 1, .5, 260); this.look = new T.Vector3(); this.pos = new T.Vector3(0, 16, 24); this.P = new T.Vector3(); this.K = new T.Vector3(); this.shake = 0; this.lead = 0; this.shot = null; this.st = 0; this.snap = true; this.wide = 0; this.side = 0; }
  // side is which way the person playing attacks (1 or -1), or 0 for two players. On an upright phone they look up the pitch from behind their own team.
  get upright() { return this.cam.aspect < 1 && !!this.side; }
  size(aspect) { this.cam.aspect = aspect; this.base = this.cam.fov = aspect < 1 ? 60 : aspect < 1.5 ? 42 : 35; this.cam.updateProjectionMatrix(); }
  fov(f) { if (Math.abs(f - this.cam.fov) > .02) { this.cam.fov = f; this.cam.updateProjectionMatrix(); } }
  menu(t) { const a = this.calm ? .3 : Math.sin(t * .12) * .5; this.fov(this.base); this.pos.set(Math.sin(a) * 34, 13, Math.cos(a) * 32); this.look.set(0, 1.5, -2); this.cam.position.copy(this.pos); this.cam.lookAt(this.look); this.snap = true; }
  update(M, dt, t, shot = null) {
    if (shot !== this.shot) { this.shot = shot; this.st = 0; } this.st += dt; const tall = this.cam.aspect < 1;
    if (shot === 'lineup') { const s = Math.sin(t * .25) * .5; this.fov(tall ? 50 : 32); if (tall) { this.pos.set(20, 2.6, s * .4 - .2); this.look.set(8, -2.1, -.2); } else { this.pos.set(23, 2.7, 1 + s); this.look.set(8, 1.55, 3.1); } this.snap = true; return this.apply(dt); }
    if (shot === 'intro' && !this.calm && this.st < 2.75) { this.walkOn(M, this.st, tall); this.snap = true; return this.apply(dt); }
    if (shot === 'replay') return this.replay(M, dt, tall);
    this.play(M, dt, tall);
  }
  // Long view up the pitch, for upright phones. Up on the stick is towards the goal you're attacking.
  long(M, P, K) {
    const b = M.ball, e = this.side, u = b.x * e, near = ease((u - 8) / 14), low = ease((-u - 10) / 14), l = this.lead * .5;
    P.set(e * (Math.max(u, -21) - 16.5 + near * 2.5 + low * 2) + l, 20.5 - near * 2.5 + low * 1.5, b.z * .68); K.set(e * (Math.max(u, -21) + 2.2 + near * 1.2 - low * 1.5) + l, .6, b.z * .78); return 61;
  }
  // Sideline view that leads the play a little and pulls in near either goal.
  play(M, dt, tall) {
    const b = M.ball, P = this.P, K = this.K, own = b.owner; let k = 5.2, cut = false, fov = this.base;
    const dir = own ? M.dir(own.team) : Math.sign(b.vx) * Math.min(1, Math.abs(b.vx) / 14); this.lead += (dir * (tall ? 3 : 2.6) - this.lead) * (1 - Math.exp(-dt * 1.4));
    const lim = tall ? 20 : 15.5, x = clamp(b.x * .92 + this.lead, -lim, lim), deep = ease((Math.abs(b.x) - 12) / 12), h = (tall ? 22 : 15.2) - deep * 1.6;
    P.set(x, h, b.z * .34 + (tall ? 22.5 : 21.5) - deep * 1.8); K.set(x * 1.02, .6, b.z * .42 - .9); fov -= deep * 1.5; if (this.upright) fov = this.long(M, P, K);
    else if (this.side && M.phase === 'play' && !own?.keeper) { // keep the player you control on screen, by sliding over and pulling back
      const q = M.players[M.active[this.side > 0 ? 0 : 1]], gap = q.x - x, room = tall ? 5 : 9, over = Math.sign(gap) * Math.max(0, Math.abs(gap) - room); this.wide += (Math.min(1, Math.abs(over) / 7) - this.wide) * (1 - Math.exp(-dt * 3)); const s = clamp(over * .55, -5.5, 5.5); P.x += s; K.x += s; P.y += this.wide * 3; P.z += this.wide * 4.2; }
    if (b.y > 4) { K.y += (b.y - 4) * .35; } k += Math.max(0, Math.abs(b.x - this.look.x) - (tall ? 4 : 8)) * 1.3; // hurry after long balls
    // The view stays put while a captain winds up, so you can see to line up a hit. It goes in for your own shot as the needle nears the first green, or once a rival has left the ground.
    if (M.meter && (M.meter.fire !== undefined || M.cine > 0 || this.side && M.dir(M.meter.p.team) === this.side && M.meter.t > .5)) { const p = M.meter.p, d = M.dir(p.team); k = 4.5;
      if (M.cine > 0) { const u = 1 - M.cine / 1.1, a = (d > 0 ? Math.PI : 0) + .5 + (this.calm ? 0 : ease(u) * Math.PI * 2); P.set(p.x + Math.cos(a) * 6, 2.6, p.z + Math.sin(a) * 6); K.set(p.x, 2.7, p.z); cut = true; fov = this.base + 6; }
      else { const u = Math.min(1, M.meter.t / 1.7); P.set(p.x - d * (8.5 - u * 1.6), 4.9 - u * .9, p.z + 7.6 - u * 1.2); K.set(p.x + d * 4, 1.7, p.z * .7); } }
    else if (b.shot && b.shot.super && M.phase === 'play') { const s = Math.sign(b.vx) || 1; k = 7; P.set(b.x - s * 9, 5.2, b.z * .8 + 8); K.set(b.x + s * 5, 1.4, b.z); }
    else if (M.phase === 'goal') { const s = Math.sign(b.x) || 1, q = M.scorer; k = 3.4; if (q && Math.abs(q.x) < HALF) { P.set(clamp(q.x + s * 3, -19, 19), 3.6, q.z + 9.5); K.set(q.x, 1.5, q.z); } else { P.set(s * 14, 7, 13); K.set(s * 23, 1.6, 0); } }
    this.go(P, K, dt, k, cut, fov);
  }
  go(P, K, dt, k, cut, fov) { const e = cut || this.snap ? 1 : 1 - Math.exp(-dt * k); this.pos.lerp(P, e); this.look.lerp(K, this.snap ? 1 : Math.min(1, e * 1.15)); this.fov(this.snap ? fov : this.cam.fov + (fov - this.cam.fov) * (1 - Math.exp(-dt * 4))); this.snap = false; this.apply(dt); }
  // A sweep over the rooftop, then each captain.
  walkOn(M, s, tall) {
    this.fov(this.base); if (s < 1.15) { const u = s / 1.15; this.pos.set(-20 + u * 9, 13 - u * 4, 24 - u * 3); this.look.set(-4 + u * 5, 2, -4); return; }
    const second = s > 1.95, p = M.players[second ? 5 : 0], u = (s - (second ? 1.95 : 1.15)) / .8, f = p.face, r = (tall ? 6.6 : 5) - u * .6, a = f + (second ? -1 : 1) * (1.15 + u * .14);
    this.pos.set(p.x + Math.cos(a) * r, 1.5, p.z + Math.sin(a) * r); this.look.set(p.x, 1.55, p.z); 
  }
  replay(M, dt, tall) {
    const b = M.ball, R = M.replay, s = R.side, P = this.P, K = this.K, kind = R.kind % 3; 
    if (kind === 1) { P.set(b.x - s * 7, 3 + b.y * .3, b.z * .7 + 7.5); K.set(b.x + s * 3, 1.2 + b.y * .4, b.z * .85); } // running alongside
    else if (kind === 2) { P.set(s * 29.5, 4.4, b.z * .15 + 5.5); K.set(b.x, 1 + b.y * .5, b.z); } // behind the goal
    else { P.set(clamp(b.x, -16, 16) - s * 3, 9, 14.5); K.set(b.x, .8 + b.y * .4, b.z * .7); }
    this.go(P, K, dt, 9, false, this.base + (tall ? 0 : 3));
  }
  apply(dt) { this.shake *= Math.exp(-dt * 7); const j = () => (Math.random() - .5) * this.shake; this.cam.position.set(this.pos.x + j(), Math.max(.6, this.pos.y + j()), this.pos.z); this.cam.lookAt(this.look); }
}
const HALF = 26;
