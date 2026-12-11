// Chicago radar: turns NEXRAD mosaic tiles into rain around a point.
// Tiles come from the Iowa Environmental Mesonet, whose N0Q palette maps 1:1 to dBZ.

export const VIEW = { lat: 41.884, lon: -87.585 }; // just offshore, looking west at downtown
export const ZOOM = 6;
export const TILES = { x0: 15, y0: 23, nx: 2, ny: 2 };
export const RASTER = 512;
const HOST = "https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913";

// N0Q palette entries 90..203: 13 to 69.5 dBZ in half steps. Anything weaker is mostly clutter.
const RAMP_START = 90;
const RAMP = "518bbb5699c3599fc75ba6cb5eadcf60b4d462bbd865c2dc67c9e06ad0e46fd6e868d6d759d6b352d6a24bd69043d67e3cd66d35d65b11d51811d11710cd1710c81610c4160fbc150fb7140eb3140eaf130eab130da6120da2120d9e110c99110c95100c91100b880f0b840e0a800e0a7c0d0a770d09730c096f0c096b0b08660b08620a095e09327308467d085b88076f9207849d0698a806adb205c1bd05d6c704ead204ffe200ffd800ffd300ffce00ffc900ffc400ffc000ffbb00ffb600ffb100ffac00ffa700ffa200ff9900ff9400ff8f00ff8a00ff8500ff8000ff0000f80000f10000ea0000e30000d50000cd0000c60000bf0000b80000b10000aa0000a300009b00009400008d00007f0000780000710000fffffffff5ffffeaffffdfffffd4ffffc9ffffbeffffb3ffff9dffff92ffff75fffc6bfdf960faf656f7f34bf4f040f1ed36efea2bece720e9e10be3b200ff";

const table = new Map();
for (let i = 0; i * 6 < RAMP.length; i++) table.set(parseInt(RAMP.slice(i * 6, i * 6 + 6), 16), -32 + (RAMP_START + i) / 2);
const entries = [...table].map(([k, v]) => [k >> 16, (k >> 8) & 255, k & 255, v]);

// Exact match first. Some browsers add noise to canvas reads, so allow a near miss.
const misses = new Map();
export function dbzOf(r, g, b, a = 255) {
  if (a < 128) return 0;
  const key = (r << 16) | (g << 8) | b;
  const hit = table.get(key) ?? misses.get(key);
  if (hit !== undefined) return hit;
  let best = 0, bd = 60;
  for (const [er, eg, eb, v] of entries) {
    const d = (er - r) ** 2 + (eg - g) ** 2 + (eb - b) ** 2;
    if (d < bd) { bd = d; best = v; }
  }
  misses.set(key, best);
  return best;
}

export function project(lat, lon) {
  const n = 2 ** ZOOM * 256, s = Math.sin((lat * Math.PI) / 180);
  return [
    ((lon + 180) / 360) * n - TILES.x0 * 256,
    (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - TILES.y0 * 256,
  ];
}
// Bearing in degrees clockwise from north, distance in km.
export function destination(bearing, km, from = VIEW) {
  const t = (bearing * Math.PI) / 180;
  return [
    from.lat + (km * Math.cos(t)) / 111.2,
    from.lon + (km * Math.sin(t)) / (111.2 * Math.cos((from.lat * Math.PI) / 180)),
  ];
}
export const KM_PER_PX = (40075 * Math.cos((VIEW.lat * Math.PI) / 180)) / (2 ** ZOOM * 256);

// Reflectivity to paint: 0 under drizzle, 1 for a severe core.
export function strength(dbz) {
  const t = Math.min(1, Math.max(0, (dbz - 11) / 33));
  return t * t * (3 - 2 * t) * 0.8 + t * 0.2;
}

export function tileUrls(minutesAgo = 0) {
  const m = Math.round(minutesAgo / 5) * 5;
  const base = m ? `${HOST}-m${String(m).padStart(2, "0")}m` : HOST;
  const out = [];
  for (let j = 0; j < TILES.ny; j++) for (let i = 0; i < TILES.nx; i++)
    out.push({ url: `${base}/${ZOOM}/${TILES.x0 + i}/${TILES.y0 + j}.png`, x: i * 256, y: j * 256 });
  return out;
}

// RGBA bytes to a dBZ raster.
export function decode(rgba) {
  const out = new Float32Array(rgba.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = dbzOf(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], rgba[i * 4 + 3]);
  return despeckle(out);
}

// Wind farms and ground clutter show up as lone pixels that never move. Real rain comes in patches.
export function despeckle(r) {
  const N = RASTER, out = new Float32Array(r.length);
  for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) {
    const v = r[y * N + x];
    if (!v) continue;
    let n = 0;
    for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) if (r[(y + q) * N + x + p]) n++;
    if (n >= 13) out[y * N + x] = v;
  }
  return out;
}

export const NAZ = 180, NDIST = 26, MAXKM = 150;
export const ringKm = (i) => 1 + (MAXKM - 1) * (i / (NDIST - 1)) ** 1.6;

