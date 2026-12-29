// Wedding weekend styling: the welcome party (pavilion and pool) and the
// rehearsal dinner (pavilion). All of it lives in one decor group,
// "weekend", so a single switch turns the whole look on and off.
//
// The styling follows what wedding editorials keep returning to for warm-
// weather welcome parties: lantern-lit lounges on kilim rugs, florals that
// climb and hang (an arch, garlanded railings, suspended hoops), floating
// blooms and candles on the pool, a champagne tower, a gelato cart, a neon
// monogram photo wall, live music, and tables layered with tapers, menus and
// coloured glass.
import * as THREE from 'three';
import { Parts, MAT, std, colorMat, glowMat, texMat, fabricMat, mat4, animators, nightGlow, makeTranslucent, cushionGeom } from './common.js?v=66f25ca686';
import { BLOOMS, glassMat, goldMat, leafMat, euca, bloom, arrangement } from './celebration.js?v=3207443d14';
import * as T from './textures.js?v=96cba8dc51';
import { DETAIL } from './detail.js?v=85408405a8';
import { spokedWheel, wovenBasket, citrusGeom, settleFruit } from './detailgeo.js?v=2d5fa029f0';

// Builders for the wedding weekend; decor.js imports and registers them.
export const weekendBuilders = {};
const builders = weekendBuilders;

const GREEN = '#14513d', BLUSH = '#e8a48f', CREAM = '#f6f1e6', INK = '#2b2a26';
const SERIF = '"Cormorant Garamond", "Playfair Display", Didot, Georgia, "Times New Roman", serif';
const plane = new THREE.PlaneGeometry(1, 1);
// floor-length cloths: 1 cm off the deck, or just touching it in the detail version
const HEM = DETAIL ? 0.001 : 0.01;

// ----------------------------------------------------------------- textures
function lettered(key, w, h, draw) { return T.drawnTexture(key, w, h, draw, { fonts: true }); }

function kilimTexture(seed = 1) {
  return T.drawnTexture('kilim' + seed, 512, 768, (g, W, H) => {
    const r = T.rng(seed);
    const pal = ['#b3563c', '#e3b59a', '#efe4cf', '#2f5d4a', '#c98f5a', '#7a2f2a'];
    g.fillStyle = pal[0]; g.fillRect(0, 0, W, H);
    g.fillStyle = pal[2]; g.fillRect(18, 18, W - 36, H - 36);
    g.fillStyle = pal[0]; g.fillRect(34, 34, W - 68, H - 68);
    // stacked bands of diamonds and zigzags
    for (let y = 50, band = 0; y < H - 60; y += 56, band++) {
      const c1 = pal[(band * 2 + 1) % pal.length], c2 = pal[(band * 3 + 3) % pal.length];
      g.fillStyle = c1; g.fillRect(40, y, W - 80, 8);
      for (let x = 40; x < W - 60; x += 44) {
        g.fillStyle = band % 2 ? c2 : c1;
        g.beginPath(); g.moveTo(x + 22, y + 12); g.lineTo(x + 40, y + 30); g.lineTo(x + 22, y + 48); g.lineTo(x + 4, y + 30); g.closePath(); g.fill();
        g.fillStyle = pal[2]; g.fillRect(x + 18, y + 26, 8, 8);
      }
    }
    // woven texture
    const id = g.getImageData(0, 0, W, H), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const p = i / 4, x = p % W, y = (p / W) | 0, k = ((x + y) % 4 < 2 ? 8 : -8) + (r() - 0.5) * 12; d[i] += k; d[i + 1] += k; d[i + 2] += k; }
    g.putImageData(id, 0, 0);
    // fringe
    g.fillStyle = pal[2]; for (let x = 20; x < W - 20; x += 6) { g.fillRect(x, 0, 2, 16); g.fillRect(x, H - 16, 2, 16); }
  });
}

function signTexture() {
  return lettered('welcomeSign', 768, 1024, (g, W, H) => {
    g.fillStyle = CREAM; g.fillRect(0, 0, W, H);
    g.strokeStyle = GREEN; g.lineWidth = 14; g.strokeRect(36, 36, W - 72, H - 72);
    g.lineWidth = 3; g.strokeRect(62, 62, W - 124, H - 124);
    g.fillStyle = GREEN; g.textAlign = 'center';
    g.font = `italic 600 150px ${SERIF}`; g.fillText('Welcome', W / 2, 270);
    g.font = `500 34px ${SERIF}`; g.fillText('TO THE WEDDING WEEKEND OF', W / 2, 360);
    g.font = `italic 600 230px ${SERIF}`; g.fillText('J & C', W / 2, 600);
    g.fillStyle = BLUSH; g.fillRect(W / 2 - 120, 650, 240, 4);
    g.fillStyle = GREEN; g.font = `500 32px ${SERIF}`;
    g.fillText('WELCOME PARTY  ·  POOLSIDE', W / 2, 740);
    g.fillText('REHEARSAL DINNER  ·  THE PAVILION', W / 2, 792);
    g.font = `italic 400 34px ${SERIF}`; g.fillText('Casa Monica, St. Augustine', W / 2, 880);
  });
}

function cocktailTexture() {
  return lettered('cocktails', 512, 704, (g, W, H) => {
    g.fillStyle = '#123f30'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#d9b46a'; g.lineWidth = 6; g.strokeRect(24, 24, W - 48, H - 48);
    g.fillStyle = '#f3ead6'; g.textAlign = 'center';
    g.font = `italic 600 72px ${SERIF}`; g.fillText('Signature', W / 2, 130); g.fillText('Cocktails', W / 2, 205);
    g.font = `italic 600 50px ${SERIF}`; g.fillStyle = '#e8b3a2'; g.fillText('The J', W / 2, 320);
    g.fillStyle = '#f3ead6'; g.font = `400 26px ${SERIF}`; g.fillText('Aperol, prosecco, orange', W / 2, 362);
    g.font = `italic 600 50px ${SERIF}`; g.fillStyle = '#e8b3a2'; g.fillText('The C', W / 2, 470);
    g.fillStyle = '#f3ead6'; g.font = `400 26px ${SERIF}`; g.fillText('Mezcal, grapefruit, lime, salt', W / 2, 512);
    g.font = `400 22px ${SERIF}`; g.fillText('SOLTANA  ·  POOL BAR', W / 2, 630);
  });
}

function menuTexture() {
  return lettered('menu', 256, 448, (g, W, H) => {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, W, H);
    g.strokeStyle = GREEN; g.lineWidth = 3; g.strokeRect(12, 12, W - 24, H - 24);
    g.fillStyle = GREEN; g.textAlign = 'center';
    g.font = `italic 600 46px ${SERIF}`; g.fillText('J & C', W / 2, 74);
    g.font = `500 15px ${SERIF}`; g.fillText('REHEARSAL DINNER', W / 2, 104);
    g.fillStyle = INK; g.font = `italic 400 17px ${SERIF}`;
    ['Stone crab, citrus, herbs', '', 'Hearts of palm salad', '', 'Snapper, saffron, fennel', 'or', 'Beef tenderloin, salsa verde', '', 'Key lime tart'].forEach((t, i) => g.fillText(t, W / 2, 160 + i * 26));
  });
}

function cardsTexture() {
  return T.drawnTexture('escortCards', 512, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
      const px = x * 64 + 6, py = y * 64 + 10;
      g.fillStyle = '#fbf8f1'; g.fillRect(px, py, 52, 40);
      g.fillStyle = '#5b5a55'; g.fillRect(px + 10, py + 14, 32, 3); g.fillRect(px + 16, py + 24, 20, 2);
      g.fillStyle = GREEN; g.fillRect(px + 22, py + 31, 8, 2);
    }
  });
}

