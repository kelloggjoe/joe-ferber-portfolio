// Icosphere grids. Level k's vertices are the first vertices of level k+1, so fields move between levels cheaply.
export const R_PLANET = 6.371e6;
const cache = [];

export function grid(level) {
  if (cache[level]) return cache[level];
  let pos, faces, parents = null;
  if (level === 0) {
    const p = (1 + Math.sqrt(5)) / 2, v = [-1,p,0, 1,p,0, -1,-p,0, 1,-p,0, 0,-1,p, 0,1,p, 0,-1,-p, 0,1,-p, p,0,-1, p,0,1, -p,0,-1, -p,0,1], l = Math.sqrt(1 + p * p);
    pos = Float64Array.from(v, (x) => x / l);
    faces = Uint32Array.from([0,11,5, 0,5,1, 0,1,7, 0,7,10, 0,10,11, 1,5,9, 5,11,4, 11,10,2, 10,7,6, 7,1,8, 3,9,4, 3,4,2, 3,2,6, 3,6,8, 3,8,9, 4,9,5, 2,4,11, 6,2,10, 8,6,7, 9,8,1]);
  } else {
    const g = grid(level - 1), n0 = g.n, n = n0 * 4 - 6, seen = new Map();
    pos = new Float64Array(n * 3); pos.set(g.pos);
    faces = new Uint32Array(g.faces.length * 4);
    parents = new Uint32Array((n - n0) * 2);
    let next = n0;
    const mid = (a, b) => {
      const k = a < b ? a * 262144 + b : b * 262144 + a;
      let m = seen.get(k);
      if (m !== undefined) return m;
      m = next++; seen.set(k, m);
      const x = pos[a * 3] + pos[b * 3], y = pos[a * 3 + 1] + pos[b * 3 + 1], z = pos[a * 3 + 2] + pos[b * 3 + 2], l = Math.sqrt(x * x + y * y + z * z);
      pos[m * 3] = x / l; pos[m * 3 + 1] = y / l; pos[m * 3 + 2] = z / l;
      parents[(m - n0) * 2] = a; parents[(m - n0) * 2 + 1] = b;
      return m;
    };
    for (let f = 0, o = 0; f < g.faces.length; f += 3) {
      const a = g.faces[f], b = g.faces[f + 1], c = g.faces[f + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      for (const i of [a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca]) faces[o++] = i;
    }
  }
  const n = pos.length / 3, nbr = new Int32Array(n * 6).fill(-1), deg = new Uint8Array(n), area = new Float64Array(n), lat = new Float64Array(n);
  for (let f = 0; f < faces.length; f += 3) {
    for (let k = 0; k < 3; k++) { const a = faces[f + k], b = faces[f + (k + 1) % 3]; nbr[a * 6 + deg[a]++] = b; }
    const [a, b, c] = [faces[f] * 3, faces[f + 1] * 3, faces[f + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const s = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    area[a / 3] += s; area[b / 3] += s; area[c / 3] += s;
  }
  let sum = 0; for (let i = 0; i < n; i++) { sum += area[i]; lat[i] = Math.asin(Math.max(-1, Math.min(1, pos[i * 3 + 1]))); }
  for (let i = 0; i < n; i++) area[i] *= 4 * Math.PI / sum; // steradians
  return (cache[level] = { level, n, pos, faces, parents, nbr, deg, area, lat, spacing: Math.sqrt(4 * Math.PI / n * 2 / Math.sqrt(3)) });
}

// Fine field from the next coarser one.
export function prolong(fine, src, out) {
  const p = fine.parents, n0 = fine.n - p.length / 2;
  for (let i = 0; i < n0; i++) out[i] = src[i];
  for (let i = n0, k = 0; i < fine.n; i++, k += 2) out[i] = (src[p[k]] + src[p[k + 1]]) * 0.5;
  return out;
}

// Coarse field from the next finer one.
export function restrict(fine, src, out, n) {
  const { nbr, deg } = fine;
  for (let i = 0; i < n; i++) {
    let s = src[i] * 2; const d = deg[i];
    for (let k = 0; k < d; k++) s += src[nbr[i * 6 + k]];
    out[i] = s / (d + 2);
  }
  return out;
}

// Nearest cell to a unit direction, walking downhill from a starting cell.
export function nearest(g, x, y, z, from = 0) {
  let i = from, best = g.pos[i * 3] * x + g.pos[i * 3 + 1] * y + g.pos[i * 3 + 2] * z;
  for (;;) {
    let j = -1;
    for (let k = 0; k < g.deg[i]; k++) {
      const c = g.nbr[i * 6 + k], d = g.pos[c * 3] * x + g.pos[c * 3 + 1] * y + g.pos[c * 3 + 2] * z;
      if (d > best) { best = d; j = c; }
    }
    if (j < 0) return i;
    i = j;
  }
}
