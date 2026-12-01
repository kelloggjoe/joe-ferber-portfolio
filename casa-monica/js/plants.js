// Plants: Washington fan palms, Christmas palms, agaves, lady palms,
// cordylines, shrubs and live oaks. All return a THREE.Group with merged meshes.
import * as THREE from 'three';
import { Parts, std, texMat, colorMat, mat4 } from './common.js?v=aa159ba58d';
import * as T from './textures.js?v=96cba8dc51';

const UP = new THREE.Vector3(0, 1, 0);

function leafMat(key, map, rough = 0.7, color = 0xffffff) {
  return texMat('leaf' + key, () => {
    const m = std({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: rough, color });
    m.userData.noAO = true;
    return m;
  });
}

// Basis that maps local +Y to dir, local +X to horizontal tangent, local +Z mostly up.
function basis(dir) {
  const Y = dir.clone().normalize();
  let X = UP.clone().cross(Y);
  if (X.lengthSq() < 1e-4) X.set(1, 0, 0);
  X.normalize();
  const Z = X.clone().cross(Y).normalize();
  return new THREE.Matrix4().makeBasis(X, Y, Z);
}

// Fan leaf geometry: bottom-centre at origin, opens along +Y, folded and drooping.
function fanGeometry(R, droop = 0.35, fold = 0.25) {
  const g = new THREE.PlaneGeometry(2 * R, R, 8, 5);
  g.translate(0, R / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const rr = Math.hypot(x, y) / R;
    p.setZ(i, -droop * R * rr * rr + Math.abs(x) * fold * 0.3 - Math.abs(Math.sin(x * 9 / R)) * 0.03 * R);
  }
  g.computeVertexNormals();
  return g;
}

// Ribbon along a polyline with given width profile; V-folded cross-section.
function ribbon(points, widthAt, fold = 0.3, side = null) {
  const pos = [], uv = [], idx = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = points[i];
    const tan = (i < n - 1 ? points[i + 1].clone().sub(p) : p.clone().sub(points[i - 1])).normalize();
    let S = side ? side.clone() : UP.clone().cross(tan);
    if (S.lengthSq() < 1e-4) S.set(1, 0, 0);
    S.normalize();
    const N = tan.clone().cross(S).normalize().negate();
    const w = widthAt(t) / 2;
    const f = N.clone().multiplyScalar(w * fold);
    const a = p.clone().addScaledVector(S, -w).add(f), b = p, c = p.clone().addScaledVector(S, w).add(f);
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uv.push(t, 0, t, 0.5, t, 1);
    if (i < n - 1) {
      const k = i * 3;
      idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Arching curve: start at origin, initial direction (azimuth a, elevation e), gravity bend.
function arch(len, a, e, bend = 0.6, segs = 10, start = new THREE.Vector3()) {
  const pts = [];
  const dir = new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
  const p = start.clone();
  const step = len / segs;
  for (let i = 0; i <= segs; i++) {
    pts.push(p.clone());
    p.addScaledVector(dir, step);
    dir.y -= bend * step / len * 2;
    dir.normalize();
  }
  return pts;
}

function trunk(parts, mat, h, r0, r1, bendX, bendZ, uvScale, seg = 10) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, 16, true);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / h;
    p.setX(i, p.getX(i) + bendX * t * t);
    p.setZ(i, p.getZ(i) + bendZ * t * t);
    if (t < 0.06) { const f = 1 + (0.06 - t) * 5; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); }
    uv.setY(i, uv.getY(i) * uvScale);
  }
  g.computeVertexNormals();
  parts.add(g, mat);
  return new THREE.Vector3(bendX, h, bendZ);
}

