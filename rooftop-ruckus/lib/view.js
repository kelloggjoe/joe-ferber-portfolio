// Draws a Match with three.js. Reads the engine's state and never changes it.
import * as T from '../../apartment/vendor/three/three.module.min.js';
import { L, W, GOAL_W, GOAL_H, CORNER, NET } from './sim.js?v=4';

const HX = L / 2, HZ = W / 2;
export const COLORS = [0xf2ae2e, 0x59b7e8];
const ramp = (() => { const t = new T.DataTexture(new Uint8Array([120, 120, 120, 255, 195, 195, 195, 255, 255, 255, 255, 255]), 3, 1); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
const cache = {};
const mat = (c, o) => o ? new T.MeshToonMaterial({ color: c, gradientMap: ramp, ...o }) : cache[c] ||= new T.MeshToonMaterial({ color: c, gradientMap: ramp });
const glow = (c, o = 1) => new T.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
const geo = { s: new T.SphereGeometry(1, 22, 16), b: new T.BoxGeometry(1, 1, 1), c: new T.CylinderGeometry(1, 1, 1, 20), k: new T.ConeGeometry(1, 1, 16) };
function add(g, kind, m, x, y, z, sx, sy = sx, sz = sx, rot) {
  const o = new T.Mesh(geo[kind], m.isMaterial ? m : mat(m)); o.position.set(x, y, z); o.scale.set(sx, sy, sz); if (rot) o.rotation.set(...rot); o.castShadow = true; o.userData.kind = kind; g.add(o); return o;
}
// Characters: toon shading with a cool rim light, plus an ink outline drawn as a slightly larger back-facing shell.
const skin = new T.MeshToonMaterial({ gradientMap: ramp, vertexColors: true });
skin.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.); outgoingLight += vec3(.42, .62, .8) * smoothstep(.35, .6, rim) * .55;\n#include <opaque_fragment>'); };
const ink = new T.MeshBasicMaterial({ color: 0x10181f, side: T.BackSide });
ink.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec3 grow;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + grow * .034;'); };
// Bakes every plain mesh under each joint into one, so a whole character is a handful of draws.
function bake(g) {
  const kids = g.children.slice(), solid = kids.filter(o => o.isMesh && !o.material.isMeshBasicMaterial && !o.userData.keep);
  for (const o of kids) if (!o.isMesh) bake(o);
  if (!solid.length) return;
  const P = [], N = [], C = [], W = [], v = new T.Vector3(), nm = new T.Matrix3();
  for (const o of solid) {
    o.updateMatrix(); nm.getNormalMatrix(o.matrix); const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, ps = q.attributes.position, ns = q.attributes.normal, c = o.material.color, box = o.userData.kind === 'b', round = o.userData.kind === 's';
    for (let i = 0; i < ps.count; i++) {
      v.fromBufferAttribute(ps, i).applyMatrix4(o.matrix); P.push(v.x, v.y, v.z); v.fromBufferAttribute(ns, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(c.r, c.g, c.b);
      if (!round) { v.fromBufferAttribute(ps, i); if (box) v.set(Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)); else { const h = Math.hypot(v.x, v.z) || 1; v.set(v.x / h, Math.sign(v.y), v.z / h); } v.applyMatrix3(nm).normalize(); }
      W.push(v.x, v.y, v.z);
    }
    g.remove(o);
  }
  const G = new T.BufferGeometry(); for (const [n, a] of [['position', P], ['normal', N], ['color', C], ['grow', W]]) G.setAttribute(n, new T.Float32BufferAttribute(a, 3));
  const body = new T.Mesh(G, skin); body.castShadow = true; g.add(body, new T.Mesh(G, ink));
}
const softDot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
const halo = (x, y, z, size, color, o = 1) => { const m = new T.Sprite(new T.SpriteMaterial({ map: softDot, color, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.position.set(x, y, z); m.scale.setScalar(size); return m; };
function number(n, dark) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.font = '900 52px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.fillStyle = dark; x.fillText(n, 32, 51); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(.42, .42), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.userData.keep = true; return m; }
const pivot = (g, x, y, z) => { const p = new T.Group(); p.position.set(x, y, z); g.add(p); return p; };

// Every character faces +x.
function raccoon(cap, n = 1) {
  const g = new T.Group(), fur = 0x8b8f98, dark = 0x2c2f38, pale = 0xe9e5da, kit = COLORS[0];
  add(g, 's', kit, 0, .98, 0, .42, .5, .44); add(g, 's', fur, 0, .62, 0, .36, .3, .38); add(g, 'c', 0x6b3a12, 0, .74, 0, .4, .12, .42); add(g, 'c', pale, 0, 1.36, 0, .24, .07, .26);
  for (const s of [-1, 1]) add(g, 'b', pale, .02, 1.02, s * .425, .5, .07, .04);
  const no = number(n, '#4a2608'); no.position.set(.435, 1.06, 0); no.rotation.y = Math.PI / 2; g.add(no);
  const h = pivot(g, .06, 1.62, 0);
  add(h, 's', fur, 0, 0, 0, .43, .38, .46); add(h, 's', dark, .13, .03, 0, .34, .15, .42); add(h, 's', pale, .27, -.12, 0, .26, .15, .2); add(h, 's', dark, .52, -.08, 0, .07);
  for (const s of [-1, 1]) { add(h, 's', 0xffffff, .37, .07, s * .19, .12); add(h, 's', 0x111318, .465, .07, s * .18, .055); add(h, 's', pale, .1, .2, s * .24, .2, .06, .12); add(h, 's', fur, .06, -.14, s * .34, .16, .12, .12); add(h, 's', dark, -.04, .37, s * .3, .13, .17, .13); add(h, 's', pale, .02, .37, s * .3, .07, .1, .08); }
  const tail = pivot(g, -.34, .72, 0);
  for (let i = 0; i < 6; i++) add(tail, 's', i % 2 ? dark : fur, -.12 - i * .15, i * .1, 0, .19 - Math.abs(i - 2) * .015);
  const limbs = legsArms(g, fur, dark, dark);
  if (cap) { const c = pivot(h, -.02, .4, 0); add(c, 'c', 0x7c1f2b, 0, .03, 0, .4, .05, .4); add(c, 'c', 0x7c1f2b, 0, .24, 0, .25, .4, .25); add(c, 'c', 0xf6e7c1, 0, .1, 0, .262, .09, .262); }
  return { g, h, tail, ...limbs };
}
function pigeon(cap, n = 1) {
  const g = new T.Group(), body = 0x9aa5b8, dark = 0x4a5468, kit = COLORS[1];
  add(g, 's', body, -.05, .92, 0, .52, .5, .47); add(g, 's', kit, .05, 1, 0, .47, .44, .5); add(g, 's', 0x3f8f78, .12, 1.36, 0, .27, .22, .28); add(g, 'c', 0xe9e5da, .1, 1.3, 0, .3, .06, .32, [0, 0, -.12]);
  const no = number(n, '#0e3247'); no.position.set(.545, 1.02, 0); no.rotation.y = Math.PI / 2; g.add(no);
  const h = pivot(g, .16, 1.68, 0);
  add(h, 's', dark, 0, 0, 0, .31, .32, .3); add(h, 'k', 0xf08a3c, .38, -.03, 0, .1, .3, .1, [0, 0, -Math.PI / 2]); add(h, 's', 0xffffff, .28, .02, 0, .1, .07, .12);
  for (const s of [-1, 1]) { add(h, 's', 0xffa629, .14, .08, s * .23, .125); add(h, 's', 0x111318, .2, .08, s * .325, .055); add(h, 's', dark, .1, .2, s * .24, .14, .05, .1); }
  const tail = pivot(g, -.5, .85, 0); for (const q of [-1, 0, 1]) add(tail, 'b', q ? 0x5b6780 : dark, -.22, 0, q * .15, .6, .06, .17, [0, q * .25, .25]);
  const limbs = legsArms(g, 0xf08a3c, 0xf08a3c, dark, true);
  if (cap) { const c = pivot(h, 0, .26, 0); add(c, 's', 0x34503f, -.04, .02, 0, .36, .14, .36); add(c, 'b', 0x34503f, .3, -.03, 0, .3, .05, .4); const t = add(g, 's', 0xf5c542, .48, 1.28, 0, .09); t.scale.x = .05; }
  return { g, h, tail, ...limbs };
}
function legsArms(g, leg, foot, arm, wing) {
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const l = pivot(g, 0, .55, s * .19); add(l, 'c', leg, 0, -.2, 0, wing ? .06 : .12, .4, wing ? .06 : .12); add(l, 's', foot, .1, -.44, 0, .22, .1, .13); if (!wing) add(l, 'c', 0xf4efe2, 0, -.28, 0, .135, .1, .135); else for (const q of [-1, 1]) add(l, 's', foot, .16, -.46, q * .1, .17, .06, .05); legs.push(l);
    const a = pivot(g, 0, 1.2, s * .42); if (wing) add(a, 's', arm, -.1, -.22, s * .06, .3, .36, .09); else { add(a, 'c', arm, 0, -.2, s * .06, .09, .4, .09); add(a, 's', arm, 0, -.42, s * .08, .13); } arms.push(a);
  }
  return { legs, arms };
}
function vending(tm) {
  const g = new T.Group(), c = COLORS[tm], h = pivot(g, 0, 0, 0);
  add(h, 'b', c, 0, 1.25, 0, .85, 2.2, 1.35); add(h, 'b', 0x20242e, .43, 1.5, -.12, .03, 1.25, .92); add(h, 'b', 0x20242e, .43, .5, -.1, .03, .28, .8); add(h, 'b', 0xf4efe2, .43, 1.35, .52, .03, .7, .16);
  const cans = [0xe05a47, 0x7bd389, 0xf4efe2, 0xf2ae2e];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) add(h, 'c', glow(cans[(r + k) % 4]), .46, 1.08 + r * .38, -.46 + k * .22, .07, .22, .07);
  for (const s of [-1, 1]) { add(h, 's', 0xffffff, .42, 2.2, s * .25, .13); add(h, 's', 0x111318, .53, 2.2, s * .25, .06); }
  const { legs, arms } = legsArms(g, 0x20242e, 0x20242e, 0x20242e); for (const [i, a] of arms.entries()) { a.position.z = (i ? 1 : -1) * .72; a.position.y = 1.5; a.scale.setScalar(1.5); } for (const l of legs) l.position.y = .5;
  return { g, h, tail: null, legs, arms };
}

function court() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1184; const x = c.getContext('2d'), s = 2048 / L, X = v => (v + HX) * s, Z = v => (v + HZ) * s;
  x.fillStyle = '#a4513d'; x.fillRect(0, 0, 2048, 1184);
  for (let i = 0; i < 13; i++) if (i % 2) { x.fillStyle = 'rgba(70,15,10,.13)'; x.fillRect(i * 4 * s, 0, 4 * s, 1184); }
  for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(${i % 2 ? '255,220,180' : '40,10,5'},.05)`; x.fillRect(Math.random() * 2048, Math.random() * 1184, 3 + Math.random() * 14, 2); }
  x.strokeStyle = '#f3e6cb'; x.lineWidth = 7; x.lineCap = 'round';
  const line = (...p) => { x.beginPath(); x.moveTo(X(p[0]), Z(p[1])); for (let i = 2; i < p.length; i += 2) x.lineTo(X(p[i]), Z(p[i + 1])); x.stroke(); };
  line(0, -HZ, 0, HZ); x.beginPath(); x.arc(X(0), Z(0), 5 * s, 0, 7); x.stroke();
  for (const d of [-1, 1]) { x.beginPath(); x.arc(X(d * HX), Z(0), 8 * s, 0, 7); x.stroke(); line(d * (HX - .05), -HZ, d * (HX - .05), HZ);
    x.save(); x.lineWidth = 5; x.strokeRect(X(d > 0 ? HX - 3.4 : -HX), Z(-5), 3.4 * s, 10 * s); x.fillStyle = '#f3e6cb'; x.beginPath(); x.arc(X(d * (HX - 6)), Z(0), .22 * s, 0, 7); x.fill(); x.restore();
    x.save(); x.translate(X(d * 13), Z(0)); x.rotate(-d * Math.PI / 2); x.fillStyle = d < 0 ? 'rgba(242,174,46,.34)' : 'rgba(89,183,232,.34)'; x.font = '900 200px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.fillText(d < 0 ? 'ALLEY' : 'LEDGE', 0, 70); x.restore(); }
  x.globalCompositeOperation = 'source-atop'; // scuffs through the paint, and light falling off toward the edges
  for (let i = 0; i < 900; i++) { const a = Math.random() * 2048, b = Math.random() * 1184; x.strokeStyle = `rgba(${i % 3 ? '150,70,52' : '90,36,26'},${.12 + Math.random() * .25})`; x.lineWidth = 1 + Math.random() * 3; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (Math.random() - .5) * 60, b + (Math.random() - .5) * 24); x.stroke(); }
  const v = x.createRadialGradient(1024, 520, 260, 1024, 592, 1250); v.addColorStop(0, 'rgba(255,214,160,.16)'); v.addColorStop(.55, 'rgba(255,214,160,0)'); v.addColorStop(1, 'rgba(24,10,20,.42)'); x.fillStyle = v; x.fillRect(0, 0, 2048, 1184);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
function outline(grow = 0) { // rounded rectangle matching the engine's cage
  const p = []; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 10; i++) { const a = (a0 + i / 10) * Math.PI / 2; p.push([sx * (HX - CORNER) + Math.cos(a) * (CORNER + grow), sz * (HZ - CORNER) + Math.sin(a) * (CORNER + grow)]); }
  p.push(p[0]); return p;
}

export class View {
  constructor(canvas) {
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    const s = this.s = new T.Scene(); s.background = new T.Color(0x18313f); s.fog = new T.Fog(0x4a6270, 70, 175);
    this.cam = new T.PerspectiveCamera(36, 1, 1, 260); this.look = new T.Vector3(); this.pos = new T.Vector3(0, 19, 27); this.shake = 0;
    s.add(new T.HemisphereLight(0xbfe3f2, 0x7a4a3a, 1.7));
    const sun = new T.DirectionalLight(0xffd9a8, 2.6); sun.position.set(-16, 34, 20); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -31, right: 31, top: 24, bottom: -24, near: 5, far: 80 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; s.add(sun);
    this.buildSky(); this.buildRoof(); this.buildCity(); this.buildActors(); this.parts = [];
    this.pool = new T.InstancedMesh(geo.b, new T.MeshBasicMaterial(), 400); this.pool.frustumCulled = false; this.pool.count = 0; s.add(this.pool);
    this.size();
  }
  size() { const w = innerWidth, h = innerHeight; this.r.toneMapping = T.NoToneMapping; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, w < 900 ? 1.6 : 2)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w / h < 1 ? 58 : w / h < 1.5 ? 42 : 35; this.cam.updateProjectionMatrix(); }

  buildRoof() {
    const s = this.s, pts = outline();
    const shape = new T.Shape(); pts.forEach((p, i) => i ? shape.lineTo(p[0], -p[1]) : shape.moveTo(p[0], -p[1]));
    const g = new T.ShapeGeometry(shape), uv = g.attributes.uv, ps = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (ps.getX(i) + HX) / L, (ps.getY(i) + HZ) / W);
    const f = new T.Mesh(g, new T.MeshLambertMaterial({ map: court() })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; s.add(f);
    const roof = new T.Mesh(geo.b, mat(0x3b4a55)); roof.scale.set(76, 30, 50); roof.position.set(0, -15.06, 0); roof.receiveShadow = true; s.add(roof);
    // live rail: two tubes and posts, with a gap where each goal sits
    this.rail = glow(0xff7b4a); const post = mat(0x27323b), inGap = p => Math.abs(p[1]) < GOAL_W + .3 && Math.abs(p[0]) > HX - 1, out = outline(.2);
    const seg = (a, b, y, r, m) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < .01) return; const o = new T.Mesh(geo.b, m); o.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2); o.scale.set(d + .04, r, r); o.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); s.add(o); };
    const walk = []; for (let i = 0; i < out.length - 1; i++) { const a = out[i], b = out[i + 1]; if (Math.abs(a[0] - b[0]) < .01 && Math.abs(a[0]) > HX - .5) { const z = Math.sign(a[1]) * (GOAL_W + .25); walk.push([a, [a[0], z]], [[a[0], -z], b]); } else walk.push([a, b]); }
    for (const [a, b] of walk) { seg(a, b, .45, .5, post); seg(a, b, .95, .12, this.rail); if (a[1] < 1 || b[1] < 1) seg(a, b, 1.7, .08, this.rail); const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (!inGap([x, z]) && z < 8) { const o = add(s, 'c', post, x, .95, z, .09, 1.9, .09); o.castShadow = false; } } }
    // goals
    this.nets = []; this.sag = [0, 0];
    for (const d of [-1, 1]) {
      const g = new T.Group(), m = mat(0xf3e6cb); g.position.x = d * HX; s.add(g);
      for (const z of [-1, 1]) add(g, 'c', m, 0, GOAL_H / 2, z * GOAL_W, .13, GOAL_H, .13); add(g, 'c', m, 0, GOAL_H, 0, .13, GOAL_W * 2, .13, [Math.PI / 2, 0, 0]);
      const P = []; const N = 9, push = (a, b) => P.push(...a, ...b);
      for (let i = 0; i <= N; i++) { const z = -GOAL_W + i / N * GOAL_W * 2; push([d * NET, 0, z], [d * NET * .7, GOAL_H, z]); push([d * NET * .7, GOAL_H, z], [0, GOAL_H, z]); }
      for (let i = 0; i <= 5; i++) { const y = i / 5 * GOAL_H, x = d * NET * (1 - .3 * i / 5); push([x, y, -GOAL_W], [x, y, GOAL_W]); for (const z of [-1, 1]) push([0, y, z * GOAL_W], [x, y, z * GOAL_W]); }
      const n = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(P, 3)), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5 })); g.add(n); this.nets.push(n);
      add(g, 'b', d < 0 ? COLORS[0] : COLORS[1], d * NET / 2, .03, 0, NET, .05, GOAL_W * 2);
    }
  }
  buildSky() {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    for (const [u, k] of [[0, '#0b1c2c'], [.4, '#17384a'], [.62, '#3f6473'], [.76, '#c98a62'], [.84, '#f0b06a'], [1, '#6b5a52']]) g.addColorStop(u, k); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const dome = new T.Mesh(new T.SphereGeometry(190, 24, 16), new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false, depthWrite: false })); dome.position.y = -20; this.s.add(dome);
    const moon = new T.Mesh(new T.CircleGeometry(6, 40), new T.MeshBasicMaterial({ color: 0xfff1d0, fog: false })); moon.position.set(52, 52, -120); this.s.add(moon, halo(52, 52, -121, 46, 0xffdca0, .5));
    const P = []; for (let i = 0; i < 160; i++) { const a = Math.random() * 6.3, e = .35 + Math.random() * 1.1; P.push(Math.cos(a) * Math.cos(e) * 180, Math.sin(e) * 180 - 20, Math.sin(a) * Math.cos(e) * 180); }
    this.s.add(new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(P, 3)), new T.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: .6, fog: false })));
    // neon sign on its own frame behind the bleachers
    const n = document.createElement('canvas'); n.width = 1024; n.height = 256; const q = n.getContext('2d'); q.font = '900 170px Impact, "Arial Black", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round';
    for (const [w, k, b] of [[16, '#ff7b4a', 46], [9, '#ffb48f', 18], [4, '#fff6ea', 0]]) { q.lineWidth = w; q.strokeStyle = k; q.shadowColor = '#ff6a35'; q.shadowBlur = b; q.strokeText('RUCKUS', 512, 134); }
    const nt = new T.CanvasTexture(n); nt.colorSpace = T.SRGBColorSpace; this.neon = new T.Mesh(new T.PlaneGeometry(20, 5), new T.MeshBasicMaterial({ map: nt, transparent: true, depthWrite: false, fog: false })); this.neon.position.set(-3, 10.4, -HZ - 9); this.s.add(this.neon, halo(-3, 10.4, -HZ - 9.4, 24, 0xff6a35, .28));
    for (const d of [-7, 7]) add(this.s, 'c', 0x1b252d, d - 3, 4.5, -HZ - 9.6, .14, 9, .14); add(this.s, 'b', 0x1b252d, -3, 8, -HZ - 9.6, 18, .16, .16);
  }
  buildCity() {
    const s = this.s, rnd = i => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
    const box = new T.InstancedMesh(geo.b, new T.MeshLambertMaterial(), 90), win = new T.InstancedMesh(geo.b, new T.MeshBasicMaterial({ fog: true }), 900), m = new T.Matrix4(), c = new T.Color(); let w = 0;
    for (let i = 0; i < 90; i++) {
      const row = i % 3, x = -110 + (i / 3 | 0) * 7.6 + rnd(i) * 3, z = -38 - row * 16 - rnd(i + 9) * 6, h = 16 + rnd(i + 3) * (18 + row * 14), wd = 6 + rnd(i + 5) * 4, y = -22;
      m.makeScale(wd, h, 7).setPosition(x, y + h / 2, z); box.setMatrixAt(i, m); box.setColorAt(i, c.setHSL(.55 + rnd(i) * .05, .3, .17 + row * .07));
      for (let k = 0; k < 10; k++) { m.makeScale(.7, .95, .1).setPosition(x - wd / 2 + 1 + Math.floor(rnd(i * 31 + k) * (wd - 1.5) / 1.4) * 1.4, y + h - 1.6 - Math.floor(rnd(i * 17 + k) * 7) * 2, z + 3.55); win.setMatrixAt(w, m); win.setColorAt(w++, c.set(rnd(k + i) > .35 ? 0xffd48a : 0x7fb0bf)); }
    }
    s.add(box, win);
    for (const [x, z] of [[-29, -19.5], [21, -20.5]]) { const g = new T.Group(); g.position.set(x, 0, z); s.add(g); for (const a of [-1, 1]) for (const b of [-1, 1]) add(g, 'c', 0x27323b, a * 1.4, 1.5, b * 1.4, .12, 3, .12); add(g, 'c', 0x8a5a3c, 0, 4.6, 0, 2.3, 3.4, 2.3); add(g, 'k', 0x4a3428, 0, 7, 0, 2.6, 1.5, 2.6); for (const y of [3.6, 5.6]) add(g, 'c', 0x27323b, 0, y, 0, 2.34, .12, 2.34); }
    // the crowd: neighbours lined up on bleachers along the far rail
    for (let k = 0; k < 3; k++) { const o = new T.Mesh(geo.b, mat(0x4d3b33)); o.scale.set(36, .8 + k * .8, 1.4); o.position.set(-3, .4 + k * .4, -HZ - 2.2 - k * 1.4); s.add(o); }
    const many = (g, n) => { const m = new T.InstancedMesh(g, mat(0xffffff, {}), n); m.frustumCulled = false; s.add(m); return m; }, lo = new T.SphereGeometry(1, 10, 8), cone = new T.ConeGeometry(1, 1, 6);
    this.crowd = many(lo, 150); this.ears = many(cone, 150); this.seats = [];
    for (let i = 0; i < 75; i++) { const k = i % 3, pig = rnd(i * 7) > .5; this.seats.push([-20 + (i / 3 | 0) * 1.42 + rnd(i) * .5, 1.2 + k * .8, -HZ - 2.2 - k * 1.4, rnd(i * 3) * 6, pig]);
      this.crowd.setColorAt(i * 2, c.set(pig ? [0x59b7e8, 0x3f8fbd, 0xe9e5da][rnd(i + 40) * 3 | 0] : [0xf2ae2e, 0xd98a1f, 0xe9e5da][rnd(i + 40) * 3 | 0])); this.crowd.setColorAt(i * 2 + 1, c.set(pig ? 0x5b6780 : 0x8b8f98)); for (const q of [0, 1]) this.ears.setColorAt(i * 2 + q, c.set(pig ? 0xf08a3c : 0x2c2f38)); }
    this.cheer = 0;
    const L1 = [], bulbs = []; for (const z of [-HZ - .5]) for (let i = 0; i < 60; i++) { const u = i / 59, x = -HX + u * L, y = 5.2 + Math.abs(Math.sin(u * Math.PI * 5)) * -1.1; L1.push(new T.Vector3(x, y, z)); if (i % 2) bulbs.push([x, y - .15, z]); }
    s.add(new T.Line(new T.BufferGeometry().setFromPoints(L1), new T.LineBasicMaterial({ color: 0x1a2229 }))); const bm = new T.InstancedMesh(geo.s, new T.MeshBasicMaterial({ color: 0xffe2a6 }), bulbs.length); bulbs.forEach((b, i) => { bm.setMatrixAt(i, m.makeScale(.14, .14, .14).setPosition(...b)); if (i % 2) s.add(halo(...b, 1.9, 0xffc46b, .55)); }); s.add(bm);
    for (let i = 0; i < 6; i++) add(s, 'c', 0x27323b, -HX + i * L / 5, 2.6, -HZ - .5, .07, 5.2, .07);
  }
  buildActors() {
    const s = this.s; this.act = [];
    for (let i = 0; i < 10; i++) { const tm = i / 5 | 0, k = i % 5, num = [10, 7, 9, 4][k], a = k === 4 ? vending(tm) : tm ? pigeon(k === 0, num) : raccoon(k === 0, num); bake(a.g); a.tilt = new T.Group(); a.root = new T.Group(); a.tilt.add(a.g); a.root.add(a.tilt); a.k = k === 4 ? 1 : k === 0 ? 1.18 : 1; a.g.scale.setScalar(a.k); a.run = i; s.add(a.root);
      a.spot = new T.Mesh(this.blob ||= new T.PlaneGeometry(2.1, 2.1), this.blobM ||= new T.MeshBasicMaterial({ map: softDot, color: 0x1a0805, transparent: true, opacity: .55, depthWrite: false })); a.spot.rotation.x = -Math.PI / 2; a.spot.position.y = .03; a.root.add(a.spot);
      a.stars = pivot(a.root, 0, 2.2, 0); for (let n = 0; n < 3; n++) add(a.stars, 's', glow(0xffe27a), Math.cos(n * 2.1) * .55, 0, Math.sin(n * 2.1) * .55, .1); this.act.push(a); }
    this.ball = new T.Group(); add(this.ball, 's', 0xfffaf0, 0, 0, 0, .36); for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) add(this.ball, 's', 0x22262f, x * .28, y * .28, z * .28, .14); bake(this.ball); s.add(this.ball);
    const ring = (a, b, c) => { const m = new T.Mesh(new T.RingGeometry(a, b, 36), new T.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; s.add(m); return m; };
    this.rings = [ring(.75, .95, COLORS[0]), ring(.75, .95, COLORS[1])]; this.catchRing = ring(.92, 1, 0xffffff); this.spotRing = ring(.3, .42, 0xffffff);
    this.charge = new T.Group(); this.chBg = new T.Mesh(geo.b, glow(0x1a1f26)); this.chBg.scale.set(1.7, .24, .02); this.chFg = new T.Mesh(geo.b, glow(0xffffff)); this.charge.add(this.chBg, this.chFg); s.add(this.charge);
    const RG = new T.BufferGeometry(), RN = 30; RG.setAttribute('position', new T.BufferAttribute(new Float32Array(RN * 6), 3)); RG.setAttribute('color', new T.BufferAttribute(new Float32Array(RN * 8), 4)); const ix = []; for (let i = 0; i < RN - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); RG.setIndex(ix);
    this.ribbon = new T.Mesh(RG, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide })); this.ribbon.frustumCulled = false; s.add(this.ribbon); this.ballGlow = halo(0, 0, 0, 3, 0xffffff, .8); s.add(this.ballGlow);
    this.bolt = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(180), 3)), new T.LineBasicMaterial({ color: 0xfff3c4 })); this.bolt.frustumCulled = false; this.bolt.visible = false; s.add(this.bolt); this.hist = [];
    this.props = [];
  }
  propMesh(k) {
    const g = new T.Group();
    if (k === 'lid') { add(g, 'c', 0xb9c2c9, 0, .5, 0, .75, .1, .75); add(g, 's', 0x7d8890, 0, .58, 0, .22, .12, .22); }
    if (k === 'puddle') { const m = new T.Mesh(geo.c, new T.MeshBasicMaterial({ color: 0x9fe0ea, transparent: true, opacity: .6 })); m.scale.set(1.15, .03, 1.15); m.position.y = .04; g.add(m); add(g, 'k', 0xffe14d, 0, .45, 0, .28, .9, .28); }
    if (k === 'alarm') { add(g, 'c', 0xe05a47, 0, .6, 0, .5, .3, .5, [Math.PI / 2, 0, 0]); add(g, 'c', 0xf4efe2, 0, .6, 0, .4, .34, .4, [Math.PI / 2, 0, 0]); for (const a of [-1, 1]) add(g, 's', 0xf5c542, a * .32, 1.1, 0, .2); }
    this.s.add(g); return g;
  }
  burst(x, y, z, c, n, sp, up = 5, size = .16) { for (let i = 0; i < n && this.parts.length < 400; i++) { const a = Math.random() * 7, v = sp * (.3 + Math.random()); this.parts.push({ x, y, z, vx: Math.cos(a) * v, vy: up * Math.random() + 1, vz: Math.sin(a) * v, t: .4 + Math.random() * .6, c: new T.Color(Array.isArray(c) ? c[i % c.length] : c), s: size * (.6 + Math.random()) }); } }
  jolt(v) { if (!this.calm) this.shake = Math.max(this.shake, v); }
  onEvent(e, M) {
    const p = e.p, b = M.ball;
    if (e.type === 'bighit') { this.burst(e.v.x, 1.2, e.v.z, [0xffffff, 0xffe27a], 14, 7); this.jolt(.35); }
    if (e.type === 'shot' && e.trick) this.burst(p.x, .2, p.z, 0xe0b9a4, 10, 4, 2);
    if (e.type === 'tackle') { this.burst(e.v.x, .3, e.v.z, 0xe0b9a4, 10, 5, 3); this.jolt(.15); }
    if (e.type === 'zap') { this.burst(p.x, 1, p.z, [0xff7b4a, 0xffe27a, 0xffffff], 26, 8, 8); this.jolt(.4); this.flash = 1; }
    if (e.type === 'shot') { this.burst(b.x, .5, b.z, e.perfect ? 0x8dffb0 : 0xffffff, 6 + e.power * 14, 5); if (e.power > .7) this.jolt(.2); }
    if (e.type === 'super') { this.burst(b.x, 1.6, b.z, [0xffffff, COLORS[p.team]], 50, 12, 9, .22); this.jolt(.7); }
    if (e.type === 'save' || e.type === 'swat' || e.type === 'beaten' || e.type === 'blown') { this.burst(b.x, b.y, b.z, 0xffffff, 14, 6); this.jolt(e.type === 'blown' ? .6 : .2); }
    if (e.type === 'boom') { this.burst(e.x, .8, e.z, [0xff7b4a, 0xffe27a, 0xf4efe2], 60, 13, 9, .28); this.jolt(.6); }
    if (e.type === 'goal') { this.burst(b.x, 2, b.z, [COLORS[e.team], 0xffffff, 0xffe27a], 120, 14, 14, .24); this.confetti = 2.2; this.confC = [COLORS[e.team], 0xfff6e4, 0xffe27a]; this.cheer = 1; this.jolt(.5); }
    if (e.type === 'slip') this.burst(p.x, .2, p.z, 0x9fe0ea, 12, 5);
  }
  render(M, dt, menu) {
    const t = performance.now() / 1000, b = M.ball, wdt = dt * M.timeScale;
    for (const p of M.players) this.pose(this.act[p.id], p, M, wdt, t);
    this.ball.position.set(b.x, b.y, b.z); this.ball.rotation.z -= b.vx * wdt * 1.6; this.ball.rotation.x += b.vz * wdt * 1.6;
    // trail
    if (wdt > 0 || !this.hist.length) this.hist.unshift([b.x, b.y, b.z, b.owner ? 0 : b.trail]); this.hist.length = Math.min(this.hist.length, 30);
    const lvl = b.owner ? 0 : b.pass && b.pass.perfect ? 3 : b.trail, tc = new T.Color([0xffffff, 0xffffff, 0xffb35c, 0x6dff9c, COLORS[b.shot ? b.shot.team : 0]][lvl]), rp = this.ribbon.geometry.attributes.position, rc = this.ribbon.geometry.attributes.color, side = new T.Vector3(), eye = new T.Vector3();
    for (let i = 0; i < 30; i++) { const h = this.hist[Math.min(i, this.hist.length - 1)], g = this.hist[Math.min(i + 1, this.hist.length - 1)], f = 1 - i / 29, on = lvl && h[3] && i < this.hist.length - 1 && Math.hypot(h[0] - g[0], h[2] - g[2]) < 3, w = [0, .16, .3, .34, .75][lvl] * f; side.set(h[0] - g[0], h[1] - g[1], h[2] - g[2]); eye.set(h[0], h[1], h[2]).sub(this.cam.position); side.cross(eye); if (side.lengthSq() < 1e-6) side.set(0, 1, 0); side.setLength(w);
      for (const q of [0, 1]) { rp.setXYZ(i * 2 + q, h[0] + side.x * (q ? 1 : -1), h[1] + side.y * (q ? 1 : -1), h[2] + side.z * (q ? 1 : -1)); rc.setXYZW(i * 2 + q, tc.r, tc.g, tc.b, on ? f * [0, .35, .7, .85, .95][lvl] : 0); } }
    rp.needsUpdate = rc.needsUpdate = true; this.ribbon.visible = lvl > 0; this.ballGlow.visible = lvl > 1; this.ballGlow.position.copy(this.ball.position); this.ballGlow.material.color.copy(tc); this.ballGlow.scale.setScalar(lvl === 4 ? 5 : 2.6);
    // lightning between the rail and anyone it is holding
    const sh = M.players.filter(p => p.state === 'shock').slice(0, 3), bp = this.bolt.geometry.attributes.position; this.bolt.visible = sh.length > 0; let bi = 0;
    for (const p of sh) for (let j = 0; j < 3; j++) { let u = [p.x + p.wallN[0] * .9, .95 + (j % 2) * .7, p.z + p.wallN[1] * .9]; u[0] += p.wallN[1] * (j - 1) * 1.3; u[2] += p.wallN[0] * (j - 1) * 1.3; for (let k = 1; k <= 6 && bi < 58; k++) { const f = k / 6, v = [u[0] + (p.x - u[0]) * f + (Math.random() - .5) * .4, u[1] + (1.1 - u[1]) * f + (Math.random() - .5) * .5, u[2] + (p.z - u[2]) * f + (Math.random() - .5) * .4]; bp.setXYZ(bi++, ...u); bp.setXYZ(bi++, ...v); u = v; } }
    this.bolt.geometry.setDrawRange(0, bi); bp.needsUpdate = true;
    // the net the ball is in bulges with it
    this.nets.forEach((n, i) => { const d = i ? 1 : -1, hit = Math.sign(b.x) === d && Math.abs(b.x) > HX ? 1 : 0; this.sag[i] += (hit * .55 - this.sag[i]) * Math.min(1, dt * 9); n.scale.x = 1 + this.sag[i] * (1 + Math.sin(t * 22) * .18 * hit); });
    this.neon.material.opacity = Math.sin(t * 1.7) > .985 ? .45 : .94 + Math.sin(t * 31) * .03;
    // rings, charge bar, landing spot
    for (const tm of [0, 1]) { const p = M.players[M.active[tm]], r = this.rings[tm]; r.visible = !menu && M.humans[tm]; r.position.set(p.x, .05, p.z); }
    const ps = b.pass, show = ps && !b.owner && M.humans[ps.to.team] && !menu; this.catchRing.visible = !!show;
    if (show) { const d = Math.hypot(ps.to.x - b.x, ps.to.z - b.z), eta = d / (Math.hypot(b.vx, b.vz) + .1); this.catchRing.position.set(ps.to.x, .06, ps.to.z); this.catchRing.scale.setScalar(1 + Math.min(3, eta * 4.5)); this.catchRing.material.color.set(eta < .28 ? 0x7dffa6 : 0xffffff); }
    this.spotRing.visible = !b.owner && b.y > 1.2; this.spotRing.position.set(b.x, .06, b.z);
    const c = M.players.find(p => p.charge >= 0 && M.isHuman(p)); this.charge.visible = !!c;
    if (c) { const v = Math.min(1, c.charge); this.charge.position.set(c.x, 3, c.z); this.charge.quaternion.copy(this.cam.quaternion); this.chFg.scale.set(1.6 * v + .01, .16, .03); this.chFg.position.set(-.8 + .8 * v, 0, .02); this.chFg.material.color.set(c.charge > 1 && c.captain ? 0x7dffa6 : v > .75 ? 0xffb35c : 0xffffff); }
    // props
    while (this.props.length && this.props.length > M.props.length) this.s.remove(this.props.pop().g);
    M.props.forEach((q, i) => { let o = this.props[i]; if (!o || o.q !== q) { if (o) this.s.remove(o.g); o = this.props[i] = { q, g: this.propMesh(q.kind) }; } o.g.position.set(q.x, q.kind === 'alarm' ? Math.abs(Math.sin(q.T * 9)) * .6 : 0, q.z); if (q.kind !== 'puddle') o.g.rotation.y += wdt * 12; });
    // particles, with confetti drifting down after a goal
    if (this.confetti > 0 && !this.calm) { this.confetti -= dt; const s = Math.sign(b.x) || 1; for (let i = 0; i < 2 && this.parts.length < 400; i++) this.parts.push({ x: s * (8 + Math.random() * 18), y: 9 + Math.random() * 3, z: (Math.random() - .5) * 24, vx: Math.random() - .5, vy: 0, vz: Math.random() - .5, t: 2.4, slow: 1, c: new T.Color(this.confC[i + (Math.random() * 2 | 0)]), s: .17 }); }
    const m = new T.Matrix4(); this.parts = this.parts.filter(p => (p.t -= wdt) > 0);
    this.parts.forEach((p, i) => { p.vy = p.slow ? -3.2 : p.vy - 18 * wdt; p.x += p.vx * wdt; p.y = Math.max(.08, p.y + p.vy * wdt); p.z += p.vz * wdt; const s = p.s * Math.min(1, p.t * 3); this.pool.setMatrixAt(i, m.makeRotationY(p.t * 9).scale(new T.Vector3(s, s, s)).setPosition(p.x, p.y, p.z)); this.pool.setColorAt(i, p.c); });
    this.pool.count = this.parts.length; this.pool.instanceMatrix.needsUpdate = true; if (this.pool.instanceColor) this.pool.instanceColor.needsUpdate = true;
    this.flash = Math.max(0, (this.flash || 0) - dt * 3); this.rail.color.set(0xff7b4a).lerp(new T.Color(0xffffff), this.flash * (Math.random() * .6 + .4)).multiplyScalar(.85 + Math.sin(t * 3) * .08);
    this.cheer = Math.max(0, this.cheer - dt * .3);
    const sv = new T.Vector3(); this.seats.forEach(([x, y, z, o, pig], i) => { const h = this.calm ? 0 : Math.abs(Math.sin(t * (3 + this.cheer * 6) + o)) * (.08 + this.cheer * .7); this.crowd.setMatrixAt(i * 2, m.makeScale(.42, .5, .36).setPosition(x, y + h, z)); this.crowd.setMatrixAt(i * 2 + 1, m.makeScale(.32, .3, .32).setPosition(x, y + .68 + h, z));
      if (pig) { this.ears.setMatrixAt(i * 2, m.makeRotationX(Math.PI / 2).scale(sv.set(.09, .28, .09)).setPosition(x, y + .66 + h, z + .4)); this.ears.setMatrixAt(i * 2 + 1, m.makeScale(0, 0, 0)); } else for (const q of [0, 1]) this.ears.setMatrixAt(i * 2 + q, m.makeScale(.12, .24, .1).setPosition(x + (q - .5) * .4, y + .98 + h, z)); }); this.ears.instanceMatrix.needsUpdate = true; this.crowd.instanceMatrix.needsUpdate = true;
    this.camera(M, dt, menu, t); this.r.render(this.s, this.cam);
  }
  goalYaw(p) { return p.team ? Math.PI : 0; }
  pose(a, p, M, dt, t) {
    const v = Math.hypot(p.vx, p.vz); a.run += v * dt * 1.9; a.root.position.set(p.x, 0, p.z); a.root.rotation.y = -p.face;
    let rz = 0, rx = 0, y = 0, sw = Math.sin(a.run) * Math.min(1, v / 5), arm = sw, kick = 0;
    const cheer = M.phase === 'goal' && p.team === M.scoredBy || M.phase === 'end' && M.score[p.team] > M.score[1 - p.team];
    if (p.state === 'run') { rz = -Math.min(.28, v * .025); y = Math.abs(Math.cos(a.run)) * .09 * Math.min(1, v / 5); if (p.charge >= 0) { kick = -1.1 * Math.min(1, p.charge); rz = .12; } if (cheer) { y = Math.abs(Math.sin(t * 7 + p.id)) * .7; arm = 2.6; } }
    if (p.state === 'slide') { rz = 1.05; y = .1; kick = .9; }
    if (p.state === 'hit') { rz = -.75; y = .15; arm = 1.7; }
    if (p.state === 'down') { rz = 1.5 * Math.min(1, p.T * 4); y = .25 + Math.min(1, v / 14) * .7; arm = 2; if (v > 5) rx = t * 9; }
    if (p.kickT > 0) { kick = 1.7 * Math.sin(p.kickT / .28 * Math.PI); arm = 1.6; }
    if (p.state === 'deke') { if (p.move === 'spin') { a.root.rotation.y = -p.face + (1 - p.T / .42) * Math.PI * 2; arm = 1.6; } else { y = Math.sin((1 - p.T / .36) * Math.PI) * .95; rx = Math.sin(p.face - Math.atan2(p.vz, p.vx)) * -.35; arm = 2; sw = .8; } }
    if (p.state === 'shock') { rz = .35; y = .35; arm = 2.4; a.root.position.x += (Math.random() - .5) * .16; a.root.position.z += (Math.random() - .5) * .16; if (Math.random() < .35) this.burst(p.x, .6 + Math.random() * 1.4, p.z, [0xff7b4a, 0xffe27a, 0xffffff], 2, 4, 4, .12); this.flash = Math.max(this.flash || 0, .7); }
    if (p.state === 'volley') {
      const u = 1 - p.T / .5, up = Math.sin(Math.min(1, u * 1.15) * Math.PI); y = up * (p.trick === 'overhead' ? 1.5 : 1.05); arm = 2.4;
      if (p.trick === 'overhead') { a.root.rotation.y = this.goalYaw(p) + Math.PI; rz = (1 - (1 - u) ** 1.7) * Math.PI * 2; y = up * .9 + (1 - Math.cos(rz)) * .95; kick = 1.9 * up; }
      else if (p.trick === 'header') { rz = u < .3 ? .5 : -.7 * up; arm = -1; }
      else { rx = -up * 1.25; y = up * 1.25; kick = 1.9 * up; sw = -.9 * up; a.root.rotation.y = -p.face - up * .7; }
    }
    if (p.state === 'wind') { const u = M.meter ? M.meter.t : 0; y = Math.min(1.9, u * 4); a.root.rotation.y = -p.face + (u < .5 ? u * 12.566 : 0); rz = .35; kick = -1.3; arm = 2.2; }
    if (p.state === 'dive') { rx = Math.sign(p.vz) * (p.team ? -1 : 1) * 1.15; y = .35; arm = 2.6; }
    if (p.state === 'daze') { rz = .5 + Math.sin(t * 8) * .12; }
    const k = 1 - Math.exp(-dt * 18), air = p.state === 'volley'; if (air) a.tilt.rotation.z = rz; else { if (a.tilt.rotation.z > 3.2) a.tilt.rotation.z -= Math.PI * 2; a.tilt.rotation.z += (rz - a.tilt.rotation.z) * k; } if (p.state === 'down' && v > 5) a.tilt.rotation.x = rx; else a.tilt.rotation.x += (rx - a.tilt.rotation.x) * k; a.tilt.position.y += (y - a.tilt.position.y) * (air ? 1 : k);
    if (dt > 0 && (p.state === 'slide' || (p.turbo && v > 8 && p.state === 'run')) && Math.random() < dt * (p.state === 'slide' ? 45 : 14)) this.parts.push({ x: p.x - p.vx * .05, y: .15, z: p.z - p.vz * .05, vx: (Math.random() - .5) * 2, vy: 1 + Math.random() * 1.5, vz: (Math.random() - .5) * 2, t: .35 + Math.random() * .2, c: this.dust ||= new T.Color(0xd9a58c), s: .16 + Math.random() * .16 });
    a.spot.scale.setScalar(Math.max(.4, 1 - a.tilt.position.y * .3) * (p.keeper ? 1.25 : 1));
    a.legs[0].rotation.z = sw * .95; a.legs[1].rotation.z = -sw * .95 + kick; a.arms[0].rotation.z = arm > 1.5 ? arm : -sw * .8; a.arms[1].rotation.z = arm > 1.5 ? arm : sw * .8;
    if (a.tail) a.tail.rotation.y = Math.sin(t * 4 + p.id) * .3; a.stars.visible = p.state === 'down' || p.state === 'shock' || p.state === 'daze'; a.stars.rotation.y = t * 5; a.stars.position.y = p.keeper ? 2.9 : 1.6;
    a.g.scale.setScalar(a.k * (p.buff > 0 ? 1.12 + Math.sin(t * 20) * .03 : 1));
  }
  camera(M, dt, menu, t) {
    const b = M.ball, tall = this.cam.aspect < 1, P = new T.Vector3(), K = new T.Vector3();
    if (menu) { const a = this.calm ? .3 : Math.sin(t * .12) * .5; P.set(Math.sin(a) * 34, 13, Math.cos(a) * 32); K.set(0, 1.5, -2); }
    else {
      const lim = tall ? 20 : 13, x = Math.max(-lim, Math.min(lim, b.x * .86)); P.set(x, tall ? 25 : 18.5, b.z * .28 + (tall ? 25 : 25.5)); K.set(x * 1.02, .5, b.z * .34 - 1.2);
      if (M.meter) { const p = M.meter.p, d = M.dir(p.team); P.set(p.x - d * 8, 4.6, p.z + 7); K.set(p.x + d * 4, 2, p.z * .7); }
      else if (b.shot && b.shot.super && M.phase === 'play') { P.set(b.x - Math.sign(b.vx) * 9, 5.5, b.z + 9); K.set(b.x + Math.sign(b.vx) * 5, 1.4, b.z); }
      else if (M.phase === 'goal') { const s = Math.sign(b.x); P.set(s * 15, 7, 13); K.set(s * 23, 1.6, 0); }
    }
    const k = 1 - Math.exp(-dt * (M.meter || M.phase === 'goal' ? 4.5 : 5)); this.pos.lerp(P, k); this.look.lerp(K, k); this.shake *= Math.exp(-dt * 7);
    const j = () => (Math.random() - .5) * this.shake; this.cam.position.set(this.pos.x + j(), this.pos.y + j(), this.pos.z); this.cam.lookAt(this.look);
  }
}
