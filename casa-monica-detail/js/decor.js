// Data-driven decor. Each entry in decor.json is built by the builder named
// by its "type". See DECOR.md for the schema and every builder's params.
import * as THREE from 'three';
import { shared, cushionGeom, Parts, MAT, U, std, colorMat, fabricMat, glowMat, texMat, makeTranslucent, nightLight,
  addLocalCollider, colliders, floors, mat4, valanceGeometry, hipRoofGeometry, deg } from './common.js?v=66f25ca686';
import * as T from './textures.js?v=96cba8dc51';
import * as P from './plants.js?v=f8dd3086a8';
import { DETAIL } from './detail.js?v=85408405a8';
import { wovenSeat, twistedRope } from './detailgeo.js?v=2d5fa029f0';
// The wedding decorations live in their own files but are imported here
// directly, so the code that builds the layout always has every type.
import { celebrationBuilders } from './celebration.js?v=3207443d14';
import { weekendBuilders } from './weekend.js?v=e358aaa9e2';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ----------------------------------------------------------------- shared bits
export { cushionGeom };

function fabricTex(key, map, amount = 1, extra = {}) {
  return texMat('fab' + key, () => makeTranslucent(std({ map, roughness: 0.9, side: THREE.DoubleSide, ...extra }), amount));
}

// Ornamental iron railing from A to B (points at walking level), height h.
function ironRail(parts, A, B, h = 0.95, posts = true) {
  const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B);
  const len = a.distanceTo(b);
  const top = (p) => [p.x, p.y + h, p.z];
  parts.rod(top(a), top(b), 0.022, MAT.iron, 6);
  const mid = (p, y) => [p.x, p.y + y, p.z];
  parts.rod(mid(a, h - 0.26), mid(b, h - 0.26), 0.012, MAT.iron, 4);
  parts.rod(mid(a, 0.08), mid(b, 0.08), 0.012, MAT.iron, 4);
  // lattice band between the two upper rails
  const dir = b.clone().sub(a);
  const horiz = new THREE.Vector3(dir.x, 0, dir.z);
  const hl = horiz.length();
  const ang = Math.atan2(-dir.z, dir.x);
  const slope = Math.atan2(dir.y, hl);
  const band = new THREE.PlaneGeometry(hl, 0.24, 1, 1);
  const uv = band.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.max(1, Math.round(hl / 0.9)));
  // shear for stairs
  const p = band.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + p.getX(i) * Math.tan(slope));
  const c = a.clone().add(b).multiplyScalar(0.5);
  parts.add(band, MAT.ironLattice, mat4(c.x, c.y + h - 0.13, c.z, 0, ang, 0));
  // balusters
  const n = Math.max(2, Math.round(len / 0.13));
  for (let i = 0; i <= n; i++) {
    const q = a.clone().lerp(b, i / n);
    parts.rod([q.x, q.y + 0.08, q.z], [q.x, q.y + h - 0.26, q.z], i % 6 === 0 ? 0.018 : 0.008, MAT.iron, 4);
  }
  if (posts) for (const q of [a, b]) {
    parts.box(0.05, h + 0.06, 0.05, MAT.iron, q.x, q.y + (h + 0.06) / 2, q.z);
    parts.sphere(0.04, MAT.iron, q.x, q.y + h + 0.08, q.z, 8);
  }
}

// Scalloped valance strip from A to B (world-ish local points) hanging height h.
function valance(parts, A, B, h, mat, scallop = 0.5) {
  const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B);
  const len = a.distanceTo(b);
  const g = valanceGeometry(len, h, scallop);
  const ang = Math.atan2(-(b.z - a.z), b.x - a.x);
  const c = a.clone().add(b).multiplyScalar(0.5);
  parts.add(g, mat, mat4(c.x, c.y, c.z, 0, ang, 0));
}

function valanceMat(fill, trim, style = 'ogee', band = 0.08, pipe = null) {
  return texMat(`val${fill}${trim}${style}${band}${pipe}`, () => makeTranslucent(std({
    map: T.valanceTexture({ fill, trim, style, band, pipe }), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85,
  }), 1));
}