function neonTexture() {
  return lettered('neon', 1024, 512, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `italic 600 300px ${SERIF}`;
    g.lineJoin = 'round';
    g.shadowColor = 'rgba(255,170,190,0.9)'; g.shadowBlur = 40;
    g.strokeStyle = '#ffd0da'; g.lineWidth = 14; g.strokeText('J & C', W / 2, H / 2 - 20);
    g.shadowBlur = 0; g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.strokeText('J & C', W / 2, H / 2 - 20);
    g.font = `italic 400 70px ${SERIF}`; g.shadowBlur = 24; g.strokeStyle = '#ffd0da'; g.lineWidth = 6;
    g.strokeText('the weekend', W / 2, H / 2 + 170);
  });
}

function boxwoodTexture() {
  return T.drawnTexture('boxwood', 512, 512, (g, W, H) => {
    const r = T.rng(71);
    g.fillStyle = '#20391f'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9000; i++) {
      const x = r() * W, y = r() * H, k = 0.55 + r() * 0.6;
      g.fillStyle = `rgb(${46 * k | 0},${92 * k | 0},${40 * k | 0})`;
      g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.beginPath(); g.ellipse(0, 0, 6 + r() * 4, 3 + r() * 2, 0, 0, 7); g.fill(); g.restore();
    }
  }, { wrap: true });
}

function goboTexture() {
  return lettered('gobo', 512, 512, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const grd = g.createRadialGradient(W / 2, H / 2, W * 0.1, W / 2, H / 2, W / 2);
    grd.addColorStop(0, 'rgba(255,240,220,0.35)'); grd.addColorStop(0.8, 'rgba(255,240,220,0.12)'); grd.addColorStop(1, 'rgba(255,240,220,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(W / 2, H / 2, W / 2, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,248,235,0.95)'; g.lineWidth = 8; g.beginPath(); g.arc(W / 2, H / 2, W * 0.4, 0, 7); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(W / 2, H / 2, W * 0.36, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,250,240,1)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `italic 600 170px ${SERIF}`; g.fillText('J & C', W / 2, H / 2 + 6);
  });
}

// ----------------------------------------------------------------- small helpers
const brass = () => goldMat('#c49a4c');
const wood = (hex = '#8a6440') => texMat('wkwood' + hex, () => std({ map: T.woodTexture('#9b6a42'), color: new THREE.Color(hex).multiplyScalar(1.3), roughness: 0.55 }));
const rattan = () => texMat('wkrattan', () => { const t = T.rattanTexture('#c8a56e'); t.repeat.set(3, 3); return std({ map: t, roughness: 0.85 }); });
const linen = (hex = '#f6f4ef') => colorMat(hex, 0.85);
const flame = () => glowMat('#ffb453', 14, 0.6);

function leaves(parts, x, y, z, n, s, seed) {
  const r = T.rng(seed);
  for (let i = 0; i < n; i++) parts.add(plane, leafMat(), mat4(x + (r() - 0.5) * s, y + (r() - 0.5) * s * 0.6, z + (r() - 0.5) * s, r() * 3, r() * 6.28, r() * 3, s * 0.6, s * 0.6, s * 0.6));
}

// Lush garland swagged between consecutive points.
function garland(parts, pts, sag, density, seed, palette = BLOOMS) {
  const r = T.rng(seed);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]);
    const n = Math.max(4, Math.round(a.distanceTo(b) * density));
    for (let k = 0; k <= n; k++) {
      const t = k / n, q = a.clone().lerp(b, t); q.y -= sag * 4 * t * (1 - t);
      const s = 0.22 + r() * 0.12;
      parts.add(plane, leafMat(), mat4(q.x + (r() - 0.5) * 0.08, q.y + (r() - 0.5) * 0.08, q.z + (r() - 0.5) * 0.08, r() * 3, r() * 6.28, r() * 3, s, s, s));
      if (r() < 0.45) bloom(parts, q.x + (r() - 0.5) * 0.1, q.y + 0.03, q.z + (r() - 0.5) * 0.1, 0.035 + r() * 0.025, palette[Math.floor(r() * palette.length)], r() * 3);
    }
  }
}

function taper(parts, x, y, z, h = 0.3, holder = 0.18) {
  const prof = [[0, 0], [0.045, 0], [0.047, 0.012], [0.018, 0.03], [0.012, holder * 0.5], [0.022, holder * 0.6], [0.012, holder * 0.75], [0.02, holder], [0.016, holder + 0.01], [0, holder + 0.01]].map(([r, yy]) => new THREE.Vector2(r, yy));
  parts.add(new THREE.LatheGeometry(prof, 16), brass(), mat4(x, y, z));
  parts.cyl(0.0105, 0.0115, h, colorMat('#f6f0e2', 0.55), x, y + holder + h / 2, z, 10);
  parts.add(new THREE.ConeGeometry(0.008, 0.028, 6), flame(), mat4(x, y + holder + h + 0.015, z));
}

// Moroccan floor lantern: hexagonal pierced brass with a warm glow inside.
function floorLantern(parts, x, z, h = 0.75, y = 0) {
  const pierced = texMat('wkpierced', () => { const t = T.piercedTexture(); t.repeat.set(3, 3); const m = std({ color: 0xc08a3a, metalness: 1, roughness: 0.35, alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide }); m.userData.noAO = true; return m; });
  const k = h / 0.75;
  const prof = [[0, 0], [0.13, 0], [0.14, 0.04], [0.16, 0.1], [0.17, 0.42], [0.13, 0.52], [0.1, 0.56], [0.12, 0.6], [0.05, 0.68], [0.015, 0.75]].map(([r, yy]) => new THREE.Vector2(r * k, yy * k));
  parts.add(new THREE.LatheGeometry(prof, 6), pierced, mat4(x, y, z));
  parts.add(new THREE.LatheGeometry(prof.map(v => new THREE.Vector2(v.x * 0.8, v.y)), 6), glowMat('#ffab4a', 6, 0.12), mat4(x, y, z));
  parts.add(new THREE.TorusGeometry(0.03 * k, 0.006 * k, 4, 10), brass(), mat4(x, y + 0.79 * k, z));
}

// ----------------------------------------------------------------- builders
// Welcome sign on a wooden easel.
// Easel leg from a foot on the deck to the top. The detail version cuts the
// foot level so it stands on the deck instead of its round end dipping in.
function easelLeg(parts, A, B, r, m) {
  if (!DETAIL) return parts.rod(A, B, r, m, 6);
  parts.rod([A[0], A[1] + r * 1.1, A[2]], B, r, m, 6);
  parts.cyl(r * 1.05, r * 1.05, r * 1.1, m, A[0], A[1] + r * 0.55, A[2], 8);
}

builders.welcomeSign = () => {
  const parts = new Parts();
  const wd = wood('#6f4f34');
  easelLeg(parts, [-0.42, 0, 0.18], [-0.08, 1.85, 0.02], 0.022, wd);
  easelLeg(parts, [0.42, 0, 0.18], [0.08, 1.85, 0.02], 0.022, wd);
  easelLeg(parts, [0, 0, -0.55], [0, 1.7, 0.0], 0.02, wd);
  parts.box(0.9, 0.04, 0.08, wd, 0, 0.62, 0.12);
  const board = texMat('wksign', () => std({ map: signTexture(), roughness: 0.7 }));
  parts.box(0.8, 1.06, 0.03, colorMat('#d8c9a8', 0.6), 0, 1.17, 0.1, -0.08);
  parts.add(plane, board, mat4(0, 1.17, 0.118, -0.08, 0, 0, 0.74, 0.99, 1));
  // a small floral spray at the top corner
  arrangement(parts, -0.32, 1.7, 0.12, 0.55, BLOOMS, 4, true);
  const g = parts.build();
  g.userData.collider = { w: 1, d: 0.9 };
  return g;
};

