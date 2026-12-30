// DataCorp's records. The same numbers every time, and every spreadsheet comes from the same tables as the database.
let seed = 20270104; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, pick = a => a[rnd() * a.length | 0], between = (a, b) => a + (rnd() * (b - a + 1) | 0);
const weigh = pairs => { let n = rnd() * pairs.reduce((s, p) => s + p[1], 0); return pairs.find(p => (n -= p[1]) < 0)[0]; };
const STATES = [['Selangor', 34], ['Kuala Lumpur', 18], ['Johor', 15], ['Penang', 12], ['Perak', 8], ['Sabah', 7], ['Sarawak', 6]];
const FIRST = 'Aisyah,Amirul,Chong Wei,Devi,Farid,Grace,Hafiz,Izzati,Jason,Kavitha,Li Ting,Mei Yee,Nabila,Naim,Priya,Rajesh,Sofea,Suresh,Syafiq,Wei Jie,Xin Yi,Yusof,Zara,Daniel,Melissa,Arvind,Hui Min,Khairul,Nurul,Vincent'.split(',');
const LAST = 'Abdullah,Tan,Lim,Rahman,Kumar,Ismail,Wong,Ng,Hassan,Nair,Lee,Osman,Goh,Yusoff,Pillai,Chua,Ibrahim,Teoh,Aziz,Raj'.split(',');
const GOODS = [['Lighting', 'Northlamp Supply', [['Desk lamp', 59.9], ['Floor lamp', 149], ['Clip light', 29.9], ['Night light', 19.9], ['LED bulb pack', 24.5], ['Lampshade', 39.9]]], ['Kitchen', 'Dapur Trading', [['Rice cooker', 129], ['Chopping board', 32.5], ['Knife set', 89], ['Steel pot', 74.9], ['Lunch box', 27.9], ['Water bottle', 35], ['Storage jars', 45.9]]], ['Bedroom', 'Selesa Textiles', [['Pillow', 42], ['Bed sheet set', 99.9], ['Blanket', 79], ['Bedside table', 189], ['Laundry basket', 38.5], ['Curtains', 119]]], ['Office', 'Kerja Furniture', [['Office chair', 329], ['Standing desk', 799], ['Bookshelf', 249], ['Monitor stand', 69.9], ['Drawer unit', 179], ['Whiteboard', 95], ['Cable box', 26.9]]], ['Storage', 'Kerja Furniture', [['Shoe rack', 64.9], ['Wall hooks', 14.9], ['Plastic drawers', 109], ['Clothes rack', 84.5], ['Storage box', 22.9], ['Vacuum bags', 18.9]]]];

const products = []; for (const [category, supplier, items] of GOODS) for (const [name, price] of items) {
  const min_stock = between(2, 12) * 5, target_stock = min_stock * between(2, 4), n = products.length;
  products.push({ product_id: 101 + n, product_name: name, category, supplier, price, in_stock: n % 7 === 3 ? min_stock : rnd() < 0.3 ? between(0, min_stock - 1) : min_stock + between(1, 60), min_stock, target_stock });
}
const customers = Array.from({ length: 160 }, (_, i) => { const f = pick(FIRST), l = pick(LAST), m = between(1, 11); return { customer_id: 2001 + i, customer_name: `${f} ${l}`, state: weigh(STATES), joined: `2026-${String(m).padStart(2, '0')}-${String(between(1, 28)).padStart(2, '0')}` }; });
const employees = [['Hannah Lim', 'Operations Manager', 'Operations', null], ['Arif Rahman', 'Senior Analyst', 'Operations', 1], ['Priya Nair', 'HR Manager', 'People', null], ['Daniel Wong', 'Sales Director', 'Sales', null], ['Siti Zulaikha', 'Warehouse Lead', 'Warehouse', 1], ['Marcus Teo', 'Customer Service Lead', 'Customer Service', 1], ['Mei Ling Tan', 'Finance Manager', 'Finance', null]].map(([employee_name, job_title, department, manager_id], i) => ({ employee_id: i < 6 ? i + 1 : i + 2, employee_name, job_title, department, manager_id }));

