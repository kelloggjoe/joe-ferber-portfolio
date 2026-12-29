// The view beyond the courtyard: Flagler College's spired towers, red tile
// roofs of old St. Augustine, Washington palms, live oaks and the street.
import * as THREE from 'three';
import { Parts, MAT, std, colorMat, texMat, weathered, hipRoofGeometry, roofTileMat, mat4, DECK, nightGlow } from './common.js?v=66f25ca686';
import * as T from './textures.js?v=96cba8dc51';
import * as P from './plants.js?v=f8dd3086a8';
import { mergeStatic } from './decor.js?v=5152340bec';
import { DETAIL } from './detail.js?v=85408405a8';

// Flagler College is floodlit at night: its stone and brick glow softly
// (emissive), which costs nothing per light.
function brick() { return texMat('brick', () => { const t = T.brickTexture(); const m = std({ map: t, roughness: 0.85, emissive: new THREE.Color(0xffc48a), emissiveMap: t }); nightGlow(m, 0.22, 0); m.userData.worldUV = 2.5; return m; }); }
function coquina() { return texMat('coquina', () => { const t = T.coquinaTexture(); const m = std({ map: t, roughness: 0.95, emissive: new THREE.Color(0xffd2a0), emissiveMap: t }); nightGlow(m, 0.26, 0); m.userData.worldUV = 4; return m; }); }
const darkOpening = () => colorMat('#2a2420', 0.9);

// One Flagler College tower: coquina shaft, brick upper stages, open belfry,
// tile cap, spire and corner pinnacles.
function flaglerTower(parts, x, z, s = 6.5) {
  const B = brick(), C = coquina(), D = darkOpening();
  parts.box(s, 26, s, C, x, 13, z);
  for (let y = 4; y < 26; y += 3.2) parts.box(s + 0.08, 0.35, s + 0.08, B, x, y, z);
  parts.box(s, 10, s, B, x, 31, z);
  parts.box(s + 0.8, 0.6, s + 0.8, C, x, 36.3, z);
  // belfry with arched openings
  parts.box(s - 0.6, 5, s - 0.6, B, x, 39.1, z);
  for (const [dx, dz, ry] of [[0, 1, 0], [0, -1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2]]) {
    for (const o of [-1.2, 1.2]) {
      const ox = ry ? 0 : o, oz = ry ? o : 0;
      parts.box(ry ? 0.1 : 1.1, 2.8, ry ? 1.1 : 0.1, D, x + dx * (s - 0.6) / 2 + ox + dx * 0.02, 39, z + dz * (s - 0.6) / 2 + oz + dz * 0.02);
    }
    for (const o of [-1.5, 0, 1.5]) {
      const ox = ry ? 0 : o, oz = ry ? o : 0;
      parts.box(ry ? 0.1 : 0.6, 1.4, ry ? 0.6 : 0.1, D, x + dx * s / 2 + ox + dx * 0.02, 31.5, z + dz * s / 2 + oz + dz * 0.02);
    }
  }
  parts.box(s + 0.3, 0.5, s + 0.3, C, x, 41.8, z);
  parts.add(hipRoofGeometry(s - 0.4, s - 0.4, 3.2, 0.5), roofTileMat(), mat4(x, 42, z));
  parts.add(new THREE.CylinderGeometry(0.05, 0.35, 5, 8), B, mat4(x, 47.5, z));
  parts.sphere(0.35, colorMat('#8a3a26', 0.6), x, 45.5, z, 8);
  for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const px = x + dx * (s / 2 + 0.1), pz = z + dz * (s / 2 + 0.1);
    parts.box(0.8, 3.2, 0.8, B, px, 43.4, pz);
    parts.add(new THREE.ConeGeometry(0.45, 3.0, 8), B, mat4(px, 46.5, pz));
    parts.sphere(0.18, colorMat('#8a3a26', 0.6), px, 48.1, pz, 6);
  }
}