// Escort-card display: long table in linen, a three-tier wooden stand of cards.
builders.escortDisplay = () => {
  const parts = new Parts();
  parts.box(1.9, 0.76, 0.62, linen(), 0, 0.38, 0);
  parts.box(1.96, 0.02, 0.68, linen(), 0, 0.77, 0);
  const wd = wood('#c8a57a');
  const cards = texMat('wkcards', () => std({ map: cardsTexture(), alphaTest: 0.4, roughness: 0.8 }));
  for (let i = 0; i < 3; i++) {
    const y = 0.8 + i * 0.13, z = 0.16 - i * 0.14;
    parts.box(1.7, 0.02, 0.12, wd, 0, y, z);
    parts.add(plane, cards, mat4(0, y + 0.05, z + 0.02, -0.25, 0, 0, 1.66, 0.09, 1));
  }
  parts.box(0.03, 0.42, 0.42, wd, -0.85, 0.98, 0.02); parts.box(0.03, 0.42, 0.42, wd, 0.85, 0.98, 0.02);
  const board = texMat('wkfind', () => std({ map: T.drawnTexture('findSeat', 512, 160, (g, W, H) => { g.fillStyle = CREAM; g.fillRect(0, 0, W, H); g.fillStyle = GREEN; g.textAlign = 'center'; g.font = `italic 600 64px ${SERIF}`; g.fillText('Please find your seat', W / 2, 100); }, { fonts: true }), roughness: 0.7 }));
  parts.box(0.95, 0.31, 0.02, wd, 0, 1.47, -0.18);
  parts.add(plane, board, mat4(0, 1.47, -0.168, 0, 0, 0, 0.9, 0.28, 1));
  arrangement(parts, -0.78, 0.8, -0.15, 0.7, BLOOMS, 9, true);
  arrangement(parts, 0.78, 0.8, -0.15, 0.6, BLOOMS, 10, true);
  const g = parts.build();
  g.userData.collider = { w: 2.0, d: 0.75 };
  return g;
};

// Guest book table: open book, pen, instant camera, framed monogram, bud vases.
builders.guestbookTable = () => {
  const parts = new Parts();
  const prof = [[0, 0.76], [0.47, 0.76], [0.5, 0.73], [0.55, HEM], [0, HEM]].map(([r, y]) => new THREE.Vector2(r, y));
  parts.add(new THREE.LatheGeometry(prof, 40), linen());
  parts.box(0.22, 0.02, 0.3, colorMat('#f7f3ea', 0.8), -0.115, 0.775, 0, 0, 0, 0.06);
  parts.box(0.22, 0.02, 0.3, colorMat('#f7f3ea', 0.8), 0.115, 0.775, 0, 0, 0, -0.06);
  parts.box(0.46, 0.012, 0.31, colorMat(GREEN, 0.6), 0, 0.765, 0);
  parts.rod([0.05, 0.79, 0.18], [0.2, 0.79, 0.12], 0.005, brass(), 6);
  parts.box(0.12, 0.08, 0.09, colorMat('#f2ede3', 0.4), -0.32, 0.8, 0.12);
  parts.cyl(0.028, 0.028, 0.02, colorMat('#1b1b1b', 0.2), -0.32, 0.81, 0.17, 16, Math.PI / 2, 0, 0);
  const frameTex = texMat('wkframe', () => std({ map: T.monogramTexture(['J', 'C'], { kind: 'pillow', ink: GREEN, ground: '#f6f1e6' }), roughness: 0.7 }));
  parts.box(0.22, 0.28, 0.02, brass(), 0.28, 0.9, -0.22, -0.2);
  parts.add(plane, frameTex, mat4(0.28, 0.9, -0.208, -0.2, 0, 0, 0.18, 0.24, 1));
  for (const [x, z, c] of [[-0.12, -0.25, '#f0c7c4'], [0.05, -0.3, '#f7f3ec']]) {
    const v = [[0, 0], [0.025, 0], [0.028, 0.03], [0.024, 0.07], [0.01, 0.11], [0.014, 0.12]].map(([r, y]) => new THREE.Vector2(r, y));
    parts.add(new THREE.LatheGeometry(v, 12), glassMat(), mat4(x, 0.765, z));
    parts.rod([x, 0.8, z], [x, 0.98, z], 0.003, colorMat('#4c6b3c', 0.8), 4);
    bloom(parts, x, 1.0, z, 0.03, c, x * 10);
  }
  const g = parts.build();
  g.userData.collider = { w: 1.1, d: 1.1 };
  return g;
};

// Asymmetric floral arch at the top of the pavilion stairs: heavier on one
// side, with blooms, palm fronds, greenery and pampas.
builders.floralArch = (p = {}) => {
  const { width = 3.6, height = 2.7, seed = 3 } = p;
  const parts = new Parts();
  const r = T.rng(seed);
  for (const sx of [-1, 1]) parts.cyl(0.03, 0.03, height - width / 4, MAT.iron, sx * width / 2, (height - width / 4) / 2, 0, 8);
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, a = Math.PI * t;
    const x = -Math.cos(a) * width / 2;
    const y = t < 0.001 || t > 0.999 ? height - width / 4 : height - width / 4 + Math.sin(a) * width / 4;
    pts.push([x, y, 0]);
  }
  // thick on the left and over the top, tapering on the right
  for (let i = 0; i < pts.length; i++) {
    const t = i / (pts.length - 1), weight = t < 0.6 ? 1 : 1 - (t - 0.6) * 1.6;
    if (weight <= 0.05) continue;
    const [x, y, z] = pts[i];
    for (let k = 0; k < 3 * weight + 1; k++) bloom(parts, x + (r() - 0.5) * 0.35 * weight, y + (r() - 0.5) * 0.3 * weight, z + (r() - 0.5) * 0.3, 0.04 + r() * 0.04, BLOOMS[Math.floor(r() * BLOOMS.length)], r() * 3);
    leaves(parts, x, y, z, Math.round(3 * weight + 1), 0.4 * weight + 0.15, seed * 100 + i);
  }
  // a spill of blooms down the left post
  for (let i = 0; i < 26; i++) { const y = 0.1 + r() * (height - width / 4); bloom(parts, -width / 2 + (r() - 0.5) * 0.3, y, (r() - 0.5) * 0.3, 0.035 + r() * 0.03, BLOOMS[i % BLOOMS.length], r() * 3); }
  leaves(parts, -width / 2, 0.6, 0, 18, 0.9, seed + 7);
  // pampas and palm fronds on the heavy shoulder
  const plume = colorMat('#e9dcc4', 0.95);
  for (let i = 0; i < 7; i++) {
    const a = -0.3 + r() * 1.4, L = 0.6 + r() * 0.4, bx = -width / 2 + 0.2, by = height - 0.3;
    const tip = [bx - Math.cos(a) * L * 0.6, by + Math.sin(a) * L, (r() - 0.5) * 0.3];
    parts.rod([bx, by, 0], tip, 0.004, colorMat('#c9b896', 0.9), 4);
    parts.add(new THREE.SphereGeometry(0.06, 8, 6), plume, mat4(tip[0], tip[1], tip[2], 0, 0, a - Math.PI / 2, 0.7, 2.4, 0.7));
  }
  const frond = texMat('wkfrond', () => { const m = std({ map: T.pinnateLeafTexture([70, 118, 52], 37), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.6 }); m.userData.noAO = true; return m; });
  for (let i = 0; i < 5; i++) {
    const L = 0.9 + r() * 0.4, g = new THREE.PlaneGeometry(L, 0.4, 6, 1); g.translate(L / 2, 0, 0);
    parts.add(g, frond, mat4(-width / 2, 0.5 + i * 0.35, 0, 0.3, Math.PI + (r() - 0.5) * 0.8, -0.6 + i * 0.25));
  }
  return parts.build();
};

// Garland draped along a railing: points [[x,y,z], ...] in local space.
builders.railingGarland = (p = {}) => {
  const { points = [[0, 1, 0], [3, 1, 0]], sag = 0.22, density = 9, seed = 5 } = p;
  const parts = new Parts();
  const swags = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = new THREE.Vector3(...points[i]), b = new THREE.Vector3(...points[i + 1]);
    const n = Math.max(1, Math.round(a.distanceTo(b) / 1.6));
    for (let k = 0; k < n; k++) swags.push([a.clone().lerp(b, k / n).toArray(), a.clone().lerp(b, (k + 1) / n).toArray()]);
  }
  swags.forEach(([a, b], i) => {
    garland(parts, [a, b], sag, density, seed + i);
    bloom(parts, a[0], a[1] + 0.04, a[2], 0.06, '#f7f3ec', i); // a rosette at each tie point
    leaves(parts, a[0], a[1], a[2], 4, 0.3, seed * 7 + i);
  });
  return parts.build({ cast: false });
};

