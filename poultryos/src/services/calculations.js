// All business calculations. Pure functions over the database; nothing here is stored.
import { addDays, diffDays, today, inRange } from '../utils/date.js';
import { sum, groupBy, byId, round } from '../utils/format.js';
import { EGG_GRADES, EGGS_PER_TRAY, BROILER_STANDARD } from '../constants/index.js';

const cache = new WeakMap();
const memo = (db, key, build) => {
  let m = cache.get(db);
  if (!m) cache.set(db, (m = new Map()));
  if (!m.has(key)) m.set(key, build());
  return m.get(key);
};

export const lookup = (db, coll) => memo(db, `byId:${coll}`, () => byId(db[coll]));
const grouped = (db, coll, field) => memo(db, `grp:${coll}:${field}`, () => groupBy(db[coll], (x) => x[field]));
const of = (db, coll, field, id) => grouped(db, coll, field)[id] || [];

/* ---------- documents ---------- */
export const unitFactor = (item, unit) => {
  if (unit === 'bag') return item?.bagKg || 50;
  if (unit === 'ton') return 1000;
  if (unit === 'tray') return EGGS_PER_TRAY;
  return 1;
};
export const lineAmount = (l) => round(l.qty * l.price * (1 - (l.discount || 0) / 100) * (1 + (l.tax || 0) / 100));

export function docTotals(db, doc) {
  const subtotal = sum(doc.lines, lineAmount);
  const total = round(Math.max(0, subtotal - (doc.discount || 0)));
  const ratio = subtotal ? total / subtotal : 0;
  const returned = round(sum(doc.returns || [], (r) => {
    const l = doc.lines[r.line];
    return l && l.qty ? (lineAmount(l) / l.qty) * r.qty * ratio : 0;
  }));
  const paid = sum(of(db, 'payments', 'docId', doc.id), (p) => p.amount);
  const net = round(total - returned);
  const balance = round(net - paid);
  const status = doc.status === 'Order' ? 'Order' : balance <= 0.5 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';
  return { subtotal, total, ratio, returned, net, paid, balance, status };
}

export function partyBalance(db, kind, party) {
  const coll = kind === 'customer' ? 'sales' : 'purchases';
  const key = kind === 'customer' ? 'customerId' : 'supplierId';
  const docs = of(db, coll, key, party.id).filter((d) => d.status !== 'Order');
  const billed = sum(docs, (d) => docTotals(db, d).net);
  const paid = sum(of(db, 'payments', 'partyId', party.id), (p) => p.amount);
  return round((party.openingBalance || 0) + billed - paid);
}

export function partyLedger(db, kind, party) {
  const coll = kind === 'customer' ? 'sales' : 'purchases';
  const key = kind === 'customer' ? 'customerId' : 'supplierId';
  const rows = [];
  of(db, coll, key, party.id).filter((d) => d.status !== 'Order').forEach((d) => {
    const t = docTotals(db, d);
    rows.push({ id: d.id, date: d.date, ref: d.no, text: 'Invoice', debit: t.total, credit: 0 });
    if (t.returned) rows.push({ id: `${d.id}r`, date: d.returns[d.returns.length - 1].date, ref: d.no, text: 'Return', debit: 0, credit: t.returned });
  });
  of(db, 'payments', 'partyId', party.id).forEach((p) => rows.push({ id: p.id, date: p.date, ref: p.method, text: 'Payment', debit: 0, credit: p.amount }));
  rows.sort((a, b) => a.date.localeCompare(b.date) || b.debit - a.debit);
  let balance = party.openingBalance || 0;
  const withBalance = rows.map((r) => ({ ...r, balance: (balance = round(balance + r.debit - r.credit)) }));
  return [{ id: 'open', date: '', ref: '', text: 'Opening balance', debit: 0, credit: 0, balance: party.openingBalance || 0 }, ...withBalance];
}

