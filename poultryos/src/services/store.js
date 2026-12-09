// Central data service: one in-memory database, persisted to LocalStorage.
import { STORAGE_KEY, APP_VERSION } from '../constants/index.js';
import { buildSeed } from '../data/seed/index.js';
import { uid } from '../utils/format.js';

let listeners = [];
let actor = { id: null, name: 'System' };
let onError = () => {};

const read = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data.version === APP_VERSION ? data : null;
  } catch {
    return null;
  }
};
const write = (data) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    onError('Could not save to this browser. Storage may be full or blocked.');
    return false;
  }
};

let db = read();
if (!db) {
  db = buildSeed();
  write(db);
}

const publish = (next) => {
  db = next;
  write(db);
  listeners.forEach((l) => l());
};

export const store = {
  get: () => db,
  subscribe(l) {
    listeners.push(l);
    return () => { listeners = listeners.filter((x) => x !== l); };
  },
  setActor(user) { actor = user || actor; },
  setErrorHandler(fn) { onError = fn; },

  /** Apply several changes at once. `ops` receives helpers; `log` records activity. */
  transact(ops, log) {
    const next = { ...db };
    const api = {
      db: next,
      insert(coll, record) {
        const row = { id: uid(coll.slice(0, 3)), ...record };
        next[coll] = [...next[coll], row];
        return row;
      },
      update(coll, id, patch) { next[coll] = next[coll].map((x) => (x.id === id ? { ...x, ...patch } : x)); },
      remove(coll, id) { next[coll] = next[coll].filter((x) => x.id !== id); },
      removeWhere(coll, test) { next[coll] = next[coll].filter((x) => !test(x)); },
      set(key, value) { next[key] = value; },
    };
    const result = ops(api);
    if (log) next.activity = [{ id: uid('act'), ts: Date.now(), userId: actor.id, user: actor.name, text: log }, ...next.activity].slice(0, 300);
    publish(next);
    return result;
  },
  insert(coll, record, log) { return this.transact((t) => t.insert(coll, record), log); },
  update(coll, id, patch, log) { this.transact((t) => t.update(coll, id, patch), log); },
  remove(coll, id, log) { this.transact((t) => t.remove(coll, id), log); },

  reset() { publish(buildSeed()); },
  export: () => JSON.stringify(db, null, 2),
  import(text) {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
    const reference = buildSeed();
    if (data?.version !== APP_VERSION) throw new Error('That file is not a PoultryOS backup from this version.');
    const missing = Object.keys(reference).filter((k) => Array.isArray(reference[k]) && !Array.isArray(data[k]));
    if (missing.length || !data.settings || !data.company) throw new Error(`Backup is incomplete (missing ${missing.join(', ') || 'settings'}).`);
    publish(data);
  },
};

/** Reasons a record cannot be deleted because others depend on it. */
const REFERENCES = {
  farms: [['sheds', 'farmId'], ['flocks', 'farmId'], ['employees', 'farmId'], ['equipment', 'farmId'], ['sales', 'farmId'], ['purchases', 'farmId'], ['expenses', 'farmId'], ['incomes', 'farmId']],
  sheds: [['flocks', 'shedId'], ['flockEvents', 'toShedId'], ['flockEvents', 'fromShedId']],
  flocks: [['dailyRecords', 'flockId'], ['eggCollections', 'flockId'], ['medications', 'flockId'], ['expenses', 'flockId'], ['intakes', 'flockId']],
  suppliers: [['purchases', 'supplierId'], ['flocks', 'supplierId'], ['payments', 'partyId'], ['items', 'supplierId']],
  customers: [['sales', 'customerId'], ['payments', 'partyId'], ['chickOrders', 'customerId']],
  items: [['stockEntries', 'itemId'], ['dailyRecords', 'feedItemId'], ['medications', 'itemId'], ['vaccinations', 'itemId'], ['feedBatches', 'itemId']],
  warehouses: [['items', 'warehouseId'], ['purchases', 'warehouseId'], ['stockEntries', 'warehouseId'], ['stockEntries', 'toWarehouseId']],
  employees: [['salaries', 'employeeId'], ['attendance', 'employeeId'], ['tasks', 'assigneeId'], ['farms', 'managerId'], ['leaves', 'employeeId'], ['shifts', 'employeeId']],
  equipment: [['maintenance', 'equipmentId']],
  accounts: [['payments', 'accountId'], ['expenses', 'accountId'], ['incomes', 'accountId'], ['salaries', 'accountId'], ['flocks', 'accountId'], ['transfers', 'fromId'], ['transfers', 'toId'], ['maintenance', 'accountId'], ['vetVisits', 'accountId']],
  machines: [['incubations', 'setterId'], ['incubations', 'hatcherId']],
  intakes: [['incubations', 'intakeId']],
  formulas: [['feedBatches', 'formulaId']],
};
const NAMES = { sheds: 'shed', flocks: 'flock', employees: 'employee', equipment: 'equipment', sales: 'sales invoice', purchases: 'purchase', expenses: 'expense', incomes: 'income', dailyRecords: 'daily record', eggCollections: 'egg collection', payments: 'payment', items: 'stock item', salaries: 'salary payment', tasks: 'task', flockEvents: 'flock history entry' };

export function deleteBlocker(data, coll, id) {
  for (const [other, field] of REFERENCES[coll] || []) {
    const n = data[other].filter((x) => x[field] === id).length;
    if (n) return `This record is used by ${n} ${NAMES[other] || other}${n > 1 ? ' record(s)' : ' record'}. Remove or reassign those first.`;
  }
  return null;
}