// Square pyramid (or rectangular) canopy surface with uv: u along edge, v from apex (0) to edge (1).
function pyramidCanopy(w, d, rise, { uRepeat = 1, sag = 0.04, segA = 8, segB = 12 } = {}) {
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const pos = [], uv = [];
  for (let s = 0; s < 4; s++) {
    const [ax, az] = corners[s], [bx, bz] = corners[(s + 1) % 4];
    const V = (a, b) => {
      const ex = ax + (bx - ax) * b, ez = az + (bz - az) * b;
      const y = rise * (1 - a) - sag * Math.abs(Math.sin(2 * Math.PI * b)) * a;
      return [ex * a, y, ez * a];
    };
    for (let i = 0; i < segA; i++) for (let j = 0; j < segB; j++) {
      const a0 = i / segA, a1 = (i + 1) / segA, b0 = j / segB, b1 = (j + 1) / segB;
      const q = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
      for (const k of [0, 2, 1, 0, 3, 2]) {
        pos.push(...V(q[k][0], q[k][1]));
        uv.push(q[k][1] * uRepeat, 1 - q[k][0]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // make normals face up
  const n = g.attributes.normal;
  let sum = 0; for (let i = 0; i < n.count; i++) sum += n.getY(i);
  if (sum < 0) { for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
  return g;
}

// Valance strip for edge s of a square canopy of side `size` whose edge sags
// by `sag` between the corner and mid ribs (matches pyramidCanopy).
function sagValance(size, height, sag, s, drop, uRepeat) {
  const C = [[-size / 2, -size / 2], [size / 2, -size / 2], [size / 2, size / 2], [-size / 2, size / 2]];
  const [ax, az] = C[s], [bx, bz] = C[(s + 1) % 4];
  const ox = Math.sign(ax + bx) || 0, oz = Math.sign(az + bz) || 0; // outward
  const n = 24, pos = [], uv = [];
  const strip = (y0, y1, out0, out1, v0, v1) => {
    for (let i = 0; i < n; i++) {
      const q = [i / n, (i + 1) / n].map((b) => {
        const x = ax + (bx - ax) * b, z = az + (bz - az) * b, top = height - sag * Math.abs(Math.sin(2 * Math.PI * b));
        return { b, x, z, top };
      });
      const P = (k, y, o) => [q[k].x + ox * o, q[k].top + y, q[k].z + oz * o];
      const A = P(0, y0, out0), B = P(1, y0, out0), Cc = P(1, y1, out1), D = P(0, y1, out1);
      pos.push(...A, ...D, ...B, ...B, ...D, ...Cc);
      const u0 = q[0].b * uRepeat, u1 = q[1].b * uRepeat;
      uv.push(u0, v0, u0, v1, u1, v0, u1, v0, u0, v1, u1, v1);
    }
  };
  strip(0, -drop, 0.002, 0.018, 1, 0);                    // the hanging cloth
  strip(-drop, -drop + 0.028, 0.02, 0.022, 0.02, 0.2);   // hem turned up on the outside
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// Rope tie-back (detail version): a three-strand rope wrapped twice round
// the gathered curtain, knotted on the outside, two whipped tails hanging.
function ropeTieback(parts, x, z, y, r, _curtain, outward) {
  const mat = colorMat('#d9ccb0', 0.9); // natural cotton cord, not the curtain's green
  const pts = [];
  const a0 = outward;
  for (let i = 0; i <= 64; i++) { const t = i / 64, a = a0 + t * Math.PI * 4; pts.push(new THREE.Vector3(x + Math.cos(a) * r, y - 0.025 + t * 0.05, z + Math.sin(a) * r)); }
  twistedRope(parts, new THREE.CatmullRomCurve3(pts), { strands: 3, r: 0.013, twist: 0.05, mat, seg: 110, radial: 6 });
  const kx = x + Math.cos(a0) * (r + 0.012), kz = z + Math.sin(a0) * (r + 0.012);
  // an overhand knot (a trefoil path), not a cluster of beads
  const kp = [];
  for (let i = 0; i <= 48; i++) { const t = i / 48 * Math.PI * 2; kp.push(new THREE.Vector3(kx + (Math.sin(t) + 2 * Math.sin(2 * t)) * 0.006 * Math.cos(a0), y + (Math.cos(t) - 2 * Math.cos(2 * t)) * 0.006, kz + (Math.sin(t) + 2 * Math.sin(2 * t)) * 0.006 * Math.sin(a0) + (-Math.sin(3 * t)) * 0.006)); }
  parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(kp, true), 64, 0.0085, 6, true), mat);
  for (const side of [-1, 1]) {
    const tx = -Math.sin(a0) * side * 0.02, tz = Math.cos(a0) * side * 0.02;
    const tail = [0, 0.3, 0.7, 1].map((t) => new THREE.Vector3(kx + tx + Math.cos(a0) * 0.02 * t, y - 0.01 - t * (0.2 + side * 0.03), kz + tz + Math.sin(a0) * 0.02 * t));
    twistedRope(parts, new THREE.CatmullRomCurve3(tail), { strands: 3, r: 0.011, twist: 0.05, mat, seg: 20, radial: 5 });
    const e = tail[3];
    parts.cyl(0.0085, 0.0085, 0.03, colorMat('#e9e4d8', 0.8), e.x, e.y + 0.012, e.z, 8); // whipping at the end
    parts.cyl(0.006, 0.009, 0.025, mat, e.x, e.y - 0.012, e.z, 6);
  }
}

// ----------------------------------------------------------------- builders
// one table of builders for the whole page (see `shared` in common.js)
export const builders = shared.builders || (shared.builders = {});

// Chaise lounger: dark green metal frame, salmon sling. Head at -z, foot at +z.
builders.lounger = (p = {}) => {
  const { color = '#ecb6a4', frame = '#1e3a2d', backAngle = 38, towel = false, length = 2.0, width = 0.72 } = p;
  const parts = new Parts();
  const fm = colorMat(frame, 0.4, 0.5);
  const sling = texMat('sling' + color, () => {
    const t = T.slingTexture(color); t.repeat.set(10, 10);
    return std({ map: t, roughness: 0.85, side: THREE.DoubleSide });
  });
  const L = length, W = width, sh = 0.36;
  for (const sx of [-1, 1]) {
    parts.box(0.035, 0.05, L, fm, sx * W / 2, sh, 0);
    parts.box(0.035, 0.035, L - 0.1, fm, sx * W / 2, 0.02, 0);
    parts.box(0.035, sh, 0.035, fm, sx * W / 2, sh / 2, L / 2 - 0.08);
    parts.box(0.035, sh, 0.035, fm, sx * W / 2, sh / 2, -L / 2 + 0.25);
  }
  parts.box(W, 0.03, 0.03, fm, 0, sh, L / 2 - 0.02);
  parts.box(W, 0.03, 0.03, fm, 0, 0.12, L / 2 - 0.08);
  parts.box(W - 0.03, 0.012, L * 0.6, sling, 0, sh + 0.005, L * 0.2);
  const hz = -L * 0.1, bl = L * 0.4;
  const hinge = mat4(0, sh, hz, deg(backAngle), 0, 0);
  const add = (geo, m, local) => parts.add(geo, m, hinge.clone().multiply(local));
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.035, 0.045, bl), fm, mat4(sx * W / 2, 0.02, -bl / 2));
  add(new THREE.BoxGeometry(W, 0.035, 0.035), fm, mat4(0, 0.02, -bl));
  add(new THREE.BoxGeometry(W - 0.03, 0.012, bl), sling, mat4(0, 0.025, -bl / 2));
  // back support strut
  parts.rod([0, 0.15, hz - 0.35], [0, sh + Math.sin(deg(backAngle)) * bl * 0.55, hz - Math.cos(deg(backAngle)) * bl * 0.55], 0.012, fm, 4);
  if (towel) add(new THREE.CylinderGeometry(0.075, 0.075, W - 0.12, 12), colorMat('#f6f4ef', 0.95), mat4(0, 0.1, -bl + 0.12, 0, 0, Math.PI / 2));
  const g = parts.build();
  g.userData.collider = { w: W + 0.05, d: L };
  return g;
};

// Small round side table with a perforated base.
builders.sideTable = (p = {}) => {
  const { color = '#d29a82', base = '#d9d6cf', height = 0.5 } = p;
  const parts = new Parts();
  parts.cyl(0.26, 0.26, 0.03, colorMat(color, 0.6), 0, height, 0, 28);
  const perf = texMat('perf' + base, () => {
    const t = T.perforatedTexture(); t.repeat.set(6, 3);
    return std({ color: new THREE.Color(base), alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.6 });
  });
  perf.userData.noAO = true;
  parts.add(new THREE.CylinderGeometry(0.2, 0.2, height - 0.02, 24, 1, true), perf, mat4(0, (height - 0.02) / 2, 0));
  parts.cyl(0.21, 0.21, 0.02, colorMat(base, 0.4, 0.6), 0, 0.01, 0, 24);
  const g = parts.build();
  g.userData.collider = { w: 0.5, d: 0.5 };
  return g;
};

// Square market umbrella, striped panels, cream pole, round weighted base.
builders.umbrella = (p = {}) => {
  const { size = 2.7, height = 2.45, rise = 0.5, colors = ['#11513c', '#f4f2ec'], stripes = 14,
    pole = '#ece8de', base = '#f0efea', light = true } = p;
  const parts = new Parts();
  const fab = fabricTex('umb' + colors.join(), T.stripeTexture(colors), 1.4);
  parts.add(pyramidCanopy(size, size, rise, { uRepeat: stripes / colors.length, sag: 0.05 }), fab, mat4(0, height, 0));
  if (DETAIL) {
    // The valance hangs from the canopy edge as the fabric actually sits:
    // pulled up at the corners and rib ends, sagging between them, with a
    // turned-up hem of doubled cloth along the bottom.
    for (let s = 0; s < 4; s++) parts.add(sagValance(size, height, 0.05, s, 0.13, stripes / colors.length), fab);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, r = k % 2 ? size / 2 * Math.SQRT2 : size / 2;
      parts.sphere(0.014, colorMat(pole, 0.35, 0.5), Math.cos(a) * r * 0.985, height - 0.025, Math.sin(a) * r * 0.985, 6); // rib tip caps
    }
  }
  // straight valance on each edge
  for (let s = 0; s < (DETAIL ? 0 : 4); s++) {
    const g = new THREE.PlaneGeometry(size, 0.13);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * stripes / colors.length);
    parts.add(g, fab, mat4(Math.sin(s * Math.PI / 2) * size / 2, height - 0.065, Math.cos(s * Math.PI / 2) * size / 2, 0, s * Math.PI / 2, 0));
  }
  const pm = colorMat(pole, 0.35, 0.5);
  parts.cyl(0.024, 0.026, height + rise + 0.05, pm, 0, (height + rise + 0.05) / 2, 0, 10);
  parts.sphere(0.04, pm, 0, height + rise + 0.09, 0, 8);
  // ribs to corners and edge midpoints, struts from the runner
  const hub = height + rise - 0.06, runner = height - 0.35;
  parts.cyl(0.05, 0.05, 0.08, pm, 0, hub, 0, 10);
  parts.cyl(0.045, 0.045, 0.1, pm, 0, runner, 0, 10);
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    const r = k % 2 ? size / 2 * Math.SQRT2 : size / 2;
    const ex = Math.cos(a) * r, ez = Math.sin(a) * r;
    parts.rod([0, hub, 0], [ex * 0.98, height - 0.03, ez * 0.98], 0.011, pm, 4);
    parts.rod([0, runner, 0], [ex * 0.5, height + rise * 0.5 - 0.06, ez * 0.5], 0.008, pm, 4);
  }
  if (light) parts.cyl(0.045, 0.045, 0.02, glowMat('#cfefff', 1.1, 0), 0, hub - 0.06, 0, 16);
  // weighted base
  const prof = [[0, 0], [0.34, 0], [0.36, 0.03], [0.33, 0.09], [0.12, 0.13], [0.06, 0.16], [0, 0.16]].map(([x, y]) => new THREE.Vector2(x, y));
  parts.add(new THREE.LatheGeometry(prof, 32), colorMat(base, 0.45), null);
  const g = parts.build();
  g.userData.collider = { w: 0.6, d: 0.6 };
  return g;
};

