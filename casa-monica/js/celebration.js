// Celebration decor (wedding dinner, pool party, bar display). Each builder
// is registered on the shared `builders` table, so decor.json can use them
// like any other type. See DECOR.md for params.
import * as THREE from 'three';
import { Parts, MAT, std, colorMat, glowMat, texMat, mat4, animators, cushionGeom } from './common.js?v=fb8378f125';
import * as T from './textures.js?v=96cba8dc51';

// Builders for the celebration decor; decor.js imports and registers them.
export const celebrationBuilders = {};
const builders = celebrationBuilders;

export const BLOOMS = ['#f7f3ec', '#f3d3cf', '#eab0b4', '#f6dcc0', '#efe6d2', '#f9f7f2'];

// ----------------------------------------------------------------- shared materials
export const glassMat = () => texMat('cglass', () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false }));
export const goldMat = (hex = '#c9a45c') => colorMat(hex, 0.3, 0.9);
const silverMat = () => colorMat('#d9dcdf', 0.18, 1);
const china = () => colorMat('#f7f6f2', 0.25);
export const leafMat = () => texMat('cleaf', () => { const m = std({ map: T.leafClusterTexture([70, 104, 66], 31), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 }); m.userData.noAO = true; return m; });
export const euca = () => texMat('ceuca', () => { const m = std({ map: T.pinnateLeafTexture([118, 142, 120], 33), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 }); m.userData.noAO = true; return m; });

// One bloom: a cupped outer shell, an inner swirl and a darker heart.
// Unit-size bloom parts, shared by every flower (scaled per bloom).
let BLOOM_GEOS = null;
function bloomGeos() {
  return BLOOM_GEOS || (BLOOM_GEOS = {
    cup: new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, Math.PI * 0.18, Math.PI * 0.6),
    rim: new THREE.TorusGeometry(0.78, 0.16, 4, 10),
    heart: new THREE.SphereGeometry(0.72, 8, 5),
    swirl: new THREE.TorusGeometry(0.42, 0.12, 4, 8),
  });
}
export function bloom(parts, x, y, z, r, hex, rot = 0) {
  const c = new THREE.Color(hex);
  const outer = colorMat('#' + c.getHexString(), 0.75);
  const inner = colorMat('#' + c.clone().multiplyScalar(0.9).getHexString(), 0.8);
  const tilt = (rot % 1 - 0.5) * 0.5, G = bloomGeos();
  parts.add(G.cup, outer, mat4(x, y, z, tilt, rot * 2, -tilt, r, r * 0.8, r));
  parts.add(G.rim, outer, mat4(x, y + r * 0.38, z, Math.PI / 2 + tilt, 0, rot, r, r, r));
  parts.add(G.heart, inner, mat4(x, y + r * 0.08, z, 0, rot * 3, 0, r, r * 0.75, r));
  parts.add(G.swirl, inner, mat4(x, y + r * 0.42, z, Math.PI / 2, 0, rot, r, r, r));
}

// Rounded dome of blooms with greenery and trailing eucalyptus.
export function arrangement(parts, cx, baseY, cz, size, palette, seed, trailing = true) {
  const r = T.rng(seed);
  const n = Math.round(26 * size * size + 10);
  const R = 0.22 * size;
  for (let i = 0; i < n; i++) {
    const u = r(), v = r() * Math.PI * 2;
    const el = Math.acos(1 - u * 0.95);              // upper hemisphere
    const rr = R * (0.85 + r() * 0.25);
    const x = Math.sin(el) * Math.cos(v) * rr * 1.25, z = Math.sin(el) * Math.sin(v) * rr * 1.25, y = Math.cos(el) * rr * 0.8;
    bloom(parts, cx + x, baseY + y, cz + z, (0.03 + r() * 0.022) * (0.75 + 0.25 * size), palette[Math.floor(r() * palette.length)], r() * 3);
  }
  const plane = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 10 + 6 * size; i++) {
    const v = r() * Math.PI * 2, s = 0.16 * size * (0.7 + r() * 0.5);
    parts.add(plane, leafMat(), mat4(cx + Math.cos(v) * R * 1.1, baseY + r() * R * 0.5, cz + Math.sin(v) * R * 1.1, -0.6 + r() * 0.5, v, 0, s, s, s));
  }
  if (trailing) for (let i = 0; i < 5; i++) {
    const v = i * 1.3 + r(), L = 0.32 * size;
    const g = new THREE.PlaneGeometry(L, 0.07 * size, 6, 1);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const t = (p.getX(k) / L) + 0.5; p.setY(k, p.getY(k) - t * t * L * 0.7); }
    g.translate(L / 2, 0, 0);
    parts.add(g, euca(), mat4(cx + Math.cos(v) * R, baseY, cz + Math.sin(v) * R, 0, -v, 0));
  }
}