/* ---------- birds ---------- */
export function birdSales(db) {
  return memo(db, 'birdSales', () => {
    const out = [];
    db.sales.forEach((s) => {
      s.lines.forEach((l, i) => {
        if (l.type !== 'Live birds' || !l.flockId) return;
        const kg = l.unit === 'kg' ? l.qty : (l.weightKg || 0);
        out.push({ id: `${s.id}:${i}`, date: s.date, flockId: l.flockId, birds: l.birds || 0, kg, amount: lineAmount(l), no: s.no, saleId: s.id });
        (s.returns || []).filter((r) => r.line === i).forEach((r, j) => {
          const share = l.qty ? r.qty / l.qty : 0;
          out.push({ id: `${s.id}:${i}:r${j}`, date: r.date, flockId: l.flockId, birds: -Math.round((l.birds || 0) * share), kg: -kg * share, amount: -lineAmount(l) * share, no: s.no, saleId: s.id });
        });
      });
    });
    return out;
  });
}
const birdSalesFor = (db, id) => memo(db, 'birdSalesBy', () => groupBy(birdSales(db), (x) => x.flockId))[id] || [];

/** Dated population movements for one flock. order: 0 before the daily entry, 1 daily, 2 after. */
export function populationTimeline(db, flock, excludeRecordId) {
  const moves = [{ date: flock.placementDate, order: -1, delta: flock.initialQty }];
  of(db, 'flockEvents', 'flockId', flock.id).forEach((e) => moves.push({ date: e.date, order: e.type === 'Close' ? 3 : 0, delta: e.qty || 0 }));
  of(db, 'dailyRecords', 'flockId', flock.id).forEach((r) => {
    if (r.id === excludeRecordId) return;
    moves.push({ date: r.date, order: 1, delta: (r.transferIn || 0) - (r.transferOut || 0) - (r.dead || 0) - (r.culled || 0) });
  });
  birdSalesFor(db, flock.id).forEach((s) => moves.push({ date: s.date, order: 2, delta: -s.birds }));
  return moves.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
}
export const lowestPopulation = (moves) => {
  let n = 0;
  let low = Infinity;
  moves.forEach((m) => { n += m.delta; low = Math.min(low, n); });
  return low;
};
export const birdsAt = (db, flock, date = today()) => sum(populationTimeline(db, flock).filter((m) => m.date <= date), (m) => m.delta);
export const openingBirds = (db, flock, date, excludeId) => sum(populationTimeline(db, flock, excludeId).filter((m) => m.date < date || (m.date === date && m.order <= 0)), (m) => m.delta);
export const liveBirds = (db, flock) => (flock.status === 'Closed' ? 0 : birdsAt(db, flock));

export const flockAge = (flock, date = today()) => Math.max(0, diffDays(flock.status === 'Closed' && flock.closedDate < date ? flock.closedDate : date, flock.placementDate) + (flock.ageAtPlacement || 0));

export const dailyFor = (db, flockId) => memo(db, `daily:${flockId}`, () => [...of(db, 'dailyRecords', 'flockId', flockId)].sort((a, b) => a.date.localeCompare(b.date)));

/** Daily records with opening/closing birds, mortality %, feed per bird, cumulative mortality, age. */
export function dailyRows(db, flock) {
  return memo(db, `rows:${flock.id}`, () => {
    const placed = placedBirds(db, flock);
    let cum = 0;
    return dailyFor(db, flock.id).map((r) => {
      const opening = openingBirds(db, flock, r.date, r.id);
      const closing = opening - r.dead - r.culled + (r.transferIn || 0) - (r.transferOut || 0);
      cum += r.dead;
      return {
        ...r, opening, closing, cumDead: cum,
        mortalityPct: opening ? (r.dead / opening) * 100 : 0,
        cumMortalityPct: placed ? (cum / placed) * 100 : 0,
        feedPerBird: opening ? ((r.feedKg || 0) * 1000) / opening : 0,
        age: diffDays(r.date, flock.placementDate) + (flock.ageAtPlacement || 0),
      };
    });
  });
}

export const placedBirds = (db, flock) => flock.initialQty + sum(of(db, 'flockEvents', 'flockId', flock.id).filter((e) => e.type === 'Placement' || e.type === 'Transfer in'), (e) => e.qty);

export function standardWeight(age) {
  const s = BROILER_STANDARD;
  if (age >= s[s.length - 1][0]) return s[s.length - 1][1];
  const i = Math.max(1, s.findIndex(([d]) => d >= age));
  const [d0, w0] = s[i - 1];
  const [d1, w1] = s[i];
  return Math.round(w0 + ((w1 - w0) * (age - d0)) / (d1 - d0));
}

