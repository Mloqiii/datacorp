// One worksheet: what was typed in each cell, what it works out to, and undo.
import { CellError, colName, evaluate, key, parse, parseKey, shift } from './formula.js';

export const fromRows = rows => Object.fromEntries(rows.flatMap((row, r) => row.map((v, c) => [key(c, r), v]).filter(([, v]) => v !== null && v !== '')));

export class Sheet {
  constructor(data = {}) { this.cells = { ...data.cells }; this.style = { ...data.style }; this.filters = { ...data.filters }; this.past = []; this.future = []; this.fresh(); }
  fresh() {
    this.memo = new Map(); this.busy = new Set(); this.rows = 0; this.cols = 0;
    for (const k in this.cells) { const [c, r] = parseKey(k); this.rows = Math.max(this.rows, r + 1); this.cols = Math.max(this.cols, c + 1); }
    this.hidden = new Set(); for (const [c, skip] of Object.entries(this.filters)) if (skip.length) for (let r = 1; r < this.rows; r++) if (skip.includes(this.show(+c, r))) this.hidden.add(r);
    this.memo.clear(); // SUBTOTAL depends on which rows are hidden
  }
  raw(c, r) { return this.cells[key(c, r)] ?? ''; }
  value(c, r) {
    const k = key(c, r), raw = this.cells[k]; if (raw === undefined) return null;
    if (typeof raw !== 'string' || raw[0] !== '=' || raw.length === 1) return raw;
    if (this.memo.has(k)) return this.memo.get(k);
    if (this.busy.has(k)) return new CellError('#CIRC!');
    this.busy.add(k); let v; try { v = evaluate(parse(raw.slice(1)), this); if (v === null) v = 0; } catch (e) { if (!(e instanceof CellError)) throw e; v = e; }
    this.busy.delete(k); this.memo.set(k, v); return v;
  }
  show(c, r) {
    const v = this.value(c, r); if (v === null) return ''; if (v instanceof CellError) return v.code; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v !== 'number') return v;
    const f = this.style[key(c, r)]?.f; if (f === 'rm') return (v < 0 ? '-' : '') + 'RM ' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); if (f === 'pct') return Math.round(v * 1000) / 10 + '%'; if (f === '2') return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return String(Math.round(v * 1e6) / 1e6);
  }
  // Everything that changes the sheet goes through here, so undo always works
  change(fn) { this.past.push([{ ...this.cells }, { ...this.style }, { ...this.filters }]); if (this.past.length > 100) this.past.shift(); this.future = []; fn(); this.fresh(); }
  step(from, to) { const s = from.pop(); if (!s) return false; to.push([this.cells, this.style, this.filters]); [this.cells, this.style, this.filters] = s; this.fresh(); return true; }
  undo() { return this.step(this.past, this.future); }
  redo() { return this.step(this.future, this.past); }
  put(c, r, raw) { const k = key(c, r); if (typeof raw === 'string') { const t = raw.trim(); if (t === '') { delete this.cells[k]; return; } if (t[0] !== '=' && /^-?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?$/.test(t) && /\d/.test(t)) raw = +t.replace(/,/g, ''); else if (t[0] === '=') raw = t; } if (raw === null || raw === '') delete this.cells[k]; else this.cells[k] = raw; }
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
  replace(col, find, to) { let n = 0; const re = RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); for (let r = 1; r < this.rows; r++) { const v = this.raw(col, r); if (this.hidden.has(r) || typeof v !== 'string' || v[0] === '=') continue; const x = v.replace(re, () => to); if (x !== v) { this.put(col, r, x); n++; } } return n; }
  save() { return { cells: this.cells, style: this.style, filters: this.filters }; }
  csv() { const q = v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; return Array.from({ length: this.rows }, (_, r) => Array.from({ length: this.cols }, (_, c) => { const v = this.value(c, r); return q(v === null ? '' : v instanceof CellError ? v.code : String(v)); }).join(',')).join('\r\n'); }
  functions() { return [...new Set(Object.values(this.cells).filter(v => typeof v === 'string' && v[0] === '=').flatMap(v => [...v.toUpperCase().matchAll(/([A-Z]+)\(/g)].map(m => m[1])))]; }
}
// When a row is sorted, only references to its own row should follow it
const moveRow = (raw, from, to) => raw.replace(/"(?:[^"]|"")*"|(\$?[A-Za-z]{1,2})(\$?)(\d+)(?![\w(:])/g, (m, c, abs, r) => c && !abs && +r === from + 1 ? c + (to + 1) : m);
export { colName, key, parseKey, shift };
