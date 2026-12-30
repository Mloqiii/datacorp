import test from 'node:test'; import assert from 'node:assert/strict'; import initSqlJs from 'sql.js';
import { TASKS, newDay, askHint, openBook, review, send, supports } from '../src/game.js'; import { seedSql, tables } from '../src/data.js'; import { run } from '../src/engine/sql.js';
import { parseKey } from '../src/engine/sheet.js';
const SQL = await initSqlJs(), db = new SQL.Database(); db.run(seedSql());
function sheetWork(s, t) { const b = openBook(s, t.sheet.file); b.change(() => { for (const [k, v] of Object.entries(t.sheet.cells)) b.put(...parseKey(k), v); if (t.sheet.fill) b.fill(t.sheet.fill); }); return { kind: 'sheet', name: t.sheet.file, sheet: b.save(), book: b }; }
const sqlWork = t => ({ kind: 'sql', name: 'Database query', sql: t.sql, ...run(db, t.sql) });
test('every task can be solved in the spreadsheet and in the database, with the same answer', () => {
  const s = newDay('Test');
  for (const [id, t] of Object.entries(TASKS)) {
    const seen = new Set(), w = sheetWork(s, t), q = sqlWork(t); for (const k in w.book.cells) seen.add(w.book.value(...parseKey(k)));
    for (const v of Object.values(t.want)) { assert.ok([...seen].some(x => x === v || Math.abs(x - v) < 0.006), `${id} sheet ${v}`); assert.ok(q.rows.flat().some(x => x === v || Math.abs(x - v) < 0.006), `${id} sql ${v}`); }
    assert.equal(t.check(t.want), undefined); assert.ok(supports(w, t.want) && supports(q, t.want)); assert.equal(t.hints.length, 3);
  }
  assert.equal(TASKS.states.want.top, 'Johor'); assert.notEqual(TASKS.states.want.busiest, 'Johor');
});
test('typical mistakes get a clue that never gives the number away', () => {
  const wrong = { weekend: [{ total: 19449, orders: 42 }, { total: 5, orders: 40 }, { total: TASKS.weekend.want.total, orders: 3 }], stock: [{ products: 13, units: 1086 }, { products: 8, units: 1 }, { products: 32, units: 0 }], stuck: [{ orders: 44, oldest: 50198, value: 1 }, { orders: 7, oldest: 50335, value: 928.7 }, { orders: 7, oldest: 50198, value: 1 }], states: [{ top: 'Selangor', sales: 1, busiest: 'Selangor' }, { top: 'Johor', sales: 47061.4, busiest: 'Selangor' }, { top: 'Johor', sales: TASKS.states.want.sales, busiest: 'Johor' }] };
  for (const [id, list] of Object.entries(wrong)) for (const a of list) { const why = TASKS[id].check(a); assert.ok(why?.length > 20, id); for (const v of Object.values(TASKS[id].want)) if (typeof v === 'number') assert.ok(!why.replace(/,/g, '').match(RegExp(`\\b${v}\\b`)), id); }
});
test('a full day: tasks arrive in turn, mistakes can be fixed, and the review adds up', () => {
  const s = newDay('Test'); assert.deepEqual(Object.keys(s.tasks), ['weekend']); assert.deepEqual(send(s, 'weekend', { total: '' }), { missing: 'Weekend sales (RM)' }); assert.equal(s.tasks.weekend.tries, 0);
  assert.equal(send(s, 'weekend', { total: 'RM 19,449', orders: '42' }).ok, false); assert.ok(askHint(s, 'weekend'));
  const give = id => Object.fromEntries(Object.entries(TASKS[id].want).map(([k, v]) => [k, String(v)]));
  assert.ok(send(s, 'weekend', give('weekend'), sheetWork(s, TASKS.weekend)).ok); assert.deepEqual(Object.keys(s.tasks), ['weekend', 'stock', 'stuck']); assert.equal(send(s, 'weekend', give('weekend')), null);
  send(s, 'stuck', give('stuck'), sqlWork(TASKS.stuck)); assert.ok(s.tasks.states); assert.equal(s.tasks.states.due, s.clock + 90);
  send(s, 'states', give('states'), sqlWork(TASKS.states)); send(s, 'stock', give('stock')); assert.equal(s.mail[0].id, 'home');
  const r = review(s); assert.ok(r.overall > 80 && r.overall < 100); assert.equal(s.tasks.stock.score.method, 60); assert.ok(s.proven['Connecting tables (JOIN)'] && s.proven['Totals with a condition']); assert.ok(s.clock < 17 * 60);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, 'can be saved');
});
test('working must show where the number came from', () => {
  const want = TASKS.states.want, cells = { A2: 'Johor', B2: want.sales }; assert.equal(supports({ kind: 'sheet', sheet: { cells } }, want), false, 'typed in'); assert.ok(supports({ kind: 'sheet', sheet: { cells }, sql: TASKS.states.sql }, want), 'from a query'); assert.equal(supports(null, want), false);
  assert.ok(supports({ kind: 'sheet', sheet: { cells: openBook(newDay('T'), 'december_orders.xlsx').cells, filters: { 4: ['Delivered', 'Shipped', 'Cancelled'] } } }, TASKS.stuck.want), 'filtered rows');
});
test('order totals and links between tables are correct', () => {
  const items = {}; for (const i of tables.order_items) items[i.order_id] = (items[i.order_id] ?? 0) + i.quantity * i.unit_price; for (const o of tables.orders) assert.ok(Math.abs(items[o.order_id] - o.total) < 0.006);
  assert.deepEqual(run(db, 'SELECT o.order_id FROM orders o LEFT JOIN customers c USING(customer_id) WHERE c.customer_id IS NULL').rows, []); assert.throws(() => run(db, 'SELECT * FROM orders, order_items'), /more than 5000/);
});