const orders = [], order_items = [];
const STUCK = { '2026-12-19': 1, '2026-12-22': 1, '2026-12-27': 2, '2026-12-29': 1, '2026-12-30': 2 }; // orders nobody has sent
for (let d = 0; d < 34; d++) {
  const date = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10), weekend = date > '2027-01-01', count = weekend ? 21 : between(9, 14);
  for (let i = 0; i < count; i++) {
    const c = pick(customers), order_id = 50001 + orders.length; let total = 0;
    for (let j = between(1, 3); j > 0; j--) { const p = pick(products), quantity = between(1, 2) * (c.state === 'Johor' && rnd() < 0.45 ? 4 : 1); order_items.push({ item_id: order_items.length + 1, order_id, product_id: p.product_id, quantity, unit_price: p.price }); total += quantity * p.price; }
    const status = rnd() < 0.11 ? 'Cancelled' : i < (STUCK[date] ?? 0) ? 'Processing' : date > '2026-12-31' ? pick(['Processing', 'Shipped', 'Processing']) : date > '2026-12-28' ? pick(['Shipped', 'Delivered']) : 'Delivered';
    orders.push({ order_id, order_date: date, customer_id: c.customer_id, status, total: Math.round(total * 100) / 100 });
  }
}

const plus = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10), LAST_DAY = '2027-01-03', early = (a, b) => a < b ? a : b;
const COURIERS = [['Kilat Express', 1, 3], ['Lorong Logistics', 2, 4], ['Merpati Courier', 3, 7]];
const deliveries = orders.filter(o => o.status === 'Shipped' || o.status === 'Delivered').map((o, i) => { const [courier, a, b] = pick(COURIERS), shipped_on = early(plus(o.order_date, between(1, 2)), LAST_DAY); return { delivery_id: 70001 + i, order_id: o.order_id, courier, shipped_on, delivered_on: o.status === 'Delivered' ? early(plus(shipped_on, between(a, b)), LAST_DAY) : null }; });
// Payments: a few weekend ones never arrived, one is short, and a few December orders were charged twice
const payments = [], pay = (o, amount = o.total) => payments.push({ payment_id: 90001 + payments.length, order_id: o.order_id, paid_on: o.order_date, method: pick(['Card', 'Online banking', 'E-wallet']), amount });
{ const good = orders.filter(o => o.status !== 'Cancelled'), dec = good.filter(o => o.order_date < '2027-01-01'), week = good.filter(o => o.order_date > '2027-01-01'), twice = new Set([20, 77, 131, 204, 262, 301].map(i => dec[i])), missing = new Set([5, 16, 24, 33].map(i => week[i]));
  for (const o of good) { if (missing.has(o)) continue; pay(o, o === week[11] ? Math.round((o.total - 20) * 100) / 100 : o.total); if (twice.has(o)) pay(o); } }