// Floral wrap spiralling up a tent post, with a cluster at the top.
builders.postFloral = (p = {}) => {
  const { height = 2.4, radius = 0.13, seed = 2 } = p;
  const parts = new Parts();
  const r = T.rng(seed);
  for (let i = 0; i < 60; i++) {
    const t = i / 60, a = t * Math.PI * 6, y = 0.2 + t * height;
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    parts.add(plane, leafMat(), mat4(x, y, z, r() * 3, -a, r() * 3, 0.2, 0.2, 0.2));
    if (i % 3 === 0) bloom(parts, x * 1.15, y, z * 1.15, 0.03 + r() * 0.015, BLOOMS[i % BLOOMS.length], a);
  }
  arrangement(parts, 0, height + 0.15, 0, 0.75, BLOOMS, seed * 3, true);
  return parts.build({ cast: false });
};

// Suspended floral hoop over a dinner table.
builders.floralHoop = (p = {}) => {
  const { radius = 0.62, hang = 0.9, seed = 6 } = p;
  const parts = new Parts();
  const r = T.rng(seed);
  parts.add(new THREE.TorusGeometry(radius, 0.008, 6, 48), brass(), mat4(0, 0, 0, Math.PI / 2, 0, 0));
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; parts.rod([Math.cos(a) * radius, 0, Math.sin(a) * radius], [0, hang, 0], 0.002, brass(), 3); }
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 1.35 + 0.2, x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    const fullness = Math.sin((i / 70) * Math.PI);
    parts.add(plane, leafMat(), mat4(x, (r() - 0.5) * 0.1, z, r() * 3, -a, r() * 3, 0.16 + 0.12 * fullness, 0.16 + 0.12 * fullness, 0.16 + 0.12 * fullness));
    if (r() < 0.6) bloom(parts, x + (r() - 0.5) * 0.05, (r() - 0.5) * 0.08, z + (r() - 0.5) * 0.05, 0.03 + 0.025 * fullness, BLOOMS[Math.floor(r() * BLOOMS.length)], a);
  }
  // trailing strands
  for (let i = 0; i < 6; i++) {
    const a = 0.4 + i * 0.35, x = Math.cos(a) * radius, z = Math.sin(a) * radius, L = 0.4 + r() * 0.5;
    const g = new THREE.PlaneGeometry(0.06, L, 1, 4); g.translate(0, -L / 2, 0);
    parts.add(g, euca(), mat4(x, 0, z, 0, -a, 0));
  }
  return parts.build({ cast: false });
};

// Dinner table layering: brass tapers, menus, place cards, green goblets and
// a sprig with a silk ribbon on every chair back. Same position as the table.
builders.dinnerLayers = (p = {}) => {
  const { count = 8, radius = 0.85, tableHeight = 0.765, seed = 1 } = p;
  const parts = new Parts();
  const y = tableHeight;
  [0.82, 2.92, 5.01].forEach((a, i) => taper(parts, Math.cos(a) * 0.37, y, Math.sin(a) * 0.37, 0.26 + (i % 2) * 0.06, 0.16 + (i % 2) * 0.06));
  const menu = texMat('wkmenu', () => std({ map: menuTexture(), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
  const goblet = texMat('wkgoblet', () => new THREE.MeshPhysicalMaterial({ color: 0x6f9e7e, roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1, depthWrite: false }));
  const gob = [[0, 0], [0.033, 0], [0.034, 0.005], [0.005, 0.015], [0.005, 0.08], [0.035, 0.1], [0.042, 0.15], [0.04, 0.175]].map(([r, h]) => new THREE.Vector2(r, h));
  const ribbon = makeTranslucent(colorMat('#efc9bf', 0.7, 0, { side: THREE.DoubleSide }), 1);
  for (let i = 0; i < count; i++) {
    const a = (i + 0.5) / count * Math.PI * 2, rr = radius - 0.2;
    const M = mat4(Math.sin(a) * rr, y, Math.cos(a) * rr, 0, a, 0);
    const add = (geo, m, local) => parts.add(geo, m, M.clone().multiply(local));
    add(plane, menu, mat4(0, 0.03, 0.02, -Math.PI / 2, 0, 0, 0.1, 0.175, 1));
    add(new THREE.BoxGeometry(0.075, 0.035, 0.002), colorMat('#fbf8f1', 0.8), mat4(0, 0.018, -0.2, -0.35, 0, 0));
    add(new THREE.LatheGeometry(gob, 14), goblet, mat4(0.07, 0, -0.24));
    // chair-back sprig
    const ca = a, cr = radius + 0.62;
    const C = mat4(Math.sin(ca) * cr, 0.92, Math.cos(ca) * cr, 0, ca, 0);
    const cadd = (geo, m, local) => parts.add(geo, m, C.clone().multiply(local));
    cadd(plane, leafMat(), mat4(-0.05, 0, 0, 0.2, 0, 0.5, 0.2, 0.2, 0.2));
    cadd(plane, leafMat(), mat4(0.05, -0.03, 0, -0.2, 0, -0.6, 0.18, 0.18, 0.18));
    bloom(parts, ...new THREE.Vector3(0, 0.02, 0.02).applyMatrix4(C).toArray(), 0.035, BLOOMS[i % BLOOMS.length], i);
    const rg = new THREE.PlaneGeometry(0.03, 0.32, 1, 4); rg.translate(0, -0.16, 0);
    const rp = rg.attributes.position; for (let k = 0; k < rp.count; k++) rp.setZ(k, Math.sin(rp.getY(k) * 12) * 0.01);
    cadd(rg, ribbon, mat4(0.015, -0.02, 0.01, 0, 0, 0.12));
    cadd(rg, ribbon, mat4(-0.015, -0.02, 0.01, 0, 0, -0.1));
  }
  return parts.build({ cast: false });
};

// Lounge vignette: kilim rug, rattan sofa and armchairs with cushions, brass
// tray table, poufs, a low arrangement and floor lanterns. Sofa at the back.
builders.loungeVignette = (p = {}) => {
  const { seed = 1, cushion = '#f3ede1', pillows = [GREEN, BLUSH, '#d9c7a3'] } = p;
  const parts = new Parts();
  const rug = texMat('wkrug' + seed, () => std({ map: kilimTexture(seed), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }));
  parts.add(plane, rug, mat4(0, 0.008, 0, -Math.PI / 2, 0, 0, 2.4, 3.4, 1));
  const rt = rattan(), cm = colorMat(cushion, 0.95);
  const seat = (M, w) => {
    const add = (geo, m, local) => parts.add(geo, m, M.clone().multiply(local));
    add(new THREE.BoxGeometry(w, 0.36, 0.82), rt, mat4(0, 0.2, 0));
    add(new THREE.BoxGeometry(w, 0.42, 0.14), rt, mat4(0, 0.58, -0.36));
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.12, 0.26, 0.82), rt, mat4(sx * (w / 2 - 0.06), 0.5, 0));
    add(cushionGeom(w - 0.26, 0.14, 0.66, 0.05), cm, mat4(0, 0.38, 0.04));
    add(cushionGeom(w - 0.3, 0.42, 0.14, 0.06), cm, mat4(0, 0.52, -0.26, -0.15, 0, 0));
  };
  seat(mat4(0, 0, -1.15), 2.1);
  seat(mat4(-0.95, 0, 0.05, 0, Math.PI / 2 + 0.25, 0), 0.9);
  seat(mat4(0.95, 0, 0.05, 0, -Math.PI / 2 - 0.25, 0), 0.9);
  // throw pillows
  pillows.forEach((c, i) => parts.add(cushionGeom(0.4, 0.38, 0.12, 0.06), colorMat(c, 0.9), mat4(-0.6 + i * 0.6, 0.52, -1.33, -0.25, (i - 1) * 0.2, (i - 1) * 0.1)));
  // tray table
  parts.cyl(0.42, 0.42, 0.02, brass(), 0, 0.42, 0.05, 40);
  parts.add(new THREE.TorusGeometry(0.42, 0.012, 6, 40), brass(), mat4(0, 0.43, 0.05, Math.PI / 2, 0, 0));
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; parts.rod([Math.cos(a) * 0.3, 0.41, 0.05 + Math.sin(a) * 0.3], [Math.cos(a + 1.2) * 0.3, 0, 0.05 + Math.sin(a + 1.2) * 0.3], 0.012, MAT.iron, 6); }
  arrangement(parts, 0, 0.47, 0.05, 0.65, BLOOMS, seed * 13, false);
  taper(parts, 0.22, 0.43, 0.15, 0.2, 0.12); taper(parts, -0.2, 0.43, -0.05, 0.26, 0.14);
  // poufs
  const pouf = [[0, 0], [0.24, 0], [0.27, 0.06], [0.28, 0.2], [0.25, 0.34], [0, 0.36]].map(([r, y]) => new THREE.Vector2(r, y));
  parts.add(new THREE.LatheGeometry(pouf, 24), colorMat('#b06a45', 0.7), mat4(-0.55, 0, 1.15));
  parts.add(new THREE.LatheGeometry(pouf, 24), colorMat('#e7d9c2', 0.8), mat4(0.55, 0, 1.2));
  floorLantern(parts, -1.3, -1.45, 0.9); floorLantern(parts, -1.05, -1.6, 0.55); floorLantern(parts, 1.3, -1.45, 0.7);
  const g = parts.build();
  g.userData.colliders = [{ cx: 0, cz: -1.15, w: 2.2, d: 0.9 }, { cx: -0.95, cz: 0.05, w: 0.9, d: 0.9 }, { cx: 0.95, cz: 0.05, w: 0.9, d: 0.9 }, { cx: 0, cz: 0.05, w: 0.85, d: 0.85 }];
  return g;
};

