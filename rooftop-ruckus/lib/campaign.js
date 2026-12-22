// The campaign: six stadiums in order, who plays there and how they play. No DOM, so the tests can use it.
import { LEVELS } from './sim.js?v=19';
// A point between two difficulty levels, u from 0 to 1
export const between = (a, b, u) => Object.fromEntries(Object.keys(LEVELS[a]).map(k => [k, LEVELS[a][k] + (LEVELS[b][k] - LEVELS[a][k]) * u]));
const tuned = (a, b, u, change) => { const v = between(a, b, u); for (const k in change) v[k] *= change[k]; return v; };
// team is who you meet there (null means whichever of the raccoons and pigeons you aren't), x and z are where it sits on the map
export const STOPS = [
  { key: 'dusk', name: 'Home Roof', team: null, x: -25, z: 6, say: 'The neighbors want their roof back.', level: between('easy', 'normal', 0) },
  { key: 'boiler', name: 'Boiler Yard', team: 2, x: -15, z: -5, say: 'Quick and rough. They slide in on everything.', level: tuned('easy', 'normal', .06, { tackle: 1.45, shy: 1.12 }) },
  { key: 'laundry', name: 'Laundry Court', team: 3, x: -4, z: 5.5, say: 'Hard to tackle. Wait for the trick, then go in.', level: tuned('easy', 'normal', .2, { deke: 4, shy: 1.08 }) },
  { key: 'lily', name: 'Lily Tank', team: 4, x: 7, z: -5.5, say: 'They play it in the air. Expect lobs and chips.', level: tuned('easy', 'normal', .36, { loft: 4.2, chip: 1.9 }) },
  { key: 'harbor', name: 'Harbor Deck', team: 5, x: 18, z: 5, say: 'They shoot from anywhere past halfway.', level: tuned('easy', 'normal', .6, { range: 1.2, wild: .95 }) },
  { key: 'clock', name: 'Midnight Tower', team: 6, x: 27, z: -7, final: true, say: 'The champions. They read your passes.', level: tuned('normal', 'hard', .08, { big: .75 }) },
];
export const LAST = STOPS.length - 1;
// Who you face at stop i when you play as team me (0 raccoons, 1 pigeons)
export const rival = (i, me) => STOPS[i].team ?? 1 - me;
// Both sides in the order the engine wants them. You keep your usual end.
export const sides = (i, me) => me ? [rival(i, me), 1] : [0, rival(i, me)];
// Stops you can walk to when `won` of them have been beaten
export const open = (i, won) => i >= 0 && i <= Math.min(LAST, won);
