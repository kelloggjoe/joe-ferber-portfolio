// Baked lamp light. The courtyard has a few dozen lamps (sconces, lanterns,
// chandeliers, string lights, cabana and pool lights). Instead of every pixel
// adding up every lamp on every frame, their light is computed once into a
// 3D grid over the courtyard (an "ambient cube" per cell: the light arriving
// from each of the six axis directions). Every lit material then reads the
// grid with three texture lookups. The lamps themselves still glow (bulbs,
// flames and lanterns are emissive); they just cost nothing per frame.
//
// The grid is rebuilt when a decor switch changes which lamps exist, and its
// brightness follows the time of day (lamps are off by day).
import * as THREE from 'three';
import { U } from './common.js?v=fb8378f125';

const MIN = new THREE.Vector3(-21.6, -1.3, -17.6);   // courtyard, from the pool floor
const MAX = new THREE.Vector3(21.6, 8.4, 15.8);      // up past the string lights
const CELL = 0.5;

export const bakeUniforms = {
  uBakeTex: { value: null },
  uBakeMin: { value: MIN.clone() },
  uBakeSize: { value: MAX.clone().sub(MIN) },
  uBakeRes: { value: new THREE.Vector3() },
  uBakeK: U.lampFactor,
  uBakeOn: { value: 1 },   // 0 when this device cannot use the baked light (see selfTest)
};

const GLSL_PARS = `
uniform highp sampler3D uBakeTex;
uniform vec3 uBakeMin; uniform vec3 uBakeSize; uniform vec3 uBakeRes; uniform float uBakeK; uniform float uBakeOn;
vec3 bakeFace( float f, vec3 uvw ) {
  float x = ( clamp( uvw.x * uBakeRes.x, 0.5, uBakeRes.x - 0.5 ) + f * uBakeRes.x ) / ( 6.0 * uBakeRes.x );
  return texture( uBakeTex, vec3( x, uvw.y, uvw.z ) ).rgb;
}`;
const GLSL_MAIN = `
if ( uBakeK * uBakeOn > 0.0 ) {
  vec3 bakeN = inverseTransformDirection( normal, viewMatrix );
  vec3 bakeP = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
  vec3 bakeUVW = ( bakeP - uBakeMin ) / uBakeSize;
  vec3 bakeEdge = smoothstep( vec3( 0.0 ), vec3( 0.02 ), bakeUVW ) * smoothstep( vec3( 1.0 ), vec3( 0.98 ), bakeUVW );
  float bakeIn = bakeEdge.x * bakeEdge.y * bakeEdge.z;
  if ( bakeIn > 0.0 ) {
    vec3 n2 = bakeN * bakeN;
    vec3 bakeE = n2.x * bakeFace( bakeN.x > 0.0 ? 0.0 : 1.0, bakeUVW )
               + n2.y * bakeFace( bakeN.y > 0.0 ? 2.0 : 3.0, bakeUVW )
               + n2.z * bakeFace( bakeN.z > 0.0 ? 4.0 : 5.0, bakeUVW );
    reflectedLight.directDiffuse += uBakeK * bakeIn * bakeE * BRDF_Lambert( material.diffuseColor );
  }
}`;

// Teach a standard/physical material to read the baked light. Keeps any
// shader changes the material already makes.
export function addBakedLight(material) {
  if (material.userData.baked || !(material.isMeshStandardMaterial)) return;
  material.userData.baked = true;
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    Object.assign(sh.uniforms, bakeUniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL_PARS)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + GLSL_MAIN);
  };
  material.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|baked'; };
  material.needsUpdate = true;
}