// ----------------------------------------------------------------- dinner
// Round banquet table with floor-length linen and gold Chiavari chairs.
builders.banquetTable = (p = {}) => {
  const { chairs = 8, radius = 0.85, linen = '#f6f4ef', chair = '#c9a45c', cushion = '#f1ead9' } = p;
  const parts = new Parts();
  const prof = [[0, 0.765], [radius + 0.02, 0.765], [radius + 0.05, 0.74], [radius + 0.1, 0.4], [radius + 0.15, 0.01], [radius + 0.14, 0]].map(([r, y]) => new THREE.Vector2(r, y));
  const cloth = new THREE.LatheGeometry(prof, 56);
  const cp = cloth.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const y = cp.getY(i); if (y > 0.7) continue;
    const a = Math.atan2(cp.getZ(i), cp.getX(i)), f = 1 + 0.03 * Math.sin(a * 26) * (0.75 - y);
    cp.setX(i, cp.getX(i) * f); cp.setZ(i, cp.getZ(i) * f);
  }
  cloth.computeVertexNormals();
  parts.add(cloth, colorMat(linen, 0.85));
  const gold = goldMat(chair), cush = colorMat(cushion, 0.9);
  for (let i = 0; i < chairs; i++) {
    const a = (i + 0.5) / chairs * Math.PI * 2, r = radius + 0.4;
    const M = mat4(Math.sin(a) * r, 0, Math.cos(a) * r, 0, a, 0); // chair faces the table (-z local toward centre)
    const add = (geo, m, local) => parts.add(geo, m, M.clone().multiply(local));
    // legs: back legs rise into the back posts
    for (const sx of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.013, 0.011, 0.46, 6), gold, mat4(sx * 0.19, 0.23, -0.19));
      add(new THREE.CylinderGeometry(0.013, 0.011, 0.98, 6), gold, mat4(sx * 0.18, 0.49, 0.2, -0.06, 0, 0));
      for (const y of [0.16, 0.3]) add(new THREE.CylinderGeometry(0.007, 0.007, 0.4, 5), gold, mat4(sx * 0.19, y, 0, Math.PI / 2, 0, 0));
    }
    for (const y of [0.16, 0.44]) add(new THREE.CylinderGeometry(0.007, 0.007, 0.37, 5), gold, mat4(0, y, -0.19, 0, 0, Math.PI / 2));
    add(new THREE.BoxGeometry(0.42, 0.035, 0.42), gold, mat4(0, 0.445, 0));
    add(cushionGeom(0.4, 0.05, 0.38, 0.02), cush, mat4(0, 0.462, 0));
    // Chiavari back: three rails and short spindles between them
    for (const y of [0.62, 0.76, 0.92]) add(new THREE.CylinderGeometry(0.009, 0.009, 0.36, 5), gold, mat4(0, y, 0.215 + (y - 0.6) * 0.06, 0, 0, Math.PI / 2));
    for (const x of [-0.09, 0, 0.09]) add(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 5), gold, mat4(x, 0.69, 0.218));
  }
  const g = parts.build();
  g.userData.collider = { w: radius * 2 + 1.0, d: radius * 2 + 1.0 };
  return g;
};

