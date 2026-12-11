import * as R from "./lib/radar.js";
import { Scene, fromForecast, clamp } from "./lib/scene.js";
import { Painter, STRIDE } from "./lib/painter.js";
import { PaintCanvas } from "./lib/canvas.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FORECAST = "https://api.open-meteo.com/v1/forecast?latitude=41.88&longitude=-87.63&current=temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,visibility&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FChicago";
const CLOCK = "https://mesonet.agron.iastate.edu/data/gis/images/4326/USCOMP/n0q_0.json";

const live = { forecast: null, raster: null, valid: 0, motion: null, radarDown: false, loaded: false };
const frames = new Map(); // minutes ago -> raster
let begun = false, look = "", ago = 0, lookStart = 0;
let canvas, scene, painter;
let queue = [], qi = 0, stages = [], rate = 2000, busy = 0;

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
  if (f.status === "fulfilled") live.forecast = f.value.current;
  frames.clear();
  const valid = clock.status === "fulfilled" ? Date.parse(clock.value.meta.valid) : Date.now();
  live.radarDown = now.status !== "fulfilled" || Date.now() - valid > 40 * 60000;
  live.raster = live.radarDown ? null : now.value;
  live.valid = valid;
  live.motion = live.raster && before.status === "fulfilled" ? R.motion(now.value, before.value, 30) : null;
  if (live.raster) frames.set(0, now.value);
  if (before.status === "fulfilled") frames.set(30, before.value);
  live.loaded = true;
}
async function frame(minutes) {
  if (!frames.has(minutes)) frames.set(minutes, await raster(minutes));
  return frames.get(minutes);
}

// ---- weather for the scene ----
const uniform = (dbz) => new Float32Array(R.RASTER * R.RASTER).fill(dbz);
const SAMPLE = {
  storm: () => ({ el: 24, az: 255, cloud: 0.62, fog: 0, tempF: 74, wind: 18, windDir: 260, snow: false, month: 4 }),
  snow: () => ({ el: 14, az: 215, cloud: 1, fog: 0.12, tempF: 19, wind: 9, windDir: 300, snow: true, month: 1 }),
  fog: () => ({ el: 9, az: 262, cloud: 0.5, fog: 0.85, tempF: 48, wind: 3, windDir: 90, snow: false, month: 10 }),
  sunset: () => ({ el: 4.5, az: 284, cloud: 0.42, fog: 0.08, tempF: 70, wind: 6, windDir: 240, snow: false, month: 8 }),
  night: () => ({ el: -20, az: 320, cloud: 0.3, fog: 0, tempF: 61, wind: 6, windDir: 240, snow: false, month: 9 }),
};
const SAMPLE_TEXT = {
  storm: "<b>Sample: a thunderstorm.</b> A line of storms comes in from 90 miles west and crosses downtown. This isn't the weather right now.",
  snow: "<b>Sample: snow.</b> Snow over the whole radar and ice on the lake. This isn't the weather right now.",
  fog: "<b>Sample: fog.</b> Late afternoon with the sun coming through. This isn't the weather right now.",
  sunset: "<b>Sample: a summer sunset.</b> The sun goes down behind the city from here. This isn't the weather right now.",
  night: "<b>Sample: a clear night.</b> This isn't the weather right now.",
};
let shown = null; // raster currently painted
function weatherNow() {
  const drift = Date.now() / 2.4e6 % 50;
  if (look) {
    const t = (performance.now() - lookStart) / 1000;
    shown = look === "storm" ? R.squall(92 - ((t * 1.7) % 112)) : look === "snow" ? uniform(27) : null;
    return { ...SAMPLE[look](), drift: 3 + t * 0.004, radar: shown ? R.polar(shown) : null };
  }
  const when = Date.now() - ago * 60000, w = fromForecast(live.forecast, new Date(when));
  shown = null;
  let shift = [0, 0];
  if (ago && frames.has(ago)) shown = frames.get(ago);
  else if (live.raster) {
    shown = live.raster;
    if (live.motion) { const h = clamp((Date.now() - live.valid) / 36e5, 0, 0.25); shift = live.motion.map((v) => v * h); }
  } else if (live.radarDown && w.precip > 0) shown = uniform(20 + Math.min(25, w.precip * 14));
  return { ...w, drift, radar: shown ? R.polar(shown, shift) : null };
}