// Polar grid of rain strength around the viewer. `shift` moves the storms by [dx, dy] km (east, north).
export function polar(raster, shift = [0, 0]) {
  const g = new Float32Array(NAZ * NDIST);
  for (let a = 0; a < NAZ; a++) for (let d = 0; d < NDIST; d++) {
    let sum = 0, n = 0, max = 0;
    for (let s = -1; s <= 1; s++) for (let q = -1; q <= 1; q++) {
      const km = Math.max(0, ringKm(d) + q * 1.5), [la, lo] = destination((a + s / 3) * 2, km);
      const [x0, y0] = project(la, lo);
      const x = Math.round(x0 - shift[0] / KM_PER_PX), y = Math.round(y0 + shift[1] / KM_PER_PX);
      if (x < 0 || y < 0 || x >= RASTER || y >= RASTER) continue;
      const v = strength(raster[y * RASTER + x]);
      sum += v; n++; if (v > max) max = v;
    }
    g[a * NDIST + d] = n ? (sum / n) * 0.45 + max * 0.55 : 0;
  }
  return g;
}

export function samplePolar(g, bearing, km) {
  const a = (((bearing / 2) % NAZ) + NAZ) % NAZ;
  const d = Math.min(NDIST - 1.001, ((Math.max(1, km) - 1) / (MAXKM - 1)) ** (1 / 1.6) * (NDIST - 1));
  const a0 = Math.floor(a), a1 = (a0 + 1) % NAZ, d0 = Math.floor(d), fa = a - a0, fd = d - d0;
  const at = (i, j) => g[i * NDIST + j];
  return (at(a0, d0) * (1 - fa) + at(a1, d0) * fa) * (1 - fd) + (at(a0, d0 + 1) * (1 - fa) + at(a1, d0 + 1) * fa) * fd;
}

// Average strength within a few km: how hard it's raining on the city.
export function overhead(g) {
  let s = 0, n = 0;
  for (let a = 0; a < NAZ; a++) for (let d = 0; ringKm(d) <= 7; d++) { s += g[a * NDIST + d]; n++; }
  return s / n;
}

// Nearest echo of `min` dBZ or more, ignoring specks.
export function nearestRain(raster, min = 15, maxKm = 160) {
  for (let km = 1; km <= maxKm; km += 2) {
    const steps = Math.max(8, Math.ceil((2 * Math.PI * km) / 2));
    for (let i = 0; i < steps; i++) {
      const bearing = (i / steps) * 360, [px, py] = project(...destination(bearing, km));
      const x = Math.round(px), y = Math.round(py);
      if (x < 1 || y < 1 || x >= RASTER - 1 || y >= RASTER - 1 || raster[y * RASTER + x] < min) continue;
      let n = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) if (raster[(y + q) * RASTER + x + p] >= min) n++;
      if (n >= 5) return { km, bearing, dbz: raster[y * RASTER + x] };
    }
  }
  return null;
}

// Storm motion in km/h [east, north], from block matching two rasters. Null when there's too little rain to tell.
export function motion(now, before, minutes) {
  const S = 4, N = RASTER / S;
  const shrink = (r) => {
    const o = new Float32Array(N * N);
    for (let y = 0; y < RASTER; y++) for (let x = 0; x < RASTER; x++) o[((y / S) | 0) * N + ((x / S) | 0)] += strength(r[y * RASTER + x]) / (S * S);
    return o;
  };
  const a = shrink(before), b = shrink(now);
  let mass = 0;
  for (const v of b) mass += v;
  if (mass < 6) return null;
  const kmCell = KM_PER_PX * S, R = Math.ceil(((110 * minutes) / 60) / kmCell);
  let best = -1, bx = 0, by = 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    let num = 0, ea = 0, eb = 0;
    for (let y = R; y < N - R; y++) for (let x = R; x < N - R; x++) {
      const p = a[(y - dy) * N + x - dx], q = b[y * N + x];
      num += p * q; ea += p * p; eb += q * q;
    }
    const score = ea && eb ? num / Math.sqrt(ea * eb) : 0;
    if (score > best) { best = score; bx = dx; by = dy; }
  }
  if (best < 0.35) return null;
  return [(bx * kmCell * 60) / minutes, (-by * kmCell * 60) / minutes];
}

const POINTS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
export const compass = (deg) => POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

// A made-up squall line crossing the city from the west, for the sample weathers. `km` is its distance west.
export function squall(km, power = 1) {
  const r = new Float32Array(RASTER * RASTER), [cx, cy] = project(VIEW.lat, VIEW.lon);
  for (let y = 0; y < RASTER; y++) for (let x = 0; x < RASTER; x++) {
    const ex = (x - cx) * KM_PER_PX, ny = (cy - y) * KM_PER_PX;
    const bow = -km + (ny * ny) / 900 * -0.35 + 5 * Math.sin(ny / 9) + 8 * Math.sin(ny / 23 + 1) + 3 * Math.sin(ny / 4);
    const d = ex - bow;
    const lead = d > 0 ? Math.exp(-((d / 5) ** 2)) : Math.exp(-((d / 26) ** 2));
    const cells = 0.72 + 0.28 * Math.sin(ny / 7 + 2) * Math.cos(ny / 17 + ex / 14);
    const len = Math.exp(-((ny / 85) ** 4));
    r[y * RASTER + x] = 58 * lead * cells * len * power;
  }
  return r;
}
