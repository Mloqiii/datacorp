import { TABLE_DAY, TYPES } from '../data.js';
import { query, reset } from '../engine/db.js';
import { button, h, icon } from './dom.js';
const explain = e => /no such column: (.+)/.test(e) ? `There is no column called ${/no such column: (.+)/.exec(e)[1]}. The list on the left shows every column. Text needs 'single quotes'.` : /no such table: (.+)/.test(e) ? `There is no table called ${/no such table: (.+)/.exec(e)[1]}. The list on the left shows every table.` : /syntax error/.test(e) ? `${e[0].toUpperCase() + e.slice(1)}. The mistake is at that word or just before it.` : /ambiguous column name: (.+)/.test(e) ? `More than one table has ${/name: (.+)/.exec(e)[1]}. Write the table name first, such as orders.${/name: (.+)/.exec(e)[1]}.` : /misuse of aggregate/.test(e) ? 'SUM and COUNT cannot be used inside WHERE. Use HAVING after GROUP BY.' : e[0].toUpperCase() + e.slice(1) + '.';
export function dbApp({ text, onText, onRun, onExport, toast, day }) {
  let last = null;
  const area = h('textarea', { cls: 'code', 'aria-label': 'SQL query', spellcheck: 'false', value: text, placeholder: 'Write a query here, for example:\nSELECT * FROM products;', oninput: () => onText(area.value), onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } } });
  const out = h('div', { cls: 'result', tabindex: '0', 'aria-label': 'Query result', 'aria-live': 'polite' }, h('p', { cls: 'empty' }, 'Your result will appear here. Open a table on the left to see what is inside it.'));
  const info = h('output', { cls: 'stat' }), run = button('Run', () => go(), { ic: 'play', cls: 'main', title: 'Run the query (Ctrl+Enter)' }), exp = button('Open in Spreadsheet', () => onExport(last), { ic: 'sheet', disabled: true });
  async function go(sql = (area.selectionStart !== area.selectionEnd ? area.value.slice(area.selectionStart, area.selectionEnd) : area.value).trim(), look = false) {
    if (!sql) return toast('Write a query first.'); run.disabled = true; info.value = 'Running...'; const r = await query(sql); run.disabled = false; info.value = '';
    if (r.error) { out.replaceChildren(h('p', { cls: 'bad', role: 'alert' }, explain(r.error))); exp.disabled = true; return; }
    if (!r.cols.length) { out.replaceChildren(h('p', { cls: 'empty' }, `Done. ${r.changed} row${r.changed === 1 ? '' : 's'} changed. "Reset data" brings the original data back.`)); exp.disabled = true; return; }
    last = { sql, ...r }; exp.disabled = false; info.value = `${r.rows.length} row${r.rows.length === 1 ? '' : 's'}${r.rows.length > 300 ? ', showing the first 300' : ''}`;
    out.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, r.cols.map(c => h('th', {}, c)))), h('tbody', {}, r.rows.slice(0, 300).map(row => h('tr', {}, row.map(v => h('td', { cls: typeof v === 'number' ? 'n' : v === null ? 'null' : '' }, v === null ? 'NULL' : typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v)))))))); out.scrollTop = 0;
    if (!look) onRun(last);
  }
  const tables = Object.entries(TYPES).filter(([t]) => (TABLE_DAY[t] ?? 0) <= day).map(([t, cols]) => h('details', { open: t === 'orders' }, h('summary', {}, icon('table'), t), h('ul', {}, cols.split(', ').map(c => { const [n, type] = c.split(' '), to = /REFERENCES (\w+)/.exec(c)?.[1]; return h('li', {}, h('span', {}, n), h('small', {}, to ? `links to ${to}` : type === 'TEXT' ? 'text' : 'number')); })), button('Look inside', () => go(`SELECT * FROM ${t} LIMIT 20`, true))));
  const el = h('div', { cls: 'db' }, h('aside', {}, h('h3', {}, 'Tables'), tables), h('div', { cls: 'dbmain' }, h('div', { cls: 'tools' }, run, exp, button('Reset data', () => { reset(); toast('The database is back to its original data.'); }, { ic: 'reset' })), area, out, info));
  return { el, focus: () => area.focus({ preventScroll: true }) };
}
