// Shared helpers: geometry batching, shared materials, day/night registries,
// and walk-mode colliders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures.js?v=96cba8dc51';
import { DETAIL } from './detail.js?v=85408405a8';

// Page-wide registry. If a host or cache ever loads one of these modules
// twice under different addresses, every copy still shares the same lists
// (decor builders, lamps, colliders, animations), so nothing goes missing.
export const shared = globalThis.__casaMonicaShared || (globalThis.__casaMonicaShared = {});
const one = (key, make) => shared[key] || (shared[key] = make());

// The pool deck is a rooftop: it sits on the hotel's lower floors, this many
// meters above the street (the hotel calls it a rooftop pool, and the bar
// looks out over red tile roofs to Flagler College).
export const DECK = 7.5;

// ------------------------------------------------------------ global uniforms
export const U = one('U', () => ({
  time: { value: 0 },
  translucency: { value: new THREE.Color(0.25, 0.24, 0.22) }, // sun through fabric
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  sunColor: { value: new THREE.Color(1, 1, 1) },
  caustics: { value: 1 },
  poolGlow: { value: 0 },
  lampFactor: { value: 0 },   // 0 by day, 1 at night: scales the baked lamp light
}));

// ------------------------------------------------------------ per-frame animation hooks
// {owner: Object3D, fn(timeSeconds)}; decor builders push here (pool floats).
export const animators = one('animators', () => []);

// ------------------------------------------------------------ day/night registry
const nightEmissive = one('nightEmissive', () => []);
const nightLights = one('nightLights', () => []);
export function nightGlow(material, night, day = 0) {
  nightEmissive.push({ material, night, day });
  material.emissiveIntensity = day;
  return material;
}
export function nightLight(light, night, day = 0) {
  nightLights.push({ light, night, day });
  light.userData.nightIntensity = night;
  light.intensity = day;
  return light;
}
export function applyNight(n) {
  U.lampFactor.value = n;
  for (const e of nightEmissive) e.material.emissiveIntensity = e.day + (e.night - e.day) * n;
  for (const l of nightLights) {
    l.light.intensity = l.day + (l.night - l.day) * n;
    if (!l.light.userData.virtual) l.light.visible = l.light.intensity > 0.001; // pooled lamps stay hidden (see lightpool.js)
  }
}

// ------------------------------------------------------------ colliders (walk mode)
export const colliders = one('colliders', () => []);   // {minX, maxX, minZ, maxZ, top?}  blocked unless you stand above top
export const floors = one('floors', () => []);      // {minX, maxX, minZ, maxZ, height(x,z)}
export function addCollider(minX, maxX, minZ, maxZ) { colliders.push({ minX, maxX, minZ, maxZ }); }
// Box collider from a local rectangle transformed by an object's world position + yaw
export function addLocalCollider(obj, cx, cz, w, d, pad = 0.15) {
  obj.updateMatrixWorld(true);
  const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) =>
    new THREE.Vector3(cx + x, 0, cz + z).applyMatrix4(obj.matrixWorld));
  const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
  const c = { minX: Math.min(...xs) - pad, maxX: Math.max(...xs) + pad, minZ: Math.min(...zs) - pad, maxZ: Math.max(...zs) + pad, owner: obj };
  colliders.push(c);
  return c;
}
export function clearCollidersOwnedBy(pred) {
  for (let i = colliders.length - 1; i >= 0; i--) if (colliders[i].owner && pred(colliders[i].owner)) colliders.splice(i, 1);
  for (let i = floors.length - 1; i >= 0; i--) if (floors[i].owner && pred(floors[i].owner)) floors.splice(i, 1);
}

// ------------------------------------------------------------ matrix helper
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'YXZ');
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, sy, sz));
}

// ------------------------------------------------------------ edges (detail version)
// Box with all twelve edges chamfered. The chamfer faces are flat, so they
// catch a thin highlight the way a worked edge does. UVs follow BoxGeometry
// (0..1 per face) so textures keep their scale.
export function chamferBox(w, h, d, c) {
  const s = new THREE.Shape(), x = w / 2 - c, y = h / 2 - c, k = c * 0.6;
  s.moveTo(-x + k, -y); s.lineTo(x - k, -y); s.lineTo(x, -y + k); s.lineTo(x, y - k);
  s.lineTo(x - k, y); s.lineTo(-x + k, y); s.lineTo(-x, y - k); s.lineTo(-x, -y + k); s.lineTo(-x + k, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, d - 2 * c), bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -(d - 2 * c) / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / w + 0.5, v = p.getY(i) / h + 0.5, t = p.getZ(i) / d + 0.5;
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, u, 1 - t); else if (ax >= az) uv.setXY(i, t, v); else uv.setXY(i, u, v);
  }
  return g;
}
// Chamfer size by how the material is worked, scaled to the piece: stone and
// stucco arrises are eased more, planed wood a little, glazed tile barely.
// Pieces too small to show it keep sharp boxes.
const BEVEL = { stone: [0.1, 0.03], wood: [0.12, 0.012], tile: [0.05, 0.008] };
export const bevelStats = { boxes: 0 };
function bevelBox(kind, w, h, d) {
  const [ratio, cap] = BEVEL[kind] || BEVEL.stone;
  const c = Math.min(cap, Math.min(w, h, d) * ratio);
  if (c < 0.007) return null;   // window bars and thin trim stay crisp; a chamfer there is invisible
  bevelStats.boxes++;
  return chamferBox(w, h, d, c);
}

