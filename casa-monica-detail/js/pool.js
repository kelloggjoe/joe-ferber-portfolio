// Fixed: courtyard deck and the standard pool (chamfered rectangle, circular
// stepped entry, ladders, depth markers, deck jets, signage).
import * as THREE from 'three';
import { Parts, MAT, U, std, colorMat, texMat, addCollider, mat4, nightLight } from './common.js?v=66f25ca686';
import * as T from './textures.js?v=96cba8dc51';
import { COURT } from './building.js?v=2de116d080';
import { DETAIL } from './detail.js?v=15af4b2428';

export const POOL = { cx: 4.5, cz: 0, w: 14, d: 8.5, chamfer: 1.4, depth: 1.07, water: -0.1, coping: 0.45 };

function outline(inset = 0) {
  const { cx, cz, w, d, chamfer } = POOL;
  const hw = w / 2 + inset, hd = d / 2 + inset, c = chamfer + inset * 0.414;
  // In world XZ, counter-clockwise when seen from above (+y): using shape coords (x, -z)
  return [
    [cx - hw + c, cz - hd], [cx + hw - c, cz - hd], [cx + hw, cz - hd + c], [cx + hw, cz + hd - c],
    [cx + hw - c, cz + hd], [cx - hw + c, cz + hd], [cx - hw, cz + hd - c], [cx - hw, cz - hd + c],
  ];
}
function toShapePath(P, pts) {
  pts.forEach(([x, z], i) => (i ? P.lineTo(x, -z) : P.moveTo(x, -z)));
  P.lineTo(pts[0][0], -pts[0][1]);
  return P;
}
const FLAT = mat4(0, 0, 0, -Math.PI / 2, 0, 0); // shape (x,y) -> world (x, 0, -y)

