// Shared drawing parts: materials, primitive shapes, and the merger that turns many shapes into one draw call.
import * as T from '../../apartment/vendor/three/three.module.min.js';
export { T };
export const COLORS = [0xf2ae2e, 0x59b7e8];
const ramp = (() => { const t = new T.DataTexture(new Uint8Array([112, 112, 112, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
const cache = {};
export const mat = c => cache[c] ||= new T.MeshToonMaterial({ color: c, gradientMap: ramp });
export const toon = o => new T.MeshToonMaterial({ gradientMap: ramp, ...o });
export const glow = (c, o = 1) => new T.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
const ball = [new T.SphereGeometry(1, 9, 7), new T.SphereGeometry(1, 12, 9), new T.SphereGeometry(1, 18, 12)];
export const geo = { s: ball[2], b: new T.BoxGeometry(1, 1, 1), c: new T.CylinderGeometry(1, 1, 1, 14), k: new T.ConeGeometry(1, 1, 12), t: new T.TorusGeometry(1, .28, 7, 18) };
export function add(g, kind, m, x, y, z, sx, sy = sx, sz = sx, rot) {
  const big = Math.max(sx, sy, sz), o = new T.Mesh(kind === 's' ? ball[big < .13 ? 0 : big < .32 ? 1 : 2] : geo[kind], m.isMaterial ? m : mat(m));
  o.position.set(x, y, z); o.scale.set(sx, sy, sz); if (rot) o.rotation.set(...rot); o.castShadow = true; o.userData.kind = kind; g.add(o); return o;
}
export const pivot = (g, x, y, z, bone) => { const p = bone ? new T.Bone() : new T.Group(); p.position.set(x, y, z); g.add(p); return p; };

// Characters: toon shading with a cool rim light, plus an ink outline drawn as a slightly larger back-facing shell.
export const skin = toon({ vertexColors: true });
skin.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.); outgoingLight += vec3(.42, .62, .8) * smoothstep(.35, .6, rim) * .55;\n#include <opaque_fragment>'); };
export const paint = toon({ vertexColors: true });
export const ink = new T.MeshBasicMaterial({ color: 0x10181f, side: T.BackSide });
ink.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec3 grow;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + grow * .034;'); };

// Pulls every shape made with add() out of root and returns them as one geometry. With bones, each shape follows its nearest one.
export function gather(root, bones, pick = () => true) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), list = [];
  root.traverse(o => { if (o.isMesh && o.userData.kind && !o.userData.keep && pick(o)) list.push(o); });
  const P = [], N = [], C = [], W = [], X = [], B = [], v = new T.Vector3(), nm = new T.Matrix3(), mx = new T.Matrix4();
  for (const o of list) {
    mx.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(mx); const q = o.geometry, ps = q.attributes.position, ns = q.attributes.normal, c = o.material.color, lit = o.material.isMeshBasicMaterial ? 1.7 : 1, kind = o.userData.kind, base = P.length / 3;
    let bone = 0; if (bones) for (let a = o.parent; a; a = a.parent) { const i = bones.indexOf(a); if (i >= 0) { bone = i; break; } }
    for (let i = 0; i < ps.count; i++) {
      v.fromBufferAttribute(ps, i).applyMatrix4(mx); P.push(v.x, v.y, v.z); v.fromBufferAttribute(ns, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(c.r * lit, c.g * lit, c.b * lit);
      if (kind === 'b' || kind === 'c' || kind === 'k') { v.fromBufferAttribute(ps, i); if (kind === 'b') v.set(Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)); else { const h = Math.hypot(v.x, v.z) || 1; v.set(v.x / h, Math.sign(v.y), v.z / h); } v.applyMatrix3(nm).normalize(); }
      W.push(v.x, v.y, v.z); B.push(bone, 0, 0, 0);
    }
    for (let i = 0; i < q.index.count; i++) X.push(q.index.getX(i) + base);
    o.parent.remove(o);
  }
  const G = new T.BufferGeometry(); for (const [n, a] of [['position', P], ['normal', N], ['color', C], ['grow', W]]) G.setAttribute(n, new T.Float32BufferAttribute(a, 3)); G.setIndex(X);
  if (bones) { G.setAttribute('skinIndex', new T.Uint16BufferAttribute(B, 4)); G.setAttribute('skinWeight', new T.Float32BufferAttribute(B.map((_, i) => i % 4 ? 0 : 1), 4)); }
  return G;
}
// One jointed mesh plus its outline, however many shapes went in.
export function rig(g) {
  const bones = []; g.traverse(o => { if (o.isBone) bones.push(o); }); const G = gather(g, bones), sk = new T.Skeleton(bones);
  for (const m of [skin, ink]) { const o = new T.SkinnedMesh(G, m); o.frustumCulled = false; o.castShadow = m === skin; g.add(o); o.updateMatrixWorld(true); o.bind(sk); }
}
export function solid(g) { const G = gather(g), a = new T.Mesh(G, skin); a.castShadow = true; g.add(a, new T.Mesh(G, ink)); return g; }
export const softDot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
export const halo = (x, y, z, size, color, o = 1) => { const m = new T.Sprite(new T.SpriteMaterial({ map: softDot, color, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.position.set(x, y, z); m.scale.setScalar(size); return m; };
