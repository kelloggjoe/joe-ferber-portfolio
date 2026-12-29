// Fixed architecture: the Moorish-revival hotel wings around the rooftop
// courtyard, the floors below it, the south parapet, and the hotel towers.
import * as THREE from 'three';
import { Parts, MAT, colorMat, glowMat, texMat, makeTranslucent, nightLight, nightGlow, addCollider, DECK,
  hipRoofGeometry, roofTileMat, valanceGeometry, std, mat4, deg } from './common.js?v=66f25ca686';
import * as T from './textures.js?v=96cba8dc51';
import { DETAIL } from './detail.js?v=15af4b2428';
import { roofDetail, archStones, archSoffit } from './detailgeo.js?v=2d5fa029f0';

export const COURT = { minX: -21, maxX: 21, minZ: -17, maxZ: 15 };

// ----------------------------------------------------------------- materials
function windowMats() {
  return texMat('windows', () => {
    const list = [];
    for (let v = 0; v < 3; v++) for (const lit of [false, true]) {
      const map = T.curtainTexture(v);
      // glass: a low-roughness standard material reflects the sky like the
      // clearcoat version did, at a fraction of the cost over whole facades
      const m = new THREE.MeshStandardMaterial({
        map, color: 0xb8b6b0, roughness: 0.18, envMapIntensity: 1.3,
        emissive: new THREE.Color(lit ? 0xffc37a : 0x2a2622), emissiveMap: map,
      });
      nightGlow(m, lit ? 2.2 : 0.05, 0);
      list.push(m);
    }
    return list;
  });
}

function awningValanceMat() {
  return texMat('awningVal', () => makeTranslucent(std({
    map: T.valanceTexture({ fill: '#19191a', trim: '#19191a', pipe: '#e3a08c', style: 'round', band: 0.02 }),
    alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85,
  }), 0.5));
}

// ----------------------------------------------------------------- shapes
function rectPath(P, x, y, w, h) {
  P.moveTo(x, y); P.lineTo(x + w, y); P.lineTo(x + w, y + h); P.lineTo(x, y + h); P.lineTo(x, y);
  return P;
}
function archPath(P, x, y, w, h) {
  const r = w / 2;
  P.moveTo(x, y); P.lineTo(x + w, y); P.lineTo(x + w, y + h - r);
  P.absarc(x + r, y + h - r, r, 0, Math.PI, false);
  P.lineTo(x, y);
  return P;
}
// Moorish ogee (pointed with reverse curves) arch.
function ogeePath(P, x, y, w, h) {
  const spring = h - w * 0.75;
  P.moveTo(x, y); P.lineTo(x + w, y); P.lineTo(x + w, y + spring);
  P.bezierCurveTo(x + w, y + spring + w * 0.45, x + w * 0.55, y + spring + w * 0.35, x + w * 0.5, y + h);
  P.bezierCurveTo(x + w * 0.45, y + spring + w * 0.35, x, y + spring + w * 0.45, x, y + spring);
  P.lineTo(x, y);
  return P;
}
function shapeGeomNormalizedUV(shape, x, y, w, h) {
  const g = new THREE.ShapeGeometry(shape, 12);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - x) / w, (uv.getY(i) - y) / h);
  return g;
}

