// Geometry for the detail version (see detail.js and DETAIL.md). Each helper
// models how a thing is put together (tiles lapping down a roof, stones in an
// arch, strips going over and under, rope strands twisting) instead of
// painting it on a flat surface.
import * as THREE from 'three';
import { Parts, MAT, colorMat, mat4, chamferBox } from './common.js?v=66f25ca686';
import * as T from './textures.js?v=96cba8dc51';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Matrix from a basis (x along, y up/normal, z forward) and an origin.
function basis(o, ex, ey, ez) {
  const m = new THREE.Matrix4().makeBasis(ex, ey, ez);
  m.setPosition(o);
  return m;
}

// Turn a surface inside out (winding and normals).
export function flipFaces(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k], s = a.itemSize;
    for (let i = 0; i < a.count; i += 3) for (let j = 0; j < s; j++) { const t = a.array[(i + 1) * s + j]; a.array[(i + 1) * s + j] = a.array[(i + 2) * s + j]; a.array[(i + 2) * s + j] = t; }
  }
  const n = g.attributes.normal;
  if (n) for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i];
  return g;
}

// ------------------------------------------------------------------ roofs
// Curved clay tile along +z (length len), arc from a0 to a1 (radians) of
// radius R with thickness t, axis on the z axis. Open ends show the tile's
// thickness.
const tileCache = new Map();
export function arcTile(R, t, a0, a1, len, seg = 4) {
  const key = [R, t, a0, a1, len, seg].join();
  if (tileCache.has(key)) return tileCache.get(key);
  const s = new THREE.Shape();
  s.moveTo(Math.cos(a0) * R, Math.sin(a0) * R);
  for (let i = 1; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg; s.lineTo(Math.cos(a) * R, Math.sin(a) * R); }
  for (let i = seg; i >= 0; i--) { const a = a0 + (a1 - a0) * i / seg; s.lineTo(Math.cos(a) * (R - t), Math.sin(a) * (R - t)); }
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  tileCache.set(key, g);
  return g;
}