// Pool plaster with animated caustics and night glow.
function plasterMaterial() {
  return texMat('plaster', () => {
    const m = std({ color: 0xe9f6f6, roughness: 0.8 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.time; sh.uniforms.uCaus = U.caustics; sh.uniforms.uGlow = U.poolGlow; sh.uniforms.uSunCol = U.sunColor;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos; uniform float uTime; uniform float uCaus; uniform float uGlow; uniform vec3 uSunCol;
          float caustic(vec2 uv) {
            vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
            vec2 i = p; float c = 1.0; float inten = 0.005;
            for (int n = 0; n < 4; n++) {
              float t = uTime * 0.45 * (1.0 - (3.5 / float(n + 1)));
              i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
              c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
            }
            c /= 4.0; c = 1.17 - pow(c, 1.4);
            return pow(abs(c), 8.0);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.93, 0.96), smoothstep(-0.12, -0.25, vWPos.y));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float under = smoothstep(-0.12, -0.2, vWPos.y);
          float cs = caustic(vWPos.xz * 0.28) + 0.6 * caustic(vWPos.xz * 0.21 + 3.1);
          totalEmissiveRadiance += under * uCaus * uSunCol * cs * 0.22 * diffuseColor.rgb;
          totalEmissiveRadiance += under * uGlow * vec3(0.25, 0.85, 1.0) * (0.55 + 0.45 * smoothstep(-1.1, -0.2, vWPos.y));`);
    };
    m.customProgramCacheKey = () => 'plaster';
    return m;
  });
}

// Water: reflective surface over a tinted basin. Specular reflections are
// kept at full strength while the diffuse tint is alpha-blended, and the
// surface gets more opaque at grazing angles (Fresnel).
function waterMaterial() {
  const normal = T.waterNormalTexture();
  normal.repeat.set(0.22, 0.22);
  const m = new THREE.MeshPhysicalMaterial({
    color: 0x3fb7c6, roughness: 0.04, metalness: 0, ior: 1.333, transparent: true, opacity: 0.38, depthWrite: false,
    normalMap: normal, normalScale: new THREE.Vector2(0.3, 0.3), specularIntensity: 1, envMapIntensity: 1.0,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
        `vec3 mapN = texture2D( normalMap, vNormalMapUv + uTime * vec2(0.011, 0.006) ).xyz * 2.0 - 1.0;
         vec3 mapN2 = texture2D( normalMap, vNormalMapUv * 1.9 + uTime * vec2(-0.008, 0.013) ).xyz * 2.0 - 1.0;
         mapN = normalize(vec3(mapN.xy + mapN2.xy, mapN.z * mapN2.z));`)
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
        `float fres = pow(1.0 - saturate(dot(normal, geometryViewDir)), 4.0);
         diffuseColor.a = mix(diffuseColor.a, 0.92, fres);
         vec3 outgoingLight = totalDiffuse + (totalSpecular + totalEmissiveRadiance) / max(diffuseColor.a, 0.05);`);
  };
  m.customProgramCacheKey = () => 'poolwater2';
  return m;
}

// Arcing deck jets as GPU-animated particles.
function jets(points) {
  const per = 260;
  const start = [], vel = [], phase = [];
  for (const [p, v] of points) for (let i = 0; i < per; i++) {
    start.push(p[0] + (Math.random() - 0.5) * 0.02, p[1], p[2]); vel.push(v[0] + (Math.random() - 0.5) * 0.12, v[1] * (1 + (Math.random() - 0.5) * 0.05), v[2] * (1 + (Math.random() - 0.5) * 0.06));
    phase.push(i / per + Math.random() * 0.01);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(start, 3));
  g.setAttribute('aVel', new THREE.Float32BufferAttribute(vel, 3));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: U.time, uSun: U.sunColor, uPx: { value: window.devicePixelRatio || 1 } },
    vertexShader: `attribute vec3 aVel; attribute float aPhase; uniform float uTime; uniform float uPx; varying float vA;
      void main() {
        float T = 2.0 * aVel.y / 9.81;
        float t = fract(uTime * 0.55 + aPhase) * T;
        vec3 p = position + aVel * t + vec3(0.0, -4.905 * t * t, 0.0);
        vA = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(T * 0.85, T, t));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * 22.0 / -mv.z;
      }`,
    fragmentShader: `uniform vec3 uSun; varying float vA;
      void main() {
        vec2 c = gl_PointCoord - 0.5; float d = dot(c, c);
        if (d > 0.25) discard;
        gl_FragColor = vec4(mix(vec3(0.75, 0.85, 0.9), vec3(1.0), 0.5) * (0.35 + 0.65 * min(uSun, vec3(1.2))), vA * (1.0 - d * 4.0) * 0.4);
      }`,
    transparent: true, depthWrite: false,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

// ---------------------------------------------------------- detail version
// Coping laid as separate stones (about 60 cm each, mitred at the corners)
// on a mortar bed that shows in the joints, with a rounded nose standing a
// little over the water. Stones vary slightly in tone, as cut stone does.
function copingStones(parts, inner, outer, ringShape) {
  const tones = [0xfff8ec, 0xf8f0e2, 0xf0e8da].map((c, i) => {
    const base = texMat('copeTone' + i, () => { const m = MAT.coping.clone(); m.color = new THREE.Color(c); m.userData = { ...MAT.coping.userData }; return m; });
    return wetMaterial(base, 'Cope' + i);
  });
  const bed = std({ color: 0xb5ae9f, roughness: 1 });
  parts.add(new THREE.ShapeGeometry(ringShape), bed, mat4(0, -0.01, 0, -Math.PI / 2, 0, 0));
  const r = T.rng(17), joint = 0.006, nose = 0.03;
  const n = inner.length;
  for (let i = 0; i < n; i++) {
    const I0 = inner[i], I1 = inner[(i + 1) % n], O0 = outer[i], O1 = outer[(i + 1) % n];
    // push the inner edge out over the water for the nose
    const ex = I1[0] - I0[0], ez = I1[1] - I0[1], el = Math.hypot(ex, ez);
    const nx = -ez / el, nz = ex / el; // toward the water
    const len = Math.hypot(O1[0] - O0[0], O1[1] - O0[1]);
    const count = Math.max(1, Math.round(len / 0.6));
    for (let k = 0; k < count; k++) {
      const t0 = k / count, t1 = (k + 1) / count;
      const L = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
      let a = L(I0, I1, t0), b = L(I0, I1, t1), c = L(O0, O1, t1), d = L(O0, O1, t0);
      a = [a[0] + nx * nose, a[1] + nz * nose]; b = [b[0] + nx * nose, b[1] + nz * nose];
      // pull each stone in from its neighbours by half a joint
      const sh = (P, Q, amt) => { const dx = Q[0] - P[0], dz = Q[1] - P[1], l = Math.hypot(dx, dz) || 1; return [P[0] + dx / l * amt, P[1] + dz / l * amt]; };
      const a2 = sh(a, b, joint / 2), b2 = sh(b, a, joint / 2), c2 = sh(c, d, joint / 2), d2 = sh(d, c, joint / 2);
      const s = new THREE.Shape();
      [a2, b2, c2, d2].forEach(([x, z], j) => (j ? s.lineTo(x, -z) : s.moveTo(x, -z)));
      s.lineTo(a2[0], -a2[1]);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.04 + r() * 0.0015, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 2 }); // bevel inside the outline: the joint shows the bed
      parts.add(g, tones[Math.floor(r() * 3)], mat4(0, -0.035, 0, -Math.PI / 2, 0, 0));
    }
  }
}

// Wet deck (detail version): the splash zone round the pool is darker and
// glossier, with a thin film of standing water in the low spots by the
// steps and the deck drains; the rest stays dry and matte. ?wetmask shows
// the mask itself.
const DRAINS = [[-3.2, 5.9], [12.6, 5.9], [-3.2, -5.9], [12.6, -5.9], [14.6, 2.6]];
// wet spots where people climb out: the circular steps and the two ladders
const EXITS = [[POOL.cx + POOL.w / 2 + 0.7, POOL.cz, 2.6], [POOL.cx - POOL.w / 2 - 0.7, POOL.cz - 1.8, 1.4], [POOL.cx - 3.5, POOL.cz + POOL.d / 2 + 0.75, 1.4]];
function wetMaterial(base, key) {
  return texMat('wet' + key, () => {
    const m = base.clone();
    m.userData = { ...base.userData };
    const showMask = new URLSearchParams(location.search).has('wetmask');
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWetPos;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWetPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      const v2 = (x, z) => `vec2(${x.toFixed(2)}, ${z.toFixed(2)})`;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWetPos;
          float wetHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float wetNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(wetHash(i), wetHash(i + vec2(1, 0)), f.x), mix(wetHash(i + vec2(0, 1)), wetHash(i + vec2(1, 1)), f.x), f.y); }
          float poolDist(vec2 p) { // distance outside the coping's outer edge (chamfered rectangle)
            vec2 q = abs(p - ${v2(POOL.cx, POOL.cz)}) - vec2(${(POOL.w / 2 + POOL.coping).toFixed(2)}, ${(POOL.d / 2 + POOL.coping).toFixed(2)});
            float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
            float ch = (q.x + q.y + ${(POOL.chamfer + 0.19).toFixed(2)}) * 0.7071;
            return max(box, ch);
          }
          float wetness(vec2 p, out float film) {
            float n = wetNoise(p * 1.3) * 0.55 + wetNoise(p * 3.7 + 7.0) * 0.3 + wetNoise(p * 9.0) * 0.15;
            float d = poolDist(p);
            // splashed band along the edge: wettest on the coping, ragged and patchy outward
            float wet = smoothstep(0.25 + n * 0.75, -0.2, d) * smoothstep(0.25, 0.55, n + 0.25 * smoothstep(0.3, -0.3, d));
            // drips and footprints where people climb out
            ${EXITS.map(([x, z, r]) => `wet = max(wet, smoothstep(${r.toFixed(2)}, 0.0, length(p - ${v2(x, z)})) * smoothstep(0.42, 0.62, n));`).join('\n            ')}
            // standing water in the low spots round the drains
            film = 0.0;
            ${DRAINS.map(([x, z]) => `{ float r = length(p - ${v2(x, z)}); wet = max(wet, smoothstep(0.95, 0.15, r + n * 0.35)); film = max(film, smoothstep(0.6, 0.2, r + n * 0.3)); }`).join('\n            ')}
            film = max(film, smoothstep(0.62, 0.8, n) * smoothstep(0.0, -0.25, d)); // shallow puddles on the coping
            // a thin sheet of water where people climb out, so the lamps streak in it at night
            ${EXITS.map(([x, z, r]) => `film = max(film, smoothstep(${(r * 0.45).toFixed(2)}, ${(r * 0.15).toFixed(2)}, length(p - ${v2(x, z)}) + n * 0.25));`).join('\n            ')}
            return clamp(wet, 0.0, 1.0);
          }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float wetFilm = 0.0;
          float wetAmt = vWetPos.y < 0.06 ? wetness(vWetPos.xz, wetFilm) : 0.0;
          ${key === 'Pavers' ? `{ float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); // calmer, warmer pavers: less brick-to-brick jump, less blue
            diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, 0.75) * vec3(1.03, 1.0, 0.95);
            diffuseColor.rgb *= mix(l, 0.42, 0.3) / max(l, 0.01); }` : ''}
          // the deck darkens into the corner where it meets the wings: less sky reaches it
          { vec2 q = vWetPos.xz; float e = min(min(q.x - ${COURT.minX.toFixed(2)}, ${COURT.maxX.toFixed(2)} - q.x), min(q.y - ${COURT.minZ.toFixed(2)}, ${COURT.maxZ.toFixed(2)} - q.y));
            diffuseColor.rgb *= mix(0.8, 1.0, smoothstep(0.0, 0.6, e)); }
          diffuseColor.rgb *= mix(1.0, 0.85, wetAmt);   // wet stone reads darker, not grey`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.45, wetAmt);
          roughnessFactor = mix(roughnessFactor, 0.05, wetFilm);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = normalize(mix(normal, nonPerturbedNormal, wetFilm)); // standing water flattens the surface`)
        .replace('#include <opaque_fragment>', showMask ? `gl_FragColor = vec4(wetAmt, wetFilm, 0.0, 1.0); return;\n#include <opaque_fragment>` : '#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'wet' + key + (showMask ? 'm' : '');
    return m;
  });
}
function wetPavers() { return wetMaterial(MAT.pavers, 'Pavers'); }