// Flagler College (the former Ponce de Leon Hotel) across King Street: a long
// grey coquina wing with arched windows and a red-brick crenellated top, the
// twin brick towers at the gate, and the tall hall behind, as it appears past
// the bar in the Soltana photo.
function flaglerCollege(root) {
  const parts = new Parts();
  const C = coquina(), B = brick();
  // windows warm up at night, as the college does
  const D = texMat('flaglerWin', () => nightGlow(std({ color: 0x2a2420, roughness: 0.6, emissive: new THREE.Color(0xffb66a) }), 1.4, 0));
  const sash = colorMat('#e9e2d0', 0.6);
  const L = 50, faceX = -5, H = 14;
  // long front wing; its face (toward the hotel) is the local -x side
  parts.box(12, H, L, C, faceX + 6, H / 2, 0);
  // brick upper storey band, string courses and crenellated parapet
  parts.box(12.2, 3.2, L + 0.2, B, faceX + 6, H - 1.6, 0);
  parts.box(0.5, 0.35, L + 0.4, C, faceX - 0.1, H - 3.3, 0);
  parts.box(0.5, 0.3, L + 0.4, C, faceX - 0.1, 4.9, 0);
  parts.box(0.6, 0.9, L + 0.4, B, faceX + 0.1, H + 0.45, 0);
  for (let z = -L / 2 + 0.6; z < L / 2; z += 1.6) parts.box(0.6, 0.6, 0.8, B, faceX + 0.1, H + 1.2, z);
  // windows: tall arched ones at the ground floor, paired ones above, small in the brick band
  const arch = new THREE.CylinderGeometry(0.62, 0.62, 0.12, 14, 1, false, 0, Math.PI);
  const brickArch = new THREE.CylinderGeometry(0.82, 0.82, 0.14, 14, 1, false, 0, Math.PI);
  for (let z = -L / 2 + 2; z <= L / 2 - 2; z += 3.2) {
    if (Math.abs(z) < 5) continue; // gate between the towers
    parts.box(0.14, 2.3, 1.24, B, faceX - 0.06, 2.35, z);
    parts.add(brickArch, B, mat4(faceX - 0.07, 3.5, z, 0, 0, Math.PI / 2));
    parts.box(0.12, 2.1, 1.0, D, faceX - 0.1, 2.35, z);
    parts.add(arch, D, mat4(faceX - 0.11, 3.4, z, 0, 0, Math.PI / 2));
    for (const dz of [-0.55, 0.55]) { parts.box(0.12, 1.7, 0.75, D, faceX - 0.1, 7.6, z + dz); parts.box(0.14, 0.08, 0.85, sash, faceX - 0.12, 6.75, z + dz); }
    parts.box(0.12, 1.0, 0.9, D, faceX - 0.1, 11.4, z);
  }
  parts.add(hipRoofGeometry(12, L, 2.6, 0.5), roofTileMat(), mat4(faceX + 6, H + 0.9, 0));
  // tall hall behind the wing
  parts.box(22, 20, 40, C, faceX + 23, 10, 0);
  parts.box(22.2, 3, 40.2, B, faceX + 23, 18.5, 0);
  parts.add(hipRoofGeometry(22, 40, 6, 0.6), roofTileMat(), mat4(faceX + 23, 20, 0));
  // gate between the towers
  parts.box(8, 17, 6, C, faceX + 2, 8.5, 0);
  parts.box(8.2, 3, 6.2, B, faceX + 2, 15.5, 0);
  parts.add(hipRoofGeometry(8, 6, 3, 0.4), roofTileMat(), mat4(faceX + 2, 17, 0));
  parts.box(0.2, 4.6, 3, D, faceX - 2.05, 2.3, 0);
  parts.add(new THREE.CylinderGeometry(1.5, 1.5, 0.2, 16, 1, false, 0, Math.PI), D, mat4(faceX - 2.05, 4.6, 0, 0, 0, Math.PI / 2));
  flaglerTower(parts, faceX - 1, -6.5, 6.2);
  flaglerTower(parts, faceX - 1, 6.5, 6.2);
  // corner turrets with red domes
  for (const z of [-L / 2, L / 2]) {
    parts.cyl(2.2, 2.4, H + 4, C, faceX + 1.5, (H + 4) / 2, z, 16);
    parts.cyl(2.3, 2.3, 2.5, B, faceX + 1.5, H + 2.75, z, 16);
    parts.add(new THREE.SphereGeometry(2.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), roofTileMat(), mat4(faceX + 1.5, H + 4, z));
  }
  const g = parts.build({ receive: false });
  // Just across King Street, behind the bar (as in the Soltana bar photo)
  g.position.set(-22, 0, 64);
  g.rotation.y = -Math.PI / 2;
  root.add(g);
}

