// Draws a Match with three.js. Reads the engine's state and never changes it.
import { L, W } from './sim.js?v=14';
import { T, COLORS, geo, add, glow, solid, softDot, halo, skin } from './kit.js?v=14';
import { Stage } from './stage.js?v=14';
import { makePlayer } from './models.js?v=14';
import { setup, pose } from './anim.js?v=14';
import { Camera } from './camera.js?v=14';
export { COLORS };
const HX = L / 2, N = 420, TRAIL = 30, WIDTH = [0, .24, .66, .56, 1.05], ALPHA = [0, .4, .95, .9, .95];
const TC = [0xffffff, 0xffffff, 0xff2438, 0x39d353].map(c => new T.Color(c)), TEAM = COLORS.map(c => new T.Color(c)), Z = new T.Vector3(0, 0, 1), RAINBOW = [0xf52232, 0x00d8ff, 0x39d353, 0x175cff];
const colors = {}, col = c => c.isColor ? c : colors[c] ||= new T.Color(c);

// a cartoon puff: a few overlapping blobs, lighter on top
const cloud = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); for (const [col, d] of [['#bcc6d8', 0], ['#ffffff', -4]]) { x.fillStyle = col; for (const [a, b, r] of [[32, 36, 19], [19, 38, 12], [45, 39, 12], [27, 24, 12], [40, 27, 11]]) { x.beginPath(); x.arc(a, b + d, r + (d ? -2.5 : 0), 0, 7); x.fill(); } } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };

