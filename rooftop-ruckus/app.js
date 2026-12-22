import { Match, ITEM_NAMES, METER, TEAMS } from './lib/sim.js?v=5';
import { View } from './lib/view.js?v=5';
import * as input from './lib/input.js?v=5';
import * as audio from './lib/audio.js?v=5';

const $ = id => document.getElementById(id), KEY = 'rooftop-ruckus', STEP = 1 / 120;
const coarse = matchMedia('(pointer: coarse)').matches;
const opt = { mode: '0', level: 'normal', minutes: '3', sound: true };
try { Object.assign(opt, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage blocked, defaults are fine */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch { /* same */ } };

let view, M, state = 'title', acc = 0, last = performance.now(), hints = [], hintT = 0, startWas = false, howFrom = 'title';
const demo = () => new Match({ level: 'normal', humans: [false, false], minutes: 5 });
const two = () => opt.mode === '2';

function show(s) {
  state = s; document.body.classList.toggle('live', s === 'play'); for (const id of ['title', 'how', 'paused', 'over']) $(id).hidden = id !== s;
  $('hud').hidden = s === 'title' || s === 'over' || (s === 'how' && howFrom === 'title'); $('pause').hidden = s !== 'play'; $('pad').hidden = !(coarse && s === 'play');
  input.clear(); if (s === 'play') document.activeElement?.blur(); else $(s).querySelector('.go')?.focus({ preventScroll: true });
}
function begin() {
  audio.start(); audio.mute(!opt.sound); call('');
  M = new Match({ minutes: +opt.minutes, level: opt.level, humans: two() ? [true, true] : [opt.mode === '0', opt.mode === '1'] });
  hints = two() || coarse ? [] : ['WASD to move, Shift to sprint', 'J passes, hold K to shoot', 'Without the ball: J switches, K slides, L hits', 'Press J or K as a pass arrives for a one-touch', 'Hold K and steer up or down to bend a shot', 'I with J lobs it. Press K to hit it out of the air'];
  hintT = 0; acc = 0; show('play');
}
let callT;
function call(text, small) { const c = $('call'); c.className = 'call' + (small ? ' small' : ''); c.textContent = text; if (text) { void c.offsetWidth; c.classList.add('on'); clearTimeout(callT); callT = setTimeout(() => c.classList.remove('on'), 1300); } }

const mine = tm => M.humans[tm];
function onEvent(e) {
  view.onEvent(e, M); if (state !== 'play') return; audio.play(e);
  if (e.type === 'goal') call(e.pts === 2 ? 'Double goal!' : 'Goal!');
  if (e.type === 'overtime') call('Next goal wins');
  if (e.type === 'super') call(e.grade === 4 ? 'Perfect!' : 'Skyline Shot', true);
  if (e.type === 'denied') call('Denied', true);
  if (e.type === 'pass' && e.perfect && mine(e.p.team)) call('Perfect pass', true);
  if (e.type === 'shot' && mine(e.p.team)) { const trick = { overhead: 'Overhead kick', scissor: 'Scissor kick', header: 'Header' }[e.trick]; if (e.perfect || trick) call(e.perfect ? (trick ? 'Perfect ' + trick.toLowerCase() : 'Perfect strike') : trick, true); }
  if (e.type === 'end') setTimeout(over, 1800);
}
function over() {
  if (state !== 'play') return; const w = M.score[0] > M.score[1] ? 0 : 1, solo = !two(), won = mine(w);
  $('overH').textContent = `${solo ? (won ? 'You win' : 'You lose') : TEAMS[w].name.split(' ')[1] + ' win'}, ${M.score[w]} to ${M.score[1 - w]}`;
  const rows = [['Shots', 'shots'], ['Saves', 'saves'], ['Tackles', 'tackles'], ['Perfect passes', 'perfect'], ['Skyline Shots', 'supers'], ['Knocked into the rail', 'zaps']];
  $('overT').innerHTML = '<tr><th></th><th>Raccoons</th><th>Pigeons</th></tr>' + rows.map(([n, k]) => `<tr><th>${n}</th><td>${M.stats[0][k]}</td><td>${M.stats[1][k]}</td></tr>`).join('');
  show('over');
}
const itemsKey = ['', ''], shown = {}, text = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
function hud(dt) {
  text('s0', M.score[0]); text('s1', M.score[1]);
  const c = Math.ceil(M.clock), k = $('clock'); text('clock', M.overtime ? 'Extra' : `${c / 60 | 0}:${String(c % 60).padStart(2, '0')}`); k.classList.toggle('ot', M.overtime);
  for (const t of [0, 1]) { const s = M.items[t].join(); if (s !== itemsKey[t]) { itemsKey[t] = s; $('i' + t).replaceChildren(...M.items[t].map(i => Object.assign(document.createElement('div'), { textContent: ITEM_NAMES[i] }))); } }
  const m = M.meter && M.meter.fire === undefined ? M.meter : null; if ($('meter').hidden !== !m) $('meter').hidden = !m;
  if (m) { // the needle starts on the right, runs out to the left green, then comes home to a second green on the right
    const zone = (id, z, w) => { $(id).style.left = (1 - z - w) * 100 + '%'; $(id).style.width = w * 200 + '%'; }, second = m.first !== null || m.t > METER.out;
    zone('y1', METER.z1, METER.yellow); zone('g1', METER.z1, METER.green); $('y2').hidden = $('g2').hidden = !second; if (second) { zone('y2', METER.z2, m.g2 + METER.yellow - METER.green); zone('g2', METER.z2, m.g2); }
    $('needle').style.left = (1 - m.u) * 100 + '%'; $('mk').hidden = m.first === null; if (m.first !== null && !m.mk) m.mk = 1 - m.u; if (m.mk) $('mk').style.left = m.mk * 100 + '%';
    text('meterText', mine(m.p.team) ? (second ? 'Now the right green' : 'Press shoot on the left green') : 'Hit their captain, or mash hit to rattle the needle');
  }
  const h = $('hint'); if (hints.length && M.phase === 'play') { hintT += dt; if (hintT > 5) { hintT = 0; hints.shift(); } } h.hidden = !hints.length || !!m; if (hints[0]) h.textContent = hints[0];
}
// The engine runs at a fixed 120 steps a second. Drawing between the last two steps keeps motion even on any display.
const from = new Float32Array(33), real = new Float32Array(33);
const bodies = f => { M.players.forEach((p, i) => f(p, i * 3)); f(M.ball, 30); };
function mark() { bodies((o, i) => { from[i] = o.x; from[i + 1] = o.z; from[i + 2] = o.y || 0; }); }
function between(u, draw) {
  bodies((o, i) => { real[i] = o.x; real[i + 1] = o.z; real[i + 2] = o.y || 0; if (Math.abs(o.x - from[i]) + Math.abs(o.z - from[i + 1]) < 1.5) { o.x = from[i] + (o.x - from[i]) * u; o.z = from[i + 1] + (o.z - from[i + 1]) * u; if (i === 30) o.y = from[32] + (o.y - from[32]) * u; } });
  draw(); bodies((o, i) => { o.x = real[i]; o.z = real[i + 1]; if (i === 30) o.y = real[32]; });
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); view.pace(now - last); last = now;
  const st = input.startPressed(); if (st && !startWas) state === 'play' ? pause() : state === 'paused' ? resume() : state === 'title' || state === 'over' ? begin() : 0; startWas = st;
  const live = state === 'play', demoing = state === 'title' || (state === 'how' && howFrom === 'title');
  if (live || demoing || state === 'over') {
    if (live) { const [a, b] = input.read(two()); if (two()) { M.input[0] = a; M.input[1] = b; } else M.input[+opt.mode] = a; }
    acc += dt; while (acc >= STEP) { if (acc < STEP * 2) mark(); M.step(STEP); acc -= STEP; }
    for (const e of M.drain()) onEvent(e);
    if (demoing && M.phase === 'end') M = demo();
  }
  if (live) hud(dt);
  between(live || demoing || state === 'over' ? acc / STEP : 1, () => view.render(M, live || demoing || state === 'over' ? dt : 0, demoing));
}
function pause() { if (state === 'play') { show('paused'); audio.pause(true); } }
function resume() { audio.pause(false); show('play'); }
function openHow(from) { howFrom = from; show('how'); }

