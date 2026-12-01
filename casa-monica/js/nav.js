// Navigation: orbit mode (OrbitControls), walk mode (WASD + pointer lock,
// drag-to-look, on-screen stick for touch), and animated preset views.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { colliders, floors } from './common.js?v=d4d7dacaf2';
import { Tour } from './tour.js?v=f695b8aeb9';

export const VIEWS = {
  overview: { label: 'Overview', pos: [30, 40, 36], target: [0, 0, 0] },
  // like the hotel's own photo: from the north-east, across the pool to the cabanas and bar
  pool: { label: 'Pool', pos: [15.2, 1.75, -6.6], target: [-1, 0.9, 9.5] },
  bar: { label: 'Bar', pos: [-8.6, 1.65, 4.6], target: [-9.2, 1.7, 13] },
  // where the walkthrough video starts: under the porch, facing the pavilion
  pavilion: { label: 'Pavilion', pos: [-5.9, 1.65, -3.9], target: [-12, 1.9, -0.4] },
  cabanas: { label: 'Cabanas', pos: [15.6, 1.9, 9.6], target: [3, 1.2, 13.6] },
};

const EYE = 1.62, STEP = 0.42, BOUNDS = { minX: -20.8, maxX: 20.4, minZ: -16.9, maxZ: 14.8 };

