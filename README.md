# DataCorp

An office game that teaches Excel and SQL. You are a new intern. Your manager emails you a real business problem, and you decide whether to solve it in the spreadsheet or the database. Nobody tells you which one to use.

This version has the first working day: 4 tasks, a working spreadsheet, a real SQL database, hints from a senior colleague and a review at the end. `PLAN.md` shows what comes next.

## Run it
```
npm install
npm run dev
```
`npm test` runs the tests. They solve every task twice, in the spreadsheet and in SQL, and check that both give the same answer.

## How it works
- `src/engine/formula.js`: reads and works out spreadsheet formulas, with the same error codes as Excel
- `src/engine/db-worker.js`: SQLite in the browser, in a worker so a slow query can be stopped
- `src/data.js`: the company's records. The spreadsheets and the database come from the same tables
- `src/game.js`: the tasks, the clues for typical mistakes, and how work is judged
- `src/ui/`: the desktop and its apps

No framework, no server and no account. Progress is saved in your browser.

## Credits
All data, people and the company are made up. SQL runs on [sql.js](https://github.com/sql-js/sql.js) (MIT). Fonts are Archivo and JetBrains Mono (SIL Open Font License). DataCorp is not connected to Microsoft or Excel.