// Tapered terracotta planter with a plant.
builders.planter = (p = {}) => {
  const { plant = 'christmasPalm', height = 0.95, diameter = 1.0, color = '#ad7552', seed = 1, plantHeight, plantSize } = p;
  const parts = new Parts();
  const tm = texMat('pot' + color + DETAIL, () => {
    const m = std({ map: T.terracottaTexture(color), roughness: DETAIL ? 0.9 : 0.8 });
    if (DETAIL) { m.bumpMap = m.map; m.bumpScale = 0.5; }
    if (DETAIL) { // fired clay: a pale salt bloom at the foot, slightly darker at the base where water sits
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vPotY;\nvarying vec2 vPotXZ;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvPotY = position.y; vPotXZ = position.xz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPotY;\nvarying vec2 vPotXZ;').replace('#include <map_fragment>', `#include <map_fragment>
          float ang = atan(vPotXZ.y, vPotXZ.x);
          float patchy = smoothstep(0.1, 0.8, sin(ang * 7.0 + vPotY * 30.0) * 0.5 + sin(ang * 13.0 - vPotY * 55.0) * 0.3 + 0.4);
          float bloom = smoothstep(0.10, 0.01, vPotY) * patchy;
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.85, 1.0, smoothstep(0.0, 0.05, vPotY)), vec3(0.78, 0.72, 0.64), bloom * 0.5);`);
      };
      m.customProgramCacheKey = () => 'potBloom';
    }
    return m;
  });
  const R = diameter / 2, rb = R * 0.62;
  const prof = [new THREE.Vector2(0, 0), new THREE.Vector2(rb, 0)];
  for (let i = 1; i <= 10; i++) { const t = i / 10; prof.push(new THREE.Vector2(rb + (R - rb) * Math.pow(t, 0.8), t * height)); }
  prof.push(new THREE.Vector2(R - 0.035, height), new THREE.Vector2(R - 0.04, height - 0.08));
  parts.add(new THREE.LatheGeometry(prof, 36), tm);
  if (DETAIL) parts.add(new THREE.TorusGeometry(R - 0.02, 0.03, 8, 48), tm, mat4(0, height - 0.015, 0, Math.PI / 2, 0, 0)); // rolled rim
  parts.add(new THREE.CircleGeometry(R - 0.04, 28), MAT.terracottaSoil, mat4(0, height - 0.07, 0, -Math.PI / 2, 0, 0));
  const g = parts.build();
  let pl = null;
  const top = height - 0.07;
  if (plant === 'christmasPalm') pl = P.christmasPalm({ height: plantHeight ?? 2.4, seed, stems: p.stems ?? 3 });
  else if (plant === 'agave') pl = P.agave({ size: plantSize ?? 0.9, seed });
  else if (plant === 'ladyPalm') pl = P.ladyPalm({ height: plantHeight ?? 1.6, seed });
  else if (plant === 'cordyline') pl = P.spikes({ size: plantSize ?? 1.0, seed, color: p.leafColor ?? '#7b3f37' });
  else if (plant === 'shrub') pl = P.shrub({ w: diameter, h: plantHeight ?? 0.9, d: diameter, seed });
  if (pl) { pl.position.y = top; g.add(pl); }
  g.userData.collider = { w: diameter, d: diameter };
  return g;
};

// Cabana: white platform, salmon daybed, white/green peaked canopy, tied curtains.
builders.cabana = (p = {}) => {
  const { width = 3.4, depth = 2.3, height = 2.5, rise = 1.0, cushion = '#e6a48f', canopy = '#f4f2ec', trim = '#14513d',
    curtain = '#f6f4ef', pillow = '#d9ccb4' } = p;
  const parts = new Parts();
  const plank = texMat('plank', () => { const t = T.plankTexture('#f1eee8'); t.repeat.set(2, 1); const m = std({ map: t, roughness: 0.6 }); m.userData.bevel = 'wood'; return m; });
  parts.box(width, 0.32, depth, plank, 0, 0.16, 0);
  parts.box(width + 0.04, 0.04, depth + 0.04, MAT.whitePaint, 0, 0.33, 0);
  const cm = colorMat(cushion, 0.95);
  parts.add(cushionGeom(width - 0.25, 0.24, depth - 0.3, 0.06), cm, mat4(0, 0.35, 0.05));
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (width - 0.4) / 3;
    parts.add(cushionGeom((width - 0.5) / 3, 0.5, 0.2, 0.07), cm, mat4(x, 0.55, -depth / 2 + 0.28, deg(-12), 0, 0));
  }
  const pm = texMat('pil' + pillow, () => std({ map: T.pillowTexture(pillow), roughness: 0.95 }));
  for (const [x, rz] of [[-0.9, 0.1], [-0.35, -0.08], [0.55, 0.12], [1.05, -0.05]]) parts.add(cushionGeom(0.45, 0.38, 0.14, 0.06), pm, mat4(x, 0.58, -depth / 2 + 0.48, deg(-18), 0, rz));
  // posts
  const posts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [sx * (width / 2 - 0.06), sz * (depth / 2 - 0.06)]);
  for (const [x, z] of posts) parts.box(0.1, height, 0.1, MAT.whitePaint, x, height / 2, z);
  // frame and canopy
  parts.box(width, 0.08, 0.08, MAT.whitePaint, 0, height, -depth / 2 + 0.06);
  parts.box(width, 0.08, 0.08, MAT.whitePaint, 0, height, depth / 2 - 0.06);
  const band = T.bandTexture([[0, trim], [0.3, '#f6f4ee'], [0.33, trim], [0.36, canopy]]);
  const canM = fabricTex('cab' + canopy + trim, band, 1.2);
  if (DETAIL) canM.shadowSide = THREE.DoubleSide; // no sun leaking through the canopy seams onto the mattress
  parts.add(pyramidCanopy(width + 0.3, depth + 0.3, rise, { sag: 0.03 }), canM, mat4(0, height + 0.02, 0));
  const valM = texMat('cabval' + trim, () => makeTranslucent(std({ map: T.bandTexture([[0, trim], [0.85, '#f6f4ee'], [0.92, trim]]), side: THREE.DoubleSide, roughness: 0.9 }), 0.8));
  const hw = (width + 0.3) / 2, hd = (depth + 0.3) / 2;
  valance(parts, [-hw, height + 0.02, hd], [hw, height + 0.02, hd], 0.38, valM, 10);
  valance(parts, [hw, height + 0.02, -hd], [-hw, height + 0.02, -hd], 0.38, valM, 10);
  valance(parts, [-hw, height + 0.02, -hd], [-hw, height + 0.02, hd], 0.38, valM, 10);
  valance(parts, [hw, height + 0.02, hd], [hw, height + 0.02, -hd], 0.38, valM, 10);
  const fin = colorMat(trim, 0.5);
  parts.sphere(0.07, fin, 0, height + rise + 0.07, 0, 10);
  parts.add(new THREE.ConeGeometry(0.03, 0.25, 8), fin, mat4(0, height + rise + 0.25, 0));
  // tied curtains at each post: a fluted lathe pinched at the tie
  const curM = fabricTex('cur' + curtain + trim, T.bandTexture([[0, trim], [0.16, curtain], [0.5, trim], [0.62, curtain]], false), 1.3);
  const prof = [];
  const tieY = 1.25;
  for (let i = 0; i <= 20; i++) {
    const y = 0.34 + (height - 0.34) * (i / 20);
    let r = y < tieY ? 0.07 + 0.11 * Math.pow((tieY - y) / (tieY - 0.34), 0.7) : 0.07 + 0.12 * Math.pow((y - tieY) / (height - tieY), 0.6);
    prof.push(new THREE.Vector2(r, y));
  }
  const lathe = new THREE.LatheGeometry(prof, 28);
  const lp = lathe.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), z = lp.getZ(i), a = Math.atan2(z, x), f = 1 + 0.14 * Math.sin(a * 9);
    lp.setX(i, x * f); lp.setZ(i, z * f);
  }
  lathe.computeVertexNormals();
  for (const [x, z] of posts) {
    parts.add(lathe, curM, mat4(x, 0, z));
    if (DETAIL) ropeTieback(parts, x, z, tieY, 0.083, fin, Math.atan2(z, x));
    else parts.add(new THREE.TorusGeometry(0.075, 0.018, 6, 16), fin, mat4(x, tieY, z, Math.PI / 2, 0, 0));
  }
  // a brass lantern hanging under the peak, lit at night
  parts.rod([0, height + rise * 0.6, 0], [0, height - 0.15, 0], 0.006, MAT.brass, 4);
  moroccanLantern(parts, 0, height - 0.95, 0, 0.7);
  const g = parts.build();
  const L = new THREE.PointLight(0xffb15e, 0, 7, 1.6);
  L.position.set(0, height - 0.7, 0.2); nightLight(L, 4.5, 0); g.add(L);
  g.userData.collider = { w: width, d: depth };
  g.userData.floor = { w: width - 0.2, d: depth - 0.2, h: 0.33 };
  return g;
};

// Moroccan brass lantern (hexagonal, pierced). Returns nothing; adds into parts.
function moroccanLantern(parts, x, yBottom, z, s = 1, lightRef = null) {
  const brassPierced = texMat('pierced', () => {
    const t = T.piercedTexture(); t.repeat.set(3, 2);
    const m = std({ color: 0xc08a3a, metalness: 1, roughness: 0.35, alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide });
    m.userData.noAO = true; return m;
  });
  const prof = [[0.0, 0], [0.04, 0.02], [0.07, 0.12], [0.16, 0.22], [0.18, 0.45], [0.15, 0.58], [0.1, 0.66], [0.13, 0.7], [0.05, 0.8], [0.02, 0.92]]
    .map(([r, y]) => new THREE.Vector2(r * s, y * s));
  const outer = new THREE.LatheGeometry(prof, 6);
  parts.add(outer, brassPierced, mat4(x, yBottom, z));
  const glow = glowMat('#ffab4a', 4.2, 0.15, { transparent: false });
  const inner = new THREE.LatheGeometry(prof.map(v => new THREE.Vector2(v.x * 0.78, v.y)), 6);
  parts.add(inner, glow, mat4(x, yBottom, z));
  parts.add(new THREE.ConeGeometry(0.03 * s, 0.18 * s, 6), MAT.brass, mat4(x, yBottom - 0.07 * s, z, Math.PI, 0, 0));
  parts.add(new THREE.TorusGeometry(0.025 * s, 0.006 * s, 4, 10), MAT.brass, mat4(x, yBottom + 0.95 * s, z));
}

// Pool bar: green zellige counter, marble top, green LED, woven stools,
// scalloped canopy with patterned underside and hanging brass lanterns.
builders.bar = (p = {}) => {
  const { length = 7.5, canopyLength = 11, canopyDepth = 5.6, canopyHeight = 3.5, tile = '#1f8a5e', trim = '#1f4a3a',
    stools = 6, lanterns = 3, led = '#39ff88', underside = '#c4452c' } = p;
  const parts = new Parts();
  const z0 = 0;
  const zel = texMat('zellige' + tile, () => {
    const t = T.zelligeTextures(tile);
    const m = std({ map: t.map, roughnessMap: t.roughness, bumpMap: t.bump, bumpScale: 3, roughness: 1, metalness: 0.05, envMapIntensity: 1.3 });
    m.userData.worldUV = t.metersPerTile; m.userData.bevel = 'tile'; return m;
  });
  const marble = texMat('marble', () => {
    const t = T.marbleTexture(); const m = std({ map: t, roughness: 0.18 }); m.userData.bevel = 'stone';
    // detail version: real Carrara veins are soft warm grey, not navy
    if (DETAIL) {
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, 0.3) * vec3(1.0, 0.99, 0.97); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.92, 0.9), 0.25); }`); };
      m.customProgramCacheKey = () => 'marbleSoft';
    }
    return m;
  });
  // counter with returns
  parts.box(length, 1.0, 0.55, zel, 0, 0.5, z0);
  parts.box(0.55, 1.0, 1.6, zel, -length / 2 + 0.275, 0.5, z0 - 1.05);
  parts.box(0.55, 1.0, 1.6, zel, length / 2 - 0.275, 0.5, z0 - 1.05);
  parts.box(length + 0.14, 0.07, 0.78, marble, 0, 1.035, z0 + 0.06);
  parts.box(0.8, 0.07, 1.7, marble, -length / 2 + 0.33, 1.035, z0 - 1.05);
  parts.box(0.8, 0.07, 1.7, marble, length / 2 - 0.33, 1.035, z0 - 1.05);
  const ledM = glowMat(led, 5, 0.9);
  parts.box(length, 0.02, 0.02, ledM, 0, 0.985, z0 + 0.3);
  parts.box(length, 0.04, 0.03, colorMat('#101511', 0.6), 0, 0.04, z0 + 0.29);
  // back bar: cabinet + shelves + bottles
  const bz = z0 - 2.15;
  parts.box(length - 0.8, 0.95, 0.55, zel, 0, 0.475, bz);
  parts.box(length - 0.7, 0.05, 0.62, marble, 0, 0.97, bz);
  // Low back wall, as in the Soltana bar photo: the view opens above it.
  parts.box(length - 0.6, 1.85, 0.08, DETAIL ? MAT.stuccoWarm : colorMat('#e9e1cf', 0.9), 0, 0.925, bz - 0.32); // detail: the same trowelled, weathered stucco as the walls round it
  parts.box(length - 0.5, 0.06, 0.16, marble, 0, 1.88, bz - 0.32);
  parts.box(length - 1.0, 0.12, 0.22, marble, 0, 1.03, bz - 0.16); // riser for a second row of bottles
  // bottles on the back counter and shelves
  const bottleMats = ['#7a3d12', '#a8651c', '#2f5e33', '#d9e4dc', '#22375e', '#8b1c25'].map(c => texMat('bottle' + c, () => DETAIL ? new THREE.MeshPhysicalMaterial({ color: new THREE.Color(c).multiplyScalar(c === '#d9e4dc' ? 0.8 : 0.45), roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 2.0 }) : std({ color: new THREE.Color(c), roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 })));
  const bprof = [[0, 0], [0.035, 0], [0.037, 0.02], [0.037, 0.2], [0.03, 0.24], [0.013, 0.27], [0.013, 0.33], [0, 0.33]].map(([r, y]) => new THREE.Vector2(r, y));
  const bottle = new THREE.LatheGeometry(bprof, DETAIL ? 16 : 10);
  const br = T.rng(41);
  for (const [y, zOff] of [[0.995, 0.1], [1.09, -0.16]]) {
    for (let x = -length / 2 + 0.9; x < length / 2 - 0.9; x += 0.09 + br() * 0.05) {
      if (y < 1 && Math.abs(x) < 0.6) continue;
      const sc = 0.8 + br() * 0.35;
      parts.add(bottle, bottleMats[Math.floor(br() * bottleMats.length)], mat4(x, y, bz + zOff + (br() - 0.5) * 0.06, 0, 0, 0, sc, sc, sc));
    }
  }
  const brassSconce = (x) => { parts.box(0.32, 0.22, 0.04, MAT.brass, x, 1.6, bz - 0.27); parts.box(0.26, 0.16, 0.02, glowMat('#ffb760', 4, 0.2), x, 1.6, bz - 0.24); };
  brassSconce(-length / 4); brassSconce(length / 4);
  // stools
  const rat = texMat('rattan', () => { const t = T.rattanTexture('#c29a62'); t.repeat.set(2, 2); return std({ map: t, roughness: 0.9 }); });
  const sf = colorMat('#1b1d1b', 0.4, 0.6);
  // Detail version: the seat is woven from flat cane strips over and under
  // each other inside a frame, the edge wrapped with two twisted strands.
  let weave = null;
  if (DETAIL) {
    weave = new Parts();
    const cane = texMat('cane', () => std({ color: 0xb08a52, roughness: 0.55 }));
    const caneDark = texMat('caneRim', () => std({ color: 0x6e5030, roughness: 0.6 }));
    const caneWeft = texMat('caneWeft', () => std({ color: 0x94703f, roughness: 0.55 }));
    wovenSeat(weave, 0.4, 0.34, { mat: cane, weftMat: caneWeft, rimMat: caneDark });
  }
  for (let i = 0; i < stools; i++) {
    const x = -length / 2 + 0.7 + i * (length - 1.4) / Math.max(1, stools - 1);
    const sz = z0 + 0.75;
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.box(0.025, 0.72, 0.025, sf, x + dx * 0.18, 0.36, sz + dz * 0.16);
    parts.box(0.4, 0.02, 0.02, sf, x, 0.28, sz + 0.16); parts.box(0.4, 0.02, 0.02, sf, x, 0.28, sz - 0.16);
    if (weave) {
      for (const dz of [-0.17, 0.17]) parts.box(0.415, 0.025, 0.025, sf, x, 0.73, sz + dz);
      for (const dx of [-0.195, 0.195]) parts.box(0.025, 0.025, 0.38, sf, x + dx, 0.73, sz);
      for (const [m, list] of weave.byMat) for (const g of list) parts.add(g, m, mat4(x, 0.748, sz));
    } else parts.add(cushionGeom(0.44, 0.06, 0.38, 0.02), rat, mat4(x, 0.72, sz));
  }
  // canopy
  const cz = z0 - 2.6 + canopyDepth / 2;
  const posts = [[-canopyLength / 2 + 0.2, z0 - 2.5], [canopyLength / 2 - 0.2, z0 - 2.5], [-canopyLength / 2 + 0.2, z0 - 2.6 + canopyDepth - 0.2], [canopyLength / 2 - 0.2, z0 - 2.6 + canopyDepth - 0.2], [0, z0 - 2.6 + canopyDepth - 0.2]];
  for (const [x, z] of posts) parts.cyl(0.07, 0.08, canopyHeight, MAT.whitePaint, x, canopyHeight / 2, z, 12);
  const under = texMat('barUnder' + underside + canopyLength, () => { const t = T.floralTexture('#efe6d6', underside, '#36573f').clone(); t.needsUpdate = true; t.repeat.set(canopyLength / 2.2, canopyDepth / 2.2); return std({ map: t, roughness: 0.9, side: THREE.FrontSide }); });
  const top = MAT.fabricWhite;
  parts.add(new THREE.PlaneGeometry(canopyLength, canopyDepth), under, mat4(0, canopyHeight - 0.012, cz, Math.PI / 2, 0, 0));
  parts.add(new THREE.PlaneGeometry(canopyLength, canopyDepth), top, mat4(0, canopyHeight + 0.05, cz, -Math.PI / 2, 0, 0));
  parts.box(canopyLength, 0.06, canopyDepth, MAT.whitePaint, 0, canopyHeight + 0.025, cz);
  const vm = valanceMat('#f5f2ea', trim, 'ogee', 0.07);
  const hw = canopyLength / 2, f = z0 - 2.6 + canopyDepth, b = z0 - 2.6;
  valance(parts, [-hw, canopyHeight + 0.06, f], [hw, canopyHeight + 0.06, f], 0.6, vm, 1.1);
  valance(parts, [-hw, canopyHeight + 0.06, b], [-hw, canopyHeight + 0.06, f], 0.6, vm, 1.1);
  valance(parts, [hw, canopyHeight + 0.06, f], [hw, canopyHeight + 0.06, b], 0.6, vm, 1.1);
  // lanterns
  const lights = [];
  for (let i = 0; i < lanterns; i++) {
    const x = (i - (lanterns - 1) / 2) * (length / lanterns);
    const z = z0 - 0.4, yb = 2.25;
    parts.rod([x, canopyHeight, z], [x, yb + 0.95, z], 0.008, MAT.brass, 4);
    moroccanLantern(parts, x, yb, z, 0.85);
    lights.push([x, yb + 0.35, z]);
  }
  // brass table lamp on the counter
  moroccanLantern(parts, -length / 2 + 0.6, 1.07, z0 + 0.05, 0.55);
  const g = parts.build();
  for (const [x, y, z] of lights) {
    const L = new THREE.PointLight(0xffa24a, 0, 9, 2);
    L.position.set(x, y, z); nightLight(L, 5, 0); g.add(L);
  }
  const gl = new THREE.PointLight(0x3dff8a, 0, 3.5, 2);
  gl.position.set(0, 0.6, z0 + 0.8); nightLight(gl, 2.2, 0); g.add(gl);
  g.userData.colliders = [{ cx: 0, cz: z0 - 0.7, w: length + 0.2, d: 2.3 }, { cx: 0, cz: bz, w: length, d: 0.8 }];
  return g;
};

