import * as R from "./lib/radar.js";
import { Scene, fromForecast, clamp } from "./lib/scene.js";
import { Painter, STRIDE } from "./lib/painter.js";
import { PaintCanvas } from "./lib/canvas.js";
import { condition, icon, rows } from "./lib/conditions.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FORECAST = "https://api.open-meteo.com/v1/forecast?latitude=41.88&longitude=-87.63&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,visibility&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&forecast_days=1&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FChicago";
const CLOCK = "https://mesonet.agron.iastate.edu/data/gis/images/4326/USCOMP/n0q_0.json";

const live = { forecast: null, day: null, raster: null, valid: 0, motion: null, radarDown: false, loaded: false };
let begun = false, look = "", lookStart = 0;
let canvas, scene, painter;
let queue = [], stages = [], batches = null, rate = 2000, busy = 0;
let sweep = null, settle = 0; // a change of weather being painted, and how long to keep easing after it

// ---- data ----
async function json(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}
function image(url) {
  return new Promise((ok, no) => {
    const i = new Image(), t = setTimeout(() => { i.src = ""; no(new Error("slow " + url)); }, 9000);
    i.crossOrigin = "anonymous";
    i.onload = () => { clearTimeout(t); ok(i); };
    i.onerror = () => { clearTimeout(t); no(new Error("tile " + url)); };
    i.src = url;
  });
}
async function raster(minutes) {
  const bust = Math.floor(Date.now() / 300000);
  const parts = await Promise.all(R.tileUrls(minutes).map(async (t) => ({ ...t, img: await image(`${t.url}?t=${bust}`) })));
  const c = document.createElement("canvas");
  c.width = c.height = R.RASTER;
  const x = c.getContext("2d", { willReadFrequently: true });
  for (const p of parts) x.drawImage(p.img, p.x, p.y);
  return R.decode(x.getImageData(0, 0, R.RASTER, R.RASTER).data);
}
async function refresh() {
  const [f, now, before, clock] = await Promise.allSettled([json(FORECAST), raster(0), raster(30), json(CLOCK)]);
  if (f.status === "fulfilled") { live.forecast = f.value.current; live.day = f.value.daily; }
  const valid = clock.status === "fulfilled" ? Date.parse(clock.value.meta.valid) : Date.now();
  live.radarDown = now.status !== "fulfilled" || Date.now() - valid > 40 * 60000;
  live.raster = live.radarDown ? null : now.value;
  live.valid = valid;
  live.motion = live.raster && before.status === "fulfilled" ? R.motion(now.value, before.value, 30) : null;
  live.loaded = true;
  widget();
}
// ---- weather for the scene ----
const uniform = (dbz) => new Float32Array(R.RASTER * R.RASTER).fill(dbz);
const SAMPLE = {
  storm: () => ({ el: 24, az: 255, cloud: 0.62, fog: 0, tempF: 74, wind: 18, windDir: 260, snow: false, month: 4 }),
  snow: () => ({ el: 14, az: 215, cloud: 1, fog: 0.12, tempF: 19, wind: 9, windDir: 300, snow: true, month: 1 }),
  fog: () => ({ el: 9, az: 262, cloud: 0.5, fog: 0.85, tempF: 48, wind: 3, windDir: 90, snow: false, month: 10 }),
  sunset: () => ({ el: 6, az: 300, cloud: 0.42, fog: 0.08, tempF: 70, wind: 6, windDir: 240, snow: false, month: 8 }),
  night: () => ({ el: -20, az: 320, cloud: 0.3, fog: 0, tempF: 61, wind: 6, windDir: 240, snow: false, month: 9 }),
};
function weatherNow() {
  const drift = Date.now() / 2.4e6 % 50;
  if (look) {
    const t = (performance.now() - lookStart) / 1000;
    const shown = look === "storm" ? R.squall(62 - ((t * 1.7) % 82)) : look === "snow" ? uniform(27) : null;
    return { ...SAMPLE[look](), drift: 3 + t * 0.004, radar: shown ? R.polar(shown) : null };
  }
  const w = fromForecast(live.forecast);
  let shown = live.raster, shift = [0, 0];
  if (shown && live.motion) { const h = clamp((Date.now() - live.valid) / 36e5, 0, 0.25); shift = live.motion.map((v) => v * h); }
  if (!shown && live.radarDown && w.precip > 0) shown = uniform(20 + Math.min(25, w.precip * 14));
  return { ...w, drift, radar: shown ? R.polar(shown, shift) : null };
}