// Table centrepiece: low gold compote of blooms ringed by votive candles.
builders.centerpiece = (p = {}) => {
  const { size = 1, palette = BLOOMS, tableHeight = 0.765, candles = 6, seed = 1 } = p;
  const parts = new Parts();
  const y0 = tableHeight;
  const prof = [[0, 0], [0.08, 0], [0.085, 0.015], [0.03, 0.03], [0.022, 0.12], [0.05, 0.14], [0.13, 0.19], [0.14, 0.21], [0, 0.21]].map(([r, y]) => new THREE.Vector2(r * size, y * size));
  parts.add(new THREE.LatheGeometry(prof, 24), goldMat('#c8a052'), mat4(0, y0, 0));
  arrangement(parts, 0, y0 + 0.21 * size, 0, size, palette, seed * 7 + 3);
  for (let i = 0; i < candles; i++) {
    const a = i / candles * Math.PI * 2 + 0.3, rr = 0.33 * size + 0.05;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    parts.add(new THREE.CylinderGeometry(0.03, 0.028, 0.07, 14, 1, true), glassMat(), mat4(x, y0 + 0.035, z));
    parts.cyl(0.022, 0.022, 0.025, colorMat('#f4efe2', 0.6), x, y0 + 0.013, z, 10);
    parts.add(new THREE.ConeGeometry(0.006, 0.018, 6), glowMat('#ffb453', 14, 0.6), mat4(x, y0 + 0.035, z));
  }
  const g = parts.build({ cast: true });
  return g;
};

// Place settings around a round table: charger, dinner plate, folded napkin,
// flatware, wine and water glass.
builders.placeSettings = (p = {}) => {
  const { count = 8, radius = 0.85, tableHeight = 0.765, napkin = '#f0d9d2', charger = '#c9a45c' } = p;
  const parts = new Parts();
  const y = tableHeight;
  const wine = [[0, 0], [0.032, 0], [0.034, 0.004], [0.004, 0.012], [0.004, 0.1], [0.03, 0.13], [0.038, 0.18], [0.034, 0.21]].map(([r, h]) => new THREE.Vector2(r, h));
  const water = [[0, 0], [0.03, 0], [0.034, 0.02], [0.036, 0.11]].map(([r, h]) => new THREE.Vector2(r, h));
  for (let i = 0; i < count; i++) {
    const a = (i + 0.5) / count * Math.PI * 2, rr = radius - 0.2;
    const M = mat4(Math.sin(a) * rr, y, Math.cos(a) * rr, 0, a, 0); // local +z points to the guest
    const add = (geo, m, local) => parts.add(geo, m, M.clone().multiply(local));
    add(new THREE.CylinderGeometry(0.165, 0.16, 0.012, 32), goldMat(charger), mat4(0, 0.006, 0));
    add(new THREE.CylinderGeometry(0.135, 0.11, 0.016, 32), china(), mat4(0, 0.02, 0));
    add(new THREE.BoxGeometry(0.1, 0.025, 0.16), colorMat(napkin, 0.9), mat4(0, 0.04, 0, 0, 0.0, 0));
    add(new THREE.BoxGeometry(0.11, 0.008, 0.02), goldMat('#b88f45'), mat4(0, 0.054, 0));            // napkin ring band
    for (const dx of [-0.2, -0.23]) add(new THREE.BoxGeometry(0.014, 0.004, 0.19), silverMat(), mat4(dx, 0.002, 0));
    for (const dx of [0.2, 0.23]) add(new THREE.BoxGeometry(0.014, 0.004, 0.2), silverMat(), mat4(dx, 0.002, 0));
    add(new THREE.LatheGeometry(wine, 16), glassMat(), mat4(0.16, 0, -0.17));
    add(new THREE.LatheGeometry(water, 16), glassMat(), mat4(0.25, 0, -0.1));
  }
  return parts.build({ cast: false });
};