function sayNow() {
  const el = $("now");
  if (look) { el.innerHTML = SAMPLE_TEXT[look]; return; }
  if (!live.loaded) return;
  const w = fromForecast(live.forecast), kind = w.tempF <= 28 ? "snow" : w.tempF < 38 ? "rain or snow" : "rain";
  const t = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" }).format(new Date());
  let a = `${t} in Chicago`;
  if (live.forecast) {
    const sky = w.fog > 0.4 ? "foggy" : w.cloud < 0.15 ? "clear" : w.cloud < 0.5 ? "partly cloudy" : w.cloud < 0.85 ? "mostly cloudy" : "cloudy";
    a += `, ${Math.round(w.tempF)}°F and ${sky}`;
  }
  let b;
  if (live.radarDown) b = live.forecast ? `I can't reach the radar, so any ${kind} here is a guess from current conditions.` : "I can't reach the radar or the weather, so this is just the time of day.";
  else {
    const ras = shown || live.raster, near = R.nearestRain(ras), mi = near && Math.round(near.km / 1.609);
    if (!near) b = "The radar is clear for 100 miles.";
    else if (near.km < 7) b = `It's ${{ snow: "snowing", rain: "raining" }[kind] || "raining or snowing"} downtown.`;
    else {
      b = `The nearest ${kind} is ${mi} miles ${R.compass(near.bearing)}`;
      const off = Math.abs(((near.bearing - 270 + 540) % 360) - 180);
      b += off > scene.fov / 2 ? ", outside the picture." : ".";
    }
    if (near && live.motion) {
      const mph = Math.hypot(...live.motion) / 1.609;
      if (mph > 6) b += ` It's moving ${R.compass((Math.atan2(live.motion[0], live.motion[1]) * 180) / Math.PI)} at about ${Math.round(mph / 5) * 5} mph.`;
    }
    if (ago) b = `Radar from ${ago} minutes ago. ` + b;
    if (!live.forecast) b += " I can't reach the rest of the weather, so the clouds are a guess.";
  }
  el.innerHTML = `<b>${a}.</b> ${b}`;
}

// ---- painting ----
function setScene() {
  scene.set(weatherNow());
  drawOver();
}
function repaint(fresh) {
  setScene(); sayNow();
  queue = []; qi = 0;
  stages = painter.stages(fresh);
  if (still) {
    for (const s of stages) canvas.strokes(s());
    stages = [];
    canvas.show();
  } else rate = (fresh ? 1900 : 2600) * Math.max(0.7, scene.A);
}
let lastSize = "";
function layout() {
  const box = $("frame").getBoundingClientRect(), portrait = box.width / box.height < 1.1;
  const dpr = Math.min(devicePixelRatio || 1, portrait ? 2.5 : 2), cap = portrait ? 1.1e6 : 2.1e6;
  const k = Math.min(dpr, Math.sqrt(cap / (box.width * box.height)));
  const w = Math.round(box.width * k), h = Math.round(box.height * k);
  const size = `${portrait} ${Math.round(w / 160)}`;
  if (size === lastSize) { drawOver(); return; }
  lastSize = size;
  canvas.resize(w, h, k);
  scene = new Scene(w / h); painter = new Painter(scene, (Math.random() * 1e9) | 0);
  repaint(true);
}

let last = 0, owed = 0, visible = true, nextSet = 0;
function tick(t) {
  if (!visible || document.hidden) { last = 0; running = false; return; }
  requestAnimationFrame(tick);
  const dt = last ? Math.min(0.1, (t - last) / 1000) : 0.016;
  last = t;
  if (t > nextSet) { nextSet = t + (look === "storm" ? 1500 : 45000); setScene(); if (!look) sayNow(); }
  busy = look === "storm" ? 1 : clamp(scene.anyRain * 1.2);
  if (qi >= queue.length && stages.length) { queue = stages.shift()(); qi = 0; }
  if (qi < queue.length) {
    owed += dt * rate;
    const n = Math.min(Math.floor(owed), 400);
    owed = Math.min(owed - n, 400);
    if (n < 1) return;
    canvas.strokes(queue.slice(qi, (qi += n * STRIDE)));
    canvas.show();
    return;
  }
  owed += dt * (look === "storm" ? 700 : 60 + busy * 120) * Math.max(0.7, scene.A);
  if (owed < 6) return;
  const n = Math.floor(owed);
  owed -= n;
  canvas.strokes(painter.touch(n, busy));
  if (Math.random() < 0.03) canvas.strokes(painter.accents());
  canvas.show();
}
let running = false;
function run() {
  if (!begun || still || running || !visible || document.hidden) return;
  running = true; last = 0;
  requestAnimationFrame(tick);
}