// ------------------------------------------------------------ batching
// Collect geometry per material and merge into one mesh per material.
export class Parts {
  constructor() { this.byMat = new Map(); }
  add(geom, material, matrix) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (matrix) g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.byMat.has(material)) this.byMat.set(material, []);
    this.byMat.get(material).push(g);
    return this;
  }
  box(w, h, d, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = (DETAIL && material.userData.bevel && bevelBox(material.userData.bevel, w, h, d)) || new THREE.BoxGeometry(w, h, d);
    return this.add(g, material, mat4(x, y, z, rx, ry, rz));
  }
  cyl(rt, rb, h, material, x = 0, y = 0, z = 0, seg = 12, rx = 0, ry = 0, rz = 0) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), material, mat4(x, y, z, rx, ry, rz));
  }
  // Tube between two points.
  rod(a, b, r, material, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
    const m = new THREE.Matrix4();
    const dir = B.clone().sub(A).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    m.compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    return this.add(g, material, m);
  }
  sphere(r, material, x, y, z, seg = 10) {
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.6 | 0)), material, mat4(x, y, z));
  }
  build({ cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    for (const [material, list] of this.byMat) {
      const geom = list.length === 1 ? list[0] : mergeGeometries(list, false);
      const s = material.userData.worldUV;
      if (s) boxProjectUV(geom, s);
      const mesh = new THREE.Mesh(geom, material);
      mesh.castShadow = cast && !material.userData.noShadow;
      mesh.receiveShadow = receive;
      if (material.userData.noAO) mesh.userData.noAO = true;
      group.add(mesh);
    }
    return group;
  }
}

// Planar UV projection by dominant normal axis, in meters / tile size.
export function boxProjectUV(geom, metersPerTile) {
  const pos = geom.attributes.position, nor = geom.attributes.normal, uv = geom.attributes.uv;
  const k = 1 / metersPerTile;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (ay >= ax && ay >= az) uv.setXY(i, x * k, z * k);
    else if (ax >= az) uv.setXY(i, z * k, y * k);
    else uv.setXY(i, x * k, y * k);
  }
  uv.needsUpdate = true;
}

// ------------------------------------------------------------ shader tweaks
// Fabric: lets sunlight glow through the back face (umbrellas, tents, awnings).
export function makeTranslucent(material, amount = 1) {
  material.userData.translucent = amount;
  // The amount is a uniform, so every fabric shares one shader program.
  const uAmt = { value: amount };
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uTrans = U.translucency;
    sh.uniforms.uTransAmt = uAmt;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTrans;\nuniform float uTransAmt;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse += (gl_FrontFacing ? 0.12 : 1.0) * uTransAmt * diffuseColor.rgb * uTrans;`);
  };
  material.customProgramCacheKey = () => 'translucent';
  return material;
}

// ------------------------------------------------------------ materials
const mats = {};
function once(key, fn) { return mats[key] || (mats[key] = fn()); }

export function std(params) { return new THREE.MeshStandardMaterial(params); }

// Weathered stucco (detail version): broad tone variation so the texture
// repeat does not show, faint vertical streaks from rain, and a grime band
// where walls meet the deck and the street. In world space, so neighbouring
// pieces agree. Keeps any shader change the material already makes.
const WEATHER = `
  float wHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }`;
export function weathered(m, strength = 1) {
  if (!DETAIL || m.userData.weathered) return m;
  m.userData.weathered = true;
  m.envMapIntensity = 0.3; // matte lime stucco: little sky sheen on its tops
  m.bumpScale *= 0.5; // a fine trowel texture, not popcorn under grazing lamp light
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWthPos;\nvarying vec3 vWthN;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWthPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWthN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWthPos;\nvarying vec3 vWthN;' + WEATHER)
      // up-facing ledges and arrises: matte lime holds little sky reflection, so no cyan lines along every top edge
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= mix(1.0, 0.35, smoothstep(0.5, 0.9, vWthN.y));\n#include <aomap_fragment>')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float u = vWthPos.x + vWthPos.z;
          float mottle = wNoise(vec2(u, vWthPos.y) * 0.45) * 0.6 + wNoise(vec2(u, vWthPos.y) * 1.7) * 0.4;
          float streak = smoothstep(0.62, 0.92, wNoise(vec2(u * 2.6, vWthPos.y * 0.22))) * smoothstep(0.3, 0.7, wNoise(vec2(u * 0.4, 3.0)));
          float h = vWthPos.y, hs = h + ${DECK.toFixed(2)};
          float grime = (smoothstep(0.5, 0.0, h) * step(-0.02, h) + smoothstep(0.7, 0.0, hs) * step(-0.02, hs)) * (0.6 + 0.4 * mottle);
          float k = (0.92 + 0.16 * mottle) * (1.0 - 0.13 * streak) * (1.0 - 0.22 * grime);
          diffuseColor.rgb *= mix(1.0, k, ${strength.toFixed(2)});
        }`);
  };
  m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|weather'; };
  m.needsUpdate = true;
  return m;
}