// Eave, soffit, rafter tails, eave tile course, and hip / ridge caps for a
// hip roof made by hipRoofGeometry(w, d, h, overhang), in the same frame
// (roof base at y = 0). Wall faces are at |x| = w/2, |z| = d/2.
export function roofDetail(parts, w, d, h, overhang, { tile, soffit, rafter, frieze, friezeInset = 0.02, tileStep = 0.2 } = {}) {
  // three tones round the mean of the roof tile texture (#944229), +-8%
  const tiles = tile ? [tile, tile, tile] : ['#883d26', '#944229', '#a0472c'].map((c) => colorMat(c, 0.78));
  tile = tiles[1];
  const trnd = T.rng(53), tt = () => tiles[Math.floor(trnd() * 3)];
  soffit = soffit || colorMat('#a0866c', 0.85);
  rafter = rafter || colorMat('#8f6f52', 0.8);
  const W = w + overhang * 2, D = d + overhang * 2, hw = W / 2, hd = D / 2;
  const long = W >= D, run = long ? hd : hw;
  const ridge = long ? (W - D) / 2 : (D - W) / 2;
  const pitch = h / run;
  const up = V3(0, 1, 0);
  // Frieze: the walls continue up to meet the underside of the roof, so no
  // daylight shows between wall top and eave.
  const fh = overhang * pitch - 0.01;
  if (frieze) parts.add(new THREE.BoxGeometry(w - friezeInset, fh, d - friezeInset), frieze, mat4(0, fh / 2, 0));
  // Soffit: the underside of the overhang, a board ceiling 10 cm under the tiles.
  const sg = new THREE.BufferGeometry();
  const sp = [];
  const ring = (x, z, y) => [x, y, z];
  const outer = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  const inner = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  for (let i = 0; i < 4; i++) {
    const a = outer[i], b = outer[(i + 1) % 4], c = inner[(i + 1) % 4], e = inner[i];
    const yo = -0.1, yi = overhang * pitch - 0.1;
    const A = ring(a[0], a[1], yo), B = ring(b[0], b[1], yo), C = ring(c[0], c[1], yi), E = ring(e[0], e[1], yi);
    sp.push(...A, ...B, ...C, ...A, ...C, ...E); // faces down (clockwise from above)
  }
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  sg.computeVertexNormals();
  parts.add(sg, soffit);
  // Fascia board round the eave edge, and the edges themselves
  const edges = [
    { o: V3(0, 0, -1), e: V3(1, 0, 0), len: W, c: V3(0, 0, -hd) },
    { o: V3(1, 0, 0), e: V3(0, 0, 1), len: D, c: V3(hw, 0, 0) },
    { o: V3(0, 0, 1), e: V3(-1, 0, 0), len: W, c: V3(0, 0, hd) },
    { o: V3(-1, 0, 0), e: V3(0, 0, -1), len: D, c: V3(-hw, 0, 0) },
  ];
  for (const E of edges) {
    const ang = Math.atan2(E.o.x, E.o.z);
    parts.add(new THREE.BoxGeometry(E.len, 0.09, 0.03), soffit, mat4(E.c.x - E.o.x * 0.015, -0.04, E.c.z - E.o.z * 0.015, 0, ang, 0));
    const down = E.o.clone().multiplyScalar(run).addScaledVector(up, -h).normalize();
    const nrm = E.o.clone().multiplyScalar(h).addScaledVector(up, run).normalize();
    // rafter tails every 60 cm, under the soffit, out from the wall
    const wallHalf = (Math.abs(E.o.x) > 0 ? d : w) / 2;
    const tailLen = overhang / Math.cos(Math.atan(pitch)) - 0.05;
    for (let s = -wallHalf + 0.3; s <= wallHalf - 0.3 + 1e-6; s += 0.6) {
      const base = E.c.clone().addScaledVector(E.o, -overhang).addScaledVector(E.e, s).addScaledVector(up, overhang * pitch - 0.16);
      const mid = base.clone().addScaledVector(down, tailLen / 2);
      parts.add(chamferBox(0.07, 0.11, tailLen, 0.008), rafter, basis(mid, E.e.clone().negate(), nrm, down));
    }
    // eave course: concave pans with convex caps over their joints, their
    // ends standing past the fascia so the tile thickness shows
    const margin = 0.2, L = 0.24;
    const n = Math.floor((E.len - 2 * margin) / tileStep);
    const s0 = -n * tileStep / 2;
    for (let k = 0; k <= n; k++) {
      const s = s0 + k * tileStep;
      // stay inside the hip lines near the corners
      const fromCorner = E.len / 2 - Math.abs(s);
      if (fromCorner < 0.18) continue;
      const foot = E.c.clone().addScaledVector(E.e, s).addScaledVector(down, -L / 2 + 0.04);
      parts.add(arcTile(0.11, 0.013, Math.PI * 7 / 6, Math.PI * 11 / 6, L), tt(), basis(foot.clone().addScaledVector(nrm, 0.07), E.e.clone().negate(), nrm, down));
      if (k < n && fromCorner - tileStep / 2 > 0.2) {
        const cf = foot.clone().addScaledVector(E.e, tileStep / 2).addScaledVector(nrm, -0.035);
        parts.add(arcTile(0.072, 0.012, Math.PI / 9, Math.PI * 8 / 9, L), tt(), basis(cf, E.e.clone().negate(), nrm, down));
      }
    }
  }
  // Hip and ridge caps: overlapping rolls laid from the eave up, each one
  // tucked under the next, finished with a cap at the apex.
  const hips = [];
  const R1 = long ? V3(-ridge, h, 0) : V3(0, h, -ridge), R2 = long ? V3(ridge, h, 0) : V3(0, h, ridge);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const corner = V3(sx * hw, 0, sz * hd);
    const top = long ? (sx < 0 ? R1 : R2) : (sz < 0 ? R1 : R2);
    hips.push([corner, top]);
  }
  if (ridge > 0.05) hips.push([R1, R2]);
  for (const [a, b] of hips) {
    const dir = b.clone().sub(a), len = dir.length(); dir.normalize();
    const side = dir.clone().cross(up).normalize();
    if (side.lengthSq() < 0.5) side.set(1, 0, 0);
    const nrm = side.clone().cross(dir).normalize();
    if (nrm.y < 0) nrm.negate();
    // each cap is tipped so its lower end rides up over the one below and
    // shows its thickness; a mortar bead under it, and the bottom one closed
    const step = 0.34, capL = 0.4, tip = -0.04;
    const tilt = new THREE.Matrix4().makeRotationX(tip);
    const bead = colorMat('#6e3b28', 0.95);
    let first = true;
    for (let t = 0.12; t < len - 0.05; t += step) {
      const p = a.clone().addScaledVector(dir, t + capL / 2 - 0.12).addScaledVector(nrm, 0.045);
      const M = basis(p, side, nrm, dir.clone().negate()).multiply(tilt);
      parts.add(arcTile(0.11, 0.015, 0, Math.PI, capL), tt(), M);
      parts.add(new THREE.BoxGeometry(0.14, 0.02, capL * 0.9), bead, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.006, 0)));
      if (first && b.y > a.y + 0.1) { // starter cap at the eave: closed end
        parts.add(new THREE.CircleGeometry(0.11, 10, 0, Math.PI), tt(), M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, capL / 2)));
      }
      first = false;
    }
  }
  parts.add(new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), tile, mat4(R1.x, h + 0.04, R1.z, 0, 0, 0, 1, 0.8, 1));
  if (ridge > 0.05) parts.add(new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), tile, mat4(R2.x, h + 0.04, R2.z, 0, 0, 0, 1, 0.8, 1));
}

