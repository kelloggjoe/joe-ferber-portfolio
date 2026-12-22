// All camera work lives here.
import { T } from './kit.js?v=5';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export class Camera {
  constructor(calm) { this.calm = calm; this.cam = new T.PerspectiveCamera(36, 1, .5, 260); this.look = new T.Vector3(); this.pos = new T.Vector3(0, 16, 24); this.P = new T.Vector3(); this.K = new T.Vector3(); this.shake = 0; this.lead = 0; }
  size(aspect) { this.cam.aspect = aspect; this.base = this.cam.fov = aspect < 1 ? 56 : aspect < 1.5 ? 42 : 35; this.cam.updateProjectionMatrix(); }
  menu(t) { const a = this.calm ? .3 : Math.sin(t * .12) * .5; this.pos.set(Math.sin(a) * 34, 13, Math.cos(a) * 32); this.look.set(0, 1.5, -2); this.cam.position.copy(this.pos); this.cam.lookAt(this.look); }
  update(M, dt, t) {
    const b = M.ball, P = this.P, K = this.K, tall = this.cam.aspect < 1, lim = tall ? 20 : 14; let k = 5, cut = false;
    const x = clamp(b.x * .88, -lim, lim); P.set(x, tall ? 23 : 16.5, b.z * .3 + (tall ? 23.5 : 22.5)); K.set(x * 1.02, .5, b.z * .36 - 1);
    if (M.meter) { const p = M.meter.p, d = M.dir(p.team); k = 4.5;
      if (M.cine > 0) { const u = 1 - M.cine / 1.1, a = (d > 0 ? Math.PI : 0) + .5 + u * Math.PI * 2; P.set(p.x + Math.cos(a) * 6, 2.6, p.z + Math.sin(a) * 6); K.set(p.x, 2.7, p.z); cut = true; }
      else { P.set(p.x - d * 8, 4.6, p.z + 7); K.set(p.x + d * 4, 1.8, p.z * .7); } }
    else if (b.shot && b.shot.super && M.phase === 'play') { const s = Math.sign(b.vx); P.set(b.x - s * 9, 5.5, b.z + 9); K.set(b.x + s * 5, 1.4, b.z); }
    else if (M.phase === 'goal') { const s = Math.sign(b.x); k = 4.5; P.set(s * 15, 7, 13); K.set(s * 23, 1.6, 0); }
    const e = cut ? 1 : 1 - Math.exp(-dt * k); this.pos.lerp(P, e); this.look.lerp(K, e); this.apply(dt);
  }
  apply(dt) { this.shake *= Math.exp(-dt * 7); const j = () => (Math.random() - .5) * this.shake; this.cam.position.set(this.pos.x + j(), this.pos.y + j(), this.pos.z); this.cam.lookAt(this.look); }
}
