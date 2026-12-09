import {
  LuWarehouse, LuHouse, LuBird, LuUsers, LuHeartPulse, LuTriangleAlert, LuWheat, LuEgg, LuTrendingUp, LuTrendingDown, LuWallet, LuSyringe, LuPackage, LuPill, LuSiren, LuActivity, LuListTodo, LuTrophy,
} from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Card, EmptyState, PageHeader, Progress, StatCard, StatGrid, cx } from '../../components/common/ui.jsx';
import { BarChart, LineChart, timeBuckets } from '../../components/charts/Charts.jsx';
import { Link } from '../../lib/router.jsx';
import { CHART_COLORS, BROILER_STANDARD } from '../../constants/index.js';
import { fmtDate, fmtShort, today, inRange } from '../../utils/date.js';
import { compact, money, moneyShort, num, pct, sum } from '../../utils/format.js';
import * as C from '../../services/calculations.js';
import { buildAlerts } from '../../services/alerts.js';

const ListCard = ({ title, icon: Icon, to, items, empty }) => (
  <Card title={<span className="flex items-center gap-2"><Icon className="size-4 text-muted" aria-hidden />{title}</span>} action={to && <Link to={to} className="text-[0.84rem] font-medium text-primary hover:underline">View all</Link>} bodyClass="px-4 pb-3 pt-2 sm:px-5">
    {items.length ? (
      <ul className="divide-y divide-line">
        {items.map(([key, main, sub, aside, link]) => (
          <li key={key}>
            <Link to={link || to} className="flex items-center justify-between gap-3 py-2 hover:text-primary">
              <span className="min-w-0"><span className="block truncate font-medium">{main}</span><span className="block truncate text-[0.8rem] text-muted">{sub}</span></span>
              <span className="tnum shrink-0 text-end">{aside}</span>
            </Link>
          </li>
        ))}
      </ul>
    ) : <EmptyState title={empty} />}
  </Card>
);

