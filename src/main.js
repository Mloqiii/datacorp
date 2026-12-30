import '@fontsource-variable/archivo'; import '@fontsource-variable/jetbrains-mono'; import './style.css';
import { workbooks } from './data.js';
import { ALL_SKILLS, COST, PEOPLE, STATES, TASKS, askHint, newDay, openBook, practise, review, send, time } from './game.js';
import { fromRows } from './engine/sheet.js';
import { button, h, icon, mark, swap } from './ui/dom.js';
import * as win from './ui/windows.js';
import { sheetApp } from './ui/sheet-app.js'; import { dbApp } from './ui/db-app.js'; import { handbook } from './ui/handbook.js';

const KEY = 'datacorp-save', POINT = 'datacorp-point', app = document.getElementById('app');
let s = null, seenMail = 0, clockEl, badge, desk;
const load = k => { try { const x = JSON.parse(localStorage.getItem(k)); return x?.v === 1 && x.tasks ? x : null; } catch { return null; } };
let warned = false; const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { if (!warned) toast('Your progress could not be saved. The browser storage is full or turned off.'); warned = true; } };
const who = id => id === 'you' ? { name: s.name, job: 'Intern' } : PEOPLE[id], face = id => h('span', { cls: 'face f-' + id, 'aria-hidden': 'true' }, who(id).name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase());

function toast(text, act) { const box = document.getElementById('toasts'), el = h('div', { cls: 'toast' }, h('p', {}, text), act && button(act[0], () => { el.remove(); act[1](); })); box.append(el); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => el.remove(), 7000); }
// Call after anything that changes the day
function update() {
  save(); clockEl.textContent = time(s.clock); const n = s.mail.filter(m => m.unread).length; badge.textContent = n || ''; badge.hidden = !n; win.refresh('mail', 'tasks', 'record', 'files');
  if (s.mail.length > seenMail) { const fresh = s.mail.slice(0, s.mail.length - seenMail).filter(m => TASKS[m.id] || m.id === 'home'), m = fresh[0]; if (m) toast(`${who(m.thread[0].from).name}: ${m.subject}`, ['Open', () => openMail(m.id)]); } seenMail = s.mail.length;
}
const spend = m => { s.clock += m; update(); };