// Everything at once (used by the evening event layout).
builders.eventTable = (p = {}) => {
  const g = new THREE.Group();
  const t = builders.banquetTable(p);
  g.add(t, builders.centerpiece({ ...p, size: 0.9 }), builders.placeSettings(p));
  g.userData.collider = t.userData.collider;
  return g;
};

// ----------------------------------------------------------------- pool
// Cocktail high-top in a fitted white cover, with a bud vase.
builders.highTop = (p = {}) => {
  const { height = 1.1, radius = 0.32, linen = '#f6f4ef', vase = true, flower = '#f0c7c4', seed = 1 } = p;
  const parts = new Parts();
  const prof = [[0, 0], [0.3, 0], [0.31, 0.02], [0.18, 0.25], [0.11, 0.55], [0.15, 0.85], [radius - 0.01, height - 0.04], [radius + 0.01, height - 0.01], [radius, height], [0, height]].map(([r, y]) => new THREE.Vector2(r, y));
  parts.add(new THREE.LatheGeometry(prof, 40), colorMat(linen, 0.8));
  if (vase) {
    const v = [[0, 0], [0.028, 0], [0.032, 0.03], [0.028, 0.08], [0.012, 0.12], [0.011, 0.16], [0.016, 0.17]].map(([r, h]) => new THREE.Vector2(r, h));
    parts.add(new THREE.LatheGeometry(v, 16), glassMat(), mat4(0, height, 0));
    parts.rod([0, height + 0.05, 0], [0.01, height + 0.27, 0.005], 0.003, colorMat('#4c6b3c', 0.8), 4);
    bloom(parts, 0.012, height + 0.29, 0.006, 0.035, flower, seed);
    const plane = new THREE.PlaneGeometry(0.06, 0.06);
    parts.add(plane, leafMat(), mat4(0.02, height + 0.21, 0, 0.6, 0.4, 0));
    parts.add(plane, leafMat(), mat4(-0.015, height + 0.18, 0.01, -0.5, 2.0, 0));
  }
  const g = parts.build();
  g.userData.collider = { w: 0.65, d: 0.65 };
  return g;
};

