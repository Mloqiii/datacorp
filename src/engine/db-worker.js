import initSqlJs from 'sql.js';
import wasm from 'sql.js/dist/sql-wasm.wasm?url';
import { seedSql } from '../data.js';
import { run } from './sql.js';
const ready = initSqlJs({ locateFile: () => wasm }).then(SQL => { const db = new SQL.Database(); db.run(seedSql()); return db; });
onmessage = async ({ data: { id, sql } }) => { try { postMessage({ id, ...run(await ready, sql) }); } catch (e) { postMessage({ id, error: String(e.message ?? e) }); } };