// Wrought-iron candle chandelier.
function chandelier(parts, x, y, z, s = 1) {
  const im = MAT.iron;
  const cand = colorMat('#f3eee2', 0.6);
  const flame = glowMat('#ffb352', 12, 0.4);
  parts.rod([x, y + 0.9 * s, z], [x, y - 0.25 * s, z], 0.018 * s, im, 6);
  parts.sphere(0.07 * s, im, x, y - 0.25 * s, z, 8);
  parts.sphere(0.05 * s, im, x, y + 0.25 * s, z, 8);
  const tiers = [[8, 0.55, 0], [5, 0.3, 0.35]];
  for (const [n, R, dy] of tiers) for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + dy;
    const c = Math.cos(a), sn = Math.sin(a);
    const pts = [[0, -0.15 + dy, 0], [0.25 * R, -0.3 + dy, 0], [0.75 * R, -0.12 + dy, 0], [R, 0.05 + dy, 0]].map(([r, yy]) => new THREE.Vector3(x + c * r * s, y + yy * s, z + sn * r * s));
    parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.012 * s, 4), im);
    const tip = pts[3];
    parts.cyl(0.035 * s, 0.025 * s, 0.04 * s, im, tip.x, tip.y, tip.z, 8);
    parts.cyl(0.016 * s, 0.016 * s, 0.12 * s, cand, tip.x, tip.y + 0.08 * s, tip.z, 6);
    parts.add(new THREE.ConeGeometry(0.012 * s, 0.04 * s, 6), flame, mat4(tip.x, tip.y + 0.165 * s, tip.z));
    // iron leaves along the arm
    const mid = pts[1];
    parts.add(new THREE.SphereGeometry(0.05 * s, 6, 4), im, mat4(mid.x, mid.y, mid.z, 0, -a, 0.6, 1, 0.3, 0.6));
  }
}

