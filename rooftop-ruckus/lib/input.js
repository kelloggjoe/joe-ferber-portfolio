// Keyboard, gamepad and touch, all turned into the engine's plain input object.
import { blankInput } from './sim.js?v=6';
const down = new Set(), touch = { x: 0, z: 0 };
const SOLO = { up: ['KeyW', 'ArrowUp'], dn: ['KeyS', 'ArrowDown'], lt: ['KeyA', 'ArrowLeft'], rt: ['KeyD', 'ArrowRight'], pass: ['KeyJ'], shoot: ['KeyK'], act: ['KeyL'], lob: ['KeyI'], item: ['KeyU'], swap: ['KeyO'], turbo: ['ShiftLeft', 'ShiftRight', 'Space'] };
const LEFT = { up: ['KeyW'], dn: ['KeyS'], lt: ['KeyA'], rt: ['KeyD'], pass: ['KeyF'], shoot: ['KeyG'], act: ['KeyH'], lob: ['KeyR'], item: ['KeyT'], swap: ['KeyY'], turbo: ['ShiftLeft'] };
const RIGHT = { up: ['ArrowUp'], dn: ['ArrowDown'], lt: ['ArrowLeft'], rt: ['ArrowRight'], pass: ['Comma'], shoot: ['Period'], act: ['Slash'], lob: ['KeyL'], item: ['Semicolon'], swap: ['Quote'], turbo: ['ShiftRight'] };
const USED = new Set([...Object.values(SOLO), ...Object.values(LEFT), ...Object.values(RIGHT)].flat());
let playing = () => false, device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', shake = true;
const NAMES = { keys: { pass: 'J', shoot: 'K', act: 'L', lob: 'I', item: 'U' }, pad: { pass: 'A', shoot: 'X', act: 'Y', lob: 'LB', item: 'B' }, touch: { pass: 'Pass', shoot: 'Shoot', act: 'Hit', lob: 'Lob', item: 'Item' } };
export const label = k => NAMES[device][k];
export const setRumble = v => { shake = v; };
export function rumble(strong, ms) {
  if (!shake) return; if (device === 'touch') { try { navigator.vibrate?.(Math.min(60, ms * strong)); } catch { /* not allowed yet */ } }
  else if (device === 'pad') for (const p of pads()) p.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * .6 }).catch?.(() => {});
}
export function init(isPlaying, padEl) {
  playing = isPlaying;
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || !playing()) return; if (USED.has(e.code)) { device = 'keys'; down.add(e.code); e.preventDefault(); } });
  addEventListener('keyup', e => down.delete(e.code)); addEventListener('blur', clear);
  const stick = padEl.querySelector('.stick'), nub = stick.firstElementChild; let id = null, ox = 0, oy = 0;
  const move = e => { device = 'touch'; const dx = e.clientX - ox, dy = e.clientY - oy, m = Math.hypot(dx, dy), R = 52, k = m > R ? R / m : 1; touch.x = dx * k / R; touch.z = dy * k / R; touch.turbo = m > R * 1.25; nub.style.transform = `translate(${dx * k}px,${dy * k}px)`; nub.classList.toggle('fast', touch.turbo); };
  stick.addEventListener('pointerdown', e => { id = e.pointerId; stick.setPointerCapture(id); const r = stick.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; move(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
  const up = e => { if (e.pointerId !== id) return; id = null; touch.x = touch.z = 0; touch.turbo = false; nub.style.transform = ''; }; stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
  for (const b of padEl.querySelectorAll('[data-k]')) { const set = v => e => { e.preventDefault(); touch[b.dataset.k] = v; b.classList.toggle('on', v); }; b.addEventListener('pointerdown', set(true)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, set(false)); b.addEventListener('contextmenu', e => e.preventDefault()); }
}
export function clear() { down.clear(); for (const k in touch) touch[k] = typeof touch[k] === 'number' ? 0 : false; }
const pads = () => [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected);
function keys(map, I) { const on = k => map[k].some(c => down.has(c)); I.x += on('rt') - on('lt'); I.z += on('dn') - on('up'); for (const k of ['pass', 'shoot', 'act', 'lob', 'item', 'swap', 'turbo']) I[k] ||= on(k); }
function pad(p, I) {
  const a = p.axes, b = i => !!p.buttons[i]?.pressed; if (Math.hypot(a[0], a[1]) > .2) { I.x += a[0]; I.z += a[1]; } I.x += b(15) - b(14); I.z += b(13) - b(12);
  if (p.buttons.some(q => q.pressed) || Math.hypot(a[0], a[1]) > .5) device = 'pad';
  I.pass ||= b(0); I.shoot ||= b(2); I.act ||= b(3); I.item ||= b(1); I.lob ||= b(4) || b(6); I.turbo ||= b(5) || b(7); I.swap ||= b(8);
}
// With one gamepad in a two-player game, the pad is player 2 and player 1 keeps the keyboard.
export function read(two) {
  const A = blankInput(), B = blankInput(), P = pads();
  if (two) { keys(LEFT, A); keys(RIGHT, B); if (P.length > 1) { pad(P[0], A); pad(P[1], B); } else if (P[0]) pad(P[0], B); }
  else { keys(SOLO, A); if (P[0]) pad(P[0], A); }
  A.x += touch.x; A.z += touch.z; for (const k of ['pass', 'shoot', 'act', 'lob', 'item', 'turbo']) A[k] ||= !!touch[k];
  return [A, B];
}
export const startPressed = () => pads().some(p => p.buttons[9]?.pressed);
// Menus with a gamepad: up, down, left, right, press, back, one event per push.
const held = {}; export function menuPad() { const p = pads()[0], ev = []; if (!p) return ev; const a = p.axes, b = i => !!p.buttons[i]?.pressed, now = { up: b(12) || a[1] < -.6, down: b(13) || a[1] > .6, left: b(14) || a[0] < -.6, right: b(15) || a[0] > .6, ok: b(0), back: b(1) }; for (const k in now) { if (now[k] && !held[k]) ev.push(k); held[k] = now[k]; } return ev; }