export class Navigator {
  constructor(camera, dom, ui) {
    this.camera = camera; this.dom = dom; this.ui = ui;
    this.mode = 'orbit';
    this.tour = new Tour(camera);
    this.orbit = new OrbitControls(camera, dom);
    Object.assign(this.orbit, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: Math.PI * 0.495, minDistance: 1.2, maxDistance: 160, screenSpacePanning: false, zoomSpeed: 0.9, rotateSpeed: 0.6 });
    this.orbit.addEventListener('start', () => { this.anim = null; });
    this.yaw = 0; this.pitch = 0;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.anim = null;
    this.vel = new THREE.Vector3();
    this.floorY = 0;
    this._bind();
  }

  _bind() {
    const dom = this.dom;
    window.addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input, select, textarea')) return;
      this.keys.add(e.code);
      if (this.mode === 'walk' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      this.ui?.onLockChange?.(this.locked);
    });
    document.addEventListener('mousemove', (e) => {
      if (this.mode === 'walk' && this.locked) this._look(e.movementX, e.movementY, 0.0022);
    });
    // drag-to-look (mouse without lock, and touch)
    let drag = null;
    // Touching the scene during the guided tour hands control to the viewer.
    const takeOver = () => { if (this.mode === 'tour') { this.setMode('orbit'); this.ui?.onTakeOver?.(); } };
    dom.addEventListener('pointerdown', takeOver, true);
    dom.addEventListener('wheel', takeOver, { passive: true, capture: true });
    dom.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'walk') return;
      if (e.pointerType === 'mouse' && !this.locked && !this.lockFailed) { this.requestLock(); }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id || this.mode !== 'walk' || this.locked) return;
      this._look(e.clientX - drag.x, e.clientY - drag.y, e.pointerType === 'touch' ? 0.005 : 0.004);
      drag.x = e.clientX; drag.y = e.clientY;
    });
    window.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) drag = null; });
    window.addEventListener('pointercancel', () => { drag = null; });
  }

  bindStick(el, knob) {
    let id = null, cx = 0, cy = 0, R = 46;
    const move = (e) => {
      const dx = e.clientX - cx, dy = e.clientY - cy, l = Math.min(R, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
      this.stick.x = Math.cos(a) * l / R; this.stick.y = Math.sin(a) * l / R;
      knob.style.transform = `translate(${Math.cos(a) * l}px, ${Math.sin(a) * l}px)`;
    };
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      id = e.pointerId; el.setPointerCapture(id);
      const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; R = r.width / 2 - 10;
      move(e);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  requestLock() {
    try {
      const p = this.dom.requestPointerLock();
      if (p && p.catch) p.catch(() => { this.lockFailed = true; this.ui?.onLockChange?.(false); });
    } catch { this.lockFailed = true; }
  }

  _look(dx, dy, k) {
    this.yaw -= dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -1.35, 1.35);
  }

  floorAt(x, z) {
    let h = 0;
    for (const f of floors) {
      if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) continue;
      const v = f.height(x, z);
      if (v != null) h = Math.max(h, v);
    }
    return h;
  }
  blocked(x, z, y) {
    if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) return true;
    for (const c of colliders) {
      if (c.owner && !c.owner.visible) continue;
      if (c.owner) { let o = c.owner, vis = true; while (o) { if (!o.visible) { vis = false; break; } o = o.parent; } if (!vis) continue; }
      if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) return true;
    }
    const f = this.floorAt(x, z);
    return f - y > STEP;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    const from = this.mode;
    this.mode = mode;
    this.anim = null;
    if (mode === 'tour') {
      if (document.pointerLockElement) document.exitPointerLock();
      this.orbit.enabled = false;
      this.tour.target.copy(from === 'orbit' ? this.orbit.target : this.camera.position.clone().add(this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(6)));
    } else if (mode === 'walk') {
      this.orbit.enabled = false;
      const cam = this.camera;
      let x = cam.position.x, z = cam.position.z;
      if (this.blocked(x, z, 10) || cam.position.y > 6) { x = -2; z = 9.4; }
      this.floorY = this.floorAt(x, z);
      cam.position.set(x, this.floorY + EYE, z);
      const dir = new THREE.Vector3();
      cam.getWorldDirection(dir);
      if (Math.hypot(dir.x, dir.z) < 0.2) dir.set(0, 0, -1);
      this.yaw = Math.atan2(-dir.x, -dir.z);
      this.pitch = 0;
      this.lockFailed = false;
    } else {
      if (document.pointerLockElement) document.exitPointerLock();
      this.orbit.enabled = true;
      if (from === 'tour') this.orbit.target.copy(this.tour.target);
      else {
        const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
        this.orbit.target.copy(this.camera.position).addScaledVector(dir, 6);
      }
      this.orbit.target.y = Math.max(0.3, this.orbit.target.y);
      this.orbit.update();
    }
    this.ui?.onModeChange?.(mode);
  }

  // Fly the free camera to a position and target (fly mode).
  goToPose(pos, target) {
    if (this.mode !== 'orbit') this.setMode('orbit');
    this.anim = { t: 0, dur: 1.8, from: { pos: this.camera.position.clone(), target: this.orbit.target.clone() }, to: { pos: new THREE.Vector3(...pos), target: new THREE.Vector3(...target) } };
  }

  goTo(name, instant = false) {
    const v = VIEWS[name]; if (!v) return;
    if (this.mode !== 'orbit') this.setMode('orbit');
    const to = { pos: new THREE.Vector3(...v.pos), target: new THREE.Vector3(...v.target) };
    if (instant) { this.camera.position.copy(to.pos); this.orbit.target.copy(to.target); this.orbit.update(); return; }
    this.anim = { t: 0, dur: 1.6, from: { pos: this.camera.position.clone(), target: this.orbit.target.clone() }, to };
  }

  update(dt) {
    const cam = this.camera;
    if (this.mode === 'tour') { this.tour.update(dt); return; }
    if (this.anim) {
      const a = this.anim; a.t += dt;
      const k = Math.min(1, a.t / a.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      cam.position.lerpVectors(a.from.pos, a.to.pos, e);
      // arc over the courtyard when travelling far
      const lift = Math.sin(Math.PI * e) * Math.min(10, a.from.pos.distanceTo(a.to.pos) * 0.25);
      cam.position.y += lift;
      this.orbit.target.lerpVectors(a.from.target, a.to.target, e);
      if (k >= 1) this.anim = null;
    }
    if (this.mode === 'orbit') { this.orbit.update(); return; }
    // walk
    const K = this.keys;
    let fx = 0, fz = 0;
    if (K.has('KeyW') || K.has('ArrowUp')) fz += 1;
    if (K.has('KeyS') || K.has('ArrowDown')) fz -= 1;
    if (K.has('KeyA') || K.has('ArrowLeft')) fx -= 1;
    if (K.has('KeyD') || K.has('ArrowRight')) fx += 1;
    fx += this.stick.x; fz -= this.stick.y;
    const run = K.has('ShiftLeft') || K.has('ShiftRight') ? 2.2 : 1;
    const speed = 1.9 * run;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wantX = (-sin * fz + cos * fx) * speed, wantZ = (-cos * fz - sin * fx) * speed;
    this.vel.x += (wantX - this.vel.x) * Math.min(1, dt * 10);
    this.vel.z += (wantZ - this.vel.z) * Math.min(1, dt * 10);
    const nx = cam.position.x + this.vel.x * dt, nz = cam.position.z + this.vel.z * dt;
    const y = this.floorY;
    if (!this.blocked(nx, nz, y)) { cam.position.x = nx; cam.position.z = nz; }
    else if (!this.blocked(nx, cam.position.z, y)) cam.position.x = nx;
    else if (!this.blocked(cam.position.x, nz, y)) cam.position.z = nz;
    const target = this.floorAt(cam.position.x, cam.position.z);
    this.floorY += (target - this.floorY) * Math.min(1, dt * 12);
    const bob = Math.hypot(this.vel.x, this.vel.z) > 0.2 ? Math.sin(performance.now() * 0.009) * 0.012 : 0;
    cam.position.y = this.floorY + EYE + bob;
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
