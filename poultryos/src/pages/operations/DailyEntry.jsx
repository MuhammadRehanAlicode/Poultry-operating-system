// Daily farm entry: used on the Operations page, flock detail and feed issue.
import { Button, Overlay, cx } from '../../components/common/ui.jsx';
import { useForm, FormError } from '../../components/forms/Form.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { farmOptions, shedOptions } from '../../features/options.js';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { today, diffDays, fmtDate } from '../../utils/date.js';
import { num, pct, uid } from '../../utils/format.js';

export const defaultFeed = (db, flock) => {
  if (!flock) return '';
  const last = C.dailyFor(db, flock.id).filter((r) => r.feedItemId).pop();
  return last?.feedItemId || (flock.type === 'Layer' ? 'itm_lay' : flock.type === 'Breeder' ? 'itm_brd' : 'itm_bst');
};

const initialFor = (db, record, flockId) => {
  if (record) return { ...record };
  const flock = db.flocks.find((f) => f.id === flockId && f.status === 'Active');
  const feed = defaultFeed(db, flock);
  return {
    date: today(), farmId: flock?.farmId || '', shedId: flock?.shedId || '', flockId: flock?.id || '', dead: 0, culled: 0, deadMales: 0, transferIn: 0, transferOut: 0,
    feedItemId: db.items.some((i) => i.id === feed) ? feed : '', feedKg: '', water: '', temp: '', humidity: '', avgWeight: '', uniformity: '', notes: '',
  };
};

