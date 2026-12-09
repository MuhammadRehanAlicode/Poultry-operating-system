import { useState } from 'react';
import { LuLightbulb, LuArrowRightLeft, LuEgg, LuTruck, LuPlus } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, Card, IconButton, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { FormModal } from '../../components/forms/Form.jsx';
import { BarChart, DonutChart, LineChart } from '../../components/charts/Charts.jsx';
import { Resource } from '../../features/Resource.jsx';
import { accountOptions, customerOptions, flockOptions, nameOf } from '../../features/options.js';
import { col, dateCol, moneyCol, numCol, pctCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { useNavigate } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { CHART_COLORS } from '../../constants/index.js';
import { addDays, diffDays, fmtDate, today } from '../../utils/date.js';
import { nextCode, num, pct, sum, uid } from '../../utils/format.js';

export function Hatchery() {
  const { db, level, toast, farmId } = useApp();
  const { scope } = useScope();
  const navigate = useNavigate();
  const [action, setAction] = useState(null);
  const [tab, tabs] = useTabs([['overview', 'Overview'], ['intake', 'Egg intake & storage'], ['batches', 'Setting batches'], ['log', 'Incubation records'], ['machines', 'Setters & hatchers'], ['chicks', 'Chicks & dispatch'], ['orders', 'Chick orders']]);
  const manage = level('hatchery') >= 2;
  const batches = [...db.incubations].sort((a, b) => b.setDate.localeCompare(a.setDate)).map((b) => ({ ...b, h: C.hatchMetrics(b) }));
  const period = scope(batches.map((b) => ({ ...b, farmId: undefined })), 'setDate');
  const candled = period.filter((b) => Number.isFinite(b.h.fertility));
  const hatched = period.filter((b) => Number.isFinite(b.h.chicks));
  const chicks = sum(hatched, (b) => b.h.chicks);
  const chart = [...period].sort((a, b) => a.setDate.localeCompare(b.setDate) || a.code.localeCompare(b.code)).filter((b) => Number.isFinite(b.h.fertility));
  const stored = sum(db.intakes, (i) => C.intakeBalance(db, i));
  const incubating = sum(batches.filter((b) => !b.hatchDate), (b) => b.eggsSet);
  const chickSales = db.sales.filter((s) => s.lines.some((l) => l.type === 'Chicks')).sort((a, b) => b.date.localeCompare(a.date));
  const hatcheryFarm = db.farms.find((f) => /hatch/i.test(f.type))?.id || db.farms[0]?.id;

  const machineFree = (type) => db.machines.filter((m) => m.type === type && m.status === 'Operational');
  const load = (id, excludeId) => sum(db.incubations.filter((b) => b.id !== excludeId && !b.hatchDate && (b.transferDate ? b.hatcherId === id : b.setterId === id)), (b) => (b.transferDate ? b.transferred : b.eggsSet));

  const intakeFields = [
    { name: 'code', label: 'Intake number' },
    { name: 'date', label: 'Intake date', type: 'date', maxDate: today() },
    { name: 'source', label: 'Egg source', type: 'select', options: ['Own breeder flock', 'Purchased'] },
    { name: 'flockId', label: 'Breeder flock', type: 'select', options: flockOptions(db, (f) => f.type === 'Breeder'), show: (v) => v.source === 'Own breeder flock' },
    { name: 'cost', label: 'Purchase cost (total)', type: 'number', show: (v) => v.source === 'Purchased' },
    { name: 'accountId', label: 'Paid from', type: 'select', options: accountOptions(db), show: (v) => v.source === 'Purchased' },
    { name: 'qty', label: 'Number of eggs', type: 'number', integer: true, min: 1, hint: `${num(C.stockOf(db, 'egg_hatching'))} own hatching eggs in stock` },
    { name: 'room', label: 'Storage room' },
    { name: 'temp', label: 'Storage temperature (°C)', type: 'number', max: 30 },
  ];
  const prepareIntake = (v) => (v.source === 'Purchased' ? { ...v, flockId: '', farmId: hatcheryFarm } : { ...v, cost: 0, farmId: hatcheryFarm });

  const batchFields = (record) => [
    { name: 'code', label: 'Setting batch code' },
    { name: 'intakeId', label: 'Egg intake', type: 'select', options: db.intakes.filter((i) => C.intakeBalance(db, i, record?.id) > 0).sort((a, b) => b.date.localeCompare(a.date)).map((i) => [i.id, `${i.code} · ${num(C.intakeBalance(db, i, record?.id))} eggs available`]) },
    { name: 'setDate', label: 'Setting date', type: 'date', maxDate: today() },
    { name: 'eggsSet', label: 'Eggs set', type: 'number', integer: true, min: 1 },
    { name: 'setterId', label: 'Setter', type: 'select', options: machineFree('Setter').map((m) => [m.id, `${m.code} · ${num(Math.max(0, m.capacity - load(m.id, record?.id)))} free`]) },
  ];
  const batchRule = (v, record) => {
    const errors = {};
    const intake = db.intakes.find((i) => i.id === v.intakeId);
    if (db.incubations.some((b) => b.id !== record?.id && b.code === v.code)) errors.code = 'Code already used';
    if (intake && v.eggsSet > C.intakeBalance(db, intake, record?.id)) errors.eggsSet = `Only ${num(C.intakeBalance(db, intake, record?.id))} eggs remain in this intake`;
    if (intake && v.setDate < intake.date) errors.setDate = `Eggs arrived on ${fmtDate(intake.date)}`;
    const setter = db.machines.find((m) => m.id === v.setterId);
    if (setter && !record?.hatchDate && v.eggsSet > setter.capacity - load(setter.id, record?.id)) errors.setterId = 'Not enough free capacity in this setter';
    if (record?.infertile != null && v.eggsSet < record.infertile + (record.earlyDead || 0)) errors.eggsSet = 'Less than the losses already recorded';
    return errors;
  };

  const STEPS = {
    candle: {
      title: 'Candling record',
      fields: (b) => [{ name: 'candlingDate', label: 'Candling date', type: 'date', maxDate: today() }, { name: 'infertile', label: 'Infertile (clear) eggs', type: 'number', integer: true, hint: `${num(b.eggsSet)} eggs set` }, { name: 'earlyDead', label: 'Early dead embryos', type: 'number', integer: true }],
      initial: (b) => ({ candlingDate: b.candlingDate || today(), infertile: b.infertile ?? '', earlyDead: b.earlyDead ?? 0 }),
      rule: (v, b) => ({ ...(v.infertile + v.earlyDead > b.eggsSet ? { infertile: 'Losses exceed eggs set' } : {}), ...(v.candlingDate < b.setDate ? { candlingDate: 'Before setting date' } : {}) }),
    },
    transfer: {
      title: 'Transfer to hatcher',
      fields: () => [{ name: 'transferDate', label: 'Transfer date', type: 'date', maxDate: today() }, { name: 'transferred', label: 'Eggs transferred', type: 'number', integer: true, min: 1 }, { name: 'hatcherId', label: 'Hatcher', type: 'select', options: machineFree('Hatcher').map((m) => [m.id, m.code]) }],
      initial: (b) => ({ transferDate: b.transferDate || today(), transferred: b.transferred ?? b.eggsSet - b.infertile - (b.earlyDead || 0), hatcherId: b.hatcherId || '' }),
      rule: (v, b) => ({ ...(v.transferred > b.eggsSet - b.infertile - (b.earlyDead || 0) ? { transferred: 'More than the viable eggs' } : {}), ...(v.transferDate < b.candlingDate ? { transferDate: 'Before candling' } : {}) }),
    },
    hatch: {
      title: 'Hatch record and chick grading',
      fields: (b) => [{ name: 'hatchDate', label: 'Hatch date', type: 'date', maxDate: today() }, { name: 'gradeA', label: 'Grade A chicks', type: 'number', integer: true, hint: `${num(b.transferred)} eggs in hatcher` }, { name: 'gradeB', label: 'Grade B chicks', type: 'number', integer: true }, { name: 'rejected', label: 'Rejected chicks', type: 'number', integer: true }],
      initial: (b) => ({ hatchDate: b.hatchDate || today(), gradeA: b.gradeA ?? '', gradeB: b.gradeB ?? 0, rejected: b.rejected ?? 0 }),
      rule: (v, b) => {
        if (v.gradeA + v.gradeB + v.rejected > b.transferred) return { gradeA: 'Chicks exceed eggs transferred' };
        if (v.hatchDate < b.transferDate) return { hatchDate: 'Before transfer date' };
        const problem = C.stockProblem(db, { incubations: db.incubations.map((x) => (x.id === b.id ? { ...x, ...v } : x)) });
        return problem ? { _form: problem } : {};
      },
    },
  };

  const dispatch = (order, v) => {
    const customer = db.customers.find((c) => c.id === order.customerId);
    store.transact((tx) => {
      const sale = tx.insert('sales', {
        id: uid('sal'), no: nextCode(tx.db.sales, 'no', 'INV-', 4), date: v.date, customerId: order.customerId, farmId: hatcheryFarm,
        lines: [{ type: 'Chicks', description: 'Day-old broiler chicks', itemId: 'itm_chicks', qty: order.qty, unit: 'chick', price: order.price, discount: 0 }], discount: 0, delivery: 'Dispatched', vehicle: v.vehicle, notes: 'Chick order dispatch', returns: [],
      });
      tx.update('chickOrders', order.id, { status: 'Dispatched', saleId: sale.id });
    }, `Dispatched ${num(order.qty)} chicks to ${customer?.name}`);
    toast('Order dispatched and invoiced. Record the payment from Sales.');
  };

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Hatchery" description="Egg intake, incubation, hatch results and chick dispatch." crumbs={[['Hatchery']]}
        actions={manage && <><Button icon={LuPlus} onClick={() => navigate('/hatchery?tab=intake&new=intakes')}>Egg intake</Button><Button variant="primary" icon={LuPlus} onClick={() => navigate('/hatchery?tab=batches&new=incubations')}>New setting</Button></>} />
      <StatGrid>
        <StatCard label="Fertility rate" value={pct(candled.length ? (sum(candled, (b) => b.h.fertile) / sum(candled, (b) => b.eggsSet)) * 100 : NaN)} hint="Settings in period" />
        <StatCard label="Hatchability" value={pct(hatched.length ? (chicks / sum(hatched, (b) => b.eggsSet)) * 100 : NaN)} hint="Chicks ÷ eggs set" />
        <StatCard label="Hatch of fertile" value={pct(hatched.length ? (chicks / sum(hatched, (b) => b.h.fertile)) * 100 : NaN)} hint="Chicks ÷ fertile eggs" />
        <StatCard label="Total chicks produced" value={num(chicks)} hint="Settings in period" />
        <StatCard label="Eggs in storage" value={num(stored)} />
        <StatCard label="Eggs incubating" value={num(incubating)} tone="warning" />
        <StatCard label="Chicks on hand" value={num(C.stockOf(db, 'itm_chicks'))} />
        <StatCard label="Open chick orders" value={db.chickOrders.filter((o) => o.status === 'Pending' || o.status === 'Confirmed').length} />
      </StatGrid>
      {farmId !== 'all' && <p className="text-[0.85rem] text-muted">The hatchery is a shared facility, so the farm selector does not filter this module.</p>}
      {tabs}
      {tab === 'overview' && <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Batch performance" subtitle="Percent, by setting batch" className="xl:col-span-2"><LineChart zero={false} format={(v) => pct(v)} labels={chart.map((b) => b.code)} series={[{ name: 'Fertility', data: chart.map((b) => b.h.fertility) }, { name: 'Hatchability', color: CHART_COLORS[1], data: chart.map((b) => b.h.hatchability) }, { name: 'Hatch of fertile', color: CHART_COLORS[2], data: chart.map((b) => b.h.hatchOfFertile) }]} /></Card>
        <Card title="Chicks produced per batch"><BarChart labels={chart.filter((b) => Number.isFinite(b.h.chicks)).map((b) => b.code)} series={[{ name: 'Chicks', data: chart.filter((b) => Number.isFinite(b.h.chicks)).map((b) => b.h.chicks) }]} /></Card>
        <Card title="Chick grading"><DonutChart centerLabel="Chicks" data={[{ name: 'Grade A', value: sum(hatched, (b) => b.gradeA) }, { name: 'Grade B', value: sum(hatched, (b) => b.gradeB) }, { name: 'Rejected', value: sum(hatched, (b) => b.rejected) }]} /></Card>
      </div>}
      {tab === 'intake' && <Resource module="hatchery" collection="intakes" singular="egg intake" autoKey="intakes" rows={[...db.intakes].sort((a, b) => b.date.localeCompare(a.date))} fields={intakeFields} prepare={prepareIntake}
        defaults={() => ({ code: nextCode(db.intakes, 'code', 'EI-', 3), date: today(), source: 'Own breeder flock', flockId: '', qty: '', cost: '', accountId: db.accounts[0]?.id, room: 'Egg Room 1', temp: 17.5 })}
        rule={(v, record) => {
          if (db.incubations.some((b) => b.intakeId === record?.id) && v.qty < record.qty - C.intakeBalance(db, record)) return { qty: 'Less than the eggs already set from this intake' };
          const problem = C.stockProblem(db, { intakes: [...db.intakes.filter((i) => i.id !== record?.id), { ...prepareIntake(v), id: record?.id || 'new' }] });
          return problem ? { qty: problem } : {};
        }}
        columns={[strongCol('Intake', (r) => r.code), dateCol(), col('Source', (r) => (r.flockId ? `Breeder ${nameOf(db, 'flocks', r.flockId, 'batchId')}` : r.source)), numCol('Eggs', (r) => r.qty), numCol('Awaiting setting', (r) => C.intakeBalance(db, r)), col('Days stored', (r) => (C.intakeBalance(db, r) > 0 ? diffDays(today(), r.date) : '—')), col('Room', (r) => r.room), numCol('Temp °C', (r) => r.temp, 1)]} />}
      {tab === 'batches' && <Resource module="hatchery" collection="incubations" singular="setting batch" autoKey="incubations" rows={batches} fields={batchFields} rule={batchRule} label={(r) => r.code}
        defaults={() => ({ code: nextCode(db.incubations.map((b) => ({ code: b.code.replace(/[A-Z]$/, '') })), 'code', 'HB-', 2), intakeId: '', setDate: today(), eggsSet: '', setterId: '' })}
        prepare={(v, record) => (record ? v : { ...v, candlingDate: '', infertile: null, earlyDead: null, transferDate: '', transferred: null, hatcherId: '', hatchDate: '', gradeA: null, gradeB: null, rejected: null })}
        deleteRule={(r) => C.stockProblem(db, { incubations: db.incubations.filter((b) => b.id !== r.id) })}
        afterDelete={(tx, r) => tx.removeWhere('incubationLogs', (l) => l.batchId === r.id)}
        filters={[{ label: 'Stage', get: (r) => r.h.stage }]}
        rowActions={(r) => <>
          {!r.transferDate && <IconButton icon={LuLightbulb} label="Record candling" onClick={() => setAction(['candle', r])} />}
          {r.infertile != null && !r.hatchDate && <IconButton icon={LuArrowRightLeft} label="Record transfer" onClick={() => setAction(['transfer', r])} />}
          {r.transferDate && <IconButton icon={LuEgg} label="Record hatch" onClick={() => setAction(['hatch', r])} />}
        </>}
        columns={[strongCol('Batch', (r) => r.code), dateCol('Set date', (r) => r.setDate), numCol('Eggs set', (r) => r.eggsSet), col('Setter / hatcher', (r) => `${nameOf(db, 'machines', r.setterId, 'code')}${r.hatcherId ? ` → ${nameOf(db, 'machines', r.hatcherId, 'code')}` : ''}`), badgeCol('Stage', (r) => r.h.stage),
          dateCol('Candled', (r) => r.candlingDate), pctCol('Fertility', (r) => r.h.fertility), dateCol('Transferred', (r) => r.transferDate), col('Due / hatched', (r) => r.hatchDate || addDays(r.setDate, 21), (r) => fmtDate(r.hatchDate || addDays(r.setDate, 21))), numCol('Chicks', (r) => r.h.chicks), numCol('Rejected', (r) => r.rejected ?? NaN), pctCol('Hatchability', (r) => r.h.hatchability), pctCol('HOF', (r) => r.h.hatchOfFertile)]} />}
      {tab === 'log' && <Resource module="hatchery" collection="incubationLogs" singular="incubation record" rows={[...db.incubationLogs].sort((a, b) => b.date.localeCompare(a.date))} label={(r) => `${nameOf(db, 'incubations', r.batchId, 'code')} ${r.date ? fmtDate(r.date) : ''}`}
        fields={[{ name: 'batchId', label: 'Setting batch', type: 'select', options: db.incubations.filter((b) => !b.hatchDate).map((b) => [b.id, b.code]) }, { name: 'date', label: 'Date', type: 'date', maxDate: today() }, { name: 'temp', label: 'Temperature (°C)', type: 'number', min: 30, max: 42 }, { name: 'humidity', label: 'Humidity (%)', type: 'number', max: 100 }, { name: 'turning', label: 'Turning', type: 'select', options: ['Hourly', 'Every 2 hours', 'Stopped (hatcher)'] }, { name: 'note', label: 'Observation', type: 'textarea', required: false }]}
        defaults={{ batchId: '', date: today(), temp: 37.5, humidity: 55, turning: 'Hourly', note: '' }}
        columns={[dateCol(), strongCol('Batch', (r) => nameOf(db, 'incubations', r.batchId, 'code')), numCol('Temp °C', (r) => r.temp, 1), numCol('Humidity %', (r) => r.humidity), col('Turning', (r) => r.turning), col('Observation', (r) => r.note)]} />}
      {tab === 'machines' && <Resource module="hatchery" collection="machines" singular="machine" label={(r) => r.code}
        fields={[{ name: 'code', label: 'Machine code' }, { name: 'type', label: 'Type', type: 'select', options: ['Setter', 'Hatcher'] }, { name: 'capacity', label: 'Capacity (eggs)', type: 'number', integer: true, min: 1 }, { name: 'temp', label: 'Set temperature (°C)', type: 'number', min: 30, max: 42 }, { name: 'humidity', label: 'Set humidity (%)', type: 'number', max: 100 }, { name: 'status', label: 'Status', type: 'select', options: ['Operational', 'Under maintenance', 'Out of service'] }]}
        defaults={{ code: '', type: 'Setter', capacity: 19200, temp: 37.5, humidity: 55, status: 'Operational' }}
        rule={(v, record) => (db.machines.some((m) => m.id !== record?.id && m.code === v.code) ? { code: 'Code already used' } : record && v.capacity < load(record.id) ? { capacity: `Currently holds ${num(load(record.id))} eggs` } : {})}
        columns={[strongCol('Code', (r) => r.code), col('Type', (r) => r.type), numCol('Capacity', (r) => r.capacity), numCol('Eggs loaded', (r) => load(r.id)), pctCol('Utilisation', (r) => (load(r.id) / r.capacity) * 100, 0), numCol('Temp °C', (r) => r.temp, 1), numCol('Humidity %', (r) => r.humidity), badgeCol('Status', (r) => r.status)]} />}
      {tab === 'chicks' && <>
        <p className="text-muted">Hatched grade A and B chicks enter stock. Invoices with chick lines reduce it.</p>
        <DataTable exportName="chick-dispatch" rows={chickSales} onRowClick={(r) => navigate(`/sales?view=${r.id}`)}
          toolbar={level('sales') >= 2 && <Button size="sm" variant="primary" icon={LuPlus} onClick={() => navigate('/sales?new=sales&lineType=Chicks')}>New chick sale</Button>}
          columns={[strongCol('Invoice', (r) => r.no), dateCol('Dispatch date', (r) => r.date), col('Customer', (r) => nameOf(db, 'customers', r.customerId)), numCol('Chicks', (r) => sum(r.lines.filter((l) => l.type === 'Chicks'), (l) => l.qty)), moneyCol('Amount', (r) => C.docTotals(db, r).total), badgeCol('Delivery', (r) => r.delivery)]} />
      </>}
      {tab === 'orders' && <Resource module="hatchery" collection="chickOrders" singular="chick order" label={(r) => `${nameOf(db, 'customers', r.customerId)}`}
        fields={[{ name: 'date', label: 'Order date', type: 'date' }, { name: 'customerId', label: 'Customer', type: 'select', options: customerOptions(db) }, { name: 'qty', label: 'Chicks ordered', type: 'number', integer: true, min: 1 }, { name: 'price', label: 'Price per chick', type: 'number', min: 1 }, { name: 'deliveryDate', label: 'Delivery date', type: 'date' }, { name: 'status', label: 'Status', type: 'select', options: ['Pending', 'Confirmed', 'Cancelled'] }]}
        defaults={() => ({ date: today(), customerId: '', qty: '', price: db.items.find((i) => i.id === 'itm_chicks')?.price || 0, deliveryDate: addDays(today(), 7), status: 'Pending', saleId: '' })}
        rule={(v) => (v.deliveryDate < v.date ? { deliveryDate: 'Delivery cannot be before the order date' } : {})}
        canEdit={(r) => r.status !== 'Dispatched'} canDelete={(r) => r.status !== 'Dispatched'}
        rowActions={(r) => (r.status === 'Confirmed' || r.status === 'Pending') && <IconButton icon={LuTruck} label="Dispatch order" onClick={() => setAction(['dispatch', r])} />}
        columns={[strongCol('Customer', (r) => nameOf(db, 'customers', r.customerId)), dateCol('Ordered', (r) => r.date), dateCol('Delivery', (r) => r.deliveryDate), numCol('Chicks', (r) => r.qty), moneyCol('Price', (r) => r.price), moneyCol('Value', (r) => r.qty * r.price), badgeCol('Status', (r) => r.status), col('Invoice', (r) => (r.saleId ? nameOf(db, 'sales', r.saleId, 'no') : '—'))]} />}

      {action && STEPS[action[0]] && (() => {
        const [key, batch] = action;
        const step = STEPS[key];
        return <FormModal title={`${step.title} · ${batch.code}`} fields={step.fields(batch)} initial={step.initial(batch)} rule={(v) => step.rule(v, batch)} onClose={() => setAction(null)}
          onSubmit={(v) => { store.update('incubations', batch.id, v, `${step.title} for ${batch.code}`); toast(`${step.title} saved`); }} />;
      })()}
      {action?.[0] === 'dispatch' && <FormModal title={`Dispatch ${num(action[1].qty)} chicks`} submitLabel="Dispatch and invoice" onClose={() => setAction(null)}
        fields={[{ name: 'date', label: 'Dispatch date', type: 'date', maxDate: today(), hint: `${num(C.stockOf(db, 'itm_chicks'))} chicks on hand` }, { name: 'vehicle', label: 'Vehicle number', required: false }]}
        initial={{ date: today(), vehicle: '' }}
        rule={() => (action[1].qty > C.stockOf(db, 'itm_chicks') ? { _form: `Only ${num(C.stockOf(db, 'itm_chicks'))} chicks are in stock. Record a hatch first or reduce the order.` } : {})}
        onSubmit={(v) => dispatch(action[1], v)} />}
    </div>
  );
}
