import { Match, METER, TEAMS } from './lib/sim.js?v=9';
import { View } from './lib/view.js?v=9';
import { Replay } from './lib/replay.js?v=9';
import { Practice, DRILLS } from './lib/practice.js?v=9';
import { icon } from './lib/icons.js?v=9';
import * as input from './lib/input.js?v=9';
import * as audio from './lib/audio.js?v=9';

const $ = id => document.getElementById(id), KEY = 'rooftop-ruckus', STEP = 1 / 120, SCREENS = ['title', 'setup', 'how', 'settings', 'paused', 'over'];
const coarse = matchMedia('(pointer: coarse)').matches;
const opt = { mode: '0', level: 'normal', minutes: '3', roof: 'dusk', sound: true, music: '2', fx: '3', replays: 'on', shake: 'on', rumble: 'on', quality: 'auto', cup: 0, cups: 0, wins: 0, played: 0 };
try { Object.assign(opt, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage blocked, defaults are fine */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch { /* same */ } };
const CUP = [{ level: 'easy', roof: 'dusk', at: 'Dusk' }, { level: 'normal', roof: 'rain', at: 'Night rain' }, { level: 'hard', roof: 'dawn', at: 'Sunrise' }];

let view, M, state = 'title', kind = 'match', acc = 0, last = performance.now(), hints = [], hintT = 0, startWas = false, backTo = 'title', drills = null, intro = 0, overT = 0, wasPress = false;
const tape = new Replay(), two = () => kind === 'match' && opt.mode === '2', me = () => +(opt.mode === '1');
const demo = () => new Match({ level: 'normal', humans: [false, false], minutes: 5 });
const inGame = s => s === 'play' || s === 'paused' || (backTo === 'paused' && (s === 'how' || s === 'settings'));
// The team standing in a row, for the setup screen
let row = null; function lineup(tm) { row = new Match({ humans: [false, false], seed: 3 }); row.phase = 'lineup'; row.scoredBy = tm; row.show = tm; row.ball.owner = null; Object.assign(row.ball, { x: tm ? -30 : 30, z: 60, y: .35 }); for (const p of row.players) { const on = p.team === tm, i = [2, 1, 3, 0, 4][p.idx]; Object.assign(p, { x: on ? 8 : 80, z: on ? -4 + i * 1.9 : 60, face: 0, vx: 0, vz: 0, state: 'run' }); } }

function show(s) {
  state = s; document.body.classList.toggle('live', s === 'play'); document.body.dataset.at = s; for (const id of SCREENS) $(id).hidden = id !== s;
  $('hud').hidden = !inGame(s); $('pause').hidden = s !== 'play'; $('pad').hidden = !(coarse && s === 'play');
  if (s === 'setup') setup(); if (s === 'title') { view?.stage.theme(opt.roof); $('cupLine').textContent = opt.cup ? `Round ${opt.cup + 1} of 3 next` : opt.cups ? `Won ${opt.cups} time${opt.cups > 1 ? 's' : ''}` : 'Three matches, three rooftops'; }
  wake(s === 'play'); audio.scene(s === 'play' ? 'match' : inGame(s) ? 'hold' : 'menu'); input.clear(); if (s === 'play') document.activeElement?.blur(); else $(s).querySelector('.go')?.focus({ preventScroll: true });
}
function setup() {
  const cup = kind === 'cup', tm = me(); $('setupH').textContent = kind === 'cup' ? 'Rooftop Cup' : kind === 'practice' ? 'Practice' : 'Match';
  $('setupP').textContent = cup ? `Round ${opt.cup + 1} of 3: ${CUP[opt.cup].at}, ${CUP[opt.cup].level} opponent.` : kind === 'practice' ? 'Eight short drills with nobody chasing you.' : '';
  $('setupP').hidden = kind === 'match'; document.querySelector('[data-opt=mode] [data-v="2"]').hidden = coarse || kind !== 'match'; if ((coarse || kind !== 'match') && opt.mode === '2') opt.mode = '0';
  for (const k of ['level', 'minutes', 'roof']) document.querySelector(`#setup [data-opt=${k}]`).hidden = kind !== 'match' || (k === 'level' && two());
  $('squad').innerHTML = two() ? '' : [0, 1, 2, 3].map(i => { const T = TEAMS[tm], s = i ? T.side[i - 1] : T.cap, bar = v => `<i style="--v:${Math.round(v * 100)}%"></i>`; return `<tr><th>${T.names[i]}${i ? '' : ' <small>captain</small>'}</th><td>${bar((s.speed - 6.9) / 1.35)}</td><td>${bar((s.shot - .5) / .5)}</td><td>${bar((s.pass - .6) / .4)}</td><td>${bar((s.hit - .5) / .65)}</td></tr>`; }).join(''); $('squadBox').hidden = two();
  view?.stage.theme(cup ? CUP[opt.cup].roof : kind === 'practice' ? 'dawn' : opt.roof); lineup(tm); paint();
}
function begin() {
  audio.start(); volumes(); call(''); const cup = kind === 'cup' ? CUP[opt.cup] : null, prac = kind === 'practice';
  M = new Match({ minutes: cup || prac ? 3 : +opt.minutes, level: cup ? cup.level : prac ? 'easy' : opt.level, humans: two() ? [true, true] : [me() === 0, me() === 1], practice: prac, items: !prac });
  view.cam3.side = two() ? 0 : me() ? -1 : 1; view.stage.theme(cup ? cup.roof : prac ? 'dawn' : opt.roof); audio.rain(view.stage.name === 'rain'); audio.place(view.stage.name); view.clear(); tape.clear(); $('tag').hidden = true; $('pad').style.opacity = ''; drills = prac ? new Practice(M, me()) : null; intro = prac ? 0 : 3.1; M.phaseT = Math.max(M.phaseT, prac ? 0 : 3.4);
  const k = input.label; hints = two() || prac || opt.played > 2 ? [] : [coarse ? 'Push the stick past its edge to sprint' : 'WASD to move, Shift to sprint', `${k('pass')} passes, hold ${k('shoot')} to shoot`, ...(coarse ? [] : [`Without the ball: ${k('pass')} switches, ${k('shoot')} slides, ${k('act')} hits`]), `Press ${k('pass')} or ${k('shoot')} as a pass arrives for a one-touch`];
  hintT = 0; acc = 0; overT = 0; for (const k in shown) delete shown[k]; $('drill').hidden = !prac; show('play'); if (intro) call('Raccoons v Pigeons', 1, cup ? `Rooftop Cup, round ${opt.cup + 1}` : ''); mark();
}
let callT;
function call(text, small, sub) { const c = $('call'); c.className = 'call' + (small ? ' small' : ''); c.replaceChildren(text, ...(sub ? [Object.assign(document.createElement('span'), { textContent: sub })] : [])); if (text) { void c.offsetWidth; c.classList.add('on'); clearTimeout(callT); callT = setTimeout(() => c.classList.remove('on'), 1500); } }

const mine = tm => M.humans[tm];
function onEvent(e) {
  view.onEvent(e, M); if (state !== 'play') return; audio.play(e, M); const t = e.type;
  if (t === 'goal') { if (e.team !== undefined) { const s = $('s' + e.team); s.classList.remove('up'); void s.offsetWidth; s.classList.add('up'); } call(e.pts === 2 ? 'Double goal!' : 'Goal!', 0, e.by ? e.by.name : e.team === undefined ? '' : 'Own goal'); input.rumble(1, 400); }
  if (t === 'post' && e.near && e.v > 9) call('Off the post', 1);
  if (t === 'overtime') call('Next goal wins');
  if (t === 'super') { call(e.grade === 4 ? 'Perfect!' : 'Skyline Shot', 1); input.rumble(1, 260); }
  if (t === 'denied') call('Denied', 1);
  if (t === 'pass' && e.perfect && mine(e.p.team)) call('Perfect pass', 1);
  if (t === 'shot' && mine(e.p.team)) { const trick = { overhead: 'Overhead kick', scissor: 'Scissor kick', header: 'Header' }[e.trick]; if (e.perfect || trick) call(e.perfect ? (trick ? 'Perfect ' + trick.toLowerCase() : 'Perfect strike') : trick, 1); input.rumble(.3 + e.power * .4, 90); }
  if ((t === 'bighit' || t === 'zap' || t === 'tackle' || t === 'trade') && M.players.some(p => M.isHuman(p) && (p === e.p || p === e.v))) input.rumble(t === 'zap' ? 1 : .7, t === 'zap' ? 350 : 140);
  if (t === 'end') { overT = 2.6; call('Full time', 1); }
}
function over() {
  overT = 0; const w = M.score[0] > M.score[1] ? 0 : 1, solo = !two(), won = mine(w); opt.played++; if (solo && won) opt.wins++;
  let h = `${solo ? (won ? 'You win' : 'You lose') : TEAMS[w].name.split(' ')[1] + ' win'}, ${M.score[w]} to ${M.score[1 - w]}`, sub = '', again = 'Play again';
  if (kind === 'cup') { if (won && opt.cup === 2) { h = 'You won the Rooftop Cup'; sub = `The final finished ${M.score[w]} to ${M.score[1 - w]}.`; opt.cup = 0; opt.cups++; again = 'Defend it'; audio.play({ type: 'cup' }); } else if (won) { opt.cup++; sub = `Next up: ${CUP[opt.cup].at}, ${CUP[opt.cup].level} opponent.`; again = 'Next round'; } else { sub = 'You keep your place. Try this round again.'; again = 'Try again'; } }
  if (h !== 'You won the Rooftop Cup') audio.play({ type: solo && !won ? 'lose' : 'win' });
  save(); $('overH').textContent = h; $('overP').textContent = sub; $('overP').hidden = !sub; $('again').textContent = again;
  const best = M.players.filter(p => p.goals).sort((a, b) => b.goals - a.goals); $('scorers').textContent = best.length ? 'Scored: ' + best.map(p => p.name + (p.goals > 1 ? ` ${p.goals}` : '')).join(', ') : '';
  const rows = [['Shots', 'shots'], ['Saves', 'saves'], ['Tackles', 'tackles'], ['Perfect passes', 'perfect'], ['Skyline Shots', 'supers'], ['Knocked into the rail', 'zaps']];
  $('overT').innerHTML = '<tr><th></th><th>Raccoons</th><th>Pigeons</th></tr>' + rows.map(([n, k]) => { const [a, b] = [M.stats[0][k], M.stats[1][k]]; return `<tr><th>${n}</th><td${a > b ? ' class="top"' : ''}>${a}</td><td${b > a ? ' class="top"' : ''}>${b}</td></tr>`; }).join(''); show('over');
}
const itemsKey = ['', ''], shown = {}, text = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }, hide = (id, v) => { const k = id + '?'; if (shown[k] !== v) { shown[k] = v; $(id).hidden = v; } };
function hud(dt) {
  text('s0', M.score[0]); text('s1', M.score[1]); const c = Math.ceil(M.clock); text('clock', drills ? `${drills.i + 1}/${DRILLS.length}` : M.overtime ? 'Extra' : `${c / 60 | 0}:${String(c % 60).padStart(2, '0')}`); const hot = !drills && (M.overtime || c <= 30); if (shown.hot !== hot) { shown.hot = hot; $('clock').classList.toggle('ot', hot); audio.heat(hot); }
  for (const t of [0, 1]) { const s = M.items[t].join(); if (s !== itemsKey[t]) { itemsKey[t] = s; $('i' + t).innerHTML = M.items[t].map(icon).join(''); if (mine(t) && coarse) $('padItem').innerHTML = M.items[t].length ? icon(M.items[t][0]) : 'Item'; } }
  if (coarse) { const tm = me(), o = M.ball.owner, ball = o && o.team === tm, kp = ball && o.keeper; text('padPass', kp ? 'Throw' : ball ? 'Pass' : 'Switch'); text('padShoot', kp ? 'Boot' : ball || M.meter?.p.team === tm || M.ball.pass?.from.team === tm ? 'Shoot' : 'Slide'); text('padAct', ball && !kp ? 'Trick' : 'Hit'); $('padItem').classList.toggle('none', !M.items[tm].length); }
  const m = M.meter && M.meter.fire === undefined ? M.meter : null; hide('meter', !m);
  if (m) { // the needle starts on the right, runs out to the left green, then comes home to a second green on the right
    const zone = (id, z, w) => { $(id).style.left = (1 - z - w) * 100 + '%'; $(id).style.width = w * 200 + '%'; }, second = m.first !== null || m.t > METER.out;
    zone('y1', METER.z1, METER.yellow); zone('g1', METER.z1, METER.green); $('y2').hidden = $('g2').hidden = !second; if (second) { zone('y2', METER.z2, m.g2 + METER.yellow - METER.green); zone('g2', METER.z2, m.g2); }
    $('needle').style.left = (1 - m.u) * 100 + '%'; $('mk').hidden = m.first === null; if (m.first !== null && !m.mk) m.mk = 1 - m.u; if (m.mk) $('mk').style.left = m.mk * 100 + '%';
    text('meterText', mine(m.p.team) ? (second ? 'Now the right green' : 'Press shoot on the left green') : 'Hit their captain, or mash hit to rattle the needle');
  }
  if (drills) { const D = drills.drill; text('drillN', D.name); text('drillS', drills.wait > 0 ? 'Got it' : (me() && D.alt || D.say)(input.label, view.cam3.upright)); text('drillC', D.need > 1 ? `${Math.min(drills.done, D.need)} of ${D.need}` : ''); }
  if (hints.length && M.phase === 'play') { hintT += dt; if (hintT > 5) { hintT = 0; hints.shift(); } } const keeper = M.ball.owner?.keeper && mine(M.ball.owner.team) && !two(), hint = keeper ? `${input.label('pass')} throws, ${input.label('shoot')} boots it clear` : hints[0]; hide('hint', !hint || !!m || tape.on); if (hint) text('hint', hint);
}
// The engine runs at a fixed 120 steps a second. Drawing between the last two steps keeps motion even on any display.
const from = new Float32Array(33), real = new Float32Array(33);
const bodies = f => { M.players.forEach((p, i) => f(p, i * 3)); f(M.ball, 30); };
function mark() { bodies((o, i) => { from[i] = o.x; from[i + 1] = o.z; from[i + 2] = o.y || 0; }); }
function between(u, draw) {
  bodies((o, i) => { real[i] = o.x; real[i + 1] = o.z; real[i + 2] = o.y || 0; if (Math.abs(o.x - from[i]) + Math.abs(o.z - from[i + 1]) < 1.5) { o.x = from[i] + (o.x - from[i]) * u; o.z = from[i + 1] + (o.z - from[i + 1]) * u; if (i === 30) o.y = from[32] + (o.y - from[32]) * u; } });
  draw(); bodies((o, i) => { o.x = real[i]; o.z = real[i + 1]; if (i === 30) o.y = real[32]; });
}
function endReplay() { tape.on = false; tape.n = 0; M.phaseT = Math.min(M.phaseT, .02); hide('tag', true); $('pad').style.opacity = ''; view.cut(); }
// Add ?fps to the address to see how the game runs on this device.
const meterOn = new URLSearchParams(location.search).has('fps'), ms = []; let box = null, boxT = 0;
function readout(now, gap) {
  if (gap < 500) ms.push(gap); if (now - boxT < 1000 || !ms.length) return; boxT = now; ms.sort((a, b) => a - b); const avg = ms.reduce((a, b) => a + b) / ms.length;
  box ||= document.body.appendChild(Object.assign(document.createElement('div'), { style: 'position:fixed;left:8px;bottom:8px;z-index:99;background:#000c;color:#fff;font:14px/1.3 monospace;padding:4px 8px;border-radius:4px;pointer-events:none' }));
  box.textContent = `${Math.round(1000 / avg)} fps, slowest ${ms[ms.length * .98 | 0].toFixed(0)} ms, ${view.r.domElement.width}x${view.r.domElement.height}, quality ${view.auto.toFixed(2)}`; ms.length = 0;
}
function frame(now) {
  requestAnimationFrame(frame); if (meterOn) readout(now, now - last);
  const dt = Math.min(.05, (now - last) / 1000); view.pace(now - last); last = now;
  const st = input.startPressed(); if (st && !startWas) state === 'play' ? pause() : state === 'paused' ? resume() : 0; startWas = st; if (state !== 'play') for (const k of input.menuPad()) nav(k);
  if (state === 'setup') { view.render(row, dt, false, now / 1000, 'lineup'); return; }
  const live = state === 'play', idle = state === 'title' || state === 'over' || (!inGame(state) && backTo !== 'paused');
  if (live) { const [a, b] = input.read(two()), press = a.pass || a.shoot || a.act || b.pass || b.shoot || b.act, tap = press && !wasPress; wasPress = press; if (two()) { M.input[0] = a; M.input[1] = b; } else { if (view.cam3.upright) { const e = view.cam3.side; [a.x, a.z] = [-a.z * e, a.x * e]; } M.input[me()] = a; }
    if (tap && intro > 0 && intro < 2.7) { intro = 0; M.phaseT = Math.min(M.phaseT, .9); view.cut(); }
    if (tape.on) { tape.step(dt); if (tap || !tape.on) { endReplay(); input.used(); } else { hud(dt); view.render(tape.M, dt, false, now / 1000, 'replay'); return; } }
  }
  if (live || idle) {
    acc += dt; const ran = acc >= STEP; while (acc >= STEP) { if (acc < STEP * 2) mark(); M.step(STEP); acc -= STEP; } if (ran) input.used();
    const ev = M.drain(); for (const e of ev) onEvent(e);
    if (live && drills) { const r = drills.events(ev); if (r === 'done') { call('Nice', 1); audio.play({ type: 'award' }); } if (drills.step(dt)) { call(''); finishPractice(); } }
    if (live) { if (intro > 0) intro -= dt; if (overT > 0 && (overT -= dt) <= 0) over(); }
    if (live && !drills && opt.replays === 'on') { if (M.phase === 'play' || M.phase === 'goal' && M.phaseT > 2.3) tape.add(M, dt); else if (M.phase === 'goal' && M.phaseT < 1.7 && tape.n && tape.start(M, 3.3)) { hide('tag', false); text('tagS', input.label('pass') === 'Pass' ? 'Tap to skip' : `Press ${input.label('pass')} to skip`); $('pad').style.opacity = 0; view.cut(); } }
    if (state === 'title' && M.phase === 'end') M = demo();
  }
  if (live) { hud(dt); audio.crowdAt(Math.abs(M.ball.x) / 26, M.phase === 'play'); } const go = live || idle; between(go ? acc / STEP : 1, () => view.render(M, go ? dt : 0, !live && idle && state !== 'over', now / 1000, intro > 0 && live ? 'intro' : null));
}
function finishPractice() { drills = null; $('drill').hidden = true; $('overH').textContent = 'Practice done'; $('overP').textContent = "That's every move in the game."; $('overP').hidden = false; $('scorers').textContent = ''; $('overT').innerHTML = ''; $('again').textContent = 'Go again'; show('over'); }
function pause() { if (state === 'play') { show('paused'); audio.pause(true); } }
function resume() { audio.pause(false); show('play'); }
const open = (s, from) => { backTo = from; show(s); }, quit = () => { audio.pause(false); drills = null; $('drill').hidden = true; M = demo(); audio.rain(false); view.clear(); backTo = 'title'; show('title'); };
// arrow keys and gamepads move between buttons
function nav(k) {
  const box = $(state); if (!box) return; if (k === 'back') return state === 'paused' ? resume() : state === 'title' ? 0 : state === 'over' ? quit() : show(backTo); const all = [...box.querySelectorAll('button,a')].filter(b => b.offsetParent), a = document.activeElement, i = all.indexOf(a); if (k === 'ok') { all[Math.max(0, i)]?.click(); return; } if (i < 0) return all[0]?.focus();
  const R = a.getBoundingClientRect(), v = k === 'up' || k === 'down', s = k === 'down' || k === 'right' ? 1 : -1; let best = null, bd = 1e9; for (const b of all) if (b !== a) { const q = b.getBoundingClientRect(), dx = q.left - R.left, dy = q.top - R.top, m = (v ? dy : dx) * s, o = Math.abs(v ? dx : dy); if (m > 6 && (v || o < 20) && m + o * (v ? .4 : 3) < bd) { bd = m + o * (v ? .4 : 3); best = b; } } best?.focus();
}
const touchKeys = [['Stick', 'Starts under your left thumb. Push past the edge to sprint'], ['Pass', 'Pass, or switch player'], ['Shoot', 'Hold and release, or slide tackle'], ['Hit', 'Big hit, or a spin or hop when you have the ball'], ['Lob', 'Tap for a lobbed pass, or hold it while you shoot'], ['Item', 'Use your item']];
const keyRows = [['', 'Keyboard', 'Gamepad', '2P left', '2P right'], ['Move', 'WASD', 'Stick', 'WASD', 'Arrows'], ['Sprint', 'Shift', 'RB', 'L Shift', 'R Shift'], ['Pass, or switch player', 'J', 'A', 'F', ','], ['Shoot, or slide tackle', 'K', 'X', 'G', '.'], ['Trick, or big hit', 'L', 'Y', 'H', '/'], ['Hold for a lob', 'I', 'LB', 'R', 'L'], ['Use item', 'U', 'B', 'T', ';'], ['Swap items', 'O', 'View', 'Y', "'"]];
$('keys').innerHTML = coarse ? touchKeys.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join('') : keyRows.map((r, i) => `<tr>${r.map((c, j) => i && j ? `<td><kbd>${c}</kbd></td>` : `<th>${c}</th>`).join('')}</tr>`).join('');