// Raised tented pavilion with stairs, iron railings, draped ceiling and a
// porch canopy over the stairs. Local: platform centred, stairs toward +z.
builders.pavilion = (p = {}) => {
  const { width = 13, depth = 7.2, platformHeight = 1.4, tentHeight = 3.3, roofRise = 1.7, stairWidth = 3.2,
    stairOffset = 0, steps = 5, porchDepth = 4.4, chandeliers = 4, trim = '#121212', drape = true, porch = true } = p;
  const parts = new Parts();
  const W = width, D = depth, pH = platformHeight;
  // platform
  parts.box(W, pH - 0.05, D, MAT.stuccoWarm, 0, (pH - 0.05) / 2, 0);
  parts.box(W + 0.1, 0.06, D + 0.1, MAT.coping, 0, pH - 0.03, 0);
  parts.box(W - 0.1, 0.02, D - 0.1, MAT.pavers, 0, pH + 0.005, 0);
  // brass plaque on the platform front (video f1)
  parts.box(0.75, 0.32, 0.04, MAT.brass, stairOffset + stairWidth / 2 + 3.2, pH * 0.62, D / 2 + 0.03);
  // stairs
  const rise = pH / steps, run = 0.36;
  const s0 = D / 2;
  for (let k = 1; k <= steps; k++) {
    const zc = s0 + (steps - k) * run + run / 2;
    parts.box(stairWidth, k * rise, run, MAT.granite, stairOffset, k * rise / 2, zc);
  }
  const sEnd = s0 + steps * run;
  // cheek walls
  for (const sx of [-1, 1]) {
    const x = stairOffset + sx * (stairWidth / 2 + 0.15);
    const sh = new THREE.Shape();
    sh.moveTo(s0, 0); sh.lineTo(sEnd + 0.05, 0); sh.lineTo(sEnd + 0.05, 0.35); sh.lineTo(s0, pH + 0.35); sh.lineTo(s0, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false });
    parts.add(g, MAT.stuccoWarm, mat4(x + 0.15, 0, 0, 0, -Math.PI / 2, 0));
  }
  // stair railings (on the cheek walls + one down the middle)
  for (const sx of [-1, 0, 1]) {
    const x = stairOffset + sx * (stairWidth / 2 + 0.15);
    const lift = sx === 0 ? 0 : 0.35;
    ironRail(parts, [x, pH + lift, s0 - 0.05], [x, lift + 0.0, sEnd], 0.9, true);
  }
  // perimeter balustrade (front split by the stair opening)
  const e = 0.1, top = pH;
  const fl = stairOffset - stairWidth / 2 - 0.3, fr = stairOffset + stairWidth / 2 + 0.3;
  ironRail(parts, [-W / 2 + e, top, D / 2 - e], [fl, top, D / 2 - e]);
  ironRail(parts, [fr, top, D / 2 - e], [W / 2 - e, top, D / 2 - e]);
  ironRail(parts, [-W / 2 + e, top, -D / 2 + e], [-W / 2 + e, top, D / 2 - e]);
  ironRail(parts, [W / 2 - e, top, D / 2 - e], [W / 2 - e, top, -D / 2 + e]);
  // tent posts
  const eave = pH + tentHeight;
  const nx = Math.max(2, Math.round(W / 3.2));
  for (let i = 0; i <= nx; i++) {
    const x = -W / 2 + 0.25 + i * (W - 0.5) / nx;
    for (const z of [-D / 2 + 0.25, D / 2 - 0.25]) parts.cyl(0.08, 0.09, tentHeight, MAT.whitePaint, x, pH + tentHeight / 2, z, 12);
    if (i > 0 && i < nx) parts.cyl(0.06, 0.06, tentHeight + roofRise * 0.6, MAT.whitePaint, x, pH + (tentHeight + roofRise * 0.6) / 2, 0, 10);
  }
  for (const x of [-W / 2 + 0.25, W / 2 - 0.25]) parts.cyl(0.08, 0.09, tentHeight, MAT.whitePaint, x, pH + tentHeight / 2, 0, 12);
  // roof
  parts.add(hipRoofGeometry(W, D, roofRise, 0.25), MAT.fabricWhite, mat4(0, eave, 0));
  // ruched, draped ceiling
  if (drape) {
    const dm = texMat('drape', () => { const t = T.drapeTexture(); t.repeat.set(W * 3, 1); return std({ map: t, roughness: 0.95, side: THREE.DoubleSide }); });
    const g = new THREE.PlaneGeometry(W - 0.3, D - 0.3, 160, 40);
    g.rotateX(Math.PI / 2);
    const pos = g.attributes.position;
    const bayX = (W - 0.3) / nx, bayZ = (D - 0.3) / 2;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + (W - 0.3) / 2, z = pos.getZ(i) + (D - 0.3) / 2;
      const fx = (x % bayX) / bayX, fz = (z % bayZ) / bayZ;
      const sag = 0.45 * Math.sin(Math.PI * fx) * (0.35 + 0.65 * Math.sin(Math.PI * fz));
      const ruche = 0.035 * Math.sin(x * 38) * (0.4 + Math.sin(Math.PI * fx));
      pos.setY(i, -sag - ruche + 0.15);
    }
    g.computeVertexNormals();
    parts.add(g, dm, mat4(0, eave - 0.12, 0));
  }
  // valance around the eave, black ogee trim
  const vm = valanceMat('#f6f4ef', trim, 'ogee', 0.1);
  const ow = W / 2 + 0.25, od = D / 2 + 0.25;
  valance(parts, [-ow, eave + 0.05, od], [ow, eave + 0.05, od], 0.5, vm, 0.62);
  valance(parts, [ow, eave + 0.05, -od], [-ow, eave + 0.05, -od], 0.5, vm, 0.62);
  valance(parts, [-ow, eave + 0.05, -od], [-ow, eave + 0.05, od], 0.5, vm, 0.62);
  valance(parts, [ow, eave + 0.05, od], [ow, eave + 0.05, -od], 0.5, vm, 0.62);
  // rolled side walls under the valance, and the white back wall
  for (const z of [-D / 2 + 0.2]) parts.add(new THREE.PlaneGeometry(W - 0.4, tentHeight), MAT.fabricWhite, mat4(0, pH + tentHeight / 2, z));
  parts.cyl(0.09, 0.09, D - 0.5, MAT.fabricWhite, -W / 2 + 0.2, eave - 0.45, 0, 10, Math.PI / 2, 0, 0);
  parts.cyl(0.09, 0.09, D - 0.5, MAT.fabricWhite, W / 2 - 0.2, eave - 0.45, 0, 10, Math.PI / 2, 0, 0);
  parts.cyl(0.09, 0.09, W - 0.5, MAT.fabricWhite, 0, eave - 0.45, D / 2 - 0.2, 10, 0, 0, Math.PI / 2);
  // chandeliers
  const lights = [];
  for (let i = 0; i < chandeliers; i++) {
    const x = (i - (chandeliers - 1) / 2) * (W / chandeliers);
    chandelier(parts, x, eave - 1.0, 0, 1.0);
    if (i === Math.floor((chandeliers - 1) / 2) || i === Math.ceil((chandeliers - 1) / 2) + (chandeliers % 2 ? 1 : 0)) lights.push([x, eave - 0.35, 0.8]); // high under the drape, beside (not inside) a post
  }
  // porch canopy over the stairs with a floral underside
  if (porch) {
    const pz0 = D / 2 + 0.25, pz1 = D / 2 + porchDepth;
    const ph = eave;
    const pw = Math.min(W, stairWidth + 7);
    const flor = texMat('floral' + pw + porchDepth, () => { const t = T.floralTexture().clone(); t.needsUpdate = true; t.repeat.set(pw / 2.6, porchDepth / 2.6); return std({ map: t, roughness: 0.9 }); });
    parts.add(new THREE.PlaneGeometry(pw, porchDepth - 0.25), flor, mat4(stairOffset, ph - 0.02, (pz0 + pz1) / 2, Math.PI / 2, 0, 0));
    parts.add(new THREE.PlaneGeometry(pw, porchDepth - 0.25), MAT.fabricWhite, mat4(stairOffset, ph + 0.1, (pz0 + pz1) / 2, -Math.PI / 2 + 0.06, 0, 0));
    for (const x of [stairOffset - pw / 2 + 0.1, stairOffset + pw / 2 - 0.1, stairOffset - pw / 6, stairOffset + pw / 6]) parts.cyl(0.07, 0.08, ph, MAT.whitePaint, x, ph / 2, pz1 - 0.1, 12);
    valance(parts, [stairOffset - pw / 2, ph + 0.05, pz1], [stairOffset + pw / 2, ph + 0.05, pz1], 0.5, vm, 0.62);
    valance(parts, [stairOffset - pw / 2, ph + 0.05, pz0], [stairOffset - pw / 2, ph + 0.05, pz1], 0.5, vm, 0.62);
    valance(parts, [stairOffset + pw / 2, ph + 0.05, pz1], [stairOffset + pw / 2, ph + 0.05, pz0], 0.5, vm, 0.62);
  }
  const g = parts.build();
  for (const [x, y, z] of lights) {
    const L = new THREE.PointLight(0xffa860, 0, 16, 1.4);
    L.position.set(x, y, z); nightLight(L, 3.2, 0); g.add(L);
  }
  // walk mode: platform + stairs are floors; railings and platform walls block.
  g.userData.floors = [
    { cx: 0, cz: 0, w: W - 0.2, d: D, h: () => pH },
    { cx: stairOffset, cz: (s0 - 0.15 + sEnd) / 2, w: stairWidth, d: sEnd - s0 + 0.15, h: (lx, lz) => pH * THREE.MathUtils.clamp((sEnd - lz) / (sEnd - s0), 0, 1) },
  ];
  g.userData.colliders = [
    { cx: (-W / 2 + fl) / 2, cz: D / 2 - 0.1, w: fl + W / 2, d: 0.2 }, { cx: (fr + W / 2) / 2, cz: D / 2 - 0.1, w: W / 2 - fr, d: 0.2 },
    { cx: -W / 2 + 0.1, cz: 0, w: 0.2, d: D }, { cx: W / 2 - 0.1, cz: 0, w: 0.2, d: D },
    { cx: stairOffset - stairWidth / 2 - 0.15, cz: (s0 + sEnd) / 2, w: 0.3, d: sEnd - s0 }, { cx: stairOffset + stairWidth / 2 + 0.15, cz: (s0 + sEnd) / 2, w: 0.3, d: sEnd - s0 },
  ];
  g.userData.platform = { w: W, d: D, h: pH };
  return g;
};

