// Casa Monica pool courtyard: app entry. Builds the renderer, scene,
// post-processing, the fixed model, decor from decor.json, and the UI.
import * as THREE from 'three';
// ---------------------------------------------------------------------------
// Shader safety fixes, applied to every built-in material before anything
// compiles. Without them, a few pixels can come out as NaN ("not a number"),
// and the bloom and ambient-occlusion blurs smear each one into a large black
// block that flashes as the camera moves.
//  1. Bump mapping: at grazing angles three.js normalizes a zero-length vector
//     (stucco, pavers, roof tiles). Fall back to the plain surface normal.
//  2. Every lit material: replace any NaN with black and cap extreme
//     highlights (sun glints) before they reach the half-float buffers.
THREE.ShaderChunk.bumpmap_pars_fragment = THREE.ShaderChunk.bumpmap_pars_fragment.replace(
  'return normalize( abs( fDet ) * surf_norm - vGrad );',
  'vec3 bumpN = abs( fDet ) * surf_norm - vGrad;\n\t\treturn dot( bumpN, bumpN ) > 1e-20 ? normalize( bumpN ) : surf_norm;');
THREE.ShaderChunk.opaque_fragment = THREE.ShaderChunk.opaque_fragment.replace(
  'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
  'outgoingLight = any( isnan( outgoingLight ) ) || any( isinf( outgoingLight ) ) ? vec3( 0.0 ) : min( outgoingLight, vec3( 2048.0 ) );\ngl_FragColor = vec4( outgoingLight, diffuseColor.a );');
if (!THREE.ShaderChunk.bumpmap_pars_fragment.includes('bumpN') || !THREE.ShaderChunk.opaque_fragment.includes('isnan')) console.warn('Shader safety patch did not apply; check the three.js version.');

import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { U, clearCollidersOwnedBy, animators } from './common.js?v=66f25ca686';
import { setAnisotropy, setTextureFactory, prefetchHeavy, redrawFontTextures } from './textures.js?v=96cba8dc51';