// Round inflatable float printed with the couple's monogram; bobs on the water.
builders.poolFloat = (p = {}) => {
  const { radius = 0.62, initials = ['J', 'C'], ink = '#14513d', accent = '#e8a48f', seed = 1 } = p;
  const parts = new Parts();
  const vinyl = (hex) => texMat('vinyl' + hex, () => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(hex), roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
  const top = texMat('floatTop' + initials.join() + ink + accent, () => new THREE.MeshPhysicalMaterial({ map: T.monogramTexture(initials, { kind: 'float', ink, accent }), roughness: 0.3, clearcoat: 0.7 }));
  const tube = 0.1;
  parts.add(new THREE.TorusGeometry(radius - tube, tube, 14, 48), vinyl(accent), mat4(0, 0, 0, Math.PI / 2, 0, 0));
  const pad = new THREE.CircleGeometry(radius - tube * 0.6, 48);
  const pp = pad.attributes.position;
  for (let i = 0; i < pp.count; i++) { const d = Math.hypot(pp.getX(i), pp.getY(i)) / radius; pp.setZ(i, 0.05 * (1 - d * d)); }
  pad.computeVertexNormals();
  parts.add(pad, top, mat4(0, 0.03, 0, -Math.PI / 2, 0, 0));
  parts.add(new THREE.CircleGeometry(radius - tube * 0.6, 32), vinyl('#f2efe8'), mat4(0, -0.03, 0, Math.PI / 2, 0, 0));
  const g = parts.build();
  // The pool water surface sits at y = -0.1; keep the float on it and let it drift.
  const holder = new THREE.Group();
  holder.add(g);
  holder.userData.dynamic = true;
  const ph = seed * 1.7;
  animators.push({ owner: holder, fn: (t) => {
    g.position.y = -0.07 + Math.sin(t * 1.1 + ph) * 0.012;
    g.rotation.x = Math.sin(t * 0.8 + ph) * 0.03;
    g.rotation.z = Math.cos(t * 0.9 + ph) * 0.03;
    g.rotation.y = t * 0.04 + ph;
  } });
  return holder;
};

// Monogram pillows to set on a cabana daybed. Place with the same position
// and rotation as the cabana they belong to.
builders.monogramPillows = (p = {}) => {
  const { count = 3, width = 3.4, depth = 2.3, initials = ['J', 'C'], ink = '#14513d', size = 0.5 } = p;
  const parts = new Parts();
  const front = texMat('pillowMono' + initials.join() + ink, () => std({ map: T.monogramTexture(initials, { kind: 'pillow', ink, ground: '#f4efe3' }), roughness: 0.95 }));
  const back = colorMat('#f1ebdf', 0.95);
  const pipe = colorMat(ink, 0.7);
  const sheet = (sign) => {
    const g = new THREE.PlaneGeometry(size, size, 12, 12);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const u = pa.getX(i) / (size / 2), v = pa.getY(i) / (size / 2);
      pa.setZ(i, sign * 0.085 * (1 - u * u) * (1 - v * v));
      pa.setX(i, pa.getX(i) * (1 - 0.06 * (1 - v * v))); pa.setY(i, pa.getY(i) * (1 - 0.06 * (1 - u * u)));
    }
    if (sign < 0) g.rotateY(Math.PI);
    g.computeVertexNormals();
    return g;
  };
  const span = width - 0.9;
  for (let i = 0; i < count; i++) {
    const x = count === 1 ? 0 : -span / 2 + i * span / (count - 1);
    const M = mat4(x, 0.72, -depth / 2 + 0.5, -0.32, 0, (i - (count - 1) / 2) * 0.05);
    parts.add(sheet(1), front, M);
    parts.add(sheet(-1), back, M);
    const h = size / 2 * 0.97;
    const pts = [[-h, -h], [h, -h], [h, h], [-h, h], [-h, -h]].map(([a, b]) => new THREE.Vector3(a, b, 0));
    parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 32, 0.012, 5), pipe, M);
  }
  return parts.build();
};

