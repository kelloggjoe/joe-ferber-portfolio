// The players. Everyone faces +x and is built from simple shapes hung on a small skeleton, then merged into one mesh.
import { T, COLORS, add, glow, pivot, rig } from './kit.js?v=10';
const NIGHT = 0x2c2f38, CREAM = 0xe9e5da, SY = .62;
const number = (n, dark) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.font = '900 52px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.fillStyle = dark; x.fillText(n, 32, 51); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.Mesh(new T.PlaneGeometry(.42, .42), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); };
// Joint tree: hips carry the legs and spine, the spine carries head, arms and tail.
function frame(hipY, legZ, armX, armY, armZ) {
  const g = new T.Group(), hips = pivot(g, 0, hipY, 0, true), spine = pivot(hips, 0, SY - hipY, 0, true), legs = [], arms = [];
  for (const s of [-1, 1]) { const up = pivot(hips, 0, 0, s * legZ, true), lo = pivot(up, 0, -.24, 0, true); legs.push({ up, lo }); const a = pivot(spine, armX, armY - SY, s * armZ, true), e = pivot(a, 0, -.24, 0, true); arms.push({ up: a, lo: e }); }
  return { g, hips, spine, legs, arms };
}
// Sidekick builds: [width, height, head size]
const BUILD = { cap: [1, 1, 1], quick: [.88, .97, 1], maker: [.95, 1.06, .97], heavy: [1.2, .98, 1.02] };

