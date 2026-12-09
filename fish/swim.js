// Swim mode: the same tank, drawn in 3D around you. The sim is unchanged and still 2D;
// this only adds depth for drawing. Each fish's depth wanders slowly and follows whatever
// it is going after, so fish still meet their food.
//
// To stay fast and match the pixel style it renders at a low resolution and scales up
// with hard pixel edges. Fish are voxel models built from their own pixel sprites, and the
// still parts of the tank are merged into a handful of meshes.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { W, SURFACE, FLOOR, waterColor, SAND, describe, planName, mulberry32 } from "./lib/sim.js";

const D = 220; // how deep the tank is, front to back
const TOP = FLOOR - SURFACE; // height of the water surface above the floor
const X = (x) => x - W / 2, Y = (y) => FLOOR - y;
const col = (c) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const MODE = { explore: "looking around", feed: "going for food", hunt: "hunting", flee: "fleeing", court: "going after a mate" };

// ---------- voxel fish ----------
// How thick each body plan is, side to side, relative to its height. Rays and flatfish are
// drawn from the side in 2D, so in 3D they get wide to read as flat from above.
const THICK = { disc: 0.45, kite: 0.4, lionfish: 0.6, seahorse: 0.6, swordfish: 0.7, shark: 0.85, torpedo: 0.8, eel: 0.9, flat: 1.5, ray: 2.4, boxfish: 1.1, catfish: 1.05, angler: 1, puffer: 1 };

function voxelFish(cv, ox, oy, plan) {
  const w = cv.width, h = cv.height;
  const px = cv.getContext("2d").getImageData(0, 0, w, h).data;
  const a = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : px[(y * w + x) * 4 + 3]);
  // Distance from each pixel to the nearest empty pixel, so the body is thickest in the middle.
  const dist = new Float32Array(w * h).fill(1e9), q = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!a(x, y)) { dist[y * w + x] = 0; q.push(x, y); }
  for (let i = 0; i < q.length; i += 2) {
    const x = q[i], y = q[i + 1], d = dist[y * w + x] + 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (dist[ny * w + nx] > d) { dist[ny * w + nx] = d; q.push(nx, ny); }
    }
  }
  let maxD = 1;
  for (let i = 0; i < w * h; i++) if (dist[i] < 1e8 && dist[i] > maxD) maxD = dist[i];
  const fac = THICK[plan] ?? 0.85, box = plan === "boxfish";
  const hz = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const al = a(x, y);
    if (!al) continue;
    const d = Math.min(dist[y * w + x], 1e3);
    let v = al < 250 ? 0.35 : box ? (d <= 1 ? 0.6 : maxD * 0.75 * fac) : 0.5 + (d - 0.5) * 0.75 * fac;
    hz[y * w + x] = Math.max(0.35, Math.round(v * 2) / 2);
  }
  const pos = [], nor = [], clr = [];
  const c = new THREE.Color();
  const quad = (p, n, k) => {
    // p: four corners; fix the winding so the face points along n.
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) p = [p[0], p[3], p[2], p[1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(...n); clr.push(c.r * k, c.g * k, c.b * k); }
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = hz[y * w + x];
    if (!z) continue;
    const o = (y * w + x) * 4;
    c.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace);
    const x0 = x - ox, x1 = x0 + 1, y1 = oy - y, y0 = y1 - 1;
    quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], 1);
    quad([[x0, y0, -z], [x1, y0, -z], [x1, y1, -z], [x0, y1, -z]], [0, 0, -1], 1);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nz = hz[(y + dy) * w + x + dx] && a(x + dx, y + dy) ? hz[(y + dy) * w + x + dx] : 0;
      if (nz >= z) continue;
      const n = [dx, -dy, 0];
      // The shared edge of this pixel and its neighbour.
      const ex = dx === 1 ? [x1, x1] : dx === -1 ? [x0, x0] : [x0, x1];
      const ey = dy === 1 ? [y0, y0] : dy === -1 ? [y1, y1] : [y0, y1];
      const side = (za, zb) => {
        const pts = dx ? [[ex[0], ey[0], za], [ex[0], ey[1], za], [ex[0], ey[1], zb], [ex[0], ey[0], zb]] : [[ex[0], ey[0], za], [ex[1], ey[0], za], [ex[1], ey[0], zb], [ex[0], ey[0], zb]];
        quad(pts, n, 0.82);
      };
      if (nz === 0) side(-z, z);
      else { side(nz, z); side(-z, -nz); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(clr, 3));
  g.computeBoundingSphere();
  return g;
}

