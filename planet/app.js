// The interface: tools, settings, readouts and plots around the globe.
import { View, G, SCALE } from "./lib/view.js?v=1";
import { decode, M_STEP } from "./lib/share.js?v=1";
import { DEFAULTS, SOLAR, crater } from "./lib/sim.js?v=1";

const $ = (id) => document.getElementById(id), N = G.n, DEG = Math.PI / 180;
const fmt = (x, d = 0) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
const signed = (x, d) => { const t = fmt(x, d); return /[1-9]/.test(t) && x > 0 ? "+" + t : t; };
const phone = matchMedia("(max-width: 860px)"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const START = { seed: 7 };

let view, frame = null, base = null, tool = "raise", layer = "natural", p = { ...DEFAULTS }, seed = START.seed, playing = true, touchedParam = 0, probe = -1, hover = -1, history = [], spinning = !calm, ready = false, month = null;
const brush = { km: 700, strength: 4 }, rock = { km: 40 };

const worker = new Worker(new URL("./lib/worker.js?v=1", import.meta.url), { type: "module" });
const send = (type, more) => worker.postMessage({ type, ...more });
const fail = (text) => { $("load").hidden = false; $("load").textContent = text; };
worker.onerror = () => fail("The simulation couldn't start. Reloading may help.");

try { view = new View($("globe")); } catch (e) { console.warn(e); fail("This needs WebGL 2, which this browser doesn't have or has turned off."); }

// ---- color scales ----
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const RAMPS = {
  elevation: ["#12233f", "#1d4168", "#3f7ea3", "#9cc7cf", "#4d7a4b", "#a39f5c", "#a5764c", "#d8cfc4", "#ffffff"],
  temp: ["#3b2c78", "#3463b0", "#69aed1", "#c5dfe3", "#f3eedb", "#f2c57c", "#e2803f", "#b93a2b", "#701a22"],
  rain: ["#d9c79c", "#bfc98c", "#79b58d", "#3b93a0", "#2a6396", "#2b3a7d", "#211a52"],
  wind: ["#20242c", "#2b4a5c", "#337a78", "#66a86a", "#c9cf5f", "#f7efb0"],
  plants: ["#7a6248", "#a39463", "#a3b063", "#5f9448", "#2a6b35", "#0d4223"],
  ice: ["#2b2f33", "#3d5f7d", "#6f9fc4", "#b4d3e6", "#ffffff"],
  sun: ["#150f2b", "#4a1d5c", "#93295f", "#d4503f", "#f39a35", "#faf0a5"],
  change: ["#2a5fa8", "#6fa3d4", "#b9cbd6", "#d9d9d6", "#dfc3ab", "#d88a4f", "#ab4a1c"],
};
const ramp = (k) => { const s = RAMPS[k].map(hex), n = 64; return Array.from({ length: n }, (_, i) => { const x = i / (n - 1) * (s.length - 1), a = Math.min(s.length - 2, x | 0), t = x - a; return s[a].map((v, c) => Math.round(v + (s[a + 1][c] - v) * t)); }); };
const css = (k) => `linear-gradient(90deg, ${RAMPS[k].join()})`;

// Daily sunlight at each half degree of latitude, for the sunlight layer.
const sunAt = (lat) => { const d = frame.decl, c = -Math.tan(lat) * Math.tan(d), h = Math.acos(Math.max(-1, Math.min(1, c))); return Math.max(0, SOLAR * p.sun / 100 / Math.PI * (h * Math.sin(lat) * Math.sin(d) + Math.cos(lat) * Math.cos(d) * Math.sin(h))); };
const LAYERS = {
  natural: { name: "Natural" },
  elevation: { name: "Elevation", unit: "m", ramp: "elevation", range: [-6000, 6000], get: (f, i) => f.A[i * 4] - f.stats.sea, change: 1500 },
  temp: { name: "Temperature", title: "Temperature now", unit: "°C", ramp: "temp", range: [-40, 40], get: (f, i) => f.B[i * 4], yearly: (f, i) => f.C[i], changeTitle: "Yearly temperature", change: 20 },
  rain: { name: "Rain", title: "Rain in a year", unit: "mm", ramp: "rain", range: [0, 3000], get: (f, i) => f.B[i * 4 + 1], change: 1000 },
  wind: { name: "Wind", title: "Wind speed", unit: "m/s", ramp: "wind", range: [0, 10], get: (f, i) => windAt(f, i) },
  plants: { name: "Plants", title: "Plant cover", unit: "%", ramp: "plants", range: [0, 100], get: (f, i) => f.B[i * 4 + 2] * 100, land: true, change: 100 },
  ice: { name: "Ice", title: "Ice sheet thickness", unit: "m", ramp: "ice", range: [0, 3000], get: (f, i) => f.B[i * 4 + 3], land: true, change: 2000 },
  sun: { name: "Sunlight", title: "Sunlight now, daily average", unit: "W/m²", ramp: "sun", range: [0, 560], get: (f, i) => sunAt(G.lat[i]) },
};
const M = 10242, par = G.parents;
const spd = (w, c) => Math.hypot(w[c * 3], w[c * 3 + 1], w[c * 3 + 2]);
const windAt = (f, i) => (i < M ? spd(f.wind, i) : (spd(f.wind, par[(i - M) * 2]) + spd(f.wind, par[(i - M) * 2 + 1])) / 2);
const vals = new Float32Array(N);
let change = false, lastSun = -9;
const changing = () => change && base && LAYERS[layer].change;
const valueAt = (i) => { const L = LAYERS[layer], g = changing() ? L.yearly || L.get : L.get; return g(frame, i) - (changing() ? g(base.frame, i) : 0); };
function paint() {
  if (!view || !frame || layer === "natural") return;
  for (let i = 0; i < N; i++) vals[i] = valueAt(i);
  view.setValues(vals);
}
function setLayer(id) {
  layer = id; if (!view) return;
  const L = LAYERS[id];
  for (const b of $("layers").children) b.setAttribute("aria-pressed", b.dataset.id === id);
  view.over = id !== "natural"; view.windOn = id === "wind" || id === "rain"; view.rivers = id === "natural" || id === "rain" || id === "elevation" || id === "plants";
  $("legend").hidden = !L.ramp;
  if (L.ramp) {
    const ch = changing(), k = ch ? "change" : L.ramp, r = ch ? [-L.change, L.change] : L.range;
    view.landOnly = !!L.land; view.range = r; view.setRamp(ramp(k));
    $("lname").textContent = `${ch ? (L.changeTitle || L.title || L.name) + ", change" : L.title || L.name}, ${L.unit}`;
    $("lchange").hidden = !(base && L.change); $("lbar").style.background = css(k);
    $("lticks").replaceChildren(...[0, 0.25, 0.5, 0.75, 1].map((t) => Object.assign(document.createElement("span"), { textContent: ch ? signed(r[0] + (r[1] - r[0]) * t, 0) : fmt(r[0] + (r[1] - r[0]) * t, r[1] - r[0] <= 14 ? 1 : 0) })));
  }
  paint();
}
for (const [id, L] of Object.entries(LAYERS)) { const b = document.createElement("button"); b.dataset.id = id; b.textContent = L.name; b.onclick = () => setLayer(id); $("layers").append(b); }
$("change").onchange = (e) => { change = e.target.checked; setLayer(layer); };

// ---- tools ----
const TOOLS = {
  look: { name: "Turn", icon: '<circle cx="12" cy="12" r="5"/><path d="M3 12c0-3 4-5 9-5s9 2 9 5-4 5-9 5M12 17l3-2.5M12 17l3 2.5"/>', tip: "Drag to turn the planet. Scroll or pinch to zoom." },
  raise: { name: "Raise", icon: '<path d="M3 20l6-9 3 4 3-5 6 10M9 6l3-3 3 3"/>' },
  lower: { name: "Lower", icon: '<path d="M3 10h4c2 0 2 9 5 9s3-9 5-9h4M9 4l3 3 3-3"/>' },
  smooth: { name: "Smooth", icon: '<path d="M3 17c4 0 5-5 9-5s5 5 9 5M3 10c4 0 5-3 9-3s5 3 9 3"/>' },
  asteroid: { name: "Asteroid", icon: '<circle cx="8.5" cy="15.5" r="4.5"/><path d="M13 9l7-6M15 13l6-4M10 7l3-4"/>' },
  volcano: { name: "Volcano", icon: '<path d="M3 20l6-9h6l6 9zM12 8V3M8.500 7L7 4M15.500 7L17 4"/>', tip: "Click to start an eruption. It builds a mountain and adds 100 ppm of CO₂." },
  probe: { name: "Probe", icon: '<path d="M12 21s6-6 6-11a6 6 0 10-12 0c0 5 6 11 6 11z"/><circle cx="12" cy="10" r="2"/>', tip: "Click a spot to see its temperature and rain through the year." },
};
for (const [id, t] of Object.entries(TOOLS)) {
  const b = document.createElement("button"); b.dataset.id = id; b.setAttribute("role", "radio");
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${t.icon}</svg>${t.name}`; b.title = t.name; b.onclick = () => setTool(id); $("tools").append(b);
}
$("tools").addEventListener("keydown", (e) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const k = Object.keys(TOOLS), n = k[(k.indexOf(tool) + d + k.length) % k.length]; setTool(n); $("tools").querySelector(`[data-id=${n}]`).focus(); });
function slider(label, get, set, min, max, step, show) {
  const l = document.createElement("label"), a = document.createElement("span"), v = document.createElement("span"), r = Object.assign(document.createElement("input"), { type: "range", min, max, step });
  r.value = get(); a.textContent = label; v.className = "num"; v.textContent = show(get()); r.oninput = () => { set(+r.value); v.textContent = show(get()); }; l.append(a, v, r); return l;
}
function setTool(id) {
  tool = id; closeSheet();
  for (const b of $("tools").children) { const on = b.dataset.id === id; b.setAttribute("aria-checked", on); b.tabIndex = on ? 0 : -1; }
  const o = $("opts"); o.replaceChildren();
  if (isBrush()) o.append(slider("Brush width", () => brush.km, (x) => (brush.km = x), 200, 2400, 20, (x) => `${fmt(x * 2)} km`), slider("Strength", () => brush.strength, (x) => (brush.strength = x), 1, 8, 1, (x) => fmt(x)));
  else if (id === "asteroid") o.append(slider("Asteroid", () => rock.km, (x) => (rock.km = x), 10, 120, 5, (x) => `${x} km`), Object.assign(document.createElement("p"), { id: "craterText" }));
  else o.append(Object.assign(document.createElement("p"), { textContent: TOOLS[id].tip }));
  craterText(); if (view) { view.brush = null; $("globe").style.cursor = id === "look" ? "grab" : "crosshair"; }
}
const isBrush = () => ["raise", "lower", "smooth"].includes(tool);
function craterText() { const t = $("craterText"); if (!t) return; const c = crater(rock.km, p.gravity), mt = c.energy / 4.184e15; t.textContent = `Leaves a crater about ${fmt(Math.round(c.diameter / 10) * 10)} km wide, with the energy of ${mt >= 1e9 ? fmt(mt / 1e9, mt < 1e10 ? 1 : 0) + " billion" : fmt(mt / 1e6) + " million"} megatons of TNT.`; }
$("opts").addEventListener("input", () => craterText());

// ---- pointer ----
const pts = new Map(); let mode = null, start = null, dabTimer = 0, dabAt = 0, aim = null, dabs = 0, pinch = 0, marked = false;
const uv = (e) => { const r = $("globe").getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
function dab() {
  if (mode !== "brush" || !aim) return;
  if (!marked) { send("mark"); marked = true; }
  const cell = view.pickCell(...aim); if (cell < 0) return;
  send("dab", { tool, cell, km: brush.km, n: brush.strength }); dabAt = performance.now(); dabs++; hint(1);
}
function act(u, v) {
  const cell = view.pickCell(u, v); if (cell < 0) return;
  if (tool === "asteroid") { const km = rock.km; send("mark"); view.dropMeteor(cell, km, () => send("asteroid", { cell, km })); hint(1); }
  else if (tool === "volcano") { send("mark"); send("volcano", { cell }); view.burst(cell, 70, 0.2, false); say("Erupting. Each eruption adds 100 ppm of CO₂."); hint(1); }
  else if (tool === "probe") setProbe(cell);
}
function setProbe(cell) { probe = cell; view.pin = [...G.pos.slice(cell * 3, cell * 3 + 3)]; send("probe", { cell }); if (phone.matches) openSheet("data"); }
if (view) {
  const c = $("globe");
  c.addEventListener("pointerdown", (e) => {
    c.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); spinning = false; closeSheet();
    if (pts.size === 2) { if (mode === "brush" && marked) send("undo"); mode = "turn2"; clearTimeout(dabTimer); pinch = 0; return; }
    if (pts.size > 2) return;
    start = e; aim = uv(e); marked = false; dabs = 0;
    const on = view.pick(...aim);
    if (e.button === 2 || e.button === 1 || !on || tool === "look") mode = "turn";
    else if (isBrush()) { mode = "brush"; dabTimer = setTimeout(dab, e.pointerType === "touch" ? 110 : 0); }
    else mode = "tap";
  });
  c.addEventListener("pointermove", (e) => {
    const was = pts.get(e.pointerId); spinning = false; const [u, v] = uv(e);
    hover = view.pickCell(u, v); showBrush(u, v);
    if (!was) return;
    pts.set(e.pointerId, e);
    if (mode === "turn2" && pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinch) view.zoomBy(d / pinch); pinch = d; view.turn((e.clientX - was.clientX) / 2, (e.clientY - was.clientY) / 2);
    } else if (mode === "turn") view.turn(e.clientX - was.clientX, e.clientY - was.clientY);
    else if (mode === "brush") aim = [u, v];
    else if (mode === "tap" && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 8) mode = "turn";
  });
  const up = (e) => {
    if (!pts.delete(e.pointerId)) return;
    if (mode === "tap" && e.type === "pointerup") act(...uv(e));
    if (mode === "brush" && !marked && e.type === "pointerup") { clearTimeout(dabTimer); dab(); }
    if (mode === "brush" && marked && e.type === "pointerup") while (dabs < 6) { const n = dabs; dab(); if (dabs === n) break; } // a quick click still does something
    if (!pts.size) { mode = null; clearTimeout(dabTimer); if (e.pointerType === "touch") view.brush = null; }
  };
  c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
  c.addEventListener("pointerleave", () => { if (!pts.size) { hover = -1; view.brush = null; } });
  c.addEventListener("contextmenu", (e) => e.preventDefault());
  c.addEventListener("wheel", (e) => { e.preventDefault(); view.zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.003)); }, { passive: false });
  c.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (k) { e.preventDefault(); spinning = false; view.turn(...k); hover = view.pickCell(0.5, 0.5); showBrush(0.5, 0.5); }
    else if (e.key === "+" || e.key === "=") view.zoomBy(1.15); else if (e.key === "-") view.zoomBy(1 / 1.15);
    else if (e.key === "Enter") { spinning = false; if (isBrush()) { mode = "brush"; aim = [0.5, 0.5]; marked = e.repeat; dab(); mode = null; } else act(0.5, 0.5); }
  });
}
function showBrush(u, v) {
  const at = view.pick(u, v);
  view.brush = !at || tool === "look" || mode === "turn" ? null : { p: at, r: isBrush() ? brush.km * 1000 / 6.371e6 : tool === "asteroid" ? crater(rock.km, p.gravity).diameter * 500 / 6.371e6 : 0.02 };
  view.brushCol = tool === "asteroid" ? [1, 0.55, 0.35] : [1, 1, 1];
}
addEventListener("keydown", (e) => {
  if (e.target.matches("input:not([type=range]):not([type=checkbox]), select") || $("help").open) return;
  const z = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z";
  if (z) { e.preventDefault(); send(e.shiftKey ? "redo" : "undo"); }
  else if (e.metaKey || e.ctrlKey || e.altKey) return;
  else if (e.key >= "1" && e.key <= "7") setTool(Object.keys(TOOLS)[e.key - 1]);
  else if (e.key === " " && !e.target.matches("button, summary, input")) { e.preventDefault(); $("play").click(); }
  else if (e.key === "[" || e.key === "]") { if (tool === "asteroid") rock.km = Math.max(10, Math.min(120, rock.km + (e.key === "]" ? 10 : -10))); else brush.km = Math.max(200, Math.min(2400, brush.km + (e.key === "]" ? 100 : -100))); setTool(tool); }
  else if (e.key === "Escape") closeSheet();
});

// ---- settings ----
const PARAMS = [
  ["tilt", "Axis tilt", "°", 0, 90, 0.5, 1], ["sun", "Sunlight, Earth = 100", "%", 50, 150, 1, 0], ["co2", "Carbon dioxide", "ppm", 10, 10000, 10, 0, true],
  ["water", "Water, as a global layer", "m", 0, 6000, 20, 0], ["day", "Day length", "hours", 6, 480, 1, 0, true], ["gravity", "Gravity, Earth = 9.8", "m/s²", 3, 20, 0.1, 1],
];
const inputs = {};
for (const [k, name, unit, min, max, step, , log] of PARAMS) {
  const d = document.createElement("div"), to = (x) => (log ? Math.log(x / min) / Math.log(max / min) * 1000 : x), from = (x) => (log ? Math.round(min * (max / min) ** (x / 1000) / step) * step : x);
  d.className = "param";
  d.innerHTML = `<label for="p-${k}">${name}</label><div class="val"><input id="n-${k}" type="number" min="${min}" max="${max}" step="${step}" aria-label="${name}, ${unit}"><span>${unit}</span></div><input id="p-${k}" type="range" ${log ? 'min="0" max="1000" step="1"' : `min="${min}" max="${max}" step="${step}"`}>`;
  (k === "gravity" ? $("params2") : $("params")).append(d);
  const r = d.querySelector("[type=range]"), n = d.querySelector("[type=number]");
  let fresh = true;
  const put = (x) => { x = Math.max(min, Math.min(max, x)); if (fresh) { send("mark"); fresh = false; } setParams({ [k]: +x.toFixed(2) }); };
  r.oninput = () => put(from(+r.value)); r.onchange = () => (fresh = true);
  n.onchange = () => { if (n.value !== "" && Number.isFinite(+n.value)) put(+n.value); fresh = true; sync(); };
  inputs[k] = (x) => { if (document.activeElement !== r || Math.abs(from(+r.value) - x) > step) r.value = to(x); if (document.activeElement !== n) n.value = x; r.setAttribute("aria-valuetext", `${x} ${unit}`); };
}
function setParams(o) { Object.assign(p, o); touchedParam = performance.now(); send("params", { p: o }); sync(); craterText(); }
function sync() { for (const [k] of PARAMS) inputs[k](p[k]); $("spin").checked = p.spin < 0; }
$("spin").onchange = (e) => { send("mark"); setParams({ spin: e.target.checked ? -1 : 1 }); };
$("vClouds").onchange = (e) => (view.clouds = e.target.checked); $("vLines").onchange = (e) => (view.lines = e.target.checked); $("vDay").onchange = (e) => { view.sunLon = view.lon - 0.75; view.dayLight = e.target.checked; };

const ASKS = [
  ["Tilt to 60°", { tilt: 60 }, "temp", "Saved a baseline and set the tilt to 60°. Watch the poles in summer."],
  ["No tilt", { tilt: 0 }, "temp", "Saved a baseline and set the tilt to 0°. The seasons go away."],
  ["Dim the sun", { sun: 82 }, "natural", "Saved a baseline and dimmed the sun. Once it freezes over, turn the sun back to 100% and see if it thaws."],
  ["Four times the CO₂", { co2: 1120 }, "temp", "Saved a baseline and set CO₂ to 1,120 ppm. Watch the ice and the sea level."],
  ["Half the water", { water: 1300 }, "natural", "Saved a baseline and halved the water. Less sea means less rain."],
  ["10-day days", { day: 240 }, "rain", "Saved a baseline and slowed the spin. Wider wind bands move the rain."],
  ["Spin backward", { spin: -1 }, "rain", "Saved a baseline and reversed the spin. The winds flip, so dry sides of mountains can swap."],
];
for (const [q, o, l, text] of ASKS) {
  const b = document.createElement("button"); b.textContent = q;
  b.onclick = () => { if (!frame) return; send("mark"); setBase(); setParams(o); change = false; $("change").checked = false; setLayer(l); closeSheet(); say(text, 7000); };
  $("asks").append(b);
}

// ---- readouts ----
const ROWS = [
  ["temp", "Temperature", "°C", 1], ["ocean", "Ocean", "%", 1], ["ice", "Snow and ice", "%", 1], ["plants", "Plants on land", "%", 1], ["rain", "Rain", "mm/yr", 0],
  ["sea", "Sea level", "m", 0], ["peak", "Highest peak", "m", 0], ["bal", "Energy balance", "W/m²", 1],
];
const NOTE = { temp: "Yearly average at the ground", ocean: "Share of the planet under water", ice: "Share of the planet under snow or ice now", plants: "Average plant cover on land", rain: "Average over the planet", sea: "Compared with the starting shoreline", peak: "Above the sea", bal: "Heat in less heat out. Near zero means the climate has settled." };
let plotted = "temp"; const cells = {};
for (const [k, name, unit] of ROWS) {
  const tr = document.createElement("tr"); tr.innerHTML = `<td><button aria-pressed="${k === plotted}" title="${NOTE[k]}">${name}</button></td><td><span></span> <span class="u">${unit}</span></td><td></td>`;
  const b = tr.querySelector("button"); b.onclick = () => { plotted = k; for (const x of $("rows").querySelectorAll("button")) x.setAttribute("aria-pressed", x === b); drawPlots(); };
  cells[k] = [tr.children[1].firstChild, tr.children[2]]; $("rows").append(tr);
}
function setBase() { base = frame && { frame: { ...frame, A: frame.A.slice(), B: frame.B.slice(), C: frame.C.slice() }, stats: { ...frame.stats }, day: frame.day }; $("base").textContent = base ? "Clear baseline" : "Set baseline"; $("thc").textContent = base ? "Change" : ""; if (!base) { change = false; $("change").checked = false; } setLayer(layer); readouts(); }
$("base").onclick = () => { if (base) { base = null; frame && clearBase(); } else setBase(); };
function clearBase() { change = false; $("change").checked = false; $("base").textContent = "Set baseline"; $("thc").textContent = ""; setLayer(layer); readouts(); drawPlots(); }
function readouts() {
  if (!frame) return;
  for (const [k, , , d] of ROWS) { const v = frame.stats[k]; cells[k][0].textContent = k === "bal" ? signed(v, d) : fmt(v, d); cells[k][1].textContent = base ? signed(v - base.stats[k], d) : ""; }
}

// ---- plots ----
function plot(id, { xs, series, xt, left, right, zero }) {
  const c = $(id), w = c.clientWidth, h = c.clientHeight, dpr = Math.min(2, devicePixelRatio); if (!w) return;
  if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
  const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.font = `11px ${getComputedStyle(document.body).fontFamily}`;
  const L = 38, Rr = right ? 40 : 6, T = 8, B = h - 18, X = (x) => L + (x - xs[0]) / (xs[1] - xs[0] || 1) * (w - L - Rr);
  g.strokeStyle = "#373b3e"; g.fillStyle = "#a9aeb2"; g.lineWidth = 1;
  for (const [r, al, x] of [[left, "right", L - 5], [right, "left", w - Rr + 5]]) if (r) for (let i = 0; i <= 2; i++) { const y = B - (B - T) * i / 2; if (r === left) { g.beginPath(); g.moveTo(L, Math.round(y) + 0.5); g.lineTo(w - Rr, Math.round(y) + 0.5); g.stroke(); } g.textAlign = al; g.textBaseline = "middle"; const v = r[0] + (r[1] - r[0]) * i / 2; g.fillText(fmt(v, r[1] - r[0] < 4 ? 1 : 0), x, y); }
  g.textBaseline = "top"; for (const [x, t, al] of xt) { g.textAlign = al || "center"; g.fillText(t, X(x), B + 5); }
  g.save(); g.beginPath(); g.rect(L, 0, w - L - Rr, B + 1); g.clip();
  for (const s of series) {
    const r = s.right ? right : left, Y = (y) => B - (y - r[0]) / (r[1] - r[0]) * (B - T); g.strokeStyle = g.fillStyle = s.color; g.globalAlpha = s.alpha || 1; g.lineWidth = s.dash ? 1.5 : 2; g.setLineDash(s.dash || []);
    if (s.bars) { const bw = (w - L - Rr) / s.d.length * 0.6; for (const [x, y] of s.d) g.fillRect(X(x) - bw / 2, Y(y), bw, B - Y(y)); }
    else { g.beginPath(); s.d.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); }
  }
  g.restore(); g.globalAlpha = 1; g.setLineDash([]);
}
const span = (v, min) => { let a = Math.min(...v), b = Math.max(...v); const pad = Math.max((min - (b - a)) / 2, (b - a) * 0.1); return [a - pad, b + pad]; };
function drawPlots() {
  if (!frame || (phone.matches && document.body.dataset.sheet !== "data")) return;
  const row = ROWS.find((r) => r[0] === plotted), pos = ["ocean", "ice", "plants", "rain", "peak"].includes(plotted), d = history.map((s) => [s.day / 360, s[plotted]]);
  $("cap1").textContent = `${row[1]}, ${row[2]}. ${NOTE[plotted]}`;
  if (d.length > 1) {
    const y = span([...d.map((x) => x[1]), ...(base ? [base.stats[plotted]] : [])], { temp: 4, rain: 100, sea: 40, peak: 200 }[plotted] || 4); if (pos && y[0] < 0) y[0] = 0; if (["ocean", "ice", "plants"].includes(plotted) && y[1] > 100) y[1] = 100;
    const a = d[0][0], b = d.at(-1)[0], s = [{ d, color: "#f2b544" }]; if (base) s.unshift({ d: [[a, base.stats[plotted]], [b, base.stats[plotted]]], color: "#a9aeb2", dash: [4, 4] });
    plot("plot1", { xs: [a, b], left: y, series: s, xt: [[a, `year ${fmt(a, 1)}`, "left"], [b, `year ${fmt(b, 1)}`, "right"]] });
  }
  const z = (st, k) => [...st[k]].map((v, i) => [-87.5 + i * 5, v]), st = frame.stats, all = [...st.zt, ...(base ? base.stats.zt : [])], rn = [...st.zp, ...(base ? base.stats.zp : [])];
  const s2 = [{ d: z(st, "zp"), color: "#57a5e8", right: true }, { d: z(st, "zt"), color: "#f2b544" }];
  if (base) s2.unshift({ d: z(base.stats, "zp"), color: "#57a5e8", right: true, dash: [3, 4], alpha: 0.7 }, { d: z(base.stats, "zt"), color: "#f2b544", dash: [3, 4], alpha: 0.7 });
  plot("plot2", { xs: [-90, 90], left: span(all, 20), right: [0, Math.max(500, ...rn) * 1.05], series: s2, xt: [[-90, "90° S", "left"], [-45, "45°"], [0, "0°"], [45, "45°"], [90, "90° N", "right"]] });
  $("cap2").textContent = base ? "By latitude, baseline dashed" : "By latitude";
  if (probe >= 0 && month) {
    const { t, p: r } = month, total = r.reduce((a, b) => a + b, 0), i = probe * 4, f = frame, e = f.A[i] - f.A[i + 1];
    $("placeName").textContent = `${coord(probe)}: ${kind(probe)}`;
    $("placeText").textContent = `${e >= 0 ? fmt(e) + " m high" : fmt(-e) + " m deep"}, ${fmt(t.reduce((a, b) => a + b, 0) / 12, 1)} °C and ${fmt(total)} mm of rain a year. Bars are rain (mm a month), the line is °C.`;
    $("plot3").hidden = false;
    plot("plot3", { xs: [0.5, 12.5], left: span(t, 12), right: [0, Math.max(100, ...r) * 1.1], series: [{ d: r.map((v, k) => [k + 1, v]), color: "#57a5e8", right: true, bars: true, alpha: 0.65 }, { d: t.map((v, k) => [k + 1, v]), color: "#f2b544" }], xt: [[1, "month 1", "left"], [6, "6"], [12, "12"]] });
  }
}

// ---- places ----
function coord(i) { const la = G.lat[i] / DEG, lo = Math.atan2(G.pos[i * 3], G.pos[i * 3 + 2]) / DEG; return `${fmt(Math.abs(la))}° ${la < 0 ? "S" : "N"}, ${fmt(Math.abs(lo))}° ${lo < 0 ? "W" : "E"}`; }
function kind(i) {
  const o = i * 4, { A, B, C, stats } = frame, t = C[i], r = B[o + 1], v = B[o + 2];
  if (A[o + 3] > 0.3) return "lava";
  if (A[o] < A[o + 1]) return A[o + 1] > stats.sea + 1 ? "lake" : B[o] < -3 ? "sea ice" : A[o] - A[o + 1] > -200 ? "shallow sea" : "ocean";
  if (B[o + 3] > 20) return "ice sheet";
  if (t < -8) return "polar desert"; if (t < 0) return "tundra";
  if (r < 150) return t > 15 ? "hot desert" : "cold desert";
  if (v < 0.12) return r < 300 ? "dry scrub" : "bare ground";
  if (r < 450) return t > 16 ? "dry grassland" : "cool steppe";
  if (t < 6) return "boreal forest"; if (t > 20) return r > 1600 ? "rainforest" : "savanna";
  return r > 800 ? "temperate forest" : "grassland";
}
function cursorText() {
  const i = hover; let text = "";
  if (i >= 0 && frame) { const o = i * 4, e = frame.A[o] - frame.A[o + 1]; text = `${coord(i)} · ${e >= 0 ? fmt(e) + " m" : fmt(-e) + " m deep"} · ${fmt(frame.B[o], 1)} °C · ${fmt(frame.B[o + 1])} mm/yr · ${kind(i)}`; }
  if ($("cursor").textContent !== text) $("cursor").textContent = text;
  const m = $("lmark"), L = LAYERS[layer]; m.hidden = !(i >= 0 && L.ramp && frame);
  if (!m.hidden) { const r = view.range; m.style.left = `${Math.max(0, Math.min(1, (valueAt(i) - r[0]) / (r[1] - r[0]))) * 100}%`; }
}

// ---- transport and top bar ----
function setPlay(on) { playing = on; $("play").textContent = on ? "Pause" : "Play"; send("play", { on }); }
$("play").onclick = () => setPlay(!playing);
$("step").onclick = () => { setPlay(false); send("skip", { days: 30 }); };
$("skip").onclick = () => send("skip", { days: 3600 });
$("rate").onchange = (e) => send("rate", { rate: +e.target.value }); $("pace").onchange = (e) => send("pace", { pace: +e.target.value });
$("undo").onclick = () => send("undo"); $("redo").onclick = () => send("redo");
const wipe = () => { base = null; history = []; clearBase(); if (location.hash) history_(location.pathname); };
const history_ = (url) => window.history.replaceState(null, "", url);
$("reset").onclick = () => { send("fresh", { seed, p: { ...DEFAULTS } }); wipe(); say("Reset. Undo brings your planet back."); };
$("new").onclick = () => { seed = Math.floor(Math.random() * 1e6); send("fresh", { seed, p: { ...DEFAULTS } }); wipe(); say(`New planet, number ${seed}. Undo brings the last one back.`); };
$("share").onclick = () => send("share");
$("image").onclick = () => { if (!view || !frame) return; view.draw(0); $("globe").toBlob((b) => { if (!b) return; const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(b), download: "planet.png" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }); };
$("about").onclick = () => $("help").showModal(); $("close").onclick = () => $("help").close();
$("help").addEventListener("click", (e) => { if (e.target === $("help")) $("help").close(); });
function openSheet(s) { document.body.dataset.sheet = s; for (const b of $("tabs").children) b.setAttribute("aria-expanded", b.dataset.s === s); drawPlots(); }
function closeSheet() { if (document.body.dataset.sheet) { delete document.body.dataset.sheet; for (const b of $("tabs").children) b.setAttribute("aria-expanded", false); } }
for (const b of $("tabs").children) b.onclick = () => (document.body.dataset.sheet === b.dataset.s ? closeSheet() : openSheet(b.dataset.s));

let toastT; function say(text, ms = 4000) { const t = $("toast"); t.textContent = text; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms); }
let hinted = false; function hint(done) { if (done) { hinted = true; $("hint").hidden = true; } else if (!hinted) { $("hint").textContent = "Drag on the planet to raise land. Drag the background to turn it."; if (phone.matches) $("hint").textContent = "Drag on the planet to raise land. Use two fingers to turn it."; $("hint").hidden = false; setTimeout(() => ($("hint").hidden = true), 12000); } }

// Energy balance averaged over the last year, so seasons don't read as warming.
let balances = [];
function yearly(x, day) { if (balances.length && day < balances.at(-1)[0]) balances = []; balances.push([day, x]); while (balances[0][0] < day - 360) balances.shift(); return balances.reduce((s, b) => s + b[1], 0) / balances.length; }

// ---- frames from the simulation ----
worker.onmessage = ({ data: m }) => {
  if (m.type === "frame") {
    m.stats.bal = yearly(m.stats.inn - m.stats.out, m.day);
    const old = frame; frame = m; send("ack", { bufs: old && { A: old.A, B: old.B, C: old.C, nrm: old.nrm, wind: old.wind } });
    if (!view) return;
    view.setFrame(m); view.decl = m.decl; view.dust = m.stats.dust; view.gravity = m.p.gravity; paint();
    if (performance.now() - touchedParam > 600) { p = { ...m.p }; sync(); }
    if (m.month) month = m.month;
    if (!history.length || m.day < history.at(-1).day) history = [];
    if (!history.length || m.day - history.at(-1).day >= 6) { const { zt, zp, ...s } = m.stats; history.push({ day: m.day, ...s }); if (history.length > 900) history.shift(); }
    readouts(); drawPlots();
    $("year").textContent = `Year ${fmt(Math.floor(m.day / 360))}, month ${Math.floor(m.day % 360 / 30) + 1}`;
    $("age").textContent = m.age >= 1e6 ? `${fmt(m.age / 1e6, 1)} million years of geology` : m.age >= 1000 ? `${fmt(m.age / 1000)} thousand years of geology` : "";
    const b = m.stats.bal; $("state").textContent = m.burst < 1 ? `Running ahead, ${fmt(m.burst * 100)}%` : Math.abs(b) < 1.5 ? "Climate is steady" : b > 0 ? `Warming, ${signed(b, 1)} W/m²` : `Cooling, ${signed(b, 1)} W/m²`;
    if (!ready) { ready = true; $("load").hidden = true; hint(); }
  } else if (m.type === "params") { p = { ...m.p }; seed = m.seed; sync(); $("undo").disabled = !m.undo; $("redo").disabled = !m.redo; craterText(); }
  else if (m.type === "impact") say(`Impact. Crater ${fmt(Math.round(m.diameter / 10) * 10)} km across. Dust is dimming the sun.`);
  else if (m.type === "share") {
    const url = `${location.origin}${location.pathname}#${m.code}`; history_(`#${m.code}`);
    const ok = () => say(m.count > 3000 ? "Link copied. It holds your first 3,000 edits." : "Link copied. It opens this planet with your edits."), no = () => say("The link is in the address bar. Copy it from there.");
    navigator.clipboard ? navigator.clipboard.writeText(url).then(ok, no) : no();
  }
};