// Lists typed by people, so the same thing is written in different ways
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = between(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const signups = (() => { const used = new Set(), people = []; while (people.length < 58) { const name = `${pick(FIRST)} ${pick(LAST)}`; if (!used.has(name)) { used.add(name); people.push({ full_name: name, email: name.toLowerCase().replace(/ /g, '.') + '@example.com', interest: pick(['Kitchen', 'Lighting', 'Office', 'Bedroom']) }); } }
  const again = people.slice(0, 15).map((p, i) => ({ ...p, email: i < 6 ? p.email : i < 11 ? ' ' + p.email : p.email.toUpperCase() + ' ' })); return shuffle([...people, ...again]).map((p, i) => ({ signup_id: i + 1, ...p })); })();
const complaints = (() => { const said = [['Kuala Lumpur', 5], ['KL', 6], ['K.L.', 3], ['kuala lumpur ', 3], ['Selangor', 11], ['selangor', 2], ['Johor', 7], ['Penang', 4], ['Pulau Pinang', 3], ['Perak', 3], ['Sabah', 2]].flatMap(([state, n]) => Array.from({ length: n }, (_, i) => ({ state, reason: /^k/i.test(state) ? (i % 2 ? pick(['Damaged item', 'Wrong item']) : 'Late delivery') : pick(['Late delivery', 'Damaged item', 'Damaged item', 'Wrong item', 'Missing parts']) }))); return shuffle(said).map((c, i) => ({ complaint_id: 301 + i, received: `2026-12-${String(8 + (i / 2.2 | 0)).padStart(2, '0')}`, ...c })); })();
const arriving = Array.from({ length: 26 }, () => { const p = pick(products), d = between(4, 19), iso = `2027-01-${String(d).padStart(2, '0')}`; return [p.supplier, p.product_name, between(2, 14), iso, pick([iso, `${String(d).padStart(2, '0')}/01/2027`, `${d} Jan 2027`])]; });
export const arrivals = arriving.map(([supplier, product, boxes, date]) => ({ supplier, product, boxes, date }));
export const tables = { customers, employees, order_items, orders, products, signups, complaints, payments, deliveries };
const stateOf = Object.fromEntries(customers.map(c => [c.customer_id, c]));
const table = (heads, rows) => [heads, ...rows], byId = Object.fromEntries(products.map(p => [p.product_id, p])), orderOf = Object.fromEntries(orders.map(o => [o.order_id, o])), december = orders.filter(o => o.order_date < '2027-01-01'), weekendPaid = payments.filter(p => p.paid_on > '2027-01-01'), weekendSold = orders.filter(o => o.order_date > '2027-01-01' && o.status !== 'Cancelled');
const listed = shuffle([...weekendPaid]);
export const DAILY = Array.from({ length: 31 }, (_, i) => { const day = `2026-12-${String(i + 1).padStart(2, '0')}`; return [day, Math.round(december.filter(o => o.order_date === day && o.status !== 'Cancelled').reduce((s, o) => s + o.total, 0) * 100) / 100]; });
// `day` is when a file first appears: 0 is Monday
export const workbooks = {
  'customers.xlsx': { folder: 'Sales', day: 1, rows: table(['Customer ID', 'Customer', 'State', 'Joined'], customers.map(c => Object.values(c))) },
  'december_items.xlsx': { folder: 'Warehouse', day: 1, rows: table(['Order', 'Date', 'Product', 'Category', 'Status', 'Quantity', 'Unit price'], order_items.filter(i => orderOf[i.order_id].order_date < '2027-01-01').map(i => [i.order_id, orderOf[i.order_id].order_date, byId[i.product_id].product_name, byId[i.product_id].category, orderOf[i.order_id].status, i.quantity, i.unit_price])) },
  'december_customers.xlsx': { folder: 'Sales', day: 1, rows: table(['Order', 'Customer ID', 'Customer', 'Status', 'Total'], december.map(o => [o.order_id, o.customer_id, stateOf[o.customer_id].customer_name, o.status, o.total])) },
  'signups.xlsx': { folder: 'Sales', day: 2, rows: table(['No', 'Name', 'Email', 'Interested in'], signups.map(x => [x.signup_id, x.full_name, x.email, x.interest])) },
  'arrivals.xlsx': { folder: 'Warehouse', day: 2, rows: table(['Supplier', 'Product', 'Boxes', 'Arriving'], arriving.map(([a, b, n, , d]) => [a, b, n, d])) },
  'complaints.xlsx': { folder: 'Customer Service', day: 2, rows: table(['No', 'Received', 'State', 'Reason'], complaints.map(c => [c.complaint_id, c.received, c.state, c.reason])) },
  'payment_check.xlsx': { folder: 'Finance', day: 2, rows: table(['Order', 'Total', '', 'Paid order', 'Amount paid'], weekendSold.map((o, i) => [o.order_id, o.total, '', ...(listed[i] ? [listed[i].order_id, listed[i].amount] : ['', ''])])) },
  'deliveries.xlsx': { folder: 'Warehouse', day: 3, rows: table(['Order', 'Courier', 'Shipped', 'Delivered'], deliveries.map(d => [d.order_id, d.courier, d.shipped_on, d.delivered_on])) },
  'payments.xlsx': { folder: 'Finance', day: 3, rows: table(['Payment', 'Order', 'Paid on', 'Method', 'Amount'], payments.map(p => Object.values(p))) },
  'customer_check.xlsx': { folder: 'Sales', day: 3, rows: table(['Customer ID', 'Customer', 'State', '', 'Order', 'Ordered by'], orders.map((o, i) => [...(customers[i] ? [customers[i].customer_id, customers[i].customer_name, customers[i].state] : ['', '', '']), '', o.order_id, o.customer_id])) },
  'draft_report.xlsx': { folder: 'Sales', day: 4, rows: table(['Day', 'Sales', '', 'December report', ''], DAILY.map((d, i) => [...d, '', ...([['Total sales', '=SUM(B2:B30)'], ['Average for one day', '=AVERAGE(B2:B32)'], ['Best day', '=MAX(B2:B32)'], ['Days under RM 2,000', '=COUNTIF(B2:B32,"<2000")']][i] ?? ['', ''])])) },
  'weekend_orders.xlsx': { folder: 'Sales', rows: table(['Order', 'Date', 'Customer', 'State', 'Status', 'Total'], orders.filter(o => o.order_date >= '2027-01-02').map(o => [o.order_id, o.order_date, stateOf[o.customer_id].customer_name, stateOf[o.customer_id].state, o.status, o.total])) },
  'stock_count.xlsx': { folder: 'Warehouse', rows: table(['Product ID', 'Product', 'Supplier', 'In stock', 'Minimum', 'Target'], products.map(p => [p.product_id, p.product_name, p.supplier, p.in_stock, p.min_stock, p.target_stock])) },
  'december_orders.xlsx': { folder: 'Sales', rows: table(['Order', 'Date', 'Customer', 'State', 'Status', 'Total'], orders.filter(o => o.order_date < '2027-01-01').map(o => [o.order_id, o.order_date, stateOf[o.customer_id].customer_name, stateOf[o.customer_id].state, o.status, o.total])) },
};
const sql = v => v === null ? 'NULL' : typeof v === 'number' ? v : `'${String(v).replace(/'/g, "''")}'`;
export const TYPES = { customers: 'customer_id INTEGER PRIMARY KEY, customer_name TEXT, state TEXT, joined TEXT', employees: 'employee_id INTEGER PRIMARY KEY, employee_name TEXT, job_title TEXT, department TEXT, manager_id INTEGER REFERENCES employees', products: 'product_id INTEGER PRIMARY KEY, product_name TEXT, category TEXT, supplier TEXT, price REAL, in_stock INTEGER, min_stock INTEGER, target_stock INTEGER', orders: 'order_id INTEGER PRIMARY KEY, order_date TEXT, customer_id INTEGER REFERENCES customers, status TEXT, total REAL', order_items: 'item_id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders, product_id INTEGER REFERENCES products, quantity INTEGER, unit_price REAL', signups: 'signup_id INTEGER PRIMARY KEY, full_name TEXT, email TEXT, interest TEXT', complaints: 'complaint_id INTEGER PRIMARY KEY, received TEXT, state TEXT, reason TEXT', payments: 'payment_id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders, paid_on TEXT, method TEXT, amount REAL', deliveries: 'delivery_id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders, courier TEXT, shipped_on TEXT, delivered_on TEXT' };
export const TABLE_DAY = { signups: 2, complaints: 2, payments: 2, deliveries: 3 }; // when a table first appears
export const seedSql = () => Object.keys(TYPES).map(t => `CREATE TABLE ${t} (${TYPES[t]});INSERT INTO ${t} VALUES ${tables[t].map(r => `(${Object.values(r).map(sql).join()})`).join()};`).join('\n');