// ------------------------------------------------------------------ arches
// Wedge-shaped voussoirs round a semicircular arch (springing at y = spring,
// radius r measured to the opening). n is odd so the middle one is the key.
export function archStones(parts, cx, spring, r, { n = 13, depth = 0.24, z = 0, band = 0.36, key = 0.12, joint = 0.012, mat } = {}) {
  const dA = Math.PI / n;
  // each stone a little lighter or darker than the next, as cut stone is
  const tones = [0.92, 1.0, 1.06].map((f) => { const m = mat.clone(); m.userData = { ...mat.userData }; m.color = mat.color.clone().multiplyScalar(f); return m; });
  const rnd = T.rng(31);
  for (let i = 0; i < n; i++) {
    const a0 = i * dA + joint / r / 2, a1 = (i + 1) * dA - joint / r / 2;
    const isKey = i === (n - 1) / 2;
    const R2 = r + band + (isKey ? key : 0) + (i % 2 ? 0.0 : 0.03); // alternate long and short stones
    const s = new THREE.Shape();
    s.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
    s.lineTo(Math.cos(a0) * R2, Math.sin(a0) * R2);
    s.lineTo(Math.cos(a1) * R2, Math.sin(a1) * R2);
    for (let k = 0; k <= 4; k++) { const a = a1 + (a0 - a1) * k / 4; s.lineTo(Math.cos(a) * r, Math.sin(a) * r); } // curved underside
    const g = new THREE.ExtrudeGeometry(s, { depth: depth - 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelOffset: -0.006, bevelSegments: 1 }); // bevel inside the outline, so the joint stays open
    if (i === 0) { // mortar bed behind the whole ring, so the joints read as dark recessed lines
      const mr = new THREE.Shape(); mr.absarc(0, 0, r + band - 0.01, 0, Math.PI, false); mr.lineTo(-(r + 0.004), 0); mr.absarc(0, 0, r + 0.004, Math.PI, 0, true); mr.closePath();
      parts.add(new THREE.ExtrudeGeometry(mr, { depth: depth - 0.03, bevelEnabled: false, curveSegments: 24 }), colorMat('#9c9384', 0.95), mat4(cx, spring, z - depth + 0.01));
    }
    parts.add(g, tones[Math.floor(rnd() * 3)], mat4(cx, spring, z - depth + 0.01 + (isKey ? 0.03 : 0)));
  }
}

// Stone lining the inside of an arched opening (the soffit), from the wall
// face back to depth, so the arch reads as built through the wall.
export function archSoffit(parts, cx, spring, r, depth, z, mat, jambH = 0) {
  const g = flipFaces(new THREE.CylinderGeometry(r - 0.005, r - 0.005, depth, 24, 1, true, Math.PI / 2, Math.PI)); // upper half, facing inward
  parts.add(g, mat, mat4(cx, spring, z - depth / 2, Math.PI / 2, 0, 0));
  if (jambH > 0) for (const sx of [-1, 1]) {
    parts.add(new THREE.PlaneGeometry(depth, jambH), mat, mat4(cx + sx * (r - 0.005), jambH / 2, z - depth / 2, 0, -sx * Math.PI / 2, 0));
  }
}

