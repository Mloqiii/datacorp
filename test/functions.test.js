import test from 'node:test'; import assert from 'node:assert/strict';
import { Sheet, fromRows } from '../src/engine/sheet.js'; import { clock, dayNumber, lock } from '../src/engine/formula.js'; import { FUNCTIONS } from '../src/ui/functions.js'; import { newDay, openBook } from '../src/game.js';
const rows = [['Item', 'Status', 'Total', 'Date'], ['Lamp', 'Paid', 10, '2027-01-04'], ['desk', 'Cancelled', 20, '2027-01-31'], ['Mug', 'Paid', 30.5, '2027-02-01'], ['Rug', 'paid', 20, '2027-02-13']], S = () => new Sheet({ cells: fromRows(rows) });
const calc = (f, s = S()) => { s.put(9, 0, f); s.fresh(); return s.show(9, 0); }, all = list => { for (const [f, want] of list) assert.equal(calc(f), want, f); };
const block = (s, c, r, w, h) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => s.show(c + x, r + y)));

test('dates', () => {
  clock.today = dayNumber('2027-01-28');
  all([['=TODAY()', '2027-01-28'], ['=TODAY()+7', '2027-02-04'], ['=TODAY()-D2', '24'], ['=TODAY()-1', '2027-01-27'], ['=DATE(2027,1,31)', '2027-01-31'], ['=DATE(2027,14,1)', '2028-02-01'], ['=YEAR(D2)&"-"&MONTH(D4)&"-"&DAY(D3)', '2027-2-31'], ['=WEEKDAY(D2)', '2'], ['=WEEKDAY(D2,2)', '1'], ['=WEEKDAY("2027-01-10",2)', '7'], ['=WEEKDAY("2027-01-10",3)', '6'], ['=EOMONTH(D2,0)', '2027-01-31'], ['=EOMONTH(D3,1)', '2027-02-28'], ['=EOMONTH(D2,-1)', '2026-12-31'],
    ['=NETWORKDAYS("2027-01-04","2027-01-11")', '6'], ['=NETWORKDAYS("2027-01-11","2027-01-04")', '-6'], ['=NETWORKDAYS(D2,D3,D2:D3)', '19'], ['=YEAR(-5)', '#NUM!'], ['=YEAR("soon")', '#VALUE!'],
    // The files hold dates as text, and they must still compare with real dates
    ['=D2<TODAY()', 'TRUE'], ['=D4<TODAY()', 'FALSE'], ['=D3=DATE(2027,1,31)', 'TRUE'], ['=COUNTIF(D2:D5,">"&TODAY())', '3'], ['=COUNTIFS(D2:D5,">="&DATE(2027,2,1),B2:B5,"Paid")', '2'], ['=XLOOKUP(DATE(2027,2,1),D2:D5,A2:A5)', 'Mug'], ['="Lamp"<TODAY()', 'FALSE']]);
});
test('numbers and conditions', () => all([
  ['=LARGE(C2:C5,1)', '30.5'], ['=LARGE(C2:C5,3)', '20'], ['=SMALL(C2:C5,1)', '10'], ['=LARGE(C2:C5,5)', '#NUM!'], ['=RANK(C3,C$2:C$5)', '2'], ['=RANK(C2,C2:C5)', '4'], ['=RANK(C2,C2:C5,1)', '1'], ['=RANK(5,C2:C5)', '#N/A'],
  ['=ROUNDUP(2.01,0)', '3'], ['=ROUNDUP(-2.01,0)', '-3'], ['=ROUNDUP(1.1*3,1)', '3.3'], ['=ROUNDDOWN(2.99,1)', '2.9'], ['=ROUNDDOWN(-2.9,0)', '-2'], ['=ROUNDUP(1234,-2)', '1300'],
  ['=IFS(C2>50,"a",C2>5,"b",TRUE,"c")', 'b'], ['=IFS(C2>50,"a")', '#N/A'], ['=MAXIFS(C2:C5,B2:B5,"Paid")', '30.5'], ['=MINIFS(C2:C5,B2:B5,"Paid",C2:C5,">10")', '20'], ['=MAXIFS(C2:C5,B2:B5,"none")', '0'], ['=MAXIFS(C2:C4,B2:B5,"Paid")', '#VALUE!'],
  ['=SUMPRODUCT(C2:C5,C2:C5)', '1830.25'], ['=SUMPRODUCT((B2:B5="Paid")*C2:C5)', '60.5'], ['=SUMPRODUCT((MONTH(D2:D5)=2)*(C2:C5))', '50.5'], ['=SUMPRODUCT((B2:B5="Paid")*1)', '3'], ['=SUMPRODUCT(C2:C5,C2:C4)', '#VALUE!'], ['=SUM((B2:B5="Paid")*C2:C5)', '60.5'], ['=MAX(LEN(A2:A5))', '4'], ['=SUM(ROUND(C2:C5,0))', '81'], ['=NOT()', '#ERROR!'], ['=VLOOKUP("Lamp",A2:C5)', '#N/A'], ['=SUMPRODUCT(LEN(A2:A5))', '14']]));