// Champagne tower: coupes stacked in a square pyramid on a linen table.
builders.champagneTower = (p = {}) => {
  const { levels = 5 } = p;
  const parts = new Parts();
  const prof = [[0, 0.76], [0.55, 0.76], [0.58, 0.73], [0.64, HEM], [0, HEM]].map(([r, y]) => new THREE.Vector2(r, y));
  parts.add(new THREE.LatheGeometry(prof, 48), linen());
  const coupe = [[0, 0], [0.035, 0], [0.036, 0.004], [0.005, 0.012], [0.004, 0.07], [0.02, 0.075], [0.055, 0.09], [0.06, 0.1]].map(([r, y]) => new THREE.Vector2(r, y));
  const cg = new THREE.LatheGeometry(coupe, 18);
  const fizz = texMat('wkchamp', () => std({ color: 0xf2d38a, roughness: 0.08, transparent: true, opacity: 0.85, emissive: new THREE.Color(0x3a2a08) }));
  const step = 0.118, tier = 0.1;
  for (let L = 0; L < levels; L++) {
    const n = levels - L, y = 0.765 + L * tier;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = (i - (n - 1) / 2) * step, z = (j - (n - 1) / 2) * step;
      parts.add(cg, glassMat(), mat4(x, y, z));
      parts.cyl(0.05, 0.03, 0.012, fizz, x, y + 0.092, z, 14);
    }
  }
  // bottle crowning the tower
  const b = [[0, 0], [0.04, 0], [0.042, 0.2], [0.032, 0.24], [0.015, 0.27], [0.015, 0.33], [0, 0.33]].map(([r, y]) => new THREE.Vector2(r, y));
  parts.add(new THREE.LatheGeometry(b, 16), colorMat('#1d3324', 0.1), mat4(0, 0.765 + levels * tier, 0, 0.5, 0, 0));
  parts.add(new THREE.CylinderGeometry(0.017, 0.017, 0.09, 12), goldMat('#d1b06a'), mat4(0, 0.765 + levels * tier, 0, 0.5, 0, 0).multiply(mat4(0, 0.3, 0)));
  arrangement(parts, 0.4, 0.765, 0.32, 0.45, BLOOMS, 22, true);
  const g = parts.build();
  g.userData.collider = { w: 1.3, d: 1.3 };
  return g;
};

// Gelato cart with a striped canopy. Serving side faces +z.
builders.gelatoCart = () => {
  if (DETAIL) return gelatoCartDetail();
  const parts = new Parts();
  const stripe = texMat('wkcart', () => { const t = T.stripeTexture([GREEN, '#f4f2ec'], false); t.repeat.set(6, 1); return std({ map: t, roughness: 0.6 }); });
  parts.box(1.3, 0.85, 0.65, stripe, 0, 0.55, 0);
  parts.box(1.36, 0.05, 0.7, colorMat('#f4f2ec', 0.4), 0, 1.0, 0);
  // glass display with tubs of gelato
  parts.box(1.2, 0.02, 0.5, glassMat(), 0, 1.25, 0.02);
  const flavours = ['#f3e3c2', '#e9a9b4', '#a8c98c', '#6b3f2a', '#f6d469', '#f2f0e8'];
  flavours.forEach((c, i) => { const x = -0.5 + i * 0.2; parts.box(0.17, 0.06, 0.3, colorMat('#d9dcdf', 0.2, 1), x, 1.05, 0.02); parts.sphere(0.07, colorMat(c, 0.8), x, 1.08, 0.02, 10); });
  for (const sx of [-1, 1]) {
    parts.cyl(0.18, 0.18, 0.05, colorMat('#2b2b2b', 0.6), sx * 0.5, 0.18, -0.36, 20, 0, 0, Math.PI / 2);
    parts.cyl(0.015, 0.015, 1.5, colorMat('#e9e5da', 0.4, 0.5), sx * 0.6, 1.75, -0.28, 8);
  }
  parts.rod([-0.65, 0.9, 0.36], [0.65, 0.9, 0.36], 0.015, brass(), 8);
  const canopy = fabricMat('#f4f2ec', 1.2);
  const ct = texMat('wkcartcan', () => makeTranslucent(std({ map: T.stripeTexture([GREEN, '#f4f2ec']), side: THREE.DoubleSide, roughness: 0.9 }), 1.2));
  parts.add(new THREE.PlaneGeometry(1.6, 1.0, 1, 1).rotateX(-Math.PI / 2 + 0.2), ct, mat4(0, 2.45, -0.15));
  const val = texMat('wkcartval', () => makeTranslucent(std({ map: T.valanceTexture({ fill: '#f4f2ec', trim: GREEN, style: 'round', band: 0.08 }), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 }), 1));
  const vg = new THREE.PlaneGeometry(1.6, 0.22); vg.translate(0, -0.11, 0); const uv = vg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 5);
  parts.add(vg, val, mat4(0, 2.38, 0.34));
  void canopy;
  const sign = texMat('wkgelato', () => std({ map: T.drawnTexture('gelatoSign', 512, 128, (g, W, H) => { g.fillStyle = CREAM; g.fillRect(0, 0, W, H); g.fillStyle = GREEN; g.textAlign = 'center'; g.font = `italic 600 86px ${SERIF}`; g.fillText('Gelato', W / 2, 92); }, { fonts: true }), roughness: 0.6 }));
  parts.add(plane, sign, mat4(0, 0.7, 0.33, 0, 0, 0, 0.7, 0.18, 1));
  const g = parts.build();
  g.userData.collider = { w: 1.5, d: 1.0 };
  return g;
};