export function flockMetrics(db, flock) {
  return memo(db, `metrics:${flock.id}`, () => {
    const records = dailyFor(db, flock.id);
    const sales = birdSalesFor(db, flock.id);
    const placed = placedBirds(db, flock);
    const live = liveBirds(db, flock);
    const age = flockAge(flock);
    const dead = sum(records, (r) => r.dead);
    const culled = sum(records, (r) => r.culled);
    const feedKg = sum(records, (r) => r.feedKg);
    const soldBirds = sum(sales, (s) => s.birds);
    const soldKg = sum(sales, (s) => s.kg);
    const weighed = records.filter((r) => r.avgWeight > 0);
    const last = weighed[weighed.length - 1];
    const closedWeight = flock.status === 'Closed' && soldBirds ? (soldKg / soldBirds) * 1000 : 0;
    const weight = closedWeight || last?.avgWeight || 0;
    const biomass = (live * weight) / 1000 + soldKg;
    const fcr = flock.type === 'Broiler' && biomass > 0 ? feedKg / biomass : NaN;
    const livability = placed ? ((placed - dead - culled) / placed) * 100 : 0;
    const epef = flock.type === 'Broiler' && fcr > 0 && age > 0 ? ((livability * (weight / 1000)) / (fcr * age)) * 100 : NaN;
    const adg = weight && age ? (weight - (flock.ageAtPlacement ? 0 : 42)) / age : 0;
    const males = Math.max(0, (flock.males || 0) - sum(records, (r) => r.deadMales));
    return {
      placed, live, age, dead, culled, feedKg, soldBirds, soldKg, weight, fcr, livability, epef, adg,
      mortalityPct: placed ? (dead / placed) * 100 : 0,
      expectedWeight: flock.type === 'Broiler' ? standardWeight(age) : 0,
      uniformity: [...records].reverse().find((r) => r.uniformity > 0)?.uniformity || 0,
      males: flock.status === 'Closed' ? 0 : males,
      females: flock.status === 'Closed' ? 0 : Math.max(0, live - males),
      today: records.find((r) => r.date === today()),
    };
  });
}

/* ---------- eggs ---------- */
export const saleableEggs = (e) => EGG_GRADES.reduce((t, [k]) => t + (e[k] || 0), 0) + (e.hatching || 0) + (e.table || 0);
export const totalEggs = (e) => saleableEggs(e) + (e.cracked || 0) + (e.damaged || 0) + (e.rejected || 0);

export function eggStats(db, flocks, range) {
  const ids = new Set(flocks.map((f) => f.id));
  const rows = db.eggCollections.filter((e) => ids.has(e.flockId) && inRange(e.date, range));
  const flockMap = lookup(db, 'flocks');
  const henDays = sum(rows, (e) => {
    const f = flockMap[e.flockId];
    return f.type === 'Breeder' ? Math.max(0, birdsAt(db, f, e.date) - (f.males || 0)) : birdsAt(db, f, e.date);
  });
  const housed = sum(rows, (e) => {
    const f = flockMap[e.flockId];
    return placedBirds(db, f) - (f.males || 0);
  });
  const total = sum(rows, totalEggs);
  const weighted = rows.filter((e) => e.avgWeight > 0);
  return {
    rows, total,
    saleable: sum(rows, saleableEggs),
    henDay: henDays ? (total / henDays) * 100 : NaN,
    production: housed ? (total / housed) * 100 : NaN,
    avgWeight: weighted.length ? sum(weighted, (e) => e.avgWeight * totalEggs(e)) / sum(weighted, totalEggs) : NaN,
  };
}

/* ---------- hatchery ---------- */
export function hatchMetrics(b) {
  const candled = b.infertile !== null && b.infertile !== undefined && b.infertile !== '';
  const hatched = Boolean(b.hatchDate);
  const fertile = candled ? b.eggsSet - b.infertile : NaN;
  const chicks = hatched ? (b.gradeA || 0) + (b.gradeB || 0) : NaN;
  return {
    fertile, chicks,
    fertility: candled && b.eggsSet ? (fertile / b.eggsSet) * 100 : NaN,
    hatchability: hatched && b.eggsSet ? (chicks / b.eggsSet) * 100 : NaN,
    hatchOfFertile: hatched && fertile ? (chicks / fertile) * 100 : NaN,
    stage: hatched ? 'Hatched' : b.transferDate ? 'In hatcher' : candled ? 'Candled' : 'Incubating',
  };
}
export const intakeBalance = (db, intake, excludeId) => intake.qty - sum(db.incubations.filter((b) => b.intakeId === intake.id && b.id !== excludeId), (b) => b.eggsSet);

