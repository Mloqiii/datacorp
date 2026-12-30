import test from 'node:test'; import assert from 'node:assert/strict'; import initSqlJs from 'sql.js';
import { CHALLENGES, DAYS, PROJECTS, RANKS, TASKS, badges, begin, buy, closeDay, dayDone, level, newPractice, nextDay, nextJob, reputation, stopRun, upgrade, tidy, newDay, askHint, openBook, review, send, supports } from '../src/game.js'; import { seedSql, tables } from '../src/data.js'; import { run } from '../src/engine/sql.js';
import { parseKey } from '../src/engine/sheet.js';
const SQL = await initSqlJs(), db = new SQL.Database(); db.run(seedSql());
function sheetWork(s, t) { if (!t.sheet) return sqlWork(t); const b = openBook(s, t.sheet.file); b.change(() => { for (const [k, v] of Object.entries(t.sheet.cells)) b.put(...parseKey(k), v); if (t.sheet.fill) b.fill(t.sheet.fill); }); return { kind: 'sheet', name: t.sheet.file, sheet: b.save(), book: b }; }
const sqlWork = t => ({ kind: 'sql', name: 'Database query', sql: t.sql, ...run(db, t.sql) });
const give = id => Object.fromEntries(Object.entries(TASKS[id].want).map(([k, v]) => [k, String(v)]));
const play = (s, make = (id, n) => sheetWork(s, TASKS[id])) => { for (let n = 0; !dayDone(s); n++) { assert.ok(n < 8); const id = Object.keys(s.tasks).filter(i => !s.tasks[i].done).sort((a, b) => s.tasks[a].due - s.tasks[b].due)[0]; assert.ok(send(s, id, give(id), make(id, n)).ok, id); assert.equal(s.tasks[id].late, false, id + ' can be on time'); } };
test('three months: every day can be finished, pay arrives, and good work leads to the top job', () => {
  const s = newDay('Test'), jobs = [];
  for (let d = 0; d < DAYS.length; d++) { play(s, (id, n) => n % 2 && TASKS[id].sql ? sqlWork(TASKS[id]) : sheetWork(s, TASKS[id])); const r = closeDay(s); if (r.job) jobs.push([d, r.job]); assert.equal(closeDay(s).job, null, 'only one job at a time'); assert.equal(s.reviews.length, d + 1); assert.equal(nextDay(s), d < DAYS.length - 1); }
  assert.deepEqual(jobs, [[4, 'Junior Analyst'], [8, 'Data Analyst'], [12, 'Senior Data Analyst']]); assert.equal(nextJob(s), null); assert.equal(s.mail.filter(m => m.id.startsWith('pay-')).length, 3); assert.equal(new Set(s.mail.map(m => m.id)).size, s.mail.length); assert.ok(Object.values(reputation(s)).every(v => v > 50 && v <= 100)); for (const b of ['Senior', 'Three months']) assert.ok(badges(s).includes(b));
  const had = s.money; assert.ok(buy(s, 'plant')); assert.equal(buy(s, 'plant'), false); assert.equal(s.money, had - 60); assert.deepEqual(JSON.parse(JSON.stringify(s)), s); assert.ok(JSON.stringify(s).length < 6e5);
});
test('a new job needs more than XP, and everyday tasks follow how you are doing', () => {
  const s = newDay('Test'); s.xp = 1e6; for (let d = 0; d < 5; d++) { play(s, () => null); assert.equal(closeDay(s).job, null); if (d < 4) nextDay(s); } assert.ok(nextJob(s).needs.some(n => !n[1])); assert.equal(level(s), 3);
  for (const t of Object.values(s.tasks)) { t.score.accuracy = 60; t.score.independence = 70; } assert.equal(level(s), 1); nextDay(s); assert.ok(s.extra[5].every(id => TASKS[id].pool === 1));
});
test('a save from the finished first week keeps its work and can go on', () => {
  const s = newDay('Test'); for (let d = 0; d < 5; d++) { play(s); closeDay(s); if (d < 4) nextDay(s); } const old = JSON.parse(JSON.stringify(s)); for (const k of ['rank', 'money', 'spent', 'extra', 'history', 'reviews', 'desk']) delete old[k];
  const n = upgrade(old); assert.equal(n.rank, 1); assert.equal(n.history.length, 2); assert.equal(Object.keys(n.tasks).length, 18); assert.ok(nextDay(n)); assert.ok(n.tasks.targets);
});
test('everyday and later tasks give a clue for the usual mistakes, never the number', () => {
  for (const [id, t] of Object.entries(TASKS)) if (t.traps || t.wrong) { for (const [k, v] of t.traps ?? []) assert.ok(t.check({ ...t.want, [k]: v }), id + k); for (const f of t.fields) { const why = t.check({ ...t.want, [f.key]: f.type === 'number' ? -987654 : 'zzz' }); assert.ok(why?.length > 15, id + f.key); for (const v of Object.values(t.want)) if (typeof v === 'number' && v > 31) assert.ok(!why.replace(/,/g, '').match(RegExp('\\b' + v + '\\b')), id); } }
});
