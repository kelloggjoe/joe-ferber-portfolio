// Sky, sun, moon, clouds, stars, and the time-of-day model for St. Augustine.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { U, applyNight } from './common.js?v=66f25ca686';
import { DETAIL } from './detail.js?v=85408405a8';

const LAT = THREE.MathUtils.degToRad(29.89);
const DECL = THREE.MathUtils.degToRad(12); // late April
const SOLAR_NOON = 13.4;                   // local clock time (EDT)

// Sun direction for a clock hour; x = east, z = south, y = up.
export function sunDirection(hour) {
  const H = THREE.MathUtils.degToRad(15 * (hour - SOLAR_NOON));
  const sinh = Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H);
  const h = Math.asin(sinh);
  let cosA = (Math.sin(DECL) - sinh * Math.sin(LAT)) / (Math.cos(h) * Math.cos(LAT));
  cosA = THREE.MathUtils.clamp(cosA, -1, 1);
  let A = Math.acos(cosA);
  if (H > 0) A = Math.PI * 2 - A;
  return { dir: new THREE.Vector3(Math.sin(A) * Math.cos(h), Math.sin(h), -Math.cos(A) * Math.cos(h)), elevation: h };
}

const cloudVert = `varying vec3 vDir; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vDir = normalize(w.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w; }`;
const cloudFrag = `
  uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uCover;
  varying vec3 vDir;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 6; i++){ v += a * noise(p); p = m * p; a *= 0.5; } return v; }
  void main(){
    if (vDir.y <= 0.0) discard;
    vec2 uv = vDir.xz / (vDir.y + 0.12) * 1.6 + vec2(uTime * 0.004, uTime * 0.0015);
    float n = fbm(uv);
    float d = smoothstep(uCover, uCover + 0.28, n);
    if (d < 0.01) discard;
    float n2 = fbm(uv + uSunDir.xz * 0.06);
    float shade = clamp(0.55 + (n - n2) * 4.0, 0.15, 1.0);
    float horizon = smoothstep(0.0, 0.18, vDir.y);
    float silver = pow(max(dot(vDir, uSunDir), 0.0), 8.0) * (1.0 - d) * 2.0;
    vec3 col = uAmb * 0.9 + uSunCol * (shade + silver);
    gl_FragColor = vec4(col, d * horizon * 0.92);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const starVert = `attribute float aSize; attribute float aPhase; uniform float uTime; uniform float uNight; varying float vA;
  void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_Position.z = gl_Position.w * 0.9999;
    vA = uNight * (0.55 + 0.45 * sin(uTime * 2.0 + aPhase)); gl_PointSize = aSize; }`;
const starFrag = `varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c,c); if (d > 0.25) discard; gl_FragColor = vec4(vec3(1.0, 0.97, 0.9), vA * (1.0 - d * 4.0)); }`;

// Scale the Sky shader's output so it sits in the same range as the lit scene.
function gainSky(sky, gain) {
  sky.material.uniforms.uGain = { value: gain };
  sky.material.fragmentShader = sky.material.fragmentShader
    .replace('uniform vec3 up;', 'uniform vec3 up;\nuniform float uGain;')
    .replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * uGain, 1.0 );');
  sky.material.needsUpdate = true;
}

export class SkySystem {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene;
    this.sky = new Sky();
    this.sky.scale.setScalar(4500);
    gainSky(this.sky, 0.5);
    this.sky.userData.noAO = true;
    scene.add(this.sky);
    const su = this.sky.material.uniforms;
    su.turbidity.value = 2.6; su.rayleigh.value = 1.25; su.mieCoefficient.value = 0.003; su.mieDirectionalG.value = 0.82;

    // environment sky (rendered alone into a PMREM)
    this.envScene = new THREE.Scene();
    this.envSky = new Sky(); this.envSky.scale.setScalar(1000);
    gainSky(this.envSky, 0.5);
    this.envSky.material.uniforms.turbidity.value = 2.6;
    this.envSky.material.uniforms.rayleigh.value = 1.25;
    this.envSky.material.uniforms.mieCoefficient.value = 0.003;
    this.envSky.material.uniforms.mieDirectionalG.value = 0.82;
    this.envScene.add(this.envSky);
    this.envGround = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8a8576, side: THREE.BackSide }));
    this.envScene.add(this.envGround);
    if (DETAIL) {
      this.envWalls = new THREE.Mesh(new THREE.CylinderGeometry(480, 480, 280, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xccc4b3, side: THREE.BackSide }));
      this.envWalls.position.y = 140; // horizon up to about 30 degrees
      this.envScene.add(this.envWalls);
    }
    this.pmrem = new THREE.PMREMGenerator(renderer);

    // clouds
    this.cloudMat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.time, uSunDir: U.sunDir, uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uCover: { value: 0.47 } },
      vertexShader: cloudVert, fragmentShader: cloudFrag, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    });
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), this.cloudMat);
    this.clouds.userData.noAO = true; this.clouds.renderOrder = -1; this.clouds.frustumCulled = false;
    scene.add(this.clouds);

    // stars
    const n = 1800, pos = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = Math.random(), v = Math.random() * 0.95 + 0.05;
      const th = u * Math.PI * 2, y = v, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(th) * r * 2800, y * 2800, Math.sin(th) * r * 2800], i * 3);
      size[i] = Math.random() < 0.06 ? 2.6 : 1.1 + Math.random() * 0.9; ph[i] = Math.random() * 6.28;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    sg.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    this.starMat = new THREE.ShaderMaterial({ uniforms: { uTime: U.time, uNight: { value: 0 } }, vertexShader: starVert, fragmentShader: starFrag, transparent: true, depthWrite: false, fog: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // moon
    const mg = new THREE.CircleGeometry(38, 32);
    this.moonMat = new THREE.MeshBasicMaterial({ color: 0xf4efe0, transparent: true, fog: false, depthWrite: false });
    this.moon = new THREE.Mesh(mg, this.moonMat);
    this.moon.userData.noAO = true;
    this.moonDir = new THREE.Vector3(0.45, 0.62, 0.64).normalize();
    scene.add(this.moon);

    // lights
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    Object.assign(sc, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 260 });
    this.sun.shadow.bias = -0.00025; this.sun.shadow.normalBias = 0.035;
    if (DETAIL) { // a tighter frustum (finer texels) and a smaller blur: soft edges without box steps
      Object.assign(sc, { left: -38, right: 38, top: 38, bottom: -38 });
      this.sun.shadow.radius = 2; this.sun.shadow.normalBias = 0.045;
    }
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.target.position.set(0, 0, 0);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x9c907c, 0.5);
    scene.add(this.hemi);
    scene.fog = new THREE.Fog(0xc9d6e3, 120, 1100);

    this.hour = 15.5;
    this.night = 0;
  }

  setShadowSize(n) {
    this.sun.shadow.mapSize.set(n, n);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }

  setHour(hour) {
    this.hour = hour;
    const { dir, elevation } = sunDirection(hour);
    const el = THREE.MathUtils.radToDeg(elevation);
    const n = THREE.MathUtils.smoothstep(-el, -5, 9); // 0 day .. 1 night  (el 5 -> 0, el -9 -> 1)
    this.night = n;
    const skyDir = dir.clone();
    if (el < -4) skyDir.y = Math.max(skyDir.y, -0.25);
    for (const s of [this.sky, this.envSky]) {
      s.material.uniforms.sunPosition.value.copy(skyDir);
      s.material.uniforms.rayleigh.value = THREE.MathUtils.lerp(1.25, 0.5, n);
    }
    // sun or moon drives the directional light
    const day = THREE.MathUtils.smoothstep(el, -2, 12);
    const warm = 1 - THREE.MathUtils.smoothstep(el, 4, 35);
    const sunCol = new THREE.Color().setRGB(1, 0.96 - warm * 0.3, 0.9 - warm * 0.55);
    let lightDir = dir, lightCol = sunCol, lightI = 3.6 * day;
    if (el < -2) { lightDir = this.moonDir; lightCol = new THREE.Color(0x9fb4dc); lightI = 0.28 * n; }
    this.sun.position.copy(lightDir).multiplyScalar(130);
    this.sun.color.copy(lightCol);
    this.sun.intensity = lightI;
    U.sunDir.value.copy(lightDir);
    U.sunColor.value.copy(lightCol).multiplyScalar(Math.max(lightI / 3.6, 0.0));
    U.translucency.value.copy(lightCol).multiplyScalar(0.09 * lightI);
    U.caustics.value = day;
    U.poolGlow.value = THREE.MathUtils.smoothstep(n, 0.3, 0.9) * 0.9;
    // ambient
    this.hemi.color.setRGB(0.8 - 0.65 * n, 0.88 - 0.7 * n, 1.0 - 0.72 * n).lerp(new THREE.Color(1, 0.8, 0.65), warm * day * 0.35);
    this.hemi.groundColor.setRGB(0.6 - 0.5 * n, 0.56 - 0.47 * n, 0.5 - 0.4 * n);
    this.hemi.intensity = 0.22 * day + 0.34 * n + 0.08;
    this.scene.environmentIntensity = 0.6 * day + 0.12 + 0.1 * n;
    if (DETAIL) {
      // A courtyard of pale stucco and pavers throws a lot of warm light back
      // up, and less of the open sky reaches into it: shade reads warm grey,
      // not blue.
      this.hemi.color.lerp(new THREE.Color(0.86, 0.86, 0.84).multiplyScalar(1 - 0.7 * n), 0.5 * day);
      this.hemi.groundColor.setRGB(0.74 - 0.62 * n, 0.66 - 0.56 * n, 0.55 - 0.46 * n);
      this.hemi.intensity *= 1 + 0.25 * day;
    }
    // fog / clouds
    const fogDay = new THREE.Color(0xc9d6e3), fogSet = new THREE.Color(0xd9b99c), fogNight = new THREE.Color(0x0b1222);
    this.scene.fog.color.copy(fogDay).lerp(fogSet, warm * day).lerp(fogNight, n);
    this.cloudMat.uniforms.uSunCol.value.copy(sunCol).multiplyScalar(day * 1.05).add(new THREE.Color(0.05, 0.06, 0.09).multiplyScalar(n));
    this.cloudMat.uniforms.uAmb.value.setRGB(0.55, 0.62, 0.72).multiplyScalar(day * 0.7 + 0.05).lerp(new THREE.Color(0.9, 0.55, 0.45), warm * day * 0.3);
    this.starMat.uniforms.uNight.value = n;
    this.moonMat.opacity = 0.15 + 0.85 * n;
    this.envGround.material.color.setRGB(0.54, 0.52, 0.46).multiplyScalar(day * 0.9 + 0.04);
    if (this.envWalls) this.envWalls.material.color.setRGB(0.8, 0.77, 0.7).multiplyScalar(day * 0.85 + 0.03).lerp(new THREE.Color(0.9, 0.62, 0.42).multiplyScalar(day), warm * day * 0.3);
    applyNight(n);
    this._envDirty = true;
    return { night: n, elevation: el };
  }

  updateEnvironment() {
    if (!this._envDirty) return;
    this._envDirty = false;
    const rt = this.pmrem.fromScene(this.envScene, 0.02, 1, 2000);
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
    this.scene.environment = rt.texture;
  }

  update(camera) {
    this.clouds.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    this.moon.position.copy(camera.position).addScaledVector(this.moonDir, 2600);
    this.moon.lookAt(camera.position);
  }
}