export class BakedLights {
  constructor(scene) {
    this.scene = scene;
    this.lamps = [];
    this.res = new THREE.Vector3(...['x', 'y', 'z'].map(k => Math.round((MAX[k] - MIN[k]) / CELL)));
    bakeUniforms.uBakeRes.value.copy(this.res);
    const { x: nx, y: ny, z: nz } = this.res;
    this.data = new Uint16Array(6 * nx * ny * nz * 4);
    this.tex = new THREE.Data3DTexture(this.data, 6 * nx, ny, nz);
    Object.assign(this.tex, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
    this.tex.wrapS = this.tex.wrapT = this.tex.wrapR = THREE.ClampToEdgeWrapping;
    bakeUniforms.uBakeTex.value = this.tex;
  }

  // Take over every point/spot light under root: hide it and remember it.
  collect(root) {
    root.traverse((o) => {
      if (!(o.isPointLight || o.isSpotLight) || this.lamps.includes(o)) return;
      o.userData.virtual = true;
      o.visible = false;
      this.lamps.push(o);
    });
  }
  forget(pred) { this.lamps = this.lamps.filter(l => !pred(l)); }

  // Give every lit material in the scene the baked-light lookup.
  patchMaterials(root = this.scene) {
    root.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(addBakedLight); });
  }

  // Check that this device actually shows the baked light: render a small
  // white patch just under a lamp, with nothing else lighting it, and read the
  // pixel back. Some graphics drivers handle the 3D light texture differently;
  // when the patch comes back dark the page switches to real-time lights.
  selfTest(renderer) {
    let best = null, bestI = 0;
    const p = new THREE.Vector3();
    for (const L of this.lamps) {
      const I = L.userData.nightIntensity ?? 0;
      L.getWorldPosition(p);
      const inside = p.x > MIN.x + 1 && p.x < MAX.x - 1 && p.y > MIN.y + 1.2 && p.y < MAX.y - 0.5 && p.z > MIN.z + 1 && p.z < MAX.z - 1;
      if (inside && I > bestI && L.distance > 1.5) { best = p.clone(); bestI = I; }
    }
    if (!best) return true; // nothing to test against
    const scene = new THREE.Scene();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    addBakedLight(mat);
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), mat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.copy(best).add(new THREE.Vector3(0, -0.6, 0));
    scene.add(patch);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 5);
    cam.position.copy(patch.position).add(new THREE.Vector3(0, 0.25, 0.001));
    cam.lookAt(patch.position);
    const rt = new THREE.WebGLRenderTarget(4, 4);
    const prevK = U.lampFactor.value, prevOn = bakeUniforms.uBakeOn.value, prevRT = renderer.getRenderTarget();
    const prevAuto = renderer.shadowMap.autoUpdate;
    U.lampFactor.value = 1; bakeUniforms.uBakeOn.value = 1;
    let level = 0;
    try {
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, cam);
      const px = new Uint8Array(4 * 16);
      renderer.readRenderTargetPixels(rt, 0, 0, 4, 4, px);
      for (let i = 0; i < px.length; i += 4) level = Math.max(level, px[i], px[i + 1], px[i + 2]);
    } catch (e) { level = 0; }
    renderer.setRenderTarget(prevRT);
    renderer.shadowMap.autoUpdate = prevAuto;
    U.lampFactor.value = prevK; bakeUniforms.uBakeOn.value = prevOn;
    rt.dispose(); mat.dispose(); patch.geometry.dispose();
    this.testLevel = level;
    return level > 6;
  }

  bake() {
    const t0 = performance.now();
    const { x: nx, y: ny, z: nz } = this.res;
    // the lamps that are switched on, at full night strength
    const lamps = [];
    const p = new THREE.Vector3();
    for (const L of this.lamps) {
      let on = true, o = L.parent;
      while (on && o) { if (!o.visible) on = false; o = o.parent; }
      const I = L.userData.nightIntensity ?? L.intensity;
      if (!on || !(I > 0)) continue;
      L.getWorldPosition(p);
      const c = L.color, k = L.isSpotLight ? 0.05 : 1;
      lamps.push({ x: p.x, y: p.y, z: p.z, r: c.r * I * k, g: c.g * I * k, b: c.b * I * k, D: L.distance || 0, decay: L.decay ?? 2 });
    }
    const acc = new Float32Array(6 * 3);
    const toHalf = THREE.DataUtils.toHalfFloat, data = this.data, W = 6 * nx;
    for (let iz = 0; iz < nz; iz++) {
      const cz = MIN.z + (iz + 0.5) * CELL;
      for (let iy = 0; iy < ny; iy++) {
        const cy = MIN.y + (iy + 0.5) * CELL;
        for (let ix = 0; ix < nx; ix++) {
          const cx = MIN.x + (ix + 0.5) * CELL;
          acc.fill(0);
          for (const l of lamps) {
            const dx = l.x - cx, dy = l.y - cy, dz = l.z - cz;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (l.D && d2 > l.D * l.D) continue;
            const d = Math.max(Math.sqrt(d2), 0.35);    // soften the cell right at a lamp
            let att = 1 / Math.max(Math.pow(d, l.decay), 0.01);
            if (l.D) { const q = 1 - Math.pow(d / l.D, 4); att *= q > 0 ? q * q : 0; }
            if (att <= 0) continue;
            const ux = dx / d * att, uy = dy / d * att, uz = dz / d * att;
            // face order: +x, -x, +y, -y, +z, -z (the light arriving from that side)
            let f = ux > 0 ? 0 : 3, a = ux > 0 ? ux : -ux;
            acc[f] += l.r * a; acc[f + 1] += l.g * a; acc[f + 2] += l.b * a;
            f = uy > 0 ? 6 : 9; a = uy > 0 ? uy : -uy;
            acc[f] += l.r * a; acc[f + 1] += l.g * a; acc[f + 2] += l.b * a;
            f = uz > 0 ? 12 : 15; a = uz > 0 ? uz : -uz;
            acc[f] += l.r * a; acc[f + 1] += l.g * a; acc[f + 2] += l.b * a;
          }
          for (let f = 0; f < 6; f++) {
            const i = (((iz * ny) + iy) * W + f * nx + ix) * 4;
            data[i] = toHalf(Math.min(acc[f * 3], 6e4)); data[i + 1] = toHalf(Math.min(acc[f * 3 + 1], 6e4)); data[i + 2] = toHalf(Math.min(acc[f * 3 + 2], 6e4)); data[i + 3] = 15360; // 1.0
          }
        }
      }
    }
    this.tex.needsUpdate = true;
    this.ms = Math.round(performance.now() - t0);
    this.count = lamps.length;
  }
}
