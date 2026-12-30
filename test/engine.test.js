import test from 'node:test'; import assert from 'node:assert/strict';
import { Sheet, fromRows } from '../src/engine/sheet.js'; import { shift } from '../src/engine/formula.js';
const S = () => new Sheet({ cells: fromRows([['Item', 'Status', 'Total'], ['a', 'Paid', 10], ['b', 'Cancelled', 20], ['c', 'Paid', 30.5], ['d', '', 4]]) });
const calc = (f, s = S()) => { s.put(9, 0, f); s.fresh(); return s.show(9, 0); };
test('formulas give the same answers as Excel', () => {
  for (const [f, want] of [['=1+2*3^2', '19'], ['=-2^2', '4'], ['=10%*50', '5'], ['=(1+2)*3', '9'], ['=8/2/2', '2'], ['="a"&1&"b"', 'a1b'], ['=SUM(C2:C5)', '64.5'], ['=sum(c:c)', '64.5'], ['=SUMIF(B:B,"<>Cancelled",C:C)', '44.5'], ['=SUMIF(C2:C5,">=20")', '50.5'], ['=COUNTIF(B2:B5,"Paid")', '2'], ['=COUNTIF(A2:A5,"?")', '4'], ['=SUMIFS(C2:C5,B2:B5,"paid",C2:C5,">10")', '30.5'], ['=COUNTIFS(B2:B5,"P*",C2:C5,"<11")', '1'], ['=AVERAGE(C2:C3)', '15'], ['=IF(C2>5,"yes","no")', 'yes'], ['=XLOOKUP("c",A2:A5,C2:C5)', '30.5'], ['=VLOOKUP("b",A2:C5,3,FALSE)', '20'], ['=INDEX(C2:C5,MATCH("d",A2:A5,0))', '4'], ['=ROUND(2.345,2)', '2.35'], ['=IFERROR(1/0,"none")', 'none'], ['=0.1+0.2=0.3', 'TRUE'], ['=COUNTA(A:A)', '5'], ['=TRIM("  a  b ")', 'a b'], ['="it""s"', 'it"s']]) assert.equal(calc(f), want, f);
});
test('mistakes give the error Excel gives', () => {
  for (const [f, want] of [['=1/0', '#DIV/0!'], ['=SUMM(1)', '#NAME?'], ['=A1+1', '#VALUE!'], ['=J1', '#CIRC!'], ['=XLOOKUP("z",A:A,C:C)', '#N/A'], ['=SUM(1', '#ERROR!'], ['=constructor(1)', '#NAME?'], ['=1+', '#ERROR!'], ['=AVERAGE(A2:A3)', '#DIV/0!']]) assert.equal(calc(f), want, f);
});
test('copying moves references, except parts with $', () => {
  assert.equal(shift('=A1+$B$2&"A1"&SUM(C:C)', 1, 2), '=B3+$B$2&"A1"&SUM(D:D)'); assert.equal(shift('=A1', -1, 0), '=#REF!'); assert.equal(shift('hello A1', 1, 1), 'hello A1');
});
test('fill, sort, filter and undo', () => {
  const s = S(); s.change(() => { s.put(3, 1, '=C2*2'); s.fill({ c1: 3, c2: 3, r1: 1, r2: 4 }); }); assert.deepEqual([1, 2, 3, 4].map(r => s.value(3, r)), [20, 40, 61, 8]);
  s.change(() => s.sort(2, false)); assert.deepEqual([1, 2, 3, 4].map(r => s.value(2, r)), [30.5, 20, 10, 4]); assert.deepEqual([1, 2, 3, 4].map(r => s.value(3, r)), [61, 40, 20, 8]); assert.equal(s.value(0, 1), 'c');
  s.change(() => { s.filters = { 1: ['Cancelled'] }; }); assert.deepEqual([...s.hidden], [2]); s.put(8, 0, '=SUBTOTAL(9,C2:C5)'); s.fresh(); assert.equal(s.value(8, 0), 44.5);
  s.undo(); assert.equal(s.hidden.size, 0); s.undo(); s.undo(); assert.equal(s.value(3, 1), null); assert.equal(s.undo(), false); s.redo(); assert.equal(s.value(3, 4), 8);
});
test('typed numbers become numbers, and CSV is quoted', () => { const s = new Sheet(); s.put(0, 0, '1,200.50'); s.put(1, 0, 'a,"b"'); s.put(2, 0, '2027-01-02'); s.fresh(); assert.equal(s.value(0, 0), 1200.5); assert.equal(s.csv(), '1200.5,"a,""b""",2027-01-02'); });
test('dates in three forms, and cleaning tools', () => {
  for (const [f, want] of [['=DATEVALUE("2027-01-05")', '46392'], ['=DATEVALUE("05/01/2027")=DATEVALUE("5 Jan 2027")', 'TRUE'], ['="2026-12-06"-"2026-12-03"', '3'], ['=DAYS("2027-01-01","2026-12-31")', '1'], ['=DATEVALUE("31/02/2027")', '#VALUE!'], ['=SUBSTITUTE("K.L.",".","")', 'KL']]) assert.equal(calc(f), want, f);
  const s = new Sheet({ cells: fromRows([['No', 'Email', 'Same'], [1, 'a@x', '=B2'], [2, 'A@x', '=B3'], [3, 'b@x', '=B4'], [4, 'a@x', '=B5']]) }); s.put(5, 4, 'note'); let n; s.change(() => { n = s.dedupe(1); });
  assert.equal(n, 2); assert.deepEqual([1, 2, 3].map(r => s.value(0, r)), [1, 3, null]); assert.equal(s.value(2, 2), 'b@x'); assert.equal(s.value(5, 4), 'note'); s.undo(); assert.equal(s.value(0, 4), 4);
  s.change(() => { n = s.replace(1, 'A@', 'z.'); }); assert.equal(n, 3); assert.equal(s.value(1, 1), 'z.x');
});
test('a file with several sheets, a pivot table and colour rules', () => {
  const b = new Sheet({ name: 'Staff', cells: fromRows([['ID', 'Team'], [1, 'A'], [2, 'B']]), tabs: [{ name: 'Hours', cells: fromRows([['ID', 'Kind', 'Hours'], [1, 'x', 4], [1, 'y', 5], [2, 'x', 3]]) }] });
  b.change(() => { b.put(2, 1, '=SUMIF(Hours!A:A,A2,Hours!C:C)'); b.fill({ c1: 2, c2: 2, r1: 1, r2: 2 }); b.put(3, 0, "='Hours'!C2+Hours!$C$3"); b.put(3, 1, '=Nope!A1'); b.put(3, 2, '=VLOOKUP(2,Hours!A:C,3,FALSE)'); });
  assert.deepEqual([b.value(2, 1), b.value(2, 2), b.value(3, 0), b.show(3, 1), b.value(3, 2)], [9, 3, 9, '#REF!', 3]);
  const h = b.other('hours'); h.change(() => h.put(2, 1, 40)); assert.equal(b.value(2, 1), 45, 'the other sheet is read again');
  h.filters = { 1: ['y'] }; h.fresh(); assert.deepEqual(h.pivot({ side: 0, top: null, what: 2, how: 'Sum' }).csv().split('\r\n'), ['ID,Sum of Hours', '1,40', '2,3', 'Total,43']); h.filters = {}; h.fresh();
  const p = h.pivot({ side: 0, top: 1, what: 2, how: 'Average' }); assert.equal(p.name, 'PivotB'); assert.equal(p.csv().split('\r\n')[1], '1,40,5,22.5');
  h.change(() => { h.rules[2] = { op: 'more', v: '4' }; h.rules[0] = { op: 'twice' }; }); assert.deepEqual([h.tint(2, 0), h.tint(2, 1), h.tint(2, 3), h.tint(0, 1), h.tint(0, 3)], ['', 'mark', '', 'mark', '']); h.undo(); assert.equal(h.tint(2, 1), '');
  const again = new Sheet(JSON.parse(JSON.stringify(b.save()))); assert.equal(again.value(2, 1), 45); assert.deepEqual(again.group().map(s => s.name), ['Staff', 'Hours', 'Pivot', 'PivotB']);
});
