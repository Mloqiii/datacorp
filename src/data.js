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
const employees = [['Hannah Lim', 'Operations Manager', 'Operations', null], ['Arif Rahman', 'Senior Analyst', 'Operations', 1], ['Priya Nair', 'HR Manager', 'People', null], ['Daniel Wong', 'Sales Director', 'Sales', null], ['Siti Zulaikha', 'Warehouse Lead', 'Warehouse', 1], ['Marcus Teo', 'Customer Service Lead', 'Customer Service', 1]].map(([employee_name, job_title, department, manager_id], i) => ({ employee_id: i + 1, employee_name, job_title, department, manager_id }));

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
export const tables = { customers, employees, order_items, orders, products };
const stateOf = Object.fromEntries(customers.map(c => [c.customer_id, c]));
const table = (heads, rows) => [heads, ...rows];
export const workbooks = {
  'weekend_orders.xlsx': { folder: 'Sales', rows: table(['Order', 'Date', 'Customer', 'State', 'Status', 'Total'], orders.filter(o => o.order_date >= '2027-01-02').map(o => [o.order_id, o.order_date, stateOf[o.customer_id].customer_name, stateOf[o.customer_id].state, o.status, o.total])) },
  'stock_count.xlsx': { folder: 'Warehouse', rows: table(['Product ID', 'Product', 'Supplier', 'In stock', 'Minimum', 'Target'], products.map(p => [p.product_id, p.product_name, p.supplier, p.in_stock, p.min_stock, p.target_stock])) },
  'december_orders.xlsx': { folder: 'Sales', rows: table(['Order', 'Date', 'Customer', 'State', 'Status', 'Total'], orders.filter(o => o.order_date < '2027-01-01').map(o => [o.order_id, o.order_date, stateOf[o.customer_id].customer_name, stateOf[o.customer_id].state, o.status, o.total])) },
};
const sql = v => v === null ? 'NULL' : typeof v === 'number' ? v : `'${String(v).replace(/'/g, "''")}'`;
export const TYPES = { customers: 'customer_id INTEGER PRIMARY KEY, customer_name TEXT, state TEXT, joined TEXT', employees: 'employee_id INTEGER PRIMARY KEY, employee_name TEXT, job_title TEXT, department TEXT, manager_id INTEGER REFERENCES employees', products: 'product_id INTEGER PRIMARY KEY, product_name TEXT, category TEXT, supplier TEXT, price REAL, in_stock INTEGER, min_stock INTEGER, target_stock INTEGER', orders: 'order_id INTEGER PRIMARY KEY, order_date TEXT, customer_id INTEGER REFERENCES customers, status TEXT, total REAL', order_items: 'item_id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders, product_id INTEGER REFERENCES products, quantity INTEGER, unit_price REAL' };
export const seedSql = () => Object.keys(TYPES).map(t => `CREATE TABLE ${t} (${TYPES[t]});INSERT INTO ${t} VALUES ${tables[t].map(r => `(${Object.values(r).map(sql).join()})`).join()};`).join('\n');
