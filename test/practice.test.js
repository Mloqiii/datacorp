import test from 'node:test'; import assert from 'node:assert/strict'; import initSqlJs from 'sql.js';
import { CHALLENGES, DAYS, PROJECTS, RANKS, TASKS, badges, begin, buy, closeDay, dayDone, level, newPractice, nextDay, nextJob, reputation, stopRun, upgrade, tidy, newDay, askHint, openBook, review, send, supports } from '../src/game.js'; import { seedSql, tables } from '../src/data.js'; import { run } from '../src/engine/sql.js';
import { parseKey } from '../src/engine/sheet.js';
const SQL = await initSqlJs(), db = new SQL.Database(); db.run(seedSql());
function sheetWork(s, t) { if (!t.sheet) return sqlWork(t); const b = openBook(s, t.sheet.file); b.change(() => { for (const [k, v] of Object.entries(t.sheet.cells)) b.put(...parseKey(k), v); if (t.sheet.fill) b.fill(t.sheet.fill); }); return { kind: 'sheet', name: t.sheet.file, sheet: b.save(), book: b }; }
const sqlWork = t => ({ kind: 'sql', name: 'Database query', sql: t.sql, ...run(db, t.sql) });
const give = id => Object.fromEntries(Object.entries(TASKS[id].want).map(([k, v]) => [k, String(v)]));
test('the practice desk: one question, a timed challenge and a project', () => {
  const s = newPractice('Test'), done = () => { const id = Object.keys(s.tasks).find(i => !s.tasks[i].done); assert.ok(send(s, id, give(id), sheetWork(s, TASKS[id])).ok); };
  assert.equal(TASKS[begin(s, 'free', 2)].pool, 2); done(); assert.equal(s.run, null); begin(s, 'challenge', 1); assert.equal(s.run.ids.length, CHALLENGES[1].count); done(); done(); assert.ok(s.best[1] >= 0); assert.match(s.mail[0].subject, /passed/);
  begin(s, 'challenge', 0, Date.now() - 1e7); done(); assert.equal(s.best[0], undefined); assert.match(s.mail[0].subject, /ran out/);
  for (const [k, p] of Object.entries(PROJECTS)) { begin(s, 'project', k); p.parts.forEach(done); assert.equal(s.built[k], p.parts.length); } begin(s, 'free', 1); stopRun(s); assert.ok(Object.values(s.tasks).every(t => t.done)); assert.equal(s.money, 0); assert.equal(s.rank, 0);
});