test('text', () => all([
  ['=FIND("m","Lamp m")', '3'], ['=FIND("M","Lamp")', '#VALUE!'], ['=SEARCH("M","Lamp")', '3'], ['=SEARCH("a?p","A lamp")', '4'], ['=FIND("a","banana",3)', '4'], ['=SEARCH("(","a(b")', '2'], ['=LEFT("AB-12",FIND("-","AB-12")-1)', 'AB'],
  ['=TEXTJOIN(", ",TRUE,A2:A5)', 'Lamp, desk, Mug, Rug'], ['=TEXTJOIN("-",FALSE,"a","","b")', 'a--b'], ['=TEXTJOIN("-",TRUE,"a","","b")', 'a-b'],
  ['=TEXT(1234.5,"#,##0.00")', '1,234.50'], ['=TEXT(1234.5,"RM #,##0")', 'RM 1,235'], ['=TEXT(0.256,"0.0%")', '25.6%'], ['=TEXT(7,"000")', '007'], ['=TEXT(1.5,"0.##")', '1.5'], ['=TEXT(-3.14159,"0.00")', '-3.14'], ['=TEXT(5,"0"" pcs""")', '5 pcs'], ['=TEXT(2.675,"0.00")', '2.68'],
  ['=TEXT(D2,"dd/mm/yyyy")', '04/01/2027'], ['=TEXT(D2,"d mmm yy")', '4 Jan 27'], ['=TEXT(D2,"dddd, mmmm")', 'Monday, January'], ['=TEXT(DATE(2027,9,1),"mmm")', 'Sep'], ['=TEXT("abc","0")', 'abc'], ['=TEXT(5,"?")', '#VALUE!']]));
test('lists fill the cells below, and give way when a cell is in use', () => {
  const s = S(); s.change(() => s.put(5, 1, '=SORT(UNIQUE(B2:B5))')); assert.deepEqual(block(s, 5, 1, 1, 3), [['Cancelled'], ['Paid'], ['']]);
  s.change(() => { s.put(6, 1, '=COUNTIF(B$2:B$5,F2)'); s.put(6, 2, '=COUNTIF(B$2:B$5,F3)'); }); assert.deepEqual(block(s, 5, 1, 2, 2), [['Cancelled', '1'], ['Paid', '3']], 'other formulas can read the list');
  s.change(() => s.put(5, 2, 'x')); assert.equal(s.show(5, 1), '#SPILL!'); s.undo(); assert.equal(s.show(5, 2), 'Paid'); assert.equal(s.raw(5, 2), 'Paid'); assert.equal(s.save().cells.F3, undefined, 'only the formula is saved');
  s.change(() => s.put(8, 1, '=SORT(FILTER(A2:C5,B2:B5="Paid"),3,-1)')); assert.deepEqual(block(s, 8, 1, 3, 3), [['Mug', 'Paid', '30.5'], ['Rug', 'paid', '20'], ['Lamp', 'Paid', '10']]); assert.equal(s.cols, 11);
  s.change(() => s.put(8, 1, '=FILTER(A2:A5,C2:C5>99)')); assert.equal(s.show(8, 1), '#CALC!'); assert.deepEqual(s.cols, 9);
  all([['=FILTER(A2:A5,C2:C5>99,"None")', 'None'], ['=COUNTA(UNIQUE(B2:B5))', '2'], ['=SUM(FILTER(C2:C5,B2:B5="Paid"))', '60.5'], ['=FILTER(A2:A5,C2:C3>1)', '#VALUE!'], ['=UNIQUE(J1:J3)', '#CIRC!']]);
});
test('a list longer than the sheet, a list made from a list, and a list on another sheet', () => {
  const s = new Sheet({ cells: { A1: 'b', A2: 'a', A3: 'c', E3: '=SORT(A1:A3)', G1: '=SORT(E3:E9,1,-1)', H1: '=COUNTA(E:E)' }, tabs: [{ name: 'Two', cells: { A1: '=UNIQUE(Sheet1!A1:A3)' } }] });
  assert.equal(s.rows, 5); assert.deepEqual(block(s, 4, 2, 1, 3), [['a'], ['b'], ['c']]); assert.deepEqual(block(s, 6, 0, 1, 3), [['c'], ['b'], ['a']]); assert.equal(s.show(7, 0), '3'); assert.equal(s.other('Two').show(0, 2), 'c');
  s.change(() => s.put(0, 2, 'b')); assert.equal(s.other('Two').show(0, 2), '', 'the other sheet follows'); assert.match(s.csv(), /^b,,,,,,c|^b,,,,,,b/);
});
test('F4 moves through the four kinds of cell name', () => {
  let t = '=A1*2'; const seen = []; for (let i = 0; i < 4; i++) { t = lock(t, 2).text; seen.push(t); } assert.deepEqual(seen, ['=$A$1*2', '=A$1*2', '=$A1*2', '=A1*2']);
  assert.deepEqual(lock('=SUM(B2:B9)', 10), { text: '=SUM(B2:$B$9)', at: 8, end: 12 }); assert.deepEqual(lock('=SUM(B2:B9)', 5, 10), { text: '=SUM($B$2:$B$9)', at: 5, end: 14 }); assert.equal(lock('=SUM(B:B)', 8).text, '=SUM($B:$B)'); assert.equal(lock('=SUM($B:$B)', 8).text, '=SUM(B:B)'); assert.equal(lock('=IF("A1",1)', 6), null); assert.equal(lock('=SUM(', 5), null);
});
test('TODAY follows the day in the game, and every function in the list works', () => {
  const s = newDay('T'); openBook(s, 'december_orders.xlsx'); assert.equal(calc('=TODAY()'), '2027-01-04'); s.day = 8; openBook(s, 'december_orders.xlsx'); assert.equal(calc('=TODAY()'), '2027-02-02');
  for (const f of Object.keys(FUNCTIONS)) assert.notEqual(calc(`=${f}()`), '#NAME?', f); assert.equal(Object.keys(FUNCTIONS).length, 65);
});
