// Words and icons for the weather widget.

const KINDS = [
  [[0], "Clear", "sun"], [[1], "Mostly clear", "sun"], [[2], "Partly cloudy", "part"], [[3], "Cloudy", "cloud"],
  [[45], "Fog", "fog"], [[48], "Freezing fog", "fog"], [[51, 53, 55], "Drizzle", "rain"], [[56, 57], "Freezing drizzle", "rain"],
  [[61], "Light rain", "rain"], [[63], "Rain", "rain"], [[65], "Heavy rain", "rain"], [[66, 67], "Freezing rain", "rain"],
  [[71], "Light snow", "snow"], [[73], "Snow", "snow"], [[75], "Heavy snow", "snow"], [[77], "Snow grains", "snow"],
  [[80, 81], "Rain showers", "rain"], [[82], "Heavy showers", "rain"], [[85, 86], "Snow showers", "snow"],
  [[95], "Thunderstorm", "storm"], [[96, 99], "Thunderstorm with hail", "storm"],
];
export function condition(code, night = false) {
  const k = KINDS.find(([c]) => c.includes(code));
  if (!k) return { text: "", icon: "cloud" };
  return { text: k[1], icon: night && k[2] === "sun" ? "moon" : k[2] };
}

const SHORT = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const wind = (mph, deg) => Math.round(mph) < 1 ? "Calm" : `${SHORT[Math.round(deg / 45) % 8]} ${Math.round(mph)} mph`;
// "2026-12-11T07:08" to "7:08 AM". Open-Meteo already gives Chicago time.
export function clock(iso) {
  const [h, m] = iso.slice(11, 16).split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// Rows for the detailed view. Anything missing from the feed is left out.
export function rows(now, day, rain) {
  const out = [], ok = (v) => v !== undefined && v !== null;
  if (now) {
    if (ok(now.apparent_temperature)) out.push(["Feels like", `${Math.round(now.apparent_temperature)}°`]);
    if (ok(now.wind_speed_10m)) out.push(["Wind", wind(now.wind_speed_10m, now.wind_direction_10m ?? 0)]);
    if (ok(now.relative_humidity_2m)) out.push(["Humidity", `${now.relative_humidity_2m}%`]);
    if (ok(now.visibility)) out.push(["Visibility", now.visibility >= 16000 ? "10+ miles" : `${(now.visibility / 1609).toFixed(1)} miles`]);
  }
  if (ok(day?.precipitation_probability_max?.[0])) out.push(["Chance of rain or snow", `${day.precipitation_probability_max[0]}%`]);
  if (rain) out.push([now && now.temperature_2m <= 34 ? "Snow nearby" : "Rain nearby", rain]);
  if (day?.sunrise?.[0]) out.push(["Sunrise", clock(day.sunrise[0])]);
  if (day?.sunset?.[0]) out.push(["Sunset", clock(day.sunset[0])]);
  return out;
}

// Icons are a few brush dabs, in the painting's colors.
const dab = (x, y, a, l, w, c) => `<ellipse cx="${x}" cy="${y}" rx="${l}" ry="${w}" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`;
const cloud = (dark) => {
  const [a, b, c] = dark ? ["#6b6f92", "#50557c", "#8589a8"] : ["#a9aec8", "#8d93b8", "#c3c3d4"];
  return dab(18, 22, -18, 10, 5, c) + dab(29, 19, 14, 10, 5.5, a) + dab(14, 28, 4, 10, 4.5, a) + dab(27, 27, -6, 13, 5, b) + dab(37, 27, 10, 8, 4.5, c) + dab(24, 32, 2, 15, 3.5, a);
};
const sun = (x, y, r) => {
  let s = "";
  for (let i = 0; i < 9; i++) { const t = (i / 9) * 6.283 + 0.2; s += dab(+(x + Math.cos(t) * r * 1.65).toFixed(1), +(y + Math.sin(t) * r * 1.65).toFixed(1), Math.round((t * 180) / Math.PI + 12), +(r * 0.36).toFixed(1), +(r * 0.15).toFixed(1), i % 2 ? "#f0a64a" : "#e8834a"); }
  return s + dab(x, y - r * 0.3, -14, r * 0.95, r * 0.6, "#f2a24b") + dab(x - r * 0.1, y + r * 0.32, 12, r * 0.9, r * 0.55, "#ee8445") + dab(x + r * 0.15, y - r * 0.1, -30, r * 0.5, r * 0.28, "#f8c877");
};
const fall = (c, a, l, w) => [[13, 40], [22, 42], [31, 40], [17, 47], [27, 48]].map(([x, y]) => dab(x, y, a, l, w, c)).join("");
const ICON = {
  sun: () => sun(25, 25, 12),
  moon: () => dab(19, 22, 68, 14, 5, "#5d6a9c") + dab(23, 33, 38, 13, 5, "#7784b4") + dab(19, 28, 55, 11, 4, "#8f9bc4") + dab(37, 15, -20, 2.4, 1.6, "#e0a253"),
  part: () => sun(33, 17, 8.5) + cloud(false).replace(/^/, '<g transform="translate(-2 8)">') + "</g>",
  cloud: () => cloud(false),
  rain: () => cloud(true) + fall("#5a83b4", 108, 3.6, 1.3),
  snow: () => cloud(false) + fall("#7f9cc9", 20, 2.1, 1.7),
  storm: () => cloud(true) + dab(27, 38, 115, 5, 1.6, "#e8a03c") + dab(24, 44, 12, 3.4, 1.4, "#e8a03c") + dab(22, 48, 115, 4, 1.4, "#e8a03c"),
  fog: () => [[12, 0, "#a9aec8"], [20, -2, "#c9bcb8"], [28, 2, "#8d93b8"], [36, -1, "#bdb6c4"]].map(([y, a, c], i) => dab(24 + (i % 2) * 4, y, a, 18, 2.6, c)).join(""),
};
export const icon = (name) => `<svg viewBox="0 0 50 50">${(ICON[name] || ICON.cloud)()}</svg>`;