// Textures: the generators in textures.js hand finished canvases to this.
function applyTexProps(t, p) {
  if (p.srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = p.wrapS; t.wrapT = p.wrapT; t.anisotropy = p.anisotropy;
}
setTextureFactory((c, p) => {
  if (!c) return new THREE.Texture(); // placeholder, filled in by a worker
  const t = new THREE.CanvasTexture(c);
  applyTexProps(t, p); t.repeat.set(p.repeat[0], p.repeat[1]);
  return t;
});
function fillTexture(t, r) {
  applyTexProps(t, r.p);
  t.image = r.bitmap; t.flipY = false; t.needsUpdate = true;
}
import { buildArchitecture } from './building.js?v=2de116d080';
import { buildPool } from './pool.js?v=7cf113a22e';
import { buildSurroundings } from './surroundings.js?v=849f3b2f88';
import { buildDecor } from './decor.js?v=5152340bec';
import { SkySystem } from './sky.js?v=c64b75256d';
import { Navigator } from './nav.js?v=a81d4cd34c';
import { BakedLights, bakeUniforms } from './bakedlight.js?v=c25c7884ba';
import { LightPool } from './lightpool.js?v=cc022d73c8';
import { STOPS } from './tour.js?v=adc8d4d22f';
import { DETAIL } from './detail.js?v=85408405a8';

const $ = (s) => document.querySelector(s);
const ui = {
  loader: $('#loader'), loaderText: $('#loader-text'), error: $('#notice'),
  views: $('#views'), mode: $('#mode'), fly: $('#fly'), play: $('#tour-play'),
  capStep: $('#cap-step'), capTitle: $('#cap-title'), capText: $('#cap-text'), capProgress: $('#cap-progress'), time: $('#time'), timeLabel: $('#time-label'),
  toggles: $('#toggles'), quality: $('#quality'), hint: $('#hint'), stick: $('#stick'), knob: $('#stick .knob'),
  setup: $('#setup'), setupRow: $('#setup-row'), panel: $('#panel'), panelBtn: $('#panel-toggle'),
};

const store = {
  get(k) { try { return localStorage.getItem('casa-monica:' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('casa-monica:' + k, v); } catch { /* storage unavailable */ } },
};

function notice(msg) {
  ui.error.textContent = msg;
  ui.error.hidden = false;
  clearTimeout(notice.t);
  notice.t = setTimeout(() => { ui.error.hidden = true; }, 9000);
}
// Load timings (window.__casaMonicaTimings) for checking performance.
const T0 = performance.now(), timings = [];
let lastMark = T0, lastLabel = 'start';
const mark = (label) => { const now = performance.now(); timings.push([lastLabel, Math.round(now - lastMark)]); lastMark = now; lastLabel = label; };
window.__casaMonicaTimings = timings;
const step = (text) => { mark(text); ui.loaderText.textContent = text; return new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); };

const touch = matchMedia('(pointer: coarse)').matches;
// Standard detail by default; High detail (ambient occlusion, 4x anti-aliasing,
// full retina resolution) is a switch in Settings.
let quality = store.get('quality-v2') || 'standard';

// The detail page (globalThis.CASA_DETAIL) links to the same view without the
// detail pass, and back, for a side-by-side check.
function detailNote() {
  if (!globalThis.CASA_DETAIL) return;
  const el = document.getElementById('detail-note');
  el.hidden = false;
  document.getElementById('detail-name').textContent = DETAIL ? 'Detail version' : 'Original model';
  const a = document.getElementById('detail-compare');
  a.textContent = DETAIL ? 'Compare with the original' : 'Back to the detail version';
  a.href = DETAIL ? '?detail=0' : location.pathname;
}

async function main() {
  detailNote();
  // ------------------------------------------------------------ renderer
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  } catch (e) {
    ui.loaderText.textContent = 'This browser could not start WebGL, which the 3D model needs. Try a current version of Chrome, Safari, Firefox or Edge with hardware acceleration turned on.';
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : 1.25));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  // detail version: plain PCF with a blur radius, so thin slivers of sun read as one soft line, not a row of texel squares
  renderer.shadowMap.type = DETAIL ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  $('#stage').appendChild(renderer.domElement);
  setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  // Draw the slowest textures in worker threads while the main thread builds.
  const texturesReady = prefetchHeavy(fillTexture);

  // Shadow maps render only when something changes. Other renders (PMREM,
  // AO normals) can consume the flag, so keep it raised for a few frames.
  let shadowFrames = 0;
  const shadowsDirty = () => { shadowFrames = 3; };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(touch ? 62 : 55, innerWidth / innerHeight, 0.1, 6000);

  // ------------------------------------------------------------ build
  await step('Setting up the sky and sun');
  const sky = new SkySystem(renderer, scene);
  if (quality !== 'high') sky.setShadowSize(2048);
  await step('Building the deck and pool');
  const pool = buildPool(scene);
  await step('Building the hotel');
  buildArchitecture(scene, quality);
  await step('Adding palms and the town');
  buildSurroundings(scene, quality);

  await step('Placing furniture from decor.json');
  let decorData = null, decor = null, baked = null, lightPool = null, lighting = 'baked';
  const params = new URLSearchParams(location.search);
  let decorFile = (params.get('decor') || 'decor.json').replace(/[^\w.\-]/g, '');
  async function loadDecor(file) {
    try {
      const res = await fetch(file, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`${file} returned ${res.status}`);
      return await res.json();
    } catch (e) {
      notice(`Could not load ${file}, so the courtyard shows without furniture. ${location.protocol === 'file:' ? 'Open the site through a web server (see README) instead of as a file.' : 'Check that the file sits next to index.html and is valid JSON.'}`);
      return null;
    }
  }
  function applyDecor(data) {
    if (decor) {
      const old = decor.root;
      const ownedByOld = (o) => { let p = o; while (p) { if (p === old) return true; p = p.parent; } return false; };
      clearCollidersOwnedBy(ownedByOld);
      for (let i = animators.length - 1; i >= 0; i--) if (ownedByOld(animators[i].owner)) animators.splice(i, 1);
      baked?.forget(ownedByOld);
      lightPool?.forget(ownedByOld);
      scene.remove(old);
      old.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      decor = null;
    }
    if (!data) return;
    decor = buildDecor(scene, data, notice);
    if (baked) { sky.setHour(sky.hour); baked.collect(decor.root); baked.patchMaterials(decor.root); baked.bake(); lightPool?.collect(decor.root); } // new lamps take the current time of day
    renderToggles(data);
    shadowsDirty();
  }
  // Switches for each decor group, grouped under the categories listed in
  // decor.json ("categories": [{id, label}], toggles carry "category").
  // a switch changes which lamps exist: rebuild the baked light once things settle
  let rebakeTimer = 0;
  const rebakeSoon = () => { clearTimeout(rebakeTimer); rebakeTimer = setTimeout(() => baked?.bake(), 60); };
  function renderToggles(data) {
    ui.toggles.replaceChildren();
    const cats = [...(data.categories || [])];
    const byCat = new Map(cats.map(c => [c.id, []]));
    for (const t of data.toggles || []) {
      if (!decor.groups.get(t.group)) continue;
      const id = t.category && byCat.has(t.category) ? t.category : '_other';
      if (!byCat.has(id)) { byCat.set(id, []); cats.push({ id, label: 'Decor' }); }
      byCat.get(id).push(t);
    }
    // A toggle may list "hides": other groups it clears while it is on (the
    // party setup removes the everyday loungers). Their own switches are
    // locked meanwhile and their state comes back when it is turned off.
    const inputsByGroup = new Map(), lockedBy = new Map();
    const applyHides = (t, on) => {
      for (const h of t.hides || []) {
        const g = decor.groups.get(h), inp = inputsByGroup.get(h);
        if (!g) continue;
        if (on) { lockedBy.set(h, t.group); g.visible = false; if (inp) { inp.disabled = true; inp.closest('.switch').classList.add('locked'); } }
        else if (lockedBy.get(h) === t.group) { lockedBy.delete(h); g.visible = inp ? inp.checked : true; if (inp) { inp.disabled = false; inp.closest('.switch').classList.remove('locked'); } }
      }
    };
    const pendingHides = [];
    for (const cat of cats) {
      const list = byCat.get(cat.id);
      if (!list || !list.length) continue;
      const sec = document.createElement('section');
      sec.className = 'cat';
      const head = document.createElement('div');
      head.className = 'cat-head';
      const title = document.createElement('span');
      title.className = 'label'; title.textContent = cat.label;
      const all = document.createElement('button');
      all.type = 'button';
      head.append(title, all);
      sec.appendChild(head);
      const inputs = [];
      const sync = () => { const anyOff = inputs.some(i => !i.checked); all.textContent = anyOff ? 'Show all' : 'Hide all'; all.setAttribute('aria-label', `${anyOff ? 'Show' : 'Hide'} all ${cat.label}`); };
      for (const t of list) {
        const g = decor.groups.get(t.group);
        const saved = store.get('toggle:' + t.group);
        const on = saved == null ? t.default !== false : saved === '1';
        g.visible = on;
        const id = 'tg-' + t.group.replace(/\W/g, '');
        const row = document.createElement('label');
        row.className = 'switch';
        row.htmlFor = id;
        row.innerHTML = `<span></span><input type="checkbox" id="${id}" role="switch"><i aria-hidden="true"></i>`;
        row.querySelector('span').textContent = t.label;
        const input = row.querySelector('input');
        input.checked = on;
        inputsByGroup.set(t.group, input);
        if (t.hides) pendingHides.push([t, input]);
        if (t.note) { const n = document.createElement('small'); n.textContent = t.note; row.querySelector('span').appendChild(n); }
        input.addEventListener('change', () => {
          if (lockedBy.has(t.group)) { input.checked = !input.checked; return; }
          g.visible = input.checked;
          store.set('toggle:' + t.group, input.checked ? '1' : '0');
          applyHides(t, input.checked);
          shadowsDirty(); sync(); rebakeSoon();
        });
        inputs.push(input);
        sec.appendChild(row);
      }
      all.addEventListener('click', () => {
        const target = inputs.some(i => !i.checked);
        for (const i of inputs) if (!i.disabled && i.checked !== target) { i.checked = target; i.dispatchEvent(new Event('change')); }
      });
      sync();
      ui.toggles.appendChild(sec);
    }
    for (const [t, input] of pendingHides) if (input.checked) applyHides(t, true);
    ui.toggles.hidden = !ui.toggles.children.length;
  }
  // The monogram artwork uses Cormorant Garamond. Draw now with the fallback
  // font and redraw when the web font arrives, instead of waiting for it.
  if (document.fonts) document.fonts.load('italic 600 100px "Cormorant Garamond"').then(() => redrawFontTextures()).catch(() => {});
  decorData = await loadDecor(decorFile);
  applyDecor(decorData);
  // Optional alternate setups listed in decor.json
  const presets = decorData?.presets || [];
  if (presets.length) {
    ui.setup.replaceChildren(...[{ label: decorData.name || decorFile, file: decorFile }, ...presets.filter(p => p.file !== decorFile)].map((p) => {
      const o = document.createElement('option'); o.value = p.file.replace(/[^\w.\-]/g, ''); o.textContent = p.label; return o;
    }));
    ui.setup.value = decorFile;
    ui.setupRow.hidden = false;
    ui.setup.addEventListener('change', async () => {
      decorFile = ui.setup.value;
      const data = await loadDecor(decorFile);
      if (data) applyDecor(data);
    });
  }

  // ------------------------------------------------------------ lights
  // Lamp light is baked into a grid once (see bakedlight.js) instead of
  // being computed per pixel per frame.
  baked = new BakedLights(scene);
  baked.collect(scene);
  baked.patchMaterials();
  baked.bake();
  // If this device does not show the baked light (or ?lights=realtime is in
  // the address), light the courtyard with 8 real lights that follow the camera.
  const forceRealtime = new URLSearchParams(location.search).get('lights') === 'realtime';
  if (forceRealtime || !baked.selfTest(renderer)) {
    lighting = 'realtime';
    bakeUniforms.uBakeOn.value = 0;
    lightPool = new LightPool(scene, 8);
    lightPool.collect(scene);
  }

  // ------------------------------------------------------------ post-processing
  mark('post-processing');
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  gtao.overrideVisibility = function () {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => { cache.set(o, o.visible); if (o.isPoints || o.isLine || o.userData.noAO || o.isSky) o.visible = false; });
  };
  gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  gtao.blendIntensity = 0.85;
  // Ambient occlusion at half resolution: it is soft and denoised, so this
  // looks the same and costs a quarter of the pixels.
  const gtaoSetSize = gtao.setSize.bind(gtao);
  gtao.setSize = (w, h) => gtaoSetSize(Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2)));
  composer.addPass(gtao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.15, 0.45, 1.4);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  sky.sky.isSky = true;

  // Resolution: the full quality setting, scaled down only while the device
  // cannot keep up (frames over ~22 ms), and back up when it can.
  let resScale = 1;
  const basePixelRatio = () => Math.min(devicePixelRatio, quality === 'high' ? 2 : 1.25);
  // never below 0.7 of a CSS pixel; only reached on devices that cannot keep up
  function applyPixelRatio() { renderer.setPixelRatio(Math.max(0.7, basePixelRatio() * resScale)); }
  function applyQuality() {
    gtao.enabled = quality === 'high';
    const samples = quality === 'high' ? 4 : 2;
    for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== samples) { t.samples = samples; t.dispose(); }
    applyPixelRatio();
    sky.setShadowSize(quality === 'high' ? 4096 : 2048);
    resize();
    shadowsDirty();
    ui.quality.checked = quality === 'high';
  }

  // ------------------------------------------------------------ time of day
  // Opens at night, when the courtyard is lit for the party. A time the
  // viewer picks is remembered for their next visit.
  let hour = parseFloat(store.get('hour-v2')) || 22, booting = true;
  let envTimer = 0;
  function fmt(h) {
    const hh = Math.floor(h) % 24, mm = Math.round((h - Math.floor(h)) * 60 / 5) * 5;
    const m2 = mm === 60 ? 0 : mm, h2 = mm === 60 ? (hh + 1) % 24 : hh;
    const ap = h2 >= 12 ? 'pm' : 'am', h12 = ((h2 + 11) % 12) + 1;
    return `${h12}:${String(m2).padStart(2, '0')} ${ap}`;
  }
  function setHour(h, final = true) {
    hour = h;
    const { night } = sky.setHour(h);
    renderer.toneMappingExposure = 0.8 + night * 0.45;
    bloom.strength = 0.12 + night * 0.55;
    bloom.threshold = 1.4 - night * 0.75;
    bloom.radius = 0.4 + night * 0.15;
    ui.time.value = h;
    ui.timeLabel.textContent = fmt(h);
    document.querySelectorAll('[data-hour]').forEach(b => b.setAttribute('aria-pressed', Math.abs(+b.dataset.hour - h) < 0.01));
    const now = performance.now();
    if (final || now - envTimer > 150) { sky.updateEnvironment(); envTimer = now; }
    shadowsDirty();
    if (final && !booting) store.set('hour-v2', h.toFixed(2));
  }
  ui.time.addEventListener('input', () => setHour(parseFloat(ui.time.value), false));
  ui.time.addEventListener('change', () => setHour(parseFloat(ui.time.value), true));
  let hourAnim = null;
  document.querySelectorAll('[data-hour]').forEach(b => b.addEventListener('click', () => {
    hourAnim = { from: hour, to: +b.dataset.hour, t: 0 };
  }));

  // ------------------------------------------------------------ navigation
  const nav = new Navigator(camera, renderer.domElement, {
    onModeChange(mode) {
      document.body.dataset.mode = mode;
      ui.mode.setAttribute('aria-pressed', mode === 'walk');
      ui.fly.setAttribute('aria-pressed', mode === 'orbit');
      updateControls(); updateHint();
    },
    onLockChange() { updateHint(); },
    onTakeOver() { markView(null); },
  });
  nav.bindStick(ui.stick, ui.knob);
  const tour = nav.tour;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function updateControls() {
    const touring = nav.mode === 'tour';
    document.body.dataset.playing = String(touring && tour.playing);
    ui.play.setAttribute('aria-pressed', String(touring));
    ui.play.textContent = !touring ? 'Guided tour' : tour.playing ? 'Pause tour' : 'Play tour';
  }
  function updateHint() {
    let t;
    if (nav.mode === 'tour') {
      t = touch ? 'Tap an area to go there. Drag the scene to take over.' : 'Pick an area to go there. Drag or scroll the scene to take over.';
    } else if (nav.mode === 'walk') {
      t = touch ? 'Use the stick to walk. Drag anywhere else to look around.'
        : nav.locked ? 'W A S D or arrow keys to walk, Shift to go faster, mouse to look. Esc frees the mouse.'
          : 'Click the scene to look with the mouse, or drag to look. W A S D or arrow keys to walk.';
    } else {
      t = touch ? 'Drag to turn. Pinch to zoom. Two-finger drag to move.' : 'Drag to turn. Scroll to zoom. Right-drag to move.';
    }
    ui.hint.textContent = t;
  }
  // Area buttons: in the tour they jump to that area; in fly or walk mode they
  // fly the camera there and leave it in the viewer's hands.
  tour.onStop = (stop, i) => {
    ui.capStep.textContent = `${i + 1} of ${STOPS.length}`;
    ui.capTitle.textContent = stop.title;
    ui.capText.textContent = stop.caption;
    if (nav.mode === 'tour') markView(stop.id);
    ui.views.querySelector(`[data-view="${stop.id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    if (location.hash !== '#' + stop.id && nav.mode === 'tour') history.replaceState(null, '', '#' + stop.id);
  };
  STOPS.forEach((stop, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = stop.label; b.dataset.view = stop.id;
    b.addEventListener('click', () => {
      if (nav.mode === 'tour') { tour.goTo(i); }
      else {
        if (nav.mode === 'walk') nav.setMode('orbit');
        nav.goToPose(stop.pos[0], stop.target[0]);
        markView(stop.id);
      }
      history.replaceState(null, '', '#' + stop.id);
    });
    ui.views.appendChild(b);
  });
  function markView(key) { ui.views.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', b.dataset.view === key ? 'true' : 'false')); }
  nav.orbit.addEventListener('start', () => markView(null));
  ui.play.addEventListener('click', () => {
    if (nav.mode !== 'tour') { nav.setMode('tour'); tour.playing = true; tour.goTo(tour.index); }
    else tour.playing = !tour.playing;
    updateControls();
  });
  ui.fly.addEventListener('click', () => { nav.setMode('orbit'); markView(null); });
  ui.mode.addEventListener('click', () => {
    const m = nav.mode === 'walk' ? 'orbit' : 'walk';
    nav.setMode(m);
    if (m === 'walk' && !touch) nav.requestLock();
  });
  window.addEventListener('keydown', (e) => {
    if (nav.mode !== 'tour' || (e.target.closest && e.target.closest('input, select, textarea, button'))) return;
    if (e.code === 'ArrowRight') { tour.next(); e.preventDefault(); }
    else if (e.code === 'ArrowLeft') { tour.prev(); e.preventDefault(); }
    else if (e.code === 'Space') { tour.playing = !tour.playing; updateControls(); e.preventDefault(); }
  });
  // Start in the guided tour, at the area named in the link (#bar etc.).
  const startIndex = Math.max(0, STOPS.findIndex(s => s.id === location.hash.slice(1)));
  nav.setMode('tour');
  tour.playing = !reduceMotion;
  tour.goTo(startIndex, true);
  updateControls();
  window.addEventListener('hashchange', () => {
    const i = STOPS.findIndex(s => s.id === location.hash.slice(1));
    if (i < 0 || i === tour.index && nav.mode === 'tour') return;
    if (nav.mode !== 'tour') nav.setMode('tour');
    tour.goTo(i); updateControls();
  });

  ui.quality.addEventListener('change', () => { quality = ui.quality.checked ? 'high' : 'standard'; store.set('quality-v2', quality); applyQuality(); });
  ui.panelBtn.addEventListener('click', () => {
    const open = ui.panel.dataset.open !== 'true';
    ui.panel.dataset.open = open; ui.panelBtn.setAttribute('aria-expanded', open);
  });

  // ------------------------------------------------------------ resize / loop
  function resize() {
    const w = innerWidth, h = innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
  }
  window.addEventListener('resize', resize);
  await step('Finishing textures'); await texturesReady;
  // Compile every shader in parallel (KHR_parallel_shader_compile) before the
  // first frame, instead of one by one in the middle of it.
  await step('Preparing shaders');
  try {
    if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
    else renderer.compile(scene, camera);
  } catch { /* compiles on first draw instead */ }
  mark('first frame (shadows, environment)');
  applyQuality();
  setHour(hour, true);
  booting = false;
  updateHint();

  const clock = new THREE.Clock();
  const clampT = (v) => { v.x = THREE.MathUtils.clamp(v.x, -70, 70); v.z = THREE.MathUtils.clamp(v.z, -70, 70); v.y = THREE.MathUtils.clamp(v.y, -1, 30); };
  let first = true;
  // Idle: after a few seconds without input or camera movement, draw every
  // other frame (water and candles keep moving at 30 fps).
  let lastActive = performance.now(), skip = false;
  const wake = () => { lastActive = performance.now(); };
  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart']) window.addEventListener(ev, wake, { passive: true });
  const lastCam = new THREE.Matrix4();
  const frameTimes = []; let lastFrameAt = 0, calmWindows = 0, raises = 0;
  function adaptResolution(now) {
    if (lastFrameAt) frameTimes.push(now - lastFrameAt);
    lastFrameAt = now;
    if (frameTimes.length < 90) return;
    const sorted = [...frameTimes].sort((a, b) => a - b), med = sorted[45];
    frameTimes.length = 0;
    // Each change reallocates the render buffers (a brief hitch), so step down
    // when frames are clearly slow, and step back up only after a long calm
    // stretch, at most twice, so it never bounces back and forth.
    if (med > 24 && basePixelRatio() * resScale > 0.701) { resScale = Math.max(0.7 / basePixelRatio(), resScale - 0.15); calmWindows = 0; applyPixelRatio(); resize(); }
    else if (med < 10 && resScale < 1 && raises < 2) { if (++calmWindows >= 4) { resScale = Math.min(1, resScale + 0.15); calmWindows = 0; raises++; applyPixelRatio(); resize(); } }
    else calmWindows = 0;
  }
  // ?fps in the address shows the frame rate and render size, for tuning.
  const fpsEl = new URLSearchParams(location.search).has('fps') ? document.getElementById('fps') : null;
  if (fpsEl) fpsEl.hidden = false;
  let fpsFrames = 0, fpsSince = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    if (fpsEl && ++fpsFrames && now - fpsSince > 1000) {
      const b = renderer.getDrawingBufferSize(new THREE.Vector2());
      fpsEl.textContent = `${Math.round(fpsFrames * 1000 / (now - fpsSince))} fps · ${b.x}×${b.y} · ${quality} · ${lighting} lights`;
      fpsFrames = 0; fpsSince = now;
    }
    if (!camera.matrixWorld.equals(lastCam) || hourAnim || nav.mode === 'walk' && (nav.keys.size || nav.stick.x || nav.stick.y)) { lastCam.copy(camera.matrixWorld); wake(); }
    if (now - lastActive > 3000) { skip = !skip; if (skip) return; lastFrameAt = 0; } else adaptResolution(now);
    const dt = Math.min(clock.getDelta(), 0.1);
    U.time.value += dt;
    if (hourAnim) {
      hourAnim.t = Math.min(1, hourAnim.t + dt / 1.6);
      const e = hourAnim.t < 0.5 ? 2 * hourAnim.t ** 2 : 1 - (-2 * hourAnim.t + 2) ** 2 / 2;
      setHour(hourAnim.from + (hourAnim.to - hourAnim.from) * e, hourAnim.t >= 1);
      if (hourAnim.t >= 1) hourAnim = null;
    }
    for (const a of animators) a.fn(U.time.value);
    nav.update(dt);
    if (nav.mode === 'tour') ui.capProgress.style.width = (tour.phase === 'fly' ? 0 : (tour.progress || 0) * 100).toFixed(1) + '%';
    if (nav.mode === 'orbit') clampT(nav.orbit.target);
    if (camera.position.y < 0.25 && nav.mode === 'orbit') camera.position.y = 0.25;
    sky.update(camera);
    if (lightPool) lightPool.update(camera, dt);
    if (shadowFrames > 0) { renderer.shadowMap.needsUpdate = true; shadowFrames--; }
    composer.render(dt);
    if (first) {
      first = false;
      ui.loader.classList.add('done');
      setTimeout(() => { ui.loader.hidden = true; }, 700);
      mark('done'); timings.push(['total', Math.round(performance.now() - T0)]);
      window.__casaMonicaReady = true;
    }
  });
  window.__casaMonica = { scene, camera, renderer, composer, nav, tour, sky, setHour, applyDecor, STOPS, baked, get lighting() { return lighting; }, get lightPool() { return lightPool; } };
}

main().catch((e) => {
  console.error(e);
  ui.loaderText.textContent = 'The model failed to load: ' + e.message;
});
