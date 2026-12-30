// Tuesday to Friday: the tasks, and what happens on each day.
import { DAILY, arrivals, tables, workbooks } from './data.js';

export const near = (a, b, gap = 0.006) => Math.abs(a - b) < gap, cents = n => Math.round(n * 100) / 100, sum = (a, f) => cents(a.reduce((s, x) => s + f(x), 0));
const rank = (rows, k, f = () => 1) => { const t = new Map(); for (const r of rows) t.set(k(r), (t.get(k(r)) ?? 0) + f(r)); return [...t].map(([a, b]) => [a, cents(b)]).sort((a, b) => b[1] - a[1]); };
const { orders: O, customers: C, products: P, order_items: I, signups: S, complaints: X, payments: PAY, deliveries: D } = tables, sold = o => o.status !== 'Cancelled';
const order = new Map(O.map(o => [o.order_id, o])), customer = new Map(C.map(c => [c.customer_id, c])), product = new Map(P.map(p => [p.product_id, p]));
const dec = O.filter(o => o.order_date < '2027-01-01'), good = dec.filter(sold), all = sum(good, o => o.total), items = I.filter(i => order.get(i.order_id).order_date < '2027-01-01'), soldItems = items.filter(i => sold(order.get(i.order_id)));
const end = f => workbooks[f].rows.length, choice = (key, label, options) => ({ key, label, type: 'choice', options });
const STATES = [...new Set(C.map(c => c.state))].sort(), PRODUCTS = P.map(p => p.product_name).sort(), CATEGORIES = [...new Set(P.map(p => p.category))].sort(), COURIERS = [...new Set(D.map(d => d.courier))].sort();

const november = C.filter(c => c.joined.startsWith('2026-11')), newest = rank(november, c => c.state);
const big = good.filter(o => o.total > 500), average = all / good.length;
const nameOf = i => product.get(i.product_id).product_name, units = rank(soldItems, nameOf, i => i.quantity), unitsAll = rank(items, nameOf, i => i.quantity), lines = rank(soldItems, nameOf);
const spend = rank(good, o => o.customer_id, o => o.total), byName = rank(good, o => customer.get(o.customer_id).customer_name, o => o.total);
const clean = S.map(x => x.email.trim().toLowerCase()), people = new Set(clean).size, half = new Set(S.map(x => x.email.toLowerCase())).size;
const soon = arrivals.filter(a => a.date <= '2027-01-08');
const kl = X.filter(x => /^k.*l/i.test(x.state)), late = kl.filter(x => x.reason === 'Late delivery');
const paid = new Map(PAY.map(p => [p.order_id, p])), weekend = O.filter(o => o.order_date > '2027-01-01' && sold(o)), unpaid = weekend.filter(o => !paid.has(o.order_id)), short = weekend.find(o => paid.has(o.order_id) && !near(paid.get(o.order_id).amount, o.total));
const days = d => (Date.parse(d.delivered_on) - Date.parse(d.shipped_on)) / 864e5, arrived = D.filter(d => d.delivered_on), speed = COURIERS.map(c => { const a = arrived.filter(d => d.courier === c); return [c, a.reduce((s, d) => s + days(d), 0) / a.length, a.reduce((s, d) => s + days(d), 0) / D.filter(d => d.courier === c).length]; }).sort((a, b) => b[1] - a[1]);
const cats = rank(soldItems, i => product.get(i.product_id).category, i => i.quantity * i.unit_price), catsAll = rank(items, i => product.get(i.product_id).category, i => i.quantity * i.unit_price), share = cats[0][1] / all * 100;
const twice = [...paid.values()].filter(p => PAY.filter(q => q.order_id === p.order_id).length > 1), refund = sum(twice, p => p.amount);
const buyers = new Set(O.map(o => o.customer_id)), never = C.filter(c => !buyers.has(c.customer_id)), decBuyers = new Set(dec.map(o => o.customer_id)), neverDec = C.filter(c => !decBuyers.has(c.customer_id)).length, neverState = rank(never, c => c.state);
const draftTotal = sum(DAILY.slice(0, 29), d => d[1]), lost = (dec.length - good.length) / dec.length * 100;
const states = rank(good, o => customer.get(o.customer_id).state, o => o.total);
const N = { cust: end('customers.xlsx'), items: end('december_items.xlsx'), dec: end('december_orders.xlsx'), dc: end('december_customers.xlsx'), sign: end('signups.xlsx'), arr: end('arrivals.xlsx'), comp: end('complaints.xlsx'), pay: end('payment_check.xlsx'), del: end('deliveries.xlsx'), pays: end('payments.xlsx'), chk: end('customer_check.xlsx') };
const NEXT = ['Use a faster courier for Kuala Lumpur', 'Stop selling in Johor', 'Stop selling office furniture', 'Remove cancelled orders from the database'];
const list = (names, f) => Object.fromEntries(names.flatMap((n, i) => f(n, i + 2)));

