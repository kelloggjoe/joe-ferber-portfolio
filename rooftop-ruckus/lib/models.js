// The players. Everyone faces +x and is built from simple shapes hung on a small skeleton, then merged into one mesh.
import { T, COLORS, add, glow, pivot, rig, fur, shiny, shirt, rbox, pill } from './kit.js?v=13';
const NIGHT = 0x2c2f38, CREAM = 0xf1ecdf, SY = .62, PI = Math.PI;
// Kits: main colour, darker panels, shorts
const KIT = [[COLORS[0], 0xd98a1c, 0x5b3114], [COLORS[1], 0x3a8fc4, 0x1d4a6b]];
const print = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }); };
const number = (n, dark) => new T.Mesh(new T.PlaneGeometry(.44, .44), print(128, 128, x => { x.font = '900 104px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = dark; x.fillStyle = '#fbf5e6'; x.strokeText(n, 64, 102); x.fillText(n, 64, 102); }));
// Joint tree: hips carry the legs and spine, the spine carries head, arms and tail.
function frame(hipY, legZ, armX, armY, armZ) {
  const g = new T.Group(), hips = pivot(g, 0, hipY, 0, true), spine = pivot(hips, 0, SY - hipY, 0, true), legs = [], arms = [];
  for (const s of [-1, 1]) { const up = pivot(hips, 0, 0, s * legZ, true), lo = pivot(up, 0, -.24, 0, true); legs.push({ up, lo }); const a = pivot(spine, armX, armY - SY, s * armZ, true), e = pivot(a, 0, -.24, 0, true); arms.push({ up: a, lo: e }); }
  return { g, hips, spine, legs, arms };
}
// Sidekick builds: [width, height, head size]
const BUILD = { cap: [1, 1, 1], quick: [.86, .97, 1], maker: [.94, 1.06, .97], heavy: [1.22, .98, 1.03] };
// An eye: white, iris, pupil and two glints, looking along +x and turned out a little
function eye(h, x, y, z, s, r, iris, white = 0xffffff, out = .12) {
  const e = pivot(h, x, y, z); e.rotation.y = -s * out; add(e, 's', white, 0, 0, 0, r * .8, r, r); add(e, 's', iris, r * .55, 0, 0, r * .3, r * .66, r * .66); add(e, 's', 0x0d0f14, r * .7, 0, 0, r * .22, r * .4, r * .4); add(e, 's', 0xffffff, r * .86, r * .28, -r * .2, r * .12, r * .19, r * .19); add(e, 's', 0xffffff, r * .88, -r * .24, r * .2, r * .07, r * .09, r * .09);
}

function raccoon(k, n) {
  const r = frame(.55, .19, 0, 1.2, .4), { g, spine, hips } = r, [w, , hs] = BUILD[k], coat = { cap: 0x949aa6, quick: 0xa89a8c, maker: 0x7f8796, heavy: 0x7a7480 }[k], F = fur(coat), D = fur(NIGHT), W = fur(CREAM), [kit, deep, shorts] = KIT[0], b = (kd, c, x, y, z, ...a) => add(spine, kd, c, x, y - SY, z, ...a);
  // jersey: chest over a round belly, a hoop, a V collar, side panels and a hem
  b('s', shirt(kit), .02, .94, 0, .42 * w, .38, .44 * w); b('s', shirt(kit), -.01, 1.12, 0, .35 * w, .34, .43 * w); b('t', deep, .01, .76, 0, .335 * w, .355 * w, .2, [PI / 2, 0, 0]);
  for (const s of [-1, 1]) { b('s', deep, .0, .98, s * .3 * w, .24, .3, .165 * w); b('b', CREAM, .27 * w, 1.29, s * .085, .13, .055, .16, [s * .75, 0, -.7]); }
  b('s', shiny(0xf7efd8), .335 * w, 1.13, .15, .03, .042, .036); // club badge
  add(hips, 's', shorts, 0, .05, 0, .375 * w, .24, .4 * w); b('t', CREAM, .01, .745, 0, .325 * w, .345 * w, .06, [PI / 2, 0, 0]);
  const no = number(n, '#5b2a06'); no.position.set(-.385 * w, 1.19 - SY, 0); no.rotation.y = -PI / 2; spine.add(no);
  // head
  const h = r.head = pivot(spine, .04, 1.42 - SY, 0, true), H = (kd, c, x, y, z, ...a) => add(h, kd, c, x, y + .2, z, ...a); h.scale.setScalar(hs);
  b('s', F, .02, 1.36, 0, .2, .14, .2); H('s', F, 0, .01, 0, .42, .385, .45); H('s', F, .1, -.12, 0, .33, .24, .41);
  for (const s of [-1, 1]) {
    H('s', W, .16, .13, s * .2, .27, .16, .2, [s * .25, 0, .1]); H('s', D, .19, .02, s * .23, .25, .155, .21, [s * -.35, 0, 0]); // pale brow over the mask
    H('s', W, .22, -.13, s * .22, .2, .12, .17); // cheeks
    for (const [y, l, a] of [[-.05, .2, .35], [-.16, .17, .8]]) H('k', y < -.1 ? W : F, -.02, y, s * .43, .1, l, .075, [s * (PI / 2 + a * .55), 0, 0]); // cheek fur
    H('s', F, -.06, .36, s * .3, .125, .19, .15, [s * .25, 0, 0]); H('s', D, -.07, .45, s * .325, .09, .1, .1); H('s', fur(0xd9b8ae), .02, .37, s * .305, .07, .12, .09, [s * .25, 0, 0]); // ears
    eye(h, .37, .27, s * .185, s, .128, { cap: 0x4f9b6a, quick: 0x9a5f2c, maker: 0x4a7fb5, heavy: 0x8a5a2a }[k]);
    H('s', D, .43, .2, s * .19, .05, .034, .115, [s * (k === 'maker' ? -.1 : -.3), 0, 0]); // brows
  }
  H('s', D, .31, .16, 0, .15, .24, .055, [0, 0, .35]); H('s', W, .35, -.12, 0, .23, .13, .17); H('s', shiny(0x15171d), .565, -.06, 0, .065, .052, .075); H('b', 0x3a2a2c, .53, -.17, 0, .06, .014, .1); H('b', 0x3a2a2c, .56, -.13, 0, .035, .07, .014);
  r.lids = pivot(h, .37, .4, 0, true); for (const s of [-1, 1]) add(r.lids, 's', D, .012, -.13, s * .185, .137, .14, .137);
  // a full, tapering, ringed tail
  const t1 = pivot(spine, -.32, .72 - SY, 0, true), t2 = pivot(t1, -.42, .3, 0, true); r.tail = [t1, t2]; const Z = [.15, .185, .21, .215, .2, .165, .11];
  Z.forEach((q, i) => { const c = i === 6 || i % 2 ? D : F, x = -.08 - i * .145, y = .02 + i * .1; i < 3 ? add(t1, 's', c, x, y, 0, .115, q, q, [0, 0, -.6]) : add(t2, 's', c, x + .42, y - .3, 0, i === 6 ? .14 : .115, q, q, [0, 0, -.6]); });
  limbs(r, F, D, w, 0);
  if (k === 'cap') { // top hat, monocle on a chain, cravat
    const q = pivot(h, -.04, .58, 0), Q = (...a) => add(q, ...a); q.rotation.set(.1, 0, .1); const felt = 0x7c1f2b; Q('c', felt, 0, .03, 0, .4, .045, .42); Q('t', 0x5c1520, 0, .035, 0, .385, .405, .1, [PI / 2, 0, 0]); Q('c', felt, 0, .24, 0, .25, .4, .26); Q('c', 0x95303d, 0, .435, 0, .265, .035, .275); Q('c', shiny(0xf5c542), 0, .1, 0, .262, .08, .272); Q('k', 0x59b7e8, .06, .33, .27, .05, .36, .025, [.35, 0, .3]);
    H('t', shiny(0xf5c542), .47, .07, .185, .145, .145, .1, [0, PI / 2 - .12, 0]); H('c', shiny(0xf5c542), .4, -.12, .33, .01, .28, .01, [.25, 0, .1]); b('s', CREAM, .3, 1.25, 0, .1, .09, .13); b('s', CREAM, .37, 1.14, 0, .07, .13, .1);
  }
  if (k === 'quick') { // headband and goggles
    H('t', 0x2b8d86, -.02, .2, 0, .36, .39, .28, [PI / 2, 0, 0]); for (const s of [-1, 1]) { H('c', shiny(0x20242e), .3, .3, s * .165, .135, .1, .135, [0, 0, -PI / 2 + .25]); H('c', shiny(0xf5c542), .345, .312, s * .165, .115, .03, .115, [0, 0, -PI / 2 + .25]); H('c', glow(0x8fdcf0), .358, .315, s * .165, .092, .03, .092, [0, 0, -PI / 2 + .25]); H('k', 0x2b8d86, -.5, .1 - s * .05, s * .07, .06, .34, .03, [s * .3, 0, 1.9]); }
  }
  if (k === 'maker') { b('t', 0xc4452f, .02, 1.37, 0, .26, .28, .32, [PI / 2, 0, 0]); b('s', 0xc4452f, .27, 1.33, .15, .09); b(rbox(.07, .4, .15, .03), 0xc4452f, .33, 1.12, .17, 1, 1, 1, [0, 0, .12]); b(rbox(.07, .3, .14, .03), 0xa83623, .3, 1.16, .27, 1, 1, 1, [.35, 0, .1]); for (const y of [.97, 1.03]) b('b', CREAM, .355, y, .17, .076, .025, .155, [0, 0, .12]); H('c', 0xf4e3b0, .22, .2, .46, .022, .34, .022, [0, 0, 1.25]); H('k', 0xe05a47, .39, .255, .46, .024, .06, .024, [0, 0, -1.9]); }
  if (k === 'heavy') { H('s', 0x44597a, -.05, .22, 0, .43, .27, .46); H('t', 0x35486a, -.03, .2, 0, .355, .375, .34, [PI / 2, 0, 0]); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; H('b', 0x53698c, -.03 + Math.cos(a) * .455, .2, Math.sin(a) * .48, .03, .13, .03, [0, -a, 0]); } H('s', CREAM, -.05, .51, 0, .12); H('b', shiny(0xf4ede0), .53, -.165, .055, .03, .075, .05); }
  rig(g); r.k = k === 'cap' ? 1.18 : BUILD[k][1]; return r;
}
function pigeon(k, n) {
  const r = frame(.55, .19, -.06, 1.2, .44), { g, spine, hips } = r, [w, , hs] = BUILD[k], body = { cap: 0xa3aec2, quick: 0xc2b2a0, maker: 0xb0c0cc, heavy: 0x858ea6 }[k], dark = { cap: 0x4d586e, quick: 0x7a6452, maker: 0x5c728a, heavy: 0x3d4458 }[k], F = fur(body), D = fur(dark), [kit, deep, shorts] = KIT[1], b = (kd, c, x, y, z, ...a) => add(spine, kd, c, x, y - SY, z, ...a);
  // a big proud chest in a shirt, with feathers showing at the back and a glossy neck
  b('s', F, -.1, .92, 0, .5 * w, .47, .45 * w); b('s', shirt(kit), .05, 1, 0, .47 * w, .43, .49 * w); b('s', shirt(kit), .1, 1.12, 0, .4 * w, .31, .43 * w); add(hips, 's', shorts, -.01, .08, 0, .4 * w, .21, .42 * w);
  for (const s of [-1, 1]) b('s', deep, .02, .98, s * .34 * w, .26, .33, .165 * w); b('s', shiny(0xf5c542), .49 * w, 1.12, .17, .02, .042, .036, [0, 0, .3]);
  b('s', shiny(0x2f9c86), .12, 1.37, 0, .265, .15, .275); b('s', shiny(0x7a5aa8), .12, 1.3, 0, .285, .1, .3); b('t', CREAM, .1, 1.255, 0, .25, .27, .16, [PI / 2, .12, 0]);
  const no = number(n, '#0e3247'); no.position.set(-.14 - .43 * w, 1.12 - SY, 0); no.rotation.set(0, -PI / 2, 0); no.rotateX(-.2); spine.add(no); b('s', shirt(kit), -.13, 1.07, 0, .43 * w, .35, .435 * w);
  // head
  const h = r.head = pivot(spine, .13, 1.44 - SY, 0, true), H = (kd, c, x, y, z, ...a) => add(h, kd, c, x + .03, y + .24, z, ...a); h.scale.setScalar(hs);
  H('s', D, 0, 0, 0, .31, .325, .3); H('s', D, .06, -.1, 0, .25, .22, .25);
  H('k', shiny(0xf59a45), .41, -.03, 0, .085, .3, .1, [0, 0, -PI / 2 - .12]); H('k', 0xd8702a, .36, -.1, 0, .06, .2, .08, [0, 0, -PI / 2 - .02]); for (const s of [-1, 1]) H('s', 0xfdf8ee, .3, .045, s * .05, .075, .06, .065);
  for (const s of [-1, 1]) {
    H('s', fur(0xe9e2d4), .12, .07, s * .215, .15, .16, .1); eye(h, .19, .32, s * .225, s, .122, { cap: 0xe8542f, quick: 0xf08a24, maker: 0xd9483a, heavy: 0xf0a024 }[k], 0xffd9a0, .75);
    H('b', D, .235, .2, s * .235, .13, .05, .1, [0, -s * .6, k === 'maker' ? .1 : -.35]); // stern brows
  }
  r.lids = pivot(h, .19, .45, 0, true); for (const s of [-1, 1]) add(r.lids, 's', D, .012, -.13, s * .225, .134, .134, .134);
  // tail fan
  const t1 = pivot(spine, -.5, .85 - SY, 0, true), t2 = pivot(t1, -.3, 0, 0, true); r.tail = [t1, t2]; add(t1, 's', D, -.08, .02, 0, .28, .09, .2, [0, 0, .25]);
  for (const q of [-2, -1, 0, 1, 2]) { const p = pivot(t2, .1, .03, q * .075); p.rotation.set(0, q * .2, .25); add(p, 's', q % 2 ? fur(0x66738c) : D, -.12, -.012 * Math.abs(q), 0, .27, .03, .075); add(p, 's', CREAM, -.34, -.012 * Math.abs(q), 0, .06, .032, .055); }
  limbs(r, 0xf08a3c, D, w, 1);
  if (k === 'cap') { // flat cap, whistle and a gold chain
    H('s', 0x34563f, -.05, .27, 0, .37, .15, .37, [0, 0, .08]); H('s', 0x3f6a4d, -.09, .31, 0, .28, .13, .29, [0, 0, .08]); H('s', 0x2b4534, .27, .22, 0, .2, .035, .24, [0, 0, -.12]); H('t', 0x263b2e, -.02, .22, 0, .285, .285, .22, [PI / 2, 0, 0]); H('s', 0x34563f, -.09, .44, 0, .045, .03, .045);
    b('t', shiny(0xf5c542), .3, 1.27, 0, .2, .25, .12, [0, PI / 2, .5]); b('s', shiny(0xf5c542), .53, 1.13, 0, .05, .095, .095); b('s', 0xd99a1c, .565, 1.13, 0, .03, .055, .055);
  }
  if (k === 'quick') { for (const q of [-1, 0, 1]) H('s', shiny(q ? 0xe05a47 : 0xf2783c), -.13 - Math.abs(q) * .05, .37, q * .09, .06, .21, .055, [q * .35, 0, .6]); H('t', 0xf1ecdf, 0, .13, 0, .275, .28, .26, [PI / 2, 0, 0]); H('t', 0xe05a47, 0, .135, 0, .285, .29, .08, [PI / 2, 0, 0]); }
  if (k === 'maker') { // specs and a bow tie
    for (const s of [-1, 1]) { const q = pivot(h, .22, .32, s * .25); q.rotation.y = -s * .75 + PI / 2; add(q, 't', shiny(0x20242e), 0, 0, .1, .13, .13, .075); H('c', shiny(0x20242e), .02, .09, s * .315, .014, .3, .014, [0, 0, PI / 2]); } H('b', shiny(0x20242e), .355, .1, 0, .03, .03, .2);
    b('s', 0xc4452f, .47, 1.2, 0, .055, .07, .07); for (const s of [-1, 1]) { b('k', 0xc4452f, .455, 1.2, s * .13, .055, .2, .115, [s * -PI / 2, 0, 0]); b('s', 0xa83623, .46, 1.2, s * .2, .04, .09, .03); }
  }
  if (k === 'heavy') { // hard hat with a lamp
    H('s', shiny(0xf0b52e), -.02, .2, 0, .35, .29, .35); H('c', 0xd9982b, .02, .19, 0, .38, .04, .37); for (const s of [-1, 0, 1]) H('t', 0xf7c94e, -.02, .2, s * .11, .27, .235 - Math.abs(s) * .012, .07); H(rbox(.1, .16, .18, .03), 0x20242e, .3, .33, 0); H('c', glow(0xfff3c4), .36, .33, 0, .065, .03, .065, [0, 0, -PI / 2]);
  }
  rig(g); r.k = k === 'cap' ? 1.18 : BUILD[k][1]; return r;
}
function limbs(r, leg, arm, w, tm) {
  const [kit, deep, shorts] = KIT[tm];
  r.legs.forEach(({ up, lo }, i) => { const s = i ? 1 : -1; up.position.z *= w;
    add(up, 'q', shorts, 0, -.06, s * .01, tm ? .15 : .175, .2, tm ? .15 : .175); add(up, 'c', CREAM, 0, -.15, s * .01, tm ? .152 : .177, .03, tm ? .152 : .177);
    if (tm) { // bird legs with striped socks and three toes
      add(up, pill(.06, .14), leg, 0, -.16, 0); add(lo, 's', leg, 0, 0, 0, .07); add(lo, pill(.05, .14), leg, 0, -.1, 0); add(lo, 'c', kit, 0, -.08, 0, .072, .12, .072); add(lo, 'c', CREAM, 0, -.05, 0, .076, .025, .076);
      for (const q of [-1, 0, 1]) { add(lo, 's', leg, .12, -.232, q * .1, .17, .05, .055, [0, -q * .42, 0]); add(lo, 's', 0x3a2a20, .27 - Math.abs(q) * .02, -.24, q * .165, .045, .03, .03, [0, -q * .42, 0]); } add(lo, 's', leg, -.09, -.235, 0, .1, .045, .045);
    } else { // socks and boots
      add(up, pill(.115, .12), leg, 0, -.14, 0); add(lo, pill(.108, .12), 0xf4efe2, 0, -.08, 0); for (const y of [-.035, -.085]) add(lo, 'c', kit, 0, y, 0, .113, .026, .113);
      add(lo, 's', shiny(NIGHT), .02, -.19, 0, .135, .1, .125); add(lo, 's', shiny(NIGHT), .14, -.215, 0, .17, .08, .125); add(lo, 's', 0xf4efe2, .1, -.262, 0, .225, .035, .135); add(lo, 'b', kit, .06, -.17, s * .115, .13, .03, .03, [0, 0, .5]); add(lo, 'b', 0xf4efe2, .13, -.14, 0, .1, .02, .07, [0, 0, -.45]);
    }
  });
  r.arms.forEach(({ up, lo }, i) => { const s = i ? 1 : -1; up.position.z *= w;
    if (tm) { // wings: sleeve, then two rows of layered feathers
      add(up, 's', kit, -.01, -.04, s * .02, .17, .15, .1); add(up, 's', arm, -.05, -.14, s * .05, .2, .2, .08); add(lo, 's', arm, -.07, -.08, s * .05, .19, .2, .07);
      for (const q of [0, 1, 2, 3]) add(lo, 's', q % 2 ? arm : fur(0x66738c), -.03 - q * .065, -.27 + q * .055, s * (.05 + q * .006), .075, .17, .04, [0, 0, -.25 - q * .2]); for (const q of [0, 1]) add(lo, 's', 0x232836, -.06, -.06 - q * .1, s * .115, .15, .022, .02, [0, 0, .12]); // the two wing bars
    } else { // short sleeve with a cuff, forearm, and a paw with a thumb and three fingers
      add(up, 's', kit, 0, -.02, s * .01, .15, .14, .135); add(up, 'q', kit, 0, -.09, s * .03, .135, .15, .13, [s * .12, 0, 0]); add(up, 'c', CREAM, 0, -.16, s * .038, .137, .028, .133, [s * .12, 0, 0]); add(up, pill(.08, .1), arm, 0, -.19, s * .035); add(lo, pill(.08, .12), arm, 0, -.07, s * .03);
      add(lo, 's', arm, .01, -.2, s * .03, .105, .1, .085); for (const q of [-1, 0, 1]) add(lo, pill(.034, .06, 5), arm, .035 + q * .055, -.29, s * .02, 1, 1, 1, [0, 0, .12 + q * .2]); add(lo, pill(.034, .05, 5), arm, .1, -.2, s * -.03, 1, 1, 1, [0, 0, .8]);
    } });
}
function vending(tm) {
  const r = frame(.5, .19, 0, 1.6, .74), { g, spine } = r, c = COLORS[tm], deep = KIT[tm][1], NAVY = 0x20242e, M = shiny(0xaab4bd), b = (kd, col, x, y, z, ...a) => add(spine, kd, col, x, y - SY, z, ...a);
  // cabinet, trim, and a door with a lit window
  b(rbox(.86, 2.2, 1.36, .1), shiny(c), 0, 1.25, 0); b(rbox(.92, .2, 1.42, .06), deep, 0, .25, 0); b(rbox(.92, .13, 1.42, .05), CREAM, 0, 2.31, 0); b(rbox(.06, 1.26, .98, .03), M, .42, 1.42, -.13); b(rbox(.05, 1.16, .88, .03), NAVY, .44, 1.42, -.13);
  b('b', glow(0x35506a), .468, 1.42, -.13, .012, 1.08, .8); b(rbox(.07, .28, .84, .04), M, .42, .56, -.12); b(rbox(.05, .2, .74, .03), 0x14171e, .45, .56, -.12); b('b', 0x3a4350, .47, .63, -.12, .03, .04, .7);
  const cans = [0xe05a47, 0x7bd389, 0xf4efe2, 0xf2ae2e];
  for (let i = 0; i < 3; i++) { b('b', 0x8c98a4, .475, .905 + i * .36, -.13, .05, .02, .8); for (let k = 0; k < 4; k++) { const z = -.43 + k * .2; b('c', glow(cans[(i + k) % 4]), .475, 1.02 + i * .36, z, .066, .2, .066); b('c', shiny(0xd5dbe0), .475, 1.13 + i * .36, z, .058, .025, .058); b('b', glow(0xffffff), .54, 1.0 + i * .36, z, .012, .06, .07); } }
  for (const [z, y, l] of [[-.3, 1.5, .8], [-.17, 1.38, .55]]) b('b', glow(0x7f97ad), .546, y, z, .006, l, .035, [.42, 0, 0]); // glare on the glass
  // pay panel, side vents, feet bolts, and a round 1 on the back
  b(rbox(.05, .72, .2, .03), 0xf4efe2, .43, 1.42, .52); b('s', shiny(0xe05a47), .46, 1.62, .52, .05); b('s', glow(0x7dffa6), .46, 1.5, .52, .025); b('b', NAVY, .457, 1.38, .52, .02, .12, .03); for (let i = 0; i < 6; i++) b('b', NAVY, .457, 1.26 - (i / 2 | 0) * .06, .49 + i % 2 * .06, .02, .035, .035);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b(rbox(.42, .035, .03, .012), deep, -.05, 1.96 - i * .09, s * .685);
  const no = number(1, tm ? '#0e3247' : '#5b2a06'); no.scale.setScalar(1.9); no.position.set(-.437, 1.5 - SY, 0); no.rotation.y = -PI / 2; spine.add(no); b(rbox(.03, .5, .9, .012), deep, -.43, .75, 0); for (let i = 0; i < 4; i++) b('b', NAVY, -.445, .6 + i * .1, 0, .02, .03, .7);
  // face up on the header
  const h = r.head = pivot(spine, .46, 2.12 - SY, 0, true); for (const s of [-1, 1]) { eye(h, .03, 0, s * .25, s, .165, tm ? 0x2f7fc0 : 0xb5651d); add(h, rbox(.08, .07, .3, .025), deep, .13, .2, s * .25, 1, 1, 1, [s * -.25, 0, 0]); } add(h, 'b', NAVY, .045, -.17, 0, .02, .025, .16);
  r.lids = pivot(h, .03, .17, 0, true); for (const s of [-1, 1]) add(r.lids, 's', shiny(c), .012, -.17, s * .25, .16, .18, .18);
  for (const { up, lo } of r.legs) { up.position.z *= 1.6; add(up, pill(.11, .16), NAVY, 0, -.1, 0); add(lo, pill(.1, .12), 0xf4efe2, 0, -.06, 0); add(lo, 'c', c, 0, -.03, 0, .105, .035, .105); add(lo, 's', shiny(0xe05a47), .04, -.17, 0, .17, .12, .17); add(lo, 's', shiny(0xe05a47), .18, -.195, 0, .19, .095, .165); add(lo, 's', 0xf4efe2, .13, -.255, 0, .26, .04, .175); }
  r.arms.forEach(({ up, lo }, i) => { const s = i ? 1 : -1; lo.position.y = -.42; add(up, 'c', M, 0, 0, s * -.04, .17, .1, .17, [PI / 2, 0, 0]); add(up, 's', NAVY, 0, 0, s * .02, .14); for (let j = 0; j < 5; j++) add(up, 't', j % 2 ? 0x2d333f : 0x3d4553, 0, -.1 - j * .075, 0, .085, .085, .14, [PI / 2, 0, 0]); add(up, pill(.08, .3), NAVY, 0, -.22, 0); add(lo, pill(.085, .2), NAVY, 0, -.12, 0);
    add(lo, 'c', c, 0, -.25, 0, .135, .08, .135); add(lo, 's', 0xfaf5e8, 0, -.4, 0, .19, .18, .13); for (const q of [-1, 0, 1]) add(lo, pill(.068, .1), 0xfaf5e8, q * .115, -.58, 0, 1, 1, 1, [0, 0, q * .16]); add(lo, pill(.066, .1), 0xfaf5e8, .2, -.4, s * -.03, 1, 1, 1, [0, 0, .8]); add(lo, 's', c, 0, -.4, s * .11, .1, .1, .04); });
  rig(g); r.k = 1; r.tail = null; return r;
}
const KINDS = ['cap', 'quick', 'maker', 'heavy'], NUM = [10, 7, 9, 4];
export const makePlayer = i => { const tm = i / 5 | 0, k = i % 5; return k === 4 ? vending(tm) : (tm ? pigeon : raccoon)(KINDS[k], NUM[k]); };