export function useDailyForm({ record, flockId, onSaved }) {
  const { db, farmId, toast } = useApp();
  const initial = initialFor(db, record, flockId);
  if (!record && !initial.farmId && farmId !== 'all') initial.farmId = farmId;
  const activeFlocks = (v) => db.flocks.filter((f) => (f.status === 'Active' || f.id === record?.flockId) && (!v.farmId || f.farmId === v.farmId) && (!v.shedId || f.shedId === v.shedId || f.id === record?.flockId));
  const isBreeder = (v) => db.flocks.find((f) => f.id === v.flockId)?.type === 'Breeder';
  const fields = [
    { name: 'date', label: 'Date', type: 'date', maxDate: today() },
    { name: 'farmId', label: 'Farm', type: 'select', options: farmOptions(db), disabled: Boolean(record), onChange: () => ({ shedId: '', flockId: '' }) },
    { name: 'shedId', label: 'Shed', type: 'select', options: (v) => shedOptions(db, v.farmId), disabled: Boolean(record), onChange: (shedId) => {
      const shed = db.sheds.find((s) => s.id === shedId);
      const only = db.flocks.filter((f) => f.shedId === shedId && f.status === 'Active');
      return { farmId: shed?.farmId || '', flockId: only.length === 1 ? only[0].id : '', feedItemId: defaultFeed(db, only[0]) };
    } },
    { name: 'flockId', label: 'Batch', type: 'select', disabled: Boolean(record), options: (v) => activeFlocks(v).map((f) => [f.id, `${f.batchId} · ${f.type}`]), onChange: (id) => {
      const f = db.flocks.find((x) => x.id === id);
      return f ? { farmId: f.farmId, shedId: f.shedId, feedItemId: defaultFeed(db, f) } : {};
    } },
    { heading: 'Bird movement' },
    { name: 'dead', label: 'Dead birds', type: 'number', integer: true },
    { name: 'culled', label: 'Culled birds', type: 'number', integer: true },
    { name: 'transferIn', label: 'Birds transferred in', type: 'number', integer: true, required: false },
    { name: 'transferOut', label: 'Birds transferred out', type: 'number', integer: true, required: false },
    { name: 'deadMales', label: 'Of dead birds, males', type: 'number', integer: true, required: false, show: isBreeder },
    { heading: 'Feed, water and environment' },
    { name: 'feedItemId', label: 'Feed product', type: 'select', options: (v) => db.items.filter((i) => i.category === 'Feed').map((i) => [i.id, `${i.name} (${num(C.stockOf(db, i.id) + (record?.feedItemId === i.id && v.flockId ? record.feedKg : 0))} kg)`]) },
    { name: 'feedKg', label: 'Feed consumed (kg)', type: 'number' },
    { name: 'water', label: 'Water consumption (litres)', type: 'number' },
    { name: 'temp', label: 'Average temperature (°C)', type: 'number', max: 55 },
    { name: 'humidity', label: 'Humidity (%)', type: 'number', max: 100 },
    { name: 'avgWeight', label: 'Average body weight (g)', type: 'number', required: false, max: 10000, hint: 'Leave blank if not weighed today' },
    { name: 'uniformity', label: 'Uniformity (%)', type: 'number', required: false, max: 100, show: isBreeder },
    { name: 'notes', label: 'Notes', type: 'textarea', required: false },
  ];
  const form = useForm(fields, initial);
  const v = form.values;
  const flock = db.flocks.find((f) => f.id === v.flockId);
  const n = (x) => Number(x) || 0;
  const existing = flock && db.dailyRecords.find((r) => r.flockId === flock.id && r.date === v.date && r.id !== record?.id);
  const opening = flock && v.date ? C.openingBirds(db, flock, v.date, record?.id) : 0;
  const closing = opening - n(v.dead) - n(v.culled) + n(v.transferIn) - n(v.transferOut);
  const previousDead = flock ? C.dailyFor(db, flock.id).filter((r) => r.date < v.date && r.id !== record?.id).reduce((t, r) => t + r.dead, 0) : 0;
  const placed = flock ? C.placedBirds(db, flock) : 0;
  const calc = {
    opening, closing,
    mortality: opening ? (n(v.dead) / opening) * 100 : NaN,
    feedPerBird: opening ? (n(v.feedKg) * 1000) / opening : NaN,
    cumulative: previousDead + n(v.dead),
    cumulativePct: placed ? ((previousDead + n(v.dead)) / placed) * 100 : NaN,
    age: flock && v.date >= flock.placementDate ? diffDays(v.date, flock.placementDate) + (flock.ageAtPlacement || 0) : NaN,
  };

  const rule = (d) => {
    const errors = {};
    if (d.date > today()) errors.date = 'Date cannot be in the future';
    if (d.date < flock.placementDate) errors.date = `Flock was placed on ${fmtDate(flock.placementDate)}`;
    if (existing) errors.date = 'An entry already exists for this batch and date. Edit it from the history table.';
    if (closing < 0) errors.dead = `Closing birds would be ${num(closing)}. Only ${num(opening)} birds are available.`;
    else {
      const moves = C.populationTimeline(db, flock, record?.id).concat({ date: d.date, order: 1, delta: closing - opening }).sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
      if (C.lowestPopulation(moves) < 0) errors.dead = 'This would make the bird count negative on a later date.';
    }
    if (n(d.deadMales) > d.dead) errors.deadMales = 'Cannot exceed dead birds';
    const available = C.stockOf(db, d.feedItemId) + (record?.feedItemId === d.feedItemId ? record.feedKg : 0);
    if (d.feedKg > available) errors.feedKg = `Only ${num(available)} kg of this feed is in stock`;
    return errors;
  };

  const submit = form.submit((d) => {
    const item = db.items.find((i) => i.id === d.feedItemId);
    const payload = {
      ...d, farmId: record?.farmId || flock.farmId, shedId: record?.shedId || flock.shedId,
      feedCost: record?.feedItemId === d.feedItemId ? record.feedCost : item?.cost || 0,
    };
    store.transact((tx) => {
      if (record) tx.update('dailyRecords', record.id, payload);
      else tx.insert('dailyRecords', { ...payload, id: uid('day') });
    }, `${record ? 'Updated' : 'Recorded'} daily entry for ${flock.batchId} (${fmtDate(d.date)})`);
    toast(`Daily record ${record ? 'updated' : 'saved'} for ${flock.batchId}`);
    onSaved?.(d);
    if (!record) form.setValues(initialFor(db, null, null));
  }, (d) => (flock ? rule(d) : { flockId: 'Select a batch' }));

  const stat = (label, value, bad) => (
    <div className={cx('rounded-[10px] border p-2.5', bad ? 'border-danger bg-danger-soft' : 'border-line bg-canvas')}>
      <dt className="text-[0.76rem] text-muted">{label}</dt>
      <dd className="text-[1.05rem] font-semibold" data-calc={label}>{value}</dd>
    </div>
  );
  const panel = (
    <dl className="grid grid-cols-2 gap-2">
      {stat('Opening birds', flock ? num(calc.opening) : '—')}
      {stat('Closing birds', flock ? num(calc.closing) : '—', flock && closing < 0)}
      {stat('Mortality %', pct(calc.mortality, 3), calc.mortality > db.settings.mortalityThreshold)}
      {stat('Feed per bird', Number.isFinite(calc.feedPerBird) ? `${calc.feedPerBird.toFixed(1)} g` : '—')}
      {stat('Cumulative mortality', flock ? `${num(calc.cumulative)} (${pct(calc.cumulativePct, 2)})` : '—')}
      {stat('Age of flock', Number.isFinite(calc.age) ? `${calc.age} days` : '—')}
    </dl>
  );
  return { form, submit, panel, existing };
}

export function DailyModal({ record, flockId, onClose }) {
  const { form, submit, panel } = useDailyForm({ record, flockId, onSaved: onClose });
  return (
    <Overlay title={record ? 'Edit daily record' : 'Daily farm entry'} wide onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} data-testid="save">Save</Button></>}>
      <FormError errors={form.errors} />
      {panel}
      <form onSubmit={submit} noValidate className="mt-4">{form.grid}<button type="submit" className="hidden" /></form>
    </Overlay>
  );
}