// Photo wall: boxwood hedge wall with a blush neon monogram.
builders.neonWall = (p = {}) => {
  const { width = 3.2, height = 2.6 } = p;
  const parts = new Parts();
  const bw = texMat('wkboxwood', () => { const t = boxwoodTexture(); t.repeat.set(width / 1.2, height / 1.2); return std({ map: t, roughness: 0.9, bumpMap: t, bumpScale: 2 }); });
  parts.box(width, height, 0.3, bw, 0, height / 2, 0);
  parts.box(width + 0.1, 0.25, 0.4, colorMat('#e9e2d4', 0.6), 0, 0.125, 0.02);
  const neon = texMat('wkneon', () => nightGlow(std({ color: 0x000000, map: neonTexture(), emissive: new THREE.Color(0xffb6c6), emissiveMap: neonTexture(), transparent: true, roughness: 0.4, depthWrite: false }), 3.2, 1.3));
  neon.userData.noShadow = true;
  parts.add(plane, neon, mat4(0, height * 0.6, 0.16, 0, 0, 0, width * 0.85, width * 0.425, 1));
  floorLantern(parts, -width / 2 - 0.25, 0.4, 0.8); floorLantern(parts, width / 2 + 0.25, 0.4, 0.6);
  arrangement(parts, -width / 2 + 0.2, height - 0.05, 0.12, 0.9, BLOOMS, 31, true);
  const g = parts.build();
  g.userData.collider = { w: width + 0.8, d: 0.6 };
  return g;
};

// Floor lanterns, singly or as a cluster (paths, corners).
builders.floorLanterns = (p = {}) => {
  const { sizes = [0.8, 0.5] } = p;
  const parts = new Parts();
  sizes.forEach((h, i) => floorLantern(parts, i * 0.32 - (sizes.length - 1) * 0.16, (i % 2) * 0.18, h));
  return parts.build();
};

// Lemon tree in a white planter (Mediterranean touch).
builders.lemonTree = (p = {}) => {
  if (DETAIL) return lemonTreeDetail(p);
  const { seed = 1, height = 2.0 } = p;
  const parts = new Parts();
  const r = T.rng(seed);
  parts.box(0.62, 0.6, 0.62, colorMat('#f1ede4', 0.6), 0, 0.3, 0);
  parts.box(0.7, 0.05, 0.7, colorMat('#f1ede4', 0.6), 0, 0.62, 0);
  parts.box(0.56, 0.02, 0.56, MAT.terracottaSoil, 0, 0.61, 0);
  parts.cyl(0.035, 0.05, height * 0.45, colorMat('#6a5440', 0.9), 0, 0.6 + height * 0.22, 0, 8);
  const cy = 0.6 + height * 0.62, R = height * 0.28;
  const lm = texMat('wklemonleaf', () => { const m = std({ map: T.leafClusterTexture([52, 96, 40], 61), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.55 }); m.userData.noAO = true; return m; });
  for (let i = 0; i < 46; i++) {
    const u = r() * 2 - 1, a = r() * 6.28, rr = Math.sqrt(1 - u * u);
    const s = 0.35 + r() * 0.2;
    parts.add(plane, lm, mat4(Math.cos(a) * rr * R, cy + u * R * 0.85, Math.sin(a) * rr * R, r() * 3, r() * 6.28, r() * 3, s, s, s));
  }
  const lemon = colorMat('#f2cf3a', 0.45);
  for (let i = 0; i < 18; i++) {
    const u = r() * 1.6 - 0.8, a = r() * 6.28, rr = Math.sqrt(1 - u * u) * 1.02;
    parts.add(new THREE.SphereGeometry(0.04, 10, 8), lemon, mat4(Math.cos(a) * rr * R, cy + u * R * 0.85, Math.sin(a) * rr * R, 0, a, 0, 1, 1.25, 1));
  }
  const g = parts.build();
  g.userData.collider = { w: 0.75, d: 0.75 };
  return g;
};

// Floating flower heads and floating candles for the pool; they drift gently.
builders.floatingBlooms = (p = {}) => {
  const { seed = 1, candles = 2, blooms = 5 } = p;
  const holder = new THREE.Group(); holder.userData.dynamic = true;
  const parts = new Parts();
  const r = T.rng(seed);
  for (let i = 0; i < blooms; i++) {
    const a = r() * 6.28, d = 0.15 + r() * 0.45;
    bloom(parts, Math.cos(a) * d, 0.0, Math.sin(a) * d, 0.06 + r() * 0.03, BLOOMS[Math.floor(r() * BLOOMS.length)], r() * 3);
    parts.add(plane, leafMat(), mat4(Math.cos(a) * d + 0.07, -0.01, Math.sin(a) * d, -Math.PI / 2, r() * 6, 0, 0.18, 0.18, 0.18));
  }
  for (let i = 0; i < candles; i++) {
    const a = i * 2.6 + r(), d = 0.35 + r() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d;
    parts.cyl(0.05, 0.055, 0.045, colorMat('#f6f1e4', 0.6), x, 0.0, z, 16);
    parts.add(new THREE.ConeGeometry(0.008, 0.028, 6), flame(), mat4(x, 0.04, z));
  }
  const g = parts.build({ cast: false });
  holder.add(g);
  const ph = seed * 2.3;
  animators.push({ owner: holder, fn: (t) => { g.position.y = -0.09 + Math.sin(t * 1.2 + ph) * 0.008; g.rotation.y = Math.sin(t * 0.15 + ph) * 0.6; } });
  return holder;
};

// Monogram projected on a wall at night (gobo). Faces +z.
builders.monogramProjection = (p = {}) => {
  const { size = 3.4 } = p;
  const m = texMat('wkgobo', () => { const t = goboTexture(); const mat = nightGlow(std({ color: 0x000000, map: t, emissive: new THREE.Color(0xfff1dc), emissiveMap: t, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 }), 1.6, 0); mat.userData.noShadow = true; return mat; });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
  mesh.userData.noAO = true;
  const g = new THREE.Group(); g.add(mesh);
  return g;
};

// Live music corner: string trio chairs, stands, an upright bass, a rug.
builders.musicians = () => {
  const parts = new Parts();
  const rug = texMat('wkrug9', () => std({ map: kilimTexture(9), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }));
  parts.add(plane, rug, mat4(0, 0.008, 0, -Math.PI / 2, 0, 0, 2.6, 1.8, 1));
  const black = colorMat('#1c1c1c', 0.4, 0.5);
  [-0.85, 0, 0.85].forEach((x, i) => {
    const z = i === 1 ? -0.25 : 0;
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.box(0.025, 0.46, 0.025, black, x + dx * 0.19, 0.23, z + dz * 0.19);
    parts.add(cushionGeom(0.44, 0.05, 0.42, 0.02), colorMat('#3b2a24', 0.8), mat4(x, 0.46, z));
    parts.box(0.42, 0.3, 0.025, black, x, 0.75, z - 0.21);
    // music stand
    parts.rod([x, 0, z + 0.55], [x, 1.05, z + 0.55], 0.008, black, 5);
    parts.box(0.38, 0.27, 0.01, black, x, 1.12, z + 0.53, -0.45);
    parts.box(0.34, 0.24, 0.004, colorMat('#f4f1e8', 0.8), x, 1.125, z + 0.525, -0.45);
  });
  // upright bass beside the middle chair
  const body = [[0, 0], [0.18, 0.02], [0.3, 0.2], [0.26, 0.45], [0.2, 0.55], [0.27, 0.75], [0.22, 1.0], [0.1, 1.08], [0, 1.1]].map(([r, y]) => new THREE.Vector2(r, y));
  const bassM = mat4(0.42, 0.1, -0.35, -0.15, 0, -0.08, 1, 1, 0.42);
  parts.add(new THREE.LatheGeometry(body, 24), colorMat('#7a3b1d', 0.35), bassM);
  parts.add(new THREE.BoxGeometry(0.06, 0.9, 0.05), colorMat('#1b120c', 0.5), bassM.clone().multiply(mat4(0, 1.5, 0)));
  parts.add(new THREE.SphereGeometry(0.06, 8, 6), colorMat('#1b120c', 0.5), bassM.clone().multiply(mat4(0, 1.98, 0)));
  parts.rod([0.42, 0.1, -0.35], [0.42, 0, -0.33], 0.01, MAT.chrome, 4);
  // violin case on the floor
  parts.box(0.75, 0.1, 0.26, colorMat('#1f2a24', 0.5), -0.6, 0.05, 0.55, 0, 0.3, 0);
  floorLantern(parts, -1.25, -0.6, 0.7); floorLantern(parts, 1.25, -0.6, 0.55);
  const g = parts.build();
  g.userData.collider = { w: 2.6, d: 1.6 };
  return g;
};