// ----------------------------------------------------------------- Washington palm
export function washingtonPalm({ height = 18, seed = 1, fronds = 38 } = {}) {
  const r = T.rng(seed);
  const parts = new Parts();
  const barkM = texMat('barkW', () => std({ map: T.barkTexture('washington'), roughness: 0.95 }));
  const green = leafMat('fanG' + (seed % 3), T.fanLeafTexture([78 + (seed % 3) * 6, 110, 52], 1 + seed % 3), 0.7);
  const dead = leafMat('fanD', T.fanLeafTexture([150, 118, 78], 9, true), 0.9);
  const bx = (r() - 0.5) * height * 0.08, bz = (r() - 0.5) * height * 0.08;
  const top = trunk(parts, barkM, height, 0.36, 0.22, bx, bz, height / 5);
  // boot / crown base
  parts.add(new THREE.CylinderGeometry(0.45, 0.25, 1.1, 10), colorMat('#7a6648', 0.95), mat4(top.x, top.y + 0.3, top.z));
  const fanG = fanGeometry(1.25, 0.42);
  for (let i = 0; i < fronds; i++) {
    const a = i * 2.39996 + r() * 0.3;
    const lower = i / fronds;
    const e = THREE.MathUtils.degToRad(70 - lower * 110 + (r() - 0.5) * 15);
    const dir = new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
    const petL = 1.0 + r() * 0.6;
    const base = top.clone().add(new THREE.Vector3(0, 0.6, 0));
    const end = base.clone().addScaledVector(dir, petL);
    parts.rod(base.toArray(), end.toArray(), 0.025, colorMat('#6f7a45', 0.8), 4);
    const m = basis(dir).setPosition(end);
    const s = 0.85 + r() * 0.35;
    m.multiply(new THREE.Matrix4().makeScale(s, s, s));
    parts.add(fanG, green, m);
  }
  // a few hanging dead fronds
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28;
    const dir = new THREE.Vector3(Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35);
    const m = basis(dir).setPosition(top.clone().add(new THREE.Vector3(0, 0.2, 0)));
    parts.add(fanG, dead, m);
  }
  return parts.build();
}

// ----------------------------------------------------------------- Christmas palm (Adonidia)
export function christmasPalm({ height = 2.6, seed = 2, stems = 3 } = {}) {
  const r = T.rng(seed);
  const parts = new Parts();
  const barkM = texMat('barkC', () => std({ map: T.barkTexture('christmas'), roughness: 0.9, color: 0xd8d2c2 }));
  const shaft = colorMat('#6e8d3f', 0.6);
  const leaf = leafMat('pinnate', T.pinnateLeafTexture([72, 122, 46], 4), 0.6);
  for (let s = 0; s < stems; s++) {
    const h = height * (0.7 + r() * 0.35);
    const lean = (r() - 0.5) * 0.6, leanZ = (r() - 0.5) * 0.6;
    const g = new Parts();
    const top = trunk(g, barkM, h, 0.07, 0.055, lean, leanZ, h / 1.2, 8);
    g.add(new THREE.CylinderGeometry(0.06, 0.075, 0.45, 8), shaft, mat4(top.x, top.y + 0.2, top.z));
    const crown = top.clone().add(new THREE.Vector3(0, 0.42, 0));
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r() * 0.4;
      const e = THREE.MathUtils.degToRad(70 - (i % 3) * 22 - r() * 10);
      const len = 1.3 + r() * 0.4;
      const pts = arch(len, a, e, 0.9 + r() * 0.3, 10, crown);
      g.add(ribbon(pts, t => 0.75 * Math.min(1, t * 6) * (1 - t * 0.4), 0.45), leaf);
    }
    for (const [mat, list] of g.byMat) for (const geo of list) parts.add(geo, mat, mat4((s - (stems - 1) / 2) * 0.12, 0, (r() - 0.5) * 0.12));
  }
  return parts.build();
}

// ----------------------------------------------------------------- Agave
export function agave({ size = 0.9, seed = 3 } = {}) {
  const r = T.rng(seed);
  const parts = new Parts();
  const mat = texMat('agave', () => std({ color: 0x7f9a8a, roughness: 0.5, side: THREE.DoubleSide }));
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const inner = i / n;
    const e = THREE.MathUtils.degToRad(80 - inner * 0 - (1 - inner) * 55 + (r() - 0.5) * 10);
    const len = size * (0.55 + (1 - inner) * 0.6) * (0.85 + r() * 0.3);
    const pts = arch(len, a, e, 0.15, 6, new THREE.Vector3(0, 0.05, 0));
    parts.add(ribbon(pts, t => 0.16 * size * (1 - t) ** 0.9, -0.5), mat);
  }
  return parts.build();
}

