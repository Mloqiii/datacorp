// The company database, running in a worker. A query that never ends is stopped, and the database starts fresh.
let worker, seq = 0; const waiting = new Map();
function boot() { worker = new Worker(new URL('./db-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data); waiting.delete(data.id); }; }
export function reset() { worker?.terminate(); worker = null; for (const f of waiting.values()) f({ error: 'The database was reset.' }); waiting.clear(); }
export function query(sql, limit = 6000) {
  if (!worker) boot(); const id = ++seq;
  return new Promise(done => {
    const timer = setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); reset(); done({ error: 'That took too long, so it was stopped. Did a JOIN miss its ON part?' }); } }, limit + (id === 1 ? 14000 : 0));
    waiting.set(id, r => { clearTimeout(timer); done(r); }); worker.postMessage({ id, sql });
  });
}