/* ---------- stock ---------- */
export function stockMoves(db) {
  return memo(db, 'moves', () => {
    const items = lookup(db, 'items');
    const out = [];
    const add = (date, itemId, qty, type, ref, extra = {}) => {
      const item = items[itemId];
      if (!item || !qty) return;
      out.push({ id: `m${out.length}`, date, itemId, qty, type, ref, warehouseId: item.warehouseId, ...extra });
    };
    db.items.forEach((i) => add(i.openingDate, i.id, i.openingQty, 'Opening', 'Opening stock'));
    db.purchases.filter((p) => p.status !== 'Order').forEach((p) => {
      p.lines.forEach((l) => add(p.date, l.itemId, l.qty * unitFactor(items[l.itemId], l.unit), 'Purchase', p.no, { warehouseId: p.warehouseId }));
      (p.returns || []).forEach((r) => {
        const l = p.lines[r.line];
        if (l) add(r.date, l.itemId, -r.qty * unitFactor(items[l.itemId], l.unit), 'Purchase return', p.no, { warehouseId: p.warehouseId });
      });
    });
    db.sales.forEach((s) => {
      s.lines.forEach((l) => {
        if (!l.itemId) return;
        add(s.date, l.itemId, -l.qty * unitFactor(items[l.itemId], l.unit), 'Sale', s.no);
        if (l.type === 'Eggs' && l.unit === 'tray') add(s.date, 'itm_tray', -l.qty, 'Dispatch', s.no, { farmId: s.farmId });
      });
      (s.returns || []).forEach((r) => {
        const l = s.lines[r.line];
        if (l?.itemId) add(r.date, l.itemId, r.qty * unitFactor(items[l.itemId], l.unit), 'Sales return', s.no);
      });
    });
    const flocks = lookup(db, 'flocks');
    db.dailyRecords.forEach((r) => add(r.date, r.feedItemId, -r.feedKg, 'Consumption', flocks[r.flockId]?.batchId, { flockId: r.flockId }));
    db.medications.forEach((m) => add(m.date, m.itemId, -m.qty, 'Medication', flocks[m.flockId]?.batchId, { flockId: m.flockId }));
    db.vaccinations.filter((v) => v.status === 'Done').forEach((v) => add(v.doneDate, v.itemId, -v.qtyUsed, 'Vaccination', flocks[v.flockId]?.batchId, { flockId: v.flockId }));
    db.eggCollections.forEach((e) => {
      const ref = flocks[e.flockId]?.batchId;
      EGG_GRADES.forEach(([k, , itemId]) => add(e.date, itemId, e[k], 'Collection', ref));
      add(e.date, 'egg_hatching', e.hatching, 'Collection', ref);
      add(e.date, 'egg_table', e.table, 'Collection', ref);
    });
    db.intakes.filter((i) => i.flockId).forEach((i) => add(i.date, 'egg_hatching', -i.qty, 'Hatchery intake', i.code));
    db.incubations.filter((b) => b.hatchDate).forEach((b) => add(b.hatchDate, 'itm_chicks', (b.gradeA || 0) + (b.gradeB || 0), 'Hatch', b.code));
    db.feedBatches.forEach((b) => add(b.date, b.itemId, b.qtyKg, 'Production', b.batchNo));
    db.stockEntries.forEach((e) => {
      const extra = { warehouseId: e.warehouseId, flockId: e.flockId, entryId: e.id };
      if (e.type === 'Transfer') {
        add(e.date, e.itemId, -e.qty, 'Transfer out', e.note, extra);
        add(e.date, e.itemId, e.qty, 'Transfer in', e.note, { ...extra, warehouseId: e.toWarehouseId });
      } else {
        const sign = e.type === 'Stock out' || e.type === 'Wastage' ? -1 : 1;
        add(e.date, e.itemId, sign * e.qty, e.type, e.note, extra);
      }
    });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  });
}