// Green metal bistro chair with rattan seat. Faces +z.
function bistroChair(parts, x, z, rot, color = '#244634') {
  const fm = colorMat(color, 0.45, 0.5);
  const rat = texMat('rattanL', () => { const t = T.rattanTexture('#d3b98a'); t.repeat.set(2, 2); return std({ map: t, roughness: 0.9 }); });
  const M = mat4(x, 0, z, 0, rot, 0);
  const add = (geo, m, local) => parts.add(geo, m, M.clone().multiply(local));
  const box = (w, h, d, m, px, py, pz, rx = 0) => add(new THREE.BoxGeometry(w, h, d), m, mat4(px, py, pz, rx));
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(0.025, 0.45, 0.025, fm, dx * 0.21, 0.225, dz * 0.2);
  box(0.46, 0.03, 0.44, rat, 0, 0.46, 0);
  box(0.46, 0.025, 0.025, fm, 0, 0.45, 0.21); box(0.46, 0.025, 0.025, fm, 0, 0.45, -0.21);
  for (const dx of [-1, 1]) {
    box(0.025, 0.42, 0.025, fm, dx * 0.21, 0.67, -0.22, -0.12);
    box(0.025, 0.025, 0.42, fm, dx * 0.23, 0.68, 0);
    box(0.025, 0.22, 0.025, fm, dx * 0.23, 0.57, 0.2);
  }
  box(0.42, 0.22, 0.02, rat, 0, 0.72, -0.24, -0.12);
}