const volumes = () => { audio.volume(+opt.music, +opt.fx); audio.mute(!opt.sound); };
function paint() { for (const f of document.querySelectorAll('[data-opt]')) for (const b of f.querySelectorAll('button')) b.setAttribute('aria-pressed', opt[f.dataset.opt] === b.dataset.v); $('mute').setAttribute('aria-pressed', opt.sound); $('waves').style.display = opt.sound ? '' : 'none'; }
function apply(k) { volumes(); input.setRumble(opt.rumble === 'on'); if (!view) return; view.noShake = opt.shake !== 'on'; if (view.quality !== opt.quality) { view.quality = opt.quality; view.auto = 1; view.size(); } if (k === 'rumble') input.rumble(.8, 200); if (state === 'setup') setup(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-opt] button'); if (b) { opt[b.parentElement.dataset.opt] = b.dataset.v; save(); paint(); apply(b.parentElement.dataset.opt); } if (e.target.closest('button,a')) { audio.start(); audio.play({ type: 'ui' }); } });
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { kind = b.dataset.go; backTo = 'title'; show('setup'); };
$('play').onclick = begin; $('again').onclick = () => kind === 'cup' ? (backTo = 'title', show('setup')) : begin(); $('howBtn').onclick = () => open('how', 'title'); $('setBtn').onclick = () => open('settings', 'title'); $('pauseHow').onclick = () => open('how', 'paused'); $('pauseSet').onclick = () => open('settings', 'paused');
for (const b of document.querySelectorAll('.close')) b.onclick = () => show(backTo); $('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = $('toMenu').onclick = quit;
$('mute').onclick = () => { opt.sound = !opt.sound; save(); paint(); audio.mute(!opt.sound); $('mute').blur(); };
addEventListener('keydown', e => { if (e.code === 'Escape' && !e.repeat) state === 'play' ? pause() : nav('back'); else if (state !== 'play' && /^Arrow/.test(e.code)) { nav(e.code.slice(5).toLowerCase()); e.preventDefault(); } });
// Phones: keep the screen awake during play, bring sound back after a call or alarm, and survive the graphics chip being taken away.
let awake = null; const wake = async on => { try { if (on && !awake) { awake = await navigator.wakeLock?.request('screen'); awake?.addEventListener('release', () => { awake = null; }); } else if (!on && awake) { await awake.release(); awake = null; } } catch { /* not allowed, the screen just dims as usual */ } };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else audio.wake(); }); addEventListener('pointerdown', () => audio.wake(), true);
$('view').addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); }); $('view').addEventListener('webglcontextrestored', () => view?.size()); addEventListener('blur', () => { if (!navigator.webdriver) pause(); });

// Safari on iPhone zooms on fast repeated taps unless the touch itself is cancelled. Buttons keep working because they use pointer events.
document.addEventListener('touchstart', e => { if (state === 'play' && !e.target.closest('.sys')) e.preventDefault(); }, { passive: false });
for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
$('view').addEventListener('pointerdown', () => { if (tape.on) endReplay(); else if (intro > 0 && intro < 2.7) { intro = 0; M.phaseT = Math.min(M.phaseT, .9); view.cut(); } });

paint(); M = demo();
try { view = new View($('view'), opt.quality); } catch (e) { console.error(e); }
if (!view) { $('title').hidden = true; $('nogl').hidden = false; }
else { addEventListener('resize', () => view.size()); input.init(() => state === 'play', $('pad')); apply(); show('title'); window.ruckus = { get match() { return M; }, set match(v) { M = v; }, get view() { return view; }, tape }; requestAnimationFrame(frame); }
