// One worksheet: what was typed in each cell, what it works out to, and undo. The first sheet of a file holds the others in `tabs`.
import { Arr, CellError, colName, evaluate, isDate, isoDate, key, parse, parseKey, shift } from './formula.js';

export const fromRows = rows => Object.fromEntries(rows.flatMap((row, r) => row.map((v, c) => [key(c, r), v]).filter(([, v]) => v !== null && v !== '')));

export class Sheet {
  constructor(data = {}, main) { this.cells = { ...data.cells }; this.style = { ...data.style }; this.filters = { ...data.filters }; this.rules = { ...data.rules }; this.chart = data.chart ?? null; this.name = data.name ?? 'Sheet1'; this.past = []; this.future = []; this.main = main ?? this; this.tabs = main ? null : (data.tabs ?? []).map(t => new Sheet(t, this)); this.fresh(); this.tabs?.forEach(t => t.fresh()); }
  group() { return [this.main, ...this.main.tabs ?? []]; }
  other(name) { return this.group().find(s => s.name.toLowerCase() === name.toLowerCase()); }
  fresh() {
    this.busy = new Set(); this.used = [0, 0]; this.spillers = [];
    for (const k in this.cells) { const [c, r] = parseKey(k), v = this.cells[k]; this.used = [Math.max(this.used[0], r + 1), Math.max(this.used[1], c + 1)]; if (typeof v === 'string' && v[0] === '=' && /\b(UNIQUE|SORT|FILTER)\(/i.test(v)) this.spillers.push([c, r, k]); }
    this.clear();
    this.hidden = new Set(); for (const [c, skip] of Object.entries(this.filters)) if (skip.length) for (let r = 1; r < this.rows; r++) if (skip.includes(this.show(+c, r))) this.hidden.add(r);
    this.group().forEach(x => x.memo && x.clear()); // SUBTOTAL depends on which rows are hidden, and other sheets may read this one
  }
  clear() { this.memo = new Map(); this.spill = new Map(); this.dated = new Set(); this.size = [...this.used]; this.spread = false; }
  // UNIQUE, SORT and FILTER write into the cells below and beside them, so those must be worked out before anything reads an empty cell
  settle() { if (this.spread || !this.spillers.length || this.busy.size) return; this.spread = true; for (const [c, r] of this.spillers) this.value(c, r); }
  get rows() { this.settle(); return this.size[0]; }
  get cols() { this.settle(); return this.size[1]; }
  empty(c, r) { for (const [x, y, k] of this.spillers) if (x <= c && y <= r && !this.memo.has(k) && !this.busy.has(k)) this.value(x, y); return this.spill.get(key(c, r)) ?? null; }
  place(c, r, a) {
    const spots = a.v.map((v, i) => [key(c + i % a.w, r + (i / a.w | 0)), v ?? 0]); if (!spots.length) return new CellError('#CALC!'); if (spots.slice(1).some(([k]) => this.cells[k] !== undefined || this.spill.has(k))) return new CellError('#SPILL!');
    spots.slice(1).forEach(([k, v]) => this.spill.set(k, v)); this.size = [Math.max(this.size[0], r + a.h), Math.max(this.size[1], c + a.w)]; return spots[0][1];
  }
  raw(c, r) { return this.cells[key(c, r)] ?? (this.spillers.length ? this.value(c, r) ?? '' : ''); }
  value(c, r) {
    this.settle(); const k = key(c, r), raw = this.cells[k]; if (raw === undefined) return this.spillers.length ? this.empty(c, r) : null;
    if (typeof raw !== 'string' || raw[0] !== '=' || raw.length === 1) return raw;
    if (this.memo.has(k)) return this.memo.get(k);
    if (this.busy.has(k)) return new CellError('#CIRC!');
    this.busy.add(k); let v; try { const tree = parse(raw.slice(1)); v = evaluate(tree, this); if (v instanceof Arr) v = this.place(c, r, v); else if (typeof v === 'number' && isDate(tree, this)) this.dated.add(k); if (v === null) v = 0; } catch (e) { if (!(e instanceof CellError)) throw e; v = e; }
    this.busy.delete(k); this.memo.set(k, v); return v;
  }
  show(c, r) {
    const v = this.value(c, r); if (v === null) return ''; if (v instanceof CellError) return v.code; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v !== 'number') return v;
    const f = this.style[key(c, r)]?.f ?? (this.dated.has(key(c, r)) ? 'date' : ''); if (f === 'date') return isoDate(v); if (f === 'rm') return (v < 0 ? '-' : '') + 'RM ' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); if (f === 'pct') return Math.round(v * 1000) / 10 + '%'; if (f === '2') return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return String(Math.round(v * 1e6) / 1e6);
  }
  // Everything that changes the sheet goes through here, so undo always works
  change(fn) { this.past.push([{ ...this.cells }, { ...this.style }, { ...this.filters }, { ...this.rules }]); if (this.past.length > 100) this.past.shift(); this.future = []; fn(); this.fresh(); }
  step(from, to) { const s = from.pop(); if (!s) return false; to.push([this.cells, this.style, this.filters, this.rules]); [this.cells, this.style, this.filters, this.rules] = s; this.fresh(); return true; }
  undo() { return this.step(this.past, this.future); }
  redo() { return this.step(this.future, this.past); }
  put(c, r, raw) { const k = key(c, r); if (this.style[k]?.p) this.style[k] = { ...this.style[k], p: undefined }; if (typeof raw === 'string') { const t = raw.trim(); if (t === '') { delete this.cells[k]; return; } if (t[0] !== '=' && /^-?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?$/.test(t) && /\d/.test(t)) raw = +t.replace(/,/g, ''); else if (t[0] === '=') raw = t; } if (raw === null || raw === '') delete this.cells[k]; else this.cells[k] = raw; }
  copy({ c1, r1, c2, r2 }) { const out = []; for (let r = r1; r <= r2; r++) if (!this.hidden.has(r)) out.push(Array.from({ length: c2 - c1 + 1 }, (_, i) => ({ raw: this.raw(c1 + i, r), style: this.style[key(c1 + i, r)], c: c1 + i, r }))); return out; }
  paste(c, r, block) { block.forEach((row, y) => row.forEach((x, i) => { this.put(c + i, r + y, shift(x.raw, c + i - x.c, r + y - x.r)); if (x.style) this.style[key(c + i, r + y)] = x.style; else delete this.style[key(c + i, r + y)]; })); }
  // Copies the top row (or left column) of the selection through the rest, as Ctrl+D and Ctrl+R do
  fill({ c1, r1, c2, r2 }, down = true) { for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { if (this.hidden.has(r)) continue; const sc = down ? c : c1, sr = down ? r1 : r; if (sc === c && sr === r) continue; this.put(c, r, shift(this.raw(sc, sr), c - sc, r - sr)); const st = this.style[key(sc, sr)]; if (st) this.style[key(c, r)] = st; } }
  sort(col, up) {
    const rows = Array.from({ length: Math.max(0, this.rows - 1) }, (_, i) => i + 1).filter(r => Array.from({ length: this.cols }, (_, c) => this.raw(c, r)).some(v => v !== ''));
    // Only the main table moves: it ends at the first empty row, so totals below a gap stay put
    let end = 0; while (end < rows.length && rows[end] === end + 1) end++;
    const table = rows.slice(0, end), rank = v => v === null || v === '' ? 3 : typeof v === 'number' ? 0 : 1, order = table.map(r => [r, this.value(col, r)]).sort(([, a], [, b]) => { const x = rank(a), y = rank(b); if (x !== y) return x === 3 || y === 3 ? x - y : (x - y) * (up ? 1 : -1); return (typeof a === 'string' ? a.localeCompare(b) : a - b) * (up ? 1 : -1) || 0; });
    const cells = { ...this.cells }, style = { ...this.style };
    order.forEach(([from], i) => { const to = table[i]; for (let c = 0; c < this.cols; c++) { const a = key(c, from), b = key(c, to); if (cells[a] === undefined) delete this.cells[b]; else this.cells[b] = typeof cells[a] === 'string' && cells[a][0] === '=' ? moveRow(cells[a], from, to) : cells[a]; if (style[a]) this.style[b] = style[a]; else delete this.style[b]; } });
  }
  // Keeps the first of each value in a column, ignoring capital letters, and closes the gaps
  dedupe(col) {
    let end = 1; while (end < this.rows && this.raw(col, end) !== '') end++;
    const seen = new Set(), keep = []; for (let r = 1; r < end; r++) { const v = this.show(col, r).toLowerCase(); if (!seen.has(v)) { seen.add(v); keep.push(r); } }
    let width = col, first = col; while (width + 1 < this.cols && this.raw(width + 1, 0) !== '') width++; while (first > 0 && this.raw(first - 1, 0) !== '') first--;
    const cells = { ...this.cells }, style = { ...this.style };
    for (let i = 0; i < end - 1; i++) for (let c = first; c <= width; c++) { const to = key(c, i + 1), from = keep[i] === undefined ? null : key(c, keep[i]), v = from && cells[from]; if (v === null || v === undefined) delete this.cells[to]; else this.cells[to] = typeof v === 'string' && v[0] === '=' ? moveRow(v, keep[i], i + 1) : v; if (from && style[from]) this.style[to] = style[from]; else delete this.style[to]; }
    return end - 1 - keep.length;
  }
  replace(col, find, to) { let n = 0; const re = RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); for (let r = 1; r < this.rows; r++) { const v = this.cells[key(col, r)]; if (this.hidden.has(r) || typeof v !== 'string' || v[0] === '=') continue; const x = v.replace(re, () => to); if (x !== v) { this.put(col, r, x); n++; } } return n; }
  // Groups the rows you can see, as a pivot table does. `side`, `top` and `what` are columns, `top` may be null
  pivot({ side, top, what, how }) {
    let end = 1; while (end < this.rows && this.show(side, end) !== '') end++;
    const rows = [], order = (a, b) => a.localeCompare(b, 'en', { numeric: true }); for (let r = 1; r < end; r++) if (!this.hidden.has(r)) rows.push([this.show(side, r), top === null ? '' : this.show(top, r), this.value(what, r)]);
    const down = [...new Set(rows.map(x => x[0]))].sort(order), across = top === null ? [] : [...new Set(rows.map(x => x[1]))].sort(order);
    const work = list => { const n = list.map(x => x[2]).filter(v => typeof v === 'number'); return how === 'Count' ? list.filter(x => x[2] !== null).length : !n.length ? '' : Math.round((n.reduce((a, b) => a + b, 0)) / (how === 'Average' ? n.length : 1) * 1e4) / 1e4; };
    const word = how === 'Count' ? 'Count' : `${how} of ${this.show(what, 0)}`, line = f => [...across.map(t => work(rows.filter(x => f(x) && x[1] === t))), work(rows.filter(f))];
    const table = [[this.show(side, 0), ...across, across.length ? 'Total' : word], ...down.map(d => [d, ...line(x => x[0] === d)]), ['Total', ...line(() => true)]];
    const names = this.group().map(s => s.name); let name = 'Pivot'; for (let i = 66; names.includes(name); i++) name = 'Pivot' + String.fromCharCode(i);
    const style = {}; table.forEach((row, r) => row.forEach((v, c) => { if (typeof v === 'number') style[key(c, r)] = { p: true, b: r === table.length - 1 || undefined }; }));
    const sheet = new Sheet({ name, cells: fromRows(table), style }, this.main); this.main.tabs.push(sheet); return sheet;
  }
  // Which colour a cell gets from the rule on its column
  tint(c, r) {
    const rule = this.rules[c], v = r && rule ? this.value(c, r) : null; if (v === null || v === '' || v instanceof CellError) return ''; const n = Number(rule.v);
    if (rule.op === 'scale') { if (typeof v !== 'number') return ''; if (!this.memo.has('#' + c)) { const all = []; for (let i = 1; i < this.rows; i++) { const x = this.value(c, i); if (typeof x === 'number' && this.show(0, i) !== 'Total') all.push(x); } this.memo.set('#' + c, [Math.min(...all), Math.max(...all)]); } const [lo, hi] = this.memo.get('#' + c); return this.show(0, r) === 'Total' || hi === lo ? '' : 's' + Math.min(4, Math.floor((v - lo) / (hi - lo) * 5)); }
    if (rule.op === 'twice') { const k = this.show(c, r).toLowerCase(); this.memo.has('#' + c) || this.memo.set('#' + c, Array.from({ length: this.rows - 1 }, (_, i) => this.show(c, i + 1).toLowerCase()).reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())); return this.memo.get('#' + c).get(k) > 1 ? 'mark' : ''; }
    return (rule.op === 'more' ? typeof v === 'number' && v > n : rule.op === 'less' ? typeof v === 'number' && v < n : this.show(c, r).toLowerCase().includes(String(rule.v).toLowerCase())) ? 'mark' : '';
  }
  save() { const x = { cells: this.cells, style: this.style, filters: this.filters }; if (Object.keys(this.rules).length) x.rules = this.rules; if (this.chart) x.chart = this.chart; if (this.name !== 'Sheet1') x.name = this.name; if (this.tabs?.length) x.tabs = this.tabs.map(t => t.save()); return x; }
  csv() { const q = v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; return Array.from({ length: this.rows }, (_, r) => Array.from({ length: this.cols }, (_, c) => { const v = this.value(c, r); return q(v === null ? '' : v instanceof CellError ? v.code : String(v)); }).join(',')).join('\r\n'); }
  // Everything the file uses, on all its sheets. Names with @ are tools, not functions
  functions() { return [...new Set(this.group().flatMap(s => { const f = Object.values(s.cells).filter(v => typeof v === 'string' && v[0] === '='); return [...f.flatMap(v => [...v.toUpperCase().matchAll(/([A-Z]+)\(/g)].map(m => m[1])), f.some(v => /!/.test(v)) && '@SHEETS', Object.values(s.style).some(x => x.p) && '@PIVOT', s.chart && '@CHART', Object.keys(s.rules).length && '@RULES'].filter(Boolean); }))]; }
}
// When a row is sorted, only references to its own row should follow it
const moveRow = (raw, from, to) => raw.replace(/"(?:[^"]|"")*"|(\$?[A-Za-z]{1,2})(\$?)(\d+)(?![\w(:])/g, (m, c, abs, r) => c && !abs && +r === from + 1 ? c + (to + 1) : m);
export { colName, key, parseKey, shift };
