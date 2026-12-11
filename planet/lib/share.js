// A planet as a short string: seed, settings and edits. Four bytes an edit.
const TOOLS = ["raise", "lower", "smooth", "asteroid", "volcano"];
export const KM_STEP = 20, M_STEP = 70, MAX_EDITS = 3000;
// Each edit is { tool, cell, km, n }: n counts 70 m steps for brushes; km is the asteroid's diameter for impacts.

export function addEdit(list, e) {
  const last = list[list.length - 1];
  if (last && last.tool === e.tool && last.cell === e.cell && last.km === e.km && last.n + e.n <= 31 && e.tool !== "asteroid" && e.tool !== "volcano") last.n += e.n;
  else list.push({ ...e });
}
export function encode({ seed, p, edits }) {
  const list = edits.slice(0, MAX_EDITS), b = new Uint8Array(18 + list.length * 4), v = new DataView(b.buffer);
  v.setUint8(0, 1); v.setUint32(1, seed); v.setUint16(5, Math.round(p.tilt * 2)); v.setUint16(7, p.day); v.setUint8(9, p.spin < 0 ? 1 : 0);
  v.setUint16(10, p.sun); v.setUint16(12, p.co2); v.setUint16(14, p.water); v.setUint16(16, Math.round(p.gravity * 10));
  list.forEach((e, i) => { const o = 18 + i * 4; v.setUint8(o, TOOLS.indexOf(e.tool) << 5 | Math.min(31, e.n)); v.setUint8(o + 1, e.tool === "asteroid" ? e.km : e.km / KM_STEP); v.setUint16(o + 2, e.cell); });
  let s = ""; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const within = (x, a, b) => Math.min(b, Math.max(a, x));
export function decode(text) {
  try {
    const s = atob(text.replace(/-/g, "+").replace(/_/g, "/")), b = Uint8Array.from(s, (c) => c.charCodeAt(0)), v = new DataView(b.buffer);
    if (b[0] !== 1 || b.length < 18) return null;
    const p = { tilt: within(v.getUint16(5) / 2, 0, 90), day: within(v.getUint16(7), 6, 480), spin: v.getUint8(9) ? -1 : 1, sun: within(v.getUint16(10), 50, 150), co2: within(v.getUint16(12), 10, 10000), water: within(v.getUint16(14), 0, 6000), gravity: within(v.getUint16(16) / 10, 3, 20) };
    const edits = [];
    for (let o = 18; o + 3 < b.length && edits.length < MAX_EDITS; o += 4) {
      const tool = TOOLS[b[o] >> 5], cell = v.getUint16(o + 2);
      if (!tool || cell >= 40962) continue;
      edits.push({ tool, n: b[o] & 31, km: tool === "asteroid" ? Math.max(5, b[o + 1]) : Math.max(1, b[o + 1]) * KM_STEP, cell });
    }
    return { seed: v.getUint32(1), p, edits };
  } catch { return null; }
}
export function replay(planet, edits) {
  for (const e of edits) {
    if (e.tool === "asteroid") planet.impact(e.cell, e.km);
    else if (e.tool === "volcano") { const co2 = planet.p.co2; planet.volcano(e.cell); planet.p.co2 = co2; while (planet.spots.length) planet.erupt(); }
    else planet.dab(e.tool, e.cell, e.km, e.n * M_STEP);
  }
  planet.dust = 0; planet.heat.fill(0);
}