function townBuildings(root, seed = 4) {
  const r = T.rng(seed);
  const parts = new Parts();
  const walls = ['#ece3cf', '#f1ebdd', '#e7d6b3', '#e9cdb4', '#f3efe6'].map(c => texMat('town' + c, () => {
    const m = std({ map: T.distantFacadeTexture(c), roughness: 0.9 }); m.userData.worldUV = 12; return m;
  }));
  const placed = [];
  const blocked = (x, z, rad) => {
    if (x > -45 && x < 40 && z > -40 && z < 36) return true;     // the hotel block itself
    if (x > -56 && x < 12 && z > 46 && z < 96) return true;     // Flagler College
    if (z > 26 && z < 48 && x > -70 && x < 70) return true;      // King Street
    return placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + rad + 3);
  };
  // The low red-roofed buildings right across King Street from the bar.
  if (DETAIL) {
    // The three nearest neighbours across King Street, each shaped by what it
    // is used for instead of the same box at a different size.
    nearNeighbours(parts, walls);
    for (const [x, z, w, d] of [[-40, 51.5, 12, 8], [16, 52, 13, 9], [30, 58, 12, 12]]) placed.push([x, z, Math.max(w, d) * 0.6]);
  }
  for (const [x, z, w, d, h, ry] of (DETAIL ? [] : [[-40, 51.5, 12, 8, 5.5, 0], [16, 52, 13, 9, 6, 0.03], [30, 58, 12, 12, 7, -0.03]])) {
    const wm = walls[placed.length % walls.length];
    parts.box(w, h, d, wm, x, h / 2, z, 0, ry, 0);
    parts.add(hipRoofGeometry(w, d, 2.2, 0.6), roofTileMat(), mat4(x, h, z, 0, ry, 0));
    placed.push([x, z, Math.max(w, d) * 0.6]);
  }
  let tries = 0;
  while (placed.length < 130 && tries++ < 6000) {
    const a = r() * Math.PI * 2, d = 38 + Math.pow(r(), 0.9) * 280;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const w = 9 + r() * 16, dd = 9 + r() * 14, h = 5 + r() * (d < 90 ? 8 : 12);
    if (blocked(x, z, Math.max(w, dd) * 0.6)) continue;
    placed.push([x, z, Math.max(w, dd) * 0.6]);
    const ry = Math.round(r() * 2) * Math.PI / 2 + (r() - 0.5) * 0.1;
    const wm = walls[Math.floor(r() * walls.length)];
    parts.box(w, h, dd, wm, x, h / 2, z, 0, ry, 0);
    if (r() < 0.72) parts.add(hipRoofGeometry(w, dd, 1.8 + r() * 2.2, 0.5), roofTileMat(), mat4(x, h, z, 0, ry, 0));
    else {
      parts.box(w + 0.2, 0.8, dd + 0.2, wm, x, h + 0.4, z, 0, ry, 0);
      if (r() < 0.4) parts.add(hipRoofGeometry(w * 0.3, dd * 0.3, 2, 0.3), roofTileMat(), mat4(x, h + 0.8, z, 0, ry, 0));
    }
  }
  root.add(parts.build({ receive: false }));
}

// Gable roof along x over a w x d footprint (eaves on the long sides), with
// the gable-end wall triangles.
function gable(parts, x, y, z, w, d, rise, over, roofM, wallM, ry = 0) {
  const W = w + over * 2, D = d + over * 2;
  const pos = [];
  const A = [-W / 2, 0, -D / 2], B = [W / 2, 0, -D / 2], C = [W / 2, 0, D / 2], E = [-W / 2, 0, D / 2];
  const R1 = [-W / 2, rise + over * rise / (d / 2), 0], R2 = [W / 2, rise + over * rise / (d / 2), 0];
  const lift = (p) => [p[0], p[1] - over * rise / (d / 2), p[2]];
  for (const t of [[A, R1, R2], [A, R2, B], [E, C, R2], [E, R2, R1]]) for (const p of t) pos.push(...lift(p));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = []; for (let i = 0; i < pos.length / 3; i++) uv.push(pos[i * 3] / 1.6, (Math.abs(pos[i * 3 + 2]) + pos[i * 3 + 1]) / 1.6);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const m = mat4(x, y, z, 0, ry, 0);
  parts.add(g, roofM, m);
  for (const sx of [-1, 1]) {
    const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, rise); s.lineTo(-d / 2, 0);
    parts.add(new THREE.ShapeGeometry(s), wallM, m.clone().multiply(mat4(sx * w / 2, 0, 0, 0, sx * Math.PI / 2, 0)));
  }
  // barge boards and a ridge roll so the roof edge has thickness
  parts.add(new THREE.BoxGeometry(W + 0.1, 0.16, 0.22), roofM, m.clone().multiply(mat4(0, rise + 0.05, 0)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const L = Math.hypot(D / 2, rise + over * rise / (d / 2));
    parts.add(new THREE.BoxGeometry(0.06, 0.2, L), colorMat('#5b4434', 0.8), m.clone().multiply(mat4(sx * W / 2, rise / 2 - 0.05, sz * D / 4, sz * Math.atan2(rise, d / 2), 0, 0)));
  }
}