export function stockLevels(db) {
  return memo(db, 'levels', () => {
    const total = {};
    const byWarehouse = {};
    stockMoves(db).forEach((m) => {
      total[m.itemId] = round((total[m.itemId] || 0) + m.qty, 3);
      const k = `${m.itemId}|${m.warehouseId}`;
      byWarehouse[k] = round((byWarehouse[k] || 0) + m.qty, 3);
    });
    return { total, byWarehouse };
  });
}
export const stockOf = (db, itemId) => stockLevels(db).total[itemId] || 0;
export const stockIn = (db, itemId, warehouseId) => stockLevels(db).byWarehouse[`${itemId}|${warehouseId}`] || 0;

export function itemStatus(db, item) {
  const qty = stockOf(db, item.id);
  const daysToExpiry = item.expiry ? diffDays(item.expiry, today()) : null;
  const expired = daysToExpiry !== null && daysToExpiry < 0 && qty > 0;
  const expiring = daysToExpiry !== null && daysToExpiry >= 0 && daysToExpiry <= 45 && qty > 0;
  const tracked = item.reorderLevel > 0;
  const status = expired ? 'Expired' : tracked && qty <= 0 ? 'Out of stock' : tracked && qty <= item.reorderLevel ? 'Low stock' : expiring ? 'Expiring' : 'In stock';
  return { qty, daysToExpiry, expired, expiring, status, value: Math.max(0, qty) * (item.cost || 0) };
}

/** Message if applying `changes` would push any stock item (further) below zero. */
export function stockProblem(db, changes) {
  const before = stockLevels(db).total;
  const after = stockLevels({ ...db, ...changes }).total;
  const id = Object.keys(after).find((k) => after[k] < -0.001 && after[k] < (before[k] || 0) - 0.001);
  if (!id) return null;
  const item = (changes.items || db.items).find((i) => i.id === id);
  return `Not enough stock: ${item?.name} would fall to ${Math.round(after[id]).toLocaleString('en-US')} ${item?.unit}.`;
}

/** Opening / purchased / issued / wastage / closing for an item over a range. */
export function stockSummary(db, itemId, range) {
  const moves = stockMoves(db).filter((m) => m.itemId === itemId);
  const opening = sum(moves.filter((m) => m.date < range.from || (m.type === 'Opening' && m.date <= range.to)), (m) => m.qty);
  const within = moves.filter((m) => inRange(m.date, range) && m.type !== 'Opening');
  const pick = (types) => sum(within.filter((m) => types.includes(m.type)), (m) => m.qty);
  const purchased = pick(['Purchase', 'Purchase return']);
  const produced = pick(['Production']);
  const issued = -pick(['Consumption']);
  const wastage = -pick(['Wastage']);
  const closing = sum(moves.filter((m) => m.date <= range.to), (m) => m.qty);
  const other = round(closing - opening - purchased - produced + issued + wastage, 3);
  return { opening, purchased, produced, issued, wastage, other, closing };
}

/* ---------- money ---------- */
const STOCK_EXPENSE = { Feed: 'Feed expenses', Medicines: 'Medicine expenses', Supplements: 'Medicine expenses', Vaccines: 'Vaccination', Packaging: 'Packaging' };