export const WEEK = {
  newcust: {
    day: 1, title: 'New customers in November', from: 'daniel', priority: 'Normal', due: 630, files: ['customers.xlsx'],
    body: ['Good morning. We ran an advert all through November, and I want to know if it worked.', 'How many customers joined in November 2026? And which state did most of those new customers come from?', 'The customer list is attached. The same list is in the database as the customers table.'],
    fields: [{ key: 'joined', label: 'Customers who joined in November', type: 'number' }, { key: 'state', label: 'State with the most of them', type: 'state' }],
    want: { joined: november.length, state: newest[0][0] },
    check(a) {
      if (a.joined === C.length) return 'That is every customer we have. I only want the ones who joined in November.';
      if (a.joined !== this.want.joined) return 'I do not think that is November only. Look at the Joined date. The middle part is the month.';
      if (a.state !== this.want.state) return 'The number is right, but not the state. Did you count all our customers there, or only the ones who joined in November?';
    },
    thanks: 'Interesting. Selangor has the most customers, but the advert worked best in Johor. I will run it there again.',
    hints: ['The Joined dates are written as year, month, day. So every November date starts in the same way.', 'In SQL, LIKE finds text that starts with something: \'2026-11%\'. In a spreadsheet, a star does the same job inside COUNTIF: "2026-11*".', "Try SELECT state, COUNT(*) FROM customers WHERE joined LIKE '2026-11%' GROUP BY state; and add up the counts for the first answer."],
    sheet: { file: 'customers.xlsx', cells: { F2: `=COUNTIF(D2:D${N.cust},"2026-11*")`, ...list(STATES, (s, r) => [[`H${r}`, s], [`I${r}`, `=COUNTIFS(C$2:C$${N.cust},H${r},D$2:D$${N.cust},"2026-11*")`]]) } },
    sql: "SELECT state, COUNT(*) AS customers,\n       (SELECT COUNT(*) FROM customers\n        WHERE joined LIKE '2026-11%') AS november\nFROM customers\nWHERE joined LIKE '2026-11%'\nGROUP BY state\nORDER BY customers DESC;",
  },
  bestseller: {
    day: 1, title: 'Which product sold the most?', from: 'siti', priority: 'Normal', due: 780, files: ['december_items.xlsx'],
    body: ['Hi again! I want to move our best seller next to the packing desk, so we walk less.', 'Which product sold the most units in December, and how many units? Please leave out cancelled orders, because those boxes never left the shelf.', 'The attached file has one row for each product in each order. In the database that is order_items, and the names are in products.'],
    fields: [choice('product', 'Best-selling product', PRODUCTS), { key: 'units', label: 'Units sold', type: 'number' }],
    want: { product: units[0][0], units: units[0][1] },
    check(a) {
      if (a.product === lines[0][0]) return 'That one is in the most orders, but people often buy only one. I need the number of units, so look at the Quantity column.';
      if (a.product !== this.want.product) return 'I do not think that is the one. Add up the quantity for each product and compare them.';
      if (a.units === unitsAll.find(u => u[0] === this.want.product)[1]) return 'Right product, but this still counts cancelled orders.';
      if (a.units !== this.want.units) return 'Right product, but the units do not match. Add up Quantity for that product, only in December, without cancelled orders.';
    },
    thanks: 'I would have guessed the pillows! They are in more orders, but this one leaves in bigger numbers. I am moving the shelf now.',
    hints: ['One order can have 1 unit or 8 units of a product. Counting rows and adding up units give different answers.', 'In SQL, connect order_items to products for the name and to orders for the date and status. Then use SUM(quantity) with GROUP BY.', 'Spreadsheet: copy the product names from stock_count.xlsx into column I, type =SUMIFS(F:F,C:C,I2,E:E,"<>Cancelled") in J2, and fill it down.'],
    sheet: { file: 'december_items.xlsx', cells: list(PRODUCTS, (p, r) => [[`I${r}`, p], [`J${r}`, `=SUMIFS(F$2:F$${N.items},C$2:C$${N.items},I${r},E$2:E$${N.items},"<>Cancelled")`]]) },
    sql: "SELECT p.product_name, SUM(i.quantity) AS units\nFROM order_items i\nJOIN products p ON p.product_id = i.product_id\nJOIN orders o ON o.order_id = i.order_id\nWHERE o.order_date < '2027-01-01'\n  AND o.status <> 'Cancelled'\nGROUP BY p.product_name\nORDER BY units DESC;",
  },
  bigorders: {
    day: 1, title: 'Free delivery on big orders', from: 'hannah', priority: 'Normal', due: 900, files: ['december_orders.xlsx'],
    body: ['We may offer free delivery on orders of more than RM 500. Before we decide, I want to know how many orders that would be.', 'How many December orders were more than RM 500? And what was the average order in December? Leave out cancelled orders for both.', 'An order of exactly RM 500 would not get free delivery.'],
    fields: [{ key: 'big', label: 'Orders of more than RM 500', type: 'number' }, { key: 'average', label: 'Average order (RM)', type: 'number' }],
    want: { big: big.length, average: cents(average) },
    check(a) {
      if (a.big === dec.filter(o => o.total > 500).length || near(a.average, sum(dec, o => o.total) / dec.length)) return 'I think cancelled orders are still in there. Please leave them out of both numbers.';
      if (a.big === good.filter(o => o.total >= 500).length) return 'You are very close. Did you count an order of exactly RM 500? That one would not get free delivery.';
      if (a.big !== this.want.big) return 'That number of big orders does not look right. Count the December orders with a total above 500.';
      if (!near(a.average, average, 0.06)) return 'The big orders are right. For the average, use every December order that was not cancelled, not only the big ones.';
    },
    thanks: 'So about one order in six would get free delivery. That is a cost we can manage. Thank you.',
    hints: ['These are two separate questions. The first one counts orders. The second one is an average of all the orders that were not cancelled.', 'In a spreadsheet, COUNTIFS can check the total and the status together, and ">500" means more than 500. AVERAGEIF works like SUMIF.', `Use =COUNTIFS(F2:F${N.dec},">500",E2:E${N.dec},"<>Cancelled") and =AVERAGEIF(E2:E${N.dec},"<>Cancelled",F2:F${N.dec}).`],
    sheet: { file: 'december_orders.xlsx', cells: { H6: `=COUNTIFS(F2:F${N.dec},">500",E2:E${N.dec},"<>Cancelled")`, H7: `=AVERAGEIF(E2:E${N.dec},"<>Cancelled",F2:F${N.dec})` } },
    sql: "SELECT SUM(total > 500) AS big_orders,\n       AVG(total) AS average_order\nFROM orders\nWHERE order_date < '2027-01-01'\n  AND status <> 'Cancelled';",
  },
  topcust: {
    day: 1, title: 'A thank-you gift', from: 'marcus', priority: 'High', wait: 150, files: ['december_customers.xlsx'],
    body: ['Hello! We want to send a gift to the customer who spent the most with us in December.', 'Who is it, and how much did they spend? Please send me the customer ID, so the gift goes to the right person. Do not count cancelled orders.', 'The file is attached, and the database has everything too.'],
    fields: [{ key: 'id', label: 'Customer ID', type: 'number' }, { key: 'spent', label: 'Spent in December (RM)', type: 'number' }],
    want: { id: spend[0][0], spent: spend[0][1] },
    check(a) {
      if (near(a.spent, byName[0][1])) return 'Careful, two different customers can have the same name. I nearly thanked one person for shopping that somebody else did. Use the customer ID.';
      if (a.id < 2001 || a.id > 2160) return 'That is not a customer ID. Ours have four digits, from 2001 to 2160.';
      if (a.id !== this.want.id) return 'Another customer spent more than this one. Add up the orders for each customer ID, then find the largest total.';
      if (!near(a.spent, this.want.spent)) return 'Right customer, but the amount is different from mine. Use only December orders that were not cancelled.';
    },
    thanks: 'Perfect, the gift goes out today. Good that you used the ID. We really do have two customers with that name!',
    hints: ['A name can belong to two people, but an ID belongs to only one. Add up the money for each ID.', 'In SQL, use GROUP BY customer_id, then ORDER BY with DESC puts the largest total first. In a spreadsheet, SUMIFS on each row can add up everything for that customer.', "Try SELECT customer_id, SUM(total) AS spent FROM orders WHERE order_date < '2027-01-01' AND status <> 'Cancelled' GROUP BY customer_id ORDER BY spent DESC;"],
    sheet: { file: 'december_customers.xlsx', cells: { F2: `=SUMIFS(E$2:E$${N.dc},B$2:B$${N.dc},B2,D$2:D$${N.dc},"<>Cancelled")`, H2: `=MAX(F2:F${N.dc})`, H3: `=XLOOKUP(H2,F2:F${N.dc},B2:B${N.dc})` }, fill: { c1: 5, c2: 5, r1: 1, r2: N.dc - 1 } },
    sql: "SELECT customer_id, SUM(total) AS spent\nFROM orders\nWHERE order_date < '2027-01-01'\n  AND status <> 'Cancelled'\nGROUP BY customer_id\nORDER BY spent DESC;",
  },

  signups: {
    day: 2, title: 'How many people really signed up?', from: 'daniel', priority: 'Normal', due: 630, files: ['signups.xlsx'],
    body: ['People signed up for our newsletter at a weekend event. The list has 73 rows, but I think some people signed up twice.', 'How many different people are on it, and how many rows are repeats? One email address means one person.', 'They typed on a tablet, so the list is not very clean.'],
    fields: [{ key: 'people', label: 'Different people', type: 'number' }, { key: 'repeats', label: 'Repeated rows', type: 'number' }],
    want: { people, repeats: S.length - people },
    check(a) {
      if (a.people === S.length) return 'That is every row. Some of these people are on the list twice.';
      if (a.people === half || a.repeats === S.length - half) return 'I still see the same person twice. A space before or after an email makes it look different, even when you cannot see it.';
      if (a.people !== this.want.people) return 'That does not look right. Make every email look the same first, with no extra spaces and only small letters. Then count.';
      if (a.repeats !== this.want.repeats) return `The people are right. The repeats are the rows left over from ${S.length}.`;
    },
    thanks: 'That is more honest than the number I was going to report. Thank you.',
    hints: ['Look closely at the emails. Some have capital letters, and some have a space you can hardly see.', 'TRIM removes extra spaces and LOWER makes all letters small. Clean the emails in a new column first, then look for repeats there.', `In E2 type =LOWER(TRIM(C2)) and in F2 type =COUNTIF(E$2:E2,E2). Fill both down. A 1 is the first time you see somebody. In SQL: COUNT(DISTINCT lower(trim(email))).`],
    sheet: { file: 'signups.xlsx', cells: { E2: '=LOWER(TRIM(C2))', F2: '=COUNTIF(E$2:E2,E2)', H2: `=COUNTIF(F2:F${N.sign},1)`, H3: `=COUNTIF(F2:F${N.sign},">1")` }, fill: { c1: 4, c2: 5, r1: 1, r2: N.sign - 1 } },
    sql: 'SELECT COUNT(DISTINCT lower(trim(email))) AS people,\n       COUNT(*) - COUNT(DISTINCT lower(trim(email))) AS repeats\nFROM signups;',
  },
  arrivals: {
    day: 2, title: 'What arrives this week?', from: 'siti', priority: 'Normal', due: 780, files: ['arrivals.xlsx'],
    body: ['Four suppliers sent me their delivery dates, and I put them in one file. I need to know how many people to call in.', 'How many deliveries arrive by the end of Friday, 8 January? And how many boxes is that?', 'Everybody writes dates in their own way, sorry. The day always comes before the month when they use slashes. This file is not in the database.'],
    fields: [{ key: 'deliveries', label: 'Deliveries by Friday', type: 'number' }, { key: 'boxes', label: 'Boxes in those deliveries', type: 'number' }],
    want: { deliveries: soon.length, boxes: sum(soon, a => a.boxes) },
    check(a) {
      if (a.deliveries < this.want.deliveries) return 'I expect more than that. Some dates look like 2027-01-05, but others look like 05/01/2027 or 5 Jan 2027. They all count.';
      if (a.deliveries > this.want.deliveries) return 'That is too many. Only count deliveries up to Friday the 8th, and remember that 07/01 means 7 January.';
      if (a.boxes !== this.want.boxes) return 'The deliveries are right. Now add up the Boxes column for only those rows.';
    },
    thanks: 'Great, then two extra people are enough. I will ask the suppliers to write dates one way next time!',
    hints: ['The same date can be written in three ways here, so sorting will not put them in order. You need all of them in one form first.', 'DATEVALUE reads a date in any of these forms and gives you a number. A later date is a larger number, so you can compare them.', `In E2 type =DATEVALUE(D2) and fill it down. Then =COUNTIF(E2:E${N.arr},"<="&DATEVALUE("2027-01-08")) counts them, and SUMIF adds up the boxes.`],
    sheet: { file: 'arrivals.xlsx', cells: { E2: '=DATEVALUE(D2)', G2: `=COUNTIF(E2:E${N.arr},"<="&DATEVALUE("2027-01-08"))`, G3: `=SUMIF(E2:E${N.arr},"<="&DATEVALUE("2027-01-08"),C2:C${N.arr})` }, fill: { c1: 4, c2: 4, r1: 1, r2: N.arr - 1 } },
  },
  complaints: {
    day: 2, title: 'Where do the complaints come from?', from: 'marcus', priority: 'High', due: 900, files: ['complaints.xlsx'],
    body: ['My team writes down every complaint by hand. I looked at the list, and Selangor seems to be the worst.', 'Can you check? Which state has the most complaints, how many are there, and how many of those are about late delivery?', 'Four people typed this list, so please read the State column before you count.'],
    fields: [{ key: 'state', label: 'State with the most complaints', type: 'state' }, { key: 'complaints', label: 'Complaints from there', type: 'number' }, { key: 'late', label: 'Of those, late deliveries', type: 'number' }],
    want: { state: 'Kuala Lumpur', complaints: kl.length, late: late.length },
    check(a) {
      if (a.state !== this.want.state) return 'That is what I thought too, until I read the list slowly. Do my colleagues always write the same place in the same way?';
      if (a.complaints !== this.want.complaints) return 'Right place, but some complaints are missing or counted by mistake. Look for every way it is written, with dots, in small letters and as two letters.';
      if (a.late !== this.want.late) return 'The total is right. Now count only the ones from there with the reason "Late delivery".';
    },
    thanks: 'So the problem is Kuala Lumpur, and mostly late delivery. We were about to fix the wrong thing. I will talk to Siti about the couriers.',
    hints: ['KL and Kuala Lumpur are the same place. To the computer they are two different words.', 'You can use Replace in the spreadsheet to write them all the same way. Or use a star, which stands for any letters: COUNTIF with "K*L*" finds them all.', `Use =COUNTIF(C2:C${N.comp},"K*L*") for all of them, and =COUNTIFS(C2:C${N.comp},"K*L*",D2:D${N.comp},"Late delivery") for the late ones.`],
    sheet: { file: 'complaints.xlsx', cells: { F2: `=COUNTIF(C2:C${N.comp},"K*L*")`, F3: `=COUNTIFS(C2:C${N.comp},"K*L*",D2:D${N.comp},"Late delivery")` } },
    sql: "SELECT CASE WHEN lower(state) LIKE 'k%l%' THEN 'Kuala Lumpur'\n            WHEN state = 'Pulau Pinang' THEN 'Penang'\n            WHEN lower(state) = 'selangor' THEN 'Selangor'\n            ELSE state END AS place,\n       COUNT(*) AS complaints,\n       SUM(reason = 'Late delivery') AS late\nFROM complaints\nGROUP BY place\nORDER BY complaints DESC;",
  },
  paycheck: {
    day: 2, title: 'Weekend money is missing', from: 'mei', priority: 'Urgent', wait: 120, files: ['payment_check.xlsx'],
    body: ['Hello, I am Mei Ling from Finance. On Monday you told us what we sold over the weekend, but less money has arrived in the bank.', 'Which orders have no payment? Tell me how many there are and what they are worth together. One more customer paid too little, so I need that order number too.', 'The attached file has our orders on the left and the bank payments on the right. They are not in the same order. Cancelled orders are already gone.'],
    fields: [{ key: 'missing', label: 'Orders with no payment', type: 'number' }, { key: 'value', label: 'Their total value (RM)', type: 'number' }, { key: 'short', label: 'Order that was paid too little', type: 'number' }],
    want: { missing: unpaid.length, value: sum(unpaid, o => o.total), short: short.order_id },
    check(a) {
      if (a.missing === unpaid.length + 1) return 'I think you counted the order that was paid too little. Some money did arrive for that one, so it is separate.';
      if (a.missing !== this.want.missing) return 'That does not match the bank. Take each order on the left and look for its number in the payments on the right.';
      if (!near(a.value, this.want.value)) return 'The number of orders is right, but not the value. Add up the totals of only those orders.';
      if (a.short !== this.want.short) return 'The missing payments are right. For the other one, compare the order total with the amount paid. They should be equal.';
    },
    thanks: 'Now the numbers agree with the bank. I can close the weekend. This is exactly how my own team would check it.',
    hints: ['Do not compare the two sides row by row, because they are in a different order. Look up each order number instead.', 'XLOOKUP finds an order on the right and brings back its amount. When there is nothing to find, it gives an error, and IFERROR can turn that into 0. In SQL, LEFT JOIN keeps orders that have no payment.', `In F2 type =IFERROR(XLOOKUP(A2,D$2:D$${N.pay},E$2:E$${N.pay}),0) and in G2 type =B2-F2. Fill both down. A 0 in F means nobody paid.`],
    sheet: { file: 'payment_check.xlsx', cells: { F2: `=IFERROR(XLOOKUP(A2,D$2:D$${N.pay},E$2:E$${N.pay}),0)`, G2: '=IF(F2=0,0,B2-F2)', I2: `=COUNTIF(F2:F${N.pay},0)`, I3: `=SUMIF(F2:F${N.pay},0,B2:B${N.pay})`, I4: `=XLOOKUP(MAX(G2:G${N.pay}),G2:G${N.pay},A2:A${N.pay})` }, fill: { c1: 5, c2: 6, r1: 1, r2: N.pay - 1 } },
    sql: "SELECT COUNT(*) AS missing, SUM(o.total) AS value,\n       (SELECT x.order_id FROM orders x\n        JOIN payments y ON y.order_id = x.order_id\n        WHERE y.amount < x.total) AS paid_too_little\nFROM orders o\nLEFT JOIN payments p ON p.order_id = o.order_id\nWHERE p.order_id IS NULL\n  AND o.status <> 'Cancelled';",
  },

  couriers: {
    day: 3, title: 'Which courier is slow?', from: 'siti', priority: 'Normal', due: 630, files: ['deliveries.xlsx'],
    body: ['Marcus told me about the late deliveries in Kuala Lumpur. We use three couriers, and I want to know if one of them is the problem.', 'Which courier is the slowest, and how many days does it take on average, from shipped to delivered? One decimal place is enough.', 'Some parcels are still on the way, so they have no delivery date yet. Leave those out.'],
    fields: [choice('courier', 'Slowest courier', COURIERS), { key: 'days', label: 'Average days', type: 'number' }],
    want: { courier: speed[0][0], days: cents(speed[0][1]) }, loose: { days: 0.06 },
    check(a) {
      if (a.courier !== this.want.courier) return 'I do not think so. Work out the days for each parcel, then find the average for each courier.';
      if (near(a.days, speed[0][2], 0.06)) return 'That is a little low. I think parcels that are still on the way were counted as 0 days. Leave them out.';
      if (!near(a.days, this.want.days, 0.06)) return 'Right courier, but not the days. Count from the day it was shipped to the day it was delivered, for that courier only.';
    },
    thanks: 'More than twice as slow as the fastest one! And they carry more of our Kuala Lumpur parcels than the other two. That explains the complaints.',
    hints: ['Work out one parcel first: delivered minus shipped gives you the days. Then think about what happens when there is no delivery date.', 'In a spreadsheet you can subtract two dates. Use IF to leave the cell empty when there is no delivery date. In SQL, julianday() turns a date into a number, and AVG skips empty values.', `In E2 type =IF(D2="","",D2-C2) and fill it down. Then use =AVERAGEIF(B2:B${N.del},"Merpati Courier",E2:E${N.del}) for each courier.`],
    sheet: { file: 'deliveries.xlsx', cells: { E2: '=IF(D2="","",D2-C2)', ...list(COURIERS, (c, r) => [[`G${r}`, c], [`H${r}`, `=AVERAGEIF(B$2:B$${N.del},G${r},E$2:E$${N.del})`]]) }, fill: { c1: 4, c2: 4, r1: 1, r2: N.del - 1 } },
    sql: 'SELECT courier,\n       AVG(julianday(delivered_on) - julianday(shipped_on)) AS days\nFROM deliveries\nGROUP BY courier\nORDER BY days DESC;',
  },
  category: {
    day: 3, title: 'Where does the money come from?', from: 'daniel', priority: 'Normal', due: 780, files: ['december_items.xlsx'],
    body: ['I am planning next month\'s adverts, and I want to spend the money where we earn the most.', 'Which category brought in the most money in December? How much, and what percentage of all December sales is that? One decimal place is fine.', 'As always, no cancelled orders.'],
    fields: [choice('category', 'Top category', CATEGORIES), { key: 'sales', label: 'Its December sales (RM)', type: 'number' }, { key: 'share', label: 'Share of all sales (%)', type: 'number' }],
    want: { category: cats[0][0], sales: cats[0][1], share: cents(share) }, loose: { share: 0.06 },
    check(a) {
      if (a.category !== this.want.category) return 'That one sells well, but I do not think it earns the most. Money is quantity times price.';
      if (near(a.sales, catsAll[0][1])) return 'Right category, but cancelled orders are still in that amount.';
      if (!near(a.sales, this.want.sales)) return 'Right category, but I get another amount. For each row, multiply the quantity by the unit price, then add up only that category.';
      if (a.share < 1) return 'I think that is a fraction. Multiply it by 100 to get a percentage.';
      if (!near(a.share, share, 0.06)) return 'The amount is right. Now divide it by all December sales, also without cancelled orders.';
    },
    thanks: 'Almost half of our money comes from one category. That is good to know, and a little risky. I will bring it to the directors.',
    hints: ['The file has quantity and price, but not the money for each row. You need to work that out first.', 'Once every row has its money, SUMIFS adds it up for one category. In SQL, use SUM(quantity * unit_price) with GROUP BY category.', `In H2 type =F2*G2 and fill it down. Then use =SUMIFS(H2:H${N.items},D2:D${N.items},"Office",E2:E${N.items},"<>Cancelled") for each category, and divide by the total.`],
    sheet: { file: 'december_items.xlsx', cells: { H2: '=F2*G2', ...list(CATEGORIES, (c, r) => [[`L${r}`, c], [`M${r}`, `=SUMIFS(H$2:H$${N.items},D$2:D$${N.items},L${r},E$2:E$${N.items},"<>Cancelled")`], [`N${r}`, `=M${r}/SUM(M$2:M$${CATEGORIES.length + 1})*100`]]) }, fill: { c1: 7, c2: 7, r1: 1, r2: N.items - 1 } },
    sql: "SELECT p.category,\n       SUM(i.quantity * i.unit_price) AS sales,\n       100.0 * SUM(i.quantity * i.unit_price) /\n         (SELECT SUM(total) FROM orders\n          WHERE order_date < '2027-01-01'\n            AND status <> 'Cancelled') AS share\nFROM order_items i\nJOIN products p ON p.product_id = i.product_id\nJOIN orders o ON o.order_id = i.order_id\nWHERE o.order_date < '2027-01-01'\n  AND o.status <> 'Cancelled'\nGROUP BY p.category\nORDER BY sales DESC;",
  },
  never: {
    day: 3, title: 'Customers who never ordered', from: 'daniel', priority: 'Normal', due: 930, files: ['customer_check.xlsx'],
    body: ['Some people made an account but never ordered anything. I want to send them a small discount.', 'How many customers have never placed an order, not even one they cancelled? And which state has the most of them?', 'In the attached file, all our customers are on the left. On the right is every order in our records, with the ID of the customer who placed it.'],
    fields: [{ key: 'customers', label: 'Customers with no orders', type: 'number' }, { key: 'state', label: 'State with the most of them', type: 'state' }],
    want: { customers: never.length, state: neverState[0][0] },
    check(a) {
      if (a.customers === neverDec) return 'That is a little high. Some of them placed their first order in January. Look at every order, not only December.';
      if (a.customers === buyers.size) return 'That is how many customers did order. I want the others.';
      if (a.customers !== this.want.customers) return 'That does not look right. For each customer, count their orders. The ones I want have zero.';
      if (a.state !== this.want.state) return 'The number is right. Now count only those customers for each state.';
    },
    thanks: 'A short list, and that makes it easy to write to them properly. Thank you.',
    hints: ['It is hard to look for something that is not there. Start with all the customers, and check each one for orders.', 'In a spreadsheet, COUNTIF can count how often a customer ID appears on the right. In SQL, LEFT JOIN keeps every customer, and the ones without orders have NULL in the order columns.', "Try SELECT c.state, COUNT(*) FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id WHERE o.order_id IS NULL GROUP BY c.state;"],
    sheet: { file: 'customer_check.xlsx', cells: { G2: `=COUNTIF(F$2:F$${N.chk},A2)`, I2: `=COUNTIF(G2:G${C.length + 1},0)`, ...list(STATES, (s, r) => [[`K${r}`, s], [`L${r}`, `=COUNTIFS(C$2:C$${C.length + 1},K${r},G$2:G$${C.length + 1},0)`]]) }, fill: { c1: 6, c2: 6, r1: 1, r2: C.length } },
    sql: 'SELECT c.state, COUNT(*) AS customers,\n       SUM(COUNT(*)) OVER () AS all_states\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL\nGROUP BY c.state\nORDER BY customers DESC;',
  },
  twice: {
    day: 3, title: 'Customers were charged twice', from: 'mei', priority: 'Urgent', wait: 90, files: ['payments.xlsx'],
    body: ['We have a problem. A customer says we took the money for one order two times, and I am afraid there are more.', 'How many orders were paid twice, and how much do we need to give back altogether? The bank closes this afternoon.', 'All payments are attached, and in the payments table in the database.'],
    fields: [{ key: 'orders', label: 'Orders paid twice', type: 'number' }, { key: 'refund', label: 'Money to give back (RM)', type: 'number' }],
    want: { orders: twice.length, refund },
    check(a) {
      if (a.orders === twice.length * 2) return 'I think you counted both payments for each order. Count each order once.';
      if (a.orders !== this.want.orders) return 'That does not look right. An order was paid twice when its number appears in two payments.';
      if (near(a.refund, refund * 2)) return 'That gives back both payments, and then we would have sold those things for nothing. We only return the second one.';
      if (!near(a.refund, this.want.refund)) return 'The orders are right, but not the money. For each of those orders, give back one payment.';
    },
    thanks: 'All six payments go back today, before most people even notice. You saved us some very angry phone calls.',
    hints: ['Every order should appear once in the payments. You are looking for order numbers that appear again.', 'In SQL, GROUP BY order_id puts the payments of one order together, and HAVING COUNT(*) > 1 keeps only the repeated ones. HAVING is like WHERE, but for groups.', `Spreadsheet: in F2 type =COUNTIF(B$2:B2,B2) and fill it down. A 2 marks the second payment. Then use COUNTIF and SUMIF on column F.`],
    sheet: { file: 'payments.xlsx', cells: { F2: '=COUNTIF(B$2:B2,B2)', H2: `=COUNTIF(F2:F${N.pays},2)`, H3: `=SUMIF(F2:F${N.pays},2,E2:E${N.pays})` }, fill: { c1: 5, c2: 5, r1: 1, r2: N.pays - 1 } },
    sql: 'SELECT COUNT(*) AS orders, SUM(amount) AS refund\nFROM (\n  SELECT order_id, MIN(amount) AS amount\n  FROM payments\n  GROUP BY order_id\n  HAVING COUNT(*) > 1\n);',
  },

  draft: {
    day: 4, title: 'Something is wrong in this report', from: 'hannah', priority: 'High', due: 660, files: ['draft_report.xlsx'],
    body: ['Good morning. The directors want the December report today. Somebody started it last week, and the total does not match what Finance has.', 'I think one of the formulas in column E is wrong. Which cell is it, and what should the total sales be?', 'The daily sales in columns A and B are correct. I checked those myself.'],
    fields: [{ key: 'cell', label: 'Cell with the mistake', type: 'cell' }, { key: 'total', label: 'Correct total sales (RM)', type: 'number' }],
    want: { cell: 'E2', total: all },
    check(a) {
      if (near(a.total, draftTotal)) return 'That is the total that is already in the report. It is too low. Does the formula include every day of December?';
      if (a.cell !== this.want.cell) return 'That one looks fine to me. Click each formula in column E and compare the first and last row it uses.';
      if (!near(a.total, this.want.total)) return 'You found the right cell, but this is not the total I expect. Correct the formula, and check that it covers all 31 days.';
    },
    thanks: 'Two days were missing, and nobody noticed. A report can look perfect and still be wrong. Well done for reading the formulas.',
    hints: ['A formula can give a number without any error and still be wrong. Click on each one and read it in the formula bar.', 'December has 31 days, and the headings are in row 1. So which row is the last day in?', 'Compare the end of each range. Three formulas stop at B32, but one stops earlier. Change it and look at the new total.'],
    sheet: { file: 'draft_report.xlsx', cells: { E2: '=SUM(B2:B32)' } },
    sql: "SELECT SUM(total) AS sales\nFROM orders\nWHERE order_date < '2027-01-01'\n  AND status <> 'Cancelled';",
  },
  report: {
    day: 4, project: true, title: 'The December report', from: 'hannah', priority: 'High', due: 960, files: ['december_orders.xlsx', 'december_items.xlsx'],
    body: ['This is the last job of the week, and it brings everything together. The directors read this page, so every number must be right.', 'I need December\'s total sales, the number of orders, the percentage of all December orders that were cancelled, our best state by sales, and our best-selling product by units. Leave out cancelled orders everywhere except in the percentage.', 'Then tell them one thing we should do next. Choose the one that this week\'s work supports. You found some of these answers already, so look back at your emails.'],
    fields: [{ key: 'sales', label: 'Total sales (RM)', type: 'number' }, { key: 'orders', label: 'Number of orders', type: 'number' }, { key: 'cancelled', label: 'Cancelled orders (%)', type: 'number' }, { key: 'state', label: 'Best state by sales', type: 'state' }, choice('product', 'Best-selling product', PRODUCTS), choice('next', 'What we should do next', NEXT)],
    want: { sales: all, orders: good.length, cancelled: cents(lost), state: states[0][0], product: units[0][0], next: NEXT[0] }, loose: { cancelled: 0.06 },
    check(a) {
      if (!near(a.sales, this.want.sales)) return 'The total sales do not match. You worked out the correct total this morning.';
      if (a.orders !== this.want.orders) return a.orders === dec.length ? 'That is every order, with the cancelled ones too. The directors want the orders behind the sales.' : 'The number of orders does not match the sales. Count December orders that were not cancelled.';
      if (near(a.cancelled, (dec.length - good.length) / good.length * 100, 0.06)) return 'Close. The percentage should be out of all the December orders, and that includes the cancelled ones.';
      if (!near(a.cancelled, lost, 0.06)) return 'The cancelled percentage is not right. Divide the cancelled orders by all December orders, then multiply by 100. One decimal place is fine.';
      if (a.state !== this.want.state) return 'The best state by sales is not that one. You checked this for me on Monday.';
      if (a.product !== this.want.product) return 'The best-selling product is not that one. Siti asked you about it on Tuesday.';
      if (a.next !== this.want.next) return 'The numbers are all right. But does our data support that step? Think about what Marcus and Siti found out this week.';
    },
    thanks: 'This is ready for the directors. The numbers are right, and the next step comes from the data and not from a guess. That is what an analyst does.',
    hints: ['You have answered most of this already. Open your emails from Monday and Tuesday, and from this morning.', 'For the percentage, count the cancelled orders and divide by all the orders in December. For the next step, think about the complaints on Wednesday and the couriers on Thursday.', `Use =COUNTIF(E2:E${N.dec},"Cancelled")/COUNTA(E2:E${N.dec})*100 in december_orders.xlsx. The late deliveries were in Kuala Lumpur, and one courier was much slower than the others.`],
    sheet: { file: 'december_orders.xlsx', cells: { H9: `=SUMIF(E2:E${N.dec},"<>Cancelled",F2:F${N.dec})`, H10: `=COUNTIF(E2:E${N.dec},"<>Cancelled")`, H11: `=COUNTIF(E2:E${N.dec},"Cancelled")/COUNTA(E2:E${N.dec})*100` } },
    sql: "SELECT SUM(CASE WHEN status <> 'Cancelled' THEN total END) AS sales,\n       SUM(status <> 'Cancelled') AS orders,\n       100.0 * SUM(status = 'Cancelled') / COUNT(*) AS cancelled\nFROM orders\nWHERE order_date < '2027-01-01';",
  },
};