// Bar styling: signature cocktail easel, citrus bowls, garland on the canopy.
builders.cocktailSign = () => {
  const parts = new Parts();
  const wd = wood('#3f2c1f');
  easelLeg(parts, [-0.25, 0, 0.12], [-0.05, 1.3, 0.0], 0.016, wd);
  easelLeg(parts, [0.25, 0, 0.12], [0.05, 1.3, 0.0], 0.016, wd);
  easelLeg(parts, [0, 0, -0.38], [0, 1.2, 0], 0.014, wd);
  parts.box(0.56, 0.03, 0.06, wd, 0, 0.5, 0.09);
  const t = texMat('wkcocktail', () => std({ map: cocktailTexture(), roughness: 0.5 }));
  parts.box(0.5, 0.68, 0.025, goldMat('#b88f45'), 0, 0.86, 0.08, -0.08);
  parts.add(plane, t, mat4(0, 0.86, 0.094, -0.08, 0, 0, 0.46, 0.64, 1));
  const g = parts.build();
  g.userData.collider = { w: 0.6, d: 0.6 };
  return g;
};

builders.citrusBowl = (p = {}) => {
  if (DETAIL) return citrusDetail(p);
  const { fruit = '#f2cf3a', count = 14, seed = 1 } = p;
  const parts = new Parts();
  const bowl = [[0, 0], [0.07, 0], [0.08, 0.01], [0.16, 0.08], [0.17, 0.1], [0, 0.1]].map(([r, y]) => new THREE.Vector2(r, y));
  parts.add(new THREE.LatheGeometry(bowl, 24), colorMat('#f4f1ea', 0.25));
  const r = T.rng(seed), fm = colorMat(fruit, 0.45);
  for (let i = 0; i < count; i++) { const a = r() * 6.28, d = r() * 0.11, y = 0.07 + (i > 8 ? 0.06 : 0); parts.add(new THREE.SphereGeometry(0.038, 10, 8), fm, mat4(Math.cos(a) * d, y, Math.sin(a) * d, 0, a, 0, 1, 1.15, 1)); }
  leaves(parts, 0.08, 0.13, 0.02, 3, 0.12, seed + 3);
  return parts.build({ cast: false });
};

builders.canopyGarland = (p = {}) => {
  const { length = 16, sag = 0.3, seed = 8 } = p;
  const parts = new Parts();
  const pts = []; const n = Math.round(length / 1.6);
  for (let i = 0; i <= n; i++) pts.push([-length / 2 + i * length / n, 0, 0]);
  garland(parts, pts, sag, 10, seed);
  for (const q of pts) { bloom(parts, q[0], 0.05, q[2], 0.06, '#f7f3ec', q[0]); }
  return parts.build({ cast: false });
};

// ----------------------------------------------------------------- detail version
// Gelato cart: two spoked wheels with iron tyres on an axle that runs under
// the body (not through it), two legs with rubber feet at the other end, so
// the cart stands on four points on the deck.
function gelatoCartDetail() {
  const parts = new Parts();
  const stripe = texMat('wkcart', () => { const t = T.stripeTexture([GREEN, '#f4f2ec'], false); t.repeat.set(6, 1); return std({ map: t, roughness: 0.6 }); });
  const bodyBottom = 0.34, top = 1.0;
  parts.box(1.3, top - bodyBottom, 0.65, stripe, 0, (top + bodyBottom) / 2, 0);
  parts.box(1.36, 0.05, 0.7, colorMat('#f4f2ec', 0.4), 0, 1.0, 0);
  parts.box(1.34, 0.03, 0.69, colorMat('#e9e5da', 0.4, 0.5), 0, bodyBottom - 0.015, 0); // base frame
  parts.box(1.2, 0.02, 0.5, glassMat(), 0, 1.25, 0.02);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.cyl(0.008, 0.008, 0.22, colorMat('#e9e5da', 0.4, 0.5), sx * 0.58, 1.135, 0.02 + sz * 0.23, 6); // glass supports
  const flavours = ['#f3e3c2', '#e9a9b4', '#a8c98c', '#6b3f2a', '#f6d469', '#f2f0e8'];
  flavours.forEach((c, i) => { const x = -0.5 + i * 0.2; parts.box(0.17, 0.06, 0.3, colorMat('#d9dcdf', 0.2, 1), x, 1.05, 0.02); parts.sphere(0.07, colorMat(c, 0.8), x, 1.08, 0.02, 10); });
  // axle under the wheel end, carried by two brackets from the base frame
  const R = 0.24, ax = 0.73, az = -0.2;
  const iron = colorMat('#2a2a2a', 0.5, 0.6);
  parts.rod([-ax - 0.04, R, az], [ax + 0.04, R, az], 0.014, iron, 8);
  for (const sx of [-1, 1]) {
    parts.box(0.05, bodyBottom - R + 0.02, 0.07, iron, sx * 0.6, (bodyBottom + R) / 2, az);
    const wp = new Parts();
    spokedWheel(wp, R, { iron: colorMat('#4a4946', 0.35, 0.9) }); // worn iron tyre
    for (const [m, list] of wp.byMat) for (const g of list) parts.add(g, m, mat4(sx * ax, R, az));
    parts.cyl(0.02, 0.02, 0.03, colorMat('#5e4a30', 0.45, 0.85), sx * (ax + 0.05), R, az, 10, 0, 0, Math.PI / 2); // oiled bronze hub cap
  }
  // legs at the handle end, feet on the deck
  for (const sx of [-1, 1]) {
    parts.box(0.035, bodyBottom - 0.03, 0.035, colorMat('#e9e5da', 0.4, 0.5), sx * 0.56, (bodyBottom - 0.03) / 2 + 0.03, 0.26);
    parts.cyl(0.026, 0.03, 0.03, colorMat('#1b1b1b', 0.9), sx * 0.56, 0.015, 0.26, 10);
  }
  // push handle at the leg end
  for (const sx of [-1, 1]) parts.rod([sx * 0.5, 0.92, 0.33], [sx * 0.5, 0.95, 0.52], 0.012, brass(), 6);
  parts.rod([-0.5, 0.95, 0.52], [0.5, 0.95, 0.52], 0.015, brass(), 8);
  for (const sx of [-1, 1]) parts.cyl(0.015, 0.015, 1.5, colorMat('#e9e5da', 0.4, 0.5), sx * 0.6, 1.75, -0.28, 8);
  const ct = texMat('wkcartcan', () => makeTranslucent(std({ map: T.stripeTexture([GREEN, '#f4f2ec']), side: THREE.DoubleSide, roughness: 0.9 }), 1.2));
  parts.add(new THREE.PlaneGeometry(1.6, 1.0, 1, 1).rotateX(-Math.PI / 2 + 0.2), ct, mat4(0, 2.45, -0.15));
  const val = texMat('wkcartval', () => makeTranslucent(std({ map: T.valanceTexture({ fill: '#f4f2ec', trim: GREEN, style: 'round', band: 0.08 }), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 }), 1));
  const vg = new THREE.PlaneGeometry(1.6, 0.22); vg.translate(0, -0.11, 0); const uv = vg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 5);
  parts.add(vg, val, mat4(0, 2.38, 0.34));
  const sign = texMat('wkgelato', () => std({ map: T.drawnTexture('gelatoSign', 512, 128, (g, W, H) => { g.fillStyle = CREAM; g.fillRect(0, 0, W, H); g.fillStyle = GREEN; g.textAlign = 'center'; g.font = `italic 600 86px ${SERIF}`; g.fillText('Gelato', W / 2, 92); }, { fonts: true }), roughness: 0.6 }));
  parts.add(plane, sign, mat4(0, 0.7, 0.33, 0, 0, 0, 0.7, 0.18, 1));
  const g = parts.build();
  g.userData.collider = { w: 1.6, d: 1.1 };
  g.userData.contacts = [[-ax, az], [ax, az], [-0.56, 0.26], [0.56, 0.26]]; // where it touches the deck (grounding check)
  return g;
};

