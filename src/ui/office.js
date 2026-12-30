// The desk: small original drawings that the player can buy, and the wall colours
import { h } from './dom.js';
export const WALLS = { teal: ['#1d4b57', '#235663', '#2c6675'], plum: ['#4b2f4a', '#573956', '#6b4a69'], forest: ['#27483a', '#2f5545', '#3d6956'], slate: ['#33414e', '#3d4d5b', '#4d6072'], clay: ['#6b3d2e', '#784838', '#8f5c4a'] };
export const FACES = { gold: '#f4b52e', mint: '#8fd3b6', sky: '#9cc9ee', rose: '#f0aebb', sand: '#e2cfa8' };
// Each item stands on the line y = 100, and has its own width
const ART = {
  plant: [60, '<path d="M18 74h26l-4 26H22z" fill="#c8693f"/><path d="M31 74C30 50 14 46 8 34c14-2 22 8 23 20 0-18 4-32 16-40 6 16-4 28-14 40 6-8 14-10 22-8-4 12-14 16-22 28z" fill="#5fae7a"/>'],
  mug: [46, '<path d="M8 68h24v26q0 6-6 6H14q-6 0-6-6z" fill="#f4b52e"/><path d="M32 74h5q5 0 5 7t-5 7h-5" fill="none" stroke="#f4b52e" stroke-width="4"/><path d="M15 60q3-4 0-8M24 60q3-4 0-8" stroke="#ffffff88" stroke-width="2.5" fill="none"/>'],
  lamp: [70, '<path d="M14 94h30v6H14z" fill="#e8eef0"/><path d="M29 94L18 58l26-28" fill="none" stroke="#e8eef0" stroke-width="4"/><path d="M36 20l24 16-6 10-26-16z" fill="#e2593f"/><path d="M34 34l18 12-2 30-34-10z" fill="#ffe9a83a"/>'],
  photo: [52, '<path d="M4 54h42v46H4z" fill="#dcbf8c"/><path d="M10 60h30v34H10z" fill="#bfe0e6"/><circle cx="19" cy="74" r="5" fill="#7a4a35"/><circle cx="31" cy="72" r="5" fill="#59382b"/><path d="M11 94c0-18 16-18 16 0zM24 94c0-20 15-20 15 0z" fill="#e2593f"/>'],
  clock: [60, '<circle cx="28" cy="30" r="24" fill="#f7fafb"/><circle cx="28" cy="30" r="24" fill="none" stroke="#e2593f" stroke-width="5"/><path d="M28 16v14l9 6" stroke="#14272d" stroke-width="3.5" fill="none" stroke-linecap="round"/>'],
  books: [66, '<path d="M4 86h54v14H4z" fill="#e2593f"/><path d="M8 72h46v14H8z" fill="#f4b52e"/><path d="M5 58h50v14H5z" fill="#7fc3cf"/><path d="M12 63h20M14 77h16M10 91h22" stroke="#ffffffcc" stroke-width="3"/>'],
  speaker: [48, '<rect x="6" y="44" width="34" height="56" rx="6" fill="#dfe7ea"/><circle cx="23" cy="80" r="12" fill="#35505a"/><circle cx="23" cy="80" r="4" fill="#dfe7ea"/><circle cx="23" cy="56" r="6" fill="#35505a"/>'],
  cat: [56, '<path d="M10 100V66q0-6 4-10l1-12 8 7h8l8-7 1 12q4 4 4 10v34z" fill="#fff6e6"/><path d="M42 62q8-2 7-22" stroke="#fff6e6" stroke-width="8" stroke-linecap="round" fill="none"/><path d="M12 74h30v5H12z" fill="#d6402f"/><circle cx="27" cy="82" r="4" fill="#f4b52e"/><path d="M19 62h4M31 62h4M25 67h4" stroke="#14272d" stroke-width="2.5" stroke-linecap="round"/>'],
  trophy: [54, '<path d="M14 92h26v8H14z" fill="#8a5a12"/><path d="M24 78h6v14h-6z" fill="#f4b52e"/><path d="M12 44h30q0 34-15 36-15-2-15-36z" fill="#ffd66e"/><path d="M12 50q-10 0-4 12 3 5 8 6M42 50q10 0 4 12-3 5-8 6" stroke="#f4b52e" stroke-width="4" fill="none"/>'],
  screen: [120, '<path d="M52 84h12v10H52zM38 94h40v6H38z" fill="#c6d2d6"/><rect x="4" y="22" width="108" height="64" rx="5" fill="#dfe7ea"/><path d="M10 28h96v52H10z" fill="#143740"/><path d="M20 70V56h10v14zM36 70V46h10v24zM52 70V52h10v18zM68 70V38h10v32z" fill="#7fc3cf"/><path d="M84 70V34h10v36z" fill="#f4b52e"/>'],
};
export function item(key, size = 1) { const [w, art] = ART[key], s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', `0 0 ${w} 100`); s.setAttribute('width', w * size); s.setAttribute('height', 100 * size); s.setAttribute('aria-hidden', 'true'); s.innerHTML = art; return s; }
export const shelf = own => h('div', { cls: 'shelf', 'aria-hidden': 'true' }, own.map(k => item(k, 1.15)));
