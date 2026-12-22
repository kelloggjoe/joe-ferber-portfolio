// Item pictures for the scoreboard
import { ITEM_NAMES } from './sim.js?v=12';
const P = {
  lid: '<ellipse cx="16" cy="18" rx="13" ry="7" fill="#93a0a9"/><ellipse cx="16" cy="16" rx="13" ry="7" fill="#c9d2d8"/><ellipse cx="16" cy="15" rx="8" ry="4" fill="#93a0a9"/><rect x="13" y="8" width="6" height="6" rx="2" fill="#4a555c"/>',
  puddle: '<ellipse cx="16" cy="25" rx="13" ry="4.5" fill="#9fe0ea"/><path d="M16 4l8 20H8z" fill="#ffe14d"/><path d="M15 11h2v7h-2zM15 20h2v2h-2z" fill="#20242e"/>',
  espresso: '<path d="M6 12h16v8a7 7 0 01-7 7h-2a7 7 0 01-7-7z" fill="#f4ede0"/><path d="M22 14h2a3 3 0 010 7h-2" fill="none" stroke="#f4ede0" stroke-width="2.5"/><ellipse cx="14" cy="12.5" rx="7" ry="2" fill="#5a3420"/><path d="M11 8c-2-2 2-3 0-6M17 8c-2-2 2-3 0-6" stroke="#c5d1d3" stroke-width="2" fill="none"/>',
  alarm: '<circle cx="8" cy="8" r="4" fill="#f5c542"/><circle cx="24" cy="8" r="4" fill="#f5c542"/><circle cx="16" cy="18" r="11" fill="#e05a47"/><circle cx="16" cy="18" r="8" fill="#f4efe2"/><path d="M16 12v6h5" stroke="#20242e" stroke-width="2.5" fill="none"/>',
  magnet: '<path d="M6 5v12a10 10 0 0020 0V5h-7v12a3 3 0 01-6 0V5z" fill="#e05a47"/><path d="M6 5h7v5H6zM19 5h7v5h-7z" fill="#f4efe2"/>',
  slush: '<path d="M8 14h16l-2 15H10z" fill="#f4efe2"/><path d="M9 19h14l-.6 5H9.6z" fill="#e05a47"/><path d="M7 14a9 8 0 0118 0z" fill="#6fd3f2"/><path d="M18 8l4-7" stroke="#f2ae2e" stroke-width="3"/>',
  glitter: '<circle cx="16" cy="17" r="11" fill="#b8a6ff"/><path d="M5.500 14h21M5.500 20h21M10 8c-3 6-3 12 0 18M22 8c3 6 3 12 0 18M16 6v22" stroke="#fff" stroke-width="1.500" fill="none"/><path d="M25 2l1.500 4 4 1.500-4 1.500L25 13l-1.500-4-4-1.500 4-1.500z" fill="#ffe27a"/>',
  sweeper: '<rect x="4" y="21" width="24" height="6" rx="3" fill="#20242e"/><path d="M4 21a12 9 0 0124 0z" fill="#f2ae2e"/><circle cx="12" cy="16" r="3.500" fill="#fff"/><circle cx="20" cy="16" r="3.500" fill="#fff"/><circle cx="12.500" cy="16.500" r="1.600"/><circle cx="19.500" cy="16.500" r="1.600"/>',
};
export const icon = k => `<span class="it"><svg viewBox="0 0 32 32" aria-hidden="true">${P[k]}</svg><b>${ITEM_NAMES[k]}</b></span>`;