export const MAT = {
  get stucco() {
    return once('stucco', () => {
      const t = T.stuccoTextures();
      const m = std({ map: t.map, bumpMap: t.bump, bumpScale: 1.2, roughness: 0.93, color: 0xffffff });
      m.userData.worldUV = t.metersPerTile; m.userData.bevel = 'stone'; return weathered(m);
    });
  },
  get stuccoWarm() {
    return once('stuccoWarm', () => {
      const t = T.stuccoTextures();
      const m = std({ map: t.map, bumpMap: t.bump, bumpScale: 1.2, roughness: 0.93, color: 0xf2e9d8 });
      m.userData.worldUV = t.metersPerTile; m.userData.bevel = 'stone'; return weathered(m);
    });
  },
  get stuccoShade() { // recessed parts read a little darker
    return once('stuccoShade', () => {
      const t = T.stuccoTextures();
      const m = std({ map: t.map, bumpMap: t.bump, bumpScale: 1.2, roughness: 0.95, color: 0xe4ddcd });
      m.userData.worldUV = t.metersPerTile; m.userData.bevel = 'stone'; return weathered(m);
    });
  },
  get pavers() {
    return once('pavers', () => {
      const t = T.paverTextures();
      const m = std({ map: t.map, bumpMap: t.bump, bumpScale: 2.5, roughness: 0.82, color: 0xffffff });
      m.userData.worldUV = t.metersPerTile; return m;
    });
  },
  get coping() {
    return once('coping', () => {
      const t = T.copingTextures();
      const m = std({ map: t.map, bumpMap: t.bump, bumpScale: 2, roughness: 0.75 });
      m.userData.worldUV = t.metersPerTile; m.userData.bevel = 'stone'; return m;
    });
  },
  get granite() {
    return once('granite', () => {
      const t = T.copingTextures();
      const m = std({ map: t.map, roughness: 0.6, color: 0xd8d8d8 });
      m.userData.worldUV = 1.6; m.userData.bevel = 'stone'; return m;
    });
  },
  get iron() { return once('iron', () => std({ color: 0x141414, roughness: 0.45, metalness: 0.7 })); },
  get ironLattice() {
    return once('ironLattice', () => {
      const m = std({ color: 0x141414, roughness: 0.45, metalness: 0.7, alphaMap: T.ironLatticeTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
      m.userData.noAO = true; return m;
    });
  },
  get chrome() { return once('chrome', () => std({ color: 0xe8ecef, roughness: 0.12, metalness: 1 })); },
  get brass() { return once('brass', () => std({ color: 0xc8963e, roughness: 0.32, metalness: 1 })); },
  get whitePaint() { return once('whitePaint', () => { const m = std({ color: 0xf3f1ec, roughness: 0.55 }); m.userData.bevel = 'wood'; return m; }); },
  get creamPaint() { return once('creamPaint', () => { const m = std({ color: 0xe9e2d2, roughness: 0.6 }); m.userData.bevel = 'wood'; return m; }); },
  get fabricWhite() { return once('fabricWhite', () => makeTranslucent(std({ color: 0xf5f3ee, roughness: 0.9, side: THREE.DoubleSide }), 1.2)); },
  get fabricBlack() { return once('fabricBlack', () => makeTranslucent(std({ color: 0x1a1a1b, roughness: 0.85, side: THREE.DoubleSide }), 0.6)); },
  get trimPink() { return once('trimPink', () => std({ color: 0xe09a87, roughness: 0.7 })); },
  get glassDark() { return once('glassDark', () => new THREE.MeshPhysicalMaterial({ color: 0x1b2226, roughness: 0.05, metalness: 0, clearcoat: 1, envMapIntensity: 1.4 })); },
  get terracottaSoil() {
    return once('soil', () => std({ map: T.gravelTexture(), roughness: 1 }));
  },
  get ground() { return once('ground', () => std({ color: 0x6f7462, roughness: 1 })); },
  get asphalt() { return once('asphalt', () => std({ color: 0x4f5152, roughness: 0.95 })); },
};

export function colorMat(hex, rough = 0.7, metal = 0, extra = {}) {
  return once(`c${hex}${rough}${metal}${JSON.stringify(extra)}`, () => std({ color: new THREE.Color(hex), roughness: rough, metalness: metal, ...extra }));
}
export function fabricMat(hex, amount = 1) {
  return once(`f${hex}${amount}`, () => makeTranslucent(std({ color: new THREE.Color(hex), roughness: 0.9, side: THREE.DoubleSide }), amount));
}
export function texMat(key, fn) { return once('t' + key, fn); }

// Warm light glow material (lantern glass, bulbs). Emissive is driven by night.
export function glowMat(hex = '#ffb560', night = 3, day = 0.05, extra = {}) {
  return once(`g${hex}${night}${day}${JSON.stringify(extra)}`, () => {
    const m = std({ color: 0xfff4e0, emissive: new THREE.Color(hex), roughness: 0.4, ...extra });
    m.userData.noShadow = true;
    return nightGlow(m, night, day);
  });
}

// ------------------------------------------------------------ geometry helpers
// Rounded box for cushions, base at y = 0.
export function cushionGeom(w, h, d, r = 0.04) {
  const s = new THREE.Shape();
  const hw = w / 2 - r, hd = d / 2 - r;
  s.moveTo(-hw, -hd); s.lineTo(hw, -hd); s.lineTo(hw, hd); s.lineTo(-hw, hd); s.lineTo(-hw, -hd);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, r, 0);
  return g; // base at y=0
}

// Scalloped valance strip along local X, hanging from y=0 down to -h.
export function valanceGeometry(length, h, scallop = 0.5) {
  const count = Math.max(1, Math.round(length / scallop));
  const g = new THREE.PlaneGeometry(length, h, 1, 1);
  g.translate(0, -h / 2, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * count);
  return g;
}

// Hip roof: rectangle w x d at y=0, rising to height h. Ridge along the longer side.
export function hipRoofGeometry(w, d, h, overhang = 0.4) {
  w += overhang * 2; d += overhang * 2;
  const pos = [], uvs = [];
  const hw = w / 2, hd = d / 2;
  const ridge = Math.max(0, (w - d) / 2), ridgeZ = Math.max(0, (d - w) / 2);
  const A = [-hw, 0, -hd], B = [hw, 0, -hd], C = [hw, 0, hd], D = [-hw, 0, hd];
  const R1 = [-ridge, h, -ridgeZ], R2 = [ridge, h, ridgeZ];
  const R1b = [-ridge, h, ridgeZ], R2b = [ridge, h, -ridgeZ];
  function tri(a, b, c) {
    pos.push(...a, ...b, ...c);
    // project uv on slope plane: u along eave, v along fall line
    const ab = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const ac = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const n = ab.clone().cross(ac).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    let uAxis = up.clone().cross(n).normalize();
    if (uAxis.lengthSq() < 0.1) uAxis.set(1, 0, 0);
    const vAxis = n.clone().cross(uAxis).normalize();
    for (const p of [a, b, c]) {
      const v = new THREE.Vector3(...p);
      uvs.push(v.dot(uAxis) / 1.6, v.dot(vAxis) / 1.6);
    }
  }
  if (w >= d) {
    tri(A, R1, B); tri(B, R1, R2b);   // north (-z) slope: A-B with ridge
    tri(D, C, R1b); tri(C, R2, R1b);  // south
    tri(A, D, R1);                     // west hip
    tri(B, R2, C);                     // east hip
  } else {
    tri(A, R2b, B); tri(D, C, R1b);
    tri(A, D, R1); tri(D, R1b, R1);
    tri(B, R2b, C); tri(C, R2b, R2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  // ensure outward normals: flip triangles whose normal points down
  const p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i += 3) {
    if (nr.getY(i) < 0) {
      for (const k of ['position', 'uv']) {
        const a = g.attributes[k], s = a.itemSize;
        for (let j = 0; j < s; j++) { const t = a.array[(i + 1) * s + j]; a.array[(i + 1) * s + j] = a.array[(i + 2) * s + j]; a.array[(i + 2) * s + j] = t; }
      }
    }
  }
  g.computeVertexNormals();
  return g;
}

export function roofTileMat() {
  return texMat('rooftile', () => {
    const t = T.roofTileTextures();
    return std({ map: t.map, bumpMap: t.bump, bumpScale: 3, roughness: 0.8 });
  });
}

export const deg = THREE.MathUtils.degToRad;