// ---- the weather widget ----
let view = "simple";
try { if (localStorage.getItem("weather-view") === "detailed") view = "detailed"; } catch {}
function widget() {
  const f = live.forecast, d = live.day;
  $("when").textContent = `Chicago, ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" }).format(new Date())}`;
  $("detail").hidden = view !== "detailed";
  for (const b of $("pick").children) b.setAttribute("aria-pressed", String(b.dataset.view === view));
  if (!live.loaded) return;
  const c = f ? condition(f.weather_code, fromForecast(f).el < -1) : { text: "Can't reach the weather right now", icon: "" };
  $("icon").innerHTML = c.icon ? icon(c.icon) : "";
  $("temp").textContent = f ? `${Math.round(f.temperature_2m)}°` : "";
  $("cond").textContent = c.text;
  $("hilo").textContent = d?.temperature_2m_max ? `High ${Math.round(d.temperature_2m_max[0])}°, low ${Math.round(d.temperature_2m_min[0])}°` : "";
  let rain = "Unavailable";
  if (live.raster) {
    const n = R.nearestRain(live.raster);
    rain = !n ? "None" : n.km < 7 ? "Here now" : `${Math.round(n.km / 1.609)} mi ${R.compass(n.bearing)}`;
  }
  $("rows").replaceChildren(...rows(f, d, rain).map(([k, v]) => {
    const div = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = k; dd.textContent = v; div.append(dt, dd);
    return div;
  }));
}

// ---- painting ----
const SWEEP = 6; // seconds to repaint when the weather changes
function setScene() {
  scene.set(weatherNow());
  document.body.classList.toggle("night", scene.night > 0.5);
}
// Paint the whole canvas again. `over` paints across the current picture instead of starting on bare canvas.
function repaint(over) {
  setScene();
  queue = []; batches = null; sweep = null;
  stages = painter.stages();
  if (still) {
    for (const s of stages) for (const b of s()) canvas.strokes(b);
    stages = []; canvas.easing = false;
    canvas.show();
    return;
  }
  if (over) { stages = []; sweep = { spots: painter.sweep(), i: 0, t: 0 }; }
  else canvas.easing = false;
  rate = 2400 * Math.max(0.6, scene.A);
}
// The next `n` strokes of the painting in progress. Empty when it's done.
function next(n) {
  while (queue.length < n * STRIDE) {
    if (!batches) { if (!stages.length) break; batches = stages.shift()()[Symbol.iterator](); }
    const b = batches.next();
    if (b.done) batches = null; else for (const v of b.value) queue.push(v);
  }
  const out = queue.slice(0, n * STRIDE);
  queue = queue.slice(n * STRIDE);
  return out;
}
let lastSize = "";
function layout() {
  const box = $("paint").getBoundingClientRect(), portrait = box.width / box.height < 1.1;
  const dpr = Math.min(devicePixelRatio || 1, portrait ? 2.5 : 2), cap = portrait ? 1.1e6 : 2.4e6;
  const k = Math.min(dpr, Math.sqrt(cap / (box.width * box.height)));
  const w = Math.round(box.width * k), h = Math.round(box.height * k);
  const size = `${Math.round(w / 120)} ${Math.round(h / 120)}`;
  if (size === lastSize) return;
  lastSize = size;
  canvas.resize(w, h, k);
  scene = new Scene(w / h); painter = new Painter(scene, (Math.random() * 1e9) | 0);
  repaint(false);
}

