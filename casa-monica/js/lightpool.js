// Light pool: the scene has a few dozen lamps (sconces, lanterns, chandeliers,
// string lights, cabana and pool lights). Lighting every pixel with every
// lamp is the single largest cost at night, so the lamps are "virtual": a
// fixed pool of real PointLights follows the camera and takes on the lamps
// that matter most from where you stand, fading in and out as they swap.
// Far lamps still glow (their bulbs, lanterns and windows are emissive); they
// just stop lighting surfaces they barely reach.
import * as THREE from 'three';
import { DETAIL } from './detail.js?v=85408405a8';

export class LightPool {
  constructor(scene, size = 8) {
    this.size = size;
    this.virtual = [];
    this.real = [];
    this.group = new THREE.Group();
    this.group.name = 'lightPool';
    for (let i = 0; i < size + 2; i++) {        // +2 leaves room to cross-fade a swap
      const L = new THREE.PointLight(0xffffff, 0, 10, 2);
      L.userData.pooled = true;
      this.real.push(L); this.group.add(L);
    }
    scene.add(this.group);
    this._p = new THREE.Vector3();
    this.active = null;
  }

  // Take over every point and spot light under root (except pool lights).
  collect(root) {
    const found = [];
    root.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && !o.userData.pooled) found.push(o); });
    for (const L of found) {
      if (this.virtual.some(v => v.light === L)) continue;
      L.userData.virtual = true;    // applyNight sets its intensity but leaves it hidden
      L.visible = false;
      this.virtual.push({ light: L, w: 0, pos: new THREE.Vector3() });
    }
  }

  forget(pred) { this.virtual = this.virtual.filter(v => !pred(v.light)); }

  update(camera, dt = 0.016) {
    const cam = camera.position, p = this._p;
    // score each lamp that is on and not hidden by a switch
    const cand = [];
    for (const v of this.virtual) {
      const L = v.light;
      let on = L.intensity > 0.001, o = L.parent;
      while (on && o) { if (!o.visible) on = false; o = o.parent; }
      v.on = on;
      if (!on) continue;
      L.getWorldPosition(v.pos);
      const d = v.pos.distanceTo(cam), reach = L.distance || 20;
      // nearer and brighter lamps first; a lamp you are inside the reach of ranks highest
      v.score = (L.intensity / (1 + L.intensity * 0.02)) * Math.max(0.02, 1 - d / (reach * 2.2)) / (1 + d * 0.05);
      cand.push(v);
    }
    cand.sort((a, b) => b.score - a.score);
    const keep = new Set(cand.slice(0, this.size));
    const k = Math.min(1, dt * 5);
    if (DETAIL) {
      // Never more lamps with light than real lights: a lamp coming into
      // range waits for a free one instead of cutting off one that is still
      // fading out (which shows as a light popping off as you move).
      let slots = this.real.length - this.virtual.filter(v => v.w > 0.01).length;
      for (const v of this.virtual) {
        const want = v.on && keep.has(v) ? 1 : 0;
        if (want && v.w <= 0.01) { if (slots <= 0) continue; slots--; }
        v.w += (want - v.w) * k;
      }
    } else for (const v of this.virtual) v.w += ((v.on && keep.has(v) ? 1 : 0) - v.w) * k;
    // fill the real lights with the lamps that have any weight left
    const live = this.virtual.filter(v => v.w > 0.01).sort((a, b) => b.w - a.w).slice(0, this.real.length);
    const anyOn = live.length > 0;
    if (anyOn !== this.active) { this.active = anyOn; for (const R of this.real) R.visible = anyOn; } // 0 lights by day, a fixed count by night
    for (let i = 0; i < this.real.length; i++) {
      const R = this.real[i], v = live[i];
      if (!v) { R.intensity = 0; continue; }
      const L = v.light;
      R.position.copy(v.pos); R.color.copy(L.color); R.distance = L.distance; R.decay = L.decay;
      // a spot light becomes a softer point light here
      R.intensity = L.intensity * v.w * (L.isSpotLight ? 0.05 : 1);
    }
  }
}
