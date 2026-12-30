// A small spreadsheet calculator: reads a formula, works it out, and gives Excel's own error codes.
export class CellError { constructor(code) { this.code = code; } toString() { return this.code; } }
const err = c => new CellError(c), isErr = v => v instanceof CellError;
export const colName = c => { let s = ''; for (c++; c > 0; c = (c - 1) / 26 | 0) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s; };
export const colIndex = s => [...s.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt() - 64, 0) - 1;
export const key = (c, r) => colName(c) + (r + 1);
export const parseKey = k => { const m = /^([A-Z]+)(\d+)$/.exec(k); return [colIndex(m[1]), +m[2] - 1]; };

// A result with more than one value, such as the list UNIQUE gives. It is read row by row
export class Arr { constructor(w, h, v) { this.w = w; this.h = h; this.v = v; } }
// Dates are day numbers, counted as Excel does. The game sets `clock.today` to its own day
export const dayNumber = iso => Date.parse(iso + 'T00:00:00Z') / 864e5 + 25569, isoDate = n => { const d = new Date((Math.floor(n) - 25569) * 864e5); return n >= 1 && d.getUTCFullYear() < 1e4 ? d.toISOString().slice(0, 10) : '#NUM!'; };
export const clock = { today: Math.floor(Date.now() / 864e5) + 25569 };

// The last group is the name of another sheet, as in Orders!A2
const TOKEN = /\s*(?:("(?:[^"]|"")*")|(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|(\$?[A-Za-z]{1,2}\$?\d+)(?![\w(])|(\$?[A-Za-z]{1,2}:\$?[A-Za-z]{1,2})(?![\w(])|([A-Za-z][\w.]*)|(<=|>=|<>|[-+*\/^&=<>%(),:]))/y, OTHER = /\s*(?:'([^']+)'|([A-Za-z_]\w*))!(?=\$?[A-Za-z])/y;
function lex(src) {
  const out = []; TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < src.length) {
    if (!src.slice(TOKEN.lastIndex).trim()) break;
    OTHER.lastIndex = TOKEN.lastIndex; const o = OTHER.exec(src); if (o) TOKEN.lastIndex = OTHER.lastIndex;
    const m = TOKEN.exec(src); if (!m) throw err('#ERROR!');
    if (o && !m[3] && !m[4]) throw err('#ERROR!');
    if (m[1] !== undefined) out.push({ t: 'str', v: m[1].slice(1, -1).replace(/""/g, '"') });
    else if (m[2] !== undefined) out.push({ t: 'num', v: +m[2] });
    else if (m[3]) { const p = /(\$?)([A-Z]+)(\$?)(\d+)/i.exec(m[3]); out.push({ t: 'ref', c: colIndex(p[2]), r: +p[4] - 1, s: o?.[1] ?? o?.[2] }); }
    else if (m[4]) { const [a, b] = m[4].replace(/\$/g, '').split(':').map(colIndex); out.push({ t: 'cols', a: Math.min(a, b), b: Math.max(a, b), s: o?.[1] ?? o?.[2] }); }
    else if (m[5]) out.push({ t: 'name', v: m[5].toUpperCase() });
    else out.push({ t: m[6] });
  }
  return out;
}
const POWER = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };
export function parse(src) {
  const ts = lex(src); let i = 0;
  const need = t => { if (ts[i]?.t !== t) throw err('#ERROR!'); return ts[i++]; };
  const atom = () => {
    const k = ts[i++]; if (!k) throw err('#ERROR!');
    if (k.t === 'num' || k.t === 'str') return k;
    if (k.t === '-' || k.t === '+') return { t: 'neg', sign: k.t === '-' ? -1 : 1, a: expr(5) };
    if (k.t === '(') { const e = expr(0); need(')'); return e; }
    if (k.t === 'cols') return { t: 'range', c1: k.a, c2: k.b, r1: 0, r2: Infinity, s: k.s };
    if (k.t === 'ref') { if (ts[i]?.t !== ':') return k; i++; const b = need('ref'); return { t: 'range', c1: Math.min(k.c, b.c), c2: Math.max(k.c, b.c), r1: Math.min(k.r, b.r), r2: Math.max(k.r, b.r), s: k.s }; }
    if (k.t === 'name') {
      if (ts[i]?.t !== '(') { if (k.v === 'TRUE' || k.v === 'FALSE') return { t: 'bool', v: k.v === 'TRUE' }; throw err('#NAME?'); }
      i++; const args = [];
      if (ts[i]?.t !== ')') do { args.push(ts[i]?.t === ',' || ts[i]?.t === ')' ? { t: 'blank' } : expr(0)); } while (ts[i]?.t === ',' && ++i);
      need(')'); return { t: 'call', f: k.v, args };
    }
    throw err('#ERROR!');
  };
  const expr = min => { let a = atom(); for (;;) { const op = ts[i]?.t; if (op === '%') { i++; a = { t: 'pct', a }; continue; } const p = POWER[op]; if (!p || p <= min) return a; i++; a = { t: 'op', op, a, b: expr(p) }; } };
  const tree = expr(0); if (i < ts.length) throw err('#ERROR!'); return tree;
}