// ----------------------------------------------------------------- facade
// Local frame: facade face at z=0 facing +z, x in [0, length], y up.
function buildFacade(opts) {
  const {
    length, floors = 4, groundH = 4.4, floorH = 3.5, depth = 14, seed = 1, bay = 3.6,
    awningRate = 0.35, sconces = true, sconceLights = 0, startOffset = 0, parapet = true,
    skip = () => false, topArched = true, entrance = null,
  } = opts;
  const r = T.rng(seed);
  const H = groundH + (floors - 1) * floorH;
  const parts = new Parts();
  const wallShape = new THREE.Shape();
  rectPath(wallShape, 0, 0, length, H);
  const wins = [];
  const nb = Math.floor((length - startOffset) / bay);
  const x0 = startOffset + (length - startOffset - nb * bay) / 2;
  for (let f = 0; f < floors; f++) {
    const base = f === 0 ? 0 : groundH + (f - 1) * floorH;
    for (let b = 0; b < nb; b++) {
      const cx = x0 + (b + 0.5) * bay;
      if (skip(cx, f)) continue;
      let w, h, y, arch = false, kind = 'rect';
      if (f === 0 && entrance != null && Math.abs(cx - entrance) < bay / 2) { w = 2.6; h = 3.7; y = 0.0; arch = true; kind = 'entrance'; }
      else if (f === 0) {
        if (b % 3 === 1) { w = 1.6; h = 3.0; y = 0.02; arch = true; kind = 'door'; }
        else { w = 1.35; h = 2.5; y = 0.75; }
      } else if (f === floors - 1 && topArched) { w = 1.15; h = 2.0; y = base + 0.75; arch = true; }
      else { w = 1.15; h = 1.8; y = base + 0.85; }
      if (f > 0 && r() < 0.06) continue; // a few blind bays, as on the real building
      wins.push({ cx, x: cx - w / 2, y, w, h, arch, kind, floor: f });
      const hole = new THREE.Path();
      (arch ? archPath : rectPath)(hole, cx - w / 2, y, w, h);
      wallShape.holes.push(hole);
    }
  }
  // Facade slab with real openings (gives window reveals and shadows).
  const slab = new THREE.ExtrudeGeometry(wallShape, { depth: 0.38, bevelEnabled: false, curveSegments: 10 });
  slab.translate(0, 0, -0.38);
  parts.add(slab, MAT.stucco);
  // Building body
  parts.box(length, H, depth - 0.38, MAT.stucco, length / 2, H / 2 - 0.01, -0.38 - (depth - 0.38) / 2);
  // Roof deck
  parts.box(length, 0.05, depth, colorMat('#8a857b', 0.9), length / 2, H + 0.02, -depth / 2);
  // Plinth and string course
  parts.box(length, 0.5, 0.07, MAT.stuccoWarm, length / 2, 0.25, 0.035);
  parts.box(length, 0.14, 0.1, MAT.stucco, length / 2, groundH - 0.25, 0.05);

  // Windows
  const wm = windowMats();
  const frame = MAT.whitePaint;
  const awningOn = [];
  for (const wdef of wins) {
    const { x, y, w, h, arch, kind } = wdef;
    if (kind === 'entrance') { addEntrance(parts, x, w, h); continue; }
    const sh = new THREE.Shape();
    (arch ? archPath : rectPath)(sh, x, y, w, h);
    const lit = r() < 0.32 ? 1 : 0;
    const mat = wm[(Math.floor(r() * 3)) * 2 + lit];
    parts.add(shapeGeomNormalizedUV(sh, x, y, w, h), mat, mat4(0, 0, -0.26));
    // frame + muntins
    const fz = -0.235, ft = 0.055, fd = 0.05;
    const straightH = arch ? h - w / 2 : h;
    parts.box(w, ft, fd, frame, x + w / 2, y + ft / 2, fz);
    parts.box(ft, straightH, fd, frame, x + ft / 2, y + straightH / 2, fz);
    parts.box(ft, straightH, fd, frame, x + w - ft / 2, y + straightH / 2, fz);
    if (arch) {
      parts.add(new THREE.TorusGeometry(w / 2 - ft / 2, ft / 2, 4, 18, Math.PI), frame, mat4(x + w / 2, y + straightH, fz));
      parts.box(w, ft * 0.7, fd, frame, x + w / 2, y + straightH, fz);
      for (const a of [Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4]) {
        const l = w / 2;
        parts.box(0.025, l, 0.03, frame, x + w / 2 + Math.cos(a) * l / 2, y + straightH + Math.sin(a) * l / 2, fz, 0, 0, a - Math.PI / 2);
      }
    } else {
      parts.box(w, ft, fd, frame, x + w / 2, y + h - ft / 2, fz);
    }
    // sash split and muntins
    const meet = y + straightH * (kind === 'door' ? 1 : 0.5);
    if (kind !== 'door') parts.box(w, 0.06, 0.06, frame, x + w / 2, meet, fz + 0.01);
    parts.box(0.025, straightH, 0.03, frame, x + w / 2, y + straightH / 2, fz);
    const rows = kind === 'door' ? 4 : 3;
    for (let k = 1; k < rows * (kind === 'door' ? 1 : 2); k++) {
      const yy = y + (straightH * k) / (rows * (kind === 'door' ? 1 : 2));
      parts.box(w, 0.022, 0.03, frame, x + w / 2, yy, fz);
    }
    // sill
    if (kind !== 'door' && DETAIL) windowSill(parts, x + w / 2, y, w);
    else if (kind !== 'door') parts.box(w + 0.22, 0.07, 0.16, MAT.stuccoWarm, x + w / 2, y - 0.035, 0.05);
    // awnings
    const wantAwning = (kind === 'door' && r() < 0.8) || (kind === 'rect' && wdef.floor > 0 && r() < awningRate) || (arch && wdef.floor > 0 && r() < awningRate * 0.6);
    if (wantAwning) awningOn.push(wdef);
  }
  for (const wdef of awningOn) addAwning(parts, wdef.x + wdef.w / 2, wdef.y + wdef.h + 0.12, wdef.w + 0.35);

  // Sconces between ground floor bays
  const lights = [];
  if (sconces) {
    for (let b = 0; b <= nb; b++) {
      const cx = x0 + b * bay;
      if (cx < 0.8 || cx > length - 0.8 || skip(cx, 0) || b % 2 || (entrance != null && Math.abs(cx - entrance) < bay)) continue;
      addSconce(parts, cx, 2.9, 0);
      if (lights.length < sconceLights) lights.push(new THREE.Vector3(cx, 2.75, 0.55));
    }
  }

  if (parapet) addParapet(parts, length, H, bay, x0);
  const group = parts.build();
  for (const p of lights) {
    const L = new THREE.PointLight(0xffb565, 0, 7, 2);
    L.position.copy(p);
    nightLight(L, 4.5, 0);
    group.add(L);
  }
  group.userData.height = H;
  return group;
}

