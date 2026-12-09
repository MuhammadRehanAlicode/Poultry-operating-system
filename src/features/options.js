// Shared option lists and small display helpers.
import { lookup } from '../services/calculations.js';

export const farmOptions = (db) => db.farms.map((f) => [f.id, f.name]);
export const shedOptions = (db, farmId) => db.sheds.filter((s) => !farmId || s.farmId === farmId).map((s) => [s.id, `${s.code} · ${s.name}`]);
export const flockOptions = (db, test = (f) => f.status === 'Active') => db.flocks.filter(test).map((f) => [f.id, `${f.batchId} · ${f.type}`]);
export const itemOptions = (db, categories) => db.items.filter((i) => !categories || categories.includes(i.category)).map((i) => [i.id, i.name]);
export const supplierOptions = (db) => db.suppliers.map((s) => [s.id, s.name]);
export const customerOptions = (db) => db.customers.map((c) => [c.id, c.name]);
export const employeeOptions = (db) => db.employees.filter((e) => e.status === 'Active').map((e) => [e.id, `${e.name} · ${e.designation}`]);
export const accountOptions = (db) => db.accounts.map((a) => [a.id, a.name]);
export const warehouseOptions = (db) => db.warehouses.map((w) => [w.id, w.name]);

export const nameOf = (db, coll, id, field = 'name') => lookup(db, coll)[id]?.[field] || '—';