const touchKeys = [['Stick', 'Move. Push past the edge to sprint'], ['Pass', 'Pass, or switch player'], ['Shoot', 'Hold and release, or slide tackle'], ['Hit', 'Spin or hop with the ball, big hit without it'], ['Lob', 'Hold with pass or shoot'], ['Item', 'Use your item']];
const keyRows = [['', 'Keyboard', 'Gamepad', '2P left', '2P right'], ['Move', 'WASD', 'Stick', 'WASD', 'Arrows'], ['Sprint', 'Shift', 'RB', 'L Shift', 'R Shift'], ['Pass, or switch player', 'J', 'A', 'F', ','], ['Shoot, or slide tackle', 'K', 'X', 'G', '.'], ['Trick, or big hit', 'L', 'Y', 'H', '/'], ['Hold for a lob', 'I', 'LB', 'R', 'L'], ['Use item', 'U', 'B', 'T', ';'], ['Swap items', 'O', 'View', 'Y', "'"]];
$('keys').innerHTML = coarse ? touchKeys.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join('') : keyRows.map((r, i) => `<tr>${r.map((c, j) => i && j ? `<td><kbd>${c}</kbd></td>` : `<th>${c}</th>`).join('')}</tr>`).join('');

function paint() { for (const f of document.querySelectorAll('[data-opt]')) for (const b of f.querySelectorAll('button')) b.setAttribute('aria-pressed', opt[f.dataset.opt] === b.dataset.v); document.querySelector('[data-opt=level]').hidden = two(); $('mute').setAttribute('aria-pressed', opt.sound); $('waves').style.display = opt.sound ? '' : 'none'; }
if (coarse) { document.querySelector('[data-opt=mode] [data-v="2"]').hidden = true; if (two()) opt.mode = '0'; }
document.addEventListener('click', e => { const b = e.target.closest('[data-opt] button'); if (b) { opt[b.parentElement.dataset.opt] = b.dataset.v; save(); paint(); } });
$('play').onclick = $('again').onclick = begin; $('howBtn').onclick = () => openHow('title'); $('pauseHow').onclick = () => openHow('paused'); $('howClose').onclick = () => show(howFrom);
$('pause').onclick = pause; $('resume').onclick = resume; const menu = () => { audio.pause(false); M = demo(); show('title'); }; $('quit').onclick = $('toMenu').onclick = menu;
$('mute').onclick = () => { opt.sound = !opt.sound; save(); paint(); audio.mute(!opt.sound); $('mute').blur(); };
addEventListener('keydown', e => { if (e.code === 'Escape' && !e.repeat) state === 'play' ? pause() : state === 'paused' ? resume() : state === 'how' ? show(howFrom) : 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); addEventListener('blur', () => { if (!navigator.webdriver) pause(); });

// Safari on iPhone zooms on fast repeated taps unless the touch itself is cancelled. Buttons keep working because they use pointer events.
document.addEventListener('touchstart', e => { if (state === 'play' && !e.target.closest('.sys')) e.preventDefault(); }, { passive: false });
for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });

paint(); M = demo();
try { view = new View($('view')); } catch (e) { console.error(e); }
if (!view) { $('title').hidden = true; $('nogl').hidden = false; }
else { addEventListener('resize', () => view.size()); input.init(() => state === 'play', $('pad')); show('title'); window.ruckus = { get match() { return M; }, get view() { return view; } }; requestAnimationFrame(frame); }
