import { LuPlus } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, Card, Details, EmptyState, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { BarChart, LineChart, timeBuckets } from '../../components/charts/Charts.jsx';
import { EggCollections } from '../../features/eggs.jsx';
import { col, dateCol, numCol, pctCol, strongCol } from '../../features/columns.jsx';
import { nameOf } from '../../features/options.js';
import { Link, useNavigate } from '../../lib/router.jsx';
import * as C from '../../services/calculations.js';
import { CHART_COLORS } from '../../constants/index.js';
import { fmtShort } from '../../utils/date.js';
import { num, pct, sum } from '../../utils/format.js';

/** Fertility and hatchability of a breeder flock from the hatchery batches its eggs went into. */
export function breederHatch(db, flockId) {
  const intakes = new Set(db.intakes.filter((i) => i.flockId === flockId).map((i) => i.id));
  const batches = db.incubations.filter((b) => intakes.has(b.intakeId)).map((b) => ({ ...b, h: C.hatchMetrics(b) }));
  const candled = batches.filter((b) => Number.isFinite(b.h.fertility));
  const hatched = batches.filter((b) => Number.isFinite(b.h.chicks));
  return {
    batches,
    fertility: candled.length ? (sum(candled, (b) => b.h.fertile) / sum(candled, (b) => b.eggsSet)) * 100 : NaN,
    hatchability: hatched.length ? (sum(hatched, (b) => b.h.chicks) / sum(hatched, (b) => b.eggsSet)) * 100 : NaN,
    chicks: sum(hatched, (b) => b.h.chicks),
  };
}