function raccoon(k, n) {
  const r = frame(.55, .19, 0, 1.2, .4), { g, spine, hips } = r, [w, , hs] = BUILD[k], fur = { cap: 0x8b8f98, quick: 0x9c948c, maker: 0x7d838f, heavy: 0x74707a }[k], kit = COLORS[0], b = (kd, c, x, y, z, ...a) => add(spine, kd, c, x, y - SY, z, ...a);
  b('s', kit, 0, .98, 0, .42 * w, .5, .44 * w); add(hips, 's', 0x6b3a12, 0, .04, 0, .37 * w, .25, .39 * w); b('c', 0x6b3a12, 0, .76, 0, .39 * w, .1, .41 * w); b('c', CREAM, 0, 1.36, 0, .24, .07, .26);
  for (const s of [-1, 1]) b('b', CREAM, .02, 1.02, s * .425 * w, .5 * w, .07, .04);
  const no = number(n, '#4a2608'); no.position.set(-.435 * w, 1.1 - SY, 0); no.rotation.y = -Math.PI / 2; spine.add(no);
  const h = r.head = pivot(spine, .04, 1.42 - SY, 0, true), H = (kd, c, x, y, z, ...a) => add(h, kd, c, x, y + .2, z, ...a); h.scale.setScalar(hs);
  H('s', fur, 0, 0, 0, .43, .38, .46); H('s', NIGHT, .13, .03, 0, .34, .15, .42); H('s', CREAM, .27, -.12, 0, .26, .15, .2); H('s', NIGHT, .52, -.08, 0, .07);
  for (const s of [-1, 1]) { H('s', 0xffffff, .37, .07, s * .19, .12); H('s', 0x111318, .465, .07, s * .18, .058); H('s', 0xffffff, .515, .095, s * .165, .017); H('s', CREAM, .1, .2, s * .24, .2, .06, .12); H('s', fur, .06, -.14, s * .34, .16, .12, .12); H('s', NIGHT, -.04, .37, s * .3, .13, .17, .13); H('s', CREAM, .02, .37, s * .3, .07, .1, .08); }
  r.lids = pivot(h, .37, .4, 0, true); for (const s of [-1, 1]) add(r.lids, 's', NIGHT, .012, -.13, s * .19, .135, .135, .13);
  const t1 = pivot(spine, -.34, .72 - SY, 0, true), t2 = pivot(t1, -.42, .3, 0, true); r.tail = [t1, t2];
  for (let i = 0; i < 3; i++) add(t1, 's', i % 2 ? NIGHT : fur, -.12 - i * .15, i * .1, 0, .19 - Math.abs(i - 2) * .015); for (let i = 3; i < 6; i++) add(t2, 's', i % 2 ? NIGHT : fur, -.12 - i * .15 + .42, i * .1 - .3, 0, .19 - Math.abs(i - 2) * .015);
  limbs(r, fur, NIGHT, w);
  if (k === 'cap') { H('c', 0x7c1f2b, -.02, .43, 0, .4, .05, .4); H('c', 0x7c1f2b, -.02, .64, 0, .25, .4, .25); H('c', 0xf6e7c1, -.02, .5, 0, .262, .09, .262); H('t', 0xf5c542, .45, .07, .19, .15, .15, .12, [0, Math.PI / 2, 0]); }
  if (k === 'quick') { H('t', 0x2b6f73, -.02, .22, 0, .37, .4, .3, [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) { H('c', 0x20242e, .3, .3, s * .17, .13, .1, .13, [0, 0, -Math.PI / 2]); H('c', glow(0x9fe0ea), .35, .3, s * .17, .095, .03, .095, [0, 0, -Math.PI / 2]); } }
  if (k === 'maker') { b('t', 0xc4452f, .02, 1.38, 0, .27, .29, .3, [Math.PI / 2, 0, 0]); b('b', 0xc4452f, .3, 1.14, .16, .07, .42, .15, [0, 0, .15]); b('b', CREAM, .32, .98, .16, .075, .06, .155, [0, 0, .15]); }
  if (k === 'heavy') { H('s', 0x44597a, -.05, .22, 0, .44, .27, .47); H('c', 0x3a4c69, -.02, .19, 0, .46, .11, .485); H('s', CREAM, -.05, .5, 0, .11); H('b', 0xf4ede0, .53, -.17, .06, .03, .09, .06); }
  rig(g); r.k = k === 'cap' ? 1.18 : BUILD[k][1]; return r;
}
function pigeon(k, n) {
  const r = frame(.55, .19, -.06, 1.2, .44), { g, spine, hips } = r, [w, , hs] = BUILD[k], body = { cap: 0x9aa5b8, quick: 0xb8a99a, maker: 0xa9b8c4, heavy: 0x7f879c }[k], dark = { cap: 0x4a5468, quick: 0x75604f, maker: 0x5a6f85, heavy: 0x3a4052 }[k], kit = COLORS[1], b = (kd, c, x, y, z, ...a) => add(spine, kd, c, x, y - SY, z, ...a);
  b('s', body, -.05, .92, 0, .52 * w, .5, .47 * w); add(hips, 's', 0x1d5273, 0, .08, 0, .38 * w, .22, .4 * w); b('s', kit, .05, 1, 0, .47 * w, .44, .5 * w); b('s', 0x3f8f78, .12, 1.36, 0, .27, .22, .28); b('c', CREAM, .1, 1.3, 0, .3, .06, .32, [0, 0, -.12]);
  const no = number(n, '#0e3247'); no.position.set(-.42 * w, 1.18 - SY, 0); no.rotation.set(0, -Math.PI / 2, 0); no.rotateX(-.35); spine.add(no); no.position.x -= .06;
  const h = r.head = pivot(spine, .13, 1.44 - SY, 0, true), H = (kd, c, x, y, z, ...a) => add(h, kd, c, x + .03, y + .24, z, ...a); h.scale.setScalar(hs);
  H('s', dark, 0, 0, 0, .31, .32, .3); H('k', 0xf08a3c, .38, -.03, 0, .1, .3, .1, [0, 0, -Math.PI / 2]); H('k', 0xd8702a, .33, -.09, 0, .07, .2, .08, [0, 0, -Math.PI / 2 - .15]); H('s', 0xffffff, .28, .02, 0, .1, .07, .12);
  for (const s of [-1, 1]) { H('s', 0xffa629, .14, .08, s * .23, .125); H('s', 0x111318, .2, .08, s * .325, .058); H('s', 0xffffff, .235, .105, s * .365, .017); H('s', dark, .1, .2, s * .24, .14, .05, .1); }
  r.lids = pivot(h, .17, .45, 0, true); for (const s of [-1, 1]) add(r.lids, 's', dark, .012, -.13, s * .235, .14, .14, .135);
  const t1 = pivot(spine, -.5, .85 - SY, 0, true), t2 = pivot(t1, -.3, 0, 0, true); r.tail = [t1, t2]; add(t1, 'b', dark, -.12, .02, 0, .35, .08, .3, [0, 0, .25]); for (const q of [-1, 0, 1]) add(t2, 'b', q ? 0x5b6780 : dark, .02, .03, q * .14, .4, .06, .17, [0, q * .25, .25]);
  limbs(r, 0xf08a3c, dark, w, true);
  if (k === 'cap') { H('s', 0x34503f, -.04, .28, 0, .36, .14, .36); H('b', 0x34503f, .3, .23, 0, .3, .05, .4); H('c', 0x263b2e, -.02, .235, 0, .345, .06, .345); b('s', 0xf5c542, .5, 1.24, 0, .09, .09, .09); b('t', 0xf5c542, .3, 1.3, 0, .19, .24, .15, [0, Math.PI / 2, .5]); }
  if (k === 'quick') { for (const q of [-1, 0, 1]) H('k', 0xe05a47, -.12 - Math.abs(q) * .06, .36, q * .1, .07, .36, .07, [q * .3, 0, .55]); H('t', 0xe9e5da, 0, .12, 0, .285, .29, .25, [Math.PI / 2, 0, 0]); }
  if (k === 'maker') { for (const s of [-1, 1]) { H('t', 0x20242e, .16, .08, s * .3, .14, .14, .1, [0, s * .35, 0]); } H('b', 0x20242e, .3, .1, 0, .04, .04, .3); b('b', 0xc4452f, .46, 1.22, 0, .1, .1, .1, [.8, 0, 0]); for (const s of [-1, 1]) b('k', 0xc4452f, .45, 1.22, s * .13, .11, .2, .08, [s * -Math.PI / 2, 0, 0]); }
  if (k === 'heavy') { H('c', 0xd9a62b, -.02, .24, 0, .33, .16, .33); H('s', 0xd9a62b, -.02, .3, 0, .33, .19, .33); H('b', 0xd9a62b, .3, .19, 0, .22, .04, .36); H('c', glow(0xfff3c4), .3, .36, 0, .09, .08, .09, [0, 0, -Math.PI / 2]); }
  rig(g); r.k = k === 'cap' ? 1.18 : BUILD[k][1]; return r;
}
function limbs(r, leg, arm, w, wing) {
  r.legs.forEach(({ up, lo }, i) => {
    up.position.z *= w; add(up, 'c', wing ? leg : leg, 0, -.12, 0, wing ? .065 : .125, .27, wing ? .065 : .125); add(lo, 's', leg, 0, 0, 0, wing ? .075 : .12); add(lo, 'c', wing ? leg : 0xf4efe2, 0, -.1, 0, wing ? .055 : .115, .2, wing ? .055 : .115);
    if (wing) { for (const q of [-1, 0, 1]) add(lo, 's', leg, .12, -.235, q * .1, .17, .05, .05, [0, -q * .4, 0]); add(lo, 's', leg, -.08, -.235, 0, .1, .045, .045); } else { add(lo, 's', NIGHT, .09, -.21, 0, .22, .1, .13); add(lo, 's', CREAM, .11, -.265, 0, .215, .045, .13); }
  });
  r.arms.forEach(({ up, lo }, i) => { const s = i ? 1 : -1; up.position.z *= w;
    if (wing) { add(up, 's', arm, -.05, -.12, s * .05, .24, .24, .085); add(lo, 's', arm, -.08, -.1, s * .05, .2, .23, .07); for (const q of [0, 1, 2]) add(lo, 's', 0x5b6780, -.12 - q * .05, -.24 + q * .07, s * .05, .12, .13, .045, [0, 0, -.6]); }
    else { add(up, 'c', COLORS[0], 0, -.05, s * .02, .125, .16, .125); add(up, 'c', arm, 0, -.16, s * .03, .09, .2, .09); add(lo, 'c', arm, 0, -.08, s * .03, .085, .2, .085); add(lo, 's', arm, 0, -.21, s * .03, .13); add(lo, 's', arm, .09, -.19, s * -.05, .055); } });
}
function vending(tm) {
  const r = frame(.5, .19, 0, 1.6, .74), { g, spine } = r, c = COLORS[tm], NAVY = 0x20242e, b = (kd, col, x, y, z, ...a) => add(spine, kd, col, x, y - SY, z, ...a);
  b('b', c, 0, 1.25, 0, .85, 2.2, 1.35); b('b', tm ? 0x3f8fbd : 0xc98518, 0, .24, 0, .89, .16, 1.39); b('b', CREAM, 0, 2.3, 0, .89, .1, 1.39); b('b', NAVY, .43, 1.44, -.12, .03, 1.2, .92); b('b', NAVY, .43, .52, -.1, .03, .26, .8); b('b', 0xf4efe2, .43, 1.4, .52, .03, .6, .16); b('s', 0xe05a47, .45, 1.55, .52, .05); b('b', NAVY, .45, 1.3, .52, .02, .12, .04);
  const cans = [0xe05a47, 0x7bd389, 0xf4efe2, 0xf2ae2e];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) b('c', glow(cans[(i + k) % 4]), .46, 1.02 + i * .38, -.46 + k * .22, .07, .22, .07);
  const h = r.head = pivot(spine, .42, 2.14 - SY, 0, true); for (const s of [-1, 1]) { add(h, 's', 0xffffff, 0, 0, s * .25, .15); add(h, 's', 0x111318, .125, 0, s * .24, .07); }
  r.lids = pivot(h, 0, .16, 0, true); for (const s of [-1, 1]) add(r.lids, 's', c, .012, -.16, s * .25, .165);
  for (const { up, lo } of r.legs) { up.position.z *= 1.6; add(up, 'c', NAVY, 0, -.1, 0, .11, .26, .11); add(lo, 'c', NAVY, 0, -.08, 0, .1, .2, .1); add(lo, 's', 0xe05a47, .1, -.19, 0, .25, .12, .17); }
  r.arms.forEach(({ up, lo }, i) => { const s = i ? 1 : -1; lo.position.y = -.42; add(up, 's', NAVY, 0, 0, 0, .15); add(up, 'c', NAVY, 0, -.2, 0, .1, .42, .1); add(lo, 'c', NAVY, 0, -.16, 0, .1, .32, .1); add(lo, 's', 0xf4efe2, 0, -.4, 0, .2, .22, .17); add(lo, 's', 0xf4efe2, .16, -.34, s * -.06, .09); });
  rig(g); r.k = 1; r.tail = null; return r;
}
const KINDS = ['cap', 'quick', 'maker', 'heavy'], NUM = [10, 7, 9, 4];
export const makePlayer = i => { const tm = i / 5 | 0, k = i % 5; return k === 4 ? vending(tm) : (tm ? pigeon : raccoon)(KINDS[k], NUM[k]); };