// ------------------------------------------------------------------ ribbons
// A flat strip with real width and thickness along a polyline. `side` gives
// the width direction at each point.
export function ribbon(points, sides, width, thick) {
  const pos = [];
  const n = points.length;
  const ring = [];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const t = (i < n - 1 ? points[i + 1].clone().sub(p) : p.clone().sub(points[i - 1])).normalize();
    const s = sides[i].clone().normalize();
    const nr = t.clone().cross(s).normalize();
    const a = s.clone().multiplyScalar(width / 2), b = nr.clone().multiplyScalar(thick / 2);
    ring.push([p.clone().add(a).add(b), p.clone().sub(a).add(b), p.clone().sub(a).sub(b), p.clone().add(a).sub(b)]);
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 4; k++) {
    const A = ring[i][k], B = ring[i][(k + 1) % 4], C = ring[i + 1][(k + 1) % 4], D = ring[i + 1][k];
    pos.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, A.x, A.y, A.z, C.x, C.y, C.z, D.x, D.y, D.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// Plain-woven seat (w along x, d along z) at y = 0: flat strips going over
// one and under the next, the next row the other way round, inside a rim
// wrapped with two twisted strands.
export function wovenSeat(parts, w, d, { mat, weftMat, rimMat, strip = 0.026, gap = 0.004, lift = 0.003 } = {}) {
  const pitch = strip + gap;
  const nx = Math.max(2, Math.floor((w - 0.04) / pitch)), nz = Math.max(2, Math.floor((d - 0.04) / pitch));
  const x0 = -(nx - 1) * pitch / 2, z0 = -(nz - 1) * pitch / 2;
  const steps = 2;
  // warp along z at each x_i: over at even (i + j)
  for (let i = 0; i < nx; i++) {
    const pts = [], sides = [];
    const m = (nz + 1) * steps;
    for (let k = 0; k <= m; k++) {
      const z = z0 - pitch + k * pitch / steps;
      const jc = (z - z0) / pitch;
      pts.push(V3(x0 + i * pitch, lift * Math.cos(Math.PI * (jc + i)), Math.max(-d / 2, Math.min(d / 2, z))));
      sides.push(V3(1, 0, 0));
    }
    parts.add(ribbon(pts, sides, strip, 0.003), mat);
  }
  for (let j = 0; j < nz; j++) {
    const pts = [], sides = [];
    const m = (nx + 1) * steps;
    for (let k = 0; k <= m; k++) {
      const x = x0 - pitch + k * pitch / steps;
      const ic = (x - x0) / pitch;
      pts.push(V3(Math.max(-w / 2, Math.min(w / 2, x)), -lift * Math.cos(Math.PI * (ic + j)), z0 + j * pitch));
      sides.push(V3(0, 0, 1));
    }
    parts.add(ribbon(pts, sides, strip, 0.003), weftMat || mat);
  }
  // rim: rounded rectangle path, two strands twisted round it
  const rim = [];
  const rr = 0.025, hw = w / 2, hd = d / 2;
  const corners = [[hw - rr, hd - rr, 0], [-hw + rr, hd - rr, Math.PI / 2], [-hw + rr, -hd + rr, Math.PI], [hw - rr, -hd + rr, Math.PI * 1.5]];
  for (const [cx, cz, a0] of corners) for (let k = 0; k <= 6; k++) { const a = a0 + k / 6 * Math.PI / 2; rim.push(V3(cx + Math.cos(a) * rr, 0, cz + Math.sin(a) * rr)); }
  rim.push(rim[0].clone());
  twistedRope(parts, new THREE.CatmullRomCurve3(rim, true), { strands: 3, r: 0.009, twist: 0.035, mat: rimMat || mat, seg: 130, radial: 5 });
}

// Strands twisted round a centre curve (rope, wrapped rims).
export function twistedRope(parts, curve, { strands = 3, r = 0.008, twist = 0.03, mat, seg = 120, radial = 5 } = {}) {
  const len = curve.getLength();
  seg = Math.max(seg, Math.ceil(len / twist * 7)); // at least 7 segments per twist, or the strands turn into beads or a sawtooth
  const frames = curve.computeFrenetFrames(seg, curve.closed);
  for (let s = 0; s < strands; s++) {
    const pts = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, p = curve.getPointAt(u);
      const ph = (u * len) / twist * Math.PI * 2 + s * Math.PI * 2 / strands;
      const N = frames.normals[i], B = frames.binormals[i];
      pts.push(p.clone().addScaledVector(N, Math.cos(ph) * r * 0.75).addScaledVector(B, Math.sin(ph) * r * 0.75));
    }
    parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, curve.closed), seg, r * 0.62, radial, curve.closed), mat);
  }
}