export function Breeder() {
  const { db, range, level } = useApp();
  const { flocks, byDate } = useScope();
  const navigate = useNavigate();
  const breeders = flocks.filter((f) => f.type === 'Breeder');
  const active = breeders.filter((f) => f.status === 'Active');
  const [tab, tabs] = useTabs([['overview', 'Flocks'], ['collection', 'Egg collection & grading'], ['fertility', 'Fertility & hatchability'], ['weight', 'Weight & uniformity'], ['report', 'Performance report']]);
  const data = breeders.map((f) => {
    const m = C.flockMetrics(db, f);
    const records = byDate(C.dailyFor(db, f.id));
    const eggs = C.eggStats(db, [f], range);
    return { ...f, m, h: breederHatch(db, f.id), eggs, dead: sum(records, (r) => r.dead), feed: sum(records, (r) => r.feedKg), hatching: sum(eggs.rows, (e) => e.hatching), ratio: m.males ? m.females / m.males : NaN };
  });
  const males = sum(active, (f) => C.flockMetrics(db, f).males);
  const females = sum(active, (f) => C.flockMetrics(db, f).females);
  const b = timeBuckets(range);
  const eggRows = data.flatMap((f) => f.eggs.rows);
  const records = data.flatMap((f) => byDate(C.dailyFor(db, f.id)));
  const batches = data.flatMap((f) => f.h.batches.map((x) => ({ ...x, source: f.batchId }))).sort((x, y) => y.setDate.localeCompare(x.setDate));
  const weighDates = [...new Set(records.filter((r) => r.avgWeight).map((r) => r.date))].sort();
  const weightSeries = (key) => data.map((f, i) => ({ name: f.batchId, color: CHART_COLORS[i % 5], data: weighDates.map((d) => records.find((r) => r.flockId === f.id && r.date === d)?.[key] || NaN) }));

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Breeder Management" description="Parent stock: sex ratio, hatching eggs, fertility and uniformity." crumbs={[['Breeder Management']]}
        actions={<>
          {level('flocks') >= 2 && <Button icon={LuPlus} onClick={() => navigate('/flocks?new=flocks&type=Breeder')}>Register breeder flock</Button>}
          {level('breeder') >= 2 && <Button variant="primary" icon={LuPlus} onClick={() => navigate('/breeder?tab=collection&new=eggCollections')}>Record egg collection</Button>}
        </>} />
      <StatGrid>
        <StatCard label="Females" value={num(females)} />
        <StatCard label="Males" value={num(males)} />
        <StatCard label="Male : female ratio" value={males ? `1 : ${(females / males).toFixed(1)}` : '—'} />
        <StatCard label="Hatching eggs" value={num(sum(data, (f) => f.hatching))} hint="Selected period" />
        <StatCard label="Mortality" value={num(sum(data, (f) => f.dead))} hint="Selected period" tone="warning" />
        <StatCard label="Feed consumed" value={`${num(sum(data, (f) => f.feed))} kg`} hint="Selected period" />
      </StatGrid>
      {tabs}
      {!breeders.length && <EmptyState title="No breeder flocks for this farm" message="Register a breeder flock or choose another farm." />}
      {tab === 'overview' && <>
        <div className="grid gap-4 lg:grid-cols-2">
          {data.map((f) => (
            <Card key={f.id} title={<Link to={`/flocks/${f.id}`} className="hover:text-primary">{f.batchId} · {f.breed}</Link>} subtitle={`${nameOf(db, 'sheds', f.shedId)} · ${f.m.age} days`} action={<Badge>{f.status}</Badge>}>
              <Details items={[['Females', num(f.m.females)], ['Males', num(f.m.males)], ['Male : female', Number.isFinite(f.ratio) ? `1 : ${f.ratio.toFixed(1)}` : '—'], ['Body weight', `${num(f.m.weight)} g`], ['Uniformity', f.m.uniformity ? `${f.m.uniformity}%` : '—'], ['Hen-day production', pct(f.eggs.henDay)], ['Fertility', pct(f.h.fertility)], ['Hatchability', pct(f.h.hatchability)]]} />
            </Card>
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card title="Daily mortality"><BarChart labels={b.labels} series={[{ name: 'Dead birds', color: '#C2413F', data: b.sum(records, (r) => r.dead) }]} /></Card>
          <Card title="Feed consumption (kg)"><BarChart labels={b.labels} series={[{ name: 'Feed (kg)', data: b.sum(records, (r) => r.feedKg) }]} /></Card>
        </div>
      </>}
      {tab === 'collection' && <>
        <Card title="Hatching egg grading"><LineChart zero={false} labels={b.labels} series={[{ name: 'Hatching eggs', data: b.sum(eggRows, (e) => e.hatching) }]} /></Card>
        <EggCollections type="Breeder" module="breeder" />
      </>}
      {tab === 'fertility' && <>
        <Card title="Fertility and hatchability by setting" subtitle="Percent of eggs set">
          <LineChart zero={false} format={(v) => pct(v)} labels={[...batches].reverse().map((x) => x.code)} series={[{ name: 'Fertility', data: [...batches].reverse().map((x) => x.h.fertility) }, { name: 'Hatchability', color: CHART_COLORS[1], data: [...batches].reverse().map((x) => x.h.hatchability) }]} />
        </Card>
        <DataTable exportName="breeder-fertility" rows={batches} onRowClick={() => navigate('/hatchery?tab=batches')} caption="Taken from hatchery batches set with eggs from each breeder flock."
          columns={[strongCol('Setting', (r) => r.code), col('Breeder flock', (r) => r.source), dateCol('Set date', (r) => r.setDate), numCol('Eggs set', (r) => r.eggsSet), numCol('Fertile', (r) => r.h.fertile), pctCol('Fertility', (r) => r.h.fertility), numCol('Chicks', (r) => r.h.chicks), pctCol('Hatchability', (r) => r.h.hatchability)]} />
      </>}
      {tab === 'weight' && <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Body weight (g)"><LineChart zero={false} labels={weighDates.map(fmtShort)} series={weightSeries('avgWeight')} /></Card>
        <Card title="Uniformity (%)"><LineChart zero={false} labels={weighDates.map(fmtShort)} series={weightSeries('uniformity')} /></Card>
      </div>}
      {tab === 'report' && <DataTable exportName="breeder-performance" title="Breeder performance report" rows={data}
        columns={[strongCol('Batch', (r) => r.batchId), numCol('Age (d)', (r) => r.m.age), numCol('Females', (r) => r.m.females), numCol('Males', (r) => r.m.males), numCol('Mortality (period)', (r) => r.dead), numCol('Feed kg (period)', (r) => r.feed), numCol('Eggs (period)', (r) => r.eggs.total), numCol('Hatching eggs', (r) => r.hatching), pctCol('Hen-day', (r) => r.eggs.henDay), pctCol('Fertility', (r) => r.h.fertility), pctCol('Hatchability', (r) => r.h.hatchability), numCol('Chicks', (r) => r.h.chicks), numCol('Weight (g)', (r) => r.m.weight), numCol('Uniformity %', (r) => r.m.uniformity)]} />}
    </div>
  );
}