// Guest entrance: tall arched opening with dark wood double doors with glass
// lights, a stone surround, a keystone, a step and a lantern either side.
function addEntrance(parts, x, w, h) {
  const cx = x + w / 2, r = w / 2, spring = h - r;
  const wood = DETAIL ? colorMat('#4a3526', 0.45) : colorMat('#3b2a1f', 0.55);
  const glass = texMat('entranceGlass', () => nightGlow(new THREE.MeshPhysicalMaterial({ color: 0x2a2724, roughness: 0.06, clearcoat: 1, emissive: new THREE.Color(0xffc27a), envMapIntensity: 1.2 }), DETAIL ? 0.16 : 0.5, 0));
  const stone = MAT.stuccoWarm;
  // recessed back plane (dark hall), then doors
  const sh = new THREE.Shape(); archPath(sh, x, 0, w, h);
  parts.add(shapeGeomNormalizedUV(sh, x, 0, w, h), colorMat('#1e1a17', 0.9), mat4(0, 0, -0.37));
  for (const sx of [-1, 1]) {
    const dx = cx + sx * w / 4;
    parts.box(w / 2 - 0.04, spring, 0.07, wood, dx, spring / 2, -0.3);
    for (let k = 0; k < 4; k++) {
      const gw = w / 2 - 0.34, gh = spring * 0.17, gy = 0.95 + k * spring * 0.2;
      parts.box(gw, gh, 0.02, glass, dx, gy, -0.26);
      if (DETAIL) { // glazing beads: a moulding round each light
        parts.box(gw + 0.04, 0.02, 0.025, wood, dx, gy + gh / 2 + 0.01, -0.255); parts.box(gw + 0.04, 0.02, 0.025, wood, dx, gy - gh / 2 - 0.01, -0.255);
        for (const bx of [-1, 1]) parts.box(0.02, gh, 0.025, wood, dx + bx * (gw / 2 + 0.01), gy, -0.255);
      }
    }
    parts.box(0.03, 0.35, 0.04, MAT.brass, cx + sx * 0.09, 1.1, -0.24);
  }
  // fan light over the doors
  const fan = new THREE.Shape(); fan.moveTo(x + 0.06, spring); fan.absarc(cx, spring, r - 0.06, Math.PI, 0, true); fan.lineTo(x + 0.06, spring);
  parts.add(new THREE.ShapeGeometry(fan, 16), glass, mat4(0, 0, DETAIL ? -0.285 : -0.29));
  for (const a of [0.35, 0.75, 1.15, 1.57, 2.0, 2.4, 2.8]) parts.box(0.03, r - 0.1, 0.03, wood, cx + Math.cos(a) * (r - 0.1) / 2, spring + Math.sin(a) * (r - 0.1) / 2, -0.28, 0, 0, a - Math.PI / 2);
  if (DETAIL) parts.box(w, 0.12, 0.07, wood, cx, spring, -0.27); // transom overlaps the fan glass, no light leak
  else parts.box(w, 0.08, 0.06, wood, cx, spring, -0.27);
  // stone surround: pilasters, arch moulding, keystone, step
  for (const sx of [-1, 1]) {
    parts.box(0.34, spring, 0.18, stone, cx + sx * (r + 0.17), spring / 2, 0.07);
    parts.box(0.44, 0.14, 0.24, stone, cx + sx * (r + 0.17), spring + 0.02, 0.08);
  }
  if (DETAIL) {
    // Built arch: wedge stones springing from the imposts, the middle one the
    // key, and stone lining the soffit back through the wall to the doors.
    // the stones run back 46 cm, so their undersides are the soffit and its joints run through the wall
    archStones(parts, cx, spring + 0.09, r + 0.02, { n: 13, depth: 0.46, z: 0.16, band: 0.3, key: 0.14, mat: stone });
  } else {
    parts.add(new THREE.TorusGeometry(r + 0.17, 0.15, 6, 28, Math.PI), stone, mat4(cx, spring + 0.08, 0.07, 0, 0, 0, 1, 1, 0.8));
    parts.box(0.32, 0.5, 0.24, stone, cx, h + 0.2, 0.1);
  }
  parts.box(w + 1.4, 0.12, 0.9, MAT.granite, cx, 0.06, 0.45);
  addSconce(parts, cx - r - 0.75, 2.6, 0, 1.25);
  addSconce(parts, cx + r + 0.75, 2.6, 0, 1.25);
}