/** Every cost the business incurs, from its source document. Stock is expensed when used. */
export function expenseLines(db) {
  return memo(db, 'expenseLines', () => {
    const flocks = lookup(db, 'flocks');
    const items = lookup(db, 'items');
    const employees = lookup(db, 'employees');
    const equipment = lookup(db, 'equipment');
    const out = [];
    const add = (id, date, category, amount, farmId, flockId, text, cash) => {
      if (amount) out.push({ id, date, category, amount: round(amount), farmId, flockId, text, cash });
    };
    db.expenses.forEach((e) => add(e.id, e.date, e.category, e.amount, e.farmId, e.flockId, e.description, e.accountId));
    db.flocks.forEach((f) => add(`chk_${f.id}`, f.placementDate, 'Chick purchases', f.initialQty * f.chickPrice, f.farmId, f.id, `${f.batchId} placement`, f.accountId));
    db.flockEvents.filter((e) => e.type === 'Placement').forEach((e) => {
      const f = flocks[e.flockId];
      add(`chk_${e.id}`, e.date, 'Chick purchases', e.qty * (e.price || 0), f?.farmId, e.flockId, `${f?.batchId} additional placement`, f?.accountId);
    });
    db.dailyRecords.forEach((r) => add(`feed_${r.id}`, r.date, 'Feed expenses', r.feedKg * (r.feedCost || 0), r.farmId, r.flockId, 'Feed consumed'));
    db.medications.forEach((m) => add(`med_${m.id}`, m.date, 'Medicine expenses', m.qty * (m.unitCost || 0), flocks[m.flockId]?.farmId, m.flockId, items[m.itemId]?.name));
    db.vaccinations.filter((v) => v.status === 'Done').forEach((v) => add(`vac_${v.id}`, v.doneDate, 'Vaccination', v.qtyUsed * (v.unitCost || 0), flocks[v.flockId]?.farmId, v.flockId, v.vaccine));
    db.vetVisits.forEach((v) => add(`vet_${v.id}`, v.date, 'Medicine expenses', v.fee, v.farmId, null, `Veterinary visit: ${v.vetName}`, v.accountId));
    db.stockEntries.filter((e) => e.type === 'Wastage' || e.type === 'Stock out').forEach((e) => {
      add(`stk_${e.id}`, e.date, STOCK_EXPENSE[items[e.itemId]?.category] || 'Miscellaneous', e.qty * (e.unitCost || 0), e.farmId || flocks[e.flockId]?.farmId, e.flockId, `${e.type}: ${items[e.itemId]?.name}`);
    });
    stockMoves(db).filter((m) => m.type === 'Dispatch').forEach((m) => add(`pk_${m.id}`, m.date, 'Packaging', -m.qty * (items[m.itemId]?.cost || 0), m.farmId, null, `Egg trays: ${m.ref}`));
    db.salaries.forEach((s) => add(s.id, s.date, 'Employee salaries', s.net, employees[s.employeeId]?.farmId, null, `Salary ${s.month}: ${employees[s.employeeId]?.name}`, s.accountId));
    db.maintenance.filter((m) => m.status === 'Completed').forEach((m) => add(m.id, m.date, 'Maintenance', m.cost, equipment[m.equipmentId]?.farmId, null, `${equipment[m.equipmentId]?.name}: ${m.description}`, m.accountId));
    db.intakes.filter((i) => i.cost > 0).forEach((i) => add(`egg_${i.id}`, i.date, 'Miscellaneous', i.cost, i.farmId, null, `Hatching eggs ${i.code}`, i.accountId));
    return out.sort((a, b) => b.date.localeCompare(a.date));
  });
}

const SALE_CATEGORY = { Eggs: 'Egg sales', 'Live birds': 'Live bird sales', Chicks: 'Chick sales', Feed: 'Feed sales', Other: 'Other sales' };

export function incomeLines(db) {
  return memo(db, 'incomeLines', () => {
    const out = [];
    db.sales.forEach((s) => {
      const { ratio } = docTotals(db, s);
      s.lines.forEach((l, i) => {
        out.push({ id: `${s.id}:${i}`, date: s.date, category: SALE_CATEGORY[l.type], type: l.type, amount: round(lineAmount(l) * ratio), farmId: s.farmId, flockId: l.flockId, text: `${s.no} · ${l.description}`, saleId: s.id });
      });
      (s.returns || []).forEach((r, j) => {
        const l = s.lines[r.line];
        if (l) out.push({ id: `${s.id}:r${j}`, date: r.date, category: SALE_CATEGORY[l.type], type: l.type, amount: -round((lineAmount(l) / l.qty) * r.qty * ratio), farmId: s.farmId, flockId: l.flockId, text: `${s.no} · return`, saleId: s.id });
      });
    });
    db.incomes.forEach((e) => out.push({ id: e.id, date: e.date, category: e.category, type: 'Other', amount: e.amount, farmId: e.farmId, text: e.description, cash: e.accountId }));
    return out.sort((a, b) => b.date.localeCompare(a.date));
  });
}

export const scoped = (list, farmId, range) => list.filter((x) => (farmId === 'all' || x.farmId === farmId) && (!range || inRange(x.date, range)));

export function profitAndLoss(db, farmId, range) {
  const income = scoped(incomeLines(db), farmId, range);
  const expense = scoped(expenseLines(db), farmId, range);
  const revenue = sum(income, (x) => x.amount);
  const expenses = sum(expense, (x) => x.amount);
  return { income, expense, revenue, expenses, profit: revenue - expenses };
}

