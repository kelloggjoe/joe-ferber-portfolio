// The view beyond the courtyard: Flagler College's spired towers, red tile
// roofs of old St. Augustine, Washington palms, live oaks and the street.
import * as THREE from 'three';
import { Parts, MAT, std, colorMat, texMat, hipRoofGeometry, roofTileMat, mat4 } from './common.js?v=aa159ba58d';
import * as T from './textures.js?v=96cba8dc51';
import * as P from './plants.js?v=f8dd3086a8';
import { mergeStatic } from './decor.js?v=80143e4c5e';

function brick() { return texMat('brick', () => { const m = std({ map: T.brickTexture(), roughness: 0.85 }); m.userData.worldUV = 2.5; return m; }); }
function coquina() { return texMat('coquina', () => { const m = std({ map: T.coquinaTexture(), roughness: 0.95 }); m.userData.worldUV = 4; return m; }); }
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

function flaglerCollege(root) {
  const parts = new Parts();
  const C = coquina(), B = brick(), D = darkOpening();
  const cx = 0, cz = 0;
  // main hall block
  parts.box(26, 17, 46, C, cx + 8, 8.5, cz);
  for (let y = 4.5; y < 17; y += 4.2) parts.box(26.1, 0.4, 46.1, B, cx + 8, y, cz);
  for (let zz = -20; zz <= 20; zz += 3) for (let y = 1.5; y < 15; y += 4.2) parts.box(0.1, 2.2, 1.1, D, cx - 5.05, y + 1, cz + zz);
  parts.add(hipRoofGeometry(26, 46, 6, 0.6), roofTileMat(), mat4(cx + 8, 17, cz));
  // central gable entrance between the towers
  parts.box(12, 21, 10, C, cx - 3, 10.5, cz);
  parts.add(hipRoofGeometry(12, 10, 4, 0.5), roofTileMat(), mat4(cx - 3, 21, cz));
  parts.box(0.2, 6, 4, D, cx - 9.05, 3, cz);
  flaglerTower(parts, cx - 4, cz - 13);
  flaglerTower(parts, cx - 4, cz + 13);
  // smaller domed turret
  parts.box(5, 24, 5, C, cx + 16, 12, cz + 18);
  parts.add(new THREE.SphereGeometry(2.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), roofTileMat(), mat4(cx + 16, 24, cz + 18));
  // Seen beyond the low south side, behind the bar (as in the Soltana photo).
  const g = parts.build({ receive: false });
  g.position.set(-35, 0, 240);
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
    if (x > -75 && x < 5 && z > 200 && z < 280) return true;     // Flagler College
    if (z > 26 && z < 48 && x > -70 && x < 70) return true;      // King Street
    return placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + rad + 3);
  };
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
  const gs = new THREE.Shape().absarc(0, 0, 1800, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.moveTo(-21.5, 17.5); hole.lineTo(21.5, 17.5); hole.lineTo(21.5, -16.5); hole.lineTo(-21.5, -16.5); hole.lineTo(-21.5, 17.5);
  gs.holes.push(hole);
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
    if ((x > -45 && x < 40 && z > -40 && z < 36) || (x > -75 && x < 5 && z > 200 && z < 280) || (z > 26 && z < 48 && Math.abs(x) < 70)) continue;
    oakSpots.push([x, z]);
  }
  oakSpots.forEach(([x, z], i) => { const o = oak[i % 2].clone(); o.position.set(x, 0, z); o.rotation.y = i; o.scale.setScalar(0.85 + (i % 4) * 0.12); root.add(o); });
  // cabbage palms (shorter, rounder crowns) scattered through town
  const sabal = P.washingtonPalm({ height: 9, seed: 51, fronds: 44 });
  for (let i = 0; i < 26; i++) {
    const a = tr() * Math.PI * 2, d = 42 + tr() * 200;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if ((x > -45 && x < 40 && z > -40 && z < 36) || (x > -75 && x < 5 && z > 200 && z < 280) || (z > 26 && z < 48 && Math.abs(x) < 70)) continue;
    const p = sabal.clone(); p.position.set(x, 0, z); p.rotation.y = i * 2.1; p.scale.setScalar(0.8 + tr() * 0.5); root.add(p);
  }
  scene.add(root);
  mergeStatic(root, 70);
  return root;
}