// Citrus in a bowl or a woven basket, settled one fruit at a time into the
// gaps below, varied in size and colour, a few with a stem and leaves.
function fruitMats(hex) {
  const c = new THREE.Color(hex);
  return [0, 1, 2].map((i) => colorMat('#' + c.clone().offsetHSL((i - 1) * 0.012, 0, (i - 1) * 0.035).getHexString(), 0.5));
}
function addFruit(parts, list, kind, mats, seed) {
  const geo = citrusGeom(kind);
  const r = T.rng(seed);
  const L = kind === 'lemon' ? 0.082 : 0.058;
  const stem = colorMat('#8a8a4a', 0.8);
  list.forEach((f, i) => {
    const s = (f.r / (kind === 'lemon' ? 0.032 : 0.027)) * L;
    // lying on their sides; near the wall the long axis runs along it, so the
    // tip and stem end do not push through the bowl
    const nearWall = Math.hypot(f.x, f.z) > 0.04;
    const yaw = nearWall ? Math.atan2(-f.z, f.x) + (r() - 0.5) * 0.5 : r() * Math.PI * 2, tilt = Math.PI / 2 + (r() - 0.5) * 0.4;
    parts.add(geo, mats[i % mats.length], mat4(f.x, f.y, f.z, tilt, yaw, 0, s, s, s));
    const dir = new THREE.Vector3(0, 0.5 * s, 0).applyEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ'));
    if (r() < 0.35) parts.cyl(0.002, 0.002, 0.005, stem, f.x + dir.x * 0.97, f.y + dir.y * 0.97, f.z + dir.z * 0.97, 5); // a dried stem end on some, sunk in
  });
}
function citrusDetail(p) {
  const { fruit = '#f2cf3a', seed = 1, vessel = 'bowl' } = p;
  // settled fruit packs lower than the original's loose scatter, so the
  // same bowl takes a few more to make a mound (detailCount, else 20)
  const count = p.detailCount ?? 20;
  const parts = new Parts();
  const kind = vessel === 'basket' ? 'lime' : 'lemon';
  let radiusAt, floor;
  if (vessel === 'basket') {
    radiusAt = wovenBasket(parts, { rBase: 0.115, rTop: 0.16, height: 0.1, stakes: 32,
      mat: texMat('wicker', () => std({ color: 0xb38b55, roughness: 0.8 })), rimMat: texMat('wickerRim', () => std({ color: 0x8d6a3c, roughness: 0.75 })) });
    radiusAt = ((R) => (y) => R(Math.min(y, 0.1)) - 0.008)(radiusAt);
    floor = 0.012;
  } else {
    const bowl = [[0, 0], [0.07, 0], [0.08, 0.01], [0.16, 0.08], [0.17, 0.1], [0.165, 0.1], [0.155, 0.083], [0.075, 0.016], [0, 0.016]].map(([r, y]) => new THREE.Vector2(r, y));
    parts.add(new THREE.LatheGeometry(bowl, 32), colorMat('#f4f1ea', 0.25));
    radiusAt = (y) => y < 0.016 ? 0.075 : Math.min(0.155, 0.075 + (y - 0.016) / 0.067 * 0.08);
    floor = 0.016;
  }
  const placed = settleFruit({ count, r: kind === 'lemon' ? 0.031 : 0.026, floor, radiusAt, seed: seed * 7 + 1, maxY: 0.2, halfLen: kind === 'lemon' ? 0.042 : 0.03 });
  addFruit(parts, placed, kind, fruitMats(fruit), seed);
  const topI = placed.reduce((b, f, i) => (f.y > placed[b].y ? i : b), 0);
  const top = placed[topI];
  leaves(parts, top.x + 0.03, top.y + 0.02, top.z, 3, 0.1, seed + 3);
  const g = parts.build({ cast: true }); // casts onto the bar, so it sits on it
  g.userData.fruitCheck = { count: placed.length, top: topI, topY: +top.y.toFixed(3), supportedBy: top.supports };
  return g;
}

// Lemon tree in a Versailles planter built the way the wooden ones are:
// four corner posts that stand on the deck as feet, framed panels between
// them, a top rail and ball finials. Lemons hang under the leaves on stems.
function lemonTreeDetail(p) {
  const { seed = 1, height = 2.0 } = p;
  const parts = new Parts();
  const r = T.rng(seed);
  const paint = colorMat('#f1ede4', 0.6);
  paint.userData.bevel = 'wood';
  const S = 0.62, post = 0.075, ph = 0.64;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (S / 2 - post / 2), z = sz * (S / 2 - post / 2);
    parts.box(post, ph, post, paint, x, ph / 2, z);
    parts.sphere(0.042, paint, x, ph + 0.04, z, 10);
    parts.cyl(0.018, 0.026, 0.02, paint, x, ph + 0.005, z, 8);
  }
  const span = S - 2 * post, pBot = 0.07, pTop = 0.58, pH = pTop - pBot;
  for (let f = 0; f < 4; f++) {
    const ry = f * Math.PI / 2;
    const o = mat4(0, 0, 0, 0, ry, 0);
    const fp = new Parts();
    const zf = S / 2 - 0.02;
    fp.box(span + 0.01, 0.06, 0.035, paint, 0, pBot + 0.03, zf);          // bottom rail
    fp.box(span + 0.01, 0.06, 0.035, paint, 0, pTop - 0.03, zf);          // top rail
    fp.box(0.05, pH - 0.12, 0.035, paint, -span / 2 + 0.025, (pBot + pTop) / 2, zf);
    fp.box(0.05, pH - 0.12, 0.035, paint, span / 2 - 0.025, (pBot + pTop) / 2, zf);
    fp.box(span - 0.1, pH - 0.12, 0.018, paint, 0, (pBot + pTop) / 2, zf - 0.012); // recessed panel
    fp.box(span - 0.18, pH - 0.2, 0.012, paint, 0, (pBot + pTop) / 2, zf - 0.0);   // raised field
    for (const [m, list] of fp.byMat) for (const g of list) parts.add(g, m, o);
  }
  parts.box(S - 0.02, 0.035, S - 0.02, paint, 0, ph - 0.03, 0); // top rail ring (cap)
  parts.box(S - 0.12, 0.01, S - 0.12, MAT.terracottaSoil, 0, ph - 0.008, 0);
  // trunk flares into the soil
  const bark = colorMat('#6a5440', 0.9);
  parts.cyl(0.032, 0.055, height * 0.45, bark, 0, ph + height * 0.22, 0, 8);
  parts.cyl(0.055, 0.075, 0.05, bark, 0, ph + 0.02, 0, 8);
  const cy = ph + height * 0.6, R = height * 0.28;
  const lm = texMat('wklemonleaf', () => { const m = std({ map: T.leafClusterTexture([52, 96, 40], 61), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.55 }); m.userData.noAO = true; return m; });
  for (let i = 0; i < 46; i++) {
    const u = r() * 2 - 1, a = r() * 6.28, rr = Math.sqrt(1 - u * u);
    const s = 0.35 + r() * 0.2;
    parts.add(plane, lm, mat4(Math.cos(a) * rr * R, cy + u * R * 0.85, Math.sin(a) * rr * R, r() * 3, r() * 6.28, r() * 3, s, s, s));
  }
  const lemon = citrusGeom('lemon'), mats = fruitMats('#f2cf3a'), stem = colorMat('#4f5a2c', 0.8);
  for (let i = 0; i < 16; i++) {
    const u = -0.75 + r() * 1.1, a = r() * 6.28, rr = Math.sqrt(1 - u * u) * 0.96;
    const x = Math.cos(a) * rr * R, y = cy + u * R * 0.85, z = Math.sin(a) * rr * R;
    const L = 0.075 + r() * 0.015;
    parts.add(lemon, mats[i % 3], mat4(x, y, z, (r() - 0.5) * 0.35, r() * 6.28, (r() - 0.5) * 0.35, L, L, L)); // hanging, tip down
    parts.cyl(0.0025, 0.0035, 0.05, stem, x, y + L / 2 + 0.022, z, 5);
  }
  const g = parts.build();
  g.userData.collider = { w: 0.75, d: 0.75 };
  return g;
}
