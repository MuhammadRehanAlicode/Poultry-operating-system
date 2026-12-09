import { LuPlus, LuTruck } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, Card, IconButton, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { BarChart, DonutChart, LineChart, timeBuckets } from '../../components/charts/Charts.jsx';
import { EggCollections } from '../../features/eggs.jsx';
import { col, dateCol, moneyCol, numCol, pctCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { nameOf } from '../../features/options.js';
import { useNavigate } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { EGG_GRADES, EGGS_PER_TRAY, CHART_COLORS } from '../../constants/index.js';
import { fmtShort } from '../../utils/date.js';
import { money, moneyShort, num, pct, sum, groupBy } from '../../utils/format.js';

export const NEXT_DELIVERY = { Pending: 'Dispatched', Dispatched: 'Delivered' };

export function Layers() {
  const { db, range, level, toast } = useApp();
  const { flocks, scope } = useScope();
  const navigate = useNavigate();
  const layers = flocks.filter((f) => f.type === 'Layer');
  const [tab, tabs] = useTabs([['production', 'Production'], ['collection', 'Egg collection'], ['stock', 'Egg stock & trays'], ['sales', 'Sales & dispatch'], ['report', 'Daily report']]);
  const stats = C.eggStats(db, layers, range);
  const eggSales = scope(db.sales).filter((s) => s.lines.some((l) => l.type === 'Eggs')).sort((a, b) => b.date.localeCompare(a.date));
  const revenue = sum(C.scoped(C.incomeLines(db).filter((x) => x.type === 'Eggs'), 'all', range).filter((x) => eggSales.some((s) => s.id === x.saleId && s.lines.some((l) => EGG_GRADES.some((g) => g[2] === l.itemId)))), (x) => x.amount);
  const b = timeBuckets(range);
  const grades = [...EGG_GRADES.map(([k, label]) => [k, label]), ['cracked', 'Cracked'], ['damaged', 'Damaged'], ['rejected', 'Rejected']];
  const byDay = Object.values(groupBy(stats.rows, (r) => `${r.date}|${r.flockId}`)).map((list) => {
    const r = list[0];
    const f = C.lookup(db, 'flocks')[r.flockId];
    const hens = C.birdsAt(db, f, r.date);
    return { id: r.id, date: r.date, batch: f.batchId, hens, total: C.totalEggs(r), saleable: C.saleableEggs(r), henDay: (C.totalEggs(r) / hens) * 100, production: (C.totalEggs(r) / C.placedBirds(db, f)) * 100, trays: C.saleableEggs(r) / EGGS_PER_TRAY, weight: r.avgWeight };
  }).sort((a, c) => c.date.localeCompare(a.date));
  const dates = [...new Set(byDay.map((r) => r.date))].sort();
  const eggItems = db.items.filter((i) => i.category === 'Eggs');
  const trayMoves = C.stockMoves(db).filter((m) => m.itemId === 'itm_tray').reverse();

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Layer Management" description="Egg collection, grading, stock, trays and dispatch." crumbs={[['Layer Management']]}
        actions={<>
          {level('flocks') >= 2 && <Button icon={LuPlus} onClick={() => navigate('/flocks?new=flocks&type=Layer')}>Register layer flock</Button>}
          {level('layers') >= 2 && <Button variant="primary" icon={LuPlus} onClick={() => navigate('/layers?tab=collection&new=eggCollections')}>Record egg collection</Button>}
        </>} />
      <StatGrid>
        <StatCard label="Total eggs" value={num(stats.total)} hint="Layer flocks, selected period" />
        <StatCard label="Saleable eggs" value={num(stats.saleable)} hint={pct(stats.total ? (stats.saleable / stats.total) * 100 : NaN)} />
        <StatCard label="Egg production %" value={pct(stats.production)} hint="Per hen housed" />
        <StatCard label="Hen-day production" value={pct(stats.henDay)} hint="Per live hen per day" />
        <StatCard label="Egg revenue" value={moneyShort(revenue)} hint="Graded table egg sales" />
        <StatCard label="Average egg weight" value={Number.isFinite(stats.avgWeight) ? `${stats.avgWeight.toFixed(1)} g` : '—'} />
      </StatGrid>
      {tabs}
      {tab === 'production' && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card title="Egg production" subtitle="Total and saleable eggs"><LineChart zero={false} labels={b.labels} series={[{ name: 'Total', data: b.sum(stats.rows, C.totalEggs) }, { name: 'Saleable', color: CHART_COLORS[1], data: b.sum(stats.rows, C.saleableEggs) }]} /></Card>
          <Card title="Grade distribution"><DonutChart centerLabel="Eggs" data={[...EGG_GRADES.map(([k, label]) => ({ name: label, value: sum(stats.rows, (r) => r[k]) })), { name: 'Cracked, damaged, rejected', value: stats.total - stats.saleable }]} /></Card>
          <Card title="Hen-day production by batch" subtitle="Percent per day" className="xl:col-span-2"><LineChart zero={false} format={(v) => pct(v)} labels={dates.map(fmtShort)} series={layers.filter((f) => byDay.some((r) => r.batch === f.batchId)).map((f, i) => ({ name: f.batchId, color: CHART_COLORS[i % 5], data: dates.map((d) => byDay.find((r) => r.date === d && r.batch === f.batchId)?.henDay ?? NaN) }))} /></Card>
        </div>
      )}
      {tab === 'collection' && <EggCollections type="Layer" module="layers" />}
      {tab === 'stock' && <>
        <StatGrid>
          <StatCard label="Eggs in stock" value={num(sum(eggItems, (i) => C.stockOf(db, i.id)))} hint="All grades, all stores" />
          <StatCard label="Full trays equivalent" value={num(Math.floor(sum(eggItems, (i) => C.stockOf(db, i.id)) / EGGS_PER_TRAY))} />
          <StatCard label="Empty trays on hand" value={num(C.stockOf(db, 'itm_tray'))} tone="warning" to="/inventory" />
          <StatCard label="Trays dispatched in period" value={num(-sum(trayMoves.filter((m) => m.type === 'Dispatch' && m.date >= range.from && m.date <= range.to), (m) => m.qty))} />
        </StatGrid>
        <DataTable exportName="egg-stock" rows={eggItems} columns={[strongCol('Grade', (r) => r.name), numCol('Eggs in stock', (r) => C.stockOf(db, r.id)), numCol('Full trays', (r) => Math.floor(C.stockOf(db, r.id) / EGGS_PER_TRAY)), numCol('Loose eggs', (r) => C.stockOf(db, r.id) % EGGS_PER_TRAY), moneyCol('List price / tray', (r) => r.price * EGGS_PER_TRAY), moneyCol('Stock value at list', (r) => C.stockOf(db, r.id) * r.price)]} />
        <h2 className="text-[1.05rem] font-semibold">Tray movements</h2>
        <DataTable exportName="tray-movements" rows={trayMoves} caption="Trays leave stock automatically when eggs are invoiced by the tray. Add trays through Purchases or Inventory."
          columns={[dateCol(), col('Movement', (r) => r.type), col('Reference', (r) => r.ref), numCol('Trays', (r) => r.qty)]} />
      </>}
      {tab === 'sales' && (
        <DataTable exportName="egg-sales" rows={eggSales} onRowClick={(r) => navigate(`/sales?view=${r.id}`)} filters={[{ label: 'Delivery', get: (r) => r.delivery }]}
          toolbar={level('sales') >= 2 && <Button size="sm" variant="primary" icon={LuPlus} onClick={() => navigate('/sales?new=sales&lineType=Eggs')}>New egg sale</Button>}
          actions={(r) => level('layers') >= 2 && NEXT_DELIVERY[r.delivery] && <IconButton icon={LuTruck} label={`Mark ${NEXT_DELIVERY[r.delivery]}`} onClick={() => { store.update('sales', r.id, { delivery: NEXT_DELIVERY[r.delivery] }, `Marked ${r.no} ${NEXT_DELIVERY[r.delivery]}`); toast(`${r.no} marked ${NEXT_DELIVERY[r.delivery].toLowerCase()}`); }} />}
          columns={[strongCol('Invoice', (r) => r.no), dateCol(), col('Customer', (r) => nameOf(db, 'customers', r.customerId)), numCol('Trays', (r) => sum(r.lines.filter((l) => l.type === 'Eggs' && l.unit === 'tray'), (l) => l.qty)), moneyCol('Amount', (r) => C.docTotals(db, r).total), col('Vehicle', (r) => r.vehicle || '—'), badgeCol('Delivery', (r) => r.delivery), col('Payment', (r) => C.docTotals(db, r).status, (r) => <Badge>{C.docTotals(db, r).status}</Badge>)]} />
      )}
      {tab === 'report' && <>
        <Card title="Trays produced per day"><BarChart labels={dates.map(fmtShort)} series={[{ name: 'Trays', data: dates.map((d) => Math.round(sum(byDay.filter((r) => r.date === d), (r) => r.trays))) }]} /></Card>
        <DataTable exportName="daily-egg-report" title="Daily egg production report" rows={byDay} filters={[{ label: 'Batch', get: (r) => r.batch }]}
          columns={[dateCol(), strongCol('Batch', (r) => r.batch), numCol('Hens', (r) => r.hens), numCol('Total eggs', (r) => r.total), numCol('Saleable', (r) => r.saleable), numCol('Trays', (r) => r.trays, 1), pctCol('Hen-day', (r) => r.henDay), pctCol('Production', (r) => r.production), numCol('Egg weight (g)', (r) => r.weight || NaN, 1), moneyCol('Est. value', (r) => r.saleable * (sum(EGG_GRADES, (g) => C.eggPrices(db)[g[2]]) / 4))]} />
      </>}
    </div>
  );
}
