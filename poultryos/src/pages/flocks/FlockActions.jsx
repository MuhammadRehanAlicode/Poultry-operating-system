// Transfer birds, add a placement, close or reopen a flock.
import { FormModal } from '../../components/forms/Form.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { shedOptions, accountOptions } from '../../features/options.js';
import { shedBirds } from '../farms/Farms.jsx';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { today, fmtDate } from '../../utils/date.js';
import { num, nextCode, uid } from '../../utils/format.js';
import { scheduleVaccines } from './flockForm.js';

const lastActivity = (db, flock) => [flock.placementDate, ...C.populationTimeline(db, flock).map((m) => m.date)].sort().pop();

export function TransferModal({ flock, onClose }) {
  const { db, toast } = useApp();
  const live = C.liveBirds(db, flock);
  const targets = db.flocks.filter((f) => f.id !== flock.id && f.status === 'Active' && f.type === flock.type);
  const space = (shedId) => { const s = db.sheds.find((x) => x.id === shedId); return s ? s.capacity - shedBirds(db, s.id) : 0; };
  const fields = [
    { name: 'mode', label: 'Transfer type', type: 'select', full: true, options: [['move', 'Move the whole flock to another shed'], ['merge', 'Move some birds into an existing flock'], ['split', 'Split some birds into a new batch']] },
    { name: 'date', label: 'Transfer date', type: 'date', maxDate: today() },
    { name: 'qty', label: 'Number of birds', type: 'number', integer: true, min: 1, show: (v) => v.mode !== 'move', hint: `${num(live)} live birds available` },
    { name: 'shedId', label: 'Destination shed', type: 'select', show: (v) => v.mode !== 'merge', options: shedOptions(db).filter(([id]) => id !== flock.shedId), hint: (v) => (v.shedId ? `Free space: ${num(space(v.shedId))} birds` : '') },
    { name: 'targetId', label: 'Destination flock', type: 'select', show: (v) => v.mode === 'merge', options: targets.map((f) => [f.id, `${f.batchId} · ${num(space(f.shedId))} free`]) },
    { name: 'note', label: 'Note', type: 'textarea', required: false },
  ];
  const rule = (v) => {
    const errors = {};
    const latest = lastActivity(db, flock);
    if (v.date < latest) errors.date = `Choose ${fmtDate(latest)} or later (latest recorded activity)`;
    if (v.date > today()) errors.date = 'Date cannot be in the future';
    if (v.mode !== 'move' && v.qty > live) errors.qty = `Only ${num(live)} live birds`;
    const target = targets.find((f) => f.id === v.targetId);
    if (target && v.date < target.placementDate) errors.date = 'Destination flock was not yet placed on that date';
    const shedId = v.mode === 'merge' ? target?.shedId : v.shedId;
    const moving = v.mode === 'move' ? live : v.qty;
    if (shedId && shedId !== flock.shedId && moving > space(shedId)) errors[v.mode === 'merge' ? 'targetId' : 'shedId'] = `Destination has room for ${num(space(shedId))} birds only`;
    return errors;
  };
  const submit = (v) => {
    const shed = db.sheds.find((s) => s.id === v.shedId);
    store.transact((tx) => {
      const base = { date: v.date, note: v.note };
      if (v.mode === 'move') {
        tx.insert('flockEvents', { ...base, flockId: flock.id, type: 'Shed move', qty: 0, fromShedId: flock.shedId, toShedId: shed.id });
        tx.update('flocks', flock.id, { shedId: shed.id, farmId: shed.farmId });
        return;
      }
      let target = targets.find((f) => f.id === v.targetId);
      if (v.mode === 'split') {
        target = tx.insert('flocks', {
          ...flock, id: uid('flk'), batchId: nextCode(tx.db.flocks, 'batchId', flock.batchId.slice(0, 3), 3), name: `${flock.name} (split)`, farmId: shed.farmId, shedId: shed.id,
          placementDate: v.date, ageAtPlacement: C.flockAge(flock, v.date), initialQty: 0, chickPrice: 0, males: 0, females: 0, notes: `Split from ${flock.batchId}`,
        });
        scheduleVaccines(tx, target);
      }
      tx.insert('flockEvents', { ...base, flockId: flock.id, type: 'Transfer out', qty: -v.qty, fromShedId: flock.shedId, toShedId: target.shedId, otherId: target.id });
      tx.insert('flockEvents', { ...base, flockId: target.id, type: 'Transfer in', qty: v.qty, fromShedId: flock.shedId, toShedId: target.shedId, otherId: flock.id });
    }, `Transferred birds from ${flock.batchId}`);
    toast('Transfer recorded');
  };
  return <FormModal title={`Transfer birds · ${flock.batchId}`} fields={fields} initial={{ mode: 'merge', date: today(), qty: '', shedId: '', targetId: '', note: '' }} rule={rule} onSubmit={submit} onClose={onClose} />;
}