// Black scalloped awning with pink piping. Centered at x, top at y, on wall z=0.
function addAwning(parts, x, y, w) {
  const drop = 0.75, proj = 0.8, seg = 8;
  const pos = [], uv = [];
  const P = (t) => [-drop * (0.75 * t + 0.25 * t * t), proj * Math.sin(t * Math.PI / 2) * 0.35 + proj * t * 0.65];
  for (let i = 0; i < seg; i++) {
    const [y0, z0] = P(i / seg), [y1, z1] = P((i + 1) / seg);
    const a = [x - w / 2, y + y0, z0], b = [x + w / 2, y + y0, z0], c = [x + w / 2, y + y1, z1], d = [x - w / 2, y + y1, z1];
    pos.push(...a, ...d, ...b, ...b, ...d, ...c);
    for (let k = 0; k < 6; k++) uv.push(0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  parts.add(g, MAT.fabricBlack);
  // side cheeks
  for (const sx of [-w / 2, w / 2]) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    for (let i = 1; i <= seg; i++) { const [yy, zz] = P(i / seg); s.lineTo(zz, yy); }
    s.lineTo(0, -drop); s.lineTo(0, 0);
    const sg = new THREE.ShapeGeometry(s);
    parts.add(sg, MAT.fabricBlack, mat4(x + sx, y, 0, 0, -Math.PI / 2, 0));
    const pts = [];
    for (let i = 0; i <= seg; i++) { const [yy, zz] = P(i / seg); pts.push(new THREE.Vector3(x + sx, y + yy, zz)); }
    parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.014, 4), MAT.trimPink);
  }
  // valance across the front
  const [yb, zb] = P(1);
  parts.add(valanceGeometry(w, 0.26, 0.32), awningValanceMat(), mat4(x, y + yb + 0.02, zb + 0.005));
  parts.rod([x - w / 2, y + yb, zb + 0.01], [x + w / 2, y + yb, zb + 0.01], 0.015, MAT.trimPink);
  // frame arms
  parts.rod([x - w / 2 + 0.05, y - drop * 0.9, 0], [x - w / 2 + 0.05, y + yb + 0.05, zb - 0.05], 0.008, MAT.iron);
  parts.rod([x + w / 2 - 0.05, y - drop * 0.9, 0], [x + w / 2 - 0.05, y + yb + 0.05, zb - 0.05], 0.008, MAT.iron);
}

// Black iron wall lantern.
export function addSconce(parts, x, y, z, scale = 1) {
  const s = scale;
  parts.box(0.16 * s, 0.3 * s, 0.04 * s, MAT.iron, x, y - 0.05 * s, z + 0.02 * s);
  parts.rod([x, y + 0.05 * s, z + 0.03], [x, y + 0.12 * s, z + 0.3 * s], 0.015 * s, MAT.iron);
  const lz = z + 0.32 * s;
  parts.box(0.2 * s, 0.03 * s, 0.2 * s, MAT.iron, x, y - 0.2 * s, lz);
  parts.box(0.15 * s, 0.3 * s, 0.15 * s, glowMat('#ffb15c', 3.5, 0.0), x, y - 0.04 * s, lz);
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.box(0.02 * s, 0.32 * s, 0.02 * s, MAT.iron, x + dx * 0.085 * s, y - 0.04 * s, lz + dz * 0.085 * s);
  parts.add(new THREE.ConeGeometry(0.16 * s, 0.16 * s, 4), MAT.iron, mat4(x, y + 0.2 * s, lz, 0, Math.PI / 4, 0));
  parts.sphere(0.025 * s, MAT.iron, x, y + 0.3 * s, lz, 6);
  parts.add(new THREE.ConeGeometry(0.05 * s, 0.1 * s, 4), MAT.iron, mat4(x, y - 0.27 * s, lz, Math.PI, 0, 0));
}