// What each day brings. `after` says what arrives once that many tasks are finished.
export const DAYS = [
  { name: 'Monday', date: 'Mon 4 Jan 2027', start: ['weekend'], after: { 1: ['stock', 'stuck'], 2: ['states'] }, news: { 1: ['returns', 'priya', 'Returns are now 30 days', ['From today, customers have 30 days to return something instead of 14. Customer Service has the full details.', 'There is nothing you need to do.']] } },
  { name: 'Tuesday', date: 'Tue 5 Jan 2027', start: ['newcust'], after: { 1: ['bestseller', 'bigorders'], 2: ['topcust'] }, hello: ['tue', 'arif', 'A tip for today', ['Good morning! You did well yesterday.', 'Today\'s questions are easier in the database than they look. Write the smallest query that shows you something, run it, and then add one more line. I still work like that.', 'From today, Hannah also looks at how tidy your work is. Give your numbers a name, so other people know what they are looking at. The Handbook has a page about it.']] },
  { name: 'Wednesday', date: 'Wed 6 Jan 2027', start: ['signups'], after: { 1: ['arrivals', 'complaints'], 2: ['paycheck'] }, hello: ['wed', 'hannah', 'Messy lists today', ['Good morning. Today you get lists that people typed by hand, so expect mistakes in them.', 'Look at the data before you count anything. Your spreadsheet now has two more buttons, Replace and Remove repeats. The database has two new tables, signups and complaints, and Finance shared the payments.']] },
  { name: 'Thursday', date: 'Thu 7 Jan 2027', start: ['couriers'], after: { 1: ['category', 'never'], 2: ['twice'] }, hello: ['thu', 'arif', 'Connecting things', ['Morning! Yesterday was hard, and you got through it.', 'Most questions today need two lists together. Before you write anything, ask yourself which number they share. That is where you connect them.', 'The couriers\' records are now in the database, in the deliveries table.']] },
  { name: 'Friday', date: 'Fri 8 Jan 2027', start: ['draft'], after: { 1: ['report'] }, hello: ['fri', 'priya', 'Your last day this week', ['Good morning, {name}. Your first week ends today.', 'When you finish your work, Hannah will go through the whole week with you. She will also tell you what happens next.']] },
];