// ------------------------------------------------------------------ basket
// Round stake-and-strand basket: an even number of stakes so the over-under
// pattern closes on itself, weavers that pass in front of one stake and
// behind the next (the next row the other way), and a rim of two strands
// twisted together. Returns the inner radius at height y for filling it.
export function wovenBasket(parts, { rBase = 0.12, rTop = 0.165, height = 0.11, stakes = 32, mat, rimMat } = {}) {
  const R = (y) => rBase + (rTop - rBase) * Math.pow(y / height, 0.8);
  const rows = Math.floor((height - 0.012) / 0.0125);
  // base: a woven disc reads as a solid from above, so a thin round slab
  parts.add(new THREE.CylinderGeometry(rBase + 0.004, rBase - 0.004, 0.012, 32), mat, mat4(0, 0.006, 0));
  // stakes: flat uprights, slightly thicker than the weavers
  for (let k = 0; k < stakes; k++) {
    const a = k / stakes * Math.PI * 2;
    const pts = [], sides = [];
    for (let i = 0; i <= 6; i++) { const y = 0.008 + (height - 0.008) * i / 6; pts.push(V3(Math.cos(a) * R(y), y, Math.sin(a) * R(y))); sides.push(V3(-Math.sin(a), 0, Math.cos(a))); }
    parts.add(ribbon(pts, sides, 0.007, 0.004), mat);
  }
  // weavers: one closed strand per row
  const amp = 0.0045, per = 4;
  for (let j = 0; j < rows; j++) {
    const y = 0.018 + j * 0.0125;
    const pts = [], sides = [];
    const m = stakes * per;
    for (let i = 0; i <= m; i++) {
      const kc = i / per; // stake index, continuous
      const a = kc / stakes * Math.PI * 2;
      const rr = R(y) + amp * Math.cos(Math.PI * (kc + j));
      pts.push(V3(Math.cos(a) * rr, y, Math.sin(a) * rr));
      sides.push(V3(0, 1, 0));
    }
    parts.add(ribbon(pts, sides, 0.0105, 0.0022), mat);
  }
  const top = [];
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; top.push(V3(Math.cos(a) * R(height), height + 0.004, Math.sin(a) * R(height))); }
  twistedRope(parts, new THREE.CatmullRomCurve3(top, true), { strands: 2, r: 0.0085, twist: 0.03, mat: rimMat || mat, seg: 260 });
  return R;
}

// ------------------------------------------------------------------ fruit
// Citrus shapes: a lemon has a pointed tip and a nub at the stem end; a lime
// is rounder. Unit length along y, base at y = -0.5.
export function citrusGeom(kind = 'lemon') {
  const pts = [];
  const N = 22;
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = t - 0.5;
    let r = Math.sin(Math.PI * t);
    if (kind === 'lemon') r = Math.pow(r, 0.85) * 0.37 * (0.72 + 0.28 * ss(0, 0.16, Math.min(t, 1 - t))); // tip and nub, blended in
    else r = Math.pow(r, 0.7) * 0.46;
    pts.push(new THREE.Vector2(i === 0 || i === N ? 0 : Math.max(r, 0.01), y));
  }
  const g = new THREE.LatheGeometry(pts, 20);
  g.computeVertexNormals();
  // the poles are degenerate triangles: point their normals straight out,
  // or they shade as black pinholes
  const p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 1e-6) nr.setXYZ(i, 0, Math.sign(p.getY(i)), 0);
  return g;
}