// Crenellated parapet with a frieze of blind arches, corbels and piers.
function addParapet(parts, length, H, bay, x0) {
  const ph = 1.35;
  parts.box(length, 0.28, 0.34, MAT.stucco, length / 2, H - 0.12, 0.06);
  // corbel table
  for (let x = 0.45; x < length - 0.2; x += 0.9) {
    parts.box(0.24, 0.17, 0.2, MAT.stucco, x, H - 0.34, 0.1);
    parts.box(0.16, 0.16, 0.14, MAT.stucco, x, H - 0.5, 0.07);
  }
  // blind-arch frieze: front skin with arch-shaped recesses
  const skin = new THREE.Shape();
  rectPath(skin, 0, 0, length, ph);
  for (let x = 0.45; x < length - 0.3; x += 0.9) {
    const hole = new THREE.Path();
    archPath(hole, x - 0.21, 0.28, 0.42, 0.66);
    skin.holes.push(hole);
  }
  const sk = new THREE.ExtrudeGeometry(skin, { depth: 0.1, bevelEnabled: false, curveSegments: 6 });
  parts.add(sk, MAT.stucco, mat4(0, H, 0.06));
  parts.box(length, ph, 0.32, MAT.stuccoShade, length / 2, H + ph / 2, -0.1);
  // cap and merlons
  parts.box(length, 0.12, 0.5, MAT.stucco, length / 2, H + ph + 0.06, 0.0);
  for (let x = 0.45; x < length - 0.2; x += 0.9) parts.box(0.42, 0.2, 0.44, MAT.stucco, x, H + ph + 0.22, 0.0);
  // piers every two bays
  for (let x = x0; x <= length - 0.4 + 1e-6; x += bay * 2) {
    const px = Math.min(Math.max(x, 0.5), length - 0.5);
    parts.box(0.95, ph + 1.4, 0.6, MAT.stucco, px, H + (ph + 1.4) / 2 - 0.55, 0.12);
    parts.box(1.1, 0.16, 0.74, MAT.stucco, px, H + ph + 0.93, 0.12);
    parts.box(0.6, 0.22, 0.5, MAT.stucco, px, H + ph + 1.12, 0.12);
    parts.box(0.75, 0.3, 0.5, MAT.stucco, px, H - 0.85, 0.12);
    parts.box(0.5, 0.25, 0.4, MAT.stucco, px, H - 1.12, 0.1);
  }
}

// ----------------------------------------------------------------- towers
function addTower(parent, x, z, w, d, baseY, h, roofH, seed) {
  if (DETAIL) return addTowerDetail(parent, x, z, w, d, baseY, h, roofH, seed);
  const parts = new Parts();
  parts.box(w, h, d, MAT.stucco, 0, baseY + h / 2, 0);
  const r = T.rng(seed);
  // arched windows on each face
  const faces = [[0, d / 2 + 0.01, 0], [0, -d / 2 - 0.01, Math.PI], [w / 2 + 0.01, 0, Math.PI / 2], [-w / 2 - 0.01, 0, -Math.PI / 2]];
  for (const [fx, fz, ry] of faces) {
    const span = Math.abs(ry) === Math.PI / 2 ? d : w;
    const n = Math.max(2, Math.floor(span / 2.2));
    for (let i = 0; i < n; i++) for (let k = 0; k < Math.floor(h / 3.4); k++) {
      const sh = new THREE.Shape();
      const ww = 0.9, hh = 1.8, xx = -span / 2 + (i + 0.5) * span / n - ww / 2, yy = baseY + 0.8 + k * 3.4;
      archPath(sh, xx, yy, ww, hh);
      const mat = windowMats()[(i + k) % 3 * 2 + (r() < 0.3 ? 1 : 0)];
      parts.add(shapeGeomNormalizedUV(sh, xx, yy, ww, hh), mat, mat4(fx, 0, fz, 0, ry, 0));
    }
  }
  parts.box(w + 0.3, 0.3, d + 0.3, MAT.stucco, 0, baseY + h - 0.15, 0);
  // corbelled eave
  for (let i = -w / 2 + 0.3; i <= w / 2 - 0.3; i += 0.6) {
    parts.box(0.18, 0.2, 0.25, MAT.stucco, i, baseY + h - 0.4, d / 2 + 0.1);
    parts.box(0.18, 0.2, 0.25, MAT.stucco, i, baseY + h - 0.4, -d / 2 - 0.1);
  }
  parts.add(hipRoofGeometry(w, d, roofH, 0.7), roofTileMat(), mat4(0, baseY + h, 0));
  const g = parts.build();
  g.position.set(x, 0, z);
  parent.add(g);
}

// Stone sill (detail version): it slopes out so water runs off, stands
// proud of the wall, and has a drip groove under its front edge.
// One piece in section (z out from the wall, y up): the top falls 2 cm to
// the front so rain runs off, 4 cm nose, and a drip notch under the nose so
// water drops clear of the wall. Its back runs into the wall.
let sillShape = null;
function windowSill(parts, cx, y, w) {
  if (!sillShape) {
    sillShape = new THREE.Shape();
    [[-0.04, 0], [0.17, -0.02], [0.17, -0.06], [0.15, -0.06], [0.15, -0.052], [0.142, -0.052], [0.142, -0.06], [-0.04, -0.06]]
      .forEach(([z, yy], i) => (i ? sillShape.lineTo(z, yy) : sillShape.moveTo(z, yy)));
    sillShape.closePath();
  }
  const L = w + 0.2;
  const g = new THREE.ExtrudeGeometry(sillShape, { depth: L, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 1 });
  g.translate(0, 0, -L / 2);
  parts.add(g, MAT.stucco, mat4(cx, y, 0, 0, -Math.PI / 2, 0));
}