let last = 0, owed = 0, nextSet = 0;
function tick(t) {
  if (document.hidden) { last = 0; running = false; return; }
  requestAnimationFrame(tick);
  const dt = last ? Math.min(0.1, (t - last) / 1000) : 0.016;
  last = t;
  if (t > nextSet) { nextSet = t + (look === "storm" ? 1500 : 45000); setScene(); }
  busy = look === "storm" ? 1 : clamp(scene.anyRain * 1.2);
  const first = stages.length || batches || queue.length; // still on the opening painting
  if (first) settle = 0;
  else if (look === "storm") settle = Math.max(settle, 0.5);
  if (sweep || settle > 0) {
    if (!canvas.easing) canvas.ease(1);
    const q = [];
    if (sweep) {
      sweep.t += dt;
      const p = Math.min(1, sweep.t / SWEEP), goal = Math.min(sweep.i + 420, Math.floor(sweep.spots.length * (p * 0.55 + p * p * (3 - 2 * p) * 0.45)));
      while (sweep.i < goal) painter.place(q, sweep.spots[sweep.i++]);
      if (sweep.i >= sweep.spots.length) { q.push(...painter.accents(), ...painter.weather(1)); sweep = null; settle = 2; }
    } else {
      settle -= dt;
      owed += dt * (look === "storm" ? 420 : 90) * Math.max(0.7, scene.A);
      const n = Math.floor(owed);
      owed -= n;
      if (n) q.push(...painter.touch(n, busy));
      if (Math.random() < 0.01) q.push(...painter.accents());
    }
    canvas.strokes(q);
    canvas.ease(1 - Math.exp(-dt / 0.4));
    if (!sweep && settle <= 0) canvas.easing = false;
    canvas.show();
    return;
  }
  if (first) {
    owed += dt * rate;
    const q = next(Math.min(Math.floor(owed), 450));
    owed = Math.min(owed - q.length / STRIDE, 60);
    if (q.length) { canvas.strokes(q); canvas.show(); }
    return;
  }
  owed += dt * (60 + busy * 120) * Math.max(0.7, scene.A);
  if (owed < 6) return;
  const n = Math.floor(owed);
  owed -= n;
  canvas.strokes(painter.touch(n, busy));
  if (Math.random() < 0.03) canvas.strokes(painter.accents());
  canvas.show();
}
let running = false;
function run() {
  if (!begun || still || running || document.hidden) return;
  running = true; last = 0;
  requestAnimationFrame(tick);
}

// ---- controls ----
function press(name) {
  look = SAMPLE[name] ? name : "";
  lookStart = performance.now();
  for (const b of $("looks").children) b.setAttribute("aria-pressed", String(b.dataset.look === look));
  nextSet = performance.now() + SWEEP * 1000;
  repaint(true); run();
}
$("looks").addEventListener("click", (e) => { const b = e.target.closest("[data-look]"); if (b) press(b.dataset.look); });
$("pick").addEventListener("click", (e) => {
  const b = e.target.closest("[data-view]");
  if (!b) return;
  view = b.dataset.view;
  try { localStorage.setItem("weather-view", view); } catch {}
  widget();
});

// ---- go ----
try {
  canvas = new PaintCanvas($("paint"));
} catch (e) {
  $("nogl").hidden = false;
}
refresh().then(() => { if (scene && !look) { begun ? repaint(true) : start(); run(); } }).catch(() => {});

function start() {
  if (begun) return;
  begun = true;
  layout();
  run();
}
if (canvas) {
  scene = new Scene(1.6);
  const wanted = new URLSearchParams(location.search).get("look");
  if (wanted && SAMPLE[wanted]) {
    look = wanted; lookStart = performance.now();
    for (const b of $("looks").children) b.setAttribute("aria-pressed", String(b.dataset.look === look));
    start();
  } else setTimeout(start, 2500);
  let t;
  addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => begun && layout(), 200); });
  document.addEventListener("visibilitychange", run);
  const el = $("paint");
  el.addEventListener("webglcontextlost", (e) => e.preventDefault());
  el.addEventListener("webglcontextrestored", () => { canvas.build(); lastSize = ""; layout(); run(); });
} else scene = new Scene(1.6);
setInterval(() => {
  if (document.hidden) return;
  refresh().then(() => { if (!look && begun) { setScene(); if (still) repaint(false); } }).catch(() => {});
}, 300000);
widget();
setInterval(widget, 30000);