const num = v => { if (isErr(v)) throw v; if (v instanceof Arr) throw err('#VALUE!'); if (v === null || v === '') return 0; if (typeof v === 'boolean') return +v; if (typeof v === 'number') return v; const n = Number(v); if (Number.isNaN(n)) { const d = dateOf(v); if (d === null) throw err('#VALUE!'); return d; } return n; };
// Dates become day numbers, counted as Excel does. Slashes are day/month/year, as in Malaysia
const MONTH = 'janfebmaraprmayjunjulaugsepoctnovdec';
function dateOf(v) { const s = String(v).trim(); let m, y, mo, d; if (m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)) [, y, mo, d] = m; else if (m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)) [, d, mo, y] = m; else if (m = /^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{4})$/i.exec(s)) { [, d, , y] = m; const i = MONTH.indexOf(m[2].toLowerCase()); if (i % 3) return null; mo = i / 3 + 1; } else return null; const t = new Date(Date.UTC(+y, mo - 1, +d)); return t.getUTCMonth() === mo - 1 && t.getUTCDate() === +d ? t / 864e5 + 25569 : null; }
const text = v => { if (isErr(v)) throw v; if (v instanceof Arr) throw err('#VALUE!'); return v === null ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v); };
const truth = v => { if (isErr(v)) throw v; return typeof v === 'string' ? (/^true$/i.test(v) || (/^false$/i.test(v) ? false : num(v) !== 0)) : !!v; };
// The company's files hold dates as text, such as 2027-01-05. Next to a day number, that text counts as a date too
const isoText = v => typeof v === 'string' && v.length === 10 && v[4] === '-' && dateOf(v) !== null, dates = (a, b) => typeof a === 'number' && isoText(b) ? [a, dateOf(b)] : typeof b === 'number' && isoText(a) ? [dateOf(a), b] : [a, b];
function compare(a, b) { [a, b] = dates(a, b); if (a === null) a = typeof b === 'string' ? '' : 0; if (b === null) b = typeof a === 'string' ? '' : 0; const rank = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2; if (rank(a) !== rank(b)) return rank(a) - rank(b); if (typeof a === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); } return a < b ? -1 : a > b ? 1 : 0; }
// "Cancelled", "<>Cancelled", ">=100" and "Sel*", as in COUNTIF and SUMIF
function matcher(want) {
  const m = typeof want === 'string' ? /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(want) : [0, '=', want], op = m[1] || '=';
  let v = m[2]; if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(+v)) v = +v;
  const low = typeof v === 'string' ? v.toLowerCase() : v, wild = typeof v === 'string' && /[*?]/.test(v) && RegExp('^' + v.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
  return x => { if (isErr(x)) return false; if (typeof v === 'number') [x] = dates(x, v); const same = wild ? typeof x === 'string' && wild.test(x) : v === '' ? x === null || x === '' : typeof x === typeof v && (x === v || typeof x === 'string' && x.length === v.length && x.toLowerCase() === low); if (op === '=') return same; if (op === '<>') return !same; if (typeof x !== typeof v) return false; const c = compare(x, v); return op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0; };
}