// Arched casement leaf (half the opening), hinged at its outer jamb.
// Returns {frame, glass} geometries in the face frame.
function leafGeoms(x0, x1, y, h, r, cxArch, inset) {
  const left = x0 < cxArch;
  const spring = y + h - r;
  const outline = (t) => {
    const P = new THREE.Shape();
    const xo = left ? x0 + t : x1 - t, xi = left ? cxArch - t / 2 : cxArch + t / 2;
    const rr = r - t, top = spring + Math.sqrt(Math.max(0, rr * rr - (t / 2) * (t / 2)));
    const aIn = Math.atan2(top - spring, xi - cxArch), aOut = left ? Math.PI : 0;
    P.moveTo(xo, y + t); P.lineTo(xi, y + t); P.lineTo(xi, top);
    P.absarc(cxArch, spring, rr, aIn, aOut, !left ? true : false);
    P.lineTo(xo, y + t);
    return P;
  };
  const outer = outline(0.005), inner = outline(inset);
  const ring = outline(0.005);
  ring.holes.push(new THREE.Path(inner.getPoints(12).reverse()));
  const frame = new THREE.ExtrudeGeometry(ring, { depth: 0.045, bevelEnabled: false, curveSegments: 12 });
  frame.translate(0, 0, -0.0225);
  const glass = new THREE.ShapeGeometry(inner, 12);
  const uv = glass.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - x0) / (x1 - x0), (uv.getY(i) - y) / h);
  void outer;
  return { frame, glass };
}