// Mail
let current = null; const drafts = {};
function openMail(id) { if (id) current = id; show.mail(); const m = s.mail.find(x => x.id === current); if (m?.unread) { m.unread = false; update(); } else win.refresh('mail'); }
let lastWork = null;
function works() { const list = Object.keys(s.books).map(name => ({ name, kind: 'sheet', sql: s.books[name].sql, get sheet() { return s.books[name].sheet; } })); if (s.lastQuery) list.push({ name: 'Database query', kind: 'sql', ...s.lastQuery }); return list; }
function replyForm(id) {
  const def = TASKS[id], d = drafts[id] ??= {}, list = works(); if (!d.picked || !list.some(w => w.name === d.work)) d.work = list.some(w => w.name === lastWork) ? lastWork : '';
  const opts = (v, items) => items.map(([val, label]) => h('option', { value: val, selected: v === val }, label));
  return h('form', { cls: 'reply', onsubmit: e => { e.preventDefault(); win.refresh('sheet'); const r = send(s, id, d, works().find(w => w.name === d.work)); if (!r) return; if (r.missing) return toast(`Please fill in "${r.missing}" with a ${/State/.test(r.missing) ? 'state' : 'number'}.`); if (r.ok) delete drafts[id]; const m = s.mail.find(x => x.id === id); m.unread = false; update(); requestAnimationFrame(() => { const x = document.querySelector('.thread'); if (x) { x.scrollTop = x.scrollHeight; } }); } },
    h('h4', {}, 'Your reply'), h('div', { cls: 'fields' }, def.fields.map(f => h('label', {}, f.label, f.type === 'state' ? h('select', { onchange: e => { d[f.key] = e.target.value; } }, opts(d[f.key] ?? '', [['', 'Choose a state'], ...STATES.map(x => [x, x])])) : h('input', { value: d[f.key] ?? '', inputmode: 'decimal', autocomplete: 'off', name: f.key, oninput: e => { d[f.key] = e.target.value; } })))),
    h('label', {}, 'Your working', h('select', { onchange: e => { d.work = e.target.value; d.picked = true; } }, opts(d.work, [['', list.length ? 'Nothing attached' : 'Nothing to attach yet'], ...list.map(w => [w.name, w.name])]))), h('button', { cls: 'main' }, 'Send reply'));
}
function mailApp() {
  const list = h('nav', { cls: 'maillist', 'aria-label': 'Emails' }), read = h('div', { cls: 'thread', tabindex: '0' }); let shown = '';
  const draw = () => {
    if (!s.mail.some(m => m.id === current)) current = null;
    swap(list, ...s.mail.map(m => { const lastMsg = m.thread.at(-1), t = TASKS[m.id] && s.tasks[m.id]; return h('button', { type: 'button', cls: m.unread ? 'new' : '', 'aria-current': m.id === current || undefined, onclick: () => openMail(m.id) }, face(m.thread[0].from), h('span', {}, h('b', {}, who(m.thread[0].from).name), h('time', {}, time(lastMsg.at)), h('span', {}, m.subject), t && h('small', { cls: t.done ? 'done' : '' }, t.done ? 'Done' : `Due ${time(t.due)}`))); }));
    const m = s.mail.find(x => x.id === current); if (!m) { swap(read, h('p', { cls: 'empty' }, 'Choose an email to read.')); shown = ''; return; }
    const sig = `${m.id}:${m.thread.length}:${works().map(w => w.name)}:${drafts[m.id]?.picked ? '' : lastWork}`; if (sig === shown) return; const keep = shown.startsWith(`${m.id}:${m.thread.length}:`) && read.scrollTop; shown = sig; const t = s.tasks[m.id], def = TASKS[m.id];
    swap(read, h('h3', {}, m.subject), def && h('p', { cls: 'meta' }, h('span', { cls: 'pri ' + def.priority.toLowerCase() }, def.priority), t.done ? 'Finished' : `Needed by ${time(t.due)}`), ...m.thread.map((x, i) => h('section', { cls: 'msg' + (x.from === 'you' ? ' mine' : '') }, h('header', {}, face(x.from), h('span', {}, h('b', {}, who(x.from).name), h('small', {}, who(x.from).job)), h('time', {}, time(x.at))), x.body.map(p => h('p', {}, p)), x.file && h('p', { cls: 'chip' }, icon('clip'), x.file), !i && def?.files.map(f => button(f, () => openFile(f), { ic: 'sheet', cls: 'file' })), x.better && h('aside', { cls: 'better' }, h('h4', {}, `Another good way, in ${x.better.tool}`), h('pre', {}, x.better.code)), x.xp && h('p', { cls: 'xp' }, `+${x.xp} XP`))), t && !t.done ? replyForm(m.id) : ''); if (keep !== false) read.scrollTop = keep || 0;
  };
  draw(); return { el: h('div', { cls: 'split mail' }, list, read), draw };
}
// Tasks
function tasksApp() {
  const el = h('div', { cls: 'tasks', tabindex: '0' });
  const draw = () => { const ids = Object.keys(s.tasks).sort((a, b) => s.tasks[a].done - s.tasks[b].done || s.tasks[a].due - s.tasks[b].due), all = ids.length === 4 && ids.every(i => s.tasks[i].done);
    swap(el, h('h3', {}, all ? 'All of Monday\'s work is done' : `${ids.filter(i => !s.tasks[i].done).length} to do`), all && button(s.finished ? 'See your review' : 'Finish the day', finish, { cls: 'main' }), ...ids.map(id => { const t = s.tasks[id], d = TASKS[id], left = t.due - s.clock; return h('section', { cls: 'task' + (t.done ? ' done' : '') }, h('header', {}, h('h4', {}, d.title), h('span', { cls: 'pri ' + d.priority.toLowerCase() }, d.priority)), h('p', {}, `For ${PEOPLE[d.from].name}. `, t.done ? `Sent at ${time(t.at)}${t.late ? ', a little late' : ''}.` : left < 0 ? `It was needed by ${time(t.due)}. Send it as soon as you can.` : `Needed by ${time(t.due)}, in ${left >= 60 ? `${left / 60 | 0} h ` : ''}${left % 60} min.`), t.hints > 0 && h('div', { cls: 'hints' }, h('b', {}, 'Arif says'), h('ol', {}, d.hints.slice(0, t.hints).map(x => h('li', {}, x)))), h('footer', {}, button('Open email', () => openMail(id), { ic: 'mail' }), !t.done && t.hints < 3 && button(t.hints ? 'Ask Arif for more' : 'Ask Arif for a hint', () => { askHint(s, id); update(); }, { title: `Takes ${COST.hint} minutes` }))); }));
  }; draw(); return { el, draw };
}
// Files
const FOLDERS = { Sales: 'Sales', Warehouse: 'Warehouse', 'My files': null };
const exists = f => workbooks[f] || s.books[f];
function openFile(name) {
  if (!exists(name)) return; const id = 'sheet:' + name, make = () => { const book = openBook(s, name); return sheetApp({ book, name, toast, onChange: () => { const fresh = !s.books[name]; s.books[name] = { ...s.books[name], sheet: book.save() }; lastWork = name; save(); if (fresh) win.refresh('mail', 'files'); }, onFormula: () => { practise(s, { kind: 'sheet', sheet: book.save() }); lastWork = name; spend(COST.formula); }, restore: workbooks[name] && (() => { if (!confirm(`Go back to the original ${name}? Your changes in this file will be lost.`)) return; delete s.books[name]; win.close(id); update(); openFile(name); }) }); };
  win.show(id, { title: name, ic: 'sheet', x: 150, y: 18, w: 980, ht: 600 }, make);
}
function filesApp() {
  let folder = 'Sales'; const nav = h('nav', { 'aria-label': 'Folders' }), box = h('div', { cls: 'filebox' });
  const draw = () => { swap(nav, ...Object.keys(FOLDERS).map(f => h('button', { type: 'button', 'aria-current': f === folder || undefined, onclick: () => { folder = f; draw(); } }, icon('files'), f))); const list = folder === 'My files' ? Object.keys(s.books).filter(b => !workbooks[b]) : Object.keys(workbooks).filter(w => workbooks[w].folder === folder); swap(box, ...(list.length ? list.map(f => button(h('span', {}, h('b', {}, f), h('small', {}, s.books[f] && workbooks[f] ? 'You changed this file' : workbooks[f] ? `${workbooks[f].rows.length - 1} rows` : 'From your query')), () => openFile(f), { ic: 'sheet' })) : [h('p', { cls: 'empty' }, 'Nothing here yet. Results that you open from Database are kept here.')])); };
  draw(); return { el: h('div', { cls: 'split files' }, nav, box), draw };
}
// Employee record
function recordApp() {
  const el = h('div', { cls: 'record', tabindex: '0' }); const draw = () => { const t = Object.values(s.tasks), done = t.filter(x => x.done); swap(el, h('header', {}, face('you'), h('div', {}, h('h3', {}, s.name), h('p', {}, 'Intern, Operations. Employee 0007.'))), h('dl', {}, [['Tasks finished', done.length], ['Right first time', done.filter(x => x.tries === 1).length], ['XP', s.xp]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v))))), h('p', {}, 'A skill is practised when you use it, and proven when it is part of correct work that you attached.'), ...Object.entries(ALL_SKILLS).map(([g, list]) => h('section', {}, h('h4', {}, g), h('ul', {}, list.map(k => h('li', { cls: s.proven[k] ? 'proven' : s.practised[k] ? 'tried' : '' }, k, h('small', {}, s.proven[k] ? 'Proven' : s.practised[k] ? 'Practised' : 'Not yet'))))))); }; draw(); return { el, draw };
}
const newBook = result => { const name = `query_${++s.made}.xlsx`; s.books[name] = { sheet: { cells: fromRows([result.cols, ...result.rows]), style: {}, filters: {} }, sql: result.sql }; lastWork = name; update(); openFile(name); };
const show = {
  mail: () => win.show('mail', { title: 'Mail', ic: 'mail', x: 120, y: 26, w: 860, ht: 590 }, mailApp),
  tasks: () => win.show('tasks', { title: 'Tasks', ic: 'tasks', x: 700, y: 40, w: 440, ht: 560 }, tasksApp),
  files: () => win.show('files', { title: 'Files', ic: 'files', w: 600, ht: 380 }, filesApp),
  db: () => win.show('db', { title: 'Database', ic: 'db', x: 170, y: 34, w: 940, ht: 590 }, () => dbApp({ text: s.query, toast, onText: t => { s.query = t; save(); }, onRun: r => { const first = !s.lastQuery; s.lastQuery = { sql: r.sql, rows: r.rows.slice(0, 500) }; lastWork = 'Database query'; practise(s, { kind: 'sql', sql: r.sql }); spend(COST.query); if (first) win.refresh('mail'); }, onExport: newBook })),
  book: () => win.show('book', { title: 'Handbook', ic: 'book', w: 760, ht: 540 }, handbook),
  record: () => win.show('record', { title: 'My record', ic: 'person', w: 560, ht: 580 }, recordApp),
};
const APPS = [['mail', 'Mail', 'mail'], ['tasks', 'Tasks', 'tasks'], ['files', 'Files', 'files'], ['db', 'Database', 'db'], ['book', 'Handbook', 'book'], ['record', 'My record', 'person']];