// Square wood-top bistro table on a white pedestal with chairs.
builders.bistroSet = (p = {}) => {
  const { chairs = 4, size = 0.8, chairColor = '#244634', top = '#9b6a42' } = p;
  const parts = new Parts();
  const wood = texMat('wood' + top, () => std({ map: T.woodTexture(top), roughness: 0.5 }));
  parts.box(size, 0.035, size, wood, 0, 0.74, 0);
  parts.cyl(0.04, 0.04, 0.72, MAT.whitePaint, 0, 0.37, 0, 10);
  parts.cyl(0.3, 0.32, 0.03, MAT.whitePaint, 0, 0.015, 0, 24);
  for (let i = 0; i < chairs; i++) {
    const a = i / chairs * Math.PI * 2;
    const r = size / 2 + 0.25;
    bistroChair(parts, Math.sin(a) * r, Math.cos(a) * r, a + Math.PI, chairColor);
  }
  const g = parts.build();
  g.userData.collider = { w: size + 0.6, d: size + 0.6 };
  return g;
};

// Round banquet table with linen and gold chiavari chairs (event setup).
builders.eventTable = (p = {}) => {
  const { chairs = 8, radius = 0.8, linen = '#f5f3ee', chair = '#c9a45c', flowers = ['#e8c547', '#d9452f', '#f2f0e8'] } = p;
  const parts = new Parts();
  const lm = colorMat(linen, 0.85);
  const prof = [[0, 0.77], [radius + 0.02, 0.77], [radius + 0.05, 0.74], [radius + 0.1, 0.4], [radius + 0.14, 0.01], [radius + 0.13, 0]].map(([r, y]) => new THREE.Vector2(r, y));
  const cloth = new THREE.LatheGeometry(prof, 48);
  const cp = cloth.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const y = cp.getY(i); if (y > 0.7) continue;
    const a = Math.atan2(cp.getZ(i), cp.getX(i)), f = 1 + 0.035 * Math.sin(a * 22) * (0.75 - y);
    cp.setX(i, cp.getX(i) * f); cp.setZ(i, cp.getZ(i) * f);
  }
  cloth.computeVertexNormals();
  parts.add(cloth, lm);
  const gold = colorMat(chair, 0.35, 0.8);
  const cush = colorMat('#eee6d4', 0.9);
  for (let i = 0; i < chairs; i++) {
    const a = i / chairs * Math.PI * 2, r = radius + 0.42;
    const M = mat4(Math.sin(a) * r, 0, Math.cos(a) * r, 0, a + Math.PI, 0);
    const add = (geo, m, local) => parts.add(geo, m, M.clone().multiply(local));
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.CylinderGeometry(0.014, 0.012, dz < 0 ? 0.95 : 0.45, 6), gold, mat4(dx * 0.19, dz < 0 ? 0.475 : 0.225, dz * 0.19));
    add(new THREE.BoxGeometry(0.42, 0.04, 0.42), cush, mat4(0, 0.47, 0));
    for (const y of [0.62, 0.75, 0.88]) add(new THREE.CylinderGeometry(0.01, 0.01, 0.38, 5), gold, mat4(0, y, -0.19, 0, 0, Math.PI / 2));
    add(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 24), gold, mat4(0, 0.78, 0.66));
  }
  // centrepiece
  parts.cyl(0.08, 0.07, 0.2, std({ color: 0xcfe8e0, roughness: 0.05, transparent: true, opacity: 0.5 }), 0, 0.87, 0, 16);
  const r = T.rng(chairs * 13);
  for (let i = 0; i < 14; i++) parts.sphere(0.05 + r() * 0.03, colorMat(flowers[i % flowers.length], 0.8), (r() - 0.5) * 0.22, 1.0 + r() * 0.12, (r() - 0.5) * 0.22, 8);
  for (let i = 0; i < 8; i++) parts.sphere(0.05, colorMat('#3e6b3a', 0.8), (r() - 0.5) * 0.3, 0.98, (r() - 0.5) * 0.3, 6);
  const g = parts.build();
  g.userData.collider = { w: radius * 2 + 0.9, d: radius * 2 + 0.9 };
  return g;
};

