// The spreadsheet window: selecting, typing, pointing at cells inside a formula, filling, sorting and filtering.
import { colName, key, parseKey, shift } from '../engine/sheet.js'; import { clock, isoDate, lock } from '../engine/formula.js';
import { button, h, swap } from './dom.js'; import { chart, read } from './chart.js';
import { FUNCTIONS } from './functions.js';
let clip = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// A file can have several sheets. Each one gets its own page, with tabs underneath
export function sheetApp({ book: main, onChange, tools, ...rest }) {
  const pages = new Map(), body = h('div', { cls: 'pages' }), strip = h('div', { cls: 'sheettabs', role: 'tablist', 'aria-label': 'Sheets' }); let now = main;
  const changed = () => { onChange(); }, page = s => { if (!pages.has(s)) pages.set(s, sheetPage({ ...rest, tools, book: s, onChange: changed, addSheet: t => { changed(); go(t); } })); return pages.get(s); };
  const go = s => { if (page(now).pointTo(s.name)) return; page(now).stop(); now = s; const p = page(s); p.draw(); swap(body, p.el); tabs(); p.focus(); };
  function tabs() { const all = main.group(); strip.hidden = all.length < 2; swap(strip, ...all.map(s => h('span', { cls: s === now ? 'on' : '' }, h('button', { type: 'button', role: 'tab', 'aria-selected': String(s === now), onpointerdown: e => e.preventDefault(), onclick: () => s === now || go(s) }, s.name), s.name.startsWith('Pivot') && s !== main && button('', () => { main.tabs.splice(main.tabs.indexOf(s), 1); pages.delete(s); main.fresh(); if (now === s) { now = main; page(main).draw(); swap(body, page(main).el); } changed(); tabs(); }, { ic: 'close', title: `Remove ${s.name}` })))); }
  swap(body, page(main).el); tabs();
  return { el: h('div', { cls: 'book' }, body, strip), focus: () => page(now).focus(), stop: () => page(now).stop(), draw: () => { page(now).stop(); }, book: main, get now() { return now; } };
}
function sheetPage({ book, name, onChange, onFormula, restore, toast, clean, tools, addSheet }) {
  const COLS = Math.max(14, book.cols + 5, Math.min(26, book.cols * 2 + 3)) /* room beside the data for a filtered copy of it */, ROWS = Math.max(60, book.rows + 25);
  let a = { c: 0, r: 0 }, f = { c: 0, r: 0 }, editing = null, filterOn = Object.values(book.filters).some(x => x.length), painted = [], drag = null, tds = [];
  const area = () => ({ c1: Math.min(a.c, f.c), c2: Math.max(a.c, f.c), r1: Math.min(a.r, f.r), r2: Math.max(a.r, f.r) });
  const nameBox = h('output', { cls: 'namebox', 'aria-label': 'Selected cell' }), bar = h('input', { cls: 'fx', 'aria-label': 'Formula bar', spellcheck: 'false', autocomplete: 'off' }), tip = h('div', { cls: 'tip', role: 'status', hidden: true }), stat = h('output', { cls: 'stat' });
  const cell = h('input', { cls: 'celled', 'aria-label': 'Cell', spellcheck: 'false', autocomplete: 'off' }), grip = h('i', { cls: 'grip', title: 'Drag down to fill' });
  const tbody = h('tbody'), cols = h('colgroup', {}, h('col', { style: 'width:46px' })), headRow = h('tr', {}, h('th', { cls: 'corner' }));
  const widthOf = c => { let n = 8; for (let r = 0; r < Math.min(book.rows, 80); r++) n = Math.max(n, book.show(c, r).length); return clamp(n * 8 + 22, 84, 230); };
  for (let c = 0; c < COLS; c++) { cols.append(h('col', { style: `width:${widthOf(c)}px` })); headRow.append(h('th', { 'data-c': c, scope: 'col' }, colName(c))); }
  for (let r = 0; r < ROWS; r++) { const row = []; tbody.append(h('tr', {}, h('th', { 'data-r': r, scope: 'row' }, String(r + 1)), Array.from({ length: COLS }, (_, c) => { const td = h('td', { role: 'gridcell' }); td._at = [c, r]; row.push(td); return td; }))); tds.push(row); }
  const table = h('table', { cls: 'grid', role: 'grid', style: `width:${46 + [...cols.children].slice(1).reduce((n, x) => n + parseFloat(x.style.width), 0)}px` }, cols, h('thead', {}, headRow), tbody);
  const pane = h('div', { cls: 'pane', tabindex: '0', 'aria-label': `${name}, spreadsheet` }, table);

  const plot = h('div'), side = h('figure', { cls: 'chartbox', hidden: true }, h('div', { cls: 'row' }, button('Bars', () => { book.chart.type = 'bar'; draw(); onChange(); }), button('Line', () => { book.chart.type = 'line'; draw(); onChange(); }), button('', () => { book.chart = null; draw(); onChange(); }, { ic: 'close', title: 'Remove the chart' })), plot);
  // A number that does not fit makes its column wider, so it is never cut off
  function widen(c, t) { const col = cols.children[c + 1], w = t.length * 8 + 22; if (w > parseFloat(col.style.width)) { table.style.width = parseFloat(table.style.width) + w - parseFloat(col.style.width) + 'px'; col.style.width = w + 'px'; } }
  function draw() {
    for (let r = 0; r < ROWS; r++) { tbody.rows[r].hidden = book.hidden.has(r); for (let c = 0; c < COLS; c++) { const td = tds[r][c], t = book.show(c, r), v = book.value(c, r), st = book.style[key(c, r)]; if (td._t !== t) { td._t = t; if (typeof v === 'number' || book.spill.has(key(c, r))) widen(c, t); [...td.childNodes].forEach(n => n.nodeType === 3 && n.remove()); td.prepend(t); } const cls = (typeof v === 'number' ? 'n' : v?.code ? 'e' : '') + (st?.b ? ' b' : '') + (r === 0 && t ? ' h' : '') + (book.rules[c] ? ' ' + book.tint(c, r) : ''); if (td._c !== cls) { td.classList.remove('n', 'e', 'b', 'h', 'mark', 's0', 's1', 's2', 's3', 's4'); cls.split(' ').filter(Boolean).forEach(x => td.classList.add(x)); td._c = cls; } } }
    tbody.querySelectorAll('.fbtn').forEach(x => x.remove());
    if (filterOn) for (let c = 0; c < book.cols; c++) if (book.raw(c, 0) !== '') tds[0][c].append(button('▾', e => { e.stopPropagation(); menu(c); }, { cls: 'fbtn' + (book.filters[c]?.length ? ' on' : ''), title: `Filter ${book.show(c, 0)}`, 'aria-label': `Filter ${book.show(c, 0)}`, tabindex: '-1' }));
    if (book.chart) { const d = read(book, book.chart); side.hidden = !d; if (d) swap(plot, chart(d, book.chart.type)); } else side.hidden = true;
    paint();
  }
  function paint() {
    painted.forEach(t => t.classList.remove('sel', 'act', 'pt')); painted = []; const s = area();
    for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) { const t = tds[r][c]; t.classList.add('sel'); painted.push(t); }
    const act = tds[a.r][a.c]; act.classList.add('act'); tds[s.r2][s.c2].append(grip);
    if (editing?.pt) { const p = editing.pt; for (let r = Math.min(p.a.r, p.b.r); r <= Math.max(p.a.r, p.b.r); r++) for (let c = Math.min(p.a.c, p.b.c); c <= Math.max(p.a.c, p.b.c); c++) { tds[r][c].classList.add('pt'); painted.push(tds[r][c]); } }
    headRow.querySelectorAll('th').forEach((t, i) => t.classList.toggle('in', i > s.c1 && i <= s.c2 + 1)); 
    tbody.querySelectorAll('th.in').forEach(t => t.classList.remove('in')); for (let r = s.r1; r <= Math.min(s.r2, s.r1 + 200); r++) tbody.rows[r].cells[0].classList.add('in');
    nameBox.value = s.c1 === s.c2 && s.r1 === s.r2 ? key(a.c, a.r) : `${key(s.c1, s.r1)}:${key(s.c2, s.r2)}`; if (!editing) bar.value = String(book.raw(a.c, a.r));
    const nums = [], all = []; for (let r = s.r1; r <= Math.min(s.r2, book.rows - 1); r++) if (!book.hidden.has(r)) for (let c = s.c1; c <= s.c2; c++) { const v = book.value(c, r); if (v !== null) all.push(v); if (typeof v === 'number') nums.push(v); }
    const sum = nums.reduce((x, y) => x + y, 0), nice = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 }), shown = book.hidden.size ? `${book.rows - 1 - book.hidden.size} of ${book.rows - 1} rows shown. ` : '';
    stat.value = shown + (all.length > 1 ? `Count: ${all.length}` + (nums.length > 1 ? `   Sum: ${nice(sum)}   Average: ${nice(sum / nums.length)}` : '') : '');
  }
  function reveal(c = f.c, r = f.r) { const td = tds[r][c], p = pane, x = td.offsetLeft, y = td.offsetTop; if (y - 26 < p.scrollTop) p.scrollTop = y - 26; else if (y + td.offsetHeight > p.scrollTop + p.clientHeight) p.scrollTop = y + td.offsetHeight - p.clientHeight + 4; if (x - 46 < p.scrollLeft) p.scrollLeft = x - 46; else if (x + td.offsetWidth > p.scrollLeft + p.clientWidth) p.scrollLeft = x + td.offsetWidth - p.clientWidth + 4; }
  const select = (c, r, extend) => { f = { c: clamp(c, 0, COLS - 1), r: clamp(r, 0, ROWS - 1) }; if (!extend) a = { ...f }; paint(); reveal(); };
  const step = (from, d) => { let r = from; do r += d; while (r >= 0 && r < ROWS && book.hidden.has(r)); return r < 0 || r >= ROWS ? from : r; };
  const jump = (c, r, dc, dr) => { const has = (x, y) => book.raw(x, y) !== '', ok = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS; let x = c + dc, y = r + dr; if (!ok(x, y)) return [c, r]; if (has(c, r) && has(x, y)) while (ok(x + dc, y + dr) && has(x + dc, y + dr)) { x += dc; y += dr; } else while (ok(x + dc, y + dr) && !has(x, y)) { x += dc; y += dr; } return [x, y]; };
  const change = fn => { book.change(fn); draw(); onChange(); };

  function edit(text, from = 'cell') { editing = { c: a.c, r: a.r, src: from }; f = { ...a }; const v = text ?? String(book.raw(a.c, a.r)); cell.value = bar.value = v; tds[a.r][a.c].append(cell); cell.style.minWidth = Math.min(420, v.length * 8 + 30) + 'px'; const el = from === 'bar' ? bar : cell; if (from !== 'bar') { el.focus({ preventScroll: true }); el.setSelectionRange(v.length, v.length); } paint(); help(); }
  function stop(keep, dc = 0, dr = 0) {
    if (!editing) return; const { c, r } = editing; let v = cell.value; editing = null; cell.remove(); tip.hidden = true;
    if (keep && v !== String(book.raw(c, r))) { if (v[0] === '=') { v = v.replace(/\(\s*$/, ''); const o = (v.replace(/"[^"]*"?/g, '').match(/\(/g) ?? []).length - (v.replace(/"[^"]*"?/g, '').match(/\)/g) ?? []).length; if (o > 0) v += ')'.repeat(o); } change(() => book.put(c, r, v)); if (v[0] === '=') { onFormula(); const x = book.value(c, r); if (x?.code) toast(ERRORS[x.code] ?? 'That formula has a mistake.'); } }
    a = f = { c, r }; pane.focus({ preventScroll: true }); select(c + dc, dr ? step(r, dr) : r);
  }
  // While a formula is being typed, clicking cells writes their names into it
  const field = () => editing.src === 'bar' ? bar : cell;
  const canPoint = () => { if (!editing || cell.value[0] !== '=') return false; const i = field().selectionStart; return !!editing.pt && editing.pt.end === i || /[=(,+\-*/^&<>:]\s*$/.test(cell.value.slice(0, i)); };
  function point(p, q, whole) { const el = field(), old = editing.pt, at = old && old.end === el.selectionStart ? old.at : el.selectionStart, end = old && old.end === el.selectionStart ? old.end : at; const one = p.c === q.c && p.r === q.r, [c1, c2, r1, r2] = [Math.min(p.c, q.c), Math.max(p.c, q.c), Math.min(p.r, q.r), Math.max(p.r, q.r)], t = whole ? `${colName(c1)}:${colName(c2)}` : one ? key(p.c, p.r) : `${key(c1, r1)}:${key(c2, r2)}`; const v = cell.value.slice(0, at) + t + cell.value.slice(end); cell.value = bar.value = v; cell.style.minWidth = Math.min(420, v.length * 8 + 30) + 'px'; editing.pt = { a: p, b: q, at, end: at + t.length }; el.focus({ preventScroll: true }); el.setSelectionRange(at + t.length, at + t.length); paint(); }
  function help() {
    tip.replaceChildren(); tip.hidden = true; if (!editing || cell.value[0] !== '=') return;
    const td = tds[editing.r][editing.c]; pane.append(tip); tip.style.left = Math.max(pane.scrollLeft + 50, Math.min(td.offsetLeft, pane.scrollLeft + pane.clientWidth - 380)) + 'px'; tip.style.top = td.offsetTop + 32 + 'px'; // under the cell, so the column letters stay free to click
    const el = field(), left = cell.value.slice(0, el.selectionStart).replace(/"[^"]*"/g, m => ' '.repeat(m.length)), word = /([A-Za-z]+)$/.exec(left)?.[1]?.toUpperCase();
    const list = word && !/"/.test(left) ? Object.keys(FUNCTIONS).filter(k => k.startsWith(word)).sort((x, y) => (y === word) - (x === word)).slice(0, 6) : [];
    if (list.length) { tip.hidden = false; list.forEach((k, i) => tip.append(h('button', { type: 'button', tabindex: '-1', cls: i ? '' : 'first', onpointerdown: e => { e.preventDefault(); accept(k); } }, h('b', {}, k), ' ', FUNCTIONS[k][1]))); tip.dataset.first = list[0]; return; }
    delete tip.dataset.first; const stack = []; for (const m of left.matchAll(/([A-Za-z]*)\(|\)|,/g)) if (m[0] === ')') stack.pop(); else if (m[0] === ',') { if (stack.length) stack.at(-1)[1]++; } else stack.push([m[1].toUpperCase(), 0]); const now = stack.filter(x => FUNCTIONS[x[0]]).at(-1);
    if (now) { const parts = FUNCTIONS[now[0]][0].split(', '); tip.hidden = false; tip.append(h('p', {}, now[0] + '(', parts.map((p, i) => [i ? ', ' : '', i === Math.min(now[1], parts.length - 1) ? h('b', {}, p) : p]), ')')); }
  }
  function accept(k) { const el = field(), i = el.selectionStart, left = cell.value.slice(0, i).replace(/[A-Za-z]+$/, k + '('), v = left + cell.value.slice(i); cell.value = bar.value = v; el.focus(); el.setSelectionRange(left.length, left.length); editing.pt = null; cell.style.minWidth = Math.min(420, v.length * 8 + 30) + 'px'; help(); }
  const typed = from => () => { if (!editing) edit(bar.value, 'bar'); editing.src = from === bar ? 'bar' : 'cell'; editing.pt = null; (from === bar ? cell : bar).value = from.value; cell.style.minWidth = Math.min(420, cell.value.length * 8 + 30) + 'px'; painted.forEach(t => t.classList.remove('pt')); help(); };
  cell.addEventListener('input', typed(cell)); bar.addEventListener('input', typed(bar)); bar.addEventListener('focus', () => { if (!editing) edit(undefined, 'bar'); else editing.src = 'bar'; }); cell.addEventListener('focus', () => { if (editing) editing.src = 'cell'; });
  const editKeys = e => { e.stopPropagation(); if (e.key === 'Tab' && tip.dataset.first && !tip.hidden) { e.preventDefault(); accept(tip.dataset.first); } else if (e.key === 'Enter') { e.preventDefault(); stop(true, 0, e.shiftKey ? -1 : 1); } else if (e.key === 'Tab') { e.preventDefault(); stop(true, e.shiftKey ? -1 : 1, 0); } else if (e.key === 'Escape') { e.preventDefault(); stop(false); } else if (e.key === 'F4' && !e.altKey) { e.preventDefault(); dollars(); } };
  // F4 while typing a formula: puts $ signs on the cell at the cursor, or on the range that was just clicked
  function dollars() { if (cell.value[0] !== '=') return; const el = field(), pt = editing.pt?.end === el.selectionStart ? editing.pt : null, [from, to] = pt ? [pt.at, pt.end] : [el.selectionStart, el.selectionEnd], x = lock(cell.value, from, to); if (!x) return; cell.value = bar.value = x.text; if (pt) Object.assign(pt, { at: x.at, end: x.end }); el.setSelectionRange(!pt && to > from ? x.at : x.end, x.end); cell.style.minWidth = Math.min(420, x.text.length * 8 + 30) + 'px'; help(); }
  cell.addEventListener('keydown', editKeys); bar.addEventListener('keydown', editKeys);

  const style = (p, keep) => change(() => { const s = area(), k0 = book.style[key(a.c, a.r)], [prop, val] = Object.entries(p)[0], off = !keep && k0?.[prop] === val; for (let r = s.r1; r <= Math.min(s.r2, Math.max(book.rows - 1, s.r1)); r++) for (let c = s.c1; c <= s.c2; c++) { const k = key(c, r), st = { ...book.style[k], [prop]: off ? undefined : val }; book.style[k] = st; } });
  const autosum = () => { stop(true); let r = a.r - 1; while (r >= 0 && typeof book.value(a.c, r) !== 'number') r--; const end = r; while (r >= 0 && typeof book.value(a.c, r) === 'number') r--; edit(end >= 0 ? `=SUM(${key(a.c, r + 1)}:${key(a.c, end)})` : '=SUM('); };
  const sort = up => { stop(true); if (book.rows < 3) return; change(() => book.sort(a.c, up)); };
  const toggleFilter = () => { stop(true); if (filterOn && Object.values(book.filters).some(x => x.length)) change(() => { book.filters = {}; }); filterOn = !filterOn; draw(); };
  const fill = down => { stop(true); change(() => book.fill(area(), down)); if (book.raw(area().c1, area().r1)?.[0] === '=') onFormula(); };
  function menu(c) {
    pane.querySelector('.fmenu')?.remove(); const seen = [...new Set(Array.from({ length: book.rows - 1 }, (_, i) => book.show(c, i + 1)))].sort((x, y) => x.localeCompare(y, 'en', { numeric: true })), off = new Set(book.filters[c] ?? []);
    const boxes = seen.map(v => { const i = h('input', { type: 'checkbox', checked: !off.has(v) }); i._v = v; i.onchange = () => { all.checked = boxes.every(b => b.checked); }; return i; }), all = h('input', { type: 'checkbox', checked: !off.size, onchange: () => boxes.forEach(b => { b.checked = all.checked; }) });
    const done = () => { box.remove(); pane.focus({ preventScroll: true }); }, apply = () => { const skip = boxes.filter(b => !b.checked).map(b => b._v); if (skip.length === seen.length) return toast('Tick at least one value.'); done(); change(() => { book.filters = { ...book.filters, [c]: skip }; }); };
    const box = h('div', { cls: 'fmenu', role: 'dialog', 'aria-label': `Filter ${book.show(c, 0)}`, onkeydown: e => { e.stopPropagation(); if (e.key === 'Escape') done(); if (e.key === 'Enter') apply(); }, onpointerdown: e => e.stopPropagation() }, h('label', { cls: 'all' }, all, 'Select all'), h('div', { cls: 'vals' }, boxes.map((b, i) => h('label', {}, b, seen[i] || '(empty)'))), h('div', { cls: 'row' }, button('Show these', apply, { cls: 'main' }), button('Cancel', done)));
    box.style.left = Math.min(tds[0][c].offsetLeft, pane.scrollLeft + pane.clientWidth - 236) + 'px'; box.style.top = pane.scrollTop + 52 + 'px'; pane.append(box); all.focus();
  }

  // Replace works on the selected column, like Excel does when you select a column first
  function replacer() {
    stop(true); pane.querySelector('.fmenu')?.remove(); const c = a.c, find = h('input', { autocomplete: 'off' }), to = h('input', { autocomplete: 'off' }), done = () => { box.remove(); pane.focus({ preventScroll: true }); };
    const go = () => { if (!find.value) return find.focus(); let n = 0; change(() => { n = book.replace(c, find.value, to.value); }); if (!n) { book.undo(); draw(); onChange(); } toast(n ? `${n} cell${n === 1 ? '' : 's'} changed.` : `Nothing in column ${colName(c)} contains "${find.value}".`); if (n) done(); };
    const box = h('div', { cls: 'fmenu', role: 'dialog', 'aria-label': 'Replace', onkeydown: e => { e.stopPropagation(); if (e.key === 'Escape') done(); if (e.key === 'Enter') { e.preventDefault(); go(); } }, onpointerdown: e => e.stopPropagation() }, h('b', {}, `Replace in ${book.show(c, 0) || 'column ' + colName(c)}`), h('label', { cls: 'up' }, 'Find', find), h('label', { cls: 'up' }, 'Write instead', to), h('div', { cls: 'row' }, button('Replace all', go, { cls: 'main' }), button('Cancel', done)));
    box.style.left = Math.max(pane.scrollLeft + 50, Math.min(tds[0][c].offsetLeft, pane.scrollLeft + pane.clientWidth - 236)) + 'px'; box.style.top = pane.scrollTop + 32 + 'px'; pane.append(box); find.focus();
  }
  // A small form under a column: labels with inputs, and one button that does the work
  function form(title, fields, label, go) {
    stop(true); pane.querySelector('.fmenu')?.remove(); const done = () => { box.remove(); pane.focus({ preventScroll: true }); }, run = () => { if (go(Object.fromEntries(fields.map(([k,, el]) => [k, el.value]))) !== false) done(); };
    const box = h('div', { cls: 'fmenu', role: 'dialog', 'aria-label': title, onkeydown: e => { e.stopPropagation(); if (e.key === 'Escape') done(); if (e.key === 'Enter') { e.preventDefault(); run(); } }, onpointerdown: e => e.stopPropagation() }, h('b', {}, title), fields.map(([, l, el]) => h('label', { cls: 'up' }, l, el)), h('div', { cls: 'row' }, button(label, run, { cls: 'main' }), button('Cancel', done)));
    box.style.left = Math.max(pane.scrollLeft + 50, Math.min(tds[0][a.c].offsetLeft, pane.scrollLeft + pane.clientWidth - 236)) + 'px'; box.style.top = pane.scrollTop + 32 + 'px'; pane.append(box); fields[0][2].focus(); return box;
  }
  const options = (list, on) => h('select', {}, list.map(([v, l]) => h('option', { value: String(v), selected: v === on }, l)));
  function pivot() {
    const heads = Array.from({ length: book.cols }, (_, c) => [c, book.show(c, 0)]).filter(x => x[1]); if (heads.length < 2 || book.rows < 3) return toast('A pivot table needs a list with headings in row 1.');
    const numbers = heads.filter(([c]) => typeof book.value(c, 1) === 'number' && !/\bid\b|^(order|sale|item|expense|invoice)$/i.test(book.show(c, 0))), words = heads.filter(([c]) => typeof book.value(c, 1) !== 'number'), first = words.some(x => x[0] === a.c) ? a.c : (words[0] ?? heads[0])[0];
    form('Make a pivot table', [['side', 'One row for each', options(heads, first)], ['top', 'One column for each', options([['', '(nothing)'], ...heads], '')], ['how', 'Work out the', options([['Sum', 'Sum'], ['Count', 'Count'], ['Average', 'Average']], 'Sum')], ['what', 'Of', options(heads, (numbers.at(-1) ?? heads.at(-1))[0])]], 'Make it', f => {
      const size = c => new Set(Array.from({ length: book.rows - 1 }, (_, i) => book.show(c, i + 1))).size; if (f.top !== '' && size(+f.top) > 20) { toast('That column has too many different values to go across the top. Choose one with fewer.'); return false; }
      const p = book.pivot({ side: +f.side, top: f.top === '' ? null : +f.top, what: +f.what, how: f.how }); onFormula(); addSheet(p); if (book.hidden.size) toast('The pivot table uses only the rows you can see.');
    });
  }
  function addChart() {
    stop(true); const s = area(), one = s.c1 === s.c2 && s.r1 === s.r2, spot = one ? { c1: 0, r1: 0, c2: book.cols - 1, r2: book.rows - 1 } : s; let d = read(book, spot);
    if (!d || d.labels.length > 120 || d.series.length > 3) return toast('First select the names and up to three columns of numbers. A long list is easier to see in a pivot table.');
    book.chart = { ...spot, type: d.labels.length > 25 || /^\d{4}-\d\d/.test(d.labels[0]) ? 'line' : 'bar' }; draw(); onChange(); onFormula();
  }
  function colours() {
    const c = a.c, now = book.rules[c] ?? {}, v = h('input', { autocomplete: 'off', value: now.v ?? '' }), op = options([['more', 'Is more than'], ['less', 'Is less than'], ['text', 'Contains'], ['twice', 'Appears more than once'], ['scale', 'Darker for larger numbers'], ['', 'No colour']], now.op ?? 'more');
    const box = form(`Colour ${book.show(c, 0) || 'column ' + colName(c)}`, [['op', 'Colour a cell when it', op], ['v', 'Value', v]], 'Colour', f => { const needs = ['more', 'less', 'text'].includes(f.op); if (needs && f.v.trim() === '' || ['more', 'less'].includes(f.op) && Number.isNaN(+f.v)) { toast(f.op === 'text' ? 'Write the text to look for.' : 'Write a number to compare with.'); v.focus(); return false; } change(() => { if (f.op) book.rules[c] = { op: f.op, v: f.v.trim() }; else delete book.rules[c]; }); onFormula(); });
    const show = () => { v.parentElement.hidden = !['more', 'less', 'text'].includes(op.value); }; op.onchange = show; show(); return box;
  }
  function finder() {
    const what = h('input', { autocomplete: 'off' });
    const box = form('Find', [['what', 'Look for', what]], 'Find next', ({ what: w }) => {
      what.focus(); if (!w) return false; const cols = book.cols, all = book.rows * cols, from = a.r * cols + Math.min(a.c, cols - 1), low = w.toLowerCase();
      for (let i = 1; i <= all; i++) { const n = (from + i) % all, r = n / cols | 0, c = n % cols; if (!book.hidden.has(r) && book.show(c, r).toLowerCase().includes(low)) { select(c, r); const x = tds[r][c].offsetLeft - pane.scrollLeft; box.style.top = pane.scrollTop + 32 + 'px'; box.style.left = pane.scrollLeft + (x > pane.clientWidth / 2 ? 50 : pane.clientWidth - 236) + 'px'; return false; } } // stays in view, on the side away from the cell
      toast(`Nothing here contains "${w}".`); return false;
    });
  }
  const formats = () => form('Show numbers as', [['f', 'Style', options([['', 'Normal'], ['2', '1,234.50'], ['rm', 'RM 1,234.50'], ['pct', '12.5%'], ['date', 'Date']], book.style[key(a.c, a.r)]?.f ?? '')]], 'Use it', ({ f: v }) => style({ f: v || undefined }, true));
  const dedupe = () => { stop(true); if (book.raw(a.c, 1) === '') return toast('First click a cell in the column where you want to look for repeats.'); let n = 0; change(() => { n = book.dedupe(a.c); }); if (!n) { book.undo(); draw(); onChange(); } toast(n ? `${n} repeated row${n === 1 ? '' : 's'} removed. Undo brings them back.` : `No repeats in ${book.show(a.c, 0) || 'this column'}. Spaces can make two values look the same when they are not.`); };

  const at = e => { const td = e.target.closest?.('td'); return td?._at && { c: td._at[0], r: td._at[1] }; };
  table.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('.fbtn') || e.target === cell) return; const th = e.target.closest('th'); pane.querySelector('.fmenu')?.remove();
    if (e.target === grip) { e.preventDefault(); stop(true); drag = { fill: area() }; }
    else if (th) { e.preventDefault(); if (th.dataset.c) { const c = +th.dataset.c; if (canPoint()) return point({ c, r: 0 }, { c, r: ROWS - 1 }, true); stop(true); a = { c: e.shiftKey ? a.c : c, r: 0 }; f = { c, r: ROWS - 1 }; paint(); } else if (th.dataset.r) { stop(true); const r = +th.dataset.r; a = { c: 0, r: e.shiftKey ? a.r : r }; f = { c: COLS - 1, r }; paint(); } pane.focus({ preventScroll: true }); return; }
    else { const p = at(e); if (!p) return; e.preventDefault(); if (canPoint()) { point(p, p); drag = { from: p }; } else { stop(true); select(p.c, p.r, e.shiftKey); pane.focus({ preventScroll: true }); drag = {}; } }
    addEventListener('pointerup', up, { once: true });
  });
  table.addEventListener('pointerover', e => { const p = drag && at(e); if (!p) return; if (drag.fill) { const s = drag.fill, down = p.r - s.r2 >= p.c - s.c2; a = { c: s.c1, r: s.r1 }; f = down ? { c: s.c2, r: Math.max(s.r2, p.r) } : { c: Math.max(s.c2, p.c), r: s.r2 }; drag.down = down; paint(); } else if (drag.from) point(drag.from, p); else { f = p; paint(); } });
  function up() { const d = drag; drag = null; if (!d?.fill) return; const s = area(), g = d.fill; if (s.r2 === g.r2 && s.c2 === g.c2) return; change(() => { const n = g.r2 - g.r1 + 1, m = g.c2 - g.c1 + 1; for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) if (r > g.r2 || c > g.c2) { const sr = g.r1 + (r - g.r1) % n, sc = g.c1 + (c - g.c1) % m; book.put(c, r, shift(book.raw(sc, sr), c - sc, r - sr)); const st = book.style[key(sc, sr)]; if (st) book.style[key(c, r)] = st; } }); if (String(book.raw(g.c1, g.r1))[0] === '=') onFormula(); }
  table.addEventListener('dblclick', e => { if (e.target === grip) { const s = area(), n = s.c1 > 0 ? s.c1 - 1 : s.c2 + 1; let r = s.r2, from = n; while (from > 0 && from < s.c1 && book.raw(from, 0) !== '' && book.raw(from - 1, 0) !== '') from--; // look at the whole table beside it, so one empty cell does not stop the fill
    const used = y => { for (let c = from; c <= n; c++) if (book.raw(c, y) !== '') return true; return false; }; while (r + 1 < ROWS && used(r + 1)) r++; if (r > s.r2) { f = { c: s.c2, r }; a = { c: s.c1, r: s.r1 }; fill(true); } } else if (at(e) && e.target !== cell && !editing) edit(); });
  addEventListener('pointercancel', () => { drag = null; });

  pane.addEventListener('keydown', e => {
    if (editing || e.target.closest('.fmenu')) return; const k = e.key, ctrl = e.ctrlKey || e.metaKey, low = k.toLowerCase(), move = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k]; let used = true;
    if (move) { const p = e.shiftKey ? f : a; if (ctrl) select(...jump(p.c, p.r, ...move), e.shiftKey); else select(p.c + move[0], move[1] ? step(p.r, move[1]) : p.r, e.shiftKey); }
    else if (k === 'Enter') select(a.c, step(a.r, e.shiftKey ? -1 : 1)); else if (k === 'Tab') select(a.c + (e.shiftKey ? -1 : 1), a.r);
    else if (k === 'Home') select(0, ctrl ? 0 : a.r, e.shiftKey); else if (k === 'End' && ctrl) select(Math.max(0, book.cols - 1), Math.max(0, book.rows - 1), e.shiftKey); else if (k === 'PageDown') select(a.c, a.r + 15); else if (k === 'PageUp') select(a.c, a.r - 15);
    else if (k === 'F2') edit(); else if (k === 'Delete' || k === 'Backspace') change(() => { const s = area(); for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) if (!book.hidden.has(r)) book.put(c, r, ''); });
    else if (e.altKey && (k === '=' || e.code === 'Equal')) autosum();
    else if (ctrl && e.shiftKey && low === 'l') toggleFilter(); else if (ctrl && low === 'z') { (e.shiftKey ? book.redo() : book.undo()) && (draw(), onChange()); } else if (ctrl && low === 'y') { book.redo() && (draw(), onChange()); }
    else if (ctrl && e.shiftKey && { Digit1: 1, Digit3: 1, Digit4: 1, Digit5: 1 }[e.code]) style({ f: { Digit1: '2', Digit3: 'date', Digit4: 'rm', Digit5: 'pct' }[e.code] }, true); else if (ctrl && k === '1') formats(); else if (ctrl && low === 'f') finder(); else if (ctrl && low === 'h' && clean) replacer();
    else if (ctrl && k === ';') change(() => book.put(a.c, a.r, isoDate(clock.today))); else if (ctrl && k === ' ') { a = { c: a.c, r: 0 }; f = { c: f.c, r: ROWS - 1 }; paint(); } else if (e.shiftKey && k === ' ') { a = { c: 0, r: a.r }; f = { c: COLS - 1, r: f.r }; paint(); }
    else if (ctrl && low === 'b') style({ b: true }); else if (ctrl && low === 'd') fill(true); else if (ctrl && low === 'r') fill(false); else if (ctrl && low === 's') { onChange(); toast('Saved.'); }
    else if (ctrl && low === 'a') { a = { c: 0, r: 0 }; f = { c: Math.max(0, book.cols - 1), r: Math.max(0, book.rows - 1) }; paint(); }
    else if (k === 'Escape') { clip = null; pane.classList.remove('copied'); } else if (k.length === 1 && !ctrl && !e.altKey) edit(k); else used = false;
    if (used) { e.preventDefault(); e.stopPropagation(); }
  });
  const copy = cut => e => { if (editing) return; e.preventDefault(); const s = area(); s.r2 = Math.min(s.r2, Math.max(s.r1, book.rows - 1)); const block = book.copy(s), text = block.map(row => row.map(x => book.show(x.c, x.r)).join('\t')).join('\n'); clip = { block, text }; e.clipboardData.setData('text/plain', text); if (cut) change(() => { for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) book.put(c, r, ''); }); };
  pane.addEventListener('copy', copy(false)); pane.addEventListener('cut', copy(true));
  pane.addEventListener('paste', e => { if (editing) return; e.preventDefault(); const text = e.clipboardData.getData('text/plain').replace(/\r/g, ''), s = area(); if (!text) return; const mine = clip && clip.text === text, w = mine ? clip.block[0].length : 0; if (text.split('\n').length + s.r1 > ROWS || Math.max(...text.split('\n').map(l => l.split('\t').length)) + s.c1 > COLS) return toast('That is too big to paste here.'); change(() => { if (mine && clip.block.length === 1 && w === 1) { for (let r = s.r1; r <= s.r2; r++) for (let c = s.c1; c <= s.c2; c++) if (!book.hidden.has(r)) book.paste(c, r, clip.block); } else if (mine) book.paste(s.c1, s.r1, clip.block); else text.replace(/\n$/, '').split('\n').forEach((l, y) => l.split('\t').forEach((v, x) => book.put(s.c1 + x, s.r1 + y, v))); }); });

  const t = (label, fn, ic, title, cls) => button(label, fn, { ic, title, cls, onpointerdown: e => e.preventDefault() });
  const csv = () => { const u = URL.createObjectURL(new Blob(['\ufeff' + book.csv()], { type: 'text/csv' })); h('a', { href: u, download: name.replace(/\.xlsx$/, '') + '.csv' }).click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  const el = h('div', { cls: 'sheet' }, h('div', { cls: 'tools', role: 'toolbar', 'aria-label': 'Spreadsheet tools' },
    t('', () => { stop(true); book.undo() && (draw(), onChange()); }, 'undo', 'Undo (Ctrl+Z)'), t('', () => { stop(true); book.redo() && (draw(), onChange()); }, 'redo', 'Redo (Ctrl+Y)'), h('span', { cls: 'sep' }),
    t('B', () => { stop(true); style({ b: true }); }, null, 'Bold (Ctrl+B)', 'bold'), t('RM', () => { stop(true); style({ f: 'rm' }); }, null, 'Show as money (Ctrl+Shift+4)'), t('%', () => { stop(true); style({ f: 'pct' }); }, null, 'Show as a percentage (Ctrl+Shift+5)'), h('span', { cls: 'sep' }),
    t('Σ Sum', autosum, null, 'Add up the numbers above (Alt+=)'), t('A to Z', () => sort(true), 'up', 'Sort this column, smallest first'), t('Z to A', () => sort(false), 'down', 'Sort this column, largest first'), t('Filter', toggleFilter, 'filter', 'Show only some rows (Ctrl+Shift+L)'), h('span', { cls: 'sep' }),
    tools && t('Pivot', pivot, 'table', 'Group the rows and add them up'), tools && t('Chart', addChart, 'chart', 'Draw the selected names and numbers'), tools && t('Colour', colours, 'drop', 'Colour cells that match a rule'), tools && h('span', { cls: 'sep' }),
    clean && t('Replace', replacer, null, 'Change text in the selected column (Ctrl+H)'), clean && t('Remove repeats', dedupe, null, 'Keep only the first of each value in the selected column'), clean && h('span', { cls: 'sep' }),
    restore && t(tools ? '' : 'Restore', restore, 'reset', 'Go back to the original file'), t(tools ? '' : 'Download', csv, 'out', 'Save as a CSV file that opens in Excel')),
    h('div', { cls: 'fbar' }, nameBox, h('i', {}, 'fx'), bar), h('div', { cls: 'work' }, pane, side), stat);
  draw();
  return { el, focus: () => { if (matchMedia('(pointer: fine)').matches) pane.focus({ preventScroll: true }); }, stop: () => stop(true), draw, pointTo: other => { if (!canPoint()) return false; const el = field(), i = el.selectionStart, v = cell.value.slice(0, i) + other + '!' + cell.value.slice(i); cell.value = bar.value = v; el.focus({ preventScroll: true }); el.setSelectionRange(i + other.length + 1, i + other.length + 1); help(); return true; } };
}
export const ERRORS = { '#NAME?': '#NAME? means a word was not recognised. Check the spelling of the function, and put text inside "quotes".', '#VALUE!': '#VALUE! means the formula got text where it needed a number, or ranges of different sizes.', '#DIV/0!': '#DIV/0! means it tried to divide by zero or by an empty cell.', '#REF!': '#REF! means it points at a cell that does not exist.', '#N/A': '#N/A means it could not find what you asked for.', '#CIRC!': 'This formula includes its own cell, so it can never finish.', '#ERROR!': 'The formula is not complete. Check the brackets and commas.', '#NUM!': '#NUM! means a number is too large, too small or outside the list.', '#SPILL!': '#SPILL! means the list needs the cells below or beside it, but one of them is not empty.', '#CALC!': '#CALC! means no row matched, so there is nothing to show.' };