const saved = location.hash.length > 10 ? decode(location.hash.slice(1)) : null;
if (location.hash.length > 10 && !saved) say("That link didn't work, so here's the standard planet.");
if (saved) { seed = saved.seed; p = saved.p; }
send("init", { seed, p, edits: saved?.edits || [] });
addEventListener("hashchange", () => location.reload());
if (view) { $("globe").addEventListener("webglcontextlost", (e) => { e.preventDefault(); fail("The graphics stopped. Reload to continue."); }); }
setTool("raise"); setLayer("natural"); sync();

// ---- draw loop ----
let last = 0, slowFor = 0, cap = 1.75;
function size() { const c = $("globe"), r = $("view").getBoundingClientRect(), d = Math.min(cap, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } c.dpr = d; }
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw || 0); last = now; if (!view) return;
  // Drop resolution if the graphics can't keep up.
  if (ready && raw < 0.12) { slowFor = raw > 0.03 ? slowFor + raw : Math.max(0, slowFor - raw); if (slowFor > 2 && cap > 1) { cap = Math.max(1, cap - 0.5); slowFor = 0; } }
  size();
  view.lift += ((phone.matches && document.body.dataset.sheet ? 0.5 : 0) - view.lift) * Math.min(1, dt * 10); // the globe moves clear of an open sheet
  if (spinning) view.lon -= dt * 0.1;
  view.tiltTrue = p.tilt * DEG; const lean = p.tilt * DEG; view.tilt += (lean - view.tilt) * Math.min(1, dt * 8);
  if (mode === "brush" && performance.now() - dabAt > 80 && marked) dab();
  view.draw(dt);
  if (frame) { const n = view.project([0, 1.21, 0]), r = $("view"), e = $("north"), behind = view.fwd[1] < -0.35; e.hidden = behind; e.style.transform = `translate(${n[0] * r.clientWidth - 4}px, ${n[1] * r.clientHeight - 8}px)`; cursorText(); }
}
requestAnimationFrame(loop);
if (location.hostname === "localhost") window.__planet = { view, get frame() { return frame; } };