// ----------------------------------------------------------------- bar
// Pearl clamshell ice display with bottles of wine, for the bar top.
function shellGeometry(R, depth, ribs = 14) {
  const seg = 48, rings = 16, pos = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
    const t = i / rings, th = (j / seg) * Math.PI;
    const rim = R * (1 + 0.035 * Math.abs(Math.cos(ribs * th)));
    const r = t * rim;
    const rib = 0.014 * Math.abs(Math.sin(ribs * th)) * t;
    const x = Math.cos(th) * r, z = Math.sin(th) * r * 0.95;
    const y = -depth * (1 - t * t) * Math.pow(Math.sin(th) * 0.8 + 0.2, 0.5) + rib;
    pos.push(x, y, z); uv.push(j / seg, t);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

builders.wineClamshell = (p = {}) => {
  const { size = 0.95, bottles = 6, lidAngle = 105, seed = 3 } = p;
  const R = size / 2, depth = 0.17 * size / 0.95;
  const parts = new Parts();
  const pearl = texMat('pearl', () => new THREE.MeshPhysicalMaterial({ color: 0xf3eee6, roughness: 0.22, metalness: 0.15, iridescence: 0.7, iridescenceIOR: 1.6, clearcoat: 1, side: THREE.DoubleSide, envMapIntensity: 1.3 }));
  const base = depth + 0.03;
  const shell = shellGeometry(R, depth);
  parts.add(shell, pearl, mat4(0, base, -R * 0.45));
  // lid hinged at the back, raised
  const lid = shellGeometry(R, -depth * 0.7); // domed upward when closed
  parts.add(lid, pearl, mat4(0, base, -R * 0.45, -THREE.MathUtils.degToRad(lidAngle), 0, 0));
  parts.add(new THREE.CylinderGeometry(0.07, 0.12, 0.04, 24), pearl, mat4(0, 0.02, R * 0.1));
  parts.cyl(0.05, 0.06, base - 0.03, pearl, 0, 0.02 + (base - 0.03) / 2, R * 0.1, 16);
  // bottles nestled in the ice, tilted back toward the lid
  const r = T.rng(seed);
  const glass = ['#173b22', '#1e3020', '#c9c49a', '#e9b7ad', '#173b22', '#2a1a1e'];
  const foil = ['#6e1424', '#c9a45c', '#d8d3c2', '#c9a45c', '#2a2a2a', '#6e1424'];
  const bprof = [[0, 0], [0.037, 0], [0.038, 0.01], [0.038, 0.2], [0.03, 0.235], [0.015, 0.26], [0.014, 0.33], [0.016, 0.335], [0, 0.335]].map(([rr, h]) => new THREE.Vector2(rr, h));
  const bottleG = new THREE.LatheGeometry(bprof, 16);
  for (let i = 0; i < bottles; i++) {
    const f = bottles === 1 ? 0.5 : i / (bottles - 1);
    const th = Math.PI * (0.18 + 0.64 * f), rr = R * (0.32 + (i % 2) * 0.22);
    const x = Math.cos(th) * rr, z = Math.sin(th) * rr * 0.95 - R * 0.45;
    const M = mat4(x, base - depth * 0.55, z, -0.42 - r() * 0.15, Math.PI / 2 - th, 0);
    const gm = texMat('wine' + glass[i % 6], () => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(glass[i % 6]), roughness: 0.06, clearcoat: 1, transmission: 0, envMapIntensity: 1.5 }));
    parts.add(bottleG, gm, M);
    parts.add(new THREE.CylinderGeometry(0.0165, 0.0165, 0.07, 12), colorMat(foil[i % 6], 0.35, 0.6), M.clone().multiply(mat4(0, 0.3, 0)));
    const label = texMat('lbl' + i % 3, () => std({ map: T.wineLabelTexture(['RESERVE', 'ROSÉ', 'BLANC'][i % 3]), roughness: 0.8 }));
    parts.add(new THREE.CylinderGeometry(0.0385, 0.0385, 0.09, 16, 1, true, -0.9, 1.8), label, M.clone().multiply(mat4(0, 0.1, 0)));
  }
  const g = parts.build();
  // crushed ice: instanced cubes filling the bowl
  const ice = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), texMat('ice', () => new THREE.MeshPhysicalMaterial({ color: 0xeaf6fa, roughness: 0.04, transparent: true, opacity: 0.8, clearcoat: 1, envMapIntensity: 1.8 })), 520);
  let n = 0;
  for (let k = 0; k < 4000 && n < 520; k++) {
    const t = Math.sqrt(r()) * 0.93, th = r() * Math.PI;
    const x = Math.cos(th) * t * R, z = Math.sin(th) * t * R * 0.95;
    const floor = -depth * (1 - t * t) * Math.pow(Math.sin(th) * 0.8 + 0.2, 0.5);
    const top = -0.01 + 0.03 * (1 - t);
    const yy = floor + 0.015 + r() * Math.max(0, top - floor);
    ice.setMatrixAt(n++, mat4(x, base + yy, z - R * 0.45, r() * 3, r() * 3, r() * 3, 0.7 + r() * 0.6, 0.7 + r() * 0.6, 0.7 + r() * 0.6));
  }
  ice.count = n;
  ice.castShadow = false; ice.receiveShadow = true;
  g.add(ice);
  return g;
};

