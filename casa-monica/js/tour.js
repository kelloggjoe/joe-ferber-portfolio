// Guided tour: the default way to see the courtyard. The camera flies a
// gentle path through each area in turn, with a caption, then moves on.
// Picking an area jumps there and the tour continues from it.
import * as THREE from 'three';

// Each stop: a camera path (positions) and what it looks at along the way
// (targets), both smoothed into curves. Coordinates are the courtyard's (see
// DECOR.md). Paths stay in open air so the camera never clips furniture.
export const STOPS = [
  {
    id: 'overview', label: 'Overview', title: 'The Casa Monica courtyard',
    caption: 'The pool courtyard at the heart of the hotel, set for the welcome party and the rehearsal dinner.',
    dur: 12,
    pos: [[34, 30, 30], [8, 34, 44], [-24, 30, 34]],
    target: [[0, 0, -1], [-1, 0, 0], [-3, 0, -1]],
  },
  {
    id: 'arrival', label: 'Arrival', title: 'Arrival',
    caption: 'Guests come in through the arched doors, past the urns and the welcome sign, and follow the lantern path to the pavilion.',
    dur: 11,
    pos: [[-11.2, 2.4, -7.6], [-12.6, 1.9, -9.6], [-9.6, 2.1, -9.2]],
    target: [[-17.6, 1.6, -15.2], [-17.4, 1.4, -14.2], [-12.0, 1.2, -4.6]],
  },
  {
    id: 'pavilion', label: 'Pavilion', title: 'Rehearsal dinner',
    caption: 'Up the garlanded stairs and under the floral arch: five round tables for forty, gold chairs, hanging floral hoops and taper candlelight.',
    dur: 15,
    pos: [[-5.2, 2.0, 3.4], [-8.4, 3.0, 2.6], [-11.6, 3.15, -5.6], [-6.4, 4.4, 7.2]],
    target: [[-11.4, 2.6, 2.4], [-14.2, 2.4, 2.2], [-15.2, 2.1, -1.2], [-14.6, 2.2, -0.6]],
  },
  {
    id: 'pool', label: 'Pool', title: 'Welcome party by the pool',
    caption: 'High-top tables around the water, floating blooms and candles, the J & C floats, a champagne tower, and palms all around.',
    dur: 13,
    pos: [[13.6, 3.2, -11.6], [11.8, 2.6, -6.2], [12.6, 2.4, 6.6]],
    target: [[4, 0.4, 1.5], [3, 0.2, 1.0], [3, 0.3, -1.5]],
  },
  {
    id: 'lounges', label: 'Loungers', title: 'Loungers and umbrellas',
    caption: 'Rows of pink loungers under green and white umbrellas along the east wing, with the gelato cart by the cabanas.',
    dur: 12,
    pos: [[8.6, 3.4, -11.6], [9.4, 3.0, -3.0], [10.4, 3.0, 6.4]],
    target: [[17.0, 0.6, -8.0], [16.4, 0.7, -1.6], [16.4, 1.0, 11.0]],
  },
  {
    id: 'bar', label: 'Bar', title: 'The bar',
    caption: 'Green zellige under the scalloped canopy, looking across King Street to the towers of Flagler College: a clamshell of wine on ice, signature cocktails and citrus.',
    dur: 12,
    pos: [[-3.6, 2.1, 5.2], [-7.0, 1.75, 9.4], [-8.2, 2.6, 4.4]],
    target: [[-9.6, 1.4, 11.6], [-13.0, 3.6, 40], [-12.6, 0.8, 8.6]],
  },
  {
    id: 'cabanas', label: 'Cabanas', title: 'Cabanas',
    caption: 'Three cabanas with J & C pillows, hurricane candles out front, along the garden wall.',
    dur: 11,
    pos: [[14.6, 2.2, 8.2], [8.0, 2.0, 7.4], [1.0, 2.0, 8.0]],
    target: [[4.0, 1.1, 13.4], [5.0, 1.0, 13.6], [8.0, 1.0, 13.6]],
  },
];

const ease = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const easeSoft = (k) => k * k * (3 - 2 * k);
const curve = (pts) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal');

export class Tour {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3();
    this.paths = STOPS.map(s => ({ pos: curve(s.pos), target: curve(s.target) }));
    this.index = 0;
    this.phase = 'idle';    // 'fly' (moving to a stop) | 'stop' (following its path)
    this.t = 0;
    this.playing = true;
    this.onStop = null;     // called with (stop, index) when an area begins
  }

  // Start at a stop. instant: place the camera at its start without flying.
  goTo(i, instant = false) {
    this.index = ((i % STOPS.length) + STOPS.length) % STOPS.length;
    const p = this.paths[this.index];
    if (instant) {
      this.camera.position.copy(p.pos.getPoint(0)); this.target.copy(p.target.getPoint(0));
      this.camera.lookAt(this.target);
      this.phase = 'stop'; this.t = 0;
    } else {
      const fromPos = this.camera.position.clone(), fromTarget = this.target.clone();
      if (fromTarget.lengthSq() === 0) { const d = new THREE.Vector3(); this.camera.getWorldDirection(d); fromTarget.copy(fromPos).addScaledVector(d, 6); }
      const toPos = p.pos.getPoint(0), toTarget = p.target.getPoint(0);
      const dist = fromPos.distanceTo(toPos);
      // arc up over the courtyard when crossing it, so the camera clears roofs and umbrellas
      const mid = fromPos.clone().lerp(toPos, 0.5);
      mid.y = Math.max(fromPos.y, toPos.y) + Math.min(12, dist * 0.32);
      this.fly = { pos: new THREE.QuadraticBezierCurve3(fromPos, mid, toPos), fromTarget, toTarget, dur: THREE.MathUtils.clamp(1.4 + dist * 0.06, 1.8, 3.6) };
      this.phase = 'fly'; this.t = 0;
    }
    this.onStop?.(STOPS[this.index], this.index);
  }

  next() { this.goTo(this.index + 1); }
  prev() { this.goTo(this.index - 1); }

  update(dt) {
    if (this.phase === 'idle') return;
    if (this.phase === 'fly') {
      this.t += dt;
      const k = Math.min(1, this.t / this.fly.dur), e = ease(k);
      this.camera.position.copy(this.fly.pos.getPoint(e));
      this.target.lerpVectors(this.fly.fromTarget, this.fly.toTarget, e);
      this.camera.lookAt(this.target);
      if (k >= 1) { this.phase = 'stop'; this.t = 0; }
      return;
    }
    const stop = STOPS[this.index], p = this.paths[this.index];
    if (this.playing) this.t += dt;
    const k = Math.min(1, this.t / stop.dur), e = easeSoft(k);
    this.camera.position.copy(p.pos.getPoint(e));
    this.target.copy(p.target.getPoint(e));
    this.camera.lookAt(this.target);
    this.progress = k;
    if (k >= 1 && this.playing) this.next();
  }
}