// ---------- the 3D tank ----------
export function createSwim({ getTank, fishSprite, sandTop, plants, heart, skull, seed, onExit }) {
  const r = mulberry32(seed ^ 0x3d3d);
  const host = document.createElement("div");
  host.className = "swim";
  host.innerHTML = `<canvas></canvas>
    <button class="btn swim-x" type="button">Back to the tank</button>
    <span class="chip swim-name" hidden></span>
    <span class="chip swim-hint"></span>
    <div class="swim-pad" aria-hidden="true"><button class="btn" data-v="1" type="button">Up</button><button class="btn" data-v="-1" type="button">Down</button></div>`;
  document.body.append(host);
  document.documentElement.classList.add("swimming");
  const canvas = host.querySelector("canvas"), nameChip = host.querySelector(".swim-name"), hint = host.querySelector(".swim-hint");
  const touch = window.matchMedia("(pointer: coarse)").matches;
  hint.textContent = touch ? "Drag on the left to swim, drag on the right to look" : "Click to look around. WASD to swim, Space and Shift to go up and down, Esc to leave";
  if (!touch) host.querySelector(".swim-pad").remove();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.5, 900);
  const resize = () => {
    const w = innerWidth, h = innerHeight;
    // About 560 pixels across, then scaled up with hard edges.
    renderer.setPixelRatio(Math.min(1, 560 / w));
    renderer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  resize();
  addEventListener("resize", resize);

  const mid = col(waterColor(SURFACE + (FLOOR - SURFACE) * 0.6));
  scene.fog = new THREE.Fog(mid, 20, 360);
  scene.add(new THREE.HemisphereLight(col([190, 240, 255]), col([150, 120, 80]), 1.6));
  const sun = new THREE.DirectionalLight(0xfff6dd, 1.4);
  sun.position.set(60, 300, 80);
  scene.add(sun);

  // Past the fog it's all water, the same color the fog fades to.
  scene.background = mid;

  // Sand, with low dunes and grains of a few colors.
  const sandH = (x3, z3) => Math.max(0.2, Y(sandTop(Math.max(0, Math.min(W - 1, Math.round(x3 + W / 2))))) + 0.9 * Math.sin(z3 / 11 + x3 / 37) + 0.6 * Math.sin(z3 / 5.3 - x3 / 13) + (-z3 / D + 0.5) * 3);
  {
    const g = new THREE.PlaneGeometry(W, D, 120, 56).rotateX(-Math.PI / 2).toNonIndexed();
    const p = g.attributes.position, cs = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) p.setY(i, sandH(p.getX(i), p.getZ(i)));
    for (let i = 0; i < p.count; i += 3) {
      const k = hash(Math.floor(p.getX(i) * 3.1) + Math.floor(p.getZ(i) * 7.7) * 997);
      const s = k < 0.08 ? [214, 176, 108] : k > 0.94 ? [250, 228, 170] : SAND;
      c.copy(col(s));
      for (let j = 0; j < 3; j++) cs.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(cs, 3));
    scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  }

  // Everything that doesn't move is built from simple shapes, then merged by color.
  const still = [];
  const put = (geo, hex, x, y, z, ry = 0, rx = 0, rz = 0, s = [1, 1, 1]) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(...s));
    still.push({ geo, hex, m });
  };
  const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const CYL = (r1, r2, h, n = 8) => new THREE.CylinderGeometry(r1, r2, h, n);
  const vents = [];

  // Rocks: lumpy, low-poly stones scattered over the sand.
  const rock = (x, z, size, hex) => {
    const g = new THREE.IcosahedronGeometry(size, 0);
    const p = g.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
      if (!seen.has(key)) seen.set(key, 0.75 + r() * 0.5);
      const k = seen.get(key);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k);
    }
    put(g, hex, x, sandH(x, z) + size * 0.2, z, r() * 6);
  };
  const ROCK = [0x7b86a8, 0x6a7396, 0x8f8aa0, 0x5f6b8c];
  for (let i = 0; i < 16; i++) {
    const x = (r() - 0.5) * (W - 30), z = (r() < 0.6 ? -1 : 1) * (20 + r() * (D / 2 - 30));
    rock(x, z, 4 + r() * 9, ROCK[i % 4]);
    for (let k = 0; k < 2; k++) rock(x + (r() - 0.5) * 16, z + (r() - 0.5) * 16, 1.5 + r() * 3, ROCK[(i + k + 1) % 4]);
  }

  // Corals and tube sponges.
  const CORAL = [0xff7d8c, 0xff9f4a, 0xc77dff, 0xffd440, 0xff5fa2];
  for (let i = 0; i < 12; i++) {
    const x = (r() - 0.5) * (W - 40), z = (r() - 0.5) * (D - 40), base = sandH(x, z), hex = CORAL[i % CORAL.length];
    if (i % 3 === 2) {
      for (let k = 0; k < 4; k++) { const hh = 6 + r() * 10; put(CYL(1.6, 2, hh, 6), hex, x + (r() - 0.5) * 6, base + hh / 2, z + (r() - 0.5) * 6); }
      continue;
    }
    const grow = (px, py, pz, len, ang, yaw, depth) => {
      const dx = Math.sin(ang) * Math.cos(yaw), dy = Math.cos(ang), dz = Math.sin(ang) * Math.sin(yaw);
      put(CYL(0.7 * depth, 0.9 * depth, len, 5), hex, px + (dx * len) / 2, py + (dy * len) / 2, pz + (dz * len) / 2, -yaw, 0, -ang);
      if (depth > 0.6) for (let k = 0; k < 2; k++) grow(px + dx * len, py + dy * len, pz + dz * len, len * 0.75, ang + (k ? 0.55 : -0.55) * (0.6 + r() * 0.6), yaw + (r() - 0.5) * 1.5, depth * 0.75);
    };
    grow(x, base, z, 5 + r() * 3, 0, r() * 6, 1.4);
  }

  // Grass tufts.
  for (let i = 0; i < 40; i++) {
    const x = (r() - 0.5) * (W - 20), z = (r() - 0.5) * (D - 20);
    for (let k = 0; k < 5; k++) { const hh = 3 + r() * 6; put(BOX(0.7, hh, 0.7), k % 2 ? 0x4fae6a : 0x6fd38a, x + (r() - 0.5) * 4, sandH(x, z) + hh / 2, z + (r() - 0.5) * 4, 0, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5); }
  }

  // The bigger decorations, the kind people put in tanks.
  const DECOR = {
    castle(x, z) {
      const y = sandH(x, z) - 1, stone = 0xa9a7c4, dark = 0x4e4a6e, roof = 0xd2708c;
      put(BOX(64, 36, 34), stone, x, y + 18, z);
      for (let k = 0; k < 10; k++) put(BOX(4, 4, 4), stone, x - 30 + k * 6.6, y + 38, z + 15);
      for (const [tx, tz, th] of [[-34, 16, 60], [34, 16, 54], [-34, -16, 52], [34, -16, 58], [0, 0, 78]]) {
        put(CYL(8, 9, th), stone, x + tx, y + th / 2, z + tz);
        put(new THREE.ConeGeometry(10, 16, 8), roof, x + tx, y + th + 8, z + tz);
        put(BOX(3, 5, 1), dark, x + tx, y + th - 12, z + tz + 8.6);
      }
      put(BOX(12, 18, 2), dark, x, y + 9, z + 17);
    },
    ship(x, z) {
      const y = sandH(x, z) - 4, wood = 0xa0663e, dark = 0x7a4a2c, sail = 0xe6dcc0;
      const s = new THREE.Shape();
      s.moveTo(-60, 10); s.lineTo(56, 18); s.lineTo(46, -6); s.lineTo(-50, -8); s.closePath();
      const hull = new THREE.ExtrudeGeometry(s, { depth: 30, bevelEnabled: false }).translate(0, 0, -15);
      put(hull, wood, x, y + 8, z, 0.3, 0.08, -0.1);
      put(BOX(110, 2, 26), dark, x, y + 22, z, 0.3, 0.08, -0.1);
      put(CYL(1.8, 2.2, 70, 6), wood, x - 2, y + 50, z, 0, 0.1, -0.25);
      put(BOX(34, 2, 2), wood, x + 4, y + 66, z, 0.3, 0, -0.25);
      put(new THREE.PlaneGeometry(26, 24), sail, x + 6, y + 53, z, 0.3, 0, -0.25);
      for (let k = 0; k < 5; k++) put(CYL(2, 2, 1, 6), dark, x - 34 + k * 15, y + 12 + k * 0.6, z + 15.5, 0.3, Math.PI / 2);
    },
    arch(x, z) {
      put(new THREE.TorusGeometry(36, 9, 5, 10, Math.PI), 0x6e7899, x, sandH(x, z) - 2, z, r() * 0.6);
      for (let k = 0; k < 4; k++) rock(x + (k - 1.5) * 22, z + (r() - 0.5) * 14, 5 + r() * 5, ROCK[k]);
    },
    chest(x, z) {
      const y = sandH(x, z) - 1, wood = 0x93582f, gold = 0xffc83c;
      put(BOX(26, 14, 16), wood, x, y + 7, z);
      for (const dx of [-9, 9]) put(BOX(2, 14.4, 16.4), gold, x + dx, y + 7, z);
      put(new THREE.CylinderGeometry(8, 8, 26, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood, x, y + 14, z - 8, 0, -0.9);
      put(BOX(22, 3, 12), 0xffe070, x, y + 14.5, z);
      for (let k = 0; k < 8; k++) put(CYL(1.6, 1.6, 0.6, 8), gold, x + 15 + r() * 10, sandH(x + 18, z) + 0.4, z + (r() - 0.5) * 12);
      vents.push([x, y + 18, z]);
    },
    helmet(x, z) {
      const y = sandH(x, z) - 1, brass = 0xcc9640, dark = 0x6b4a22, glass = 0x2a4c78;
      put(CYL(15, 17, 8, 10), dark, x, y + 4, z);
      put(new THREE.SphereGeometry(15, 10, 8), brass, x, y + 20, z);
      for (const [a, s] of [[0, 6.5], [-1.2, 4], [1.2, 4]]) {
        put(CYL(s, s, 3, 10), dark, x + Math.sin(a) * 14.5, y + 20, z + Math.cos(a) * 14.5, a, Math.PI / 2);
        put(CYL(s - 1.4, s - 1.4, 3.4, 10), glass, x + Math.sin(a) * 14.8, y + 20, z + Math.cos(a) * 14.8, a, Math.PI / 2);
      }
      put(CYL(2.5, 2.5, 5, 6), dark, x, y + 36, z);
      vents.push([x, y + 38, z]);
    },
    columns(x, z) {
      const y = sandH(x, z) - 1, stone = 0xe4dfcc;
      put(CYL(5, 5, 48, 10), stone, x - 14, y + 24, z); put(BOX(14, 4, 14), stone, x - 14, y + 49, z);
      put(CYL(5, 5, 22, 10), stone, x + 12, y + 11, z - 6);
      put(CYL(5, 5, 34, 10), stone, x + 4, y + 4, z + 14, 0.4, 0, Math.PI / 2);
    },
    amphora(x, z) {
      const y = sandH(x, z), pts = [[0, 0], [6, 2], [9, 10], [8, 18], [4, 24], [3.5, 30], [5, 31]].map(([a, b]) => new THREE.Vector2(a, b));
      put(new THREE.LatheGeometry(pts, 10), 0xc8683f, x, y + 7, z, r() * 6, 0, 1.4);
    },
  };
  const big = ["castle", "ship", "arch"].sort(() => r() - 0.5), small = ["chest", "helmet", "columns", "amphora"].sort(() => r() - 0.5);
  DECOR[big[0]](-W / 4 + (r() - 0.5) * 40, -D / 2 + 50);
  DECOR[big[1]](W / 4 + (r() - 0.5) * 40, -D / 2 + 55);
  DECOR[small[0]](-W / 3 + r() * 40, 10 + r() * 30);
  DECOR[small[1]](W / 3 - r() * 40, -10 - r() * 30);
  DECOR[small[2]]((r() - 0.5) * 80, -30 + r() * 20);
  vents.push([X(W * 0.62), sandH(X(W * 0.62), 40) + 1, 40]);

  // Glass walls and a dark frame, so you can tell where the tank ends.
  const frame = 0x1b2346, e = 3;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(BOX(e, TOP + 8, e), frame, (sx * W) / 2, TOP / 2, (sz * D) / 2);
  for (const sz of [-1, 1]) { put(BOX(W, e, e), frame, 0, TOP + 3, (sz * D) / 2); put(BOX(W, e, e), frame, 0, -1, (sz * D) / 2); }
  for (const sx of [-1, 1]) { put(BOX(e, e, D), frame, (sx * W) / 2, TOP + 3, 0); put(BOX(e, e, D), frame, (sx * W) / 2, -1, 0); }

  // Merge everything still into one mesh per color.
  const byHex = new Map();
  for (const s of still) {
    let g = s.geo.index ? s.geo.toNonIndexed() : s.geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== "position") g.deleteAttribute(k);
    g.applyMatrix4(s.m);
    if (!byHex.has(s.hex)) byHex.set(s.hex, []);
    byHex.get(s.hex).push(g);
    s.geo.dispose();
  }
  const mats = new Map();
  const lam = (hex) => { if (!mats.has(hex)) mats.set(hex, new THREE.MeshLambertMaterial({ color: hex, flatShading: true, side: hex === 0xe6dcc0 ? THREE.DoubleSide : THREE.FrontSide })); return mats.get(hex); };
  for (const [hex, gs] of byHex) { scene.add(new THREE.Mesh(mergeGeometries(gs), lam(hex))); gs.forEach((g) => g.dispose()); }

  const glassMat = new THREE.MeshBasicMaterial({ color: 0xbff0ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false });
  for (const [w, x, z, ry] of [[W, 0, -D / 2, 0], [W, 0, D / 2, 0], [D, -W / 2, 0, Math.PI / 2], [D, W / 2, 0, Math.PI / 2]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, TOP + 4), glassMat);
    m.position.set(x, TOP / 2, z); m.rotation.y = ry;
    scene.add(m);
  }

  // The water surface, seen from below, with ripples drifting across it.
  const ripple = document.createElement("canvas");
  ripple.width = ripple.height = 64;
  {
    const c = ripple.getContext("2d");
    c.fillStyle = "#9fe3ff"; c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#e8fbff";
    for (let i = 0; i < 40; i++) c.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 3 + Math.floor(r() * 6), 1);
  }
  const rippleTex = new THREE.CanvasTexture(ripple);
  rippleTex.wrapS = rippleTex.wrapT = THREE.RepeatWrapping;
  rippleTex.magFilter = THREE.NearestFilter; rippleTex.colorSpace = THREE.SRGBColorSpace;
  rippleTex.repeat.set(8, 4);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ map: rippleTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  surface.rotation.x = Math.PI / 2; surface.position.y = TOP;
  scene.add(surface);

  // Light rays slanting down from the surface. They turn to face you.
  const rayMat = new THREE.MeshBasicMaterial({ color: 0xfffbe0, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const rays = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(10 + r() * 14, TOP * 1.2).translate(0, -TOP * 0.6, 0), rayMat.clone());
    m.position.set((r() - 0.5) * W * 0.9, TOP, (r() - 0.5) * D * 0.8);
    m.rotation.order = "YXZ"; m.userData = { tilt: 0.25 + r() * 0.1, ph: r() * 6 };
    scene.add(m); rays.push(m);
  }

  // Kelp, swaying, at the sim's plant spots (that's where the algae grows) and more behind.
  const kelps = plants.map((x) => ({ x: X(x), z: (r() - 0.5) * D * 0.6, segs: 16 + Math.floor(r() * 14), ph: r() * 6 }));
  for (let i = 0; i < 10; i++) kelps.push({ x: (r() - 0.5) * (W - 20), z: -D / 2 + 8 + r() * 40, segs: 24 + Math.floor(r() * 22), ph: r() * 6 });
  const nK = kelps.reduce((s, k) => s + k.segs + Math.ceil(k.segs / 3), 0);
  const kelpMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 3.2, 2.4), new THREE.MeshLambertMaterial({ flatShading: true }), nK);
  {
    let i = 0;
    for (const k of kelps) { k.base = sandH(k.x, k.z); for (let s = 0; s < k.segs + Math.ceil(k.segs / 3); s++) kelpMesh.setColorAt(i++, col(s >= k.segs ? [118, 212, 120] : s % 2 ? [58, 166, 92] : [72, 184, 104])); }
  }
  scene.add(kelpMesh);
  const dummy = new THREE.Object3D();
  const updateKelp = (t) => {
    let i = 0;
    for (const k of kelps) {
      const at = (s) => [k.x + Math.sin(t * 1.1 + s * 0.33 + k.ph) * s * 0.16, k.base + s * 3 + 1.6, k.z + Math.sin(t * 0.8 + s * 0.25 + k.ph * 1.3) * s * 0.1];
      for (let s = 0; s < k.segs; s++) { const p = at(s); dummy.position.set(...p); dummy.rotation.set(0, s * 0.4, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); kelpMesh.setMatrixAt(i++, dummy.matrix); }
      for (let s = 1; s < k.segs + 2; s += 3) {
        const p = at(Math.min(s, k.segs - 1)), side = s % 6 === 1 ? 1 : -1;
        dummy.position.set(p[0] + side * 2.6 * Math.cos(s), p[1], p[2] + side * 2.6 * Math.sin(s)); dummy.rotation.set(0, s, side * 0.5); dummy.scale.set(1.5, 0.45, 0.8); dummy.updateMatrix();
        kelpMesh.setMatrixAt(i++, dummy.matrix);
      }
    }
    kelpMesh.instanceMatrix.needsUpdate = true;
  };

  // Points: specks in the water, food, eggs and bubbles. They draw as little squares.
  const points = (n, size, color, opacity = 1) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    if (!color) g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const mat = new THREE.PointsMaterial({ size, color: color ?? 0xffffff, vertexColors: !color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    // Keep specks right in front of you from filling the screen.
    mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <fog_vertex>", "gl_PointSize = min(gl_PointSize, 5.0);\n#include <fog_vertex>"); };
    const m = new THREE.Points(g, mat);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const motes = points(500, 0.6, 0xeefaff, 0.5);
  const moteSeed = Array.from({ length: 500 }, () => [(r() - 0.5) * W, r() * TOP, (r() - 0.5) * D, r() * 6]);
  const foodPts = points(420, 1.3, null);
  const eggPts = points(200, 1.6, 0xffd296);
  const bubblePts = points(240, 1.1, 0xf0fbff, 0.85);
  const bubbles = [];
  const FOODC = { plankton: col([236, 255, 180]), algae: col([126, 232, 120]), bit: col([232, 170, 120]) };

  // Depth for things the 2D sim doesn't give a depth to.
  const zOf = new WeakMap();
  const kelpNear = (x3) => kelps.slice(0, plants.length).reduce((b, k) => (Math.abs(k.x - x3) < Math.abs(b.x - x3) ? k : b), kelps[0]);
  const foodZ = (p) => {
    let z = zOf.get(p);
    if (z === undefined) { z = p.kind === "algae" && kelps.length ? kelpNear(X(p.x)).z + (Math.random() - 0.5) * 10 : (Math.random() - 0.5) * (D - 30); zOf.set(p, z); }
    return z;
  };

  // ---------- fish ----------
  const fishMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const fishes = new Map(); // id -> state
  const fishState = (f) => {
    let s = fishes.get(f.id);
    if (!s) {
      const home = (hash(f.id) - 0.5) * D * 0.75;
      s = { mesh: new THREE.Mesh(undefined, fishMat), geos: null, home, z: home, pz: home, yaw: f.face > 0 ? 0 : Math.PI, wag: Math.random() * 4, x: f.x, y: f.y };
      scene.add(s.mesh);
      fishes.set(f.id, s);
    }
    // Built once at adult size; young fish are the same model scaled down.
    if (!s.geos) {
      const plan = planName(f.g);
      s.adult = f.T.len;
      s.geos = [-1, 0, 1].map((wag) => { const sp = fishSprite(f.g, f.T.len, f.T.ht, wag, f.id, false); return voxelFish(sp.cv, sp.ox, sp.oy, plan); });
    }
    return s;
  };
  const zFor = (o) => (o.g ? fishes.get(o.id)?.z : o.kind ? foodZ(o) : undefined);

  // ---------- hearts and skulls ----------
  const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; };
  const heartMat = new THREE.SpriteMaterial({ map: tex(heart), transparent: true, depthWrite: false });
  const skullMat = new THREE.SpriteMaterial({ map: tex(skull), transparent: true, depthWrite: false });
  const marks = [];
  let lastFx = getTank().t;
  const nearestZ = (x, y) => {
    let best = null, bd = Infinity;
    for (const s of fishes.values()) { const d = (s.x - x) ** 2 + (s.y - y) ** 2; if (d < bd) { bd = d; best = s; } }
    return best ? best.z : 0;
  };

  // ---------- swimming ----------
  const cam = { x: 0, y: TOP * 0.45, z: D / 2 - 12, yaw: 0, pitch: -0.08, vx: 0, vy: 0, vz: 0 };
  const keys = new Set();
  let up = 0;
  const onKey = (e) => {
    if (e.type === "keydown") {
      if (e.code === "Escape" && !document.pointerLockElement) { exit(); return; }
      keys.add(e.code);
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    } else keys.delete(e.code);
  };
  addEventListener("keydown", onKey); addEventListener("keyup", onKey);
  const look = (dx, dy, k) => { cam.yaw -= dx * k; cam.pitch = THREE.MathUtils.clamp(cam.pitch - dy * k, -1.3, 1.3); };
  let drag = null;
  const onMouseMove = (e) => {
    if (document.pointerLockElement === canvas) look(e.movementX, e.movementY, 0.0024);
    else if (drag) { look(e.clientX - drag[0], e.clientY - drag[1], 0.005); drag = [e.clientX, e.clientY]; }
  };
  canvas.addEventListener("mousedown", (e) => { drag = [e.clientX, e.clientY]; if (!touch && canvas.requestPointerLock) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} } });
  addEventListener("mouseup", () => (drag = null));
  addEventListener("mousemove", onMouseMove);
  // Touch: the left half is a stick for swimming, the right half drags to look.
  const tp = new Map();
  let stick = [0, 0];
  const onTouch = (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (e.type === "touchstart") tp.set(t.identifier, { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, left: t.clientX < innerWidth / 2 });
      else if (e.type === "touchmove") {
        const p = tp.get(t.identifier);
        if (!p) continue;
        if (p.left) stick = [THREE.MathUtils.clamp((t.clientX - p.x0) / 60, -1, 1), THREE.MathUtils.clamp((t.clientY - p.y0) / 60, -1, 1)];
        else look(t.clientX - p.x, t.clientY - p.y, 0.006);
        p.x = t.clientX; p.y = t.clientY;
      } else { const p = tp.get(t.identifier); if (p?.left) stick = [0, 0]; tp.delete(t.identifier); }
    }
  };
  for (const ev of ["touchstart", "touchmove", "touchend", "touchcancel"]) canvas.addEventListener(ev, onTouch, { passive: false });
  for (const b of host.querySelectorAll(".swim-pad button")) {
    const v = Number(b.dataset.v);
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); up = v; });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, () => (up = 0));
  }
  host.querySelector(".swim-x").addEventListener("click", () => exit());

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), tmp = new THREE.Vector3();
  let t = 0, nameT = 0;
  function render(dt) {
    t += dt;
    const tank = getTank();

    // Swim: you move the way you look, and drift to a stop.
    const k = (c) => (keys.has(c) ? 1 : 0);
    const f = k("KeyW") + k("ArrowUp") - k("KeyS") - k("ArrowDown") - stick[1];
    const s = k("KeyD") + k("ArrowRight") - k("KeyA") - k("ArrowLeft") + stick[0];
    const u = k("Space") + k("KeyE") - k("ShiftLeft") - k("ShiftRight") - k("KeyQ") + up;
    fwd.set(-Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), -Math.cos(cam.yaw) * Math.cos(cam.pitch));
    right.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    const acc = 150;
    cam.vx += (fwd.x * f + right.x * s) * acc * dt; cam.vy += (fwd.y * f + u) * acc * dt; cam.vz += (fwd.z * f + right.z * s) * acc * dt;
    const damp = Math.exp(-2.6 * dt);
    cam.vx *= damp; cam.vy *= damp; cam.vz *= damp;
    cam.x = THREE.MathUtils.clamp(cam.x + cam.vx * dt, -W / 2 + 5, W / 2 - 5);
    cam.z = THREE.MathUtils.clamp(cam.z + cam.vz * dt, -D / 2 + 5, D / 2 - 5);
    cam.y = THREE.MathUtils.clamp(cam.y + cam.vy * dt, sandH(cam.x, cam.z) + 4, TOP - 4);
    camera.position.set(cam.x, cam.y + Math.sin(t * 1.6) * 0.35, cam.z);
    camera.rotation.set(cam.pitch, cam.yaw, Math.sin(t * 0.9) * 0.01, "YXZ");

    // Fish.
    const live = new Set();
    let seen = null, seenD = Infinity;
    for (const fi of tank.fish) {
      const st = fishState(fi);
      live.add(fi.id);
      // Depth wanders, and follows whatever the fish is going after.
      let tz = st.home + Math.sin(t * 0.13 + fi.id * 1.7) * 30 + Math.sin(t * 0.05 + fi.id) * 20;
      if (fi.aim) {
        const az = zFor(fi.aim);
        if (az !== undefined) { const d = Math.hypot(fi.aim.x - fi.x, fi.aim.y - fi.y), w = THREE.MathUtils.clamp(1 - d / 70, 0, 1); tz += (az - tz) * w; }
      }
      st.pz = st.z;
      st.z = THREE.MathUtils.clamp(st.z + (tz - st.z) * Math.min(1, dt * 1.4), -D / 2 + 8, D / 2 - 8);
      st.x = fi.x; st.y = fi.y;
      const vz = (st.z - st.pz) / Math.max(dt, 1e-3), vx = Math.abs(fi.vx) < 1.5 ? fi.face * 1.5 : fi.vx;
      const want = Math.atan2(-vz, vx);
      let dyaw = ((want - st.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      st.yaw += dyaw * Math.min(1, dt * 5);
      const pitch = fi.T.plan === "seahorse" ? 0 : THREE.MathUtils.clamp(Math.atan2(-fi.vy, Math.hypot(fi.vx, vz)) * 0.6, -0.6, 0.6);
      st.wag += dt * 60 * (0.05 + Math.hypot(fi.vx, fi.vy) * 0.006);
      st.mesh.geometry = st.geos[[1, 2, 1, 0][Math.floor(st.wag) % 4]];
      st.mesh.position.set(X(fi.x), Y(fi.y), st.z);
      st.mesh.rotation.set(0, st.yaw, pitch, "YZX");
      st.mesh.scale.setScalar(Math.max(0.3, fi.len / st.adult));
      // Which fish are you looking at?
      tmp.copy(st.mesh.position).sub(camera.position);
      const d = tmp.length();
      if (d < 150 && d < seenD && tmp.dot(fwd) / d > 0.985 - fi.len / d / 4) { seen = fi; seenD = d; }
    }

    // Hearts and skulls.
    for (const e of tank.effects) {
      if (e.t <= lastFx || (e.type !== "hatch" && e.type !== "death")) continue;
      const m = new THREE.Sprite(e.type === "hatch" ? heartMat.clone() : skullMat.clone());
      m.position.set(X(e.x), Y(e.y), nearestZ(e.x, e.y));
      m.scale.set(7, 8, 1);
      m.userData = { age: 0, life: e.type === "hatch" ? 1.4 : 1.8, rise: e.type === "hatch" ? 10 : 6, max: e.type === "hatch" ? 1 : 0.6 };
      scene.add(m); marks.push(m);
    }
    if (tank.effects.length) lastFx = Math.max(lastFx, ...tank.effects.map((e) => e.t));
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i], u = m.userData;
      u.age += dt; m.position.y += u.rise * dt;
      m.material.opacity = u.max * Math.min(1, u.age / 0.2, (u.life - u.age) / 0.6);
      if (u.age >= u.life) { scene.remove(m); m.material.dispose(); marks.splice(i, 1); }
    }

    for (const [id, st] of fishes) if (!live.has(id)) { scene.remove(st.mesh); st.geos.forEach((g) => g.dispose()); fishes.delete(id); }

    // Food and eggs.
    {
      const p = foodPts.geometry.attributes.position, c = foodPts.geometry.attributes.color;
      const n = Math.min(420, tank.food.length);
      for (let i = 0; i < n; i++) { const fo = tank.food[i], cc = FOODC[fo.kind] || FOODC.bit; p.setXYZ(i, X(fo.x), Y(fo.y), foodZ(fo)); c.setXYZ(i, cc.r, cc.g, cc.b); }
      foodPts.geometry.setDrawRange(0, n);
      p.needsUpdate = c.needsUpdate = true;
      const ep = eggPts.geometry.attributes.position, ne = Math.min(200, tank.eggs.length);
      for (let i = 0; i < ne; i++) { const eg = tank.eggs[i]; if (!zOf.has(eg)) zOf.set(eg, nearestZ(eg.x, eg.y)); ep.setXYZ(i, X(eg.x), Y(eg.y), zOf.get(eg)); }
      eggPts.geometry.setDrawRange(0, ne);
      ep.needsUpdate = true;
    }

    // Bubbles, specks, kelp, rays and ripples.
    for (const v of vents) if (Math.random() < dt * 1.6 && bubbles.length < 240) bubbles.push([v[0] + (Math.random() - 0.5) * 2, v[1], v[2] + (Math.random() - 0.5) * 2, Math.random() * 6]);
    for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b[1] += 18 * dt; b[3] += dt * 4; if (b[1] > TOP) bubbles.splice(i, 1); }
    {
      const p = bubblePts.geometry.attributes.position;
      bubbles.forEach((b, i) => p.setXYZ(i, b[0] + Math.sin(b[3]) * 0.8, b[1], b[2] + Math.cos(b[3]) * 0.8));
      bubblePts.geometry.setDrawRange(0, bubbles.length); p.needsUpdate = true;
      const mp = motes.geometry.attributes.position;
      moteSeed.forEach((m, i) => mp.setXYZ(i, ((m[0] + t * 1.5 + W * 1.5) % W) - W / 2, m[1] + Math.sin(t * 0.3 + m[3]) * 3, m[2] + Math.cos(t * 0.2 + m[3]) * 3));
      mp.needsUpdate = true;
    }
    updateKelp(t);
    for (const m of rays) { m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z); m.rotation.z = m.userData.tilt; m.material.opacity = 0.06 + 0.04 * Math.sin(t * 0.4 + m.userData.ph); }
    rippleTex.offset.set(t * 0.02, t * 0.013);

    renderer.render(scene, camera);

    // Name the fish in front of you.
    nameT -= dt;
    if (nameT <= 0) {
      nameT = 0.2;
      nameChip.hidden = !seen;
      if (seen) nameChip.textContent = `${cap(describe(seen.g))}, ${MODE[seen.mode] || "swimming"}`;
    }
  }

  let gone = false;
  function exit() {
    if (gone) return;
    gone = true;
    if (document.pointerLockElement) document.exitPointerLock();
    removeEventListener("keydown", onKey); removeEventListener("keyup", onKey);
    removeEventListener("mousemove", onMouseMove); removeEventListener("resize", resize);
    scene.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); }); });
    for (const st of fishes.values()) st.geos.forEach((g) => g.dispose());
    renderer.dispose(); renderer.forceContextLoss();
    host.remove();
    document.documentElement.classList.remove("swimming");
    onExit();
  }
  return { render, exit };
}