// Settle fruit into a container one at a time: each piece goes where it
// would come to rest lowest (in the gaps between those already placed),
// never through the walls. radiusAt(y) is the container's inner radius.
// Returns [{x, y, z, r, supports: [indices]}].
export function settleFruit({ count, r = 0.035, rVar = 0.08, floor = 0.012, radiusAt, seed = 1, maxY = 1, halfLen = 0 }) {
  const rnd = T.rng(seed);
  const placed = [];
  // height a fruit of radius rr would rest at, at (x, z), and what holds it there
  const rest = (x, z, rr) => {
    let y = floor + rr * 0.9;
    const hits = [];
    for (let i = 0; i < placed.length; i++) {
      const q = placed[i], h = Math.hypot(q.x - x, q.z - z), s = (q.r + rr) * 0.92;
      if (h < s) { const yy = q.y + Math.sqrt(s * s - h * h); hits.push([i, yy]); if (yy > y) y = yy; }
    }
    const sup = hits.filter(([, yy]) => yy > y - 0.006).map(([i]) => i);
    if (y < floor + rr * 0.9 + 0.006) sup.push('floor');
    // the whole fruit, not just its centre, has to clear the (sloping) wall;
    // a long fruit lying along the wall reaches out further at its ends
    const rho = Math.hypot(Math.hypot(x, z), Math.max(0, halfLen - rr) * 1.2);
    let ok = true, wall = false;
    for (const ph of [-1.4, -0.9, -0.45, 0, 0.45, 0.9]) {
      const yy = y + rr * Math.sin(ph), reach = rho + rr * Math.cos(ph);
      if (yy < floor) continue;
      if (reach > radiusAt(yy) + 0.001) ok = false;
      if (reach > radiusAt(yy) - 0.004) wall = true;
    }
    if (wall) sup.push('wall');
    return { y, sup, ok };
  };
  for (let n = 0; n < count; n++) {
    const rr = r * (1 - rVar + rnd() * rVar * 2);
    let best = null;
    for (let c = 0; c < 40; c++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * radiusAt(floor + rr) * 1.15;
      const x = Math.cos(a) * d, z = Math.sin(a) * d, q = rest(x, z, rr);
      if (!q.ok || q.y > maxY) continue;
      if (!best || q.y < best.y) best = { x, z, ...q };
    }
    if (!best) continue;
    // let it roll downhill into the pocket between its neighbours
    for (let step = 0.012; step > 0.0015; step *= 0.7) for (let k = 0; k < 12; k++) {
      const a = rnd() * Math.PI * 2, x = best.x + Math.cos(a) * step, z = best.z + Math.sin(a) * step, q = rest(x, z, rr);
      if (q.ok && q.y < best.y - 1e-5) best = { x, z, ...q };
    }
    placed.push({ x: best.x, y: best.y, z: best.z, r: rr, supports: best.sup });
  }
  return placed;
}

// ------------------------------------------------------------------ wheels
// Spoked wooden wheel with an iron tyre; axle along x through the hub at the
// origin. Radius R to the outside of the tyre.
export function spokedWheel(parts, R, { width = 0.045, spokes = 12, wood, iron } = {}) {
  wood = wood || colorMat('#6a4a30', 0.7);
  iron = iron || colorMat('#4a4946', 0.35, 0.9);
  const rot = mat4(0, 0, 0, 0, 0, Math.PI / 2);
  // tyre and felloe (the wooden rim) as tori-like rings with square section
  const ring = (ro, ri, wdt, m) => {
    const s = new THREE.Shape().absarc(0, 0, ro, 0, Math.PI * 2, false);
    s.holes.push(new THREE.Path().absarc(0, 0, ri, 0, Math.PI * 2, true));
    const g = new THREE.ExtrudeGeometry(s, { depth: wdt, bevelEnabled: false, curveSegments: 28 });
    g.translate(0, 0, -wdt / 2);
    parts.add(g, m, mat4(0, 0, 0, 0, Math.PI / 2, 0));
  };
  ring(R, R - 0.012, width + 0.004, iron);
  ring(R - 0.012, R - 0.05, width, wood);
  // hub with iron bands
  parts.add(new THREE.CylinderGeometry(0.045, 0.045, width * 2.2, 14), wood, rot);
  for (const sx of [-1, 1]) parts.add(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 14), iron, mat4(sx * width * 0.9, 0, 0, 0, 0, Math.PI / 2));
  // spokes: from inside the hub into the felloe, tapering outward
  for (let k = 0; k < spokes; k++) {
    const a = k / spokes * Math.PI * 2;
    const len = R - 0.05 - 0.03;
    parts.add(new THREE.CylinderGeometry(0.008, 0.012, len, 6), wood, mat4(0, Math.sin(a) * (0.03 + len / 2), Math.cos(a) * (0.03 + len / 2), Math.PI / 2 - a, 0, 0));
  }
  return { R };
}

export const detailGeo = { arcTile, roofDetail, archStones, archSoffit, ribbon, wovenSeat, twistedRope, wovenBasket, citrusGeom, settleFruit, spokedWheel };