// Deck drains: small square bronze grates set flush in the low spots.
function deckDrains(parts) {
  const grate = texMat('drainGrate', () => std({ color: 0x8a6a3c, roughness: 0.4, metalness: 0.9 }));
  for (const [x, z] of DRAINS) {
    parts.box(0.2, 0.004, 0.2, grate, x, 0.002, z);
    for (let k = -3; k <= 3; k++) parts.box(0.14, 0.005, 0.008, colorMat('#1a1612', 0.9), x, 0.0045, z + k * 0.02);
  }
}

export function buildPool(scene) {
  const root = new THREE.Group();
  root.name = 'pool';
  const { depth, water, coping } = POOL;
  const inner = outline(0), outer = outline(coping);

  // Deck (with a hole for the pool + coping)
  const parts = new Parts();
  const deck = new THREE.Shape();
  toShapePath(deck, [[COURT.minX - 1, COURT.maxZ + 1], [COURT.maxX + 1, COURT.maxZ + 1], [COURT.maxX + 1, COURT.minZ - 1], [COURT.minX - 1, COURT.minZ - 1]]);
  deck.holes.push(toShapePath(new THREE.Path(), outer));
  parts.add(new THREE.ShapeGeometry(deck), DETAIL ? wetPavers() : MAT.pavers, FLAT);
  // Coping ring, slightly raised with a bullnose edge
  const cop = new THREE.Shape();
  toShapePath(cop, outer);
  cop.holes.push(toShapePath(new THREE.Path(), [...inner].reverse()));
  if (DETAIL) copingStones(parts, inner, outer, cop);
  else {
    const copG = new THREE.ExtrudeGeometry(cop, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
    parts.add(copG, MAT.coping, mat4(0, -0.04, 0, -Math.PI / 2, 0, 0));
  }

  // Basin walls + waterline tile
  const plaster = plasterMaterial();
  const tile = std({ color: 0x3f8fa3, roughness: 0.25 });
  for (let i = 0; i < inner.length; i++) {
    const [x0, z0] = inner[i], [x1, z1] = inner[(i + 1) % inner.length];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    // wall faces inward: normal = rotate edge dir by +90 (pool is to the left of CCW edge in shape space)
    const nx = Math.sin(ang), nz = -Math.cos(ang);
    const wall = new THREE.PlaneGeometry(len, depth);
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-nx, 0, -nz));
    m.setPosition(mx, -depth / 2 - 0.02, mz);
    parts.add(wall, plaster, m);
    const band = new THREE.PlaneGeometry(len, 0.16);
    const mb = m.clone().setPosition(mx - nx * 0.003, -0.1, mz - nz * 0.003);
    parts.add(band, tile, mb);
  }
  const floor = new THREE.Shape();
  toShapePath(floor, inner);
  parts.add(new THREE.ShapeGeometry(floor), plaster, mat4(0, -depth, 0, -Math.PI / 2, 0, 0));
  // dark lane line on the floor
  parts.box(POOL.w - 3.5, 0.005, 0.22, std({ color: 0x2e6f86, roughness: 0.5 }), POOL.cx, -depth + 0.004, POOL.cz);

  // Circular stepped entry on the east end (toward the east wing), as in the video
  const sx = POOL.cx + POOL.w / 2, sz = POOL.cz;
  const radii = [1.25, 1.75, 2.25], tops = [-0.28, -0.56, -0.83];
  const nosing = std({ color: 0x2f6f86, roughness: 0.4 });
  radii.forEach((r, i) => {
    const h = depth + tops[i];
    parts.add(new THREE.CylinderGeometry(r, r, h, 40, 1, false, Math.PI, Math.PI), plaster, mat4(sx, -depth + h / 2, sz));
    parts.add(new THREE.RingGeometry(r - 0.06, r, 40, 1, Math.PI / 2, Math.PI), nosing, mat4(sx, tops[i] + 0.003, sz, -Math.PI / 2, 0, 0));
  });

  // Ladders / handrails (chrome)
  const rail = (pts) => parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 24, 0.022, 8), MAT.chrome);
  // handrail descending the circular steps
  rail([[sx + 0.7, 0, sz - 2.6], [sx + 0.6, 0.85, sz - 2.6], [sx - 0.1, 0.82, sz - 2.35], [sx - 1.0, 0.4, sz - 1.8], [sx - 1.6, -0.3, sz - 1.5], [sx - 1.75, -0.8, sz - 1.45]]);
  // ladder pair at the east end
  const lx = POOL.cx - POOL.w / 2, lz = POOL.cz - 1.8;
  for (const dz of [-0.28, 0.28]) {
    rail([[lx - 0.55, 0, lz + dz], [lx - 0.5, 0.8, lz + dz], [lx - 0.15, 0.85, lz + dz], [lx + 0.08, 0.5, lz + dz], [lx + 0.1, -0.2, lz + dz], [lx + 0.1, -0.9, lz + dz]]);
  }
  for (const y of [-0.3, -0.6]) parts.box(0.12, 0.04, 0.5, MAT.chrome, lx + 0.15, y, lz);
  // second ladder pair on the south side, toward the west end (video frames 13-18)
  for (const dx of [-0.28, 0.28]) rail([[POOL.cx - 3.5 + dx, 0, POOL.cz + POOL.d / 2 + 0.55], [POOL.cx - 3.5 + dx, 0.8, POOL.cz + POOL.d / 2 + 0.5], [POOL.cx - 3.5 + dx, 0.85, POOL.cz + POOL.d / 2 + 0.15], [POOL.cx - 3.5 + dx, 0.5, POOL.cz + POOL.d / 2 - 0.08], [POOL.cx - 3.5 + dx, -0.9, POOL.cz + POOL.d / 2 - 0.1]]);

  // Depth markers on the coping and wall
  const marker = (text, x, z, rotY) => {
    const t = T.textTexture(text, { w: 512, h: 128, fg: '#202326', font: 'bold 70px "Arial Narrow", Arial' });
    const m = texMat('mk' + text, () => std({ map: t, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
    parts.add(new THREE.PlaneGeometry(0.72, 0.18), m, mat4(x, 0.035, z, -Math.PI / 2, rotY, 0));
  };
  const hw = POOL.w / 2, hd = POOL.d / 2, cpx = POOL.cx, cpz = POOL.cz;
  const mk = [[cpx - 2, cpz - hd - 0.22, 0], [cpx + 3.5, cpz - hd - 0.22, 0], [cpx - 2, cpz + hd + 0.22, Math.PI], [cpx + 3.5, cpz + hd + 0.22, Math.PI],
    [cpx - hw - 0.22, cpz, -Math.PI / 2], [cpx + hw + 0.22, cpz - 1.3, Math.PI / 2]];
  for (const [x, z, r] of mk) marker('3 FT 6 IN', x, z, r);
  const nd = T.textTexture('NO\nDIVING', { w: 256, h: 256, bg: '#e9e6df', fg: '#a3231c', font: 'bold 64px Arial', border: '#a3231c' });
  const ndm = std({ map: nd, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const [x, z, r] of [[cpx + 1, cpz + hd + 0.85, Math.PI], [cpx - 5, cpz - hd - 0.85, 0], [cpx + hw + 0.85, cpz + 2.4, Math.PI / 2]]) {
    parts.add(new THREE.PlaneGeometry(0.3, 0.3), ndm, mat4(x, 0.004, z, -Math.PI / 2, r, 0));
  }
  // wall markers on the waterline tile
  const wallMk = std({ map: T.textTexture('3 FT 6 IN', { w: 512, h: 128, bg: '#e9e6df', fg: '#202326', font: 'bold 70px Arial' }), roughness: 0.3 });
  parts.add(new THREE.PlaneGeometry(0.45, 0.11), wallMk, mat4(cpx + 3.5, -0.1, cpz - hd + 0.004));
  parts.add(new THREE.PlaneGeometry(0.45, 0.11), wallMk, mat4(cpx - 2, -0.1, cpz + hd - 0.004, 0, Math.PI, 0));

  if (DETAIL) deckDrains(parts);

  // Deck jet nozzles
  const jetDefs = [];
  for (const x of [cpx - 4.0, cpx - 0.5, cpx + 3.0]) jetDefs.push([[x, 0.02, cpz + hd + 0.7], [0, 4.0, -1.9]]);
  for (const x of [cpx - 2.5, cpx + 1.5]) jetDefs.push([[x, 0.02, cpz - hd - 0.7], [0, 3.8, 1.8]]);
  for (const [p] of jetDefs) parts.cyl(0.035, 0.035, 0.012, MAT.chrome, p[0], 0.006, p[2], 10);
  root.add(jets(jetDefs));

  const built = parts.build();
  built.children.forEach(m => { m.castShadow = false; });
  root.add(built);

  // Water surface
  const ws = new THREE.Shape();
  toShapePath(ws, inner);
  const waterMesh = new THREE.Mesh(new THREE.ShapeGeometry(ws), waterMaterial());
  waterMesh.applyMatrix4(mat4(0, water, 0, -Math.PI / 2, 0, 0));
  waterMesh.userData.noAO = true;
  waterMesh.receiveShadow = true;
  waterMesh.renderOrder = 1;
  waterMesh.name = 'water';
  root.add(waterMesh);

  // Underwater lights at night
  const pl = new THREE.PointLight(0x6fe3ff, 0, 14, 1.6);
  pl.position.set(POOL.cx, -0.3, POOL.cz);
  nightLight(pl, 8, 0);
  root.add(pl);

  // Sign + life ring on the north wing wall
  const signs = new Parts();
  const rules = T.textTexture('POOL RULES\n\nPool hours 7 am - 10 pm\nNo lifeguard on duty\nNo glass in pool area\nShower before entering', { w: 512, h: 640, bg: '#1d4d3a', fg: '#efe8d8', font: '34px Georgia', border: '#c9b37a' });
  const W = COURT.maxX - 0.03, faceW = (x, y, z) => mat4(x, y, z, 0, -Math.PI / 2, 0);
  signs.add(new THREE.PlaneGeometry(0.8, 1.0), std({ map: rules, roughness: 0.5 }), faceW(W, 1.7, -0.6));
  const nod = T.textTexture('NO DIVING', { w: 512, h: 128, bg: '#1d4d3a', fg: '#efe8d8', font: 'bold 60px Georgia' });
  signs.add(new THREE.PlaneGeometry(0.8, 0.2), std({ map: nod, roughness: 0.5 }), faceW(W, 1.05, -0.6));
  signs.add(new THREE.TorusGeometry(0.3, 0.06, 10, 28), colorMat('#f2f0ea', 0.6), faceW(W - 0.05, 1.6, -1.7));
  signs.box(0.08, 0.12, 0.04, MAT.iron, W - 0.02, 1.95, -1.7);
  root.add(signs.build());

  addCollider(...[POOL.cx - POOL.w / 2 - 0.05, POOL.cx + POOL.w / 2 + 0.05, POOL.cz - POOL.d / 2 - 0.05, POOL.cz + POOL.d / 2 + 0.05]);
  scene.add(root);
  return { root, water: waterMesh };
}