// ---- radar overlay ----
const KEY = [[15, 38, "64,168,92"], [38, 48, "232,196,64"], [48, 58, "226,120,52"], [58, 99, "206,48,48"]];
function drawOver() {
  const c = $("over");
  if (c.hidden || !scene) return;
  const box = $("frame").getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
  c.width = box.width * k; c.height = box.height * k;
  const x = c.getContext("2d"), W = c.width, H = c.height, hz = scene.H * H, nx = 90, ny = 60;
  if (shown) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const b = scene.bearing(((i + 0.5) / nx - 0.5) * scene.A), km = scene.km((j + 0.5) / ny);
    const [px, py] = R.project(...R.destination(b, km)), v = shown[Math.round(py) * R.RASTER + Math.round(px)] || 0;
    const e = KEY.find(([lo, hi]) => v >= lo && v < hi);
    if (e) { x.fillStyle = `rgba(${e[2]},.62)`; const x0 = Math.round((i / nx) * W), y0 = Math.round(hz - ((j + 1) / ny) * hz); x.fillRect(x0, y0, Math.round(((i + 1) / nx) * W) - x0, Math.round(hz - (j / ny) * hz) - y0); }
  }
  x.font = `500 ${12 * k}px Inter, sans-serif`; x.lineWidth = k; x.textBaseline = "middle";
  const label = (t, lx, ly) => {
    const w = x.measureText(t).width + 12 * k;
    x.fillStyle = "rgba(28,30,38,.78)"; x.fillRect(lx - w / 2, ly - 10 * k, w, 20 * k);
    x.fillStyle = "#fff"; x.textAlign = "center"; x.fillText(t, lx, ly + k);
  };
  x.strokeStyle = "rgba(255,255,255,.75)"; x.setLineDash([5 * k, 5 * k]);
  for (const mi of [10, 25, 50]) {
    const y = hz - scene.tOf(mi * 1.609) * hz;
    x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke();
    label(`${mi} miles`, 44 * k, y);
  }
  x.setLineDash([]); x.beginPath(); x.moveTo(0, hz); x.lineTo(W, hz); x.stroke();
  label("93 miles", 44 * k, hz); label("overhead", 44 * k, 16 * k);
  for (const [b, t] of [[225, "SW"], [247.5, "WSW"], [270, "W"], [292.5, "WNW"], [315, "NW"]]) {
    const lx = ((b - 270) / scene.fov + 0.5) * W;
    if (lx > 20 * k && lx < W - 20 * k) label(t, lx, hz + 22 * k);
  }
}

// ---- controls ----
function press(name) {
  look = SAMPLE[name] ? name : "";
  lookStart = performance.now();
  for (const b of $("looks").children) b.setAttribute("aria-pressed", String(b.dataset.look === look));
  $("pastlabel").hidden = !!look;
  ago = 0; $("past").value = 0; $("pastout").value = "Now";
  nextSet = 0;
  repaint(false); run();
}
$("looks").addEventListener("click", (e) => { const b = e.target.closest("[data-look]"); if (b) press(b.dataset.look); });
$("radar").addEventListener("click", () => {
  const on = $("over").hidden;
  $("over").hidden = !on;
  $("radar").setAttribute("aria-pressed", String(on));
  drawOver();
});
$("past").addEventListener("input", () => { const m = -$("past").value; $("pastout").value = m ? `${m} minutes ago` : "Now"; });
$("past").addEventListener("change", async () => {
  const m = -$("past").value;
  try { if (m) await frame(m); } catch { $("pastout").value = "Not available"; return; }
  if (-$("past").value !== m || look) return;
  ago = m;
  repaint(false); run();
});

// ---- go ----
try {
  canvas = new PaintCanvas($("paint"));
} catch (e) {
  $("nogl").hidden = false;
}
refresh().then(() => { if (scene && !look) { begun ? repaint(false) : start(); run(); } else sayNow(); }).catch(() => {});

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
    look = wanted; lookStart = performance.now(); $("pastlabel").hidden = true;
    for (const b of $("looks").children) b.setAttribute("aria-pressed", String(b.dataset.look === look));
    start();
  } else setTimeout(start, 2500);
  let t;
  addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => begun && layout(), 200); });
  document.addEventListener("visibilitychange", run);
  new IntersectionObserver((es) => { visible = es.at(-1).isIntersecting; run(); }).observe($("frame"));
  const el = $("paint");
  el.addEventListener("webglcontextlost", (e) => e.preventDefault());
  el.addEventListener("webglcontextrestored", () => { canvas.build(); lastSize = ""; layout(); run(); });
} else scene = new Scene(1.6);
setInterval(() => {
  if (document.hidden) return;
  refresh().then(() => { if (!look && begun && !ago) { setScene(); sayNow(); if (still) repaint(false); } }).catch(() => {});
}, 300000);
