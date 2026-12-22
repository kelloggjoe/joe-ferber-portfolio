// Sound effects are synthesised here, the music lives in music.js. No audio files.
import { Music } from './music.js?v=19';
let ac, out, song, bus, fx, crowd, wet, wetOn = false, noiseBuf, dst, pans, on = true, vm = 2, vf = 2, scene_ = 'menu', roof_ = 'dusk', vary = 1, seen = {}, calmT = 0, calm = 0;
const LV = [0, .45, .75, 1.1], hz = n => 440 * 2 ** ((n - 69) / 12);
export function start() {
  if (ac) { if (ac.state !== 'running') ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)(); build(ac, ac.destination); setInterval(() => { if (ac.state === 'running') song.tick(); }, 60);
}
// iPhones stop the sound for calls, alarms and app switches. Safe to call at any time.
export function wake() { if (ac && ac.state !== 'running' && ac.state !== 'closed') ac.resume?.().catch?.(() => {}); }
function build(c, dest) {
  out = c.createGain(); out.gain.value = on ? .55 : 0; const cmp = c.createDynamicsCompressor(); cmp.threshold.value = -16; cmp.ratio.value = 4; cmp.attack.value = .004; cmp.release.value = .18; const lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; out.connect(cmp).connect(lim).connect(dest);
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  bus = c.createGain(); bus.gain.value = .42 * LV[vm]; bus.connect(out); song = new Music(c, bus, noiseBuf); song.set(scene_); song.place(roof_);
  fx = c.createGain(); fx.gain.value = LV[vf]; fx.connect(out); dst = fx; pans = [-.55, -.28, 0, .28, .55].map(v => { const p = c.createStereoPanner(); p.pan.value = v; p.connect(fx); return p; });
  wet = c.createGain(); wet.gain.value = wetOn ? .03 : 0; wet.connect(fx); { const n = c.createBufferSource(), h = c.createBiquadFilter(); n.buffer = noiseBuf; n.loop = true; h.type = 'highpass'; h.frequency.value = 3200; n.connect(h).connect(wet); n.start(); }
  crowd = c.createGain(); crowd.gain.value = .02; crowd.connect(fx); for (const [f, q, g] of [[520, .7, 1], [1150, 1.4, .5]]) { const n = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); n.buffer = noiseBuf; n.loop = true; n.playbackRate.value = q; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; v.gain.value = g; n.connect(b).connect(v).connect(crowd); n.start(); }
}
export function rain(v) { wetOn = v; if (wet) wet.gain.setTargetAtTime(v ? .03 : 0, ac.currentTime, .6); }
export function mute(m) { on = !m; if (out) out.gain.setTargetAtTime(on ? .55 : 0, ac.currentTime, .03); }
export function volume(m, f) { vm = m; vf = f; if (bus) { bus.gain.setTargetAtTime(.42 * LV[m], ac.currentTime, .05); fx.gain.setTargetAtTime(LV[f], ac.currentTime, .05); } }
export function scene(s) { scene_ = s; if (song) { song.set(s); if (s !== 'match') { song.hot = false; crowd.gain.setTargetAtTime(s === 'menu' ? .012 : .006, ac.currentTime, .3); calm = 0; } } }
export function place(name) { roof_ = name; if (song) song.place(name); }
export function heat(h) { if (song) song.hot = h; }
export function pause() { /* the music thins out by itself, see scene() */ }
// the crowd leans in as the ball nears either goal
export function crowdAt(u, playing) { if (!ac) return; const t = ac.currentTime; if (t < calmT || t < calm + .25) return; calm = t; crowd.gain.setTargetAtTime(.018 + (playing ? Math.max(0, u - .45) * .075 : 0), t, .45); }
const now = () => ac.currentTime;
function tone(f0, f1, len, type, vol, at = now(), to = dst) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0 * vary, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * vary), at + len); g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(vol, at + .003); g.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(g).connect(to); o.start(at); o.stop(at + len + .02); }
function hiss(freq, len, vol, at = now(), to = dst, type = 'bandpass') { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noiseBuf; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + len); n.connect(f).connect(g).connect(to); n.start(at, Math.random()); n.stop(at + len + .02); }
function roar(v, len) { const t = now(); calmT = t + len + .8; crowd.gain.cancelScheduledValues(t); crowd.gain.setTargetAtTime(v, t, .08); crowd.gain.setTargetAtTime(.02, t + len, .7); }
// voices: a chirp for raccoons, a coo for pigeons, then squeaks, meows, croaks, squawks and hoots
let sides = [0, 1]; export function cast(t) { sides = t; }
function voice(tm, up, at = now()) {
  tm = sides[tm];
  if (tm === 2) { for (let i = 0; i < 2; i++) tone(up ? 1700 : 2100, up ? 2500 : 1300, .07, 'square', .05, at + i * .1); return; }
  if (tm === 3) { tone(up ? 520 : 760, up ? 940 : 520, .13, 'sawtooth', .07, at); tone(up ? 940 : 520, up ? 620 : 330, .2, 'sawtooth', .07, at + .13); return; }
  if (tm === 4) { for (let i = 0; i < (up ? 3 : 2); i++) { tone(150, up ? 105 : 80, .1, 'square', .12, at + i * .13); tone(310, 240, .08, 'sawtooth', .05, at + i * .13); } return; }
  if (tm === 5) { for (let i = 0; i < 3; i++) tone(up ? 1250 : 1050, up ? 760 : 520, .11, 'sawtooth', .07, at + i * .13); return; }
  if (tm === 6) { tone(330, 300, .12, 'sine', .3, at); tone(up ? 400 : 300, up ? 340 : 230, .3, 'sine', .32, at + .17); return; }
  if (tm) { tone(up ? 420 : 520, up ? 560 : 330, .16, 'triangle', .2, at); tone(up ? 520 : 400, up ? 430 : 280, .2, 'triangle', .16, at + .15); } else for (let i = 0; i < 3; i++) tone((up ? 900 : 800) + i * (up ? 170 : -140), (up ? 1300 : 560) + i * 60, .065, 'sawtooth', .07, at + i * .075); }
