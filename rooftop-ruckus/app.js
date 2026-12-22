import { Match, METER, TEAMS } from './lib/sim.js?v=19';
import { View } from './lib/view.js?v=19';
import { Replay } from './lib/replay.js?v=19';
import { Practice, DRILLS } from './lib/practice.js?v=19';
import { icon } from './lib/icons.js?v=19';
import * as input from './lib/input.js?v=19';
import * as audio from './lib/audio.js?v=19';
import { CityMap } from './lib/map.js?v=19';
import { STOPS, LAST, sides, rival } from './lib/campaign.js?v=19';
import { LOOK } from './lib/kit.js?v=19';
import * as motion from './lib/motion.js?v=19';

// The court, shirts and sign are painted once, so the typeface has to be here first.
await Promise.race([Promise.all([document.fonts.load('40px Ruckus'), document.fonts.load('20px "Ruckus Small"')]).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);

const $ = id => document.getElementById(id), KEY = 'rooftop-ruckus', STEP = 1 / 120, SCREENS = ['title', 'map', 'setup', 'how', 'settings', 'paused', 'over'];
const coarse = matchMedia('(pointer: coarse)').matches;
const opt = { mode: '0', level: 'normal', minutes: '3', roof: 'dusk', sound: true, music: '2', fx: '3', replays: 'on', shake: 'on', rumble: 'on', quality: 'auto', side: '0', camp: 0, at: 0, cup: 0, cups: 0, wins: 0, played: 0 };
try { Object.assign(opt, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage blocked, defaults are fine */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch { /* same */ } };
const CUP = [{ level: 'easy', roof: 'dusk', at: 'Dusk' }, { level: 'normal', roof: 'rain', at: 'Night rain' }, { level: 'hard', roof: 'dawn', at: 'Sunrise' }];

let view, M, state = 'title', kind = 'match', acc = 0, last = performance.now(), startWas = false, backTo = 'title', drills = null, intro = 0, overT = 0, wasPress = false;
const tape = new Replay(), camp = () => kind === 'campaign', two = () => kind === 'match' && opt.mode === '2', me = () => +((camp() ? opt.side : opt.mode) === '1');
// Both teams for the next match, as places in the engine's list. Beating the champions lets you play as them.
const champ = () => opt.camp > LAST, pair = () => camp() ? sides(opt.at, me()) : opt.mode === '3' ? [6, 1] : [0, 1], plural = t => TEAMS[t].name.split(' ')[1];
let city = null, wait = false, fresh = false, said = '';
const demo = () => new Match({ level: 'normal', humans: [false, false], minutes: 5 });
const inGame = s => s === 'play' || s === 'paused' || (backTo === 'paused' && (s === 'how' || s === 'settings'));
// The team standing in a row, for the setup screen
let row = null; function lineup(tm) { const T = pair(), key = tm + '/' + T; row?.key === key ? 0 : enter = 0; row = new Match({ humans: [false, false], seed: 3, teams: T }); row.phase = 'lineup'; row.scoredBy = tm; row.show = tm; row.key = key; row.ball.owner = null; Object.assign(row.ball, { x: tm ? -30 : 30, z: 60, y: .35 }); for (const p of row.players) { const on = p.team === tm, i = [2, 1, 3, 0, 4][p.idx]; Object.assign(p, { x: on ? 8 : 80, z: on ? -4 + i * 1.9 : 60, face: 0, vx: 0, vz: 0, state: 'run' }); } }

let enter = 0; const DEPTH = { title: 0, map: 1, setup: 1.5, how: 2, settings: 2, paused: 1, over: 2, play: 3 };
function show(s) {
  const was = state; state = s; document.body.classList.toggle('live', s === 'play'); document.body.dataset.at = s; for (const id of SCREENS) if (id !== was || id === s) $(id).hidden = id !== s; if (s === 'setup') { enter = 0; row = null; }
  $('hud').hidden = !inGame(s); $('pause').hidden = s !== 'play'; $('pad').hidden = !(coarse && s === 'play');
  if (s === 'setup') setup(); if (s === 'map') openMap(); if (s === 'title') { view?.venue(opt.roof); $('campLine').textContent = champ() ? 'Won. Go back any time' : opt.camp ? `Stadium ${opt.camp + 1} of ${STOPS.length} next` : 'Six stadiums, six teams'; $('cupLine').textContent = opt.cup ? `Round ${opt.cup + 1} of 3 next` : opt.cups ? `Won ${opt.cups} time${opt.cups > 1 ? 's' : ''}` : 'Three matches, three rooftops'; }
  if (view) motion.change(was, s, SCREENS, DEPTH[s] < DEPTH[was]); motion.blobs(); wake(s === 'play'); audio.scene(s === 'play' ? 'match' : inGame(s) ? 'hold' : 'menu'); input.clear(); if (s === 'play') document.activeElement?.blur(); else $(s).querySelector('.go')?.focus({ preventScroll: true });
}
function setup() {
  const cup = kind === 'cup', C = camp(), T = pair(), tm = C ? 1 - me() : me(), S = STOPS[opt.at]; motion.title($('setupH'), C ? TEAMS[T[tm]].name : kind === 'cup' ? 'Rooftop Cup' : kind === 'practice' ? 'Practice' : 'Match');
  $('setupP').textContent = C ? S.say : cup ? `Round ${opt.cup + 1} of 3: ${CUP[opt.cup].at}, ${CUP[opt.cup].level} opponent.` : kind === 'practice' ? 'Eight short drills with nobody chasing you.' : '';
  $('setupP').hidden = kind === 'match'; document.querySelector('[data-opt=mode]').hidden = C; document.querySelector('[data-opt=mode] [data-v="3"]').hidden = !champ(); if (opt.mode === '3' && !champ()) opt.mode = '0'; document.querySelector('[data-opt=mode] [data-v="2"]').hidden = coarse || kind !== 'match'; if ((coarse || kind !== 'match') && opt.mode === '2') opt.mode = '0';
  for (const k of ['level', 'minutes', 'roof']) document.querySelector(`#setup [data-opt=${k}]`).hidden = kind !== 'match' || (k === 'level' && two());
  const sq = two() ? 'none' : String(T[tm]); if ($('squad').dataset.k !== sq || !row) { $('squad').dataset.k = sq; $('squad').innerHTML = two() ? '' : [0, 1, 2, 3].map(i => { const Q = TEAMS[T[tm]], s = i ? Q.side[i - 1] : Q.cap, bar = v => `<i style="--v:${Math.round(v * 100)}%"></i>`; return `<tr><th>${Q.names[i]}${i ? '' : ' <small>captain</small>'}</th><td>${bar((s.speed - 6.9) / 1.35)}</td><td>${bar((s.shot - .5) / .5)}</td><td>${bar((s.pass - .6) / .4)}</td><td>${bar((s.hit - .5) / .65)}</td></tr>`; }).join(''); } $('squadBox').hidden = two();
  view?.venue(C ? S.key : cup ? CUP[opt.cup].roof : kind === 'practice' ? 'dawn' : opt.roof, T); lineup(tm); paint();
}
function begin() {
  audio.start(); volumes(); call(''); const cup = kind === 'cup' ? CUP[opt.cup] : null, prac = kind === 'practice', T = pair(), S = camp() ? STOPS[opt.at] : null, where = S ? S.key : cup ? cup.roof : prac ? 'dawn' : opt.roof;
  M = new Match({ teams: T, minutes: cup || prac || S ? 3 : +opt.minutes, level: S ? S.level : cup ? cup.level : prac ? 'easy' : opt.level, humans: two() ? [true, true] : [me() === 0, me() === 1], practice: prac, items: !prac });
  view.cam3.side = two() ? 0 : me() ? -1 : 1; view.venue(where, T); audio.cast(T); for (const i of [0, 1]) { const Q = LOOK[T[i]], h = $('hud').style, k = 'ab'[i], light = Q.dark; $('n' + i).textContent = TEAMS[T[i]].short; h.setProperty('--' + k, '#' + Q.ui.toString(16).padStart(6, '0')); h.setProperty('--t' + k, light ? 'var(--jet)' : '#fff'); } audio.rain(view.stage.wet); audio.place(view.stage.name); view.clear(); tape.clear(); $('tag').hidden = true; $('pad').style.opacity = ''; drills = prac ? new Practice(M, me()) : null; intro = prac ? 0 : 3.1; M.phaseT = Math.max(M.phaseT, prac ? 0 : 3.4);
  acc = 0; overT = 0; for (const k in shown) delete shown[k]; $('drill').hidden = !prac; show('play'); mark();
}
let callT;
function call(text, small, tint = '') { const c = $('call'); c.className = 'call' + (small ? ' small' : ''); c.style.setProperty('--c', tint || 'var(--jet)'); c.textContent = text; if (text) { void c.offsetWidth; c.classList.add('on'); clearTimeout(callT); callT = setTimeout(() => c.classList.remove('on'), 1500); } }

const mine = tm => M.humans[tm];
function onEvent(e) {
  view.onEvent(e, M); if (state !== 'play') return; audio.play(e, M); const t = e.type;
  if (t === 'goal') { if (e.team !== undefined) { const s = $('s' + e.team); s.classList.remove('up'); void s.offsetWidth; s.classList.add('up'); } call('Goal!', 0, e.team === undefined ? '' : LOOK[M.teams[e.team]].dark ? '#9fabc0' : '#' + LOOK[M.teams[e.team]].ui.toString(16).padStart(6, '0')); input.rumble(1, 400); }
  if (t === 'overtime') call('Next goal wins', 1);
  if (t === 'super') input.rumble(1, 260);
  if (t === 'shot' && mine(e.p.team)) input.rumble(.3 + e.power * .4, 90);
  if ((t === 'bighit' || t === 'zap' || t === 'tackle' || t === 'trade') && M.players.some(p => M.isHuman(p) && (p === e.p || p === e.v))) input.rumble(t === 'zap' ? 1 : .7, t === 'zap' ? 350 : 140);
  if (t === 'end') { overT = 2.6; call('Full time', 1); }
}
function over() {
  overT = 0; const w = M.score[0] > M.score[1] ? 0 : 1, solo = !two(), won = mine(w); opt.played++; if (solo && won) opt.wins++;
  let h = `${solo ? (won ? 'You win' : 'You lose') : plural(M.teams[w]) + ' win'}, ${M.score[w]} to ${M.score[1 - w]}`, sub = '', again = 'Play again';
  if (kind === 'cup') { if (won && opt.cup === 2) { h = 'You won the Rooftop Cup'; sub = `The final finished ${M.score[w]} to ${M.score[1 - w]}.`; opt.cup = 0; opt.cups++; again = 'Defend it'; audio.play({ type: 'cup' }); } else if (won) { opt.cup++; sub = `Next up: ${CUP[opt.cup].at}, ${CUP[opt.cup].level} opponent.`; again = 'Next round'; } else { sub = 'You keep your place. Try this round again.'; again = 'Try again'; } }
  const leave = $('toMenu'); leave.textContent = camp() ? 'Back to the map' : 'Main menu'; leave.hidden = camp() && won;
  if (camp()) { again = won ? 'Back to the map' : 'Try again'; if (won && opt.at === opt.camp) { opt.camp++; fresh = true; if (opt.at === LAST) { h = 'You beat the champions'; sub = `${M.score[w]} to ${M.score[1 - w]}. The ${TEAMS[6].name} will play for you now. Pick them in a match.`; audio.play({ type: 'cup' }); } else sub = `The road to ${STOPS[opt.at + 1].name} is open.`; } else if (!won) sub = `${plural(rival(opt.at, me()))} keep ${STOPS[opt.at].name} for now.`; }
  if (h !== 'You won the Rooftop Cup' && h !== 'You beat the champions') audio.play({ type: solo && !won ? 'lose' : 'win' });
  save(); motion.title($('overH'), h); $('overP').textContent = sub; $('overP').hidden = !sub; $('again').textContent = again;
  const best = M.players.filter(p => p.goals).sort((a, b) => b.goals - a.goals); $('scorers').textContent = best.length ? 'Scored: ' + best.map(p => p.name + (p.goals > 1 ? ` ${p.goals}` : '')).join(', ') : '';
  const rows = [['Shots', 'shots'], ['Saves', 'saves'], ['Tackles', 'tackles'], ['Perfect passes', 'perfect'], ['Skyline Shots', 'supers'], ['Knocked into the rail', 'zaps']];
  $('overT').innerHTML = `<tr><th></th><th>${plural(M.teams[0])}</th><th>${plural(M.teams[1])}</th></tr>` + rows.map(([n, k]) => { const [a, b] = [M.stats[0][k], M.stats[1][k]]; return `<tr><th>${n}</th><td${a > b ? ' class="top"' : ''}>${a}</td><td${b > a ? ' class="top"' : ''}>${b}</td></tr>`; }).join(''); show('over'); motion.tally(solo && won);
}
const itemsKey = ['', ''], shown = {}, text = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }, hide = (id, v) => { const k = id + "?"; if (shown[k] !== v) { shown[k] = v; $(id).toggleAttribute("hidden", v); } };
function hud(dt) {
  text('s0', M.score[0]); text('s1', M.score[1]); const c = Math.ceil(M.clock); text('clock', drills ? `${drills.i + 1}/${DRILLS.length}` : M.overtime ? 'Extra' : `${c / 60 | 0}:${String(c % 60).padStart(2, '0')}`); const hot = !drills && (M.overtime || c <= 30); if (shown.hot !== hot) { shown.hot = hot; $('clock').classList.toggle('ot', hot); audio.heat(hot); }
  for (const t of [0, 1]) { const s = M.items[t].join(); if (s !== itemsKey[t]) { itemsKey[t] = s; $('i' + t).innerHTML = M.items[t].map(icon).join(''); if (mine(t) && coarse) $('padItem').innerHTML = M.items[t].length ? icon(M.items[t][0]) : 'Item'; } }
  if (coarse) { const tm = me(), o = M.ball.owner, ball = o && o.team === tm, kp = ball && o.keeper; text('padPass', kp ? 'Throw' : ball ? 'Pass' : 'Switch'); text('padShoot', kp ? 'Boot' : ball || M.meter?.p.team === tm || M.ball.pass?.from.team === tm ? 'Shoot' : 'Slide'); $('padShoot').classList.toggle('none', !!ball && !kp && o.x * M.dir(tm) <= 0); text('padAct', ball && !kp ? 'Trick' : 'Hit'); $('padItem').classList.toggle('none', !M.items[tm].length); }
  // The meter lies at the captain's feet. The needle starts on the right, runs down and round to the left green, then comes back to a second green on the right.
  const m = M.meter && !(M.cine > 0) ? M.meter : null; hide('meter', !m);
  if (m) {
    const arc = (id, a, b) => { a = Math.max(0, a); b = Math.min(1, b); const e = $(id); e.style.strokeDasharray = `${b - a} 2`; e.style.strokeDashoffset = -a; }, n = m.t - METER.lead, second = m.first !== null || n > METER.out, g = METER.green, y = METER.yellow, y2 = m.g2 + y - g, pin = (id, u) => { hide(id, u === undefined); if (u !== undefined) arc(id, u - .008, u + .008); };
    if (m.on !== 1) { m.on = 1; arc('y1', METER.z1 - y, METER.z1 + y); arc('g1', METER.z1 - g, METER.z1 + g); } hide('y2', !second); hide('g2', !second); if (second) { arc('y2', METER.z2 - y2, METER.z2 + y2); arc('g2', METER.z2 - m.g2, METER.z2 + m.g2); }
    pin('mk1', m.at1); pin('mk2', m.at2); arc('needle', m.u - .013, m.u + .013); view.spot(m.p.x, m.p.z, $('meter'));
  }
  if (drills) { const D = drills.drill; text('drillN', D.name); text('drillS', drills.wait > 0 ? 'Got it' : (me() && D.alt || D.say)(input.label, view.cam3.upright)); text('drillC', D.need > 1 ? `${Math.min(drills.done, D.need)} of ${D.need}` : ''); }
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
  if (state === 'map') { roam(dt, now / 1000); return; }
  if (state === 'setup') { walkUp(dt); view.render(row, dt, false, now / 1000, 'lineup'); return; }
  const live = state === 'play', idle = state === 'title' || state === 'over' || (!inGame(state) && backTo !== 'paused');
  if (live) { const [a, b] = input.read(two()), press = a.pass || a.shoot || a.act || b.pass || b.shoot || b.act, tap = press && !wasPress; wasPress = press; if (two()) { M.input[0] = a; M.input[1] = b; } else { if (view.cam3.upright) { const e = view.cam3.side; [a.x, a.z] = [-a.z * e, a.x * e]; } M.input[me()] = a; }
    if (tap && intro > 0 && intro < 2.7) { intro = 0; M.phaseT = Math.min(M.phaseT, .9); view.cut(); }
    if (tape.on) { tape.step(dt); if (tap || !tape.on) { endReplay(); input.used(); } else { hud(dt); view.render(tape.M, dt, false, now / 1000, 'replay'); return; } }
  }
  if (live || idle) {
    acc += dt; const ran = acc >= STEP; while (acc >= STEP) { if (acc < STEP * 2) mark(); M.step(STEP); acc -= STEP; } if (ran) input.used();
    const ev = M.drain(); for (const e of ev) onEvent(e);
    if (live && drills) { const r = drills.events(ev); if (r === 'done') audio.play({ type: 'award' }); if (drills.step(dt)) { call(''); finishPractice(); } }
    if (live) { if (intro > 0) intro -= dt; if (overT > 0 && (overT -= dt) <= 0) over(); }
    if (live && !drills && opt.replays === 'on') { if (M.phase === 'play' || M.phase === 'goal' && M.phaseT > 2.3) tape.add(M, dt); else if (M.phase === 'goal' && M.phaseT < 1.7 && tape.n && tape.start(M, 3.3)) { hide('tag', false); $('pad').style.opacity = 0; view.cut(); } }
    if (state === 'title' && M.phase === 'end') M = demo();
  }
  if (live) { hud(dt); audio.crowdAt(Math.abs(M.ball.x) / 40, M.phase === 'play'); } const go = live || idle; between(go ? acc / STEP : 1, () => view.render(M, go ? dt : 0, !live && idle && state !== 'over', now / 1000, intro > 0 && live ? 'intro' : null));
}
// ---------- the campaign map ----------
function openMap() {
  if (!view) return; kind = 'campaign'; if (!city) { city = new CityMap(view); city.size(innerWidth, innerHeight); } opt.at = Math.min(opt.at, LAST, opt.camp); city.enter(me(), opt.camp, opt.at, fresh); wait = false; said = ''; dots = 0; card(opt.at); paint();
}
let dots = 0;
function card(i) {
  const S = STOPS[i], t = rival(i, me()), won = i < opt.camp && !(fresh && i === opt.camp - 1 && city.reveal), done = i < opt.camp, L = LOOK[me()]; $('stopN').textContent = i + 1; $('spot').style.setProperty('--c', won ? '#' + L.ui.toString(16) : 'var(--navy)'); $('stopH').textContent = S.name;
  $('stopP').textContent = i === LAST && done ? `The ${TEAMS[6].name} play for you now. Pick them in a match.` : `${TEAMS[t].name}. ${done ? 'You won here.' : S.say}`; $('enter').textContent = done ? 'Play again' : 'Play'; $('prev').disabled = i === 0; $('next').disabled = i >= Math.min(LAST, opt.camp); $('next').classList.toggle('hot', done && i < LAST);
}
function walkTo(j) { if (!city || !city.travel(j)) return; opt.at = j; save(); card(j); }
function roam(dt, t) {
  const e = city.render(dt, t); if (!e) return; if (e === 'dot') audio.play({ type: 'dot', n: dots++ }); if (e === 'pass' || e === 'stop') audio.play({ type: 'hop' }); if (e === 'won') audio.play({ type: 'award' });
  if (e === 'open' || e === 'final' || e === 'champion') { fresh = false; card(opt.at); audio.play({ type: e === 'open' ? 'award' : 'cup' }); $('next').disabled || $('next').focus({ preventScroll: true }); }
  if (e === 'stop' && wait) { wait = false; meet(); }
}
function meet() { if (city.reveal) return; if (city.go) { wait = true; return; } backTo = 'map'; show('setup'); }
$('campBtn').onclick = () => { fresh = false; backTo = 'title'; show('map'); }; $('leave').onclick = () => quit(); $('enter').onclick = meet; $('prev').onclick = () => walkTo(opt.at - 1); $('next').onclick = () => walkTo(opt.at + 1);
const toMap = () => { audio.pause(false); M = demo(); audio.rain(false); view.clear(); backTo = 'title'; show('map'); };
$('view').addEventListener('pointerdown', e => { if (state === 'map') { const i = city.pick(e.clientX / innerWidth, e.clientY / innerHeight); if (i === city.at && !city.busy) meet(); else if (i >= 0) walkTo(i); } });
// The four players jog on and turn to face you, one after another.
function walkUp(dt) { enter += dt; for (const p of row.players) if (p.team === row.show && !p.keeper || p.x < 20) { const i = [2, 1, 3, 0, 4][p.idx], z = -4 + i * 1.9, T = .3 + i * .09, u = view.calm ? 1 : Math.max(0, Math.min(1, (enter - T) / .75)), go = u < 1; p.z = z + 17 * (1 - u) ** 1.6; p.vz = go && dt ? (p.z - (p.pz ?? p.z)) / dt : 0; p.pz = p.z; p.face = go ? -Math.PI / 2 : p.face + (0 - p.face) * (1 - Math.exp(-dt * 11)); } }
function finishPractice() { drills = null; $('drill').hidden = true; motion.title($('overH'), 'Practice done'); $('overP').textContent = "That's every move in the game."; $('overP').hidden = false; $('scorers').textContent = ''; $('overT').innerHTML = ''; $('again').textContent = 'Go again'; show('over'); }
function pause() { if (state === 'play') { show('paused'); audio.pause(true); } }
function resume() { audio.pause(false); show('play'); }
const open = (s, from) => { backTo = from; show(s); }, quit = () => { audio.pause(false); drills = null; $('drill').hidden = true; M = demo(); audio.rain(false); view.clear(); backTo = 'title'; show('title'); };
// arrow keys and gamepads move between buttons
function nav(k) {
  const box = $(state); if (!box) return; if (state === 'map') { if (k === 'back') return quit(); if (k !== 'ok') { const i = city.at; if (city.step(k)) { opt.at = city.go.to; save(); card(opt.at); $('enter').focus({ preventScroll: true }); } return i; } if (!box.contains(document.activeElement)) return meet(); } if (k === 'back') return state === 'paused' ? resume() : state === 'title' ? 0 : state === 'over' ? (camp() ? toMap() : quit()) : show(backTo); const all = [...box.querySelectorAll('button,a')].filter(b => b.offsetParent), a = document.activeElement, i = all.indexOf(a); if (k === 'ok') { all[Math.max(0, i)]?.click(); return; } if (i < 0) return all[0]?.focus();
  const R = a.getBoundingClientRect(), v = k === 'up' || k === 'down', s = k === 'down' || k === 'right' ? 1 : -1; let best = null, bd = 1e9; for (const b of all) if (b !== a) { const q = b.getBoundingClientRect(), dx = q.left - R.left, dy = q.top - R.top, m = (v ? dy : dx) * s, o = Math.abs(v ? dx : dy); if (m > 6 && (v || o < 20) && m + o * (v ? .4 : 3) < bd) { bd = m + o * (v ? .4 : 3); best = b; } } best?.focus();
}
const touchKeys = [['Stick', 'Starts under your left thumb. Push past the edge to sprint'], ['Pass', 'Pass, or switch player'], ['Shoot', 'Hold and release, or slide tackle'], ['Hit', 'Big hit, or a spin or hop when you have the ball'], ['Lob', 'Tap for a lobbed pass, or hold it while you shoot'], ['Item', 'Use your item']];
const keyRows = [['', 'Keyboard', 'Gamepad', '2P left', '2P right'], ['Move', 'WASD', 'Stick', 'WASD', 'Arrows'], ['Sprint', 'Shift', 'RB', 'L Shift', 'R Shift'], ['Pass, or switch player', 'J', 'A', 'F', ','], ['Shoot, or slide tackle', 'K', 'X', 'G', '.'], ['Trick, or big hit', 'L', 'Y', 'H', '/'], ['Hold for a lob', 'I', 'LB', 'R', 'L'], ['Use item', 'U', 'B', 'T', ';'], ['Swap items', 'O', 'View', 'Y', "'"]];
$('keys').innerHTML = coarse ? touchKeys.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join('') : keyRows.map((r, i) => `<tr>${r.map((c, j) => i && j ? `<td><kbd>${c}</kbd></td>` : `<th>${c}</th>`).join('')}</tr>`).join('');

const volumes = () => { audio.volume(+opt.music, +opt.fx); audio.mute(!opt.sound); };
function paint() { for (const f of document.querySelectorAll('[data-opt]')) for (const b of f.querySelectorAll('button')) b.setAttribute('aria-pressed', opt[f.dataset.opt] === b.dataset.v); motion.blobs(); $('mute').setAttribute('aria-pressed', opt.sound); $('waves').style.display = opt.sound ? '' : 'none'; }
function apply(k) { volumes(); input.setRumble(opt.rumble === 'on'); if (!view) return; view.noShake = opt.shake !== 'on'; if (view.quality !== opt.quality) { view.quality = opt.quality; view.auto = 1; view.size(); } if (k === 'rumble') input.rumble(.8, 200); if (state === 'setup') setup(); if (k === 'side' && state === 'map') openMap(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-opt] button'); if (b) { opt[b.parentElement.dataset.opt] = b.dataset.v; save(); paint(); apply(b.parentElement.dataset.opt); } if (e.target.closest('button,a')) { audio.start(); audio.play({ type: 'ui' }); } });
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { fresh = false; kind = b.dataset.go; backTo = 'title'; show('setup'); };
$('play').onclick = begin; $('again').onclick = () => camp() ? (opt.at < opt.camp && M.score[me()] > M.score[1 - me()] ? toMap() : begin()) : kind === 'cup' ? (backTo = 'title', show('setup')) : begin(); $('howBtn').onclick = () => open('how', 'title'); $('setBtn').onclick = () => open('settings', 'title'); $('pauseHow').onclick = () => open('how', 'paused'); $('pauseSet').onclick = () => open('settings', 'paused');
for (const b of document.querySelectorAll('.close')) b.onclick = () => show(backTo); $('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = $('toMenu').onclick = () => camp() ? toMap() : quit();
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
else { addEventListener('resize', () => { view.size(); city?.size(innerWidth, innerHeight); }); motion.init(type => audio.play({ type })); input.init(() => state === 'play', $('pad')); apply(); show('title'); window.ruckus = { get match() { return M; }, set match(v) { M = v; }, get view() { return view; }, get city() { return city; }, tape }; requestAnimationFrame(frame); }
