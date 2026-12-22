// The rooftop: court, rail, goals, skyline, crowd and weather. Everything that never moves is merged into a few meshes.
import { L, W, GOAL_W, GOAL_H, CORNER, NET } from './sim.js?v=13';
import { T, COLORS, geo, add, glow, mat, toon, paint, gather, pivot, softDot, halo } from './kit.js?v=13';
const HX = L / 2, HZ = W / 2;
export const THEMES = {
  dusk: { sky: ['#0b1c2c', '#17384a', '#3f6473', '#c98a62', '#f0b06a', '#6b5a52'], fog: 0x4a6270, hemi: [0xbfe3f2, 0x7a4a3a, 1.7], sun: [0xffd9a8, 2.6, -16, 34, 20], court: 0xffffff, city: 0xffffff, moon: 1, stars: .6, rain: 0 },
  rain: { sky: ['#070d18', '#0d1a2c', '#1b2e44', '#31485e', '#3d5268', '#222b38'], fog: 0x22344a, hemi: [0xc2d6ee, 0x4a4250, 1.7], sun: [0xd3e2ff, 1.9, 14, 34, 18], court: 0x9aa9c8, city: 0x8ea6cc, moon: 0, stars: 0, rain: 1 },
  dawn: { sky: ['#5c86a8', '#8fb0bd', '#d8b8a4', '#f4b183', '#ffd9a0', '#a58673'], fog: 0xd9b7a0, hemi: [0xffeedd, 0x9a6a58, 2], sun: [0xffe2b8, 3, 20, 26, 22], court: 0xfff0e2, city: 0xffd9c4, moon: 0, stars: 0, rain: 0 },
};
function court() {
  const CW = 2560, CH = Math.round(CW * W / L), c = document.createElement('canvas'); c.width = CW; c.height = CH; const x = c.getContext('2d'), s = CW / L, X = v => (v + HX) * s, Z = v => (v + HZ) * s, BOX = 13.8, BZ = 7, R = 5;
  x.fillStyle = '#b05a44'; x.fillRect(0, 0, CW, CH);
  for (let i = 0; i < 16; i++) if (i % 2) { x.fillStyle = 'rgba(70,15,10,.13)'; x.fillRect(i * 5 * s, 0, 5 * s, CH); }
  for (let i = 0; i < 6500; i++) { x.fillStyle = `rgba(${i % 2 ? '255,220,180' : '40,10,5'},.05)`; x.fillRect(Math.random() * CW, Math.random() * CH, 3 + Math.random() * 14, 2); }
  // painted penalty areas and centre spot
  for (const d of [-1, 1]) { x.fillStyle = d < 0 ? 'rgba(242,160,40,.2)' : 'rgba(60,130,190,.26)'; x.fillRect(X(d < 0 ? -HX : HX - BOX), Z(-BZ), BOX * s, BZ * 2 * s); x.beginPath(); x.arc(X(d * (HX - BOX)), Z(0), 4, 0, 7); x.fill(); } x.fillStyle = 'rgba(60,14,10,.16)'; x.beginPath(); x.arc(X(0), Z(0), R * s, 0, 7); x.fill();
  for (let i = 0; i < 26000; i++) { x.fillStyle = `rgba(${i % 3 ? '40,12,8' : '255,226,196'},${.05 + Math.random() * .07})`; x.fillRect(Math.random() * CW, Math.random() * CH, 1.6, 1.6); } // grit in the surface
  for (const d of [-1, 1]) { x.fillStyle = d < 0 ? 'rgba(242,170,50,.16)' : 'rgba(80,165,220,.18)'; x.fillRect(d < 0 ? 0 : CW - 1.5 * s, 0, 1.5 * s, CH); x.fillStyle = d < 0 ? 'rgba(242,170,50,.22)' : 'rgba(80,165,220,.24)'; x.fillRect(X(d > 0 ? HX - 5 : -HX), Z(-5.6), 5 * s, 11.2 * s); }
  // centre crest: half paw, half feather
  x.save(); x.translate(X(0), Z(0)); x.beginPath(); x.arc(0, 0, 3.6 * s, 0, 7); x.fillStyle = 'rgba(255,240,214,.1)'; x.fill(); x.clip();
  x.fillStyle = 'rgba(242,174,46,.5)'; const dot = (a, b, p, q = p, t = 0) => { x.beginPath(); x.ellipse(a * s, b * s, p * s, q * s, t, 0, 7); x.fill(); }; dot(-1.55, .75, .85, .68); dot(-2.6, -.15, .34, .46, -.5); dot(-1.95, -.75, .34, .5, -.15); dot(-1.15, -.75, .34, .5, .15); dot(-.5, -.15, .34, .46, .5);
  x.fillStyle = 'rgba(89,183,232,.55)'; x.beginPath(); x.moveTo(.75 * s, 1.9 * s); x.bezierCurveTo(.3 * s, .2 * s, 1.2 * s, -1.6 * s, 2.7 * s, -2 * s); x.bezierCurveTo(3 * s, -.4 * s, 2.3 * s, 1 * s, .95 * s, 1.35 * s); x.fill(); x.strokeStyle = 'rgba(176,90,68,.9)'; x.lineWidth = 5; x.beginPath(); x.moveTo(.75 * s, 1.9 * s); x.quadraticCurveTo(1.3 * s, 0, 2.5 * s, -1.7 * s); x.stroke(); for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo((1.1 + i * .35) * s, (.75 - i * .62) * s); x.lineTo((1.75 + i * .3) * s, (.65 - i * .62) * s); x.stroke(); } x.restore();
  x.strokeStyle = '#f6ead1'; x.lineWidth = 7; x.lineCap = 'round';
  const line = (...p) => { x.beginPath(); x.moveTo(X(p[0]), Z(p[1])); for (let i = 2; i < p.length; i += 2) x.lineTo(X(p[i]), Z(p[i + 1])); x.stroke(); };
  line(0, -HZ, 0, HZ); x.beginPath(); x.arc(X(0), Z(0), R * s, 0, 7); x.stroke();
  for (const d of [-1, 1]) { line(d * HX, -BZ, d * (HX - BOX), -BZ, d * (HX - BOX), BZ, d * HX, BZ); x.beginPath(); x.ellipse(X(d * (HX - BOX)), Z(0), 3.8 * s, 4.4 * s, 0, d < 0 ? -Math.PI / 2 : Math.PI / 2, d < 0 ? Math.PI / 2 : Math.PI * 1.5); x.stroke(); line(d * (HX - .05), -HZ, d * (HX - .05), HZ);
    x.save(); x.lineWidth = 5; x.strokeRect(X(d > 0 ? HX - 5 : -HX), Z(-5.6), 5 * s, 11.2 * s); x.fillStyle = '#f3e6cb'; x.beginPath(); x.arc(X(d * (HX - 9.4)), Z(0), .24 * s, 0, 7); x.fill(); x.restore();
    for (const e of [-1, 1]) { x.beginPath(); x.arc(X(d * (HX - CORNER)), Z(e * (HZ - CORNER)), (CORNER - .7) * s, Math.atan2(e, d) - .42, Math.atan2(e, d) + .42); x.lineWidth = 5; x.stroke(); x.lineWidth = 7; }
    x.save(); x.translate(X(d * 15.5), Z(0)); x.rotate(d * Math.PI / 2); x.fillStyle = d < 0 ? 'rgba(242,174,46,.34)' : 'rgba(89,183,232,.34)'; x.font = '900 135px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.fillText(d < 0 ? 'ALLEY' : 'LEDGE', 0, 48); x.restore(); }
  x.globalCompositeOperation = 'source-atop'; // scuffs through the paint, and light falling off toward the edges
  for (let i = 0; i < 1200; i++) { const a = Math.random() * CW, b = Math.random() * CH; x.strokeStyle = `rgba(${i % 3 ? '150,70,52' : '90,36,26'},${.12 + Math.random() * .25})`; x.lineWidth = 1 + Math.random() * 3; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (Math.random() - .5) * 60, b + (Math.random() - .5) * 24); x.stroke(); }
  for (let i = 0; i < 9; i++) for (const b of [60, CH - 60]) { const a = 150 + i * 283, q = x.createRadialGradient(a, b, 0, a, b, 220); q.addColorStop(0, 'rgba(255,206,130,.2)'); q.addColorStop(1, 'rgba(255,206,130,0)'); x.fillStyle = q; x.fillRect(a - 220, b - 220, 440, 440); } // under the string lights
  const v = x.createRadialGradient(CW / 2, CH * .45, 300, CW / 2, CH / 2, 1500); v.addColorStop(0, 'rgba(255,214,160,.14)'); v.addColorStop(.6, 'rgba(255,214,160,0)'); v.addColorStop(1, 'rgba(24,10,20,.36)'); x.fillStyle = v; x.fillRect(0, 0, CW, CH);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