// ----------------------------------------------------------------- Cordyline / phormium (bronze spikes)
export function spikes({ size = 1.0, seed = 4, color = '#7b3f37' } = {}) {
  const r = T.rng(seed);
  const parts = new Parts();
  const mat = texMat('spikes' + color, () => std({ color: new THREE.Color(color), roughness: 0.6, side: THREE.DoubleSide }));
  const mat2 = texMat('spikes2' + color, () => std({ color: new THREE.Color(color).multiplyScalar(0.7).add(new THREE.Color(0.12, 0.13, 0.05)), roughness: 0.6, side: THREE.DoubleSide }));
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.28, e = THREE.MathUtils.degToRad(50 + r() * 38);
    const pts = arch(size * (0.6 + r() * 0.6), a, e, 0.25 + r() * 0.3, 6, new THREE.Vector3((r() - 0.5) * 0.15, 0.05, (r() - 0.5) * 0.15));
    parts.add(ribbon(pts, t => 0.035 * (1 - t * 0.9), 0.3), r() < 0.5 ? mat : mat2);
  }
  return parts.build();
}

// ----------------------------------------------------------------- Lady palm
export function ladyPalm({ height = 1.6, seed = 5 } = {}) {
  const r = T.rng(seed);
  const parts = new Parts();
  const leaf = leafMat('lady', T.fanLeafTexture([58, 98, 40], 21), 0.6);
  const stem = colorMat('#5a4a32', 0.9);
  const fg = fanGeometry(0.32, 0.25, 0.4);
  for (let i = 0; i < 14; i++) {
    const a = r() * 6.28, lean = r() * 0.35;
    const h = height * (0.55 + r() * 0.5);
    const top = [Math.cos(a) * lean * h * 0.4, h, Math.sin(a) * lean * h * 0.4];
    parts.rod([0, 0, 0], top, 0.015, stem, 4);
    for (let k = 0; k < 3; k++) {
      const aa = a + (k - 1) * 1.4 + r(), ee = 0.2 + r() * 0.9;
      const dir = new THREE.Vector3(Math.cos(ee) * Math.cos(aa), Math.sin(ee), Math.cos(ee) * Math.sin(aa));
      const base = new THREE.Vector3(top[0], top[1] - k * 0.25, top[2]);
      parts.add(fg, leaf, basis(dir).setPosition(base));
    }
  }
  return parts.build();
}

// ----------------------------------------------------------------- Shrubs and trees
export function shrub({ w = 1.2, h = 1.0, d = 1.2, seed = 6, color = [52, 84, 38], cards = 26 } = {}) {
  const r = T.rng(seed);
  const parts = new Parts();
  const mat = leafMat('cl' + color, T.leafClusterTexture(color, 3 + (seed % 2)), 0.8);
  const plane = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < cards; i++) {
    const x = (r() - 0.5) * w * 0.8, y = h * (0.25 + r() * 0.6), z = (r() - 0.5) * d * 0.8;
    const s = Math.min(w, h, d) * (0.6 + r() * 0.5);
    parts.add(plane, mat, mat4(x, y, z, (r() - 0.5) * 3, r() * 6.28, (r() - 0.5) * 3, s, s, s));
  }
  return parts.build();
}

export function liveOak({ height = 11, spread = 12, seed = 7 } = {}) {
  const r = T.rng(seed);
  const parts = new Parts();
  const wood = colorMat('#4d4438', 0.95);
  parts.add(new THREE.CylinderGeometry(0.35, 0.6, height * 0.45, 8), wood, mat4(0, height * 0.22, 0));
  const mat = leafMat('oak', T.leafClusterTexture([46, 66, 34], 8), 0.85);
  const plane = new THREE.PlaneGeometry(1, 1);
  for (let b = 0; b < 6; b++) {
    const a = b * 1.05 + r();
    const end = [Math.cos(a) * spread * 0.35, height * (0.55 + r() * 0.2), Math.sin(a) * spread * 0.35];
    parts.rod([0, height * 0.4, 0], end, 0.18, wood, 5);
  }
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * spread * 0.5;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const y = height * (0.55 + r() * 0.4) - d * 0.15;
    const s = 2.2 + r() * 2.2;
    parts.add(plane, mat, mat4(x, y, z, (r() - 0.5) * 2.5, r() * 6.28, (r() - 0.5) * 2.5, s, s, s));
  }
  return parts.build();
}
