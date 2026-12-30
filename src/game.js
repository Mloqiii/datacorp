// The working day: who writes to you, what they need, how answers are checked and how work is judged.
import { tables, workbooks } from './data.js';
import { Sheet, fromRows, parseKey } from './engine/sheet.js';
import { DAYS, WEEK, cents, near, sum } from './week.js';

export const PEOPLE = Object.fromEntries(tables.employees.map(e => [e.employee_name.split(' ')[0].toLowerCase(), { name: e.employee_name, job: e.job_title }]));
export { DAYS };
const rm = n => 'RM ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const O = tables.orders, P = tables.products, sold = o => o.status !== 'Cancelled', state = Object.fromEntries(tables.customers.map(c => [c.customer_id, c.state]));
const weekend = O.filter(o => o.order_date >= '2027-01-02'), december = O.filter(o => o.order_date < '2027-01-01');
const low = P.filter(p => p.in_stock < p.min_stock), atOrLow = P.filter(p => p.in_stock <= p.min_stock);
const stuck = december.filter(o => o.status === 'Processing'), processing = O.filter(o => o.status === 'Processing');
const byState = (rows, f) => { const t = {}; for (const o of rows) t[state[o.customer_id]] = (t[state[o.customer_id]] ?? 0) + f(o); return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([s, v]) => [s, cents(v)]); };
const money = byState(december.filter(sold), o => o.total), count = byState(december.filter(sold), () => 1), moneyAll = byState(december, o => o.total);
export const STATES = [...new Set(Object.values(state))].sort();
const last = rows => rows.length + 1; // the final row of a sheet whose headings are in row 1