export function PlacementModal({ flock, onClose }) {
  const { db, toast } = useApp();
  const shed = db.sheds.find((s) => s.id === flock.shedId);
  const free = shed.capacity - shedBirds(db, shed.id);
  const fields = [
    { name: 'date', label: 'Placement date', type: 'date', maxDate: today() },
    { name: 'qty', label: 'Additional birds', type: 'number', integer: true, min: 1, hint: `Shed has room for ${num(free)}` },
    { name: 'price', label: 'Price per bird', type: 'number' },
    { name: 'accountId', label: 'Paid from account', type: 'select', options: accountOptions(db), disabled: true },
    { name: 'note', label: 'Note', type: 'textarea', required: false },
  ];
  return (
    <FormModal title={`Additional placement · ${flock.batchId}`} fields={fields} initial={{ date: today(), qty: '', price: flock.chickPrice, accountId: flock.accountId, note: '' }} onClose={onClose}
      rule={(v) => ({ ...(v.qty > free ? { qty: `Shed has room for ${num(free)} birds` } : {}), ...(v.date < flock.placementDate || v.date > today() ? { date: 'Date must be between placement and today' } : {}) })}
      onSubmit={(v) => {
        store.insert('flockEvents', { flockId: flock.id, date: v.date, type: 'Placement', qty: v.qty, price: v.price, note: v.note }, `Additional placement of ${num(v.qty)} birds in ${flock.batchId}`);
        toast('Placement recorded');
      }} />
  );
}

export function CloseModal({ flock, onClose }) {
  const { db, toast } = useApp();
  const live = C.liveBirds(db, flock);
  const latest = lastActivity(db, flock);
  return (
    <FormModal title={`Close flock · ${flock.batchId}`} submitLabel="Close flock" onClose={onClose}
      fields={[
        { name: 'date', label: 'Closing date', type: 'date', maxDate: today(), hint: `Latest activity ${fmtDate(latest)}` },
        { name: 'confirm', label: 'Reason for remaining birds', required: live > 0, show: () => live > 0, hint: `${num(live)} birds are still on record. Record sales first if they were sold; otherwise they are written off.` },
        { name: 'note', label: 'Closing note', type: 'textarea', required: false },
      ]}
      initial={{ date: today(), confirm: '', note: '' }}
      rule={(v) => (v.date < latest || v.date > today() ? { date: `Choose a date from ${fmtDate(latest)} to today` } : {})}
      onSubmit={(v) => {
        store.transact((tx) => {
          tx.insert('flockEvents', { flockId: flock.id, date: v.date, type: 'Close', qty: -live, note: [v.confirm, v.note].filter(Boolean).join('. ') });
          tx.update('flocks', flock.id, { status: 'Closed', closedDate: v.date });
          tx.removeWhere('vaccinations', (x) => x.flockId === flock.id && x.status !== 'Done');
        }, `Closed flock ${flock.batchId}`);
        toast(`${flock.batchId} closed`);
      }} />
  );
}

export const reopenFlock = (flock) => store.transact((tx) => {
  tx.removeWhere('flockEvents', (e) => e.flockId === flock.id && e.type === 'Close');
  tx.update('flocks', flock.id, { status: 'Active', closedDate: '' });
}, `Reopened flock ${flock.batchId}`);
