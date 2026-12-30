# DataCorp

An office game that teaches Excel and SQL. You are a new intern. Your manager emails you a real business problem, and you decide whether to solve it in the spreadsheet or the database. Nobody tells you which one to use.

It covers a full first week, from Monday to Friday:

- 18 tasks: totals, stock, missing orders, messy lists, payments that do not match, slow couriers, and a report with a mistake in it
- A working spreadsheet with 39 functions, filters, sorting, undo and cleaning tools
- A real SQL database with 9 connected tables
- A clue for each typical mistake, and three hints from a senior colleague
- A review every day, badges, a skills record, and a decision about your job on Friday
- Quiet music and sounds, which you can turn off

`PLAN.md` shows the ideas for later.

## Run it
```
npm install
npm run dev
```
`npm test` runs the tests. They solve every task in the spreadsheet and in SQL, and check that both give the same answer. One task is only a file, so it is solved once.

## How it works
- `src/engine/formula.js`: reads and works out spreadsheet formulas, with the same error codes as Excel
- `src/engine/db-worker.js`: SQLite in the browser, in a worker so a slow query can be stopped
- `src/data.js`: the company's records. The spreadsheets and the database come from the same tables
- `src/game.js`: Monday's tasks, how work is judged, and how the days follow each other
- `src/week.js`: the tasks from Tuesday to Friday, with a clue for each typical mistake
- `src/ui/`: the desktop and its apps

No framework, no server and no account. Progress is saved in your browser.

## Credits
All data, people and the company are made up. The music and sounds are original. SQL runs on [sql.js](https://github.com/sql-js/sql.js) (MIT). Fonts are Archivo and JetBrains Mono (SIL Open Font License). DataCorp is not connected to Microsoft or Excel.