export function Dashboard() {
  const { db, range, farmId, enabled, level } = useApp();
  const { scope, byFarm, farms, flocks } = useScope();
  const showMoney = level('finance') > 0 || level('sales') > 0;
  const T = today();
  const active = flocks.filter((f) => f.status === 'Active');
  const sheds = byFarm(db.sheds);
  const daily = scope(db.dailyRecords);
  const eggs = scope(db.eggCollections);
  const todayRecords = byFarm(db.dailyRecords).filter((r) => r.date === T);
  const todayEggs = byFarm(db.eggCollections).filter((r) => r.date === T);
  const pl = C.profitAndLoss(db, farmId, range);
  const live = sum(active, (f) => C.liveBirds(db, f));
  const placed = sum(active, (f) => C.placedBirds(db, f));
  const b = timeBuckets(range);
  const per = b.unit === 'day' ? 'Daily' : b.unit === 'week' ? 'Weekly' : 'Monthly';
  const rangeText = `${fmtShort(range.from)} – ${fmtShort(range.to)}`;
  const pending = active.length - todayRecords.filter((r) => active.some((f) => f.id === r.flockId)).length;

  const broilers = flocks.filter((f) => f.type === 'Broiler' && (f.status === 'Active' || inRange(f.closedDate || '', range)));
  const weeks = [7, 14, 21, 28, 35, 42];
  const weightSeries = [
    ...broilers.slice(0, 4).map((f, i) => {
      const rows = C.dailyRows(db, f);
      return { name: f.batchId, color: CHART_COLORS[i], data: weeks.map((d) => rows.find((r) => r.age === d && r.avgWeight)?.avgWeight ?? NaN) };
    }),
    { name: 'Standard', color: '#8A968F', dashed: true, data: weeks.map((d) => BROILER_STANDARD.find((s) => s[0] === d)[1]) },
  ];

  const performance = farms.map((farm) => {
    const p = C.profitAndLoss(db, farm.id, range);
    const records = db.dailyRecords.filter((r) => r.farmId === farm.id && inRange(r.date, range));
    const birds = sum(db.flocks.filter((f) => f.farmId === farm.id && f.status === 'Active'), (f) => C.liveBirds(db, f));
    return { farm, ...p, birds, mortality: birds ? (sum(records, (r) => r.dead) / birds) * 100 : 0, margin: p.revenue ? (p.profit / p.revenue) * 100 : NaN };
  });
  const ranked = [...performance].sort((x, y) => y.profit - x.profit);

  const transactions = [
    ...byFarm(db.sales).map((s) => ({ id: s.id, date: s.date, text: s.no, sub: C.lookup(db, 'customers')[s.customerId]?.name, amount: C.docTotals(db, s).total, link: `/sales?view=${s.id}` })),
    ...byFarm(db.purchases).filter((p) => p.status !== 'Order').map((p) => ({ id: p.id, date: p.date, text: p.no, sub: C.lookup(db, 'suppliers')[p.supplierId]?.name, amount: -C.docTotals(db, p).total, link: `/purchases?view=${p.id}` })),
    ...byFarm(db.expenses).map((e) => ({ id: e.id, date: e.date, text: e.category, sub: e.description, amount: -e.amount, link: '/finance?tab=expenses' })),
  ].filter((x) => inRange(x.date, range)).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 6);

  const flockMap = C.lookup(db, 'flocks');
  const vaccines = db.vaccinations.filter((v) => v.status !== 'Done' && flockMap[v.flockId]?.status === 'Active' && (farmId === 'all' || flockMap[v.flockId].farmId === farmId))
    .sort((x, y) => x.dueDate.localeCompare(y.dueDate)).slice(0, 5);
  const stock = db.items.map((i) => ({ item: i, ...C.itemStatus(db, i) }));
  const low = stock.filter((s) => s.status === 'Low stock' || s.status === 'Out of stock');
  const expiring = stock.filter((s) => (s.expiring || s.expired) && ['Medicines', 'Vaccines', 'Supplements'].includes(s.item.category));
  const critical = buildAlerts(db, farmId).filter((a) => a.priority === 'Critical').slice(0, 5);
  const tasks = db.tasks.filter((k) => k.status !== 'Completed').sort((x, y) => x.dueDate.localeCompare(y.dueDate)).slice(0, 5);

  return (
    <div className="animate-in">
      <PageHeader title="Dashboard" description={`Business overview · ${farmId === 'all' ? 'All farms' : farms[0]?.name} · ${fmtDate(range.from)} – ${fmtDate(range.to)}`} />
      <StatGrid>
        <StatCard label="Total Farms" value={num(farms.length)} icon={LuWarehouse} to="/farms" />
        <StatCard label="Total Sheds" value={num(sheds.length)} icon={LuHouse} hint={`${compact(sum(sheds, (s) => s.capacity))} bird capacity`} to="/farms" />
        <StatCard label="Active Flocks" value={num(active.length)} icon={LuBird} hint={pending > 0 ? `${pending} awaiting today's entry` : 'All entries in today'} to="/flocks" />
        <StatCard label="Total Birds" value={num(placed)} icon={LuUsers} hint="Placed in active flocks" />
        <StatCard label="Live Birds" value={num(live)} icon={LuHeartPulse} hint={placed ? `${pct((live / placed) * 100)} of placed` : ''} />
        <StatCard label="Today's Mortality" value={num(sum(todayRecords, (r) => r.dead))} icon={LuTriangleAlert} tone="danger" hint={`${num(sum(daily, (r) => r.dead))} in selected period`} to="/operations" />
        <StatCard label="Today's Feed" value={`${num(sum(todayRecords, (r) => r.feedKg))} kg`} icon={LuWheat} tone="warning" hint={`${compact(sum(daily, (r) => r.feedKg))} kg in period`} />
        <StatCard label="Today's Eggs" value={num(sum(todayEggs, C.totalEggs))} icon={LuEgg} tone="warning" hint={`${compact(sum(eggs, C.totalEggs))} in period`} />
        {showMoney && <>
          <StatCard label="Total Revenue" value={moneyShort(pl.revenue)} icon={LuTrendingUp} hint={rangeText} to="/finance" />
          <StatCard label="Total Expenses" value={moneyShort(pl.expenses)} icon={LuTrendingDown} tone="warning" hint={rangeText} to="/finance?tab=expenses" />
          <StatCard label="Net Profit" value={moneyShort(pl.profit)} icon={LuWallet} tone={pl.profit < 0 ? 'danger' : 'primary'} hint={pl.revenue ? `${pct((pl.profit / pl.revenue) * 100)} margin` : 'No revenue in period'} to="/finance?tab=pnl" />
        </>}
      </StatGrid>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Egg production trend" subtitle={`${per} total eggs`}>
          <LineChart area labels={b.labels} series={[{ name: 'Eggs', data: b.sum(eggs, C.totalEggs) }]} format={(v) => num(v)} />
        </Card>
        <Card title="Mortality trend" subtitle={`${per} birds lost`}>
          <LineChart area labels={b.labels} series={[{ name: 'Mortality', color: '#C2413F', data: b.sum(daily, (r) => r.dead) }]} format={(v) => num(v)} />
        </Card>
        <Card title="Feed consumption trend" subtitle={`${per} kg consumed`}>
          <BarChart labels={b.labels} series={[{ name: 'Feed (kg)', data: b.sum(daily, (r) => r.feedKg) }]} format={(v) => `${num(v)} kg`} />
        </Card>
        {showMoney && (
          <Card title="Revenue versus expenses" subtitle={`${per} amounts. Stock is expensed when used.`}>
            <BarChart labels={b.labels} series={[{ name: 'Revenue', data: b.sum(pl.income, (x) => x.amount) }, { name: 'Expenses', color: CHART_COLORS[2], data: b.sum(pl.expense, (x) => x.amount) }]} format={money} />
          </Card>
        )}
        {enabled('broiler') && (
          <Card title="Broiler weight performance" subtitle="Average body weight (g) by age in days, against reference standard">
            <LineChart labels={weeks.map((d) => `Day ${d}`)} series={weightSeries} format={(v) => `${num(v)} g`} />
          </Card>
        )}
        {showMoney && (
          <Card title="Farm-wise performance comparison" subtitle="Revenue, expenses and profit for the period">
            <BarChart labels={performance.map((p) => p.farm.code)} series={[{ name: 'Revenue', data: performance.map((p) => p.revenue) }, { name: 'Expenses', color: CHART_COLORS[2], data: performance.map((p) => p.expenses) }, { name: 'Profit', color: CHART_COLORS[1], data: performance.map((p) => p.profit) }]} format={money} />
          </Card>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Active flock overview" className="xl:col-span-2" action={<Link to="/flocks" className="text-[0.84rem] font-medium text-primary hover:underline">All flocks</Link>} bodyClass="px-0 pb-1 pt-2">
          {active.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[0.88rem]">
                <thead><tr className="text-[0.78rem] text-muted">{['Batch', 'Type', 'Age', 'Live birds', 'Mortality', 'Cycle progress'].map((h, i) => <th key={h} className={cx('px-3 py-2 font-medium whitespace-nowrap first:ps-5 last:pe-5', i > 1 && i < 5 ? 'text-end' : 'text-start')}>{h}</th>)}</tr></thead>
                <tbody>
                  {active.map((f) => {
                    const m = C.flockMetrics(db, f);
                    return (
                      <tr key={f.id} className="border-t border-line">
                        <td className="py-2 ps-5 pe-3"><Link to={`/flocks/${f.id}`} className="font-semibold text-primary hover:underline">{f.batchId}</Link></td>
                        <td className="px-3">{f.type}</td>
                        <td className="tnum px-3 text-end whitespace-nowrap">{m.age} d</td>
                        <td className="tnum px-3 text-end">{num(m.live)}</td>
                        <td className="tnum px-3 text-end">{pct(m.mortalityPct, 2)}</td>
                        <td className="min-w-28 py-2 ps-3 pe-5"><Progress value={(m.age / f.cycleDays) * 100} /><span className="text-[0.74rem] text-muted">{m.age} of {f.cycleDays} days</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No active flocks" />}
        </Card>
        <ListCard title="Critical farm alerts" icon={LuSiren} to="/tasks?tab=notifications" empty="No critical alerts" items={critical.map((a) => [a.id, a.title, a.detail, <Badge key="p">{a.priority}</Badge>, a.link])} />
        {showMoney && <ListCard title="Recent transactions" icon={LuWallet} to="/finance" empty="No transactions in period" items={transactions.map((x) => [x.id, x.text, `${fmtDate(x.date)} · ${x.sub || ''}`, <span key="a" className={x.amount > 0 ? 'font-semibold text-success-ink' : 'font-semibold'}>{x.amount > 0 ? '+' : '−'}{moneyShort(Math.abs(x.amount))}</span>, x.link])} />}
        <ListCard title="Upcoming vaccinations" icon={LuSyringe} to="/health?tab=schedule" empty="Nothing scheduled" items={vaccines.map((v) => [v.id, v.vaccine, `${flockMap[v.flockId].batchId} · ${fmtDate(v.dueDate)}`, <Badge key="s">{v.dueDate < T ? 'Overdue' : 'Scheduled'}</Badge>])} />
        <ListCard title="Low inventory warnings" icon={LuPackage} to="/inventory" empty="Stock levels are healthy" items={low.slice(0, 5).map((s) => [s.item.id, s.item.name, `Reorder level ${num(s.item.reorderLevel)} ${s.item.unit}`, <Badge key="q" tone={s.qty <= 0 ? 'red' : 'amber'}>{num(s.qty)} {s.item.unit}</Badge>])} />
        <ListCard title="Expiring medicines" icon={LuPill} to="/inventory" empty="Nothing expiring in 45 days" items={expiring.map((s) => [s.item.id, s.item.name, `Batch ${s.item.batchNo} · ${fmtDate(s.item.expiry)}`, <Badge key="d" tone={s.expired ? 'red' : 'amber'}>{s.expired ? 'Expired' : `${s.daysToExpiry} days`}</Badge>])} />
        <ListCard title="Pending tasks" icon={LuListTodo} to="/tasks?tab=tasks" empty="No pending tasks" items={tasks.map((k) => [k.id, k.title, `Due ${fmtDate(k.dueDate)} · ${C.lookup(db, 'employees')[k.assigneeId]?.name || 'Unassigned'}`, <Badge key="s">{k.dueDate < T ? 'Overdue' : k.status}</Badge>])} />
        {showMoney && <ListCard title="Top performing farms" icon={LuTrophy} to="/reports?report=farm" empty="No farms" items={ranked.map((p, i) => [p.farm.id, `${i + 1}. ${p.farm.name}`, `Margin ${pct(p.margin)} · mortality ${pct(p.mortality, 2)}`, <span key="p" className={cx('font-semibold', p.profit < 0 && 'text-danger-ink')}>{moneyShort(p.profit)}</span>, `/farms/${p.farm.id}`])} />}
        <ListCard title="Recent activities" icon={LuActivity} to="/users?tab=activity" empty="No activity yet" items={db.activity.slice(0, 5).map((a) => [a.id, a.text, `${a.user} · ${new Date(a.ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`, ''])} />
      </div>
    </div>
  );
}