// Bistro string lights: catenary between points, glowing bulbs.
builders.stringLights = (p = {}) => {
  const { points = [[0, 5, 0], [10, 5, 0]], sag = 0.6, spacing = 0.7, color = '#ffc777', glow = false } = p;
  const parts = new Parts();
  const bulbs = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = new THREE.Vector3(...points[i]), b = new THREE.Vector3(...points[i + 1]);
    const n = Math.max(2, Math.round(a.distanceTo(b) / spacing));
    const pts = [];
    for (let k = 0; k <= n; k++) { const t = k / n; const q = a.clone().lerp(b, t); q.y -= sag * 4 * t * (1 - t); pts.push(q); if (k < n) bulbs.push(q.clone().add(new THREE.Vector3(0, -0.12, 0))); }
    parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.006, 4), MAT.iron);
  }
  const g = parts.build({ cast: false });
  const bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8), glowMat(color, 5, 0.1), bulbs.length);
  bulbs.forEach((q, i) => bulb.setMatrixAt(i, mat4(q.x, q.y, q.z)));
  bulb.userData.noAO = true;
  g.add(bulb);
  // glow: the strand also lights the deck below it at night (one soft light
  // at the middle of the run, so a few strands are enough to fill the courtyard)
  if (glow && points.length >= 2) {
    const a = new THREE.Vector3(...points[0]), b = new THREE.Vector3(...points[points.length - 1]);
    const m = a.clone().lerp(b, 0.5); m.y -= sag + 0.4;
    const L = new THREE.PointLight(new THREE.Color(color), 0, 30, 1.25);
    L.position.copy(m); nightLight(L, 13, 0); g.add(L);
  }
  return g;
};

// Free-standing plants without a pot.
builders.shrub = (p = {}) => P.shrub({ w: p.width ?? 1.4, h: p.height ?? 1.0, d: p.depth ?? 1.0, seed: p.seed ?? 6, color: p.color ?? [52, 84, 38] });
builders.palm = (p = {}) => P.washingtonPalm({ height: p.height ?? 16, seed: p.seed ?? 1 });
builders.hedge = (p = {}) => {
  const { length = 4, height = 1.1, depth = 0.8, seed = 4 } = p;
  const parts = new Parts();
  parts.box(length, 0.45, depth, MAT.stuccoWarm, 0, 0.225, 0);
  parts.box(length + 0.08, 0.05, depth + 0.08, MAT.coping, 0, 0.47, 0);
  const g = parts.build();
  for (let x = -length / 2 + 0.5; x < length / 2; x += 0.9) {
    const s = P.shrub({ w: 1.0, h: height, d: depth, seed: seed + Math.round(x * 3), cards: 16 });
    s.position.set(x, 0.45, 0); g.add(s);
  }
  g.userData.collider = { w: length, d: depth };
  return g;
};

// ----------------------------------------------------------------- loader
export function expandItems(items) {
  const out = [];
  for (const it of items) {
    if (it.repeat) {
      const { count = 1, offset = [1, 0] } = it.repeat;
      for (let i = 0; i < count; i++) {
        const pos = [...it.position];
        pos[0] += offset[0] * i;
        pos[pos.length - 1] += offset[offset.length - 1] * i;
        out.push({ ...it, repeat: undefined, position: pos, _index: i });
      }
    } else out.push(it);
  }
  return out;
}

// Decor is static, so merge each group's meshes into one mesh per material.
// This cuts draw calls by roughly 10x. Item objects stay as (now empty)
// anchors for lights and walk-mode colliders.
export function mergeStatic(group, cell = 0) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const buckets = new Map();
  const remove = [];
  const walk = (o, fn) => { if (o.userData.dynamic) return; fn(o); for (const c of o.children) walk(c, fn); };
  walk(group, (o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    let key = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
    if (cell) { // split far-flung scenery into chunks so off-screen ones are culled
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
      key += '|' + Math.floor(c.x / cell) + ',' + Math.floor(c.z / cell);
    }
    if (!buckets.has(key)) buckets.set(key, { material: o.material, cast: o.castShadow, receive: o.receiveShadow, noAO: o.userData.noAO, geoms: [] });
    const m = inv.clone().multiply(o.matrixWorld);
    const g = o.geometry.clone().applyMatrix4(m);
    buckets.get(key).geoms.push(g);
    remove.push(o);
  });
  for (const o of remove) { o.parent.remove(o); o.geometry.dispose(); }
  for (const b of buckets.values()) {
    const geom = b.geoms.length === 1 ? b.geoms[0] : mergeGeometries(b.geoms, false);
    b.geoms.forEach(g => g !== geom && g.dispose());
    const mesh = new THREE.Mesh(geom, b.material);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.receive;
    if (b.noAO) mesh.userData.noAO = true;
    group.add(mesh);
  }
}

export function buildDecor(scene, data, onError = console.warn) {
  const root = new THREE.Group();
  root.name = 'decor';
  const groups = new Map();
  const items = expandItems(data.items || []);
  let built = 0;
  for (const it of items) {
    const fn = builders[it.type] || celebrationBuilders[it.type] || weekendBuilders[it.type];
    if (!fn) { onError(`Unknown decor type "${it.type}"`); continue; }
    let obj;
    try { obj = fn({ ...(it.params || {}), seed: (it.params?.seed ?? 1) + (it._index || 0) }); }
    catch (e) { onError(`Could not build "${it.type}": ${e.message}`); continue; }
    const pos = it.position || [0, 0];
    if (pos.length === 2) obj.position.set(pos[0], 0, pos[1]); else obj.position.set(pos[0], pos[1], pos[2]);
    const rot = it.rotation ?? 0;
    if (Array.isArray(rot)) obj.rotation.set(deg(rot[0]), deg(rot[1]), deg(rot[2]), 'YXZ');
    else obj.rotation.y = deg(rot);
    if (it.scale) obj.scale.setScalar(it.scale);
    obj.userData.decor = it;
    const gname = it.group || 'other';
    if (!groups.has(gname)) { const gg = new THREE.Group(); gg.name = gname; groups.set(gname, gg); root.add(gg); }
    groups.get(gname).add(obj);
    built++;
  }
  scene.add(root);
  root.updateMatrixWorld(true);
  for (const g of groups.values()) mergeStatic(g);
  // walk-mode colliders and floors
  root.traverse((o) => {
    const ud = o.userData;
    if (!ud.decor) return;
    if (ud.collider && ud.decor.solid !== false) addLocalCollider(o, 0, 0, ud.collider.w, ud.collider.d, 0.12);
    for (const c of ud.colliders || []) addLocalCollider(o, c.cx, c.cz, c.w, c.d, 0.1);
    for (const f of ud.floors || []) {
      const inv = o.matrixWorld.clone().invert();
      const rect = addLocalCollider(o, f.cx, f.cz, f.w, f.d, 0);
      colliders.splice(colliders.indexOf(rect), 1);
      floors.push({ ...rect, height: (x, z) => { const l = new THREE.Vector3(x, 0, z).applyMatrix4(inv); const lx = l.x - f.cx, lz = l.z - f.cz; if (Math.abs(lx) > f.w / 2 || Math.abs(lz) > f.d / 2) return null; return o.position.y + f.h(l.x, l.z); } });
    }
    if (ud.floor) {
      const rect = addLocalCollider(o, 0, 0, ud.floor.w, ud.floor.d, 0);
      colliders.splice(colliders.indexOf(rect), 1);
    }
  });
  return { root, groups, count: built };
}

Object.assign(builders, celebrationBuilders, weekendBuilders);