function brass(list, step, len, vol = .1) { list.forEach((ch, i) => ch.forEach((n, k) => song.note(n, now() + i * step, i === list.length - 1 ? len * 3 : len, 'sawtooth', vol * 1.9, 2800, { det: k * 6 - 6, fall: .6, sus: .75, to: fx }))); }
const GAP = { bounce: .07, thud: .08, bump: .12, wall: .08, clang: .08, bighit: .05, tackle: .05, block: .05, hit: .04, slide: .04 }, LOOSE = new Set(['pass', 'shot', 'bighit', 'block', 'tackle', 'hit', 'slide', 'deke', 'bounce', 'thud', 'poke', 'wall', 'save', 'catch', 'trade', 'bump']);
// how far the music drops and for how long
const DIP = { goal: [.45, 1.6], super: [.35, .7], hold: [.12, .95], boom: [.5, .4], zap: [.6, .7], leap: [.6, .4], end: [.3, 1.5], meter: [.6, 1.4], overtime: [.4, .8] };
export function play(e, M) {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime, w = e.p || e.v || e.by || (e.x !== undefined ? e : null); dst = w ? pans[Math.max(0, Math.min(4, Math.round(w.x / 40 * 2 + 2)))] : fx;
  // The same sound twice at once is just louder, so repeats within a blink are dropped. Hits, kicks and bounces vary a little in pitch.
  if (GAP[e.type] && t - (seen[e.type] ?? -9) < GAP[e.type]) return; seen[e.type] = t; vary = LOOSE.has(e.type) ? .93 + Math.random() * .14 : 1; const d = DIP[e.type]; if (d) song.dip(...d);
  switch (e.type) {
    case 'pass': tone(e.perfect ? 420 : 240, e.perfect ? 700 : 110, .1, 'sine', .5); hiss(1500, .04, .25); if (e.perfect) tone(880, 1320, .16, 'triangle', .22); break;
    case 'shot': tone(190 + e.power * 30, 50, .16 + e.power * .14, 'sine', .55 + e.power * .35); hiss(900 + e.power * 700, .08 + e.power * .05, .3 + e.power * .3); if (e.power > .75) tone(95, 38, .22, 'triangle', .4); if (e.perfect) tone(660, 1760, .3, 'triangle', .25); if (e.trick) { hiss(2200, .22, .35); tone(500, 1100, .16, 'triangle', .25); } if (e.bend > .3) tone(1200, 500, .35, 'sine', .1); break;
    case 'super': tone(300, 35, .8, 'sawtooth', .5); hiss(500, .7, .8); roar(.2, 1); break;
    case 'meter': tone(110, 440, .8, 'sawtooth', .16); break;
    case 'tick': tone([150, 620, 990][e.grade], [110, 640, 1320][e.grade], .16, 'square', .16); break;
    case 'charge': tone(110, 330, .6, 'sawtooth', .05); break;
    case 'dot': tone(520 * 2 ** ((e.n || 0) % 12 / 12), 620 * 2 ** ((e.n || 0) % 12 / 12), .06, 'triangle', .22); break;
    case 'hop': tone(300, 620, .1, 'triangle', .22); break;
    case 'focus': tone(900, 260, .35, 'sine', .3); break;
    case 'slide': case 'hit': case 'deke': hiss(1300, .16, .18); break;
    case 'tackle': hiss(500, .14, .6); tone(140, 60, .12, 'sine', .6); break;
    case 'bighit': case 'block': tone(120, 38, .22, 'square', .4); hiss(700, .12, .6); roar(.07, .3); if (e.type === 'bighit') voice(e.v.team, false, t + .1); break;
    case 'zap': for (let i = 0; i < 14; i++) tone(1500 - (i % 5) * 170, 180, .06, 'sawtooth', .44 - i * .02, t + i * .07); break;
    case 'wall': case 'clang': tone(520, 430, .14, 'square', .1); hiss(3000, .1, .2); break;
    case 'save': case 'catch': if (e.style === 'tip') { hiss(1900, .08, .6); tone(360, 220, .1, 'triangle', .3); roar(.15, .7); } else { hiss(420, .12, 1.1); tone(170, 90, .1, 'sine', .45); if (e.style === 'parry') { tone(240, 70, .14, 'square', .2); roar(.13, .6); } } break;
    case 'blown': case 'beaten': tone(200, 40, .4, 'sawtooth', .4); hiss(2600, .3, .4); break;
    case 'post': { const g = Math.min(1, e.v / 20); tone(1180, 1120, .5, 'triangle', .3 * g); tone(1870, 1800, .32, 'sine', .22 * g); tone(240, 160, .09, 'square', .3 * g); if (e.near) roar(.16, .5); break; }
    case 'trade': tone(150, 45, .2, 'square', .36); hiss(900, .12, .7); tone(420, 160, .12, 'triangle', .25); roar(.08, .3); break;
    case 'thud': hiss(360, .09, .6); tone(150, 80, .08, 'sine', .35); break;
    case 'poke': hiss(1200, .06, .3); tone(230, 110, .09, 'sine', .45); break;
    case 'bump': hiss(500, .07, .25); break;
    case 'bounce': if (e.hard) { tone(150 + 60 * e.hard, 80, .07, 'sine', .3 * e.hard); hiss(700, .04, .2 * e.hard); } break;
    case 'jump': tone(260, 620, .16, 'sine', .28); hiss(1500, .12, .15); break;
    case 'land': hiss(420, .07, .3); tone(130, 70, .07, 'sine', .3); break;
    case 'leap': tone(180, 900, .4, 'sawtooth', .22); hiss(1800, .35, .4); break;
    case 'hold': tone(1320, 1320, 1, 'sine', .16); tone(990, 990, 1, 'sine', .12); break;
    case 'freeze': [2100, 2700, 3300].forEach((f, i) => tone(f, f * .8, .25, 'sine', .14, t + i * .04)); break;
    case 'shatter': case 'splash': hiss(4200, .25, .5); tone(2600, 900, .15, 'triangle', .2); break;
    case 'pounce': tone(160, 420, .2, 'square', .3); break;
    case 'stun': tone(900, 500, .5, 'triangle', .25); break;
    case 'swat': tone(330, 80, .3, 'square', .3); break;
    case 'boom': tone(100, 25, .6, 'sine', 1); hiss(300, .5, .9); break;
    case 'award': tone(660, 660, .07, 'triangle', .3); tone(990, 990, .12, 'triangle', .3, t + .08); break;
    case 'item': tone(400, 900, .15, 'triangle', .3); break;
    case 'slip': tone(900, 200, .3, 'sine', .3); break;
    case 'whistle': tone(2300, 2250, .22, 'square', .07); tone(2380, 2330, .22, 'square', .05); break;
    case 'overtime': brass([[59, 63, 66], [59, 63, 66], [63, 66, 71]], .16, .14); break;
    case 'whoosh': hiss(500, .22, .16); hiss(1500, .16, .1, t + .07); tone(150, 420, .2, 'sine', .12); break;
    case 'roll': hiss(300, .4, .25); hiss(1100, .35, .2, t + .28); tone(70, 260, .42, 'triangle', .3); tone(420, 90, .4, 'sine', .22, t + .5); break;
    case 'early': tone(190, 150, .06, 'sine', .18); break;
    case 'ui': tone(700, 880, .05, 'triangle', .16); break;
    case 'win': brass([[64, 67, 71], [67, 71, 74], [69, 72, 76], [71, 76, 79]], .15, .13); roar(.16, 2); break;
    case 'lose': brass([[64, 67, 71], [62, 66, 69], [59, 62, 67], [57, 60, 64]], .24, .2, .08); break;
    case 'cup': brass([[67, 71, 74], [67, 71, 74], [69, 72, 76], [71, 74, 79], [74, 79, 83]], .19, .17, .12); roar(.2, 4); break;
    case 'end': song.hot = false; for (const d of [0, .3, .6]) tone(2300, 2200, d === .6 ? .6 : .2, 'square', .1, t + d); roar(.2, 2); break;
    case 'goal': roar(.26, 2.4); hiss(420, .5, .5); brass(e.pts === 2 ? [[64, 67, 71], [66, 69, 74], [67, 71, 76], [71, 76, 79]] : [[64, 67, 71], [64, 67, 71], [67, 71, 76]], .13, .12); if (e.team !== undefined) { voice(e.team, true, t + .45); voice(e.team, true, t + .95); } break;
  }
}
// Used by checks: renders seconds of a scene to a buffer so levels can be measured without speakers.
export async function measure(s, seconds, events = [], hot = false) {
  const was = seen; seen = {}; const keep = [ac, out, song, bus, fx, crowd, wet, noiseBuf, dst, pans], c = new OfflineAudioContext(2, 44100 * seconds, 44100); ac = { __proto__: c }; scene_ = s; let clock = 0; const C = new Proxy(c, { get: (o, k) => k === 'currentTime' ? clock : k === 'state' ? 'running' : typeof o[k] === 'function' ? o[k].bind(o) : o[k] }); ac = C; build(C, c.destination); song.set(s); song.hot = hot;
  for (clock = 0; clock < seconds - .3; clock += .1) { song.tick(); while (events.length && events[0][0] <= clock) play(events.shift()[1]); } const b = await c.startRendering(); [ac, out, song, bus, fx, crowd, wet, noiseBuf, dst, pans] = keep; seen = was; return b;
}
