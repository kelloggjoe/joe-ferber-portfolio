// Seeded starting terrain. Integer hashing and square roots only, so a seed gives the same land in every browser.
const hash = (x, y, z, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export function noise(x, y, z, s) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = fade(x - i), v = fade(y - j), w = fade(z - k);
  const L = (a, b, t) => a + (b - a) * t, H = (a, b, c) => hash(i + a, j + b, k + c, s);
  return L(L(L(H(0,0,0), H(1,0,0), u), L(H(0,1,0), H(1,1,0), u), v), L(L(H(0,0,1), H(1,0,1), u), L(H(0,1,1), H(1,1,1), u), v), w) * 2 - 1;
}
export function fbm(x, y, z, s, oct) {
  let a = 1, f = 1, r = 0, t = 0;
  for (let o = 0; o < oct; o++) { r += a * noise(x * f, y * f, z * f, s + o * 17); t += a; a *= 0.52; f *= 2.03; }
  return r / t;
}

export const START_WATER = 2600; // m, if spread over the whole planet
export function terrain(g, seed, landShare = 0.34) {
  const { n, pos, area } = g, c = new Float64Array(n), h = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const wx = noise(x * 2, y * 2, z * 2, seed + 91), wy = noise(x * 2, y * 2, z * 2, seed + 92), wz = noise(x * 2, y * 2, z * 2, seed + 93);
    c[i] = fbm(x * 1.5 + wx * 0.35, y * 1.5 + wy * 0.35, z * 1.5 + wz * 0.35, seed, 7);
  }
  const t = Float64Array.from(c).sort()[Math.floor(n * (1 - landShare))];
  let vol = 0;
  for (let i = 0; i < n; i++) {
    const d = c[i] - t;
    if (d > 0) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const r = 1 - Math.abs(fbm(x * 2.2, y * 2.2, z * 2.2, seed + 400, 4)) * 2.6, m = Math.max(0, r), inland = Math.min(1, d / 0.1);
      h[i] = 30 + 1500 * Math.min(1.2, d / 0.35) + inland * m * m * (4200 + 1500 * noise(x * 14, y * 14, z * 14, seed + 7));
    } else { h[i] = -60 - 4600 * Math.min(1.2, -d / 0.4) ** 0.8; vol -= h[i] * area[i]; }
  }
  const k = START_WATER * 4 * Math.PI / vol;
  for (let i = 0; i < n; i++) if (h[i] < 0) h[i] *= k;
  return h;
}