export function evaluate(tree, home) {
  const on = n => { if (!n.s) return home; const x = home.other?.(n.s); if (!x) throw err('#REF!'); return x; };
  // shortcut: whole-column ranges stop at the last used row, so COUNTBLANK(A:A) is smaller than in Excel
  const list = n => { if (!n) throw err('#ERROR!'); if (n.t === 'op' || n.t === 'call' && EACH.test(n.f)) return grid(n).v; if (n.t !== 'range') { const x = run(n); return x instanceof Arr ? x.v : [x]; } const sheet = on(n), end = Math.min(n.r2, sheet.rows - 1), id = `:${n.c1},${n.r1},${n.c2},${end}`, kept = sheet.memo?.get(id); if (kept) return kept; const out = []; for (let r = n.r1; r <= end; r++) for (let c = n.c1; c <= n.c2; c++) out.push(sheet.value(c, r)); if (!out.some(isErr)) sheet.memo?.set(id, out); return out; };
  const numbers = args => args.flatMap(a => { const v = list(a); v.forEach(x => { if (isErr(x)) throw x; }); return a.t === 'range' || a.t === 'ref' || v.length !== 1 ? v.filter(x => typeof x === 'number') : v.map(num); });
  const matches = pairs => { const first = list(pairs[0]); let ok = first.map(() => true); for (let i = 0; i < pairs.length; i += 2) { const v = list(pairs[i]), f = matcher(run(pairs[i + 1])); if (v.length !== first.length) throw err('#VALUE!'); ok = ok.map((o, j) => o && f(v[j])); } return ok; };
  const strict = (range, ok) => { if (list(range).length !== ok.length) throw err('#VALUE!'); return pick(range, ok); };
  const pick = (range, ok) => list(range).filter((v, i) => ok[i] && typeof v === 'number');
  const add = a => Math.round(a.reduce((s, x) => s + x, 0) * 1e9) / 1e9, mean = a => { if (!a.length) throw err('#DIV/0!'); return add(a) / a.length; };
  const same = (a, b) => { [a, b] = dates(a, b); return typeof a === typeof b && compare(a, b) === 0; };
  // Works on whole blocks of cells, so (B2:B9="Paid")*C2:C9 gives one answer for each row
  const zip = (f, ...g) => { const w = Math.max(...g.map(x => x.w)), h = g.some(x => !x.h) ? 0 : Math.max(...g.map(x => x.h)); if (g.some(x => x.w !== w && x.w !== 1 || x.h !== h && x.h !== 1)) throw err('#VALUE!'); return new Arr(w, h, Array.from({ length: w * h }, (_, i) => f(...g.map(x => x.v[(x.h === 1 ? 0 : i / w | 0) * x.w + (x.w === 1 ? 0 : i % w)])))); };
  const EACH = /^(YEAR|MONTH|DAY|WEEKDAY|EOMONTH|DATEVALUE|TEXT|LEN|TRIM|UPPER|LOWER|PROPER|LEFT|RIGHT|MID|SUBSTITUTE|FIND|SEARCH|VALUE|ABS|INT|MOD|ROUND|ROUNDUP|ROUNDDOWN)$/;
  const grid = n => {
    if (!n) throw err('#ERROR!');
    if (n.t === 'range') { const v = list(n), w = n.c2 - n.c1 + 1; return new Arr(w, v.length / w, v); }
    if (n.t === 'op') return zip((a, b) => work(n.op, a, b), grid(n.a), grid(n.b));
    if (n.t === 'neg') return zip(a => n.sign * num(a), grid(n.a));
    if (n.t === 'call' && EACH.test(n.f) && n.args.length) return zip((...v) => F[n.f](v.map(x => ({ t: 'num', v: x }))), ...n.args.map(grid));
    const x = run(n); return x instanceof Arr ? x : new Arr(1, 1, [x]);
  };
  const lines = g => Array.from({ length: g.h }, (_, r) => g.v.slice(r * g.w, (r + 1) * g.w)), block = (w, rows) => new Arr(w, rows.length, rows.flat());
  const round = (v, places, how) => { const n = num(v), p = 10 ** places; return Math.sign(n) * how(Math.abs(n) * p) / p || 0; }, day = v => { const n = Math.floor(num(v)); if (n < 1 || n > 2958465) throw err('#NUM!'); return new Date((n - 25569) * 864e5); };
  const opt = (a, i, other) => a[i] && a[i].t !== 'blank' ? run(a[i]) : other;
  const need = (a, lo, hi = lo) => { if (a.length < lo || a.length > hi) throw err('#N/A'); };
  const F = {
    SUM: a => add(numbers(a)), AVERAGE: a => mean(numbers(a)), MIN: a => Math.min(...numbers(a), ...(numbers(a).length ? [] : [0])), MAX: a => Math.max(...numbers(a), ...(numbers(a).length ? [] : [0])),
    COUNT: a => a.flatMap(list).filter(v => typeof v === 'number').length, COUNTA: a => a.flatMap(list).filter(v => v !== null).length, COUNTBLANK: a => a.flatMap(list).filter(v => v === null || v === '').length,
    MEDIAN: a => { const v = numbers(a).sort((x, y) => x - y), h = v.length >> 1; if (!v.length) throw err('#N/A'); return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; },
    COUNTIF: a => (need(a, 2), matches(a).filter(Boolean).length), COUNTIFS: a => (need(a, 2, 20), matches(a).filter(Boolean).length),
    SUMIF: a => (need(a, 2, 3), add(pick(a[2] ?? a[0], matches(a.slice(0, 2))))), AVERAGEIF: a => (need(a, 2, 3), mean(pick(a[2] ?? a[0], matches(a.slice(0, 2))))),
    SUMIFS: a => (need(a, 3, 21), add(strict(a[0], matches(a.slice(1))))), AVERAGEIFS: a => (need(a, 3, 21), mean(strict(a[0], matches(a.slice(1))))),
    IF: a => (need(a, 2, 3), truth(run(a[0])) ? run(a[1]) : a[2] ? run(a[2]) : false), IFERROR: a => { need(a, 2); try { const v = run(a[0]); return isErr(v) ? run(a[1]) : v; } catch (e) { if (isErr(e)) return run(a[1]); throw e; } },
    AND: a => a.flatMap(list).every(truth), OR: a => a.flatMap(list).some(truth), NOT: a => !truth(run(a[0])),
    ROUND: a => { need(a, 1, 2); const n = num(run(a[0])), p = 10 ** (a[1] ? num(run(a[1])) : 0); return Math.sign(n) * Math.round(Math.abs(n) * p + 1e-9) / p; }, ABS: a => Math.abs(num(run(a[0]))), INT: a => Math.floor(num(run(a[0]))), MOD: a => { const d = num(run(a[1])); if (!d) throw err('#DIV/0!'); const n = num(run(a[0])); return n - d * Math.floor(n / d); },
    LEN: a => text(run(a[0])).length, TRIM: a => text(run(a[0])).trim().replace(/ +/g, ' '), UPPER: a => text(run(a[0])).toUpperCase(), LOWER: a => text(run(a[0])).toLowerCase(), PROPER: a => text(run(a[0])).toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_, x, y) => x + y.toUpperCase()),
    LEFT: a => text(run(a[0])).slice(0, a[1] ? num(run(a[1])) : 1), RIGHT: a => { const n = a[1] ? num(run(a[1])) : 1; return n ? text(run(a[0])).slice(-n) : ''; }, MID: a => { need(a, 3); const s = num(run(a[1])) - 1; return text(run(a[0])).slice(s, s + num(run(a[2]))); }, CONCAT: a => a.flatMap(list).map(text).join(''),
    XLOOKUP: a => { need(a, 3, 4); const w = run(a[0]), i = list(a[1]).findIndex(v => same(v, w)); if (i < 0) { if (a[3]) return run(a[3]); throw err('#N/A'); } return list(a[2])[i] ?? 0; },
    VLOOKUP: a => { need(a, 3, 4); const w = run(a[0]), g = a[1], sheet = on(g), n = num(run(a[2])) - 1, exact = a[3] ? !truth(run(a[3])) : false; if (g.t !== 'range') throw err('#N/A'); if (n < 0 || g.c1 + n > g.c2) throw err('#REF!'); let hit = -1; for (let r = g.r1; r <= Math.min(g.r2, sheet.rows - 1); r++) { const v = sheet.value(g.c1, r); if (v === null) continue; if (exact ? same(v, w) : typeof v === typeof w && compare(v, w) <= 0) { hit = r; if (exact) break; } else if (!exact && typeof v === typeof w) break; } if (hit < 0) throw err('#N/A'); return sheet.value(g.c1 + n, hit) ?? 0; },
    MATCH: a => { const w = run(a[0]), i = list(a[1]).findIndex(v => same(v, w)); if (i < 0) throw err('#N/A'); return i + 1; }, INDEX: a => { const v = list(a[0]), i = num(run(a[1])) - 1; if (!(i in v)) throw err('#REF!'); return v[i] ?? 0; },
    SUBTOTAL: a => { need(a, 2); const g = a[1]; if (g.t !== 'range') throw err('#VALUE!'); const v = [], sheet = on(g); for (let r = g.r1; r <= Math.min(g.r2, sheet.rows - 1); r++) if (!sheet.hidden?.has(r)) for (let c = g.c1; c <= g.c2; c++) { const x = sheet.value(c, r); if (isErr(x)) throw x; if (typeof x === 'number') v.push(x); } const f = num(run(a[0])) % 100; return f === 9 ? add(v) : f === 1 ? mean(v) : f === 2 ? v.length : f === 4 ? Math.max(...v) : f === 5 ? Math.min(...v) : err('#VALUE!'); },
  };
  F.DATEVALUE = a => { need(a, 1); const v = run(a[0]); if (isErr(v)) throw v; const d = typeof v === 'string' ? dateOf(v) : null; if (d === null) throw err('#VALUE!'); return d; }; F.DAYS = a => { need(a, 2); return num(run(a[0])) - num(run(a[1])); }; F.VALUE = a => { need(a, 1); return num(run(a[0])); }; F.SUBSTITUTE = a => { need(a, 3); const o = text(run(a[1])); return o ? text(run(a[0])).split(o).join(text(run(a[2]))) : text(run(a[0])); };
  Object.assign(F, {
    TODAY: a => (need(a, 0), clock.today), DATE: a => { need(a, 3); const [y, m, d] = a.map(x => Math.floor(num(run(x)))); const n = Date.UTC(y, m - 1, d) / 864e5 + 25569; if (!(n >= 1 && n <= 2958465)) throw err('#NUM!'); return n; },
    YEAR: a => (need(a, 1), day(run(a[0])).getUTCFullYear()), MONTH: a => (need(a, 1), day(run(a[0])).getUTCMonth() + 1), DAY: a => (need(a, 1), day(run(a[0])).getUTCDate()),
    WEEKDAY: a => { need(a, 1, 2); const d = day(run(a[0])).getUTCDay(), t = num(opt(a, 1, 1)); if (![1, 2, 3].includes(t)) throw err('#NUM!'); return t === 1 ? d + 1 : (d + 6) % 7 + (t === 2 ? 1 : 0); },
    EOMONTH: a => { need(a, 2); const d = day(run(a[0])), n = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1 + Math.trunc(num(run(a[1]))), 0) / 864e5 + 25569; if (!(n >= 1 && n <= 2958465)) throw err('#NUM!'); return n; },
    NETWORKDAYS: a => { need(a, 2, 3); const x = Math.floor(num(run(a[0]))), y = Math.floor(num(run(a[1]))), off = new Set(a[2] ? list(a[2]).filter(v => v !== null && v !== '').map(num) : []); if (Math.abs(y - x) > 4e5) throw err('#NUM!'); let n = 0; for (let d = Math.min(x, y); d <= Math.max(x, y); d++) if (d % 7 > 1 && !off.has(d)) n++; return y < x ? -n : n; },
    UNIQUE: a => { need(a, 1); const g = grid(a[0]), seen = new Set(); return block(g.w, lines(g).filter(r => { const k = JSON.stringify(r.map(v => isErr(v) ? v.code : typeof v === 'string' ? v.toLowerCase() : v)); return !seen.has(k) && seen.add(k); })); },
    SORT: a => { need(a, 1, 3); const g = grid(a[0]), c = num(opt(a, 1, 1)) - 1, up = num(opt(a, 2, 1)); if (!(c in g.v) || c >= g.w || Math.abs(up) !== 1) throw err('#VALUE!'); const none = v => v === null || v === ''; g.v.forEach(v => { if (isErr(v)) throw v; }); return block(g.w, lines(g).sort((x, y) => none(x[c]) || none(y[c]) ? none(x[c]) - none(y[c]) : up * compare(x[c], y[c]))); },
    FILTER: a => { need(a, 2, 3); const g = grid(a[0]), keep = grid(a[1]); if (keep.w !== 1 || keep.h !== g.h) throw err('#VALUE!'); const r = lines(g).filter((_, i) => truth(keep.v[i])); if (r.length) return block(g.w, r); if (a[2]) return run(a[2]); throw err('#CALC!'); },
    SUMPRODUCT: a => { need(a, 1, 20); const g = a.map(grid); if (g.some(x => x.w !== g[0].w || x.h !== g[0].h)) throw err('#VALUE!'); g.forEach(x => x.v.forEach(v => { if (isErr(v)) throw v; })); return add(g[0].v.map((_, i) => g.reduce((p, x) => p * (typeof x.v[i] === 'number' ? x.v[i] : 0), 1))); },
    LARGE: a => nth(a, (x, y) => y - x), SMALL: a => nth(a, (x, y) => x - y), RANK: a => { need(a, 2, 3); const n = num(run(a[0])), v = numbers([a[1]]), up = num(opt(a, 2, 0)); if (!v.includes(n)) throw err('#N/A'); return v.filter(x => up ? x < n : x > n).length + 1; },
    ROUNDUP: a => (need(a, 1, 2), round(run(a[0]), num(opt(a, 1, 0)), x => Math.ceil(x - 1e-9))), ROUNDDOWN: a => (need(a, 1, 2), round(run(a[0]), num(opt(a, 1, 0)), x => Math.floor(x + 1e-9))),
    IFS: a => { if (!a.length || a.length % 2) throw err('#N/A'); for (let i = 0; i < a.length; i += 2) if (truth(run(a[i]))) return run(a[i + 1]); throw err('#N/A'); },
    MAXIFS: a => { need(a, 3, 21); const v = strict(a[0], matches(a.slice(1))); return v.length ? Math.max(...v) : 0; }, MINIFS: a => { need(a, 3, 21); const v = strict(a[0], matches(a.slice(1))); return v.length ? Math.min(...v) : 0; },
    FIND: a => seek(a, (t, w, i) => t.indexOf(w, i)), SEARCH: a => seek(a, (t, w, i) => { const m = RegExp(w.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*?').replace(/\?/g, '.'), 'is').exec(t.slice(i)); return m ? m.index + i : -1; }),
    TEXTJOIN: a => { need(a, 3, 250); const skip = truth(run(a[1])); return a.slice(2).flatMap(list).map(text).filter(t => !skip || t !== '').join(text(run(a[0]))); },
    TEXT: a => { need(a, 2); return format(run(a[0]), text(run(a[1]))); },
  });
  const nth = (a, order) => { need(a, 2); const v = numbers([a[0]]).sort(order), k = Math.ceil(num(run(a[1]))); if (!(k >= 1 && k <= v.length)) throw err('#NUM!'); return v[k - 1]; };
  const seek = (a, at) => { need(a, 2, 3); const from = num(opt(a, 2, 1)) - 1, t = text(run(a[1])); if (from < 0 || from > t.length) throw err('#VALUE!'); const i = at(t, text(run(a[0])), from); if (i < 0) throw err('#VALUE!'); return i + 1; };
  // The formats people use most: "0.00", "#,##0", "0%", "RM #,##0.00", "dd/mm/yyyy", "mmm yyyy"
  function format(v, f) {
    if (isErr(v)) throw v;
    if (/[#0]/.test(f)) {
      if (typeof v === 'string' && Number.isNaN(Number(v)) && !isoText(v)) return v;
      const m = /^((?:"[^"]*"|[^"#0.])*)([#0,]*)(?:\.([0#]*))?(%?)((?:"[^"]*"|[^"#0])*)$/.exec(f); if (!m) throw err('#VALUE!'); const [, before, whole, part = '', pct, after] = m, n = round(num(v) * (pct ? 100 : 1), part.length, x => Math.round(x + 1e-9)), bare = s => s.replace(/"/g, '');
      const s = Math.abs(n).toLocaleString('en-US', { useGrouping: whole.includes(','), minimumIntegerDigits: Math.max(1, whole.split('0').length - 1), minimumFractionDigits: part.split('0').length - 1, maximumFractionDigits: part.length }); return (n < 0 ? '-' : '') + bare(before) + s + pct + bare(after);
    }
    if (!/[dmy]/i.test(f.replace(/"[^"]*"/g, ''))) throw err('#VALUE!'); if (typeof v === 'string' && dateOf(v) === null) return v;
    const d = day(v), name = (o, long) => d.toLocaleDateString('en-GB', { timeZone: 'UTC', [o]: long ? 'long' : 'short' }).slice(0, long ? 20 : 3), two = n => String(n).padStart(2, '0'), date = d.getUTCDate(), mo = d.getUTCMonth() + 1, y = String(d.getUTCFullYear());
    return f.replace(/"([^"]*)"|d+|m+|y+/gi, (t, plain) => plain ?? (/^d/i.test(t) ? [date, two(date), name('weekday')][t.length - 1] ?? name('weekday', true) : /^m/i.test(t) ? [mo, two(mo), name('month')][t.length - 1] ?? name('month', true) : t.length < 3 ? y.slice(2) : y));
  }
  F.CONCATENATE = F.CONCAT; F.AVG = undefined;
  function work(op, a, b) {
    if (isErr(a)) throw a; if (isErr(b)) throw b; if (op === '&') return text(a) + text(b);
    if (op in { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1 }) { const c = compare(a, b); return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[op]; }
    const x = num(a), y = num(b); if (op === '/' && !y) throw err('#DIV/0!');
    const v = op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : op === '/' ? x / y : x ** y; return Number.isFinite(v) ? Math.round(v * 1e10) / 1e10 || 0 : err('#NUM!');
  }
  function run(n) {
    if (!n) throw err('#ERROR!'); // a part is missing, as in =NOT()
    switch (n.t) {
      case 'num': case 'str': case 'bool': return n.v;
      case 'blank': return null;
      case 'ref': return on(n).value(n.c, n.r);
      case 'range': if (n.c1 === n.c2 && n.r1 === n.r2) return on(n).value(n.c1, n.r1); throw err('#VALUE!');
      case 'neg': return n.sign * num(run(n.a));
      case 'pct': return num(run(n.a)) / 100;
      case 'call': { const f = Object.hasOwn(F, n.f) && F[n.f]; if (!f) throw err('#NAME?'); return f(n.args); }
      case 'op': return work(n.op, run(n.a), run(n.b));
    }
  }
  try { return run(tree); } catch (e) { if (isErr(e)) return e; throw e; }
}

// Excel shows TODAY() as a date, and TODAY()+7 too, but one date minus another is a number of days
export const isDate = (n, sheet) => n.t === 'call' ? ['TODAY', 'DATE', 'EOMONTH'].includes(n.f) : n.t === 'ref' ? !!(n.s ? sheet.other(n.s) : sheet)?.dated.has(key(n.c, n.r)) : n.t === 'op' && (n.op === '+' ? isDate(n.a, sheet) !== isDate(n.b, sheet) : n.op === '-' && isDate(n.a, sheet) && n.b.t === 'num');
// F4: A1, $A$1, A$1, $A1, and back. Works on the cell at the cursor, or on every cell that is selected
export function lock(src, from, to = from) {
  const hits = [...src.matchAll(/"(?:[^"]|"")*"|(?<![\w$])(?:\$?[A-Za-z]{1,2}:\$?[A-Za-z]{1,2}|(\$?)[A-Za-z]{1,2}(\$?)\d+)(?![\w(])/g)].filter(m => m[0][0] !== '"' && m.index <= to && m.index + m[0].length >= from); if (!hits.length) return null;
  const one = hits[0], next = one[0].includes(':') ? (one[0].includes('$') ? ['', ''] : ['$', '$']) : { '': ['$', '$'], '$$': ['', '$'], r: ['$', ''], c: ['', ''] }[one[1] && one[2] ? '$$' : one[2] ? 'r' : one[1] ? 'c' : ''], at = one.index; let out = src, end = 0;
  for (const m of hits.toReversed()) { const t = m[0].replace(/\$/g, '').replace(/([A-Za-z]+)(\d*)/g, (_, c, r) => next[0] + c + (r && next[1] + r)); out = out.slice(0, m.index) + t + out.slice(m.index + m[0].length); end += t.length - m[0].length; }
  return { text: out, at, end: hits.at(-1).index + hits.at(-1)[0].length + end };
}

// Moves the cell names in a formula when it is copied or filled. Parts with $ stay put.
export const shift = (raw, dc, dr) => typeof raw !== 'string' || raw[0] !== '=' ? raw : raw.replace(/"(?:[^"]|"")*"|(\$?)([A-Za-z]{1,2})(\$?)(\d+)(?![\w(])|(?<![\w$])(\$?)([A-Za-z]{1,2}):(\$?)([A-Za-z]{1,2})(?![\w(])/g, (m, ca, c, ra, r, a1, c1, a2, c2) => {
  if (c !== undefined) { const nc = ca ? colIndex(c) : colIndex(c) + dc, nr = ra ? +r : +r + dr; return nc < 0 || nr < 1 ? '#REF!' : ca + colName(nc) + ra + nr; }
  if (c1 !== undefined) { const x = a1 ? colIndex(c1) : colIndex(c1) + dc, y = a2 ? colIndex(c2) : colIndex(c2) + dc; return x < 0 || y < 0 ? '#REF!' : `${a1}${colName(x)}:${a2}${colName(y)}`; }
  return m;
});