function nearNeighbours(parts, walls) {
  for (const i of [1, 2]) weathered(walls[i], 1.3); // the near ones show their age
  const dark = colorMat('#2b2622', 0.85), trim = colorMat('#efe9dc', 0.7), tile = roofTileMat();
  // A surround of four trim pieces standing 8 cm off the wall, the dark
  // pane on the wall face behind it: from the street the glass reads set
  // back, and the sill and head throw a shadow. Faces -z (toward the street).
  const win = (x, y, z, w, h) => {
    const t = 0.09, p = 0.08;
    parts.box(w + 2 * t, t, p, trim, x, y + h / 2 + t / 2, z - p / 2);
    parts.box(w + 2 * t + 0.08, t, p + 0.04, trim, x, y - h / 2 - t / 2, z - p / 2 - 0.02); // sill
    for (const sx of [-1, 1]) parts.box(t, h, p, trim, x + sx * (w / 2 + t / 2), y, z - p / 2);
    parts.box(w, h, 0.005, dark, x, y, z - 0.003);
    parts.box(0.03, h, 0.02, trim, x, y, z - 0.03); // meeting rail of the sashes
  };
  // A house (-40, 51.5): two storeys, gable roof, chimney, a deep front
  // porch on posts toward the street, its roof tucked under the eaves.
  {
    const x = -40, z = 51.5, w = 12, d = 8, h = 5.5, wm = walls[2];
    parts.box(w, h, d, wm, x, h / 2, z);
    gable(parts, x, h, z, w, d, 2.6, 0.5, tile, wm);
    parts.box(1.1, 3.6, 1.1, walls[0], x + 3.6, h + 1.6, z + 1.5);
    parts.box(1.3, 0.2, 1.3, trim, x + 3.6, h + 3.45, z + 1.5);
    // a shallow pent roof over the street door, on two brackets (inside the eave line)
    parts.add(new THREE.BoxGeometry(3.2, 0.1, 0.9), tile, mat4(x, 2.75, z - d / 2 - 0.4, -0.25, 0, 0));
    for (const bx of [-1.4, 1.4]) parts.box(0.1, 0.5, 0.6, trim, x + bx, 2.45, z - d / 2 - 0.3);
    for (const wx of [-4, -1.4, 1.4, 4]) { if (Math.abs(wx) > 2) win(wx + x, 1.5, z - d / 2 - 0.01, 0.9, 1.4); win(wx + x, 4.0, z - d / 2 - 0.01, 0.9, 1.2); }
    parts.box(1.1, 2.2, 0.12, colorMat('#2f4a3c', 0.6), x, 1.45, z - d / 2 - 0.02);
  }
  // B corner cafe (16, 52): flat roof behind a parapet, a shopfront of big
  // windows under a fabric awning, rooftop condensers and a stair bulkhead.
  {
    // a warmer, less bright stucco than walls[4], with eased edges
    const wm = texMat('cafeWall', () => { const m = std({ map: T.distantFacadeTexture('#e2d9c6'), roughness: 0.9 }); m.userData.worldUV = 12; m.userData.bevel = 'stone'; return weathered(m, 1.3); });
    const x = 16, z = 52, w = 13, d = 9, h = 6;
    parts.box(w, h, d, wm, x, h / 2, z);
    parts.box(w + 0.3, 0.9, d + 0.3, wm, x, h + 0.45, z);
    parts.box(w - 0.4, 0.05, d - 0.4, colorMat('#8e8a80', 0.95), x, h + 0.2, z);
    parts.box(w + 0.4, 0.14, d + 0.4, trim, x, h + 0.95, z);
    const zf = z - d / 2, frame = colorMat('#2b2f2c', 0.5, 0.4);
    const shopGlass = texMat('shopGlass', () => std({ color: 0x1c2124, roughness: 0.06, envMapIntensity: 1.4 }));
    for (let k = 0; k < 4; k++) {
      const sx = x - 4.5 + k * 3;
      parts.box(2.4, 2.6, 0.01, shopGlass, sx, 1.75, zf - 0.005); // glass on the wall line
      // a shopfront frame standing proud: head, stallriser, mullion, jambs
      parts.box(2.6, 0.12, 0.14, trim, sx, 3.1, zf - 0.07);
      parts.box(2.6, 0.45, 0.12, trim, sx, 0.3, zf - 0.06);
      for (const mx of [-1.25, 0, 1.25]) parts.box(0.07, 2.6, 0.1, frame, sx + mx, 1.75, zf - 0.05);
    }
    // Fabric awning: hangs between its arms, sagging 5 cm mid-span, with a
    // loose valance at the front and two arms back to the wall.
    {
      const aw = new THREE.PlaneGeometry(w - 0.6, 1.5, 24, 6), pa = aw.attributes.position;
      for (let i = 0; i < pa.count; i++) { const u = pa.getX(i) / (w - 0.6) + 0.5, v = pa.getY(i) / 1.5 + 0.5; pa.setZ(i, -0.05 * Math.sin(Math.PI * v) - 0.05 * Math.sin(Math.PI * ((u * 4) % 1)) * v); }
      aw.computeVertexNormals();
      const cloth = colorMat('#2d5a44', 0.85, 0, { side: THREE.DoubleSide });
      parts.add(aw, cloth, mat4(x, 3.35, zf - 0.6, -0.9, 0, 0));
      const front = 3.35 - Math.cos(0.9) * 0.75, fz = zf - 0.6 - Math.sin(0.9) * 0.75;
      const val = new THREE.PlaneGeometry(w - 0.6, 0.25, 48, 1), pv = val.attributes.position;
      for (let i = 0; i < pv.count; i++) pv.setZ(i, 0.015 * Math.sin(pv.getX(i) * 9));
      val.computeVertexNormals();
      parts.add(val, cloth, mat4(x, front - 0.12, fz - 0.01, 0, Math.PI, 0));
      for (const ex of [-1, 1]) parts.rod([x + ex * (w / 2 - 0.35), 3.85, zf], [x + ex * (w / 2 - 0.35), front, fz], 0.015, frame, 6);
    }
    for (const wx of [-4.5, -1.5, 1.5, 4.5]) win(x + wx, 4.6, z - d / 2 - 0.01, 1.0, 1.2);
    for (const [cx, cz] of [[x - 3, z + 1], [x - 1.6, z + 1], [x + 3.4, z - 1.5]]) { parts.box(1.0, 0.8, 0.8, colorMat('#c9c7c0', 0.6, 0.3), cx, h + 0.6, cz); parts.cyl(0.32, 0.32, 0.03, colorMat('#3a3a3a', 0.6), cx, h + 1.01, cz, 12); }
    parts.box(2.6, 2.4, 2.4, wm, x + 4.2, h + 1.2, z + 2.5);
    parts.box(2.8, 0.12, 2.6, trim, x + 4.2, h + 2.45, z + 2.5);
  }
  // C warehouse (30, 58): one tall storey, a wide cart door on the street,
  // a loading door above it with the hoist beam lined up over it, and a low
  // metal gable roof.
  {
    const x = 30, z = 58, w = 12, d = 12, h = 7, wm = walls[1];
    parts.box(w, h, d, wm, x, h / 2, z);
    const metal = colorMat('#9aa0a2', 0.45, 0.6);
    gable(parts, x, h, z, d, w, 1.4, 0.35, metal, wm, Math.PI / 2);
    parts.box(4.2, 3.8, 0.12, colorMat('#5d4a37', 0.8), x, 1.9, z - d / 2 - 0.03);
    for (let k = 0; k < 6; k++) parts.box(4.2, 0.05, 0.14, colorMat('#4a3a2c', 0.8), x, 0.4 + k * 0.62, z - d / 2 - 0.05);
    parts.box(1.6, 1.9, 0.12, colorMat('#5d4a37', 0.8), x, 5.4, z - d / 2 - 0.03);
    parts.box(0.22, 0.3, 1.6, colorMat('#4a3a2c', 0.8), x, 6.6, z - d / 2 - 0.7);       // hoist beam over the loading door
    parts.cyl(0.008, 0.008, 1.2, colorMat('#2a2a2a', 0.5, 0.6), x, 6.2, z - d / 2 - 1.4, 4);
    for (const wx of [-4.2, 4.2]) win(x + wx, 4.6, z - d / 2 - 0.01, 1.2, 0.8);
  }
}