// Large flower arrangement in a footed urn (bar top, consoles).
builders.flowerArrangement = (p = {}) => {
  const { size = 1.6, palette = BLOOMS, vase = '#c8a052', seed = 5 } = p;
  const parts = new Parts();
  const s = size;
  const prof = [[0, 0], [0.09, 0], [0.1, 0.02], [0.04, 0.05], [0.035, 0.12], [0.08, 0.15], [0.14, 0.22], [0.155, 0.27], [0.15, 0.28], [0, 0.28]].map(([r, y]) => new THREE.Vector2(r * s, y * s));
  parts.add(new THREE.LatheGeometry(prof, 32), goldMat(vase));
  arrangement(parts, 0, 0.28 * s, 0, s, palette, seed * 11 + 1, true);
  // a few tall stems for height
  const r = T.rng(seed);
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28, h = 0.25 * s + r() * 0.15 * s;
    const x = Math.cos(a) * 0.08 * s, z = Math.sin(a) * 0.08 * s;
    parts.rod([x, 0.3 * s, z], [x * 2.2, 0.3 * s + h, z * 2.2], 0.004, colorMat('#4c6b3c', 0.8), 4);
    bloom(parts, x * 2.2, 0.3 * s + h + 0.02, z * 2.2, 0.04 * Math.min(1.3, s), palette[i % palette.length], a);
  }
  return parts.build();
};

// ----------------------------------------------------------------- entrance and lighting
// Large stone urn on a plinth, filled with an overflowing arrangement:
// blush and ivory blooms, palm fronds, pampas plumes and trailing greenery.
builders.entranceUrn = (p = {}) => {
  const { stone = '#ece6da', palette = BLOOMS, height = 1.25, seed = 9 } = p;
  const parts = new Parts();
  const st = texMat('urnStone' + stone, () => { const t = T.stuccoTextures(); return std({ map: t.map, bumpMap: t.bump, bumpScale: 1.5, color: new THREE.Color(stone), roughness: 0.85 }); });
  // plinth
  parts.box(0.72, 0.08, 0.72, st, 0, 0.04, 0);
  parts.box(0.6, 0.42, 0.6, st, 0, 0.29, 0);
  parts.box(0.72, 0.07, 0.72, st, 0, 0.535, 0);
  // campana urn
  const k = height / 1.25;
  const prof = [[0, 0], [0.2, 0], [0.21, 0.04], [0.12, 0.08], [0.09, 0.18], [0.14, 0.22], [0.3, 0.36], [0.33, 0.48], [0.38, 0.62], [0.44, 0.7], [0.47, 0.73], [0.45, 0.75], [0.4, 0.72], [0, 0.72]].map(([r, y]) => new THREE.Vector2(r * k, y * k));
  parts.add(new THREE.LatheGeometry(prof, 40), st, mat4(0, 0.57, 0));
  // gadrooned band and handles
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; parts.add(new THREE.SphereGeometry(0.045 * k, 6, 6), st, mat4(Math.cos(a) * 0.31 * k, 0.57 + 0.36 * k, Math.sin(a) * 0.31 * k, 0, -a, 0, 0.6, 1.8, 0.6)); }
  for (const sx of [-1, 1]) parts.add(new THREE.TorusGeometry(0.1 * k, 0.025 * k, 6, 14, Math.PI * 1.2), st, mat4(sx * 0.38 * k, 0.57 + 0.5 * k, 0, 0, 0, sx > 0 ? -0.9 : Math.PI - 0.3));
  const top = 0.57 + 0.72 * k;
  // arrangement: a big dome of blooms
  arrangement(parts, 0, top + 0.02, 0, 2.2, palette, seed * 5 + 2, true);
  // palm fronds fanning out behind and to the sides
  const frond = texMat('urnFrond', () => { const m = std({ map: T.pinnateLeafTexture([70, 118, 52], 37), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.6 }); m.userData.noAO = true; return m; });
  const r = T.rng(seed);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.85 + i * (Math.PI * 0.7 / 6) + (r() - 0.5) * 0.2, L = 0.9 + r() * 0.35;
    const g = new THREE.PlaneGeometry(L, 0.42, 8, 1);
    const pa = g.attributes.position;
    for (let j = 0; j < pa.count; j++) { const t = pa.getX(j) / L + 0.5; pa.setZ(j, -t * t * 0.35); }
    g.translate(L / 2, 0, 0);
    parts.add(g, frond, mat4(0, top + 0.15, 0, 0, -a, 0.75 + r() * 0.3));
  }
  // pampas plumes
  const plume = colorMat('#e9dcc4', 0.95);
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2, tilt = 0.25 + r() * 0.25, L = 0.75 + r() * 0.3;
    const base = [Math.cos(a) * 0.05, top + 0.1, Math.sin(a) * 0.05];
    const tip = [base[0] + Math.cos(a) * Math.sin(tilt) * L, base[1] + Math.cos(tilt) * L, base[2] + Math.sin(a) * Math.sin(tilt) * L];
    parts.rod(base, tip, 0.004, colorMat('#c9b896', 0.9), 4);
    const m = new THREE.Vector3(...tip);
    parts.add(new THREE.SphereGeometry(0.06, 8, 6), plume, mat4(m.x, m.y - 0.08, m.z, tilt * Math.cos(a), 0, -tilt * Math.sin(a), 0.7, 2.6, 0.7));
  }
  const g = parts.build();
  g.userData.collider = { w: 0.8, d: 0.8 };
  return g;
};

