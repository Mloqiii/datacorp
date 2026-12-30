const MAX = 5000;
// Runs every statement and returns the last table, as most database tools do
export function run(db, sql) {
  let last = null;
  for (const st of db.iterateStatements(sql)) { const rows = []; while (st.step()) { if (rows.length === MAX) throw new Error(`That gives more than ${MAX} rows. Did a JOIN miss its ON part?`); rows.push(st.get()); } if (st.getColumnNames().length) last = { cols: st.getColumnNames(), rows }; }
  return last ?? { cols: [], rows: [], changed: db.getRowsModified() };
}