function streets(root) {
  const parts = new Parts();
  parts.box(400, 0.02, 12, MAT.asphalt, 0, -0.01, 37);
  parts.box(400, 0.08, 3, colorMat('#b9b4a8', 0.9), 0, 0.03, 29.5);
  parts.box(400, 0.08, 3, colorMat('#b9b4a8', 0.9), 0, 0.03, 44.5);
  for (let x = -190; x < 200; x += 6) parts.box(3, 0.025, 0.15, colorMat('#e4dcc0', 0.8), x, 0.005, 37);
  root.add(parts.build({ cast: false }));
}

export function buildSurroundings(scene, quality) {
  const root = new THREE.Group();
  root.name = 'surroundings';
  // Ground with a hole under the courtyard deck, so the pool basin shows.
  // Street level: the courtyard deck sits DECK meters above it.
  root.position.y = -DECK;
  const gs = new THREE.Shape().absarc(0, 0, 1800, 0, Math.PI * 2, false);
  const groundMat = texMat('groundTex', () => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d'), n = T.tileNoise(512, 6, 5, 91), id = g.createImageData(512, 512);
    for (let i = 0; i < n.length; i++) {
      const v = n[i], grass = THREE.MathUtils.smoothstep(v, 0.45, 0.6);
      id.data[i * 4] = 112 - grass * 40 + v * 30; id.data[i * 4 + 1] = 112 - grass * 10 + v * 30; id.data[i * 4 + 2] = 104 - grass * 50 + v * 20; id.data[i * 4 + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60);
    return std({ map: t, roughness: 1 });
  });
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(gs, 48), groundMat);
  { const uv = ground.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3600 + 0.5, uv.getY(i) / 3600 + 0.5); }
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true;
  root.add(ground);
  streets(root);
  flaglerCollege(root);
  townBuildings(root);

  // Washington palms: a tall group right behind the garden wall, more over the loggia and around town.
  const palmSpots = [
    [-14, 26.6, 21], [-7, 26.8, 24], [1, 17.6, 19], [7, 18.2, 23], [12.5, 17.5, 17], [18, 18.4, 22],
    [40, -6, 18], [44, 8, 22], [45, -16, 20], [52, 2, 16], [39, 14, 15],
    [-48, 40, 20], [-30, 45, 17], [60, 40, 21], [70, -45, 18], [-60, -50, 19], [20, -48, 24], [-5, -52, 20],
    [90, 15, 23], [95, -60, 19], [-80, 10, 18],
  ];
  const variants = new Map();
  palmSpots.forEach(([x, z, h], i) => {
    const key = i % 5;
    if (!variants.has(key)) variants.set(key, P.washingtonPalm({ height: 20, seed: 30 + key }));
    const palm = variants.get(key).clone();
    palm.position.set(x, 0, z);
    palm.scale.setScalar(h / 20);
    palm.rotation.y = i * 1.3;
    root.add(palm);
  });
  // Live oaks and shrubs around town
  const oak = [P.liveOak({ seed: 7 }), P.liveOak({ seed: 8, height: 9, spread: 14 })];
  const oakSpots = [[30, 26], [-40, 60], [55, 55], [80, -15], [-75, -30], [40, -60], [-20, 70], [100, 40], [-100, 45], [65, 20], [26, 45]];
  const tr = T.rng(77);
  for (let i = 0; i < 46; i++) {
    const a = tr() * Math.PI * 2, d = 45 + tr() * 250;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if ((x > -45 && x < 40 && z > -40 && z < 36) || (x > -56 && x < 12 && z > 46 && z < 96) || (z > 26 && z < 48 && Math.abs(x) < 70)) continue;
    oakSpots.push([x, z]);
  }
  oakSpots.forEach(([x, z], i) => { const o = oak[i % 2].clone(); o.position.set(x, 0, z); o.rotation.y = i; o.scale.setScalar(0.85 + (i % 4) * 0.12); root.add(o); });
  // cabbage palms (shorter, rounder crowns) scattered through town
  const sabal = P.washingtonPalm({ height: 9, seed: 51, fronds: 44 });
  for (let i = 0; i < 26; i++) {
    const a = tr() * Math.PI * 2, d = 42 + tr() * 200;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if ((x > -45 && x < 40 && z > -40 && z < 36) || (x > -56 && x < 12 && z > 46 && z < 96) || (z > 26 && z < 48 && Math.abs(x) < 70)) continue;
    const p = sabal.clone(); p.position.set(x, 0, z); p.rotation.y = i * 2.1; p.scale.setScalar(0.8 + tr() * 0.5); root.add(p);
  }
  scene.add(root);
  mergeStatic(root, 70);
  return root;
}
