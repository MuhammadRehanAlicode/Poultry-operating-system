import { useState } from 'react';
import { LuPlus, LuCalendarClock, LuReceipt } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, Card, EmptyState, IconButton, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { FormModal } from '../../components/forms/Form.jsx';
import { BarChart, LineChart } from '../../components/charts/Charts.jsx';
import { col, dateCol, moneyCol, numCol, pctCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { customerOptions, nameOf } from '../../features/options.js';
import { useNavigate } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { addDays, fmtShort, today } from '../../utils/date.js';
import { fixed, money, num, pct, sum } from '../../utils/format.js';

export function harvestPlan(db, flock) {
  const m = C.flockMetrics(db, flock);
  const daysLeft = Math.max(0, flock.cycleDays - m.age);
  const ratio = m.weight && C.dailyRows(db, flock).some((r) => r.avgWeight)
    ? (() => { const r = C.dailyRows(db, flock).filter((x) => x.avgWeight).pop(); return r.avgWeight / C.standardWeight(r.age); })() : 1;
  const weight = Math.round(C.standardWeight(flock.cycleDays) * ratio);
  const recent = C.dailyRows(db, flock).slice(-7);
  const rate = recent.length ? sum(recent, (r) => r.mortalityPct) / recent.length / 100 : 0;
  const birds = Math.round(m.live * (1 - rate) ** daysLeft);
  const kg = (birds * weight) / 1000;
  const sold = C.birdSales(db).filter((s) => s.kg > 0);
  const price = sold.length ? sum(sold, (s) => s.amount) / sum(sold, (s) => s.kg) : 0;
  return { age: m.age, daysLeft, date: addDays(today(), daysLeft), weight, birds, kg, value: kg * price, price };
}

export function Broiler() {
  const { db, level, toast } = useApp();
  const { flocks, byDate } = useScope();
  const navigate = useNavigate();
  const broilers = flocks.filter((f) => f.type === 'Broiler').sort((a, b) => b.placementDate.localeCompare(a.placementDate));
  const active = broilers.filter((f) => f.status === 'Active');
  const [selected, setSelected] = useState('');
  const [plan, setPlan] = useState(null);
  const flock = broilers.find((f) => f.id === selected) || active[0] || broilers[0];
  const [tab, tabs] = useTabs([['performance', 'Performance'], ['growth', 'Growth'], ['harvest', 'Harvest planning'], ['sales', 'Bird sales'], ['profit', 'Profitability']]);
  const manage = level('broiler') >= 2;
  const metrics = broilers.map((f) => ({ ...f, m: C.flockMetrics(db, f) }));
  const avg = (key) => { const v = metrics.filter((r) => r.status === 'Active' && Number.isFinite(r.m[key])); return v.length ? sum(v, (r) => r.m[key]) / v.length : NaN; };
  const rows = flock ? C.dailyRows(db, flock) : [];
  let cumFeed = 0;
  const weekly = [];
  rows.forEach((r) => {
    cumFeed += r.feedKg;
    if (r.avgWeight && r.age % 7 === 0) {
      const prev = weekly[weekly.length - 1];
      weekly.push({ id: r.id, week: r.age / 7, age: r.age, weight: r.avgWeight, gain: r.avgWeight - (prev?.weight ?? 42), expected: C.standardWeight(r.age), feed: cumFeed, fcr: cumFeed / ((r.closing * r.avgWeight) / 1000), mortality: r.cumMortalityPct });
    }
  });
  const weighed = rows.filter((r) => r.avgWeight);
  const sales = byDate(C.birdSales(db).filter((s) => broilers.some((f) => f.id === s.flockId)));
  const eco = broilers.map((f) => {
    const e = C.flockEconomics(db, f);
    const part = (cat) => sum(e.byCategory[cat] || [], (x) => x.amount);
    const feed = part('Feed expenses');
    const chicks = part('Chick purchases');
    const health = part('Medicine expenses') + part('Vaccination');
    return { id: f.id, batch: f.batchId, status: f.status, chicks, feed, health, other: e.cost - feed - chicks - health, cost: e.cost, revenue: e.revenue, profit: e.profit };
  });

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Broiler Management" description="Growth, feed efficiency, harvest planning and batch returns." crumbs={[['Broiler Management']]}
        actions={level('flocks') >= 2 && <Button variant="primary" icon={LuPlus} onClick={() => navigate('/flocks?new=flocks&type=Broiler')}>Register broiler flock</Button>} />
      <StatGrid>
        <StatCard label="Live broilers" value={num(sum(active, (f) => C.liveBirds(db, f)))} hint={`${active.length} active batches`} />
        <StatCard label="Average FCR" value={fixed(avg('fcr'))} hint="Active batches, to date" />
        <StatCard label="Average EPEF" value={fixed(avg('epef'), 0)} hint="Active batches, to date" />
        <StatCard label="Average livability" value={pct(avg('livability'), 2)} />
      </StatGrid>
      {tabs}
      {!broilers.length ? <EmptyState title="No broiler flocks for this farm" message="Register a broiler flock or choose another farm." /> : <>
        {tab === 'performance' && (
          <DataTable exportName="broiler-performance" rows={metrics} onRowClick={(r) => navigate(`/flocks/${r.id}`)}
            caption="FCR = feed used ÷ (live weight on hand + weight sold). EPEF = livability % × weight (kg) × 100 ÷ (FCR × age). Early-age values are naturally low."
            columns={[strongCol('Batch', (r) => r.batchId), badgeCol('Status', (r) => r.status), numCol('Age (d)', (r) => r.m.age), numCol('Live birds', (r) => r.m.live), numCol('Dead', (r) => r.m.dead), pctCol('Mortality', (r) => r.m.mortalityPct, 2),
              numCol('Feed (kg)', (r) => r.m.feedKg), numCol('Weight (g)', (r) => r.m.weight), numCol('Daily gain (g)', (r) => r.m.adg, 1), numCol('FCR', (r) => r.m.fcr, 2), numCol('EPEF', (r) => r.m.epef)]} />
        )}
        {tab === 'growth' && flock && <>
          <label className="flex items-center gap-2 font-medium">Batch
            <select className="input w-auto!" value={flock.id} onChange={(e) => setSelected(e.target.value)}>{broilers.map((f) => <option key={f.id} value={f.id}>{f.batchId} · {f.status}</option>)}</select>
          </label>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Expected versus actual weight" subtitle="Grams, by age in days"><LineChart labels={weighed.map((r) => `Day ${r.age}`)} series={[{ name: 'Actual', data: weighed.map((r) => r.avgWeight) }, { name: 'Expected', color: '#8A968F', dashed: true, data: weighed.map((r) => C.standardWeight(r.age)) }]} /></Card>
            <Card title="Weekly weight gain" subtitle="Grams gained in each week"><BarChart labels={weekly.map((w) => `Week ${w.week}`)} series={[{ name: 'Gain (g)', data: weekly.map((w) => w.gain) }]} /></Card>
            <Card title="Daily feed intake" subtitle="Grams per bird"><LineChart area labels={rows.map((r) => fmtShort(r.date))} series={[{ name: 'g per bird', color: '#D9730D', data: rows.map((r) => r.feedPerBird) }]} /></Card>
            <Card title="Daily mortality" subtitle="Birds"><BarChart labels={rows.map((r) => fmtShort(r.date))} series={[{ name: 'Dead birds', color: '#C2413F', data: rows.map((r) => r.dead) }]} /></Card>
          </div>
          <DataTable exportName={`${flock.batchId}-weekly`} rows={weekly} columns={[col('Week', (r) => r.week), numCol('Age (d)', (r) => r.age), numCol('Weight (g)', (r) => r.weight), numCol('Gain (g)', (r) => r.gain), numCol('Expected (g)', (r) => r.expected), pctCol('Vs expected', (r) => (r.weight / r.expected) * 100), numCol('Cumulative feed (kg)', (r) => r.feed), numCol('FCR', (r) => r.fcr, 2), pctCol('Cum. mortality', (r) => r.mortality, 2)]} />
        </>}
        {tab === 'harvest' && (
          <DataTable exportName="harvest-plan" rows={active.map((f) => ({ ...f, p: harvestPlan(db, f) }))}
            caption="Projection from the latest weighing against the reference curve, recent mortality and the average live-bird price on past invoices. An estimate, not a guarantee."
            actions={(r) => manage && <>
              <IconButton icon={LuCalendarClock} label="Edit harvest plan" onClick={() => setPlan(r)} />
              {level('sales') >= 2 && <IconButton icon={LuReceipt} label="Record bird sale" onClick={() => navigate(`/sales?new=sales&lineType=Live%20birds&flockId=${r.id}`)} />}
            </>}
            columns={[strongCol('Batch', (r) => r.batchId), numCol('Age (d)', (r) => r.p.age), numCol('Harvest age (d)', (r) => r.cycleDays), dateCol('Harvest date', (r) => r.p.date), col('Readiness', (r) => (r.p.daysLeft <= 0 ? 'Ready' : `${r.p.daysLeft} days`), (r) => <Badge tone={r.p.daysLeft <= 7 ? 'amber' : 'grey'}>{r.p.daysLeft <= 0 ? 'Ready' : `${r.p.daysLeft} days`}</Badge>),
              numCol('Projected birds', (r) => r.p.birds), numCol('Projected weight (g)', (r) => r.p.weight), numCol('Projected kg', (r) => r.p.kg), moneyCol('Projected value', (r) => r.p.value), col('Planned buyer', (r) => (r.buyerId ? nameOf(db, 'customers', r.buyerId) : '—'))]} />
        )}
        {tab === 'sales' && <DataTable exportName="broiler-sales" rows={sales} onRowClick={(r) => navigate(`/sales?view=${r.saleId}`)} columns={[dateCol(), col('Invoice', (r) => r.no), strongCol('Batch', (r) => nameOf(db, 'flocks', r.flockId, 'batchId')), numCol('Birds', (r) => r.birds), numCol('Weight (kg)', (r) => r.kg), numCol('Avg kg / bird', (r) => (r.birds ? r.kg / r.birds : NaN), 2), moneyCol('Price / kg', (r) => (r.kg ? r.amount / r.kg : 0)), moneyCol('Amount', (r) => r.amount)]} />}
        {tab === 'profit' && <>
          <Card title="Batch profitability" subtitle="Active batches show cost to date; revenue arrives at sale."><BarChart labels={eco.map((e) => e.batch)} series={[{ name: 'Revenue', data: eco.map((e) => e.revenue) }, { name: 'Cost', color: '#D9730D', data: eco.map((e) => e.cost) }]} format={money} /></Card>
          <DataTable exportName="broiler-profitability" rows={eco} onRowClick={(r) => navigate(`/flocks/${r.id}?tab=profit`)} columns={[strongCol('Batch', (r) => r.batch), badgeCol('Status', (r) => r.status), moneyCol('Chicks', (r) => r.chicks), moneyCol('Feed', (r) => r.feed), moneyCol('Health', (r) => r.health), moneyCol('Other', (r) => r.other), moneyCol('Total cost', (r) => r.cost), moneyCol('Revenue', (r) => r.revenue), moneyCol('Profit / loss', (r) => r.profit)]} />
        </>}
      </>}
      {plan && <FormModal title={`Harvest plan · ${plan.batchId}`} onClose={() => setPlan(null)} initial={{ cycleDays: plan.cycleDays, buyerId: plan.buyerId || '', harvestNote: plan.harvestNote || '' }}
        fields={[{ name: 'cycleDays', label: 'Target harvest age (days)', type: 'number', integer: true, min: 20, max: 70 }, { name: 'buyerId', label: 'Planned buyer', type: 'select', options: customerOptions(db), required: false }, { name: 'harvestNote', label: 'Plan notes', type: 'textarea', required: false }]}
        onSubmit={(v) => { store.update('flocks', plan.id, v, `Updated harvest plan for ${plan.batchId}`); toast('Harvest plan saved'); }} />}
    </div>
  );
}