export const TASKS = {
  weekend: {
    title: 'Weekend sales', from: 'hannah', priority: 'Normal', due: 10 * 60 + 30, files: ['weekend_orders.xlsx'],
    body: ['Good morning, and welcome to the team.', 'Finance wants to know how much we sold over the weekend, 2 and 3 January. Please leave out anything the customer cancelled, because we never received that money.', 'The orders are attached. I need the total and the number of orders behind it.'],
    fields: [{ key: 'total', label: 'Weekend sales (RM)', type: 'number' }, { key: 'orders', label: 'Number of orders', type: 'number' }],
    want: { total: sum(weekend.filter(sold), o => o.total), orders: weekend.filter(sold).length },
    check(a) {
      if (near(a.total, sum(weekend, o => o.total)) || a.orders === weekend.length) return 'This looks higher than I expected. Did any cancelled orders get counted? Look at the Status column again.';
      if (!near(a.total, this.want.total)) return a.total < this.want.total ? 'The total looks too low. Please check that you included every order from both days.' : 'The total looks too high. Please check which orders you added up.';
      if (a.orders !== this.want.orders) return 'The money is right, but the number of orders does not match it. Count only the orders that are in your total.';
    },
    thanks: 'That matches what the payment system shows. I have sent it to Finance.',
    hints: ['The sheet has one row for each order. You need to add up only some of the rows. Which column tells you the ones to leave out?', 'SUMIF adds up numbers only when a condition is true, and COUNTIF counts the same way. The condition "<>Cancelled" means "anything except Cancelled".', `Click an empty cell and type =SUMIF(E2:E${last(weekend)},"<>Cancelled",F2:F${last(weekend)}). For the count, use =COUNTIF(E2:E${last(weekend)},"<>Cancelled").`],
    sheet: { file: 'weekend_orders.xlsx', cells: { H2: `=SUMIF(E2:E${last(weekend)},"<>Cancelled",F2:F${last(weekend)})`, H3: `=COUNTIF(E2:E${last(weekend)},"<>Cancelled")` } },
    sql: "SELECT SUM(total) AS sales, COUNT(*) AS orders\nFROM orders\nWHERE order_date >= '2027-01-02'\n  AND status <> 'Cancelled';",
  },
  stock: {
    title: 'What to reorder', from: 'siti', priority: 'Normal', due: 12 * 60 + 30, files: ['stock_count.xlsx'],
    body: ['Hi, Hannah said you could help.', 'We finished counting the warehouse. If a product has dropped below its minimum, I order enough to bring it back up to its target. A product that is exactly at its minimum is fine for now.', 'How many products do I need to reorder, and how many units is that altogether?'],
    fields: [{ key: 'products', label: 'Products to reorder', type: 'number' }, { key: 'units', label: 'Units to order altogether', type: 'number' }],
    want: { products: low.length, units: sum(low, p => p.target_stock - p.in_stock) },
    check(a) {
      if (a.products === atOrLow.length || a.units === sum(atOrLow, p => p.target_stock - p.in_stock)) return 'I think this includes products that are exactly at their minimum. Those can wait. I only want the ones below it.';
      if (a.units === sum(low, p => p.min_stock - p.in_stock)) return 'That would only bring them back to the minimum, so we would run low again next week. I order up to the target.';
      if (a.units === sum(P, p => p.target_stock - p.in_stock)) return 'This adds up every product, even the ones we have plenty of. Only count the ones below their minimum.';
      if (a.products !== this.want.products) return 'The number of products does not match my shelves. Compare "In stock" with "Minimum" for each row.';
      if (a.units !== this.want.units) return 'The number of products is right, but not the units. For each of those products, how far is it from its target?';
    },
    thanks: 'Perfect. I will call the suppliers before lunch.',
    hints: ['Take one product first. How do you know if it is low, and how many would you order? Then do the same for every row.', 'IF gives one answer when something is true and another when it is not. Write it once beside the first product, then fill it down to the last row.', `In G2 type =IF(D2<E2,F2-D2,0) and fill it down to G${last(P)}. Then add up column G with SUM, and count the rows above zero with COUNTIF(G2:G${last(P)},">0").`],
    sheet: { file: 'stock_count.xlsx', cells: { G2: '=IF(D2<E2,F2-D2,0)', I2: `=COUNTIF(G2:G${last(P)},">0")`, I3: `=SUM(G2:G${last(P)})` }, fill: { c1: 6, c2: 6, r1: 1, r2: P.length } },
    sql: 'SELECT COUNT(*) AS products,\n       SUM(target_stock - in_stock) AS units\nFROM products\nWHERE in_stock < min_stock;',
  },
  stuck: {
    title: 'Orders that never left', from: 'marcus', priority: 'High', due: 15 * 60, files: [],
    body: ['Hello! Some customers are calling to say their December orders never arrived.', 'I think a few orders are still marked as Processing, so nobody packed them. Orders from this weekend are normal, so please look only at orders placed before 1 January.', 'How many are stuck, which one has waited the longest, and how much are they worth together? The company database has every order. December is also in the Sales folder.'],
    fields: [{ key: 'orders', label: 'Stuck orders', type: 'number' }, { key: 'oldest', label: 'Order number waiting longest', type: 'number' }, { key: 'value', label: 'Total value (RM)', type: 'number' }],
    want: { orders: stuck.length, oldest: stuck[0].order_id, value: sum(stuck, o => o.total) },
    check(a) {
      if (a.orders === processing.length || near(a.value, sum(processing, o => o.total))) return 'That is far more than I expected. I think it includes this weekend, and those orders are simply new. Only count orders placed before 1 January.';
      if (a.orders !== this.want.orders) return 'That does not match the calls I am getting. Look for the status "Processing", with an order date before 1 January.';
      if (a.oldest !== this.want.oldest) return 'The number of orders is right, but that is not the one waiting longest. Which stuck order has the earliest date?';
      if (!near(a.value, this.want.value)) return 'The orders are right, but the value is not. Add up the totals of only those stuck orders.';
    },
    thanks: 'Found them on a shelf behind the packing desk! They go out today, and I will call each customer.',
    hints: ['You have two conditions here: the status and the date. An order must pass both.', 'In the database, SELECT chooses columns and WHERE keeps only the rows you want. Join two conditions with AND. Dates look like \'2026-12-31\', with quotes.', "Try SELECT * FROM orders WHERE status = 'Processing' AND order_date < '2027-01-01' ORDER BY order_date; and then change * to COUNT(*), SUM(total) for the numbers."],
    sheet: { file: 'december_orders.xlsx', cells: { H2: `=COUNTIF(E2:E${last(december)},"Processing")`, H3: `=XLOOKUP("Processing",E2:E${last(december)},A2:A${last(december)})`, H4: `=SUMIF(E2:E${last(december)},"Processing",F2:F${last(december)})` } },
    sql: "SELECT COUNT(*) AS orders,\n       MIN(order_id) AS oldest,\n       SUM(total) AS value\nFROM orders\nWHERE status = 'Processing'\n  AND order_date < '2027-01-01';",
  },
  states: {
    title: 'Is Johor really our best state?', from: 'hannah', priority: 'Urgent', wait: 90, files: [],
    body: ['Sorry, this one cannot wait. Daniel meets the directors this afternoon and wants to say that Johor was our best state in December.', 'Before he says it, please check. Which state brought in the most money, and how much? Which state had the most orders? Leave out cancelled orders for both.', 'Use whatever you like. The December file is in the Sales folder, and it is all in the database too.'],
    fields: [{ key: 'top', label: 'State with the most sales', type: 'state' }, { key: 'sales', label: 'Its December sales (RM)', type: 'number' }, { key: 'busiest', label: 'State with the most orders', type: 'state' }],
    want: { top: money[0][0], sales: money[0][1], busiest: count[0][0] },
    check(a) {
      if (a.top !== this.want.top) return 'That is not what I would have guessed. Add up the sales for each state and compare them, not the number of orders.';
      if (near(a.sales, moneyAll[0][1])) return 'Right state, but that amount still includes cancelled orders. Daniel would be embarrassed if somebody checked.';
      if (!near(a.sales, this.want.sales)) return 'Right state, but I get a different amount. Check that it is only December, only that state, and has no cancelled orders.';
      if (a.busiest !== this.want.busiest) return 'The sales are right. Now count the orders for each state. The answer may not be the same one.';
    },
    thanks: `So Johor earns the most, but ${count[0][0]} orders more often. That means Johor customers buy more each time. Daniel will say it that way, and it is a much better story.`,
    hints: ['You need one total for each state. You could work out one state at a time, or ask for all of them together.', 'In a spreadsheet, SUMIFS and COUNTIFS accept more than one condition. In the database, GROUP BY gives one row for each state, but the state is in the customers table, so you need a JOIN.', `Spreadsheet: =SUMIFS(F2:F${last(december)},D2:D${last(december)},"Johor",E2:E${last(december)},"<>Cancelled"), and the same idea with COUNTIFS. Change the state each time.`],
    sheet: { file: 'december_orders.xlsx', cells: Object.fromEntries(STATES.flatMap((s, i) => [[`H${i + 2}`, s], [`I${i + 2}`, `=SUMIFS(F$2:F$${last(december)},D$2:D$${last(december)},H${i + 2},E$2:E$${last(december)},"<>Cancelled")`], [`J${i + 2}`, `=COUNTIFS(D$2:D$${last(december)},H${i + 2},E$2:E$${last(december)},"<>Cancelled")`]])) },
    sql: "SELECT c.state,\n       SUM(o.total) AS sales,\n       COUNT(*) AS orders\nFROM orders o\nJOIN customers c ON c.customer_id = o.customer_id\nWHERE o.order_date BETWEEN '2026-12-01' AND '2026-12-31'\n  AND o.status <> 'Cancelled'\nGROUP BY c.state\nORDER BY sales DESC;",
  },
  ...WEEK,
};
export const COST = { formula: 1, query: 3, hint: 5, sent: 75, wrong: 15 }; // after a good answer the clock moves on by the rest of that job
export const time = m => `${(m / 60 | 0) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;

const note = (s, id, from, subject, body) => ({ id, subject, unread: true, thread: [{ from, at: s.clock, day: s.day, body: body.map(p => p.replace('{name}', s.name)) }] });
export function newDay(name) {
  const s = { v: 1, name, day: 0, clock: 540, xp: 0, mail: [], tasks: {}, books: {}, made: 0, query: '', practised: {}, proven: {}, finished: false };
  s.mail.push(note(s, 'welcome', 'priya', 'Your first day', ['Welcome to DataCorp, {name}. We sell things for the home online, and you are joining Operations as an intern.', 'Hannah Lim is your manager. She and other teams will email you when they need something. Work out the answer in Spreadsheet or Database, then reply to the email. Nobody will tell you which one to use. That part is your job.', 'If you get stuck, Arif Rahman is a senior analyst and likes to help. Ask him from the Tasks app. The Handbook explains the tools.', 'The clock only moves when you do something, so take your time to think.']));
  DAYS[0].start.forEach(id => start(s, id)); return s;
}
// Saves from before the rest of the week existed have no day in them
export const upgrade = s => { s.day ??= 0; return s; };
export const today = s => Object.keys(s.tasks).filter(id => (TASKS[id].day ?? 0) === s.day);
export const dayDone = s => { const d = DAYS[s.day], all = [...d.start, ...Object.values(d.after).flat()]; return all.every(id => s.tasks[id]?.done); };
export function nextDay(s) {
  if (!s.finished || s.day >= DAYS.length - 1) return false;
  s.day++; s.clock = 540; s.finished = false; const d = DAYS[s.day]; d.start.forEach(id => start(s, id)); s.mail.unshift(note(s, ...d.hello)); return true;
}
function start(s, id) { const t = TASKS[id]; if (s.tasks[id]) return; s.tasks[id] = { done: false, due: t.due ?? s.clock + t.wait, tries: 0, hints: 0 }; s.mail.unshift(note(s, id, t.from, t.title, t.body)); }
function next(s) {
  const d = DAYS[s.day], done = today(s).filter(id => s.tasks[id].done).length;
  for (const [n, ids] of Object.entries(d.after)) if (done >= n) { const fresh = ids.some(id => !s.tasks[id]); ids.forEach(id => start(s, id)); if (fresh && d.news?.[n]) s.mail.unshift(note(s, ...d.news[n])); }
  if (dayDone(s)) s.mail.unshift(note(s, 'home' + (s.day || ''), 'hannah', s.day === 4 ? 'Let us talk about your week' : 'That is everything for today', [s.day === 4 ? 'The report is with the directors, and your first week is finished. Open Tasks and choose "Finish the week". I have some news for you.' : 'You have finished everything I had for you. Open Tasks and choose "Finish the day" to see how it went.', 'You can still open the files and the database if you want to practise.']));
}

const SKILLS = { sheet: [[/SUM$/, 'Adding up'], [/^(SUMIFS?|AVERAGEIFS?)$/, 'Totals with a condition'], [/^COUNT/, 'Counting rows'], [/^(IF|AND|OR|NOT|IFERROR)$/, 'Decisions with IF'], [/^(XLOOKUP|VLOOKUP|MATCH|INDEX)$/, 'Looking things up'], [/^(AVERAGE|MEDIAN|MIN|MAX)$/, 'Averages and extremes'], [/^(TRIM|LOWER|UPPER|PROPER|SUBSTITUTE)$/, 'Cleaning text'], [/^(DATEVALUE|DAYS)$/, 'Working with dates']], sql: [[/\bSELECT\b/i, 'Choosing columns (SELECT)'], [/\bWHERE\b/i, 'Keeping some rows (WHERE)'], [/\b(SUM|COUNT|AVG|MIN|MAX)\s*\(/i, 'Totals in SQL'], [/\bGROUP\s+BY\b/i, 'One row per group (GROUP BY)'], [/\bJOIN\b/i, 'Connecting tables (JOIN)'], [/\bORDER\s+BY\b/i, 'Sorting (ORDER BY)'], [/\bLEFT\s+JOIN\b/i, 'Finding what is missing (LEFT JOIN)'], [/\bHAVING\b/i, 'Keeping some groups (HAVING)'], [/\b(TRIM|LOWER|UPPER|REPLACE)\s*\(/i, 'Cleaning text in SQL']] };
export const ALL_SKILLS = { Spreadsheet: SKILLS.sheet.map(x => x[1]), Database: SKILLS.sql.map(x => x[1]) };
export const skillsIn = work => [...(work.sql ? SKILLS.sql.filter(([re]) => re.test(work.sql)).map(x => x[1]) : []), ...(work.kind === 'sql' ? [] : SKILLS.sheet.filter(([re]) => new Sheet(work.sheet).functions().some(f => re.test(f))).map(x => x[1]))];
export const practise = (s, work) => skillsIn(work).forEach(k => { s.practised[k] = true; });

// Typed-in numbers do not count, unless the sheet came from a query.
// Does the attached work really lead to the answer, or was the number found another way?
export function supports(work, want) {
  if (!work) return false;
  const numbers = Object.values(want).filter(v => typeof v === 'number');
  if (work.kind === 'sql') return numbers.some(n => work.rows.length === n || work.rows.some(r => r.some(v => typeof v === 'number' && near(v, n))));
  const sh = new Sheet(work.sheet), visible = sh.hidden.size && sh.rows - 1 - sh.hidden.size;
  return numbers.some(n => visible === n || Object.entries(sh.cells).some(([k, raw]) => { if (!work.sql && (typeof raw !== 'string' || raw[0] !== '=')) return false; const m = /^([A-Z]+)(\d+)$/.exec(k), v = sh.value([...m[1]].reduce((a, c) => a * 26 + c.charCodeAt() - 64, 0) - 1, m[2] - 1); return typeof v === 'number' && near(v, n); }));
}
// Can somebody else read it? Numbers need a name: AS in a query, a heading or a label beside the cell in a sheet
export function tidy(work, want) {
  if (!work) return false;
  if (work.kind === 'sql') { const totals = work.sql.split(/\bFROM\b/i)[0].match(/\b(SUM|COUNT|AVG|MIN|MAX)\s*\(/gi)?.length ?? 0; return !totals || /\bAS\s+\w/i.test(work.sql.split(/\bFROM\b/i)[0]); }
  const sh = new Sheet(work.sheet), label = v => typeof v === 'string' && v !== '', numbers = Object.values(want).filter(v => typeof v === 'number');
  const answers = Object.entries(sh.cells).filter(([, raw]) => typeof raw === 'string' && raw[0] === '=').map(([k]) => parseKey(k)).filter(([c, r]) => { const v = sh.value(c, r); return typeof v === 'number' && numbers.some(n => near(v, n)); });
  return answers.every(([c, r]) => (c && label(sh.value(c - 1, r))) || (r && (label(sh.value(c, r - 1)) || label(sh.value(c, 0)))));
}
export const readNumber = v => { const t = String(v).replace(/RM|,|\s/gi, ''); return t === '' || Number.isNaN(+t) ? null : +t; };

export function askHint(s, id) { const t = s.tasks[id]; if (t.done || t.hints >= 3) return null; s.clock += COST.hint; return TASKS[id].hints[t.hints++]; }

export function send(s, id, given, work) {
  const def = TASKS[id], t = s.tasks[id], mail = s.mail.find(m => m.id === id), answers = {};
  if (!t || t.done) return null;
  for (const f of def.fields) { const v = f.type === 'number' ? readNumber(given[f.key] ?? '') : f.type === 'cell' ? String(given[f.key] ?? '').replace(/[\s$]/g, '').toUpperCase() : given[f.key]; if (v === null || v === undefined || v === '') return { missing: f.label }; answers[f.key] = v; }
  t.tries++;
  const shown = f => f.type === 'number' && /RM/.test(f.label) ? rm(answers[f.key]) : answers[f.key];
  mail.thread.push({ from: 'you', at: s.clock, day: s.day, body: def.fields.map(f => `${f.label.replace(' (RM)', '')}: ${shown(f)}`), file: work?.name ?? null });
  const why = def.check(answers);
  if (why) { s.clock += COST.wrong; mail.thread.push({ from: def.from, at: s.clock, day: s.day, body: [why] }); return { ok: false }; }
  t.done = true; t.at = s.clock; t.late = s.clock > t.due; s.clock += COST.sent; t.shown = supports(work, def.want);
  t.score = { accuracy: Math.max(60, 115 - 15 * t.tries), method: t.shown ? 100 : work ? 75 : 60, deadline: t.late ? 70 : 100, independence: 100 - 10 * t.hints };
  if (s.day) t.score.tidy = tidy(work, def.want) ? 100 : 75;
  const xp = Math.round(Object.values(t.score).reduce((a, b) => a + b, 0) / Object.keys(t.score).length); s.xp += xp;
  if (t.shown) skillsIn(work).forEach(k => { s.practised[k] = s.proven[k] = true; });
  const body = [def.thanks];
  if (t.late) body.push('It came a little after I needed it. Next time, tell me early if you need more time.');
  if (!t.shown) body.push(work ? 'I could not see how you got the number from the file you attached. A formula or a query makes it easy to check.' : 'Please attach your working next time, so I can see how you got there.');
  if (t.shown && t.score.tidy === 75) body.push(work.kind === 'sql' ? 'One small thing: give each total a name with AS, so I know what I am looking at.' : 'One small thing: write a label beside your answer, so I know what the number means.');
  mail.thread.push({ from: def.from, at: t.at, day: s.day, body, better: work?.kind !== 'sql' && !def.sql ? null : work?.kind === 'sql' ? { tool: 'Spreadsheet', code: Object.entries(def.sheet.cells).slice(0, 3).map(([k, v]) => `${k}: ${v}`).join('\n') } : { tool: 'Database', code: def.sql }, xp });
  next(s); return { ok: true, xp };
}

const mean = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
const ADVICE = { Accuracy: 'Before you send a number, ask yourself what it should not include. That one question catches most mistakes.', Method: 'Attach the sheet or query behind each answer, so others can check it and use it again.', Deadlines: 'Look at the deadlines before you choose what to do first. Urgent work goes ahead of earlier emails.', Independence: 'Asking Arif is fine, and you should. Next time, try one more idea yourself before you ask.', Tidiness: 'Give every total a name, with AS in a query or a label beside the cell. Somebody else will read your work one day.' };
export function review(s, ids = today(s)) {
  const done = ids.map(id => s.tasks[id]).filter(t => t.done), score = k => mean(done.map(t => t.score[k]).filter(v => v !== undefined)), parts = { Accuracy: score('accuracy'), Method: score('method'), Deadlines: score('deadline'), Independence: score('independence') };
  if (done.some(t => t.score.tidy)) parts.Tidiness = score('tidy');
  const [weak, low] = Object.entries(parts).sort((a, b) => a[1] - b[1])[0];
  return { parts, overall: mean(Object.values(parts)), advice: low === 100 ? 'There is nothing I would change. Keep checking your work the same way.' : ADVICE[weak] };
}
export const weekReview = s => { const r = review(s, Object.keys(s.tasks)); return { ...r, job: r.overall >= 80 }; };
// Badges are worked out from the save, so they can never be lost or given twice
const daysDone = s => DAYS.map((_, i) => Object.keys(s.tasks).filter(id => (TASKS[id].day ?? 0) === i).map(id => s.tasks[id])).filter((t, i) => i < s.day || i === s.day && dayDone(s));
const has = (s, group) => ALL_SKILLS[group].some(k => s.proven[k]);
export const BADGES = [
  ['Careful', 'Every answer right first time, for a whole day', s => daysDone(s).some(d => d.every(t => t.tries === 1))],
  ['On my own', 'A whole day without a hint', s => daysDone(s).some(d => d.every(t => !t.hints))],
  ['On time', 'A whole day with nothing late', s => daysDone(s).some(d => d.every(t => !t.late))],
  ['Two tools', 'Correct work in both Spreadsheet and Database', s => has(s, 'Spreadsheet') && has(s, 'Database')],
  ['Data cleaner', 'Finished every messy list on Wednesday', s => ['signups', 'arrivals', 'complaints', 'paycheck'].every(id => s.tasks[id]?.done)],
  ['Sharp eye', 'Found the mistake in the report on the first try', s => !!s.tasks.draft?.done && s.tasks.draft.tries === 1],
  ['Many skills', 'Proved 12 different skills', s => Object.keys(s.proven).length >= 12],
  ['First week', 'Finished all five days', s => s.day === 4 && dayDone(s)],
];
export const badges = s => BADGES.filter(b => b[2](s)).map(b => b[0]);
export const openBook = (s, name) => new Sheet(s.books[name]?.sheet ?? { cells: fromRows(workbooks[name].rows) });
