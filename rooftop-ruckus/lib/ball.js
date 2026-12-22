// The match ball: twelve black panels and twenty white ones, laid out like a real football, with stitched seams between them.
import { T, toon, ink } from './kit.js?v=18';
const R = .37;
function panels() {
  const g = (1 + 5 ** .5) / 2, five = [], six = [], put = (l, x, y, z) => { const n = Math.hypot(x, y, z); l.push([x / n, y / n, z / n]); };
  for (const a of [-1, 1]) for (const b of [-1, 1]) { put(five, 0, a, b * g); put(five, a, b * g, 0); put(five, b * g, 0, a); put(six, 0, a / g, b * g); put(six, a / g, b * g, 0); put(six, b * g, 0, a / g); for (const c of [-1, 1]) put(six, a, b, c); }
  return { five, six };
}
function skins() {
  const W = 768, H = 384, { five, six } = panels(), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, A = mk(), B = mk(), a = A.getContext('2d'), b = B.getContext('2d'), P = a.createImageData(W, H), Q = b.createImageData(W, H), mix = (u, v, t) => u + (v - u) * t, st = (e, f, x) => { x = Math.max(0, Math.min(1, (x - e) / (f - e))); return x * x * (3 - 2 * x); };
  for (let j = 0; j < H; j++) { const th = (j + .5) / H * Math.PI, y = Math.cos(th), s = Math.sin(th); for (let i = 0; i < W; i++) {
    const ph = (i + .5) / W * Math.PI * 2, x = -Math.cos(ph) * s, z = Math.sin(ph) * s; let m = -9, n = -9, dark = 0;
    // each panel is a flat cut through the ball; the deepest cut at this point is the panel it belongs to
    for (const c of five) { const d = (x * c[0] + y * c[1] + z * c[2]) / .9393; if (d > m) { n = m; m = d; dark = 1; } else if (d > n) n = d; }
    for (const c of six) { const d = (x * c[0] + y * c[1] + z * c[2]) / .9149; if (d > m) { n = m; m = d; dark = 0; } else if (d > n) n = d; }
    const e = m - n, seam = 1 - st(.004, .016, e), k = (j * W + i) * 4, col = dark ? [20, 24, 38] : [255, 255, 255], sc = [96, 106, 132];
    for (let q = 0; q < 3; q++) P.data[k + q] = mix(col[q], dark ? 9 : sc[q], seam); P.data[k + 3] = 255; const h = 255 * st(0, .07, e); Q.data[k] = Q.data[k + 1] = Q.data[k + 2] = h; Q.data[k + 3] = 255;
  } }
  a.putImageData(P, 0, 0); b.putImageData(Q, 0, 0); const map = new T.CanvasTexture(A), bump = new T.CanvasTexture(B); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; map.generateMipmaps = true; return { map, bump };
}
export function makeBall() {
  const { map, bump } = skins(), geo = new T.SphereGeometry(R, 40, 28), out = new T.Group(), m = toon({ map, bumpMap: bump, bumpScale: 1.6 });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `vec3 vw = normalize(vViewPosition); float rim = pow(1. - clamp(dot(vw, normal), 0., 1.), 3.);
#if NUM_DIR_LIGHTS > 0
      vec3 hv = normalize(directionalLights[0].direction + vw); outgoingLight += vec3(1.) * smoothstep(.95, .985, dot(normalize(vNormal), hv)) * .5;
#endif
      outgoingLight = max(outgoingLight, diffuseColor.rgb * .5) + vec3(.42, .62, .8) * smoothstep(.4, .8, rim) * .25;
#include <opaque_fragment>`); };
  const ball = new T.Mesh(geo, m); ball.castShadow = true; const g2 = geo.clone(), n = geo.attributes.position.count; g2.setAttribute('grow', g2.attributes.normal.clone()); g2.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3).fill(.35), 3)); out.add(ball, new T.Mesh(g2, ink)); out.inner = ball;
  Object.assign(out, { spin: new T.Quaternion(), w: new T.Vector3(), at: new T.Vector3(1e3, 0, 0), sq: 0, sv: 0, vy: 0 }); return out;
}
const q = new T.Quaternion(), a = new T.Quaternion(), v = new T.Vector3(), X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0);
// Turns it exactly as far as it travels while it's on the floor. In the air it keeps whatever spin it left with.
export function rollBall(o, b, dt) {
  const dx = b.x - o.at.x, dz = b.z - o.at.z, D = Math.hypot(dx, dz), jump = D > 4; o.position.set(b.x, b.y + R - .35, b.z); o.at.set(b.x, b.y, b.z);
  const held = b.owner && (b.owner.keeper || b.owner.state === 'air' || b.owner.state === 'leap');
  if (dt > 0 && !jump) {
    const vx = dx / dt, vz = dz / dt, sp = D / dt, w = o.w;
    if (held) w.multiplyScalar(Math.exp(-dt * 14));
    else if (b.y < .42) { const k = 1 - Math.exp(-dt * 30); w.x += (vz / R - w.x) * k; w.z += (-vx / R - w.z) * k; w.y += ((b.spin || 0) * -4 - w.y) * k; }
    else { const f = (b.top || 0) < 0 ? -.35 : .45, k = 1 - Math.exp(-dt * (o.air ? .8 : 40)); w.x += (vz / R * f - w.x) * k; w.z += (-vx / R * f - w.z) * k; w.y += ((b.spin || 0) * -12 - w.y) * k; }
    o.air = b.y >= .42 && !held;
    // Any faster than this and the panels appear to turn backwards on a 60 a second screen.
    const r = w.length(), step = Math.min(r * dt, .5); if (r > .01) { q.setFromAxisAngle(v.copy(w).divideScalar(r), step); o.spin.premultiply(q); }
    // squashes on a bounce, stretches at speed
    const hit = o.vy < -3 && b.vy > .5; if (hit) o.sv = Math.min(9, -o.vy * .8); o.sv += (-o.sq * 700 - o.sv * 26) * dt; o.sq += o.sv * dt; o.vy = b.vy || 0;
    const s3 = Math.hypot(sp, b.vy || 0), long = 1 + Math.max(0, Math.min(.22, (s3 - 24) * .008)) * (held || b.owner ? 0 : 1), flat = Math.max(-.12, Math.min(.26, o.sq));
    if (Math.abs(flat) > .015) { a.identity(); o.scale.set(1 + flat * .5, 1 - flat, 1 + flat * .5); }
    else { if (long > 1.005) a.setFromUnitVectors(X, v.set(vx, b.vy || 0, vz).normalize()); else a.identity(); o.scale.set(long, 1 / Math.sqrt(long), 1 / Math.sqrt(long)); }
    o.quaternion.copy(a); o.inner.quaternion.copy(a).invert().multiply(o.spin);
  }
}