function finish() {
  s.finished = true; s.clock = Math.max(s.clock, 17 * 60); update(); const r = review(s), words = n => n >= 97 ? 'Excellent' : n >= 85 ? 'Strong' : n >= 72 ? 'Good' : 'Growing';
  const d = h('dialog', { cls: 'review', 'aria-label': 'Monday review' }, h('header', {}, mark(), h('div', {}, h('h2', {}, 'Monday review'), h('p', {}, `${s.name}, Intern, Operations`))), h('dl', {}, Object.entries(r.parts).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, words(v)), h('i', { style: `--v:${v}%` })))), h('blockquote', {}, h('p', {}, r.overall >= 90 ? 'A very good first day. People already trust your numbers.' : 'A good first day. You found the answers and fixed what needed fixing.'), h('p', {}, r.advice), h('footer', {}, 'Hannah Lim, Operations Manager')), h('p', { cls: 'xp' }, `${s.xp} XP earned, ${Object.keys(s.proven).length} skills proven`), h('p', {}, 'Tuesday is still being built. You can keep practising with the files and the database.'), h('footer', {}, button('Back to my desk', () => d.close(), { cls: 'main' })));
  d.addEventListener('close', () => d.remove()); app.append(d); d.showModal();
}
function desktop() {
  document.title = 'DataCorp'; desk = h('main', { cls: 'desk' }); const bar = h('div', { cls: 'tabs' }); badge = h('b', { cls: 'badge' }); clockEl = h('time', {}); win.setup(desk, bar); seenMail = s.mail.length; current = null;
  const start = h('div', { cls: 'start', hidden: true }, h('header', {}, face('you'), h('div', {}, h('b', {}, s.name), h('small', {}, 'Intern, Operations'))), h('div', { cls: 'apps' }, APPS.map(([k, l, i]) => button(l, () => { shut(); show[k](); }, { ic: i }))), h('div', { cls: 'sys' }, button('Make a save point', () => { shut(); save(); try { localStorage.setItem(POINT, JSON.stringify(s)); toast('Save point made. You can come back to this moment later.'); } catch { toast('The save point could not be made.'); } }, { ic: 'save' }), button('Go back to save point', () => { const p = load(POINT); if (!p) return toast('You have not made a save point yet.'); if (confirm(`Go back to ${time(p.clock)}? Anything after that will be lost.`)) { win.closeAll(); s = p; save(); desktop(); } }, { ic: 'reset' }), button('Sign out', () => { save(); win.closeAll(); login(); }, { ic: 'out' })));
  const shut = () => { start.hidden = true; sb.setAttribute('aria-expanded', false); }, sb = h('button', { type: 'button', cls: 'startbtn', 'aria-expanded': 'false', 'aria-label': 'Start menu', onclick: () => { start.hidden = !start.hidden; sb.setAttribute('aria-expanded', !start.hidden); if (!start.hidden) start.querySelector('.apps button').focus(); } }, mark());
  start.addEventListener('keydown', e => { if (e.key === 'Escape') { shut(); sb.focus(); } }); desk.addEventListener('pointerdown', () => start.hidden || shut());
  desk.append(h('div', { cls: 'wall', 'aria-hidden': 'true' }, mark()), h('nav', { cls: 'icons', 'aria-label': 'Desktop' }, APPS.map(([k, l, i]) => { const b = button(l, () => show[k](), { ic: i }); if (k === 'mail') b.append(badge); return b; })));
  swap(app, desk, start, h('footer', { cls: 'taskbar' }, sb, bar, h('div', { cls: 'when' }, clockEl, h('small', {}, 'Mon 4 Jan 2027'))), h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' })); update();
}
function login() {
  document.title = 'DataCorp'; const old = load(KEY); const name = h('input', { id: 'name', maxlength: '24', autocomplete: 'off', placeholder: 'What should we call you?', 'aria-label': 'Your name' });
  const begin = () => { const n = name.value.trim(); if (!n) return name.focus(); if (old && !confirm('Start again from Monday morning? Your saved progress will be replaced.')) return; s = newDay(n); save(); desktop(); openMail('welcome'); };
  swap(app, h('main', { cls: 'login' }, h('div', { cls: 'wall', 'aria-hidden': 'true' }, mark()), h('div', { cls: 'who' }, h('h1', { cls: 'logo' }, mark(), 'DataCorp'), h('p', { cls: 'lead' }, 'It is Monday, 4 January 2027. Your first week as an intern starts now.'), old && button(`Continue as ${old.name}`, () => { s = old; desktop(); }, { cls: 'main big' }), h('form', { onsubmit: e => { e.preventDefault(); begin(); } }, name, h('button', { cls: old ? '' : 'main' }, old ? 'Start again' : 'Sign in')), h('p', { cls: 'fine' }, 'A game about solving real office problems with spreadsheets and SQL. Best on a computer with a keyboard.')), h('div', { id: 'toasts' }))); if (!old) name.focus();
}
login();
