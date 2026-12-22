// All sound is synthesised here, including the music: a drum loop and a walking bass written for this game.
let ac, out, music, crowd, noiseBuf, next = 0, beat = 0, timer, on = true;
export function start() {
  if (ac) { ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = on ? .6 : 0; const cmp = ac.createDynamicsCompressor(); out.connect(cmp).connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  music = ac.createGain(); music.gain.value = .22; music.connect(out);
  crowd = ac.createGain(); crowd.gain.value = .035; const n = ac.createBufferSource(), f = ac.createBiquadFilter(); n.buffer = noiseBuf; n.loop = true; f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = .6; n.connect(f).connect(crowd).connect(out); n.start();
  next = ac.currentTime + .1; timer = setInterval(sched, 60);
}
export function mute(m) { on = !m; if (out) out.gain.setTargetAtTime(on ? .6 : 0, ac.currentTime, .03); }
export function pause(p) { if (ac) p ? ac.suspend() : ac.resume(); }
function tone(f0, f1, len, type, vol, at = ac.currentTime, to = out) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(g).connect(to); o.start(at); o.stop(at + len + .02); }
function hiss(freq, len, vol, at = ac.currentTime, to = out, type = 'bandpass') { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noiseBuf; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + len); n.connect(f).connect(g).connect(to); n.start(at, Math.random()); n.stop(at + len + .02); }
const BASS = [40, 0, 40, 47, 0, 45, 43, 0, 38, 0, 38, 45, 0, 43, 42, 0], hz = n => 440 * 2 ** ((n - 69) / 12);
function sched() {
  if (ac.state !== 'running') return; if (next < ac.currentTime - .5) next = ac.currentTime;
  while (next < ac.currentTime + .2) {
    const s = beat % 16; if (s % 8 === 0 || s === 6 || s === 11) tone(130, 45, .16, 'sine', .9, next, music); if (s % 8 === 4) hiss(1800, .13, .6, next, music); hiss(8000, s % 4 === 2 ? .09 : .03, .2, next, music, 'highpass');
    const n = BASS[s]; if (n) tone(hz(n + ((beat >> 5) % 4 === 3 ? 5 : 0)), hz(n), .2, 'triangle', .8, next, music);
    beat++; next += .134 + (beat % 2 ? .02 : -.02);
  }
}
function roar(v, len) { const t = ac.currentTime; crowd.gain.cancelScheduledValues(t); crowd.gain.setTargetAtTime(v, t, .08); crowd.gain.setTargetAtTime(.035, t + len, .7); }
export function play(e) {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime;
  switch (e.type) {
    case 'pass': tone(e.perfect ? 420 : 240, e.perfect ? 700 : 110, .1, 'sine', .5); hiss(1500, .04, .25); if (e.perfect) tone(880, 1320, .16, 'triangle', .22); break;
    case 'shot': tone(190, 50, .18 + e.power * .1, 'sine', .9); hiss(900, .1, .5); if (e.perfect) tone(660, 1760, .3, 'triangle', .25); if (e.trick) { hiss(2200, .22, .35); tone(500, 1100, .16, 'triangle', .25); } if (e.bend > .3) tone(1200, 500, .35, 'sine', .1); break;
    case 'super': tone(300, 35, .8, 'sawtooth', .5); hiss(500, .7, .8); roar(.2, 1); break;
    case 'meter': tone(110, 440, .8, 'sawtooth', .16); break;
    case 'tick': tone([150, 620, 990][e.grade], [110, 640, 1320][e.grade], .16, 'square', .16); break;
    case 'focus': tone(900, 260, .35, 'sine', .3); break;
    case 'slide': case 'hit': case 'deke': hiss(1300, .16, .18); break;
    case 'tackle': hiss(500, .14, .6); tone(140, 60, .12, 'sine', .6); break;
    case 'bighit': case 'block': tone(120, 38, .22, 'square', .4); hiss(700, .12, .6); roar(.07, .3); break;
    case 'zap': for (let i = 0; i < 14; i++) tone(1500 - (i % 5) * 170, 180, .06, 'sawtooth', .2 - i * .009, t + i * .07); break;
    case 'wall': case 'clang': tone(520, 430, .14, 'square', .1); hiss(3000, .1, .2); break;
    case 'save': case 'catch': hiss(420, .1, .5); if (e.type === 'save') roar(.1, .5); break;
    case 'blown': case 'beaten': tone(200, 40, .4, 'sawtooth', .4); hiss(2600, .3, .4); break;
    case 'leap': tone(180, 900, .4, 'sawtooth', .22); hiss(1800, .35, .4); break;
    case 'hold': tone(1320, 1320, 1, 'sine', .16); tone(990, 990, 1, 'sine', .12); break;
    case 'freeze': [2100, 2700, 3300].forEach((f, i) => tone(f, f * .8, .25, 'sine', .14, t + i * .04)); break;
    case 'shatter': case 'splash': hiss(4200, .25, .5); tone(2600, 900, .15, 'triangle', .2); break;
    case 'swat': tone(330, 80, .3, 'square', .3); break;
    case 'boom': tone(100, 25, .6, 'sine', 1); hiss(300, .5, .9); break;
    case 'award': tone(660, 660, .07, 'triangle', .3); tone(990, 990, .12, 'triangle', .3, t + .08); break;
    case 'item': tone(400, 900, .15, 'triangle', .3); break;
    case 'slip': tone(900, 200, .3, 'sine', .3); break;
    case 'whistle': case 'overtime': tone(2300, 2250, .22, 'square', .1); break;
    case 'end': for (const d of [0, .3, .6]) tone(2300, 2200, d === .6 ? .6 : .2, 'square', .1, t + d); roar(.2, 2); break;
    case 'goal': roar(.32, 2.2); [0, 4, 7, 12].forEach((n, i) => tone(hz(64 + n), hz(64 + n), .3, 'square', .13, t + i * .1)); break;
  }
}
