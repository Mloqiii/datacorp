// A small spreadsheet calculator: reads a formula, works it out, and gives Excel's own error codes.
export class CellError { constructor(code) { this.code = code; } toString() { return this.code; } }
const err = c => new CellError(c), isErr = v => v instanceof CellError;
export const colName = c => { let s = ''; for (c++; c > 0; c = (c - 1) / 26 | 0) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s; };
export const colIndex = s => [...s.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt() - 64, 0) - 1;
export const key = (c, r) => colName(c) + (r + 1);
export const parseKey = k => { const m = /^([A-Z]+)(\d+)$/.exec(k); return [colIndex(m[1]), +m[2] - 1]; };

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

const num = v => { if (isErr(v)) throw v; if (v === null || v === '') return 0; if (typeof v === 'boolean') return +v; if (typeof v === 'number') return v; const n = Number(v); if (Number.isNaN(n)) { const d = dateOf(v); if (d === null) throw err('#VALUE!'); return d; } return n; };
// Dates become day numbers, counted as Excel does. Slashes are day/month/year, as in Malaysia
const MONTH = 'janfebmaraprmayjunjulaugsepoctnovdec';
function dateOf(v) { const s = String(v).trim(); let m, y, mo, d; if (m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)) [, y, mo, d] = m; else if (m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)) [, d, mo, y] = m; else if (m = /^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{4})$/i.exec(s)) { [, d, , y] = m; const i = MONTH.indexOf(m[2].toLowerCase()); if (i % 3) return null; mo = i / 3 + 1; } else return null; const t = new Date(Date.UTC(+y, mo - 1, +d)); return t.getUTCMonth() === mo - 1 && t.getUTCDate() === +d ? t / 864e5 + 25569 : null; }
const text = v => { if (isErr(v)) throw v; return v === null ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v); };
const truth = v => { if (isErr(v)) throw v; return typeof v === 'string' ? (/^true$/i.test(v) || (/^false$/i.test(v) ? false : num(v) !== 0)) : !!v; };
function compare(a, b) { if (a === null) a = typeof b === 'string' ? '' : 0; if (b === null) b = typeof a === 'string' ? '' : 0; const rank = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2; if (rank(a) !== rank(b)) return rank(a) - rank(b); if (typeof a === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); } return a < b ? -1 : a > b ? 1 : 0; }
// "Cancelled", "<>Cancelled", ">=100" and "Sel*", as in COUNTIF and SUMIF
function matcher(want) {
  const m = typeof want === 'string' ? /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(want) : [0, '=', want], op = m[1] || '=';
  let v = m[2]; if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(+v)) v = +v;
  const low = typeof v === 'string' ? v.toLowerCase() : v, wild = typeof v === 'string' && /[*?]/.test(v) && RegExp('^' + v.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
  return x => { if (isErr(x)) return false; const same = wild ? typeof x === 'string' && wild.test(x) : v === '' ? x === null || x === '' : typeof x === typeof v && (x === v || typeof x === 'string' && x.length === v.length && x.toLowerCase() === low); if (op === '=') return same; if (op === '<>') return !same; if (typeof x !== typeof v) return false; const c = compare(x, v); return op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0; };
}

export function evaluate(tree, home) {
  const on = n => { if (!n.s) return home; const x = home.other?.(n.s); if (!x) throw err('#REF!'); return x; };
  // shortcut: whole-column ranges stop at the last used row, so COUNTBLANK(A:A) is smaller than in Excel
  const list = n => { if (n.t !== 'range') return [run(n)]; const sheet = on(n), id = `:${n.c1},${n.r1},${n.c2},${n.r2}`, kept = sheet.memo?.get(id); if (kept) return kept; const out = [], end = Math.min(n.r2, sheet.rows - 1); for (let r = n.r1; r <= end; r++) for (let c = n.c1; c <= n.c2; c++) out.push(sheet.value(c, r)); if (!out.some(isErr)) sheet.memo?.set(id, out); return out; };
  const numbers = args => args.flatMap(a => { const v = list(a); v.forEach(x => { if (isErr(x)) throw x; }); return a.t === 'range' || a.t === 'ref' ? v.filter(x => typeof x === 'number') : v.map(num); });
  const matches = pairs => { const first = list(pairs[0]); let ok = first.map(() => true); for (let i = 0; i < pairs.length; i += 2) { const v = list(pairs[i]), f = matcher(run(pairs[i + 1])); if (v.length !== first.length) throw err('#VALUE!'); ok = ok.map((o, j) => o && f(v[j])); } return ok; };
  const strict = (range, ok) => { if (list(range).length !== ok.length) throw err('#VALUE!'); return pick(range, ok); };
  const pick = (range, ok) => list(range).filter((v, i) => ok[i] && typeof v === 'number');
  const add = a => Math.round(a.reduce((s, x) => s + x, 0) * 1e9) / 1e9, mean = a => { if (!a.length) throw err('#DIV/0!'); return add(a) / a.length; };
  const same = (a, b) => typeof a === typeof b && compare(a, b) === 0;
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
  F.CONCATENATE = F.CONCAT; F.AVG = undefined;
  function run(n) {
    switch (n.t) {
      case 'num': case 'str': case 'bool': return n.v;
      case 'blank': return null;
      case 'ref': return on(n).value(n.c, n.r);
      case 'range': if (n.c1 === n.c2 && n.r1 === n.r2) return on(n).value(n.c1, n.r1); throw err('#VALUE!');
      case 'neg': return n.sign * num(run(n.a));
      case 'pct': return num(run(n.a)) / 100;
      case 'call': { const f = Object.hasOwn(F, n.f) && F[n.f]; if (!f) throw err('#NAME?'); return f(n.args); }
      case 'op': {
        const a = run(n.a), b = run(n.b); if (isErr(a)) throw a; if (isErr(b)) throw b;
        if (n.op === '&') return text(a) + text(b);
        if (n.op in { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1 }) { const c = compare(a, b); return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[n.op]; }
        const x = num(a), y = num(b); if (n.op === '/' && !y) throw err('#DIV/0!');
        const v = n.op === '+' ? x + y : n.op === '-' ? x - y : n.op === '*' ? x * y : n.op === '/' ? x / y : x ** y;
        return Number.isFinite(v) ? Math.round(v * 1e10) / 1e10 || 0 : err('#NUM!');
      }
    }
  }
  try { return run(tree); } catch (e) { if (isErr(e)) return e; throw e; }
}

// Moves the cell names in a formula when it is copied or filled. Parts with $ stay put.
export const shift = (raw, dc, dr) => typeof raw !== 'string' || raw[0] !== '=' ? raw : raw.replace(/"(?:[^"]|"")*"|(\$?)([A-Za-z]{1,2})(\$?)(\d+)(?![\w(])|(?<![\w$])(\$?)([A-Za-z]{1,2}):(\$?)([A-Za-z]{1,2})(?![\w(])/g, (m, ca, c, ra, r, a1, c1, a2, c2) => {
  if (c !== undefined) { const nc = ca ? colIndex(c) : colIndex(c) + dc, nr = ra ? +r : +r + dr; return nc < 0 || nr < 1 ? '#REF!' : ca + colName(nc) + ra + nr; }
  if (c1 !== undefined) { const x = a1 ? colIndex(c1) : colIndex(c1) + dc, y = a2 ? colIndex(c2) : colIndex(c2) + dc; return x < 0 || y < 0 ? '#REF!' : `${a1}${colName(x)}:${a2}${colName(y)}`; }
  return m;
});
