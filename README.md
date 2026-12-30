<p align="center"><img src="public/logo-dark.png" alt="DataCorp" width="520"></p>

An office game that teaches Excel and SQL. You are a new intern. Your manager emails you a real business problem, and you decide whether to solve it in the spreadsheet or the database. Nobody tells you which one to use.

**[Play it in your browser](https://mloqiii.github.io/datacorp/)**. It works best on a computer with a keyboard.

[![Watch the 62 second trailer](public/trailer.jpg)](https://mloqiii.github.io/datacorp/trailer.mp4)

You start on Monday, 4 January 2027 and work until April:

- 83 tasks for sales, stock, customers, deliveries, payroll, budgets, adverts and invoices
- A working spreadsheet with 65 functions, the main Excel shortcuts, several sheets in a file, filters, cleaning tools, pivot tables, charts and colour rules
- A real SQL database, from a first SELECT to window functions and an index that makes a slow query fast
- A clue for each typical mistake, and three hints from Arif, a senior colleague
- A chat where Arif explains formulas, queries and error messages in English or Malay. His answers are written in advance and chosen by rules, so nothing you type leaves your computer
- Four jobs, from Intern to Senior Data Analyst, with a salary, a review after each day, badges, a skills record and things to buy for your desk
- A practice desk with single questions, 9 timed challenges and 5 longer projects
- Quiet music and sounds, which you can turn off

## Run it
```
npm install
npm run dev
```
`npm test` runs the tests. They solve every task in the spreadsheet and in SQL, and check that both give the same answer. A few tasks are only a file or only a query, so they are solved once.

## Windows app
`npm run windows` makes `release/DataCorp.exe`, one file that holds the whole game and works without the internet. It uses the C# compiler that is part of Windows, and shows the game with Microsoft Edge or Chrome. The file is not signed, so Windows may show a warning the first time.

The browser and the app keep separate progress. To move yours, download it from the start menu and open the file in the other one.

## How it works
- `src/engine/formula.js`: reads and works out spreadsheet formulas, with the same error codes as Excel
- `src/engine/sheet.js`: a workbook, with its sheets, pivot tables, charts, colour rules and undo
- `src/engine/db-worker.js`: SQLite in the browser, in a worker so a slow query can be stopped
- `src/data.js`: the company's records. The spreadsheets and the database come from the same tables
- `src/game.js`: Monday's tasks, how work is judged, how the days follow each other, and the practice desk
- `src/week.js`: the tasks from Tuesday to Friday, with a clue for each typical mistake
- `src/career.js`: the tasks, jobs and holidays after the first week
- `src/arif.js`: how Arif chooses his answers
- `src/ui/`: the desktop and its apps
- `desktop/`: the Windows app

No framework, no server and no account. Progress is saved in your browser.

## Credits
All data, people and the company are made up. The music, sounds and pictures are original. SQL runs on [sql.js](https://github.com/sql-js/sql.js) (MIT). Fonts are Archivo and JetBrains Mono (SIL Open Font License). DataCorp is not connected to Microsoft or Excel.