/** Average realised price per egg for each egg stock item (list price if never sold). */
export const eggPrices = (db) => memo(db, 'eggPrices', () => {
  const t = {};
  db.sales.forEach((s) => s.lines.filter((l) => l.type === 'Eggs' && l.itemId).forEach((l) => {
    const x = (t[l.itemId] ||= { amount: 0, eggs: 0 });
    x.amount += lineAmount(l);
    x.eggs += l.qty * (l.unit === 'tray' ? EGGS_PER_TRAY : 1);
  }));
  const items = lookup(db, 'items');
  return Object.fromEntries([...EGG_GRADES.map((g) => g[2]), 'egg_hatching', 'egg_table'].map((id) => [id, t[id]?.eggs ? t[id].amount / t[id].eggs : items[id]?.price || 0]));
});
export const eggValueOf = (db, e) => {
  const p = eggPrices(db);
  return sum(EGG_GRADES, ([k, , id]) => (e[k] || 0) * p[id]) + (e.hatching || 0) * p.egg_hatching + (e.table || 0) * p.egg_table;
};

export function flockEconomics(db, flock) {
  const costs = expenseLines(db).filter((e) => e.flockId === flock.id);
  const birdRevenue = sum(birdSalesFor(db, flock.id), (s) => s.amount);
  const eggValue = sum(of(db, 'eggCollections', 'flockId', flock.id), (e) => eggValueOf(db, e));
  const cost = sum(costs, (c) => c.amount);
  const revenue = birdRevenue + eggValue;
  return { costs, byCategory: groupBy(costs, (c) => c.category), cost, birdRevenue, eggValue, revenue, profit: revenue - cost };
}

export function cashEntries(db) {
  return memo(db, 'cash', () => {
    const out = [];
    const parties = { ...lookup(db, 'customers'), ...lookup(db, 'suppliers') };
    db.payments.forEach((p) => out.push({ id: p.id, date: p.date, accountId: p.accountId, text: `${p.party === 'customer' ? 'Received from' : 'Paid to'} ${parties[p.partyId]?.name || '—'}`, inflow: p.party === 'customer' ? p.amount : 0, outflow: p.party === 'supplier' ? p.amount : 0 }));
    expenseLines(db).filter((e) => e.cash).forEach((e) => out.push({ id: `c_${e.id}`, date: e.date, accountId: e.cash, text: e.text || e.category, inflow: 0, outflow: e.amount }));
    db.incomes.forEach((e) => out.push({ id: `c_${e.id}`, date: e.date, accountId: e.accountId, text: e.description, inflow: e.amount, outflow: 0 }));
    db.transfers.forEach((t) => {
      out.push({ id: `${t.id}o`, date: t.date, accountId: t.fromId, text: `Transfer out${t.note ? `: ${t.note}` : ''}`, inflow: 0, outflow: t.amount });
      out.push({ id: `${t.id}i`, date: t.date, accountId: t.toId, text: `Transfer in${t.note ? `: ${t.note}` : ''}`, inflow: t.amount, outflow: 0 });
    });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  });
}
export const accountBalance = (db, account) => account.opening + sum(cashEntries(db).filter((e) => e.accountId === account.id), (e) => e.inflow - e.outflow);

export const nextService = (db, eq) => {
  if (!eq.intervalDays) return null;
  const done = of(db, 'maintenance', 'equipmentId', eq.id).filter((m) => m.type === 'Preventive' && m.status === 'Completed').map((m) => m.date).sort();
  return addDays(done.pop() || eq.purchaseDate, eq.intervalDays);
};

export const withdrawalUntil = (db, flockId, date = today()) => {
  const ends = of(db, 'medications', 'flockId', flockId).filter((m) => m.withdrawalDays > 0 && m.date <= date)
    .map((m) => addDays(m.date, (m.durationDays || 1) - 1 + m.withdrawalDays)).filter((d) => d >= date).sort();
  return ends.pop() || null;
};

/** Vaccination entries a programme produces for a flock (due dates from age). */
export function programSchedule(program, flock, horizonDays = 120) {
  const horizon = addDays(today() > flock.placementDate ? today() : flock.placementDate, horizonDays);
  return program.steps
    .filter((s) => s.day >= (flock.ageAtPlacement || 0))
    .map((s) => ({ flockId: flock.id, programId: program.id, vaccine: s.vaccine, itemId: s.itemId, method: s.method, dueDate: addDays(flock.placementDate, s.day - (flock.ageAtPlacement || 0)), status: 'Scheduled' }))
    .filter((v) => v.dueDate <= horizon);
}
