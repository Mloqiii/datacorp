export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v === undefined || v === false || v === null) continue; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v; else if (k === 'value') el.value = v; else el.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
  el.append(...real(kids)); return el;
}
const real = kids => kids.flat(9).filter(x => x !== null && x !== undefined && x !== false);
export const swap = (el, ...kids) => el.replaceChildren(...real(kids));
const P = {
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7', tasks: 'M4 5h16v14H4zM8 10l2 2 3-4M8 15.5h8', files: 'M3 6h6l2 2h10v11H3z', sheet: 'M4 4h16v16H4zM4 9.5h16M4 15h16M10 4v16', db: 'M5 6c0-3 14-3 14 0v12c0 3-14 3-14 0zM5 6c0 3 14 3 14 0M5 12c0 3 14 3 14 0', book: 'M5 4h13v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h11M9 8h5', person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-8 15-8 16 0',
  note: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z',
  chart: 'M4 4v16h16M8 16v-5M12.5 16V7M17 16v-7', drop: 'M12 4c3 4 5.5 6.8 5.5 10a5.5 5.5 0 0 1-11 0C6.5 10.8 9 8 12 4z', chat: 'M4 5h16v11H10l-4 4v-4H4zM8 9h8M8 12.5h5', building: 'M5 20V4h9v16M14 9h5v11M3 20h18M8 8h3M8 12h3M8 16h3', desk: 'M3 10h18M5 10v10M19 10v10M8 10V5h8v5', target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', send: 'M4 12l16-7-6 15-3-6z',
  min: 'M5 12h14', max: 'M5 5h14v14H5z', close: 'M6 6l12 12M18 6L6 18', undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3', redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3', filter: 'M4 5h16l-6 8v6l-4-2v-4z', up: 'M6 19V5M3 8l3-3 3 3M13 7h4M13 12h6M13 17h8', down: 'M6 5v14M3 16l3 3 3-3M13 7h8M13 12h6M13 17h4', play: 'M8 5l11 7-11 7z', table: 'M4 5h16v14H4zM4 10h16M10 10v9', clip: 'M8 12l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l7-7', save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', reset: 'M5 12a7 7 0 1 0 2-5M4 4v4h4', out: 'M10 5H5v14h5M10 12h10M16 8l4 4-4 4',
};
export function icon(name) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('ic'); s.innerHTML = `<path d="${P[name]}"/>`; return s; }
export const button = (label, onclick, { ic, cls, title, ...rest } = {}) => h('button', { type: 'button', cls, title, onclick, 'aria-label': label ? undefined : title, ...rest }, ic && icon(ic), label);
export const mark = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 64 64'); s.setAttribute('aria-hidden', 'true'); s.classList.add('mark'); s.innerHTML = MARK; return s; };
// The D is a sheet of cells with one selected, the way a spreadsheet shows it
export const MARK = '<path class="cells" d="M8 8h15v15H8zM25 8h15v15H25zM8 25h15v15H8zM8 42h15v15H8zM25 42h15v15H25zM42 8c9 2 14 7 15 15H42zM42 25h15v15H42zM42 42h15c-1 8-6 13-15 15z"/><path class="pick" d="M25 25h15v15H25z"/><path class="grip" d="M36.5 36.5h7v7h-7z"/>';
