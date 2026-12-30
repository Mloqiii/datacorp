import test from 'node:test'; import assert from 'node:assert/strict'; import initSqlJs from 'sql.js';
import { CHALLENGES, DAYS, PROJECTS, RANKS, TASKS, badges, begin, buy, closeDay, dayDone, level, newPractice, nextDay, nextJob, reputation, stopRun, upgrade, tidy, newDay, askHint, openBook, review, send, supports } from '../src/game.js'; import { seedSql, tables } from '../src/data.js'; import { run } from '../src/engine/sql.js';
import { parseKey } from '../src/engine/sheet.js';
const SQL = await initSqlJs(), db = new SQL.Database(); db.run(seedSql());
function sheetWork(s, t) { if (!t.sheet) return sqlWork(t); const b = openBook(s, t.sheet.file); b.change(() => { for (const [k, v] of Object.entries(t.sheet.cells)) b.put(...parseKey(k), v); if (t.sheet.fill) b.fill(t.sheet.fill); }); return { kind: 'sheet', name: t.sheet.file, sheet: b.save(), book: b }; }
const sqlWork = t => ({ kind: 'sql', name: 'Database query', sql: t.sql, ...run(db, t.sql) });
test('every task can be solved in the spreadsheet and in the database, with the same answer', () => {
  const s = newDay('Test');
  for (const [id, t] of Object.entries(TASKS)) {
    const seen = new Set(), w = sheetWork(s, t), q = t.sql && sqlWork(t); for (const k in w.book?.cells) seen.add(w.book.value(...parseKey(k)));
    for (const [k, v] of Object.entries(t.want)) { if (k === 'cell' || t.proof || k === 'next' || ['report', 'quarter', 'january', 'february', 'overdue'].includes(id) && typeof v === 'string') continue; const gap = t.loose?.[k] ?? 0.006, ok = x => x === v || typeof x === 'number' && Math.abs(x - v) < gap; assert.ok([...seen].some(ok), `${id} sheet ${v}`); if (q) assert.ok(q.rows.flat().some(ok), `${id} sql ${v}`); }
    if (q && typeof Object.values(t.want).find(v => typeof v === 'string' && v !== 'E2') === 'string' && !t.proof && !['report', 'states', 'january', 'quarter'].includes(id)) assert.equal(q.rows[0].find(x => typeof x === 'string'), Object.values(t.want).find(v => typeof v === 'string'), id);
    assert.equal(t.check(t.want), undefined); assert.ok(t.proof ? t.proof(q) : supports(w, t.want) && (!q || supports(q, t.want) && tidy(q, t.want)), id); assert.equal(t.hints.length, 3);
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
const give = id => Object.fromEntries(Object.entries(TASKS[id].want).map(([k, v]) => [k, String(v)]));
test('a whole week, from an old save, ends with a review and badges', () => {
  const s = newDay('Test'); delete s.day; s.mail.forEach(m => delete m.thread[0].day); upgrade(s); assert.equal(s.day, 0);
  for (let d = 0; d < 5; d++) {
    assert.equal(nextDay(s), false, 'not before the day is finished'); assert.ok(!dayDone(s));
    for (let n = 0; !dayDone(s); n++) { assert.ok(n < 6); const id = Object.keys(s.tasks).filter(i => !s.tasks[i].done).sort((a, b) => s.tasks[a].due - s.tasks[b].due)[0], t = TASKS[id]; assert.ok(send(s, id, give(id), n % 2 && t.sql ? sqlWork(t) : sheetWork(s, t)).ok, id); assert.equal(s.tasks[id].late, false, id + ' can be on time'); }
    assert.ok(s.mail[0].id.startsWith('home')); assert.equal(new Set(s.mail.map(m => m.id)).size, s.mail.length); const r = closeDay(s); assert.ok(r.overall > 90); assert.equal(r.job, d === 4 ? 'Junior Analyst' : null); if (d < 4) assert.ok(nextDay(s));
  }
  assert.equal(Object.keys(s.tasks).length, 18); for (const b of ['Careful', 'On my own', 'On time', 'Two tools', 'Data cleaner', 'Sharp eye', 'First week']) assert.ok(badges(s).includes(b), b); assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});
test('clues in the rest of the week catch the usual mistakes without giving the number', () => {
  const W = Object.fromEntries(Object.entries(TASKS).map(([k, t]) => [k, t.want])), mix = (id, x) => ({ ...W[id], ...x });
  const cases = { newcust: [[{ joined: 160 }, /every customer/], [{ state: 'Selangor' }, /only the ones/]], bestseller: [[{ product: 'Pillow', units: 32 }, /number of units/], [{ units: 71 }, /cancelled/]], bigorders: [[{ big: 59 }, /cancelled/], [{ big: 56 }, /exactly/]], topcust: [[{ spent: 9771.2 }, /same name/]], signups: [[{ people: 73 }, /every row/], [{ people: 67, repeats: 6 }, /space/]], arrivals: [[{ deliveries: 4, boxes: 1 }, /others look like/], [{ deliveries: 20 }, /too many/]], complaints: [[{ state: 'Selangor', complaints: 11 }, /same way/], [{ complaints: 6 }, /every way/]], paycheck: [[{ missing: 5 }, /separate/], [{ short: 50370 }, /amount paid/]], couriers: [[{ days: 4.12 }, /on the way/]], category: [[{ share: 0.46 }, /fraction/]], never: [[{ customers: 18 }, /January/], [{ customers: 146 }, /did order/]], twice: [[{ orders: 12 }, /both payments/], [{ refund: 4142.8 }, /second one/]], draft: [[{ total: 114241.6 }, /already in the report/], [{ cell: 'E4' }, /looks fine/]], report: [[{ orders: 359 }, /every order/], [{ cancelled: 10.8 }, /out of all/], [{ next: 'Stop selling in Johor' }, /support/]] };
  assert.deepEqual(Object.keys(cases).sort(), Object.keys(TASKS).filter(k => TASKS[k].day && TASKS[k].day < 5).sort());
  for (const [id, list] of Object.entries(cases)) for (const [x, re] of list) { const why = TASKS[id].check(mix(id, x)); assert.match(why ?? '', re, id + JSON.stringify(x)); for (const v of Object.values(W[id])) if (typeof v === 'number' && v > 31) assert.ok(!why.replace(/,/g, '').match(RegExp('\\b' + v + '\\b')), id); }
  assert.equal(TASKS.couriers.check(mix('couriers', { days: 4.5 })), undefined, 'one decimal is enough');
  assert.equal(tidy({ kind: 'sql', sql: 'SELECT SUM(total) FROM orders' }, {}), false); assert.equal(tidy({ kind: 'sheet', sheet: { cells: { H2: '=5+5' } } }, { x: 10 }), false); assert.ok(tidy({ kind: 'sheet', sheet: { cells: { G2: 'Total', H2: '=5+5' } } }, { x: 10 }));
});

