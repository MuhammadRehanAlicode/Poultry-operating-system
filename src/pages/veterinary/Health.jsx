import { useState } from 'react';
import { LuChevronLeft, LuChevronRight, LuCircleCheck, LuShieldAlert, LuPlay, LuPlus } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, Card, EmptyState, IconButton, PageHeader, StatCard, StatGrid, cx, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { FormModal } from '../../components/forms/Form.jsx';
import { Resource } from '../../features/Resource.jsx';
import { ItemTable } from '../../features/items.jsx';
import { accountOptions, farmOptions, flockOptions, itemOptions, nameOf } from '../../features/options.js';
import { col, dateCol, moneyCol, numCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { useNavigate } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { addDays, fmtDate, parseISO, toISO, today } from '../../utils/date.js';
import { moneyShort, num, sum } from '../../utils/format.js';

const METHODS = ['Drinking water', 'Eye drop', 'Spray', 'Injection', 'Wing web'];
const vState = (v) => (v.status === 'Done' ? 'Done' : v.dueDate < today() ? 'Overdue' : 'Scheduled');

function Calendar({ items, onPick }) {
  const { db } = useApp();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [day, setDay] = useState(today());
  const first = parseISO(`${month}-01`);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const shift = (n) => setMonth(toISO(new Date(first.getFullYear(), first.getMonth() + n, 1)).slice(0, 7));
  const on = (d) => items.filter((v) => (v.status === 'Done' ? v.doneDate : v.dueDate) === d);
  const dot = { Done: 'bg-success', Overdue: 'bg-danger', Scheduled: 'bg-info' };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <Card title={first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} subtitle="Vaccination calendar"
        action={<div className="flex items-center gap-1"><IconButton icon={LuChevronLeft} label="Previous month" onClick={() => shift(-1)} className="rtl:rotate-180" /><Button size="sm" onClick={() => { setMonth(today().slice(0, 7)); setDay(today()); }}>Today</Button><IconButton icon={LuChevronRight} label="Next month" onClick={() => shift(1)} className="rtl:rotate-180" /></div>}>
        <div className="grid grid-cols-7 gap-1 text-center text-[0.75rem] text-muted" dir="ltr">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-1 font-medium">{d}</div>)}
          {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} />)}
          {Array.from({ length: days }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, '0')}`;
            const list = on(date);
            return (
              <button key={date} type="button" onClick={() => setDay(date)} aria-label={`${fmtDate(date)}, ${list.length} vaccinations`} aria-pressed={day === date}
                className={cx('flex min-h-14 min-w-0 flex-col items-start gap-0.5 rounded-lg border p-1 text-start text-ink sm:min-h-20', day === date ? 'border-primary bg-primary-soft' : 'border-line hover:bg-canvas')}>
                <span className={cx('text-[0.8rem]', date === today() && 'rounded-full bg-primary px-1.5 font-semibold text-white')}>{i + 1}</span>
                {list.slice(0, 2).map((v) => <span key={v.id} className="flex w-full items-center gap-1 text-[0.68rem]"><span className={cx('size-1.5 shrink-0 rounded-full', dot[vState(v)])} /><span className="hidden truncate sm:inline">{nameOf(db, 'flocks', v.flockId, 'batchId')}</span></span>)}
                {list.length > 2 && <span className="text-[0.66rem] text-muted">+{list.length - 2}</span>}
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-3 text-[0.78rem] text-muted">{Object.entries(dot).map(([k, c]) => <span key={k} className="flex items-center gap-1.5"><span className={cx('size-2 rounded-full', c)} />{k}</span>)}</p>
      </Card>
      <Card title={fmtDate(day)}>
        {on(day).length ? <ul className="divide-y divide-line">{on(day).map((v) => (
          <li key={v.id} className="py-2.5">
            <div className="flex items-start justify-between gap-2"><span className="font-medium">{v.vaccine}</span><Badge>{vState(v)}</Badge></div>
            <p className="text-[0.82rem] text-muted">{nameOf(db, 'flocks', v.flockId, 'batchId')} · {v.method}</p>
            {v.status !== 'Done' && onPick && <Button size="sm" className="mt-1.5" icon={LuCircleCheck} onClick={() => onPick(v)}>Mark done</Button>}
          </li>
        ))}</ul> : <EmptyState title="Nothing on this day" />}
      </Card>
    </div>
  );
}

const stepsToText = (steps) => steps.map((s) => `${s.day}, ${s.vaccine}, ${s.method}`).join('\n');

export function Health() {
  const { db, level, toast, farmId } = useApp();
  const { byFarm, byDate } = useScope();
  const navigate = useNavigate();
  const [done, setDone] = useState(null);
  const [apply, setApply] = useState(null);
  const [tab, tabs] = useTabs([['calendar', 'Calendar'], ['schedule', 'Vaccination schedule'], ['programmes', 'Programmes'], ['medicines', 'Medicine inventory'], ['medications', 'Treatments'], ['observations', 'Disease observations'], ['visits', 'Vet visits'], ['expenses', 'Medical expenses']]);
  const manage = level('health') >= 2;
  const flocks = C.lookup(db, 'flocks');
  const schedule = byFarm(db.vaccinations).filter((v) => flocks[v.flockId]).sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const pending = schedule.filter((v) => v.status !== 'Done').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdue = pending.filter((v) => v.dueDate < today());
  const upcoming = pending.filter((v) => v.dueDate >= today() && v.dueDate <= addDays(today(), 14));
  const medical = byDate(byFarm(C.expenseLines(db).filter((e) => e.category === 'Medicine expenses' || e.category === 'Vaccination')));
  const medicines = db.items.filter((i) => ['Medicines', 'Vaccines', 'Supplements'].includes(i.category));
  const mine = (list) => byDate(byFarm(list)).sort((a, b) => b.date.localeCompare(a.date));
  const vaccineItems = itemOptions(db, ['Vaccines']);

  const parseSteps = (text) => String(text).split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const [day, vaccine, method] = line.split(',').map((x) => x?.trim());
    const old = db.programs.flatMap((p) => p.steps).find((s) => s.vaccine.toLowerCase() === vaccine?.toLowerCase());
    const item = db.items.find((i) => i.category === 'Vaccines' && vaccine && i.name.toLowerCase().includes(vaccine.toLowerCase().split(' ')[0]));
    return { day: Number(day), vaccine, method: method || 'Drinking water', itemId: old?.itemId || item?.id || '' };
  });

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Health & Veterinary" description="Vaccination, treatment records, withdrawal periods and visits." crumbs={[['Health & Veterinary']]}
        actions={manage && <><Button icon={LuPlus} onClick={() => navigate('/health?tab=medications&new=medications')}>Record treatment</Button><Button variant="primary" icon={LuPlus} onClick={() => navigate('/health?tab=schedule&new=vaccinations')}>Schedule vaccination</Button></>} />
      <div className="flex items-start gap-2.5 rounded-[12px] border border-line bg-info-soft px-4 py-2.5 text-[0.88rem]">
        <LuShieldAlert className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
        <p>PoultryOS records health information. It does not diagnose disease or recommend treatment. All programmes, dosages and withdrawal periods must be reviewed by a qualified veterinarian. Demo values are illustrative only.</p>
      </div>
      <StatGrid>
        <StatCard label="Overdue vaccinations" value={overdue.length} tone={overdue.length ? 'danger' : 'primary'} to="/health?tab=schedule" />
        <StatCard label="Due in 14 days" value={upcoming.length} tone="warning" to="/health?tab=calendar" />
        <StatCard label="Batches in withdrawal" value={byFarm(db.flocks).filter((f) => f.status === 'Active' && C.withdrawalUntil(db, f.id)).length} />
        <StatCard label="Medical expenses" value={moneyShort(sum(medical, (e) => e.amount))} hint="Selected period" />
      </StatGrid>
      {tabs}
      {tab === 'calendar' && <>
        <Calendar items={schedule} onPick={manage ? setDone : null} />
        <div className="grid gap-4 lg:grid-cols-2">
          {[['Overdue vaccinations', overdue], ['Upcoming vaccinations', upcoming]].map(([title, list]) => (
            <Card key={title} title={title}>
              {list.length ? <ul className="divide-y divide-line">{list.map((v) => <li key={v.id} className="flex items-center justify-between gap-3 py-2"><span><b>{v.vaccine}</b><span className="block text-[0.82rem] text-muted">{flocks[v.flockId].batchId} · {fmtDate(v.dueDate)}</span></span>{manage && <Button size="sm" onClick={() => setDone(v)}>Mark done</Button>}</li>)}</ul> : <EmptyState title="None" />}
            </Card>
          ))}
        </div>
      </>}
      {tab === 'schedule' && <Resource module="health" collection="vaccinations" singular="vaccination" autoKey="vaccinations" rows={schedule} label={(r) => `${r.vaccine || ''}`.trim() || 'vaccination'}
        fields={[{ name: 'flockId', label: 'Batch', type: 'select', options: flockOptions(db) }, { name: 'vaccine', label: 'Vaccine / disease' }, { name: 'itemId', label: 'Vaccine product', type: 'select', options: vaccineItems }, { name: 'method', label: 'Method', type: 'select', options: METHODS }, { name: 'dueDate', label: 'Due date', type: 'date' }]}
        defaults={() => ({ flockId: '', vaccine: '', itemId: '', method: METHODS[0], dueDate: today(), status: 'Scheduled' })}
        rule={(v) => (v.dueDate < flocks[v.flockId].placementDate ? { dueDate: 'Before the flock was placed' } : {})}
        canEdit={(r) => r.status !== 'Done'}
        rowActions={(r) => r.status !== 'Done' && <IconButton icon={LuCircleCheck} label="Mark done" onClick={() => setDone(r)} />}
        filters={[{ label: 'Status', get: vState }, { label: 'Batch', get: (r) => flocks[r.flockId].batchId }]}
        columns={[dateCol('Due date', (r) => r.dueDate), strongCol('Vaccine', (r) => r.vaccine), col('Batch', (r) => flocks[r.flockId].batchId), col('Method', (r) => r.method), badgeCol('Status', vState), dateCol('Given on', (r) => r.doneDate), numCol('Doses', (r) => r.qtyUsed || 0), col('By', (r) => r.administeredBy || '—')]} />}
      {tab === 'programmes' && <Resource module="health" collection="programs" singular="programme" wide
        rows={db.programs.map((p) => ({ ...p, stepsText: stepsToText(p.steps) }))}
        fields={[{ name: 'name', label: 'Programme name' }, { name: 'type', label: 'Poultry type', type: 'select', options: db.settings.lists.poultryTypes }, { name: 'stepsText', label: 'Steps: one per line as  age in days, vaccine, method', type: 'textarea' }]}
        defaults={{ name: '', type: 'Broiler', stepsText: '7, ND + IB, Eye drop' }}
        rule={(v) => (parseSteps(v.stepsText).some((s) => !Number.isInteger(s.day) || s.day < 0 || !s.vaccine) ? { stepsText: 'Each line needs a whole-number age and a vaccine name' } : {})}
        prepare={(v) => ({ name: v.name, type: v.type, steps: parseSteps(v.stepsText).sort((a, b) => a.day - b.day) })}
        caption="New flocks automatically receive the first programme matching their poultry type."
        rowActions={(r) => <IconButton icon={LuPlay} label="Apply to a flock" onClick={() => setApply(r)} />}
        columns={[strongCol('Programme', (r) => r.name), col('Type', (r) => r.type), numCol('Steps', (r) => r.steps.length), col('Schedule', (r) => r.steps.map((s) => `Day ${s.day}: ${s.vaccine}`).join('; '))]} />}
      {tab === 'medicines' && <ItemTable module="health" rows={medicines} singular="medicine" autoKey="medicines" />}
      {tab === 'medications' && <Resource module="health" collection="medications" singular="treatment record" autoKey="medications" rows={mine(db.medications)} wide
        label={(r) => `${nameOf(db, 'items', r.itemId)}`}
        fields={[{ name: 'date', label: 'Start date', type: 'date', maxDate: today() }, { name: 'flockId', label: 'Batch', type: 'select', options: flockOptions(db) }, { name: 'itemId', label: 'Medicine / supplement', type: 'select', options: medicines.filter((i) => i.category !== 'Vaccines').map((i) => [i.id, `${i.name} (${num(C.stockOf(db, i.id), 1)} ${i.unit})`]) }, { name: 'qty', label: 'Quantity used', type: 'number', min: 0.001 }, { name: 'dosage', label: 'Dosage as prescribed' }, { name: 'route', label: 'Route', type: 'select', options: ['Drinking water', 'Feed', 'Injection', 'Spray'] }, { name: 'durationDays', label: 'Duration (days)', type: 'number', integer: true, min: 1 }, { name: 'withdrawalDays', label: 'Withdrawal period (days)', type: 'number', integer: true }, { name: 'prescribedBy', label: 'Prescribed by' }, { name: 'reason', label: 'Reason / notes', type: 'textarea' }]}
        defaults={() => ({ date: today(), flockId: '', itemId: '', qty: '', dosage: '', route: 'Drinking water', durationDays: 3, withdrawalDays: 0, prescribedBy: '', reason: '' })}
        prepare={(v, record) => ({ ...v, unitCost: record?.itemId === v.itemId ? record.unitCost : C.lookup(db, 'items')[v.itemId].cost })}
        rule={(v, record) => {
          if (v.date > today() || v.date < flocks[v.flockId].placementDate) return { date: 'Date must be between placement and today' };
          const p = C.stockProblem(db, { medications: [...db.medications.filter((m) => m.id !== record?.id), { ...v, id: 'x' }] });
          return p ? { qty: p } : {};
        }}
        columns={[dateCol(), strongCol('Batch', (r) => flocks[r.flockId]?.batchId), col('Medicine', (r) => nameOf(db, 'items', r.itemId)), numCol('Quantity', (r) => r.qty, 2), col('Dosage', (r) => r.dosage), col('Route', (r) => r.route), numCol('Days', (r) => r.durationDays), dateCol('Withdrawal ends', (r) => (r.withdrawalDays ? addDays(r.date, r.durationDays - 1 + r.withdrawalDays) : '')), col('Prescribed by', (r) => r.prescribedBy), col('Reason', (r) => r.reason), moneyCol('Cost', (r) => r.qty * r.unitCost)]} />}
      {tab === 'observations' && <Resource module="health" collection="observations" singular="observation" rows={mine(db.observations)} label={(r) => `${nameOf(db, 'flocks', r.flockId, 'batchId')} observation`}
        fields={[{ name: 'date', label: 'Date', type: 'date', maxDate: today() }, { name: 'flockId', label: 'Batch', type: 'select', options: flockOptions(db) }, { name: 'symptoms', label: 'Signs observed', full: true }, { name: 'affected', label: 'Birds affected (approx.)', type: 'number', integer: true }, { name: 'severity', label: 'Severity', type: 'select', options: ['Low', 'Medium', 'High'] }, { name: 'status', label: 'Follow-up', type: 'select', options: ['Under review', 'Resolved'] }, { name: 'notes', label: 'Veterinary notes', type: 'textarea', required: false }]}
        defaults={() => ({ date: today(), flockId: '', symptoms: '', affected: 0, severity: 'Low', status: 'Under review', notes: '' })}
        columns={[dateCol(), strongCol('Batch', (r) => nameOf(db, 'flocks', r.flockId, 'batchId')), col('Signs observed', (r) => r.symptoms), numCol('Affected', (r) => r.affected), badgeCol('Severity', (r) => r.severity), badgeCol('Follow-up', (r) => r.status), col('Notes', (r) => r.notes)]} />}
      {tab === 'visits' && <Resource module="health" collection="vetVisits" singular="veterinary visit" rows={mine(db.vetVisits)} label={(r) => r.vetName || 'visit'}
        fields={[{ name: 'date', label: 'Visit date', type: 'date', maxDate: today() }, { name: 'farmId', label: 'Farm', type: 'select', options: farmOptions(db) }, { name: 'vetName', label: 'Veterinarian' }, { name: 'purpose', label: 'Purpose' }, { name: 'fee', label: 'Visit fee', type: 'number' }, { name: 'accountId', label: 'Paid from', type: 'select', options: accountOptions(db) }, { name: 'findings', label: 'Findings and advice recorded', type: 'textarea' }]}
        defaults={() => ({ date: today(), farmId: farmId === 'all' ? '' : farmId, vetName: '', purpose: '', fee: '', accountId: db.accounts[0]?.id, findings: '' })}
        columns={[dateCol(), strongCol('Veterinarian', (r) => r.vetName), col('Farm', (r) => nameOf(db, 'farms', r.farmId)), col('Purpose', (r) => r.purpose), col('Findings', (r) => r.findings), moneyCol('Fee', (r) => r.fee)]} />}
      {tab === 'expenses' && <DataTable exportName="medical-expenses" rows={medical} columns={[dateCol(), col('Category', (r) => r.category), col('Description', (r) => r.text), col('Batch', (r) => (r.flockId ? flocks[r.flockId]?.batchId : '—')), moneyCol('Amount', (r) => r.amount)]} />}

      {done && <FormModal title={`Record vaccination · ${done.vaccine}`} submitLabel="Mark done" onClose={() => setDone(null)}
        fields={[{ name: 'doneDate', label: 'Date given', type: 'date', maxDate: today() }, { name: 'itemId', label: 'Vaccine product', type: 'select', options: db.items.filter((i) => i.category === 'Vaccines').map((i) => [i.id, `${i.name} (${num(C.stockOf(db, i.id))} doses)`]) }, { name: 'qtyUsed', label: 'Doses used', type: 'number', integer: true, min: 1 }, { name: 'administeredBy', label: 'Administered by' }]}
        initial={{ doneDate: today(), itemId: done.itemId || '', qtyUsed: C.liveBirds(db, flocks[done.flockId]), administeredBy: '' }}
        rule={(v) => {
          if (v.doneDate > today() || v.doneDate < flocks[done.flockId].placementDate) return { doneDate: 'Date must be between placement and today' };
          const p = C.stockProblem(db, { vaccinations: db.vaccinations.map((x) => (x.id === done.id ? { ...x, ...v, status: 'Done' } : x)) });
          return p ? { qtyUsed: p } : {};
        }}
        onSubmit={(v) => { store.update('vaccinations', done.id, { ...v, status: 'Done', unitCost: C.lookup(db, 'items')[v.itemId].cost }, `Vaccinated ${flocks[done.flockId].batchId}: ${done.vaccine}`); toast('Vaccination recorded. Stock and flock cost updated.'); }} />}
      {apply && <FormModal title={`Apply "${apply.name}"`} submitLabel="Create schedule" onClose={() => setApply(null)}
        fields={[{ name: 'flockId', label: `${apply.type} batch`, type: 'select', full: true, options: flockOptions(db, (f) => f.status === 'Active' && f.type === apply.type) }]} initial={{ flockId: '' }}
        onSubmit={(v) => {
          const existing = new Set(db.vaccinations.filter((x) => x.flockId === v.flockId).map((x) => `${x.vaccine}|${x.dueDate}`));
          const add = C.programSchedule(apply, flocks[v.flockId]).filter((x) => !existing.has(`${x.vaccine}|${x.dueDate}`));
          if (!add.length) { toast('No new entries: this batch already has every upcoming step', 'info'); return; }
          store.transact((tx) => add.forEach((x) => tx.insert('vaccinations', x)), `Applied ${apply.name} to ${flocks[v.flockId].batchId}`);
          toast(`${add.length} vaccinations scheduled`);
        }} />}
    </div>
  );
}