function outline(grow = 0) { // rounded rectangle matching the engine's cage
  const p = []; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 10; i++) { const a = (a0 + i / 10) * Math.PI / 2; p.push([sx * (HX - CORNER) + Math.cos(a) * (CORNER + grow), sz * (HZ - CORNER) + Math.sin(a) * (CORNER + grow)]); }
  p.push(p[0]); return p;
}


export class Stage {
  constructor(scene) {
    this.s = scene; const S = this.fixed = new T.Group(); this.time = { value: 0 }; this.cheerU = { value: 0 };
    this.hemi = new T.HemisphereLight(); this.sun = new T.DirectionalLight(); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -31, right: 31, top: 26, bottom: -26, near: 5, far: 90 }); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .04; scene.add(this.hemi, this.sun, this.sun.target);
    this.sky(); this.roof(S); this.city(S); this.fans(); this.rainfall();
    for (const cast of [true, false]) { const m = new T.Mesh(gather(S, null, o => o.castShadow === cast), paint); m.castShadow = cast; m.receiveShadow = !cast; m.matrixAutoUpdate = false; scene.add(m); }
    this.theme('dusk');
  }
  theme(name) {
    const h = THEMES[name] || THEMES.dusk; this.name = name; const x = this.skyC.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); [0, .4, .62, .76, .84, 1].forEach((u, i) => g.addColorStop(u, h.sky[i])); x.fillStyle = g; x.fillRect(0, 0, 4, 256); this.skyT.needsUpdate = true;
    this.s.fog.color.set(h.fog); this.hemi.color.set(h.hemi[0]); this.hemi.groundColor.set(h.hemi[1]); this.hemi.intensity = h.hemi[2]; this.sun.color.set(h.sun[0]); this.sun.intensity = h.sun[1]; this.sunAt = null; this.follow(0);
    this.floor.material.color.set(h.court); this.board.material.color.set(name === 'rain' ? 0x9fb0cc : name === 'dawn' ? 0xffffff : 0xe6dcd6); this.beams.visible = name !== 'dawn'; this.lamps.forEach(l => { l.material.opacity = name === 'dawn' ? .25 : .95; }); this.boxes.material.color.set(h.city); this.moon.visible = this.moonGlow.visible = !!h.moon; this.stars.visible = h.stars > 0; this.rain.visible = !!h.rain; this.gloss.visible = !!h.rain; this.bulbGlow.material.opacity = name === 'dawn' ? .2 : .55;
  }
  // The sun's shadow map only covers the stretch of roof being looked at.
  follow(x) { x = Math.round(x / 2) * 2; if (x === this.sunAt) return; this.sunAt = x; const h = THEMES[this.name]; this.sun.position.set(h.sun[2] + x, h.sun[3], h.sun[4]); this.sun.target.position.set(x, 0, 0); this.sun.target.updateMatrixWorld(); }
  static(g, kind, m, ...a) { const o = add(g, kind, m, ...a); o.castShadow = false; return o; }
  roof(S) {
    const s = this.s, pts = outline(), shape = new T.Shape(); pts.forEach((p, i) => i ? shape.lineTo(p[0], -p[1]) : shape.moveTo(p[0], -p[1]));
    const g = new T.ShapeGeometry(shape), uv = g.attributes.uv, ps = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (ps.getX(i) + HX) / L, (ps.getY(i) + HZ) / W);
    const f = this.floor = new T.Mesh(g, new T.MeshLambertMaterial({ map: court() })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; s.add(f);
    this.static(S, 'b', 0x3b4a55, 0, -15.06, 0, 106, 30, 54); // the building
    for (const z of [-26.6, 26.6]) this.static(S, 'b', 0x54646e, 0, .2, z, 106, .7, .8); for (const x of [-52.6, 52.6]) this.static(S, 'b', 0x54646e, x, .2, 0, .8, .7, 54);
    // rooftop clutter: vents, ducts, a hatch, planters
    for (const [x, z, h] of [[-47, 7, 2.2], [-47, 10.5, 1.5], [47, 9, 2], [47.5, -9, 2.6], [-47.5, -9, 1.8]]) { add(S, 'b', 0x5d6e78, x, h / 2, z, 2.4, h, 2.4); add(S, 'c', 0x3a4750, x, h + .15, z, .85, .3, .85); this.static(S, 'c', 0x222b31, x, h + .31, z, .65, .05, .65); }
    add(S, 'c', 0x6f808a, 47.4, .9, 0, .5, 13, .5, [Math.PI / 2, 0, 0]); add(S, 'c', 0x6f808a, -47.4, .9, 0, .5, 10, .5, [Math.PI / 2, 0, 0]);
    for (const x of [-37, -24, -10, 10, 24, 37]) { this.static(S, 'b', 0x7a4a33, x, .5, 21, 4, .8, 1); for (let i = 0; i < 6; i++) this.static(S, 's', i % 2 ? 0x4f7d55 : 0x3d6a4b, x - 1.6 + i * .65, 1.1 + (i % 3) * .12, 21 + (i % 2 - .5) * .3, .5, .45, .45); }
    // live rail: two tubes and posts, with a gap where each goal sits
    const R = new T.Group(), post = 0x27323b, inGap = p => Math.abs(p[1]) < GOAL_W + .3 && Math.abs(p[0]) > HX - 1, out = outline(.2);
    const seg = (to, a, b, y, r, m) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < .01) return; this.static(to, 'b', m, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, d + .04, r, r, [0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0]); };
    const walk = []; for (let i = 0; i < out.length - 1; i++) { const a = out[i], b = out[i + 1]; if (Math.abs(a[0] - b[0]) < .01 && Math.abs(a[0]) > HX - .5) { const z = Math.sign(a[1]) * (GOAL_W + .25); walk.push([a, [a[0], z]], [[a[0], -z], b]); } else walk.push([a, b]); }
    for (const [a, b] of walk) { seg(S, a, b, .45, .5, post); seg(S, a, b, .04, .56, 0xd9a62b); seg(R, a, b, .95, .12, 0xffffff); if (a[1] < 1 || b[1] < 1) seg(R, a, b, 1.7, .08, 0xffffff); const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (!inGap([x, z]) && z < 8) { this.static(S, 'c', post, x, .95, z, .09, 1.9, .09); this.static(S, 's', 0xb9c2c9, x, 1.93, z, .13); } } }
    this.boards(out, inGap); this.rail = glow(0xff7b4a); s.add(new T.Mesh(gather(R), this.rail));
    // goals
    this.nets = [];
    for (const d of [-1, 1]) {
      const g = new T.Group(); g.position.x = d * HX; S.add(g); for (const z of [-1, 1]) { add(g, 'c', 0xfbf3df, 0, GOAL_H / 2, z * GOAL_W, .15, GOAL_H, .15); add(g, 'c', COLORS[d < 0 ? 0 : 1], 0, .62, z * GOAL_W, .21, 1.1, .21); this.static(g, 'c', 0xfbf3df, 0, .62, z * GOAL_W, .22, .1, .22); add(g, 's', 0xfbf3df, 0, GOAL_H, z * GOAL_W, .19); add(g, 'c', 0xb9b2a0, d * NET, GOAL_H * .32, z * GOAL_W, .07, GOAL_H * .64, .07); } add(g, 'c', 0xfbf3df, 0, GOAL_H, 0, .15, GOAL_W * 2, .15, [Math.PI / 2, 0, 0]);
      const P = [], N = 20, push = (a, b) => P.push(...a, ...b);
      for (let i = 0; i <= N; i++) { const z = -GOAL_W + i / N * GOAL_W * 2; push([d * NET, 0, z], [d * NET * .7, GOAL_H, z]); push([d * NET * .7, GOAL_H, z], [0, GOAL_H, z]); }
      for (let i = 0; i <= 10; i++) { const y = i / 10 * GOAL_H, x = d * NET * (1 - .3 * i / 10); push([x, y, -GOAL_W], [x, y, GOAL_W]); for (const z of [-1, 1]) push([0, y, z * GOAL_W], [x, y, z * GOAL_W]); } for (let i = 1; i < 4; i++) { const x = d * NET * i / 4; push([x, GOAL_H, -GOAL_W], [x, GOAL_H, GOAL_W]); for (const z of [-1, 1]) push([x, 0, z * GOAL_W], [Math.sign(x) * Math.min(Math.abs(x), NET * .7), GOAL_H, z * GOAL_W]); }
      const n = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(P, 3)), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 })); n.position.x = d * HX; s.add(n); this.nets.push(n);
      this.static(g, 'b', COLORS[d < 0 ? 0 : 1], d * NET / 2, .03, 0, NET, .05, GOAL_W * 2);
    }
  }
  // Painted boards along the foot of the rail: paws and feathers between stripes
  boards(out) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const x = c.getContext('2d'), P = [['#f2ae2e', '#5b3114'], ['#24303a', '#f1ecdf'], ['#59b7e8', '#143a55'], ['#e05a47', '#fff1dc']];
    P.forEach(([bg, fg], i) => { const u = i * 256; x.fillStyle = bg; x.fillRect(u, 0, 256, 64); x.fillStyle = fg; x.globalAlpha = .9; const e = (a, b, p, q, t = 0) => { x.beginPath(); x.ellipse(u + a, b, p, q, t, 0, 7); x.fill(); };
      if (i === 0) for (const k of [44, 128, 212]) { e(k, 42, 13, 10); e(k - 15, 26, 5, 7, -.4); e(k - 5, 18, 5, 8); e(k + 6, 18, 5, 8); e(k + 16, 26, 5, 7, .4); }
      if (i === 1) for (let k = 0; k < 7; k++) { x.beginPath(); x.moveTo(u + 10 + k * 36, 10); x.lineTo(u + 26 + k * 36, 10); x.lineTo(u + 40 + k * 36, 32); x.lineTo(u + 26 + k * 36, 54); x.lineTo(u + 10 + k * 36, 54); x.lineTo(u + 24 + k * 36, 32); x.fill(); }
      if (i === 2) for (const k of [44, 128, 212]) { e(k, 32, 30, 9, -.35); x.strokeStyle = bg; x.lineWidth = 3; x.beginPath(); x.moveTo(u + k - 28, 43); x.lineTo(u + k + 24, 23); x.stroke(); }
      if (i === 3) for (let k = 0; k < 6; k++) { e(28 + k * 40, 32, 11, 11); x.fillStyle = bg; e(28 + k * 40, 32, 5, 5); x.fillStyle = fg; } x.globalAlpha = 1; x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(u, 0, 3, 64); });
    x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(0, 0, 1024, 4); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8;
    const V = [], U = [], N = [], X = []; let d = 0; for (let i = 0; i < out.length - 1; i++) { const a = out[i], b = out[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) continue; const parts = []; const end = Math.abs(a[0] - b[0]) < .01 && Math.abs(a[0]) > HX - .5;
      if (end) { const z = Math.sign(a[1]) * (GOAL_W + .25); parts.push([a, [a[0], z]], [[a[0], -z], b]); } else parts.push([a, b]);
      for (const [p, q] of parts) { const m = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / m, nz = (q[0] - p[0]) / m, k = V.length / 3, u0 = d / 16, u1 = (d + m) / 16; for (const [e, y, u, w] of [[p, .08, u0, 0], [q, .08, u1, 0], [p, .7, u0, 1], [q, .7, u1, 1]]) { V.push(e[0] + nx * .27, y, e[1] + nz * .27); U.push(u, w); N.push(nx, 0, nz); } X.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); d += m; } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(X); this.board = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, side: T.DoubleSide })); this.s.add(this.board);
  }
  sky() {
    const s = this.s, c = this.skyC = document.createElement('canvas'); c.width = 4; c.height = 256; const t = this.skyT = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const dome = new T.Mesh(new T.SphereGeometry(190, 24, 16), new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false, depthWrite: false })); dome.position.y = -20; s.add(dome);
    this.moon = new T.Mesh(new T.CircleGeometry(6, 40), new T.MeshBasicMaterial({ color: 0xfff1d0, fog: false })); this.moon.position.set(52, 52, -120); this.moonGlow = halo(52, 52, -121, 46, 0xffdca0, .5); s.add(this.moon, this.moonGlow);
    const P = []; for (let i = 0; i < 160; i++) { const a = Math.random() * 6.3, e = .35 + Math.random() * 1.1; P.push(Math.cos(a) * Math.cos(e) * 180, Math.sin(e) * 180 - 20, Math.sin(a) * Math.cos(e) * 180); }
    this.stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(P, 3)), new T.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: .6, fog: false })); s.add(this.stars);
    const n = document.createElement('canvas'); n.width = 1024; n.height = 256; const q = n.getContext('2d'); q.font = '900 170px Impact, "Arial Black", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round';
    for (const [w, k, b] of [[16, '#ff7b4a', 46], [9, '#ffb48f', 18], [4, '#fff6ea', 0]]) { q.lineWidth = w; q.strokeStyle = k; q.shadowColor = '#ff6a35'; q.shadowBlur = b; q.strokeText('RUCKUS', 512, 134); }
    const nt = new T.CanvasTexture(n); nt.colorSpace = T.SRGBColorSpace; this.neon = new T.Mesh(new T.PlaneGeometry(20, 5), new T.MeshBasicMaterial({ map: nt, transparent: true, depthWrite: false, fog: false })); this.neon.position.set(-3, 10.4, -HZ - 9); s.add(this.neon, halo(-3, 10.4, -HZ - 9.4, 24, 0xff6a35, .28));
  }
  city(S) {
    const s = this.s, rnd = i => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
    const box = this.boxes = new T.InstancedMesh(geo.b, new T.MeshLambertMaterial(), 90), win = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial(), 1100), m = new T.Matrix4(), c = new T.Color(); let w = 0; this.beacons = [];
    box.material.onBeforeCompile = sh => { sh.vertexShader = 'varying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = (instanceMatrix * vec4(position, 1.)).y;'); sh.fragmentShader = 'varying float vH;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.55, 1.12, smoothstep(-12., 26., vH));'); };
    for (let i = 0; i < 90; i++) {
      const row = i % 3, x = -110 + (i / 3 | 0) * 7.6 + rnd(i) * 3, z = -38 - row * 16 - rnd(i + 9) * 6, h = 16 + rnd(i + 3) * (18 + row * 14), wd = 6 + rnd(i + 5) * 4, y = -22;
      m.makeScale(wd, h, 7).setPosition(x, y + h / 2, z); box.setMatrixAt(i, m); if (row < 2) { this.static(S, 'b', row ? 0x3d4c5a : 0x33414e, x, y + h + .25, z, wd + .5, .6, 7.4); const q = rnd(i + 21); if (q < .35) { this.static(S, 'c', 0x5e4636, x + wd * .2, y + h + 1.7, z, .9, 1.8, .9); this.static(S, 'k', 0x3a2c26, x + wd * .2, y + h + 2.9, z, 1.05, .7, 1.05); } else if (q < .7) { const t = 3 + q * 4; this.static(S, 'c', 0x1f2a33, x - wd * .2, y + h + t / 2, z, .07, t, .07); this.beacons.push(x - wd * .2, y + h + t, z); } else this.static(S, 'b', 0x46535f, x, y + h + .9, z, wd * .45, 1.2, 3); } box.setColorAt(i, c.setHSL(.55 + rnd(i) * .05, .3, .17 + row * .07));
      for (let k = 0; k < 12; k++) { m.makeScale(.7, .95, 1).setPosition(x - wd / 2 + 1 + Math.floor(rnd(i * 31 + k) * (wd - 1.5) / 1.4) * 1.4, y + h - 1.6 - Math.floor(rnd(i * 17 + k) * 7) * 2, z + 3.56); win.setMatrixAt(w, m); win.setColorAt(w++, c.set(rnd(k + i) > .35 ? 0xffd48a : 0x7fb0bf)); }
    }
    win.count = w; s.add(box, win);
    this.beacon = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(this.beacons, 3)), new T.PointsMaterial({ map: softDot, color: 0xff4a3c, size: 3.2, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); s.add(this.beacon);
    // floodlights behind the stand, with faint beams
    this.lamps = []; this.beams = new T.Group(); s.add(this.beams); const bm = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; void main(){ float a = pow(u.y, 2.2) * smoothstep(0., .35, u.x) * smoothstep(1., .65, u.x); gl_FragColor = vec4(1., .88, .66, a * .17); }' });
    for (const q of [-31, 31]) { const z = -HZ - 10.5; add(S, 'c', 0x222c35, q, 6.5, z, .22, 13, .22); this.static(S, 'b', 0x222c35, q, 13.4, z, 5.6, 2.5, .35); for (let i = 0; i < 8; i++) { const a = q - 2 + (i % 4) * 1.33, y = 12.85 + (i / 4 | 0) * 1.15; this.static(S, 'c', glow(0xfff4d6), a, y, z + .22, .46, .1, .46, [Math.PI / 2, 0, 0]); }
      const l = halo(q, 13.4, z + .6, 11, 0xffdca0, .95); s.add(l); this.lamps.push(l);
      const g = new T.PlaneGeometry(1, 1), p = g.attributes.position, to = q * .45; for (const [i, v] of [[0, [q - 2.6, 13.4, z + .3]], [1, [q + 2.6, 13.4, z + .3]], [2, [to - 11, .1, -2]], [3, [to + 11, .1, -2]]]) p.setXYZ(i, ...v); const o = new T.Mesh(g, bm); o.frustumCulled = false; this.beams.add(o); }
    for (const [x, z] of [[-40, -21.5], [33, -22.5]]) { const g = pivot(S, x, 0, z); for (const a of [-1, 1]) for (const b of [-1, 1]) add(g, 'c', 0x27323b, a * 1.4, 1.5, b * 1.4, .12, 3, .12); add(g, 'c', 0x8a5a3c, 0, 4.6, 0, 2.3, 3.4, 2.3); add(g, 'k', 0x4a3428, 0, 7, 0, 2.6, 1.5, 2.6); for (const y of [3.6, 5.6]) add(g, 'c', 0x27323b, 0, y, 0, 2.34, .12, 2.34); }
    for (const d of [-7, 7]) this.static(S, 'c', 0x1b252d, d - 3, 4.5, -HZ - 9.6, .14, 9, .14); this.static(S, 'b', 0x1b252d, -3, 8, -HZ - 9.6, 18, .16, .16);
    for (let k = 0; k < 4; k++) this.static(S, 'b', 0x4d3b33, -3, .4 + k * .4, -HZ - 2.2 - k * 1.4, 62, .8 + k * .8, 1.4);
    const L1 = [], bulbs = []; for (let i = 0; i < 90; i++) { const u = i / 89, x = -HX + u * L, y = 5.2 - Math.abs(Math.sin(u * Math.PI * 8)) * 1.1; L1.push(new T.Vector3(x, y, -HZ - .5)); if (i % 2) bulbs.push(x, y - .15, -HZ - .5); }
    s.add(new T.Line(new T.BufferGeometry().setFromPoints(L1), new T.LineBasicMaterial({ color: 0x1a2229 }))); const BG = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(bulbs, 3));
    s.add(new T.Points(BG, new T.PointsMaterial({ map: softDot, color: 0xfff0c8, size: .8, transparent: true, depthWrite: false, alphaTest: .3 }))); this.bulbGlow = new T.Points(BG, new T.PointsMaterial({ map: softDot, color: 0xffc46b, size: 3, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false })); s.add(this.bulbGlow);
    for (let i = 0; i < 9; i++) this.static(S, 'c', 0x27323b, -HX + i * L / 8, 2.6, -HZ - .5, .07, 5.2, .07);
  }
  // neighbours on the bleachers. Their bouncing happens on the graphics card.
  fans() {
    const seats = []; for (let i = 0; i < 272; i++) { const k = i % 4; seats.push([-32.6 + (i / 4 | 0) * .87 + Math.random() * .3, .8 + k * .8, -HZ - 2.2 - k * 1.4]); }
    const kinds = [[0, 0xf2ae2e], [0, 0xe9e5da], [1, 0x59b7e8], [1, 0xe05a47]], m = new T.Matrix4(), c = new T.Color(), mt = toon({ vertexColors: true });
    mt.onBeforeCompile = sh => { sh.uniforms.uT = this.time; sh.uniforms.uC = this.cheerU; sh.vertexShader = 'uniform float uT, uC; attribute float ph;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += abs(sin(uT * (3. + mod(ph, 1.)) + ph)) * .07 + pow(abs(sin(uT * 7. + ph)), .8) * uC * .75; transformed.x += sin(uT * 1.7 + ph) * .04 * position.y;'); };
    kinds.forEach(([pig, shirt], n) => {
      const g = new T.Group(), mine = seats.filter((_, i) => (i * 7 + (i >> 2)) % 4 === n), fur = pig ? 0x5b6780 : 0x8b8f98; const lo = (...a) => { const o = add(g, ...a); if (a[0] === 's') o.geometry = geoLo; else if (a[0] === 'c') o.geometry = cylLo; else if (a[0] === 't') o.geometry = torLo; return o; };
      lo('s', shirt, 0, .4, 0, .4, .5, .34); lo('t', shirt === 0xe9e5da ? 0xe05a47 : 0xf4efe2, 0, .84, 0, .25, .24, .3, [Math.PI / 2, 0, 0]); for (const q of [-1, 1]) lo('c', n % 2 ? shirt : fur, q * .43, n === 1 || n === 2 ? .92 : .5, .1, .085, .5, .085, [0, 0, q * (n === 1 || n === 2 ? -.35 : .5)]); if (n === 0) lo('s', 0x2b6f73, 0, 1.3, 0, .31, .17, .31); if (n === 3) { lo('c', 0xf2ae2e, 0, 1.36, 0, .24, .2, .24); lo('c', 0xf2ae2e, 0, 1.28, .04, .36, .035, .36); } lo('s', fur, 0, 1.08, 0, .32, .3, .32); if (pig) lo('k', 0xf08a3c, 0, 1.06, .42, .09, .26, .09, [Math.PI / 2, 0, 0]); else { for (const q of [-1, 1]) lo('k', 0x2c2f38, q * .2, 1.38, 0, .12, .24, .1); lo('b', 0x2c2f38, 0, 1.11, .27, .46, .11, .1); } for (const q of [-1, 1]) lo('s', pig ? 0xffa629 : 0xffffff, q * .13, 1.13, .29, .055);
      const G = gather(g), I = new T.InstancedMesh(G, mt, mine.length); G.setAttribute('ph', new T.InstancedBufferAttribute(new Float32Array(mine.map(() => Math.random() * 60)), 1)); mine.forEach((p, i) => { I.setMatrixAt(i, m.makeTranslation(...p)); I.setColorAt(i, c.setScalar(.82 + Math.random() * .22)); }); I.frustumCulled = false; this.s.add(I);
    });
  }
  rainfall() {
    const N = 700, P = [], E = []; for (let i = 0; i < N; i++) { const x = (Math.random() - .5) * 116, y = Math.random() * 34, z = -30 + Math.random() * 62; P.push(x, y, z, x, y, z); E.push(0, 1); }
    const G = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(P, 3)).setAttribute('e', new T.Float32BufferAttribute(E, 1));
    this.rain = new T.LineSegments(G, new T.ShaderMaterial({ uniforms: { uT: this.time }, transparent: true, depthWrite: false, vertexShader: 'uniform float uT; attribute float e; varying float a; void main(){ vec3 p = position; p.y = mod(p.y - uT * 38., 34.) + e * 1.1; p.x += e * .18; a = e; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.75, .86, 1., .1 + .25 * a); }' })); this.rain.frustumCulled = false; this.s.add(this.rain);
    // wet court: long soft reflections of the bulbs and the sign
    const g = this.gloss = new T.Group(), M = c => new T.MeshBasicMaterial({ map: softDot, color: c, transparent: true, opacity: .16, blending: T.AdditiveBlending, depthWrite: false }), a = M(0xffc46b), b = M(0xff6a35), pl = new T.PlaneGeometry(1, 1);
    for (let i = 0; i < 13; i++) { const o = new T.Mesh(pl, a); o.rotation.x = -Math.PI / 2; o.position.set(-36 + i * 6, .02, -8); o.scale.set(2.2, 17, 1); g.add(o); } const o = new T.Mesh(pl, b); o.rotation.x = -Math.PI / 2; o.position.set(-3, .025, -7); o.scale.set(24, 18, 1); g.add(o); this.s.add(g);
  }
  // the lights drop while a Skyline Shot is building
  dim(u) { const h = THEMES[this.name]; if (Math.abs(u - (this.dimmed || 0)) < .004) return; this.dimmed = u; this.hemi.intensity = h.hemi[2] * (1 - .42 * u); this.sun.intensity = h.sun[1] * (1 - .3 * u); this.floor.material.color.set(h.court).multiplyScalar(1 - .3 * u); }
  tick(t, dt, cheer, flash) {
    this.time.value = t % 1000; this.cheerU.value = cheer; this.beacon.material.opacity = Math.sin(t * 2.2) > .2 ? .95 : .12; this.neon.material.opacity = Math.sin(t * 1.7) > .985 ? .45 : .94 + Math.sin(t * 31) * .03;
    const k = .85 + Math.sin(t * 3) * .08, f = flash * (Math.random() * .6 + .4); this.rail.color.setRGB((1 * (1 - f) + f) * k, (.198 * (1 - f) + f) * k, (.069 * (1 - f) + f) * k);
  }
}
const geoLo = new T.SphereGeometry(1, 8, 5), cylLo = new T.CylinderGeometry(1, 1, 1, 5), torLo = new T.TorusGeometry(1, .28, 3, 7);