// Tower (detail version): walls with real arched openings through their
// thickness, windows set back behind a stop with two casement leaves (some
// open on their hinges), stone sills, and an eave with soffit, rafter tails,
// tile ends and hip caps instead of a paper-thin roof edge.
function addTowerDetail(parent, x, z, w, d, baseY, h, roofH, seed) {
  const parts = new Parts();
  const r = T.rng(seed);
  const T0 = 0.4; // wall thickness
  parts.box(w - 2 * T0 + 0.02, h, d - 2 * T0 + 0.02, MAT.stuccoShade, 0, baseY + h / 2, 0);
  const wm = windowMats();
  const dark = colorMat('#1d1916', 0.95);
  const frameM = texMat('towerFrame', () => { const m = MAT.whitePaint.clone(); m.userData = { ...MAT.whitePaint.userData }; m.color = new THREE.Color('#d9d2c3'); return m; });
  const clear = [false, true].map((lit) => texMat('clearGlass' + lit, () => { const m = new THREE.MeshPhysicalMaterial({ color: 0x3a4246, metalness: 0, roughness: 0.04, ior: 1.5, specularIntensity: 1, envMapIntensity: 2.2, emissive: new THREE.Color(lit ? 0x8a5a2a : 0x000000) }); nightGlow(m, lit ? 1.0 : 0, 0); return m; }));
  const roomBack = texMat('towerRoomBack', () => { const m = std({ map: T.curtainTexture(1), color: 0x5a5650, roughness: 0.9 }); return m; });
  const faces = [[0, d / 2, 0, w, w], [0, -d / 2, Math.PI, w, w], [w / 2, 0, Math.PI / 2, d, d - 2 * T0], [-w / 2, 0, -Math.PI / 2, d, d - 2 * T0]];
  for (const [fx, fz, ry, span, slabLen] of faces) {
    const face = mat4(fx, 0, fz, 0, ry, 0);
    const n = Math.max(2, Math.floor(span / 2.2));
    const wall = new THREE.Shape();
    rectPath(wall, -slabLen / 2, baseY, slabLen, h);
    const wins = [];
    let anyLit = false;
    for (let i = 0; i < n; i++) for (let k = 0; k < Math.floor(h / 3.4); k++) {
      const ww = 0.9, hh = 1.8, xx = -span / 2 + (i + 0.5) * span / n - ww / 2, yy = baseY + 0.8 + k * 3.4;
      wins.push({ xx, yy, ww, hh, lit: r() < 0.3 ? 1 : 0, v: (i + k) % 3, open: r() < 0.22, clear: r() < 0.5 });
      wall.holes.push(archPath(new THREE.Path(), xx, yy, ww, hh));
      anyLit = anyLit || wins[wins.length - 1].lit;
    }
    if (!anyLit && wins.length) wins[Math.floor(wins.length / 2)].lit = 1; // every face has someone home at night
    const slab = new THREE.ExtrudeGeometry(wall, { depth: T0, bevelEnabled: false, curveSegments: 10 });
    slab.translate(0, 0, -T0);
    parts.add(slab, MAT.stucco, face);
    const fp = new Parts(); // this face, in its own frame (facade at z = 0, facing +z)
    for (const W of wins) {
      const { xx, yy, ww, hh } = W, cx = xx + ww / 2, rr = ww / 2;
      // dark room behind the opening, then the window frame on its stop
      const back = new THREE.Shape(); archPath(back, xx, yy, ww, hh);
      fp.add(shapeGeomNormalizedUV(back, xx, yy, ww, hh), W.clear ? (W.lit ? wm[W.v * 2 + 1] : roomBack) : dark, mat4(0, 0, -T0 + 0.03)); // the room: curtains at the back of it
      // the reveal: lined in shaded stucco, so the depth reads against the lit face
      const rev = new THREE.Shape(); archPath(rev, xx - 0.01, yy, ww + 0.02, hh + 0.01);
      rev.holes.push(archPath(new THREE.Path(), xx + 0.004, yy, ww - 0.008, hh - 0.004));
      fp.add(new THREE.ExtrudeGeometry(rev, { depth: T0 - 0.04, bevelEnabled: false, curveSegments: 10 }), MAT.stuccoShade, mat4(0, 0, -T0 + 0.03));
      const fz0 = -0.2, ft = 0.06;
      const straight = hh - rr;
      fp.box(ft, straight, 0.09, frameM, xx + ft / 2, yy + straight / 2, fz0 - 0.02);
      fp.box(ft, straight, 0.09, frameM, xx + ww - ft / 2, yy + straight / 2, fz0 - 0.02);
      fp.box(ww, ft, 0.09, frameM, cx, yy + ft / 2, fz0 - 0.02);
      { const hs = new THREE.Shape(); hs.absarc(0, 0, rr, 0, Math.PI, false); hs.lineTo(-(rr - ft), 0); hs.absarc(0, 0, rr - ft, Math.PI, 0, true); hs.closePath();
        const hg = new THREE.ExtrudeGeometry(hs, { depth: 0.09, bevelEnabled: false, curveSegments: 16 }); hg.translate(0, 0, -0.045);
        fp.add(hg, frameM, mat4(cx, yy + straight, fz0 - 0.02)); } // arched head, same square section as the jambs
      // two leaves in front of the stop; an open one swings out on its jamb hinges
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? xx + ft : cx, x1 = side < 0 ? cx : xx + ww - ft;
        const { frame, glass } = leafGeoms(x0, x1, yy + ft, hh - ft * 1.5, rr - ft, cx, 0.05);
        const hingeX = side < 0 ? x0 : x1;
        const ang = W.open ? side * deg(38 + r() * 30) : 0;
        const swing = mat4(hingeX, 0, fz0 + 0.05).multiply(mat4(0, 0, 0, 0, ang, 0)).multiply(mat4(-hingeX, 0, 0));
        fp.add(frame, frameM, swing);
        fp.add(glass, W.clear ? clear[W.lit] : wm[W.v * 2 + W.lit], swing.clone().multiply(mat4(0, 0, -0.008)));
        for (const hy of [yy + 0.3, yy + straight - 0.2]) fp.add(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), MAT.iron, mat4(hingeX, hy, fz0 + 0.05));
      }
      windowSill(fp, cx, yy, ww);
    }
    for (const [m, list] of fp.byMat) for (const g of list) parts.add(g, m, face);
  }
  parts.box(w + 0.3, 0.3, d + 0.3, MAT.stucco, 0, baseY + h - 0.15, 0);
  for (let i = -w / 2 + 0.3; i <= w / 2 - 0.3; i += 0.6) {
    parts.box(0.18, 0.2, 0.25, MAT.stucco, i, baseY + h - 0.4, d / 2 + 0.1);
    parts.box(0.18, 0.2, 0.25, MAT.stucco, i, baseY + h - 0.4, -d / 2 - 0.1);
  }
  parts.add(hipRoofGeometry(w, d, roofH, 0.7), roofTileMat(), mat4(0, baseY + h, 0));
  const roof = new Parts();
  roofDetail(roof, w + 0.3, d + 0.3, roofH, 0.55, { frieze: MAT.stucco, friezeInset: 0.32 }); // frieze on the wall line, so the cornice ledge shows
  for (const [m, list] of roof.byMat) for (const g of list) parts.add(g, m, mat4(0, baseY + h, 0));
  const g = parts.build();
  g.position.set(x, 0, z);
  parent.add(g);
}

