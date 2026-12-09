import { farmOptions, shedOptions, supplierOptions, accountOptions } from '../../features/options.js';
import { shedBirds } from '../farms/Farms.jsx';
import * as C from '../../services/calculations.js';
import { today, fmtDate } from '../../utils/date.js';
import { num, nextCode } from '../../utils/format.js';

const PREFIX = { Broiler: 'BR-', Layer: 'LY-', Breeder: 'BD-' };
const CYCLE = { Broiler: 42, Layer: 560, Breeder: 450 };
export const breedsFor = (db, type) => db.settings.lists[`breeds${type}`] || [];

export const flockDefaults = (db, farmId) => (preset = {}) => {
  const type = PREFIX[preset.type] ? preset.type : db.settings.lists.poultryTypes.find((t) => PREFIX[t]) || 'Broiler';
  return {
    batchId: nextCode(db.flocks, 'batchId', PREFIX[type], 3), name: '', farmId: farmId !== 'all' ? farmId : '', shedId: '', type, breed: '', supplierId: '', placementDate: today(),
    ageAtPlacement: 0, initialQty: '', chickPrice: '', males: 0, females: 0, cycleDays: CYCLE[type], status: 'Active', closedDate: '', accountId: db.accounts[0]?.id || '', notes: '',
  };
};

export const flockFields = (db) => (record) => {
  const sexed = (v) => v.type !== 'Broiler';
  return [
    { name: 'type', label: 'Poultry type', type: 'select', options: db.settings.lists.poultryTypes.filter((t) => PREFIX[t]), disabled: Boolean(record), onChange: (type) => ({ breed: '', cycleDays: CYCLE[type], ...(record ? {} : { batchId: nextCode(db.flocks, 'batchId', PREFIX[type] || 'FL-', 3) }) }) },
    { name: 'batchId', label: 'Batch ID' },
    { name: 'name', label: 'Flock name' },
    { name: 'breed', label: 'Breed', type: 'select', options: (v) => breedsFor(db, v.type) },
    { name: 'farmId', label: 'Farm', type: 'select', options: farmOptions(db), disabled: Boolean(record), onChange: () => ({ shedId: '' }) },
    { name: 'shedId', label: 'Shed', type: 'select', options: (v) => shedOptions(db, v.farmId), disabled: Boolean(record), hint: (v) => {
      const s = db.sheds.find((x) => x.id === v.shedId);
      return record ? 'Use "Transfer birds" to move a flock' : s ? `Free space: ${num(s.capacity - shedBirds(db, s.id))} birds` : '';
    } },
    { name: 'supplierId', label: 'Chick supplier', type: 'select', options: supplierOptions(db), required: false },
    { name: 'placementDate', label: 'Placement date', type: 'date', maxDate: today() },
    { name: 'ageAtPlacement', label: 'Age at placement (days)', type: 'number', integer: true, hint: '0 for day-old chicks' },
    { name: 'initialQty', label: 'Initial bird quantity', type: 'number', integer: true, min: record && record.initialQty === 0 ? 0 : 1 },
    { name: 'chickPrice', label: 'Purchase price per chick', type: 'number' },
    { name: 'accountId', label: 'Paid from account', type: 'select', options: accountOptions(db) },
    { name: 'males', label: 'Male quantity', type: 'number', integer: true, show: sexed },
    { name: 'females', label: 'Female quantity', type: 'number', integer: true, show: sexed },
    { name: 'cycleDays', label: 'Expected cycle duration (days)', type: 'number', integer: true, min: 1 },
    { name: 'notes', label: 'Notes', type: 'textarea', required: false },
  ];
};

export const flockRule = (db) => (v, record) => {
  const errors = {};
  if (db.flocks.some((f) => f.id !== record?.id && f.batchId.toLowerCase() === v.batchId.toLowerCase())) errors.batchId = 'This batch ID already exists';
  if (v.placementDate > today()) errors.placementDate = 'Placement date cannot be in the future';
  if (v.type !== 'Broiler' && v.males + v.females !== v.initialQty) errors.females = `Male + female must equal ${num(v.initialQty)}`;
  if (record) {
    const first = C.dailyFor(db, record.id)[0];
    if (first && v.placementDate > first.date) errors.placementDate = `Daily records start on ${fmtDate(first.date)}`;
    const moves = C.populationTimeline(db, record).map((m) => (m.order === -1 ? { ...m, date: v.placementDate, delta: v.initialQty } : m));
    if (record.status === 'Active' && C.lowestPopulation(moves) < 0) errors.initialQty = 'Too low for the losses and sales already recorded';
    if (record.status === 'Closed' && v.initialQty !== record.initialQty) errors.initialQty = 'Reopen the flock before changing the quantity';
  }
  const shed = db.sheds.find((s) => s.id === v.shedId);
  if (shed && (!record || record.status === 'Active')) {
    const others = shedBirds(db, shed.id) - (record ? C.liveBirds(db, record) : 0);
    const mine = record ? C.liveBirds(db, record) + (v.initialQty - record.initialQty) : v.initialQty;
    if (others + mine > shed.capacity) errors.initialQty = `Exceeds shed capacity of ${num(shed.capacity)} (already holds ${num(others)})`;
  }
  return errors;
};

export const prepareFlock = (v) => (v.type === 'Broiler' ? { ...v, males: 0, females: 0 } : v);

/** New flocks get their vaccination schedule from the matching programme. */
export const scheduleVaccines = (tx, flock, record) => {
  if (record) return;
  const program = tx.db.programs.find((p) => p.type === flock.type);
  if (program) C.programSchedule(program, flock).forEach((v) => tx.insert('vaccinations', v));
};
export const removeFlockExtras = (tx, flock) => {
  tx.removeWhere('vaccinations', (v) => v.flockId === flock.id);
  tx.removeWhere('flockEvents', (v) => v.flockId === flock.id);
  tx.removeWhere('observations', (v) => v.flockId === flock.id);
};