// Candles. style 'hurricane': pillar candles of three heights in tall glass
// hurricanes (for the deck). style 'votives': a row of small glass votives.
builders.candles = (p = {}) => {
  const { style = 'hurricane', count = 3, spacing = 0.12, scale = 1 } = p;
  const parts = new Parts();
  const wax = colorMat('#f4eee0', 0.6);
  const flame = glowMat('#ffb453', 14, 0.6);
  const flames = [];
  if (style === 'hurricane') {
    const hs = [0.62, 0.45, 0.32];
    const spots = [[0, 0], [0.24, 0.14], [0.2, -0.2]];
    for (let i = 0; i < Math.min(count, 3); i++) {
      const [x, z] = spots[i], hh = hs[i] * scale;
      const gh = hh + 0.22 * scale;
      parts.add(new THREE.CylinderGeometry(0.1 * scale, 0.09 * scale, gh, 20, 1, true), glassMat(), mat4(x, gh / 2 + 0.02, z));
      parts.cyl(0.1 * scale, 0.1 * scale, 0.02, glassMat(), x, 0.01, z, 20);
      parts.cyl(0.055 * scale, 0.055 * scale, hh * 0.72, wax, x, 0.02 + hh * 0.36, z, 16);
      flames.push([x, 0.02 + hh * 0.72 + 0.022 * scale, z]);
    }
  } else {
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * spacing;
      parts.add(new THREE.CylinderGeometry(0.032, 0.03, 0.07, 14, 1, true), glassMat(), mat4(x, 0.035, 0));
      parts.cyl(0.024, 0.024, 0.03, wax, x, 0.015, 0, 10);
      flames.push([x, 0.04, 0]);
    }
  }
  const g = parts.build();
  // flickering flames
  const fl = new THREE.Group(); fl.userData.dynamic = true;
  const fg = new THREE.ConeGeometry(0.008 * Math.max(1, scale * 1.4), 0.03 * Math.max(1, scale * 1.4), 6);
  fg.translate(0, 0.012, 0);
  const meshes = flames.map(([x, y, z]) => { const m = new THREE.Mesh(fg, flame); m.position.set(x, y, z); m.userData.noAO = true; fl.add(m); return m; });
  g.add(fl);
  const ph = Math.random() * 10;
  animators.push({ owner: fl, fn: (t) => meshes.forEach((m, i) => { const f = 1 + 0.18 * Math.sin(t * 9 + ph + i * 2.1) * Math.sin(t * 5.3 + i); m.scale.set(1, f, 1); m.rotation.z = Math.sin(t * 3 + i) * 0.08; }) });
  if (style === 'hurricane') g.userData.collider = { w: 0.5, d: 0.5 };
  return g;
};
