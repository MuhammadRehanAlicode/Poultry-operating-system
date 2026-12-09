import { useState } from 'react';
import { LuPencil, LuArrowLeftRight, LuPlus, LuArchive, LuClipboardList, LuRotateCcw, LuTrash2 } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { Badge, Button, Card, Details, EmptyState, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { FormModal } from '../../components/forms/Form.jsx';
import { LineChart, BarChart, DonutChart } from '../../components/charts/Charts.jsx';
import { useDelete } from '../../features/Resource.jsx';
import { nameOf } from '../../features/options.js';
import { Link, useNavigate, useParams } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { fmtDate, fmtShort, addDays, today } from '../../utils/date.js';
import { fixed, money, moneyShort, num, pct, sum } from '../../utils/format.js';
import { useDailyTable } from '../operations/Operations.jsx';
import { DailyModal } from '../operations/DailyEntry.jsx';
import { flockFields, flockRule, prepareFlock, removeFlockExtras } from './flockForm.js';
import { TransferModal, PlacementModal, CloseModal, reopenFlock } from './FlockActions.jsx';

const col = (header, value, render, align) => ({ header, value, render, align });
const moneyCol = (header, get) => col(header, get, (r) => money(get(r)), 'right');
const numCol = (header, get, d = 0) => col(header, get, (r) => num(get(r), d), 'right');
const dateCol = (header = 'Date', get = (r) => r.date) => col(header, get, (r) => <span className="whitespace-nowrap">{fmtDate(get(r))}</span>);

export function FlockDetail() {
  const { id } = useParams();
  const { db, level, toast, confirm } = useApp();
  const flock = db.flocks.find((f) => f.id === id);
  const [modal, setModal] = useState(null);
  const remove = useDelete();
  const navigate = useNavigate();
  const [tab, tabs] = useTabs([['overview', 'Overview'], ['daily', 'Daily records'], ['mortality', 'Mortality'], ['feed', 'Feed'], ['weight', 'Weight'], ['vaccinations', 'Vaccinations'], ['medication', 'Medication'], ['expenses', 'Expenses'], ['sales', 'Sales'], ['profit', 'Profitability'], ['history', 'History']]);
  const { table } = useDailyTable(db.dailyRecords.filter((r) => r.flockId === id));
  if (!flock) return <EmptyState title="Flock not found" action={<Link to="/flocks" className="text-primary">Back to flocks</Link>} />;

  const m = C.flockMetrics(db, flock);
  const rows = C.dailyRows(db, flock);
  const eco = C.flockEconomics(db, flock);
  const labels = rows.map((r) => fmtShort(r.date));
  const weighed = rows.filter((r) => r.avgWeight);
  const broiler = flock.type === 'Broiler';
  const manage = level('flocks') >= 2;
  const open = flock.status === 'Active';
  const sales = C.birdSales(db).filter((s) => s.flockId === id);
  const withdrawal = C.withdrawalUntil(db, id);
  const history = [
    { id: 'created', date: flock.placementDate, type: 'Placed', qty: flock.initialQty, note: `${flock.breed} placed in ${nameOf(db, 'sheds', flock.shedId, 'code')}` },
    ...db.flockEvents.filter((e) => e.flockId === id),
  ];
  const eggs = db.eggCollections.filter((e) => e.flockId === id).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="animate-in space-y-4">
      <PageHeader title={`${flock.batchId} · ${flock.name}`} description={`${flock.type} · ${flock.breed} · ${nameOf(db, 'farms', flock.farmId)}, ${nameOf(db, 'sheds', flock.shedId, 'code')}`}
        crumbs={[['Flock Management', '/flocks'], [flock.batchId]]}
        actions={<>
          <Badge>{flock.status}</Badge>
          {open && level('operations') >= 2 && <Button variant="primary" icon={LuClipboardList} onClick={() => setModal('daily')}>Daily entry</Button>}
          {manage && <Button icon={LuPencil} onClick={() => setModal('edit')}>Edit</Button>}
          {manage && open && <>
            <Button icon={LuArrowLeftRight} onClick={() => setModal('transfer')}>Transfer birds</Button>
            <Button icon={LuPlus} onClick={() => setModal('placement')}>Add placement</Button>
            <Button icon={LuArchive} onClick={() => setModal('close')}>Close flock</Button>
          </>}
          {manage && !open && <Button icon={LuRotateCcw} onClick={async () => { if (await confirm({ title: `Reopen ${flock.batchId}?`, message: 'The flock becomes active again and its closing write-off is removed.', confirmLabel: 'Reopen' })) { reopenFlock(flock); toast('Flock reopened'); } }}>Reopen</Button>}
          {manage && <Button icon={LuTrash2} onClick={async () => { if (await remove('flocks', flock, `flock ${flock.batchId}`, removeFlockExtras)) navigate('/flocks'); }}>Delete</Button>}
        </>} />
      {withdrawal && <p className="rounded-[12px] border border-warning bg-warning-soft px-4 py-2.5 text-warning-ink">Medicine withdrawal period is active until {fmtDate(withdrawal)}. Check with your veterinarian before selling birds or eggs from this flock.</p>}
      <StatGrid>
        <StatCard label="Live Birds" value={num(m.live)} hint={`of ${num(m.placed)} placed`} />
        <StatCard label="Age" value={`${m.age} days`} hint={`Cycle ${flock.cycleDays} days`} />
        <StatCard label="Cumulative mortality" value={pct(m.mortalityPct, 2)} hint={`${num(m.dead)} dead, ${num(m.culled)} culled`} tone="warning" />
        <StatCard label="Feed consumed" value={`${num(m.feedKg)} kg`} />
        <StatCard label="Average body weight" value={m.weight ? `${num(m.weight)} g` : '—'} hint={broiler ? `Standard ${num(m.expectedWeight)} g` : ''} />
        {broiler ? <>
          <StatCard label="Feed conversion ratio" value={fixed(m.fcr)} />
          <StatCard label="EPEF" value={fixed(m.epef, 0)} hint="European Production Efficiency Factor" />
        </> : <StatCard label="Eggs collected" value={num(sum(eggs, C.totalEggs))} />}
        <StatCard label="Livability" value={pct(m.livability, 2)} />
      </StatGrid>
      {tabs}

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Batch information">
            <Details items={[['Batch ID', flock.batchId], ['Poultry type', flock.type], ['Breed', flock.breed], ['Chick supplier', nameOf(db, 'suppliers', flock.supplierId)], ['Placement date', fmtDate(flock.placementDate)], ['Age at placement', `${flock.ageAtPlacement || 0} days`],
              ['Initial quantity', num(flock.initialQty)], ['Price per chick', money(flock.chickPrice)], flock.type !== 'Broiler' && ['Male / female placed', `${num(flock.males)} / ${num(flock.females)}`], ['Expected cycle', `${flock.cycleDays} days`], ['Expected end', fmtDate(addDays(flock.placementDate, Math.max(0, flock.cycleDays - (flock.ageAtPlacement || 0))))], flock.closedDate && ['Closed on', fmtDate(flock.closedDate)], ['Notes', flock.notes]]} />
          </Card>
          <Card title={eggs.length ? 'Egg production' : 'Body weight'} subtitle={eggs.length ? 'Total eggs per day' : 'Actual against reference standard (g)'}>
            {eggs.length ? <LineChart area zero={false} labels={eggs.map((e) => fmtShort(e.date))} series={[{ name: 'Eggs', data: eggs.map(C.totalEggs) }]} />
              : <LineChart labels={weighed.map((r) => `Day ${r.age}`)} series={[{ name: 'Actual', data: weighed.map((r) => r.avgWeight) }, { name: 'Standard', color: '#8A968F', dashed: true, data: weighed.map((r) => C.standardWeight(r.age)) }]} />}
          </Card>
        </div>
      )}
      {tab === 'daily' && table}
      {tab === 'mortality' && <>
        <Card title="Daily mortality"><BarChart labels={labels} series={[{ name: 'Dead birds', color: '#C2413F', data: rows.map((r) => r.dead) }]} /></Card>
        <DataTable exportName={`${flock.batchId}-mortality`} rows={[...rows].reverse()} columns={[dateCol(), numCol('Age (d)', (r) => r.age), numCol('Dead', (r) => r.dead), numCol('Culled', (r) => r.culled), col('Daily %', (r) => r.mortalityPct, (r) => pct(r.mortalityPct, 3), 'right'), numCol('Cumulative dead', (r) => r.cumDead), col('Cumulative %', (r) => r.cumMortalityPct, (r) => pct(r.cumMortalityPct, 2), 'right')]} />
      </>}
      {tab === 'feed' && <>
        <Card title="Feed intake per bird (g/day)"><LineChart area labels={labels} series={[{ name: 'g per bird', data: rows.map((r) => r.feedPerBird) }]} /></Card>
        <DataTable exportName={`${flock.batchId}-feed`} rows={[...rows].reverse()} columns={[dateCol(), col('Feed product', (r) => nameOf(db, 'items', r.feedItemId)), numCol('Feed (kg)', (r) => r.feedKg), numCol('g / bird', (r) => r.feedPerBird, 1), moneyCol('Feed cost', (r) => r.feedKg * r.feedCost), numCol('Water (L)', (r) => r.water)]} />
      </>}
      {tab === 'weight' && <>
        <Card title="Weight tracking (g)"><LineChart zero={false} labels={weighed.map((r) => `Day ${r.age}`)} series={[{ name: 'Actual', data: weighed.map((r) => r.avgWeight) }, ...(broiler ? [{ name: 'Standard', color: '#8A968F', dashed: true, data: weighed.map((r) => C.standardWeight(r.age)) }] : [])]} /></Card>
        <DataTable exportName={`${flock.batchId}-weight`} rows={weighed.map((r, i) => ({ ...r, gain: i ? r.avgWeight - weighed[i - 1].avgWeight : 0 })).reverse()} columns={[dateCol(), numCol('Age (d)', (r) => r.age), numCol('Weight (g)', (r) => r.avgWeight), numCol('Gain since last (g)', (r) => r.gain), ...(broiler ? [numCol('Standard (g)', (r) => C.standardWeight(r.age)), col('Vs standard', (r) => (r.avgWeight / C.standardWeight(r.age)) * 100, (r) => pct((r.avgWeight / C.standardWeight(r.age)) * 100), 'right')] : [numCol('Uniformity %', (r) => r.uniformity)])]} />
      </>}
      {tab === 'vaccinations' && <DataTable exportName={`${flock.batchId}-vaccinations`} rows={db.vaccinations.filter((v) => v.flockId === id).sort((a, b) => b.dueDate.localeCompare(a.dueDate))}
        toolbar={<Link to="/health?tab=schedule" className="text-[0.86rem] font-medium text-primary">Manage schedule</Link>}
        columns={[dateCol('Due date', (r) => r.dueDate), col('Vaccine', (r) => r.vaccine), col('Method', (r) => r.method), col('Status', (r) => (r.status !== 'Done' && r.dueDate < today() ? 'Overdue' : r.status), (r) => <Badge>{r.status !== 'Done' && r.dueDate < today() ? 'Overdue' : r.status}</Badge>), col('Done on', (r) => r.doneDate || '', (r) => (r.doneDate ? fmtDate(r.doneDate) : '—')), numCol('Doses', (r) => r.qtyUsed || 0)]} />}
      {tab === 'medication' && <DataTable exportName={`${flock.batchId}-medication`} rows={db.medications.filter((v) => v.flockId === id)}
        toolbar={<Link to="/health?tab=medications" className="text-[0.86rem] font-medium text-primary">Record medication</Link>}
        columns={[dateCol(), col('Medicine', (r) => nameOf(db, 'items', r.itemId)), numCol('Quantity', (r) => r.qty, 2), col('Dosage', (r) => r.dosage), col('Route', (r) => r.route), numCol('Days', (r) => r.durationDays), numCol('Withdrawal (d)', (r) => r.withdrawalDays), col('Reason', (r) => r.reason)]} />}
      {tab === 'expenses' && <DataTable exportName={`${flock.batchId}-expenses`} rows={eco.costs} columns={[dateCol(), col('Category', (r) => r.category), col('Description', (r) => r.text), moneyCol('Amount', (r) => r.amount)]} />}
      {tab === 'sales' && <DataTable exportName={`${flock.batchId}-sales`} rows={sales} caption="Live bird sales from this batch. Egg sales are pooled from stock and valued under Profitability."
        onRowClick={(r) => navigate(`/sales?view=${r.saleId}`)} columns={[dateCol(), col('Invoice', (r) => r.no), numCol('Birds', (r) => r.birds), numCol('Weight (kg)', (r) => r.kg), moneyCol('Amount', (r) => r.amount)]} />}
      {tab === 'profit' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Profitability to date">
            <Details items={[['Bird sales', money(eco.birdRevenue)], ['Egg value (collected × realised price)', money(eco.eggValue)], ['Total revenue', money(eco.revenue)], ['Direct costs', money(eco.cost)], [eco.profit >= 0 ? 'Profit' : 'Loss to date', <span key="p" className={eco.profit < 0 ? 'text-danger-ink' : 'text-success-ink'}>{money(eco.profit)}</span>], ['Cost per bird placed', money(m.placed ? eco.cost / m.placed : 0)]]} />
            <p className="mt-3 text-[0.82rem] text-muted">Includes chicks, feed used, medicines, vaccines and expenses tagged to this batch. Shared overheads are not allocated. {open && 'Revenue for a running batch is incomplete until birds are sold.'}</p>
          </Card>
          <Card title="Cost breakdown"><DonutChart format={moneyShort} data={Object.entries(eco.byCategory).map(([name, list]) => ({ name, value: sum(list, (x) => x.amount) })).sort((a, b) => b.value - a.value).slice(0, 5)} /></Card>
        </div>
      )}
      {tab === 'history' && <DataTable exportName={`${flock.batchId}-history`} rows={history.sort((a, b) => b.date.localeCompare(a.date))}
        columns={[dateCol(), col('Event', (r) => r.type), numCol('Birds', (r) => r.qty), col('From', (r) => nameOf(db, 'sheds', r.fromShedId, 'code')), col('To', (r) => nameOf(db, 'sheds', r.toShedId, 'code')), col('Note', (r) => r.note || '')]} />}

      {modal === 'daily' && <DailyModal flockId={id} onClose={() => setModal(null)} />}
      {modal === 'transfer' && <TransferModal flock={flock} onClose={() => setModal(null)} />}
      {modal === 'placement' && <PlacementModal flock={flock} onClose={() => setModal(null)} />}
      {modal === 'close' && <CloseModal flock={flock} onClose={() => setModal(null)} />}
      {modal === 'edit' && <FormModal title={`Edit ${flock.batchId}`} wide fields={flockFields(db)(flock)} initial={flock} rule={(v) => flockRule(db)(v, flock)} onClose={() => setModal(null)}
        onSubmit={(v) => { store.update('flocks', id, prepareFlock(v), `Updated flock ${v.batchId}`); toast('Flock updated'); }} />}
    </div>
  );
}