export class View {
  constructor(canvas, quality = 'auto') {
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.phone = matchMedia('(pointer: coarse)').matches; this.noShake = false;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = this.phone ? T.PCFShadowMap : T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping;
    const s = this.s = new T.Scene(); s.background = new T.Color(0x101d45); s.fog = new T.Fog(0x14224e, 70, 175);
    this.cam3 = new Camera(this.calm); this.cam = this.cam3.cam; this.stage = new Stage(s); if (this.phone) this.stage.sun.shadow.mapSize.set(1024, 1024);
    this.m = new T.Matrix4(); this.v = new T.Vector3(); this.e = new T.Vector3(); this.q = new T.Quaternion(); this.eu = new T.Euler(); this.roll = new T.Quaternion(); this.zero = new T.Matrix4().makeScale(0, 0, 0);
    this.cheer = 0; this.flash = 0; this.confetti = 0; this.auto = 1; this.slow = 0; this.good = 0; this.lift = 0; this.quality = quality;
    this.actors(); this.effects(); this.size(); this.warm();
  }
  // Compile everything up front, so the first item or explosion of a match doesn't cause a hitch.
  warm() { const hid = []; this.s.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } }); this.r.compile(this.s, this.cam); this.cam3.menu(0, this.cam.aspect); this.r.render(this.s, this.cam); for (const o of hid) o.visible = false; }
  size() {
    const w = innerWidth, h = innerHeight, top = Math.min(devicePixelRatio || 1, w < 900 ? 1.6 : 2), q = this.quality === 'high' ? 1 : this.quality === 'low' ? .6 : this.auto;
    this.r.setPixelRatio(Math.max(.6, top * q)); this.r.setSize(w, h, false); this.cam3.size(w / h);
  }
  // Watches real frame times. If the device can't hold 50 a second the picture gets a little softer, never slower.
  pace(ms) {
    if (this.quality !== 'auto' || ms > 200) return; this.avg = this.avg ? this.avg + (ms - this.avg) * .05 : ms; if (this.capped) { if (ms < 25) this.fast = (this.fast || 0) + 1; else this.fast = 0; if (this.fast < 60) return; this.capped = false; }
    this.slow = ms > 21 ? this.slow + 1 : Math.max(0, this.slow - .5); this.good = ms < 18 ? this.good + 1 : 0;
    if (this.slow > 40) {
      // A phone saving battery holds everything at 30 a second. Softening the picture can't help that, so put it back.
      if (this.auto <= .75 && Math.abs(this.avg - 33.3) < 1.6 && Math.abs(this.was - this.avg) < 1.6) { this.capped = true; this.auto = 1; this.slow = 0; this.fast = 0; this.lite(false); this.size(); return; }
      this.was = this.avg; this.slow = 0; this.good = 0;
      if (this.auto > .5) { this.auto = Math.max(.5, this.auto - .15); this.size(); } else if (!this.light) this.lite(true); // still struggling: shadows go too, the round ones under the feet stay
    }
    if (this.good > 900 && this.lift < 2 && (this.auto < 1 || this.light)) { if (this.light) this.lite(false); else this.auto = Math.min(1, this.auto + .15); this.good = 0; this.lift++; this.size(); }
  }
  lite(v) { if (this.light === v) return; this.light = v; this.stage.sun.castShadow = !v; }
  actors() {
    const s = this.s; this.act = [];
    for (let i = 0; i < 10; i++) { const a = makePlayer(i); a.tilt = new T.Group(); a.tilt.rotation.order = 'YXZ'; a.root = new T.Group(); a.tilt.add(a.g); a.root.add(a.tilt); setup(a, i); s.add(a.root); this.act.push(a); }
    const inst = (g, m, n) => { const o = new T.InstancedMesh(g, m, n); o.frustumCulled = false; s.add(o); return o; };
    this.blobs = inst(new T.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: softDot, color: 0x05070f, transparent: true, opacity: .55, depthWrite: false }), 11);
    this.stars = inst(new T.OctahedronGeometry(.13), new T.MeshBasicMaterial({ color: 0x00d8ff }), 40);
    this.ices = inst(new T.IcosahedronGeometry(1, 0), new T.MeshPhongMaterial({ color: 0x9fe6ff, transparent: true, opacity: .5, shininess: 90, specular: 0xffffff, flatShading: true, depthWrite: false }), 10);
    const b = this.ball = new T.Group(); add(b, 's', 0xffffff, 0, 0, 0, .36); const g = (1 + 5 ** .5) / 2; for (const [x, y, z] of [[0, 1, g], [0, 1, -g], [0, -1, g], [0, -1, -g], [1, g, 0], [1, -g, 0], [-1, g, 0], [-1, -g, 0], [g, 0, 1], [g, 0, -1], [-g, 0, 1], [-g, 0, -1]]) { const n = Math.hypot(x, y, z); add(b, 's', 0x22262f, x / n * .27, y / n * .27, z / n * .27, .115); } solid(b); s.add(b);
  }
  effects() {
    const s = this.s, ring = (a, b, c) => { const m = new T.Mesh(new T.RingGeometry(a, b, 36), new T.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; s.add(m); return m; };
    this.rings = COLORS.map(c => ring(.75, .95, c)); this.catchRing = ring(.92, 1, 0xffffff); this.spotRing = ring(.3, .42, 0xffffff);
    this.arrows = COLORS.map(c => { const m = new T.Mesh(new T.ConeGeometry(.22, .34, 4), new T.MeshBasicMaterial({ color: c })); m.rotation.x = Math.PI; s.add(m); return m; });
    this.waves = [0, 1, 2, 3, 4, 5, 6, 7].map(() => { const m = ring(.86, 1, 0xffffff); m.visible = false; m.life = 0; return m; });
    this.charges = [0, 1, 2].map(() => ring(.8, 1, 0xff5a5a)); this.chGlow = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: softDot, color: 0xff2440, transparent: true, depthWrite: false })); s.add(this.chGlow); this.heat = 0;
    const G = new T.BufferGeometry(), ix = []; G.setAttribute('position', new T.BufferAttribute(new Float32Array(TRAIL * 9), 3)); G.setAttribute('color', new T.BufferAttribute(new Float32Array(TRAIL * 12), 4)); for (let i = 0; i < TRAIL - 1; i++) for (const k of [0, 1]) ix.push(i * 3 + k, i * 3 + k + 1, i * 3 + k + 3, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3); G.setIndex(ix);
    this.ribbon = new T.Mesh(G, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide })); this.ribbon.frustumCulled = false; s.add(this.ribbon); this.hist = Array.from({ length: TRAIL }, () => new Float32Array(4));
    this.ballGlow = halo(0, 0, 0, 3, 0xffffff, .8); this.aura = halo(0, 0, 0, 6, 0xffffff, .6); s.add(this.ballGlow, this.aura);
    this.bolt = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(360), 3)), new T.LineBasicMaterial({ color: 0xe6fbff })); this.bolt.frustumCulled = false; s.add(this.bolt);
    this.pool = new T.InstancedMesh(new T.BoxGeometry(1.15, .7, .1), new T.MeshBasicMaterial(), N); this.pool.frustumCulled = false; this.pool.count = 0; this.pool.setColorAt(0, col(0xffffff)); s.add(this.pool); this.parts = []; this.free = Array.from({ length: N }, () => ({}));
    this.puffs = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: cloud(), transparent: true, opacity: .72, depthWrite: false }), 110); this.puffs.frustumCulled = false; this.puffs.count = 0; this.puffs.setColorAt(0, col(0xffffff)); s.add(this.puffs);
    this.props = {}; for (const [k, n] of Object.entries({ lid: 3, puddle: 9, alarm: 3, slush: 3, sweeper: 2 })) this.props[k] = Array.from({ length: n }, () => { const g = this.propMesh(k); g.visible = false; s.add(g); return g; });
    this.magnet = add(new T.Group(), 't', 0xf52232, 0, 0, 0, .5); this.magnet.material = new T.MeshBasicMaterial({ color: 0xf52232, transparent: true, opacity: .5, depthWrite: false }); this.magnet.rotation.x = Math.PI / 2; this.magnet.visible = false; this.magnet.castShadow = false; s.add(this.magnet);
  }
  propMesh(k) {
    const g = new T.Group();
    if (k === 'lid') { add(g, 'c', 0xb9c2c9, 0, .5, 0, .75, .1, .75); add(g, 'c', 0x93a0a9, 0, .56, 0, .52, .06, .52); add(g, 'c', 0x7d8890, 0, .47, 0, .79, .05, .79); add(g, 's', 0x4a555c, 0, .64, 0, .2, .1, .1); }
    if (k === 'puddle') { const m = new T.Mesh(geo.c, new T.MeshBasicMaterial({ color: 0x9fe0ea, transparent: true, opacity: .6, depthWrite: false })); m.scale.set(1.15, .03, 1.15); m.position.y = .04; g.add(m); add(g, 'b', 0xf52232, .12, .45, 0, .06, .9, .5, [0, 0, .22]); add(g, 'b', 0xf52232, -.12, .45, 0, .06, .9, .5, [0, 0, -.22]); add(g, 'b', 0x14171f, .19, .5, 0, .05, .3, .1, [0, 0, .22]); }
    if (k === 'alarm') { add(g, 'c', 0xf52232, 0, .6, 0, .5, .3, .5, [Math.PI / 2, 0, 0]); add(g, 'c', 0xffffff, 0, .6, 0, .4, .34, .4, [Math.PI / 2, 0, 0]); add(g, 'b', 0x14171f, 0, .7, .18, .05, .26, .03); add(g, 'b', 0x14171f, .08, .6, .18, .2, .05, .03); for (const a of [-1, 1]) { add(g, 's', 0xd7dce6, a * .32, 1.1, 0, .2); add(g, 'c', 0x14171f, a * .28, .12, 0, .06, .26, .06, [0, 0, a * .5]); } }
    if (k === 'slush') { add(g, 'c', 0xffffff, 0, .75, 0, .3, .55, .3); add(g, 'c', 0xf52232, 0, .75, 0, .31, .16, .31); add(g, 's', 0x6fd3f2, 0, 1.08, 0, .32, .28, .32); add(g, 'c', 0x39d353, .1, 1.4, 0, .04, .5, .04, [0, 0, -.25]); }
    if (k === 'sweeper') { add(g, 'c', 0x39d353, 0, .42, 0, .85, .42, .85); add(g, 'c', 0x14171f, 0, .18, 0, .9, .16, .9); add(g, 's', 0x00d8ff, .2, .66, 0, .42, .3, .5); for (const a of [-1, 1]) { add(g, 's', 0xffffff, .72, .5, a * .28, .15); add(g, 's', 0x111318, .85, .5, a * .28, .07); add(g, 'b', 0x14171f, .74, .67, a * .28, .2, .06, .26, [a * .35, 0, 0]); for (let i = 0; i < 4; i++) add(g, 'b', 0x237a37, .7 + Math.cos(i * 1.57) * .28, .08, a * .6 + Math.sin(i * 1.57) * .28, .3, .06, .1, [0, -i * 1.57, 0]); } add(g, 's', 0xf52232, -.35, .76, 0, .14); }
    solid(g); return g;
  }
  put(x, y, z, vx, vy, vz, t, c, s, slow) { const p = this.free.pop(); if (!p) return; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.t = t; p.c = col(c); p.s = s; p.slow = slow; p.puff = 0; this.parts.push(p); }
  // dust: swells, drifts and shrinks away
  dust(x, z, n = 1, sp = 2, size = .7, c = this.stage.name === 'rain' ? 0xb9cde6 : 0xdfe5f0) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, l = this.parts.length; this.put(x + Math.cos(a) * .2, .25 + Math.random() * .25, z + Math.sin(a) * .2, Math.cos(a) * sp * Math.random(), 0, Math.sin(a) * sp * Math.random(), .4 + Math.random() * .3, c, size * (.7 + Math.random() * .6), .7); const p = this.parts[l]; if (p) { p.puff = p.t; p.r = Math.random() * 7; } } }
  burst(x, y, z, c, n, sp, up = 5, size = .16) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = sp * (.3 + Math.random()); this.put(x, y, z, Math.cos(a) * v, up * Math.random() + 1, Math.sin(a) * v, .4 + Math.random() * .6, Array.isArray(c) ? c[i % c.length] : c, size * (.6 + Math.random())); } }
  wave(x, z, c, size, y = .07, wait = 0) { const w = this.waves.reduce((a, b) => a.life < b.life ? a : b); w.life = 1 + wait; w.size = size; w.position.set(x, y, z); w.material.color.set(c); w.visible = true; }
  jolt(v) { if (!this.calm && !this.noShake) this.cam3.shake = Math.max(this.cam3.shake, v); }
  cut() { this.cam3.snap = true; this.hist.forEach(h => { h[3] = 0; }); for (const a of this.act) a.face = null; }
  clear() { this.cut(); while (this.parts.length) this.free.push(this.parts.pop()); this.pool.count = 0; for (const w of this.waves) { w.life = 0; w.visible = false; } this.confetti = this.cheer = this.flash = 0; }
  onEvent(e, M) {
    const p = e.p, b = M.ball, t = e.type;
    if (t === 'bighit') { const f = (e.F || 15) / 16; this.burst(e.v.x, 1.2, e.v.z, [0xffffff, 0x00d8ff], 14 * f | 0, 7 * f); this.wave(e.v.x, e.v.z, 0xffffff, 2.6 * f); this.jolt(.32 * f); }
    if (t === 'shot' && e.trick) this.burst(p.x, .2, p.z, 0xb8c0d0, 10, 4, 2);
    if (t === 'tackle') { this.burst(e.v.x, .3, e.v.z, 0xb8c0d0, 10, 5, 3); this.jolt(.15); }
    if (t === 'zap') { this.burst(p.x, 1, p.z, [0xf52232, 0x00d8ff, 0xffffff], 26, 8, 8); this.jolt(.4); this.flash = 1; }
    if (t === 'shot') { this.burst(b.x, .5, b.z, e.perfect ? 0x7dee90 : 0xffffff, 6 + e.power * 14, 5);
      if (e.hold > .3) { const h = e.hold; this.wave(p.x, p.z, 0xff2f45, 2.2 + 2 * h); this.wave(p.x, p.z, 0xffc2c8, 1.2 + 1.2 * h, .08, .12); this.burst(p.x, .15, p.z, [0x4a4550, 0x6c6470, 0x35313c], 8 + 12 * h | 0, 5, 6, .2); this.jolt(.14 + .2 * h); } // the held shot breaks the floor up
      else if (e.power > .7) { this.jolt(.2); this.wave(b.x, b.z, e.perfect ? 0x39d353 : 0xffffff, 2.2); } }
    if (t === 'pass' && e.perfect) this.wave(p.x, p.z, 0x39d353, 2.4);
    if (t === 'jump') this.dust(p.x, p.z, 5, 4);
    if (t === 'bighit' || t === 'tackle') this.dust(e.v.x, e.v.z, 6, 5, .9);
    if (t === 'dive') this.dust(p.x, p.z, 4, 3);
    if (t === 'pounce') this.dust(p.x, p.z, 6, 4, .9);
    if (t === 'stun') { this.burst(p.x, 2.4, p.z, [0xffffff, 0x00d8ff], 14, 5, 4); this.jolt(.25); }
    if (t === 'save') this.dust(p.x, p.z, 4, 4);
    if (t === 'land') this.dust(p.x, p.z, 5, 3.5);
    if (t === 'leap') { this.burst(p.x, .1, p.z, [0xffffff, COLORS[p.team]], 18, 6, 3); this.wave(p.x, p.z, COLORS[p.team], 4); }
    if (t === 'super') { this.burst(b.x, 1.6, b.z, [0xffffff, COLORS[p.team]], 60, 12, 9, .22); this.wave(p.x, p.z, 0xffffff, 6); this.jolt(.7); }
    if (t === 'save') { const c = e.style === 'hold' ? 0xffffff : 0xff5a50; for (let i = 0; i < 3; i++) this.wave(b.x, b.z, c, 1 + i * .75, Math.max(.3, b.y), i * .16); this.wave(b.x, b.z, c, 2.4); } // rings in the air where he gets to it
    if (t === 'save' || t === 'swat' || t === 'beaten' || t === 'blown') { this.burst(b.x, b.y, b.z, 0xffffff, 14, 6); this.jolt(t === 'blown' ? .6 : .2); }
    if (t === 'boom') { this.burst(e.x, .8, e.z, [0xf52232, 0x00d8ff, 0xffffff], 60, 13, 9, .28); this.wave(e.x, e.z, 0x00d8ff, 5.5); this.jolt(.6); }
    if (t === 'freeze' || t === 'shatter' || t === 'splash') { const q = p || e; this.burst(q.x, 1, q.z, [0x9fe6ff, 0xffffff, 0x6fd3f2], t === 'shatter' ? 34 : 18, 7, 6, .2); if (t === 'shatter') this.jolt(.3); }
    if (t === 'goal') { this.burst(b.x, 2, b.z, [COLORS[e.team], 0xffffff, 0x00d8ff], 120, 14, 14, .24); this.confetti = 2.2; this.confC = [COLORS[e.team], 0xffffff, 0x00d8ff]; this.cheer = 1; this.jolt(.5); }
    if (t === 'post') { this.burst(e.x, 1.2, e.z, [0xffffff, 0x00d8ff], 8 + e.v, 6, 5); this.jolt(Math.min(.45, e.v * .016)); this.rattle = Math.min(1, e.v / 24); this.rattleX = Math.sign(e.x); }
    if (t === 'trade') { this.burst((p.x + e.v.x) / 2, 1.2, (p.z + e.v.z) / 2, [0xffffff, 0x00d8ff, 0xf52232], 18, 8); this.wave((p.x + e.v.x) / 2, (p.z + e.v.z) / 2, 0x00d8ff, 3); this.jolt(.3); }
    if (t === 'poke' || t === 'thud') this.burst(b.x, .3, b.z, 0xb8c0d0, 6, 4, 2);
    if (t === 'bump') this.burst((p.x + e.v.x) / 2, 1, (p.z + e.v.z) / 2, 0xffffff, 4, 3, 2);
    if (t === 'slip') this.burst(p.x, .2, p.z, 0x9fe0ea, 12, 5);
    if (t === 'bounce') this.wave(b.x, b.z, 0xb8c0d0, .8);
    if (t === 'kickoff') { this.hist.forEach(h => { h[3] = 0; }); }
  }
  // menu hides match markers. shot is null for play, or 'intro', 'replay', 'lineup'.
  render(M, dt, menu, now = performance.now() / 1000, shot = null) {
    this.shot = shot; const t = now, b = M.ball, wdt = M.cine > 0 ? 0 : dt * M.timeScale, m = this.m, eu = this.eu, q = this.q, v = this.v;
    let ns = 0, ni = 0; const sparkle = !this.calm;
    for (const p of M.players) {
      const a = this.act[p.id], sp = Math.hypot(p.vx, p.vz); pose(a, p, M, wdt, t, this.calm);
      const k = Math.max(.35, 1 - a.air * .3) * (p.keeper ? 1.3 : 1); this.blobs.setMatrixAt(p.id, m.makeScale(k, 1, k).setPosition(p.x, .03, p.z));
      if (wdt > 0) {
        if (p.state === 'slide' || (p.turbo && sp > 11 && p.state === 'run')) { if (Math.random() < wdt * (p.state === 'slide' ? 30 : 7)) this.dust(p.x - p.vx * .05, p.z - p.vz * .05, 1, 1.2, p.state === 'slide' ? .85 : .48); }
        if (p.state === 'shock') { if (Math.random() < .35) this.burst(p.x, .6 + Math.random() * 1.4, p.z, [0xf52232, 0x00d8ff, 0xffffff], 2, 4, 4, .12); this.flash = Math.max(this.flash, .7); }
        if (p.star > 0 && sparkle && Math.random() < wdt * 40) this.put(p.x + (Math.random() - .5) * 1.2, .3 + Math.random() * 1.8, p.z + (Math.random() - .5) * 1.2, 0, 1.5, 0, .5, RAINBOW[Math.random() * 4 | 0], .17, 1.5);
        if (p.buff > 0 && Math.random() < wdt * 26) this.put(p.x - p.vx * .06, 1 + Math.random(), p.z - p.vz * .06, 0, 1.2, 0, .45, 0xffffff, .14, 1);
        if (p.state === 'wind' && sparkle && Math.random() < wdt * 70) { const r = Math.random() * 7; this.put(p.x + Math.cos(r) * 2.2, .1 + Math.random(), p.z + Math.sin(r) * 2.2, -Math.cos(r) * 4, 1.5, -Math.sin(r) * 4, .5, Math.random() < .5 ? 0xffffff : COLORS[p.team], .13, 1.5); }
      }
      if (p.state === 'down' && a.t0 > .3 || p.state === 'shock' || p.state === 'daze' || p.state === 'blown' && a.t0 > .4) for (let i = 0; i < 4; i++) { const r = t * 5 + i * 1.57, h = p.keeper ? 2.9 : p.state === 'down' ? 1.05 : 2.3; this.stars.setMatrixAt(ns++, m.makeRotationY(r * 2).setPosition(p.x + Math.cos(r) * .6, h + Math.sin(r * 2) * .08, p.z + Math.sin(r) * .6)); }
      if (p.state === 'ice') { const j = p.T < .6 ? Math.sin(t * 70) * .04 : 0; this.ices.setMatrixAt(ni++, m.compose(v.set(p.x + j, 1, p.z), q.setFromEuler(eu.set(.3, p.id, .2)), this.e.set(1.05, 1.35, 1.05))); }
    }
    this.blobs.setMatrixAt(10, m.makeScale(.42, 1, .42).setPosition(b.x, .032, b.z)); this.blobs.instanceMatrix.needsUpdate = true; this.stars.count = ns; if (ns) this.stars.instanceMatrix.needsUpdate = true; this.ices.count = ni; if (ni) this.ices.instanceMatrix.needsUpdate = true;
    // the ball rolls the way it travels
    this.ball.position.set(b.x, b.y, b.z); const bv = Math.hypot(b.vx, b.vz); if (bv > .1 && wdt > 0) { q.setFromAxisAngle(v.set(b.vz / bv, 0, -b.vx / bv), bv * wdt * 1.6); this.ball.quaternion.premultiply(q); if (b.spin) { q.setFromAxisAngle(v.set(0, 1, 0), -b.spin * wdt * 14); this.ball.quaternion.premultiply(q); } }
    this.trail(b, wdt); this.lightning(M);
    this.stage.nets.forEach((n, i) => { const d = i ? 1 : -1, hit = Math.sign(b.x) === d && Math.abs(b.x) > HX ? 1 : 0; n.sag = (n.sag || 0) + (hit * .55 - (n.sag || 0)) * Math.min(1, dt * 9); n.scale.x = 1 + n.sag * (1 + Math.sin(t * 22) * .18 * hit) + (this.rattle && this.rattleX === d ? Math.sin(t * 70) * .05 * this.rattle : 0); }); if (this.rattle) this.rattle = this.rattle < .02 ? 0 : this.rattle * Math.exp(-dt * 5);
    this.markers(M, menu, t); this.items(M, wdt, t);
    const mt = M.meter, au = mt && mt.p; this.aura.visible = !!au; if (au) { const s = 3 + Math.min(1, mt.t) * 2.4 + Math.sin(t * 30) * .3; this.aura.position.set(b.x, b.y + .1, b.z); this.aura.scale.setScalar(s); this.aura.material.color.copy(TEAM[au.team]).lerp(TC[0], .35); }
    this.dim = (this.dim || 0) + ((mt || b.shot?.super && M.phase === 'play' ? 1 : 0) - (this.dim || 0)) * Math.min(1, dt * 6); this.stage.dim(this.dim);
    this.particles(wdt, dt, b); this.flash = Math.max(0, this.flash - dt * 3); this.cheer = Math.max(0, this.cheer - dt * .3);
    for (const w of this.waves) if (w.visible) { w.life -= dt * 2.6; if (w.life <= 0) { w.visible = false; continue; } const u = Math.max(0, 1 - w.life); w.scale.setScalar(.3 + w.size * (1 - (1 - u) ** 3)); w.material.opacity = w.life > 1 ? 0 : w.life * .9; }
    this.stage.tick(t, dt, this.calm ? 0 : this.cheer, this.flash); if (menu) this.cam3.menu(t, this.cam.aspect); else this.cam3.update(M, dt, t, shot); this.stage.follow(this.cam3.look.x); this.r.render(this.s, this.cam);
  }
  // Puts a page element over a spot on the court.
  spot(x, z, el) { const v = this.v.set(x, 0, z).project(this.cam), w = innerWidth, h = innerHeight; el.style.transform = `translate(${Math.max(80, Math.min(w - 80, (v.x + 1) / 2 * w))}px,${Math.max(90, Math.min(h - 70, (1 - v.y) / 2 * h))}px) translate(-50%,-34%)`; }
  trail(b, wdt) {
    const H = this.hist; if (wdt > 0) { const h = H.pop(); h[0] = b.x; h[1] = b.y; h[2] = b.z; h[3] = b.owner ? 0 : b.pass && b.pass.perfect ? 3 : b.trail; H.unshift(h); }
    const lvl = b.owner ? 0 : b.pass && b.pass.perfect ? 3 : b.trail; if (lvl === 4 && b.shot) this.superBy = b.shot.team; const live = H.some(h => h[3]); this.ribbon.visible = live; this.ballGlow.visible = lvl > 1; if (!live) return; // the streak hangs in the air a moment after the ball has gone
    const tint = l => l === 4 ? TEAM[this.superBy || 0] : TC[l] || TC[1], P = this.ribbon.geometry.attributes.position, C = this.ribbon.geometry.attributes.color, side = this.v, eye = this.e;
    for (let i = 0; i < TRAIL; i++) {
      const h = H[i], g = H[Math.min(i + 1, TRAIL - 1)], f = 1 - i / (TRAIL - 1), at = h[3] || 1, tc = tint(at), core = at === 2 ? .8 : .45, on = h[3] && i < TRAIL - 1 && Math.hypot(h[0] - g[0], h[2] - g[2]) < 4.5; side.set(h[0] - g[0], h[1] - g[1], h[2] - g[2]); eye.set(h[0], h[1], h[2]).sub(this.cam.position); side.cross(eye); if (side.lengthSq() < 1e-6) side.set(0, 1, 0); side.setLength(WIDTH[at] * f);
      for (let k = -1; k < 2; k++) { const j = i * 3 + k + 1, mid = k === 0, w = mid ? core : 0; P.setXYZ(j, h[0] + side.x * k, h[1] + side.y * k, h[2] + side.z * k); C.setXYZW(j, tc.r + (1 - tc.r) * w * f, tc.g + (1 - tc.g) * w * f, tc.b + (1 - tc.b) * w * f, on && mid ? f * ALPHA[at] : 0); }
    }
    P.needsUpdate = C.needsUpdate = true; this.ballGlow.position.copy(this.ball.position); this.ballGlow.material.color.copy(tint(lvl)); this.ballGlow.scale.setScalar(lvl === 4 ? 5 : 2.6);
  }
  // sparks between the rail and anyone it is holding
  lightning(M) {
    const bp = this.bolt.geometry.attributes.position; let n = 0;
    for (const p of M.players) if (p.state === 'shock') for (let j = 0; j < 3; j++) { let x = p.x + p.wallN[0] * .9 + p.wallN[1] * (j - 1) * 1.3, y = .95 + (j % 2) * .7, z = p.z + p.wallN[1] * .9 + p.wallN[0] * (j - 1) * 1.3; for (let k = 1; k <= 6 && n < 118; k++) { const f = k / 6, x2 = x + (p.x - x) * f + (Math.random() - .5) * .4, y2 = y + (1.1 - y) * f + (Math.random() - .5) * .5, z2 = z + (p.z - z) * f + (Math.random() - .5) * .4; bp.setXYZ(n++, x, y, z); bp.setXYZ(n++, x2, y2, z2); x = x2; y = y2; z = z2; } }
    this.bolt.visible = n > 0; if (n) { this.bolt.geometry.setDrawRange(0, n); bp.needsUpdate = true; }
  }
  markers(M, menu, t) {
    const b = M.ball, ps = b.pass;
    for (let tm = 0; tm < 2; tm++) { const kp = M.players[tm * 5 + 4], p = b.owner === kp ? kp : M.players[M.active[tm]], on = !menu && !this.shot && M.humans[tm] && !(M.cine > 0 && M.meter); this.rings[tm].visible = this.arrows[tm].visible = on; this.rings[tm].position.set(p.x, .05, p.z); this.rings[tm].scale.setScalar(p.keeper ? 1.3 : 1); this.arrows[tm].position.set(p.x, (p.keeper ? 3.3 : 2.85) + (p.captain ? .55 : 0) + Math.sin(t * 5) * .08 + this.act[p.id].air, p.z);
      if (on) { const a = this.arrows[tm].position; a.project(this.cam); if (a.z > 1) { a.x *= -1; a.y = -9; a.z = .9; } a.x = Math.max(-.95, Math.min(.95, a.x)); a.y = Math.max(this.cam3.upright ? -.3 : -.92, Math.min(.86, a.y)); a.unproject(this.cam); } } // stays on the edge of the screen, pointing out where you are
    const show = ps && !b.owner && M.humans[ps.to.team] && !menu; this.catchRing.visible = !!show;
    if (show) { const eta = Math.hypot(ps.to.x - b.x, ps.to.z - b.z) / (Math.hypot(b.vx, b.vz) + .1); this.catchRing.position.set(ps.to.x, .06, ps.to.z); this.catchRing.scale.setScalar(1 + Math.min(3, eta * 4.5)); this.catchRing.material.color.set(ps.to.want === 'shoot' ? 0x00d8ff : eta < .28 ? 0x39d353 : 0xffffff); }
    this.spotRing.visible = !b.owner && b.y > 1.2; if (this.spotRing.visible) { const T1 = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 40 * Math.max(0, b.y - .35)))) / 20; this.spotRing.position.set(b.x + b.vx * T1, .06, b.z + b.vz * T1); }
    // Holding a shot: red rings beat outwards from the ball, wider and hotter the longer it's held.
    let c = null; if (!menu) for (const p of M.players) if (p.charge > .12 && b.owner === p) c = p; this.chGlow.visible = !!c; this.charges.forEach(r => { r.visible = !!c; });
    if (c) { const v = Math.min(1, c.charge), hot = c.captain && c.charge > .95; this.charges.forEach((r, i) => { const u = (t * (1.6 + v) + i / 3) % 1; r.position.set(b.x, .06 + i * .004, b.z); r.scale.setScalar((.35 + u * 1.25) * (.55 + .75 * v)); r.material.opacity = Math.min(1, (1 - u) * (.8 + .9 * v)); r.material.color.set(hot ? 0x00d8ff : v < .3 ? 0xffffff : 0xffb3bd); }); this.chGlow.position.set(b.x, .05, b.z); this.chGlow.scale.setScalar(1.5 + 2.6 * v); this.chGlow.material.opacity = .4 + .6 * v; }
  }
  items(M, wdt, t) {
    for (const k in this.props) { const L = this.props[k]; let n = 0; for (const q of M.props) if (q.kind === k && n < L.length) { const g = L[n++]; g.visible = true; g.position.set(q.x, k === 'alarm' ? Math.abs(Math.sin(q.T * 9)) * .6 : 0, q.z);
      if (k === 'sweeper') { g.rotation.y = -Math.atan2(q.vz, q.vx); g.position.y = Math.abs(Math.sin(t * 24)) * .05; if (wdt > 0 && Math.random() < wdt * 30) this.put(q.x, .1, q.z, (Math.random() - .5) * 5, 2, (Math.random() - .5) * 5, .4, 0xb8c0d0, .15); } else if (k === 'alarm') g.scale.setScalar(1 + Math.max(0, .5 - q.T) * .6 * Math.abs(Math.sin(t * 30))); else if (k !== 'puddle') g.rotation.y += wdt * 12; } for (; n < L.length; n++) L[n].visible = false; }
    const g = M.magnet; this.magnet.visible = !!g; if (g) { this.magnet.position.set(g.p.x, 1, g.p.z); this.magnet.scale.setScalar(1 + (1 - (t * 1.8) % 1) * 3.2); this.magnet.material.opacity = (t * 1.8) % 1 * .6; }
  }
  particles(wdt, dt, b) {
    if (this.confetti > 0 && !this.calm) { this.confetti -= dt; const s = Math.sign(b.x) || 1; for (let i = 0; i < 2; i++) this.put(s * (20 + Math.random() * 20), 9 + Math.random() * 3, (Math.random() - .5) * 24, Math.random() - .5, 0, Math.random() - .5, 2.4, this.confC[i + (Math.random() * 2 | 0)], .17, -3.2); }
    const A = this.parts, m = this.m, pool = this.pool; let n = 0, sn = 0, pn = 0;
    for (let i = 0; i < A.length; i++) { const p = A[i]; if ((p.t -= wdt) <= 0) { this.free.push(p); continue; } if (p.slow) p.vy = p.slow; else p.vy -= 18 * wdt; p.x += p.vx * wdt; p.y = Math.max(.08, p.y + p.vy * wdt); p.z += p.vz * wdt; if (p.puff) { if (pn < 110) { const u = 1 - p.t / p.puff, k = p.s * (.55 + .9 * Math.min(1, u * 2.4)) * Math.min(1, (1 - u) * 2.6); this.puffs.setMatrixAt(pn, m.compose(this.v.set(p.x, p.y + k * .2, p.z), this.q.copy(this.cam.quaternion).multiply(this.roll.setFromAxisAngle(Z, Math.sin(p.r) * .5)), this.e.set(k, k, k))); this.puffs.setColorAt(pn++, p.c); } A[n++] = p; continue; } const s = p.s * Math.min(1, p.t * 3); m.compose(this.v.set(p.x, p.y, p.z), this.q.setFromAxisAngle(this.e.set(Math.sin(p.s * 400), .5, Math.cos(p.s * 900)).normalize(), p.t * 9 + p.s * 50), this.e.set(s, s, s)); pool.setMatrixAt(sn, m); pool.setColorAt(sn++, p.c); A[n++] = p; }
    A.length = n; this.puffs.count = pn; if (pn) { this.puffs.instanceMatrix.needsUpdate = true; this.puffs.instanceColor.needsUpdate = true; } pool.count = sn; if (sn) { pool.instanceMatrix.needsUpdate = true; pool.instanceColor.needsUpdate = true; }
  }
}
