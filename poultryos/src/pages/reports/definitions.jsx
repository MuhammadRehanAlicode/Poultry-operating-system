// One builder per report. Each returns table columns, rows and an optional chart.
import { BarChart, DonutChart, LineChart, timeBuckets } from '../../components/charts/Charts.jsx';
import { col, dateCol, moneyCol, numCol, pctCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { ProfitStatement } from '../finance/Finance.jsx';
import { nameOf } from '../../features/options.js';
import * as C from '../../services/calculations.js';
import { CHART_COLORS, EGG_GRADES } from '../../constants/index.js';
import { addDays, parseISO, fmtShort, today, inRange } from '../../utils/date.js';
import { groupBy, money, moneyShort, pct, sum, fixed, num } from '../../utils/format.js';

const bars = (labels, series, format) => <BarChart labels={labels} series={series} format={format} />;
const weekStart = (date) => addDays(date, -((parseISO(date).getDay() + 6) % 7));
const batchOf = (db, id) => nameOf(db, 'flocks', id, 'batchId');
const inFlocks = (list, ids) => list.filter((x) => ids.has(x.flockId));
const records = ({ db, flocks, range }) => flocks.flatMap((f) => C.dailyRows(db, f).filter((r) => inRange(r.date, range)).map((r) => ({ ...r, batch: f.batchId }))).sort((a, b) => b.date.localeCompare(a.date));

/** scope: which local filters apply. dated: whether the date range applies. */
export const REPORTS = [
  { key: 'farm', group: 'Performance', title: 'Farm performance', scope: 'farm', dated: true, build: ({ db, farms, range }) => {
    const rows = farms.map((farm) => {
      const flocks = db.flocks.filter((f) => f.farmId === farm.id);
      const daily = records({ db, flocks, range });
      const pl = C.profitAndLoss(db, farm.id, range);
      return { id: farm.id, name: farm.name, code: farm.code, sheds: db.sheds.filter((s) => s.farmId === farm.id).length, active: flocks.filter((f) => f.status === 'Active').length, live: sum(flocks, (f) => C.liveBirds(db, f)), dead: sum(daily, (r) => r.dead), feed: sum(daily, (r) => r.feedKg), eggs: C.eggStats(db, flocks, range).total, ...pl };
    });
    return {
      rows,
      columns: [strongCol('Farm', (r) => r.name), numCol('Sheds', (r) => r.sheds), numCol('Active batches', (r) => r.active), numCol('Live birds', (r) => r.live), numCol('Mortality', (r) => r.dead), numCol('Feed (kg)', (r) => r.feed), numCol('Eggs', (r) => r.eggs), moneyCol('Revenue', (r) => r.revenue), moneyCol('Expenses', (r) => r.expenses), moneyCol('Profit', (r) => r.profit)],
      chartTitle: 'Revenue and expenses by farm',
      chart: bars(rows.map((r) => r.code), [{ name: 'Revenue', data: rows.map((r) => r.revenue) }, { name: 'Expenses', color: CHART_COLORS[2], data: rows.map((r) => r.expenses) }], money),
    };
  } },
  { key: 'shed', group: 'Performance', title: 'Shed performance', scope: 'shed', dated: true, build: ({ db, sheds, range }) => {
    const rows = sheds.map((s) => {
      const flocks = db.flocks.filter((f) => f.shedId === s.id);
      const daily = records({ db, flocks, range });
      const live = sum(flocks, (f) => C.liveBirds(db, f));
      return { id: s.id, code: s.code, name: s.name, farm: nameOf(db, 'farms', s.farmId), capacity: s.capacity, live, occupancy: s.capacity ? (live / s.capacity) * 100 : 0, batches: flocks.filter((f) => f.status === 'Active').map((f) => f.batchId).join(', ') || '—', dead: sum(daily, (r) => r.dead), feed: sum(daily, (r) => r.feedKg), eggs: C.eggStats(db, flocks, range).total };
    });
    return {
      rows,
      columns: [strongCol('Shed', (r) => `${r.code} · ${r.name}`), col('Farm', (r) => r.farm), col('Current batches', (r) => r.batches), numCol('Capacity', (r) => r.capacity), numCol('Live birds', (r) => r.live), pctCol('Occupancy', (r) => r.occupancy), numCol('Mortality', (r) => r.dead), numCol('Feed (kg)', (r) => r.feed), numCol('Eggs', (r) => r.eggs)],
      chartTitle: 'Occupancy (%)',
      chart: bars(rows.map((r) => r.code), [{ name: 'Occupancy %', data: rows.map((r) => Math.round(r.occupancy)) }], (v) => pct(v, 0)),
    };
  } },
  { key: 'flock', group: 'Performance', title: 'Flock performance', scope: 'batch', note: 'Lifetime figures to date; the date range does not apply.', build: ({ db, flocks }) => {
    const rows = flocks.map((f) => ({ ...f, m: C.flockMetrics(db, f), eggs: sum(db.eggCollections.filter((e) => e.flockId === f.id), C.totalEggs), profit: C.flockEconomics(db, f).profit }));
    return {
      rows,
      columns: [strongCol('Batch', (r) => r.batchId), col('Type', (r) => r.type), col('Breed', (r) => r.breed), badgeCol('Status', (r) => r.status), numCol('Age (days)', (r) => r.m.age), numCol('Placed', (r) => r.m.placed), numCol('Live', (r) => r.m.live), pctCol('Mortality', (r) => r.m.mortalityPct), pctCol('Livability', (r) => r.m.livability), numCol('Feed (kg)', (r) => r.m.feedKg), numCol('FCR', (r) => r.m.fcr, 2), numCol('Eggs', (r) => r.eggs), moneyCol('Profit / loss', (r) => r.profit)],
      chartTitle: 'Cumulative mortality (%)',
      chart: bars(rows.map((r) => r.batchId), [{ name: 'Mortality %', data: rows.map((r) => Number(r.m.mortalityPct.toFixed(2))) }], (v) => pct(v, 2)),
    };
  } },
  { key: 'mortality-daily', group: 'Birds & feed', title: 'Daily mortality', scope: 'batch', dated: true, build: (ctx) => {
    const rows = records(ctx);
    const b = timeBuckets(ctx.range);
    return {
      rows,
      columns: [dateCol(), strongCol('Batch', (r) => r.batch), numCol('Age (days)', (r) => r.age), numCol('Opening birds', (r) => r.opening), numCol('Dead', (r) => r.dead), numCol('Culled', (r) => r.culled), pctCol('Mortality %', (r) => r.mortalityPct), pctCol('Cumulative %', (r) => r.cumMortalityPct)],
      chartTitle: 'Birds lost', chart: bars(b.labels, [{ name: 'Dead', data: b.sum(rows, (r) => r.dead) }, { name: 'Culled', color: CHART_COLORS[2], data: b.sum(rows, (r) => r.culled) }]),
    };
  } },
  { key: 'mortality-weekly', group: 'Birds & feed', title: 'Weekly mortality', scope: 'batch', dated: true, note: 'Weeks start on Monday. A week at either end of the range may be partial.', build: (ctx) => {
    const rows = Object.entries(groupBy(records(ctx), (r) => `${weekStart(r.date)}|${r.flockId}`)).map(([key, list]) => {
      const first = [...list].sort((a, b) => a.date.localeCompare(b.date))[0];
      const dead = sum(list, (r) => r.dead);
      return { id: key, week: key.split('|')[0], batch: first.batch, days: list.length, opening: first.opening, dead, culled: sum(list, (r) => r.culled), rate: first.opening ? (dead / first.opening) * 100 : 0 };
    }).sort((a, b) => b.week.localeCompare(a.week) || a.batch.localeCompare(b.batch));
    const weeks = [...new Set(rows.map((r) => r.week))].sort();
    return {
      rows,
      columns: [dateCol('Week of', (r) => r.week), strongCol('Batch', (r) => r.batch), numCol('Days recorded', (r) => r.days), numCol('Opening birds', (r) => r.opening), numCol('Dead', (r) => r.dead), numCol('Culled', (r) => r.culled), pctCol('Weekly mortality %', (r) => r.rate)],
      chartTitle: 'Deaths per week', chart: bars(weeks.map(fmtShort), [{ name: 'Dead', data: weeks.map((w) => sum(rows.filter((r) => r.week === w), (r) => r.dead)) }]),
    };
  } },
  { key: 'feed', group: 'Birds & feed', title: 'Feed consumption', scope: 'batch', dated: true, build: (ctx) => {
    const rows = records(ctx).filter((r) => r.feedKg > 0);
    const b = timeBuckets(ctx.range);
    return {
      rows,
      columns: [dateCol(), strongCol('Batch', (r) => r.batch), col('Feed', (r) => nameOf(ctx.db, 'items', r.feedItemId)), numCol('Feed (kg)', (r) => r.feedKg, 1), numCol('Birds', (r) => r.opening), numCol('Grams per bird', (r) => r.feedPerBird, 1), moneyCol('Cost', (r) => r.feedKg * (r.feedCost || 0))],
      chartTitle: 'Feed consumed (kg)', chart: bars(b.labels, [{ name: 'Feed kg', data: b.sum(rows, (r) => r.feedKg) }]),
    };
  } },
  { key: 'fcr', group: 'Birds & feed', title: 'Feed conversion ratio (FCR)', scope: 'batch', types: ['Broiler'], note: 'Broilers, lifetime to date. FCR = feed consumed ÷ (live weight on farm + weight sold).', build: ({ db, flocks }) => {
    const rows = flocks.map((f) => ({ ...f, m: C.flockMetrics(db, f) }));
    const have = rows.filter((r) => Number.isFinite(r.m.fcr));
    return {
      rows,
      columns: [strongCol('Batch', (r) => r.batchId), badgeCol('Status', (r) => r.status), numCol('Age (days)', (r) => r.m.age), numCol('Feed (kg)', (r) => r.m.feedKg), numCol('Weight sold (kg)', (r) => r.m.soldKg), numCol('Avg weight (g)', (r) => r.m.weight), numCol('FCR', (r) => r.m.fcr, 2), numCol('EPEF', (r) => r.m.epef)],
      chartTitle: 'FCR by batch (lower is better)', chart: bars(have.map((r) => r.batchId), [{ name: 'FCR', data: have.map((r) => Number(r.m.fcr.toFixed(2))) }], (v) => fixed(v, 2)),
    };
  } },
  { key: 'weight', group: 'Birds & feed', title: 'Body weight', scope: 'batch', dated: true, build: (ctx) => {
    const rows = records(ctx).filter((r) => r.avgWeight > 0);
    const latest = Object.values(groupBy(rows, (r) => r.flockId)).map((l) => l[0]);
    return {
      rows,
      columns: [dateCol(), strongCol('Batch', (r) => r.batch), numCol('Age (days)', (r) => r.age), numCol('Avg weight (g)', (r) => r.avgWeight), numCol('Uniformity %', (r) => r.uniformity || NaN)],
      chartTitle: 'Latest recorded weight (g)', chart: bars(latest.map((r) => r.batch), [{ name: 'Weight g', data: latest.map((r) => r.avgWeight) }]),
    };
  } },
  { key: 'growth', group: 'Birds & feed', title: 'Broiler growth', scope: 'batch', types: ['Broiler'], note: 'Compared with an illustrative reference curve, not a breed company standard. Date range does not apply.', build: ({ db, flocks, batch }) => {
    const rows = flocks.flatMap((f) => C.dailyRows(db, f).filter((r) => r.avgWeight > 0).map((r) => ({ ...r, batch: f.batchId, standard: C.standardWeight(r.age) }))).sort((a, b) => b.date.localeCompare(a.date));
    const chosen = flocks.find((f) => f.id === batch) || flocks.find((f) => f.status === 'Active') || flocks[0];
    const line = rows.filter((r) => r.flockId === chosen?.id).reverse();
    return {
      rows,
      columns: [strongCol('Batch', (r) => r.batch), dateCol(), numCol('Age (days)', (r) => r.age), numCol('Actual (g)', (r) => r.avgWeight), numCol('Reference (g)', (r) => r.standard), pctCol('Difference', (r) => ((r.avgWeight - r.standard) / r.standard) * 100)],
      chartTitle: chosen ? `Growth curve: ${chosen.batchId}` : 'Growth curve',
      chart: <LineChart labels={line.map((r) => `Day ${r.age}`)} format={(v) => `${num(v)} g`} series={[{ name: 'Actual', data: line.map((r) => r.avgWeight) }, { name: 'Reference', color: CHART_COLORS[1], dashed: true, data: line.map((r) => r.standard) }]} />,
    };
  } },
  { key: 'eggs', group: 'Eggs & hatchery', title: 'Egg production', scope: 'batch', types: ['Layer', 'Breeder'], dated: true, build: ({ db, flocks, range }) => {
    const ids = new Set(flocks.map((f) => f.id));
    const map = C.lookup(db, 'flocks');
    const rows = inFlocks(db.eggCollections, ids).filter((e) => inRange(e.date, range)).map((e) => {
      const f = map[e.flockId];
      const hens = C.birdsAt(db, f, e.date) - (f.type === 'Breeder' ? f.males || 0 : 0);
      return { ...e, batch: f.batchId, total: C.totalEggs(e), saleable: C.saleableEggs(e), hens, henDay: hens > 0 ? (C.totalEggs(e) / hens) * 100 : NaN };
    }).sort((a, b) => b.date.localeCompare(a.date));
    const b = timeBuckets(range);
    return {
      rows,
      columns: [dateCol(), strongCol('Batch', (r) => r.batch), numCol('Hens', (r) => r.hens), numCol('Total eggs', (r) => r.total), numCol('Saleable', (r) => r.saleable), numCol('Unsaleable', (r) => r.total - r.saleable), pctCol('Hen-day %', (r) => r.henDay)],
      chartTitle: 'Eggs collected', chart: bars(b.labels, [{ name: 'Eggs', data: b.sum(rows, (r) => r.total) }]),
    };
  } },
  { key: 'grading', group: 'Eggs & hatchery', title: 'Egg grading', scope: 'batch', types: ['Layer', 'Breeder'], dated: true, build: ({ db, flocks, range }) => {
    const keys = [...EGG_GRADES.map(([k, l]) => [k, l]), ['hatching', 'Hatching'], ['table', 'Breeder table'], ['cracked', 'Cracked'], ['damaged', 'Damaged'], ['rejected', 'Rejected']];
    const rows = flocks.map((f) => {
      const list = db.eggCollections.filter((e) => e.flockId === f.id && inRange(e.date, range));
      return { id: f.id, batch: f.batchId, ...Object.fromEntries(keys.map(([k]) => [k, sum(list, (e) => e[k])])), total: sum(list, C.totalEggs) };
    }).filter((r) => r.total > 0);
    const total = (k) => sum(rows, (r) => r[k]);
    return {
      rows,
      columns: [strongCol('Batch', (r) => r.batch), ...keys.map(([k, label]) => numCol(label, (r) => r[k])), numCol('Total', (r) => r.total)],
      chartTitle: 'Share by grade',
      chart: <DonutChart centerLabel="Eggs" data={[{ name: 'Medium', value: total('medium') }, { name: 'Large', value: total('large') }, { name: 'Small and extra large', value: total('small') + total('xl') }, { name: 'Hatching and breeder table', value: total('hatching') + total('table') }, { name: 'Unsaleable', value: total('cracked') + total('damaged') + total('rejected') }].filter((x) => x.value > 0)} />,
    };
  } },
  { key: 'hatchery', group: 'Eggs & hatchery', title: 'Hatchery performance', scope: 'none', dated: true, note: 'Filtered by setting date; company-wide.', build: ({ db, range }) => {
    const rows = db.incubations.filter((b) => inRange(b.setDate, range)).map((b) => ({ ...b, h: C.hatchMetrics(b) })).sort((a, b) => b.setDate.localeCompare(a.setDate));
    const done = rows.filter((r) => r.h.stage === 'Hatched').reverse();
    return {
      rows,
      columns: [strongCol('Batch', (r) => r.code), dateCol('Set on', (r) => r.setDate), numCol('Eggs set', (r) => r.eggsSet), badgeCol('Stage', (r) => r.h.stage), pctCol('Fertility', (r) => r.h.fertility), pctCol('Hatchability', (r) => r.h.hatchability), pctCol('Hatch of fertile', (r) => r.h.hatchOfFertile), numCol('Saleable chicks', (r) => r.h.chicks)],
      chartTitle: 'Hatchability by batch', chart: bars(done.map((r) => r.code), [{ name: 'Hatchability %', data: done.map((r) => Number(r.h.hatchability.toFixed(1))) }], (v) => pct(v)),
    };
  } },
  { key: 'vaccination', group: 'Health & stock', title: 'Vaccination', scope: 'batch', dated: true, note: 'Filtered by due date, including the next 60 days when the range ends today.', build: ({ db, flocks, range }) => {
    const ids = new Set(flocks.map((f) => f.id));
    const to = range.to >= today() ? addDays(today(), 60) : range.to;
    const rows = inFlocks(db.vaccinations, ids).filter((v) => v.dueDate >= range.from && v.dueDate <= to)
      .map((v) => ({ ...v, batch: batchOf(db, v.flockId), state: v.status === 'Done' ? 'Done' : v.dueDate < today() ? 'Overdue' : 'Scheduled' })).sort((a, b) => b.dueDate.localeCompare(a.dueDate));
    const states = ['Done', 'Scheduled', 'Overdue'];
    return {
      rows,
      columns: [strongCol('Vaccine', (r) => r.vaccine), col('Batch', (r) => r.batch), dateCol('Due', (r) => r.dueDate), dateCol('Done on', (r) => r.doneDate), col('Method', (r) => r.method), numCol('Doses used', (r) => r.qtyUsed || 0), col('Administered by', (r) => r.administeredBy || '—'), badgeCol('Status', (r) => r.state)],
      chartTitle: 'Entries by status', chart: bars(states, [{ name: 'Entries', data: states.map((s) => rows.filter((r) => r.state === s).length) }]),
    };
  } },
  { key: 'medicine', group: 'Health & stock', title: 'Medicine consumption', scope: 'batch', dated: true, note: 'A record of what was used, not a treatment recommendation.', build: ({ db, flocks, range }) => {
    const ids = new Set(flocks.map((f) => f.id));
    const items = C.lookup(db, 'items');
    const rows = inFlocks(db.medications, ids).filter((m) => inRange(m.date, range)).map((m) => ({ ...m, batch: batchOf(db, m.flockId), item: items[m.itemId]?.name, unit: items[m.itemId]?.unit, cost: m.qty * (m.unitCost || 0) })).sort((a, b) => b.date.localeCompare(a.date));
    const byItem = Object.entries(groupBy(rows, (r) => r.item));
    return {
      rows,
      columns: [dateCol(), strongCol('Medicine', (r) => r.item), col('Batch', (r) => r.batch), numCol('Quantity', (r) => r.qty, 2), col('Unit', (r) => r.unit), moneyCol('Cost', (r) => r.cost), col('Prescribed by', (r) => r.prescribedBy), col('Reason', (r) => r.reason)],
      chartTitle: 'Cost by medicine', chart: bars(byItem.map(([n]) => n.split(' ')[0]), [{ name: 'Cost', data: byItem.map(([, l]) => sum(l, (r) => r.cost)) }], money),
    };
  } },
  { key: 'inventory', group: 'Health & stock', title: 'Inventory valuation', scope: 'none', note: 'Current stock at unit cost, company-wide. Own-produced eggs and chicks carry no cost value.', build: ({ db }) => {
    const rows = db.items.map((i) => ({ ...i, s: C.itemStatus(db, i) }));
    const cats = Object.entries(groupBy(rows, (r) => r.category)).map(([name, l]) => ({ name, value: sum(l, (r) => r.s.value) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
    return {
      rows,
      columns: [strongCol('Item', (r) => r.name), col('SKU', (r) => r.sku), col('Category', (r) => r.category), numCol('Quantity', (r) => r.s.qty), col('Unit', (r) => r.unit), moneyCol('Unit cost', (r) => r.cost), moneyCol('Value', (r) => r.s.value), badgeCol('Status', (r) => r.s.status)],
      summary: `Total stock value: ${money(sum(rows, (r) => r.s.value))}`,
      chartTitle: 'Value by category', chart: bars(cats.map((c) => c.name), [{ name: 'Value', data: cats.map((c) => c.value) }], money),
    };
  } },
  ...[['purchases', 'Purchases', 'suppliers', 'supplierId', 'Supplier'], ['sales', 'Sales', 'customers', 'customerId', 'Customer']].map(([key, title, parties, partyKey, label]) => ({
    key, group: 'Business', title, scope: 'farm', dated: true, build: ({ db, farms, range }) => {
      const ids = new Set(farms.map((f) => f.id));
      const rows = db[key].filter((d) => d.status !== 'Order' && ids.has(d.farmId) && inRange(d.date, range)).map((d) => ({ ...d, party: nameOf(db, parties, d[partyKey]), t: C.docTotals(db, d) })).sort((a, b) => b.date.localeCompare(a.date));
      const b = timeBuckets(range);
      return {
        rows,
        columns: [strongCol('Number', (r) => r.no), dateCol(), col(label, (r) => r.party), col('Farm', (r) => nameOf(db, 'farms', r.farmId)), moneyCol('Total', (r) => r.t.total), moneyCol('Returns', (r) => r.t.returned), moneyCol('Net', (r) => r.t.net), moneyCol('Paid', (r) => r.t.paid), moneyCol('Balance', (r) => r.t.balance), badgeCol('Payment', (r) => r.t.status)],
        summary: `Net total: ${money(sum(rows, (r) => r.t.net))}`,
        chartTitle: `${title} over time`, chart: bars(b.labels, [{ name: title, data: b.sum(rows, (r) => r.t.net) }], money),
      };
    },
  })),
  { key: 'income-expense', group: 'Business', title: 'Income and expenses', scope: 'farm', dated: true, build: ({ db, farms, range, allFarms }) => {
    const ids = new Set(farms.map((f) => f.id));
    const pick = (lines) => lines.filter((x) => (allFarms || ids.has(x.farmId)) && inRange(x.date, range));
    const income = pick(C.incomeLines(db));
    const expense = pick(C.expenseLines(db));
    const rows = [...income.map((x) => ({ ...x, id: `i${x.id}`, kind: 'Income' })), ...expense.map((x) => ({ ...x, id: `e${x.id}`, kind: 'Expense' }))].sort((a, b) => b.date.localeCompare(a.date));
    const b = timeBuckets(range);
    return {
      rows,
      columns: [dateCol(), strongCol('Type', (r) => r.kind), col('Category', (r) => r.category), col('Description', (r) => r.text || '—'), col('Farm', (r) => (r.farmId ? nameOf(db, 'farms', r.farmId) : 'Unassigned')), moneyCol('Amount', (r) => r.amount)],
      summary: `Income ${money(sum(income, (x) => x.amount))} · Expenses ${money(sum(expense, (x) => x.amount))}`,
      chartTitle: 'Income versus expenses', chart: bars(b.labels, [{ name: 'Income', data: b.sum(income, (x) => x.amount) }, { name: 'Expenses', color: CHART_COLORS[2], data: b.sum(expense, (x) => x.amount) }], money),
    };
  } },
  { key: 'pnl', group: 'Business', title: 'Profit and loss', scope: 'farm', dated: true, build: ({ db, farms, range, allFarms, farmId }) => {
    const pl = C.profitAndLoss(db, farmId, range);
    const b = timeBuckets(range);
    const income = b.sum(pl.income, (x) => x.amount);
    const expense = b.sum(pl.expense, (x) => x.amount);
    return {
      custom: <ProfitStatement pl={pl} subtitle={`${allFarms ? 'All farms' : farms[0]?.name} · ${range.from} to ${range.to}`} />,
      chartTitle: 'Profit over time', chart: <LineChart zero={false} labels={b.labels} format={moneyShort} series={[{ name: 'Profit', data: income.map((v, i) => v - expense[i]) }]} />,
    };
  } },
  { key: 'attendance', group: 'Business', title: 'Employee attendance', scope: 'farm', dated: true, build: ({ db, farms, range }) => {
    const ids = new Set(farms.map((f) => f.id));
    const rows = db.employees.filter((e) => ids.has(e.farmId)).map((e) => {
      const list = db.attendance.filter((a) => a.employeeId === e.id && inRange(a.date, range));
      const n = (s) => list.filter((a) => a.status === s).length;
      return { ...e, present: n('Present'), half: n('Half day'), leave: n('Leave'), absent: n('Absent'), rate: list.length ? ((n('Present') + n('Half day') / 2) / list.length) * 100 : NaN };
    });
    return {
      rows,
      columns: [strongCol('Employee', (r) => r.name), col('ID', (r) => r.code), col('Department', (r) => r.department), numCol('Present', (r) => r.present), numCol('Half day', (r) => r.half), numCol('Leave', (r) => r.leave), numCol('Absent', (r) => r.absent), pctCol('Attendance', (r) => r.rate)],
      chartTitle: 'Attendance rate', chart: bars(rows.map((r) => r.name.replace(/^Dr\. /, '').split(' ')[0]), [{ name: 'Attendance %', data: rows.map((r) => Math.round(r.rate || 0)) }], (v) => pct(v, 0)),
    };
  } },
];
