import { button, h, icon } from './dom.js';
const open = new Map(); let top = 10, desk, bar;
export const setup = (d, b) => { desk = d; bar = b; open.clear(); };
const small = () => innerWidth < 820;
export function focus(id) {
  const w = open.get(id); if (!w) return; w.el.hidden = false; w.el.style.zIndex = ++top;
  for (const [k, x] of open) { x.el.classList.toggle('front', k === id); x.tab.setAttribute('aria-pressed', k === id); }
}
export function close(id) { const w = open.get(id); if (!w) return; w.app.stop?.(); w.el.remove(); w.tab.remove(); open.delete(id); const last = [...open].filter(([, x]) => !x.el.hidden).sort((a, b) => b[1].el.style.zIndex - a[1].el.style.zIndex)[0]; if (last) { focus(last[0]); last[1].app.focus?.(); } }
export const isOpen = id => open.has(id);
export const refresh = (...ids) => { for (const [k, w] of open) if (ids.some(i => k === i || k.startsWith(i + ':'))) w.app.draw?.(); };
export const closeAll = () => [...open.keys()].forEach(close);
// make() returns { el, draw?, focus?, stop? }. Opening something twice brings the first one forward.
export function show(id, { title, ic, x, y, w, ht }, make) {
  if (open.has(id)) { focus(id); open.get(id).app.focus?.(); return open.get(id).app; }
  const app = make(), n = open.size, W = desk.clientWidth, H = desk.clientHeight; w = Math.min(w, W - 20); ht = Math.min(ht, H - 20);
  const minimise = () => { el.hidden = true; el.classList.remove('front'); tab.setAttribute('aria-pressed', false); }, grow = () => el.classList.toggle('full');
  const head = h('header', { cls: 'bar', ondblclick: e => e.target.closest('button') || grow() }, icon(ic), h('h2', {}, title), button('', minimise, { ic: 'min', title: 'Minimise' }), button('', grow, { ic: 'max', title: 'Full size' }), button('', () => close(id), { ic: 'close', title: 'Close', cls: 'x' }));
  const el = h('section', { cls: 'win' + (small() ? ' full' : ''), role: 'dialog', 'aria-label': title, onpointerdown: () => focus(id) }, head, h('div', { cls: 'body' }, app.el));
  Object.assign(el.style, { width: w + 'px', height: ht + 'px', left: Math.max(8, Math.min(W - w - 8, (x ?? 110 + n * 34))) + 'px', top: Math.max(8, Math.min(H - ht - 8, (y ?? 24 + n * 26))) + 'px' });
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || el.classList.contains('full') || e.button) return; const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop; head.setPointerCapture(e.pointerId);
    const move = m => { el.style.left = Math.max(80 - el.offsetWidth, Math.min(desk.clientWidth - 80, m.clientX - dx)) + 'px'; el.style.top = Math.max(0, Math.min(desk.clientHeight - 36, m.clientY - dy)) + 'px'; };
    head.addEventListener('pointermove', move); head.addEventListener('lostpointercapture', () => head.removeEventListener('pointermove', move), { once: true });
  });
  const tab = button(title, () => { if (el.hidden || !el.classList.contains('front')) { focus(id); app.focus?.(); } else minimise(); }, { ic });
  desk.append(el); bar.append(tab); open.set(id, { el, tab, app }); focus(id); app.focus?.(); return app;
}