// ----------------------------------------------------------------- assemble
export function buildArchitecture(scene, quality) {
  const root = new THREE.Group();
  root.name = 'architecture';
  const sconceLights = quality === 'low' ? 0 : 3;

  // Layout follows the walkthrough video: tall hotel wings on three sides
  // (west behind the pavilion, north, east facing the pavilion across the
  // pool) and a low side to the south with the bar and the cabanas.

  // North wing: courtyard face on z = -17, from x = -21 to 21.
  const north = buildFacade({ length: 42, floors: 4, depth: 14, seed: 3, sconceLights, entrance: 3.0 }); // guest entrance in the north-west corner, right of the pavilion
  north.position.set(-21, 0, -17);
  root.add(north);
  const H = north.userData.height;
  // Upper setback storey along the north wing
  const upper = buildFacade({ length: 30, floors: 1, groundH: 3.6, depth: 7, seed: 9, sconces: false, awningRate: 0.2, topArched: true });
  upper.position.set(-12, H + 0.02, -23);
  root.add(upper);

  // West wing (behind the raised pavilion): faces east (+x), z = 30 to -17.
  const west = buildFacade({ length: 47, floors: 4, depth: 14, seed: 5, sconceLights, awningRate: 0.4 });
  west.position.set(-21, 0, 30);
  west.rotation.y = Math.PI / 2;
  root.add(west);

  // East wing (lounger rows run along it): faces west (-x), z = -17 to 30.
  const east = buildFacade({ length: 47, floors: 4, depth: 14, seed: 7, sconceLights, awningRate: 0.45 });
  east.position.set(21, 0, -17);
  east.rotation.y = -Math.PI / 2;
  root.add(east);

  // Towers with red tile hip roofs (one rises behind the pavilion)
  addTower(root, -28, -2, 8, 8, H, 6.5, 3.2, 11);
  addTower(root, -27, -24, 7, 7, H, 3.6, 2.6, 12);
  addTower(root, 28, -24, 7.5, 7.5, H, 4.5, 2.8, 13);

  // Low parapet along the whole south side: behind the bar it is the white
  // wall in the walkthrough video; past it the deck drops a full storey-and-a-
  // half to King Street, so only roofs, palm crowns and Flagler College show.
  const wall = new Parts();
  wall.box(42.4, 1.7, 0.35, MAT.stuccoWarm, 0, 0.85, 15.2);
  wall.box(42.6, 0.1, 0.5, MAT.coping, 0, 1.75, 15.2);
  for (let x = -20; x <= 20; x += 5) {
    wall.box(0.5, 2.0, 0.5, MAT.stuccoWarm, x, 1.0, 15.2);
    wall.box(0.62, 0.1, 0.62, MAT.coping, x, 2.05, 15.2);
  }
  root.add(wall.build());

  // The floors under the deck: the hotel block from the street up to the
  // pool level, with rows of windows on its outer faces.
  const podiumMat = texMat('podium', () => {
    const m = std({ map: T.drawnTexture('podiumFacade', 512, 512, (g, W, Hh) => {
      g.fillStyle = '#ece6d8'; g.fillRect(0, 0, W, Hh);
      const r = T.rng(5);
      for (let i = 0; i < 9000; i++) { const v = 220 + r() * 25; g.fillStyle = `rgba(${v},${v - 4},${v - 14},0.35)`; g.fillRect(r() * W, r() * Hh, 2, 2); }
      g.fillStyle = '#ded6c4'; g.fillRect(0, Hh * 0.47, W, 10);      // floor line
      for (const [y0, arch] of [[44, true], [300, false]]) for (const x0 of [74, 330]) {
        const w = 108, h = 150;
        g.fillStyle = '#f7f4ec'; g.fillRect(x0 - 8, y0 - 8, w + 16, h + 16);
        if (arch) { g.beginPath(); g.arc(x0 + w / 2, y0 - 8, w / 2 + 8, Math.PI, 0); g.fill(); }
        const grd = g.createLinearGradient(x0, 0, x0 + w, 0);
        grd.addColorStop(0, '#3a3d3e'); grd.addColorStop(0.5, '#56595a'); grd.addColorStop(1, '#353839');
        g.fillStyle = grd; g.fillRect(x0, y0, w, h);
        if (arch) { g.beginPath(); g.arc(x0 + w / 2, y0, w / 2, Math.PI, 0); g.fill(); }
        g.fillStyle = '#f7f4ec'; g.fillRect(x0 + w / 2 - 3, y0, 6, h); g.fillRect(x0, y0 + h / 2 - 3, w, 6);
        g.fillStyle = '#d9d1bf'; g.fillRect(x0 - 14, y0 + h + 6, w + 28, 10);  // sill
      }
    }, { wrap: true }), roughness: 0.9 });
    m.userData.worldUV = 7.5; return m;
  });
  const podium = new Parts();
  // Solid under the wings; under the courtyard only the outer wall, so the
  // pool basin stays open.
  podium.box(72, DECK, 24.8, podiumMat, 0, -DECK / 2, -29.6);        // under the north wing
  podium.box(14.8, DECK, 47.4, podiumMat, -28.6, -DECK / 2, 6.5);    // under the west wing
  podium.box(14.8, DECK, 47.4, podiumMat, 28.6, -DECK / 2, 6.5);     // under the east wing
  podium.box(42.4, DECK, 0.4, podiumMat, 0, -DECK / 2, 15.2);        // under the south parapet
  podium.box(72.4, 0.35, 0.3, MAT.stucco, 0, -0.2, 15.55);          // cornice under the parapet
  root.add(podium.build());

  // Walk-mode colliders for the buildings and the wall
  addCollider(-60, 60, -60, -17.2);        // north wing
  addCollider(-60, -21.2, -60, 60);        // west wing
  addCollider(20.8, 60, -60, 60);          // east wing
  addCollider(-60, 60, 14.85, 60);         // loggia and garden wall
  scene.add(root);
  return root;
}
