// Builds a fully connected demo database, dated relative to today.
import { APP_VERSION, DEFAULT_ROLES, NOTIFICATION_TYPES, EXPENSE_CATEGORIES, EGG_GRADES, STOCK_CATEGORIES } from '../../constants/index.js';
import { addDays, today, parseISO } from '../../utils/date.js';
import { programSchedule, standardWeight, stockMoves } from '../../services/calculations.js';
import * as M from './master.js';

const COLLECTIONS = ['flockEvents', 'dailyRecords', 'eggCollections', 'stockEntries', 'purchases', 'sales', 'payments', 'expenses', 'incomes', 'transfers', 'vaccinations', 'medications', 'observations', 'vetVisits', 'intakes', 'incubations', 'incubationLogs', 'chickOrders', 'feedBatches', 'attendance', 'leaves', 'shifts', 'salaries', 'maintenance', 'activity', 'readAlerts'];

export function buildSeed() {
  let state = 20260101;
  const rand = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  const between = (a, b) => a + rand() * (b - a);
  const int = (a, b) => Math.round(between(a, b));
  const T = today();
  const ago = (n) => addDays(T, -n);
  let seq = 0;
  const nid = (p) => `${p}_${++seq}`;

  const db = {
    version: APP_VERSION,
    company: { name: 'Rafiq Poultry Group', owner: 'Chaudhry Kamran Rafiq', phone: '042-35471220', email: 'accounts@rafiqpoultry.example', address: '18-B, Johar Town, Lahore', taxNo: 'NTN 0000000-0', logo: '' },
    settings: {
      currency: { code: 'PKR', symbol: 'Rs', decimals: 0 },
      mortalityThreshold: 0.25,
      modules: {},
      notifications: Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t, true])),
      theme: { accent: 'forest', density: 'comfortable' },
      invoiceNote: 'Thank you for your business. Goods once dispatched are subject to our standard terms.',
      lists: {
        farmTypes: ['Broiler', 'Layer', 'Breeder & Hatchery', 'Mixed'],
        ventilation: ['Tunnel ventilation', 'Evaporative cooling', 'Natural ventilation'],
        poultryTypes: ['Broiler', 'Layer', 'Breeder'],
        breedsBroiler: ['Ross 308', 'Cobb 500', 'Arbor Acres', 'Hubbard Classic'],
        breedsLayer: ['Hy-Line W-36', 'Lohmann LSL', 'Nick Chick', 'Hisex Brown'],
        breedsBreeder: ['Ross 308 PS', 'Cobb 500 PS', 'Hubbard PS'],
        feedCategories: ['Starter', 'Grower', 'Finisher', 'Layer', 'Breeder'],
        medicineCategories: ['Antibiotic', 'Anticoccidial', 'Vitamin', 'Supplement', 'Disinfectant'],
        units: ['kg', 'bag', 'ton', 'litre', 'pack', 'dose', 'pcs', 'egg', 'chick'],
        expenseCategories: [...EXPENSE_CATEGORIES],
        incomeCategories: ['Other income', 'Scrap sale', 'Rental income'],
        stockCategories: [...STOCK_CATEGORIES],
        departments: ['Farm Operations', 'Veterinary', 'Accounts', 'Stores', 'Hatchery', 'Administration'],
      },
    },
    farms: M.farms.map((x) => ({ ...x })),
    sheds: M.sheds.map((x) => ({ ...x })),
    warehouses: M.warehouses.map((x) => ({ ...x })),
    suppliers: M.suppliers.map((x) => ({ ...x })),
    customers: M.customers.map((x) => ({ ...x })),
    programs: M.programs.map((x) => ({ ...x })),
    roles: JSON.parse(JSON.stringify(DEFAULT_ROLES)),
    accounts: [
      { id: 'acc1', name: 'Cash in hand', type: 'Cash', number: '', opening: 1500000 },
      { id: 'acc2', name: 'HBL Current Account', type: 'Bank', number: '**** 4471', opening: 34000000 },
      { id: 'acc3', name: 'Meezan Operations Account', type: 'Bank', number: '**** 0926', opening: 6200000 },
    ],
  };
  COLLECTIONS.forEach((c) => { db[c] = []; });

  const HISTORY = 90;
  db.items = M.items.map(([id, sku, name, category, unit, cost, price, reorderLevel, warehouseId, supplierId, exp]) => ({
    id, sku, name, category, unit, cost, price, reorderLevel, warehouseId, supplierId,
    bagKg: category === 'Feed' ? 50 : null,
    subCategory: { itm_bst: 'Starter', itm_bgr: 'Grower', itm_bfn: 'Finisher', itm_lay: 'Layer', itm_brd: 'Breeder', itm_amox: 'Antibiotic', itm_tylo: 'Antibiotic', itm_vit: 'Vitamin', itm_tox: 'Supplement' }[id] || '',
    batchNo: exp ? `${sku.slice(0, 2)}${int(2400, 2699)}` : '',
    expiry: exp ? addDays(T, exp) : '',
    openingQty: 0, openingDate: ago(HISTORY),
  }));
  const item = Object.fromEntries(db.items.map((i) => [i.id, i]));

  /* ---------- flocks ---------- */
  // id, batch, name, farm, shed, type, breed, daysAgo, ageAtPlacement, qty, price, males, cycle
  const F = [
    ['fl1', 'BR-101', 'Raiwind Broiler 101', 'farm1', 'sh1', 'Broiler', 'Ross 308', 34, 0, 8600, 128, 0, 42],
    ['fl2', 'BR-102', 'Raiwind Broiler 102', 'farm1', 'sh2', 'Broiler', 'Cobb 500', 23, 0, 9000, 132, 0, 42],
    ['fl3', 'BR-103', 'Raiwind Broiler 103', 'farm1', 'sh3', 'Broiler', 'Ross 308', 11, 0, 9200, 135, 0, 42],
    ['fl4', 'LY-201', 'Faisalabad Layer 201', 'farm2', 'sh4', 'Layer', 'Hy-Line W-36', 80, 150, 5400, 980, 0, 560],
    ['fl5', 'LY-202', 'Faisalabad Layer 202', 'farm2', 'sh5', 'Layer', 'Lohmann LSL', 70, 220, 5200, 940, 0, 560],
    ['fl6', 'LY-203', 'Faisalabad Layer 203', 'farm2', 'sh6', 'Layer', 'Nick Chick', 85, 300, 4800, 860, 0, 560],
    ['fl7', 'BD-301', 'Chakwal Breeder 301', 'farm3', 'sh7', 'Breeder', 'Ross 308 PS', 78, 210, 3600, 1450, 340, 450],
    ['fl8', 'BD-302', 'Chakwal Breeder 302', 'farm3', 'sh8', 'Breeder', 'Cobb 500 PS', 66, 240, 3400, 1420, 320, 450],
    ['fl9', 'BR-098', 'Raiwind Broiler 098', 'farm1', 'sh2', 'Broiler', 'Ross 308', 68, 0, 8800, 125, 0, 42],
  ];
  db.flocks = F.map(([id, batchId, name, farmId, shedId, type, breed, d, ageAtPlacement, initialQty, chickPrice, males, cycleDays]) => ({
    id, batchId, name, farmId, shedId, type, breed, supplierId: 'sup3', placementDate: ago(d), ageAtPlacement, initialQty, chickPrice,
    males, females: type === 'Broiler' ? 0 : initialQty - males, cycleDays, status: id === 'fl9' ? 'Closed' : 'Active',
    closedDate: id === 'fl9' ? ago(26) : '', accountId: 'acc2', notes: '',
  }));

  const live = {};
  const eggRate = { fl4: 0.9, fl5: 0.865, fl6: 0.8, fl7: 0.66, fl8: 0.63 };
  db.flocks.forEach((f) => {
    live[f.id] = f.initialQty;
    const start = F.find((x) => x[0] === f.id)[7];
    const end = f.id === 'fl9' ? 27 : 0;
    for (let d = start; d >= end; d -= 1) {
      // Two flocks are intentionally missing today's entry.
      if (d === 0 && (f.id === 'fl3' || f.id === 'fl6')) continue;
      const date = ago(d);
      const age = start - d + f.ageAtPlacement;
      const n = live[f.id];
      let rate = f.type === 'Broiler' ? (age < 7 ? 0.0011 : 0.00045) : f.type === 'Layer' ? 0.00012 : 0.00022;
      let dead = Math.round(n * rate * between(0.5, 1.5));
      if (f.id === 'fl2' && d === 1) dead = Math.round(n * 0.0038);
      const culled = rand() < (f.type === 'Broiler' ? 0.18 : 0.08) ? int(1, 4) : 0;
      const perBird = f.type === 'Broiler' ? Math.max(14, 11 + 4.4 * age) : f.type === 'Layer' ? 108 : 158;
      const feedKg = Math.round((n * perBird * between(0.97, 1.03)) / 1000);
      const feedItemId = f.type === 'Layer' ? 'itm_lay' : f.type === 'Breeder' ? 'itm_brd' : age <= 10 ? 'itm_bst' : age <= 24 ? 'itm_bgr' : 'itm_bfn';
      const weigh = f.type === 'Broiler' ? age > 0 && (age % 7 === 0 || d === 1) : age % 7 === 0;
      const base = f.type === 'Broiler' ? standardWeight(age) : f.type === 'Layer' ? 1560 + Math.min(200, (age - 150) * 0.8) : 3350 + (age - 210) * 3;
      db.dailyRecords.push({
        id: nid('day'), date, flockId: f.id, farmId: f.farmId, shedId: f.shedId, dead, culled, deadMales: f.type === 'Breeder' && dead > 2 ? 1 : 0,
        transferIn: 0, transferOut: 0, feedItemId, feedKg, feedCost: item[feedItemId].cost,
        water: Math.round(feedKg * between(1.8, 2.2)), temp: Number(between(f.type === 'Broiler' ? Math.max(22, 32 - age * 0.3) : 21, f.type === 'Broiler' ? Math.max(24, 34 - age * 0.3) : 25).toFixed(1)),
        humidity: int(55, 68), avgWeight: weigh ? Math.round(base * between(0.965, 1.015)) : 0,
        uniformity: weigh && f.type === 'Breeder' ? int(79, 88) : 0, notes: dead > n * 0.003 ? 'Elevated mortality. Veterinarian informed.' : '',
      });
      live[f.id] -= dead + culled;

      if (f.type !== 'Broiler') {
        const hens = live[f.id] - f.males;
        const total = Math.round(hens * eggRate[f.id] * between(0.975, 1.02));
        const cracked = Math.round(total * between(0.012, 0.022));
        const damaged = Math.round(total * between(0.003, 0.007));
        const rejected = Math.round(total * between(0.004, 0.009));
        const good = total - cracked - damaged - rejected;
        const row = { id: nid('egg'), date, flockId: f.id, farmId: f.farmId, small: 0, medium: 0, large: 0, xl: 0, hatching: 0, table: 0, cracked, damaged, rejected, avgWeight: Number(between(f.type === 'Layer' ? 59 : 62, f.type === 'Layer' ? 63 : 66).toFixed(1)) };
        if (f.type === 'Layer') {
          row.small = Math.round(good * 0.08); row.medium = Math.round(good * 0.27); row.xl = Math.round(good * 0.17);
          row.large = good - row.small - row.medium - row.xl;
        } else {
          row.hatching = Math.round(good * 0.93);
          row.table = good - row.hatching;
        }
        db.eggCollections.push(row);
      }
    }
  });

  /* ---------- documents ---------- */
  const counters = { INV: 1000, PI: 500, PO: 80 };
  const docNo = (p) => `${p}-${++counters[p]}`;
  const pay = (party, partyId, docId, date, amount, method) => {
    if (amount <= 0) return;
    db.payments.push({ id: nid('pay'), party, partyId, docId, date, amount: Math.round(amount), method, accountId: method === 'Cash' ? 'acc1' : 'acc2' });
  };
  const sale = (date, customerId, farmId, lines, paidShare, method = 'Bank transfer') => {
    const s = { id: nid('sal'), no: '', date, customerId, farmId, lines, discount: 0, delivery: date >= ago(1) ? 'Dispatched' : 'Delivered', vehicle: '', notes: '', returns: [] };
    db.sales.push(s);
    const total = lines.reduce((t, l) => t + l.qty * l.price, 0);
    pay('customer', customerId, s.id, date, total * paidShare, method);
    return s;
  };
  const purchase = (date, supplierId, farmId, warehouseId, lines, paidShare, status = 'Received') => {
    const p = { id: nid('pur'), no: '', date, supplierId, farmId, warehouseId, lines, discount: 0, status, notes: '', returns: [] };
    db.purchases.push(p);
    const total = lines.reduce((t, l) => t + l.qty * l.price, 0);
    if (status === 'Received') pay('supplier', supplierId, p.id, date, total * paidShare, 'Bank transfer');
  };
  const share = (d) => (d > 20 ? 1 : d > 9 ? (rand() < 0.8 ? 1 : 0.6) : rand() < 0.5 ? 1 : rand() < 0.5 ? 0.5 : 0);

  // Closed broiler flock: harvest over two days.
  let remaining = live.fl9;
  [[27, 'cus3', 0.55], [26, 'cus4', 1]].forEach(([d, cus, part]) => {
    const birds = Math.round(remaining * part);
    remaining -= birds;
    const kg = Math.round((birds * standardWeight(68 - d) * 0.975) / 1000);
    sale(ago(d), cus, 'farm1', [{ type: 'Live birds', description: 'Live broiler, farm gate', flockId: 'fl9', birds, qty: kg, unit: 'kg', price: 418, discount: 0 }], d === 27 ? 1 : 0.85);
  });

  // Egg dispatches every two days.
  const eggBuyers = ['cus1', 'cus2', 'cus1', 'cus6'];
  const stock = {};
  let n = 0;
  for (let d = 85; d >= 0; d -= 1) {
    db.eggCollections.filter((e) => e.date === ago(d)).forEach((e) => EGG_GRADES.forEach(([k, , id]) => { stock[id] = (stock[id] || 0) + e[k]; }));
    if (d % 2 === 1) {
      const lines = EGG_GRADES.map(([, label, id]) => {
        const trays = Math.max(0, Math.floor(((stock[id] || 0) * 0.92) / 30));
        stock[id] -= trays * 30;
        return { type: 'Eggs', description: `Eggs: ${label}`, itemId: id, qty: trays, unit: 'tray', price: item[id].price * 30, discount: 0 };
      }).filter((l) => l.qty > 0);
      if (lines.length) sale(ago(d), eggBuyers[n++ % eggBuyers.length], 'farm2', lines, share(d), n % 5 === 0 ? 'Cash' : 'Bank transfer');
    }
  }

  /* ---------- hatchery ---------- */
  db.machines = [
    ...[1, 2, 3, 4, 5, 6].map((i) => ({ id: `mac${i}`, code: `SET-0${i}`, type: 'Setter', capacity: 19200, temp: 37.6, humidity: 55, status: i === 6 ? 'Under maintenance' : 'Operational' })),
    ...[1, 2].map((i) => ({ id: `mac${6 + i}`, code: `HAT-0${i}`, type: 'Hatcher', capacity: 19200, temp: 37.0, humidity: 68, status: 'Operational' })),
  ];
  const hatchStock = [];
  let b = 0;
  for (let d = 62; d >= 1; d -= 4) {
    b += 1;
    let eggsSet = 0;
    const intakeIds = [];
    ['fl7', 'fl8'].forEach((flockId) => {
      const qty = Math.round(int(5200, 5800) / 10) * 10;
      const id = nid('int');
      db.intakes.push({ id, code: `EI-${String(db.intakes.length + 1).padStart(3, '0')}`, date: ago(d + 1), flockId, farmId: 'farm3', source: 'Own breeder flock', qty, room: 'Egg Room 1', temp: 17.5, cost: 0 });
      intakeIds.push([id, qty]);
      eggsSet += qty;
    });
    intakeIds.forEach(([intakeId, qty], idx) => {
      const set = qty - 120;
      const infertile = d <= 62 && d >= 8 ? Math.round(set * between(0.06, 0.1)) : null;
      const hatched = d >= 22;
      const transferred = d >= 19 && infertile !== null;
      const chicks = hatched ? Math.round((set - infertile) * between(0.89, 0.93)) : 0;
      const batch = {
        id: nid('inc'), code: `HB-${String(b).padStart(2, '0')}${'AB'[idx]}`, intakeId, setDate: ago(d), eggsSet: set, setterId: `mac${(b % 5) + 1}`,
        candlingDate: infertile !== null ? ago(d - 8) : '', infertile, earlyDead: infertile !== null ? Math.round(set * 0.015) : null,
        transferDate: transferred ? ago(d - 18) : '', transferred: transferred ? set - infertile - Math.round(set * 0.015) : null, hatcherId: transferred ? `mac${7 + (b % 2)}` : '',
        hatchDate: hatched ? ago(d - 21) : '', gradeA: hatched ? Math.round(chicks * 0.965) : null, gradeB: hatched ? chicks - Math.round(chicks * 0.965) : null,
        rejected: hatched ? int(60, 140) : null,
      };
      db.incubations.push(batch);
      if (hatched) hatchStock.push({ date: batch.hatchDate, chicks });
      if (!hatched) {
        [0, 1, 2].forEach((k) => db.incubationLogs.push({ id: nid('log'), batchId: batch.id, date: ago(Math.max(0, d - k)), temp: Number(between(37.4, 37.8).toFixed(1)), humidity: int(53, 58), turning: 'Hourly', note: 'Normal' }));
      }
    });
  }
  hatchStock.forEach((h, i) => {
    const qty = i >= hatchStock.length - 1 ? h.chicks - 600 : h.chicks;
    const d = Math.round((parseISO(T) - parseISO(h.date)) / 86400000);
    sale(h.date, i % 3 === 0 ? 'cus6' : 'cus5', 'farm3', [{ type: 'Chicks', description: 'Day-old broiler chicks, grade A/B', itemId: 'itm_chicks', qty, unit: 'chick', price: 132, discount: 0 }], share(d));
  });

  // Breeder table eggs and surplus hatching eggs.
  const surplus = {};
  stockMoves({ ...db }).filter((m) => m.itemId === 'egg_hatching' || m.itemId === 'egg_table').forEach((m) => {
    surplus[`${m.itemId}`] ||= [];
    surplus[m.itemId].push(m);
  });
  const sold = { egg_hatching: 0, egg_table: 0 };
  for (let d = 56; d >= 3; d -= 7) {
    const lines = ['egg_hatching', 'egg_table'].map((id) => {
      const onHand = (surplus[id] || []).filter((m) => m.date <= ago(d)).reduce((t, m) => t + m.qty, 0) - sold[id];
      const trays = Math.max(0, Math.floor((onHand - (id === 'egg_hatching' ? 9000 : 0)) / 30));
      sold[id] += trays * 30;
      return { type: 'Eggs', description: item[id].name, itemId: id, qty: trays, unit: 'tray', price: item[id].price * 30, discount: 0 };
    }).filter((l) => l.qty > 0);
    if (lines.length) sale(ago(d), 'cus2', 'farm3', lines, share(d));
  }
  sale(ago(12), 'cus6', 'farm1', [{ type: 'Feed', description: 'Broiler Grower Pellets', itemId: 'itm_bgr', qty: 20, unit: 'bag', price: 7500, discount: 0 }], 1, 'Cash');
  sale(ago(6), 'cus6', 'farm1', [{ type: 'Other', description: 'Poultry litter (bagged)', itemId: 'itm_litter', qty: 450, unit: 'pcs', price: 180, discount: 0 }], 1, 'Cash');
  db.items.find((i) => i.id === 'itm_litter').openingQty = 900;

  /* ---------- vaccinations & health ---------- */
  db.flocks.forEach((f) => {
    const program = db.programs.find((p) => p.type === f.type);
    programSchedule(program, f, 60).forEach((v) => {
      const past = v.dueDate < ago(0);
      const overdue = f.id === 'fl7' && past && v.dueDate > ago(12);
      const done = past && !overdue && (f.status !== 'Closed' || v.dueDate <= f.closedDate);
      if (f.status === 'Closed' && !done) return;
      const birds = f.initialQty;
      db.vaccinations.push({ id: nid('vac'), ...v, status: done ? 'Done' : 'Scheduled', doneDate: done ? v.dueDate : '', qtyUsed: done ? birds : 0, unitCost: done ? item[v.itemId].cost : 0, administeredBy: done ? 'Dr. Ayesha Siddiqui' : '' });
    });
  });
  if (!db.vaccinations.some((v) => v.status !== 'Done' && v.dueDate < T)) {
    db.vaccinations.push({ id: nid('vac'), flockId: 'fl7', programId: 'prg3', vaccine: 'ND Lasota', itemId: 'itm_las', method: 'Spray', dueDate: ago(3), status: 'Scheduled' });
  }
  [['fl1', 18, 'itm_amox', 8, '20 mg per kg body weight', 'Drinking water', 5, 7, 'Respiratory signs'],
    ['fl2', 1, 'itm_vit', 4, '1 ml per 4 litres', 'Drinking water', 3, 0, 'Stress support'],
    ['fl4', 9, 'itm_tylo', 6, '50 mg per kg body weight', 'Drinking water', 4, 5, 'Mild snicking observed'],
    ['fl7', 30, 'itm_vit', 3, '1 ml per 4 litres', 'Drinking water', 3, 0, 'Routine supplementation'],
  ].forEach(([flockId, d, itemId, qty, dosage, route, durationDays, withdrawalDays, reason]) => db.medications.push({ id: nid('med'), date: ago(d), flockId, itemId, qty, unitCost: item[itemId].cost, dosage, route, durationDays, withdrawalDays, prescribedBy: 'Dr. Ayesha Siddiqui', reason }));
  db.observations = [
    { id: 'obs1', date: ago(18), flockId: 'fl1', symptoms: 'Sneezing in a section of the shed', affected: 60, severity: 'Medium', status: 'Resolved', notes: 'Reviewed by veterinarian.' },
    { id: 'obs2', date: ago(1), flockId: 'fl2', symptoms: 'Sudden rise in mortality, reduced feed intake', affected: 120, severity: 'High', status: 'Under review', notes: 'Samples sent to laboratory.' },
  ];
  db.vetVisits = [
    { id: 'vet1', date: ago(18), farmId: 'farm1', vetName: 'Dr. Ayesha Siddiqui', purpose: 'Respiratory check', findings: 'Treatment prescribed for BR-101', fee: 8000, accountId: 'acc1' },
    { id: 'vet2', date: ago(1), farmId: 'farm1', vetName: 'Dr. Farhan Qureshi', purpose: 'Mortality investigation', findings: 'Post-mortem samples collected', fee: 15000, accountId: 'acc1' },
  ];

  /* ---------- purchases to cover consumption ---------- */
  const moves = stockMoves({ ...db });
  const buffers = { itm_bst: 7400, itm_bgr: 9800, itm_bfn: 1150, itm_lay: 11800, itm_brd: 7200, itm_tray: 5200, itm_las: 21000, itm_ai: 9000, itm_ndib: 12000, itm_ibd: 3200, itm_amox: 34, itm_tylo: 9, itm_vit: 31 };
  const fixedOpening = { itm_tox: 420, itm_nip: 140, itm_spr: 4, itm_box: 1250, itm_dis: 118, itm_lime: 640 };
  db.items.forEach((i) => {
    if (fixedOpening[i.id]) i.openingQty = fixedOpening[i.id];
    if (buffers[i.id]) i.openingQty = buffers[i.id];
  });
  // Each week buys exactly what that week used, so closing stock stays near the buffer.
  for (let w = 12; w >= 0; w -= 1) {
    const from = ago(w * 7 + 6);
    const to = ago(w * 7);
    const bySupplier = {};
    db.items.filter((i) => buffers[i.id]).forEach((i) => {
      let used = -moves.filter((m) => m.itemId === i.id && m.qty < 0 && m.date >= from && m.date <= to).reduce((t, m) => t + m.qty, 0);
      if (used <= 0) return;
      const step = i.category === 'Feed' ? 50 : i.category === 'Vaccines' ? 1000 : i.id === 'itm_tray' ? 100 : 1;
      used = Math.ceil(used / step) * step;
      const key = `${i.supplierId}|${i.warehouseId}`;
      (bySupplier[key] ||= []).push(i.category === 'Feed'
        ? { itemId: i.id, qty: used / 50, unit: 'bag', price: i.cost * 50, discount: 0, tax: 0 }
        : { itemId: i.id, qty: used, unit: i.unit, price: i.cost, discount: 0, tax: 0 });
    });
    Object.entries(bySupplier).forEach(([key, lines]) => {
      const [supplierId, warehouseId] = key.split('|');
      const date = from < ago(HISTORY) ? ago(HISTORY) : from;
      purchase(date, supplierId, db.warehouses.find((x) => x.id === warehouseId).farmId, warehouseId, lines, w > 2 ? 1 : w > 0 ? 0.6 : 0);
    });
  }
  purchase(ago(2), 'sup6', 'farm1', 'wh1', [{ itemId: 'itm_nip', qty: 200, unit: 'pcs', price: 225, discount: 0, tax: 0 }], 0, 'Order');

  // Number documents in date order.
  db.sales.sort((a, c) => a.date.localeCompare(c.date)).forEach((s) => { s.no = docNo('INV'); });
  db.purchases.sort((a, c) => a.date.localeCompare(c.date)).forEach((p) => { p.no = docNo(p.status === 'Order' ? 'PO' : 'PI'); });

  db.stockEntries = [
    { id: 'se1', date: ago(9), type: 'Wastage', itemId: 'itm_bgr', qty: 120, warehouseId: 'wh1', farmId: 'farm1', unitCost: 142, note: 'Damaged bags (moisture)' },
    { id: 'se2', date: ago(15), type: 'Stock out', itemId: 'itm_dis', qty: 18, warehouseId: 'wh1', farmId: 'farm1', unitCost: 920, note: 'Shed disinfection' },
    { id: 'se3', date: ago(7), type: 'Transfer', itemId: 'itm_dis', qty: 20, warehouseId: 'wh1', toWarehouseId: 'wh2', unitCost: 920, note: 'To Faisalabad' },
  ];
  db.formulas = [
    { id: 'frm1', name: 'Broiler Grower G-2', stage: 'Grower', ingredients: 'Maize 55%, Soybean meal 30%, Canola meal 6%, Oil 4%, Minerals & premix 5%', protein: 21, energy: 3050, costPerKg: 136 },
    { id: 'frm2', name: 'Layer Peak L-1', stage: 'Layer', ingredients: 'Maize 50%, Soybean meal 20%, Rice polish 12%, Limestone 10%, Premix 8%', protein: 17, energy: 2750, costPerKg: 112 },
  ];
  db.feedBatches = [{ id: 'fb1', date: ago(20), formulaId: 'frm2', batchNo: 'MIX-001', itemId: 'itm_lay', qtyKg: 2000 }];

  db.chickOrders = [
    { id: 'co1', date: ago(5), customerId: 'cus5', qty: 5000, price: 132, deliveryDate: addDays(T, 3), status: 'Confirmed', saleId: '' },
    { id: 'co2', date: ago(2), customerId: 'cus6', qty: 1500, price: 135, deliveryDate: addDays(T, 7), status: 'Pending', saleId: '' },
  ];

  /* ---------- people ---------- */
  db.employees = M.employees.map(([id, name, department, designation, farmId, salary], i) => ({ id, code: `EMP-${String(i + 1).padStart(3, '0')}`, name, department, designation, farmId, salary, phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, joinDate: ago(int(200, 1600)), status: 'Active' }));
  for (let d = 13; d >= 0; d -= 1) {
    db.employees.forEach((e) => {
      const r = rand();
      const status = r < 0.91 ? 'Present' : r < 0.94 ? 'Half day' : r < 0.97 ? 'Leave' : 'Absent';
      db.attendance.push({ id: nid('att'), date: ago(d), employeeId: e.id, status });
    });
  }
  db.leaves = [
    { id: 'lv1', employeeId: 'emp9', from: addDays(T, 5), to: addDays(T, 7), type: 'Casual', reason: 'Family wedding', status: 'Pending' },
    { id: 'lv2', employeeId: 'emp8', from: ago(20), to: ago(19), type: 'Sick', reason: 'Fever', status: 'Approved' },
  ];
  db.shifts = db.employees.map((e) => ({ id: `shf_${e.id}`, employeeId: e.id, shift: ['emp8', 'emp9'].includes(e.id) ? 'Night' : 'Morning', start: ['emp8', 'emp9'].includes(e.id) ? '18:00' : '07:00', end: ['emp8', 'emp9'].includes(e.id) ? '06:00' : '16:00', days: 'Mon–Sat' }));
  const now = parseISO(T);
  [2, 1].forEach((back) => {
    const m = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const month = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    const paid = new Date(now.getFullYear(), now.getMonth() - back + 1, 3);
    const date = `${paid.getFullYear()}-${String(paid.getMonth() + 1).padStart(2, '0')}-03`;
    if (date > T) return;
    db.employees.forEach((e) => db.salaries.push({ id: nid('slr'), employeeId: e.id, month, date, basic: e.salary, allowance: 0, deduction: 0, net: e.salary, accountId: 'acc2' }));
  });

  /* ---------- expenses ---------- */
  const exp = (d, category, farmId, amount, description, accountId = 'acc2') => db.expenses.push({ id: nid('exp'), date: ago(d), category, farmId, flockId: '', amount, description, accountId });
  [72, 42, 12].forEach((d) => {
    exp(d, 'Electricity', 'farm1', int(310, 380) * 1000, 'Electricity bill');
    exp(d, 'Electricity', 'farm2', int(260, 330) * 1000, 'Electricity bill');
    exp(d, 'Electricity', 'farm3', int(380, 460) * 1000, 'Electricity bill, farm and hatchery');
  });
  for (let d = 80; d >= 0; d -= 7) {
    exp(d, 'Fuel', 'farm1', int(28, 52) * 1000, 'Generator diesel', 'acc1');
    exp(d, 'Fuel', 'farm3', int(30, 55) * 1000, 'Generator diesel', 'acc1');
    exp(d + 1 > 80 ? d : d + 1, 'Transportation', 'farm2', int(14, 26) * 1000, 'Egg delivery vehicle', 'acc1');
  }
  exp(4, 'Miscellaneous', 'farm2', 18500, 'Staff mess and sundries', 'acc1');
  db.incomes = [{ id: 'oi1', date: ago(16), category: 'Scrap sale', farmId: 'farm1', amount: 24000, description: 'Empty feed bags sold', accountId: 'acc1' }];
  db.transfers = [{ id: 'trf1', date: ago(25), fromId: 'acc3', toId: 'acc2', amount: 3000000, note: 'Supplier payments' }];

  /* ---------- equipment ---------- */
  const E = [
    ['eq1', 'Generator 150 kVA', 'Generator', 'farm1', 2850000, 90, 84, 'Operational'],
    ['eq2', 'Tunnel Fan Set A1', 'Fan', 'farm1', 640000, 60, 66, 'Operational'],
    ['eq3', 'Cooling Pad System A3', 'Cooling system', 'farm1', 910000, 120, 40, 'Operational'],
    ['eq4', 'Gas Brooders (set of 12)', 'Heating equipment', 'farm1', 330000, 180, 100, 'Operational'],
    ['eq5', 'Chain Feeder Line B1', 'Feeder', 'farm2', 720000, 90, 30, 'Operational'],
    ['eq6', 'Nipple Drinker Line B2', 'Drinker', 'farm2', 260000, 60, 20, 'Operational'],
    ['eq7', 'Submersible Water Pump', 'Water pump', 'farm2', 185000, 90, 95, 'Under repair'],
    ['eq8', 'Setter Incubators', 'Incubator', 'farm3', 9600000, 30, 27, 'Operational'],
    ['eq9', 'Delivery Truck LES-4821', 'Vehicle', 'farm3', 5400000, 90, 55, 'Operational'],
  ];
  db.equipment = E.map(([id, name, type, farmId, cost, intervalDays, , status], i) => ({ id, code: `EQ-${String(i + 1).padStart(3, '0')}`, name, type, farmId, cost, purchaseDate: ago(int(420, 900)), warrantyUntil: addDays(T, int(-200, 400)), intervalDays, status }));
  E.forEach(([equipmentId, , , , , , lastAgo]) => db.maintenance.push({ id: nid('mnt'), equipmentId, date: ago(lastAgo), type: 'Preventive', description: 'Scheduled service', cost: int(6, 28) * 1000, vendor: 'In-house technician', downtimeHours: 2, status: 'Completed', accountId: 'acc1' }));
  db.maintenance.push({ id: nid('mnt'), equipmentId: 'eq7', date: ago(2), type: 'Breakdown', description: 'Motor winding failure', cost: 32000, vendor: 'Iqbal Motor Works', downtimeHours: 48, status: 'Open', accountId: 'acc1' });

  /* ---------- tasks, users, activity ---------- */
  db.tasks = [
    ['Investigate mortality rise in BR-102', 'emp4', 0, 'High', 'In progress', 'Review samples and report findings.'],
    ['Reorder broiler finisher feed', 'emp6', 1, 'High', 'Pending', 'Stock is below reorder level.'],
    ['Repair water pump at B farm', 'emp2', -1, 'Medium', 'In progress', 'Coordinate with Iqbal Motor Works.'],
    ['Plan harvest for BR-101', 'emp1', 5, 'Medium', 'Pending', 'Confirm buyers and vehicle.'],
    ['Clean egg storage room', 'emp10', 2, 'Low', 'Pending', 'Disinfect and record temperature.'],
    ['Reconcile October supplier ledgers', 'emp5', -4, 'Low', 'Completed', ''],
  ].map(([title, assigneeId, due, priority, status, description], i) => ({ id: `tsk${i + 1}`, title, assigneeId, dueDate: addDays(T, due), priority, status, description }));
  db.users = [
    ['usr1', 'Chaudhry Kamran Rafiq', 'Owner'], ['usr2', 'Hira Naveed', 'Administrator'], ['usr3', 'Muhammad Asif', 'Farm Manager'], ['usr4', 'Ghulam Rasool', 'Shed Supervisor'],
    ['usr5', 'Dr. Ayesha Siddiqui', 'Veterinarian'], ['usr6', 'Bilal Ahmed', 'Accountant'], ['usr7', 'Sana Iqbal', 'Inventory Manager'], ['usr8', 'Zeeshan Ali', 'Farm Worker'],
  ].map(([id, name, role]) => ({ id, name, role, email: `${name.replace(/^(Dr\.|Chaudhry) /, '').split(' ')[0].toLowerCase()}@rafiqpoultry.example`, status: 'Active' }));
  db.activity = [
    [1, 'usr3', 'Muhammad Asif', 'Recorded daily entry for BR-102'],
    [3, 'usr5', 'Dr. Ayesha Siddiqui', 'Added disease observation for BR-102'],
    [20, 'usr7', 'Sana Iqbal', 'Received feed purchase at Central Store'],
    [28, 'usr6', 'Bilal Ahmed', 'Recorded customer payment'],
    [50, 'usr4', 'Ghulam Rasool', 'Recorded egg collection for LY-201'],
  ].map(([h, userId, user, text], i) => ({ id: `act${i}`, ts: Date.now() - h * 3600000, userId, user, text }));

  return db;
}
