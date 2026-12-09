// Stock products and manual stock transactions, shared by Feed and Inventory.
import { useApp } from '../context/AppContext.jsx';
import { Resource } from './Resource.jsx';
import { farmOptions, flockOptions, nameOf, supplierOptions, warehouseOptions } from './options.js';
import { col, dateCol, moneyCol, numCol, strongCol, badgeCol } from './columns.jsx';
import * as C from '../services/calculations.js';
import { fmtDate, today } from '../utils/date.js';
import { nextCode, num } from '../utils/format.js';

const PREFIX = { Feed: 'FD', Vaccines: 'VC', Medicines: 'MD', Supplements: 'SP', Equipment: 'EQ', Tools: 'TL', Packaging: 'PK', 'Cleaning supplies': 'CL', Eggs: 'EG', Chicks: 'CH', 'Farm products': 'FP' };
export const makeSku = (db, category) => nextCode(db.items, 'sku', `${PREFIX[category] || category.slice(0, 2).toUpperCase()}-`, 4);
const SYSTEM = (id) => id.startsWith('egg_') || id === 'itm_chicks' || id === 'itm_tray';
const used = (db, id) => C.stockMoves(db).some((m) => m.itemId === id && m.type !== 'Opening');

export function ItemTable({ module, category, rows, singular = 'product', autoKey }) {
  const { db } = useApp();
  const lists = db.settings.lists;
  const subOptions = (v) => (v.category === 'Feed' ? lists.feedCategories : lists.medicineCategories);
  const fields = (record) => {
    const locked = record && (SYSTEM(record.id) || used(db, record.id));
    return [
      { name: 'name', label: 'Product name', full: true },
      { name: 'category', label: 'Category', type: 'select', options: category ? [category] : lists.stockCategories, disabled: locked, onChange: (c) => ({ sku: record ? record.sku : makeSku(db, c), subCategory: '', unit: c === 'Feed' ? 'kg' : 'pcs', bagKg: c === 'Feed' ? 50 : '' }) },
      { name: 'sku', label: 'SKU', hint: 'Generated automatically; you can change it' },
      { name: 'subCategory', label: 'Sub-category', type: 'select', options: subOptions, required: false, show: (v) => ['Feed', 'Medicines', 'Supplements', 'Cleaning supplies'].includes(v.category) },
      { name: 'unit', label: 'Stock unit', type: 'select', options: lists.units, disabled: locked, hint: 'Feed is held in kg; bags and tons convert automatically' },
      { name: 'bagKg', label: 'Bag size (kg)', type: 'number', min: 1, show: (v) => v.category === 'Feed' },
      { name: 'cost', label: 'Cost per unit', type: 'number' },
      { name: 'price', label: 'Selling price per unit', type: 'number', required: false },
      { name: 'reorderLevel', label: 'Reorder level', type: 'number', required: false },
      { name: 'openingQty', label: 'Opening stock', type: 'number', required: false },
      { name: 'warehouseId', label: 'Warehouse', type: 'select', options: warehouseOptions(db) },
      { name: 'supplierId', label: 'Supplier', type: 'select', options: supplierOptions(db), required: false },
      { name: 'batchNo', label: 'Batch number', required: false },
      { name: 'expiry', label: 'Expiry date', type: 'date', required: false },
    ];
  };
  const rule = (v, record) => {
    if (db.items.some((i) => i.id !== record?.id && i.sku.toLowerCase() === v.sku.toLowerCase())) return { sku: 'SKU already exists' };
    if (record) {
      const problem = C.stockProblem(db, { items: db.items.map((i) => (i.id === record.id ? { ...i, ...v } : i)) });
      if (problem) return { openingQty: problem };
    }
    return {};
  };
  const status = (r) => C.itemStatus(db, r).status;
  return (
    <Resource module={module} collection="items" singular={singular} autoKey={autoKey} rows={rows} wide fields={fields} rule={rule}
      defaults={() => ({ name: '', category: category || 'Medicines', sku: makeSku(db, category || 'Medicines'), subCategory: '', unit: category === 'Feed' ? 'kg' : 'pcs', bagKg: category === 'Feed' ? 50 : '', cost: '', price: '', reorderLevel: '', openingQty: 0, warehouseId: db.warehouses[0]?.id || '', supplierId: '', batchNo: '', expiry: '', openingDate: today() })}
      canDelete={(r) => !SYSTEM(r.id)}
      filters={[!category && { label: 'Category', get: (r) => r.category }, { label: 'Status', get: status }].filter(Boolean)}
      columns={[
        strongCol('Product', (r) => r.name), col('SKU', (r) => r.sku), col(category ? 'Type' : 'Category', (r) => (category ? r.subCategory || '—' : r.category)),
        numCol('In stock', (r) => C.stockOf(db, r.id), 1), col('Unit', (r) => r.unit), numCol('Reorder level', (r) => r.reorderLevel || 0), moneyCol('Unit cost', (r) => r.cost), moneyCol('Stock value', (r) => C.itemStatus(db, r).value),
        col('Batch', (r) => r.batchNo || '—'), dateCol('Expiry', (r) => r.expiry), col('Supplier', (r) => (r.supplierId ? nameOf(db, 'suppliers', r.supplierId) : '—')), col('Warehouse', (r) => nameOf(db, 'warehouses', r.warehouseId)), badgeCol('Status', status),
      ]} />
  );
}

export function StockEntries({ module, itemFilter = () => true, types = ['Stock in', 'Stock out', 'Adjustment', 'Transfer', 'Wastage'], autoKey = 'stockEntries' }) {
  const { db } = useApp();
  const items = db.items.filter(itemFilter);
  const ids = new Set(items.map((i) => i.id));
  const itemMap = C.lookup(db, 'items');
  const base = (v) => Number(v.qty) * C.unitFactor(itemMap[v.itemId], v.unit);
  const fields = [
    { name: 'type', label: 'Transaction type', type: 'select', options: types },
    { name: 'date', label: 'Date', type: 'date', maxDate: today() },
    { name: 'itemId', label: 'Product', type: 'select', full: true, options: items.map((i) => [i.id, `${i.name} (${num(C.stockOf(db, i.id), 1)} ${i.unit})`]), onChange: (id) => ({ unit: itemMap[id]?.unit || '', warehouseId: itemMap[id]?.warehouseId || '' }) },
    { name: 'qty', label: 'Quantity', type: 'number', min: -1e9, hint: (v) => (v.type === 'Adjustment' ? 'Use a negative number to reduce stock' : '') },
    { name: 'unit', label: 'Unit', type: 'select', options: (v) => (itemMap[v.itemId]?.category === 'Feed' ? ['kg', 'bag', 'ton'] : itemMap[v.itemId] ? [itemMap[v.itemId].unit] : []) },
    { name: 'warehouseId', label: 'Warehouse', type: 'select', options: warehouseOptions(db) },
    { name: 'toWarehouseId', label: 'Destination warehouse', type: 'select', options: warehouseOptions(db), show: (v) => v.type === 'Transfer' },
    { name: 'farmId', label: 'Charge to farm', type: 'select', options: farmOptions(db), required: false, show: (v) => v.type === 'Wastage' || v.type === 'Stock out' },
    { name: 'flockId', label: 'Charge to flock', type: 'select', options: flockOptions(db), required: false, show: (v) => v.type === 'Wastage' || v.type === 'Stock out' },
    { name: 'note', label: 'Reference / reason' },
  ];
  const prepare = (v) => ({ ...v, qty: base(v), unit: itemMap[v.itemId].unit, unitCost: itemMap[v.itemId].cost, toWarehouseId: v.type === 'Transfer' ? v.toWarehouseId : '' });
  const rule = (v, record) => {
    if (v.type !== 'Adjustment' && v.qty <= 0) return { qty: 'Quantity must be greater than zero' };
    if (v.qty === 0) return { qty: 'Quantity cannot be zero' };
    if (v.date > today()) return { date: 'Date cannot be in the future' };
    if (v.type === 'Transfer') {
      if (v.toWarehouseId === v.warehouseId) return { toWarehouseId: 'Choose a different warehouse' };
      const here = C.stockIn(db, v.itemId, v.warehouseId) + (record?.type === 'Transfer' && record.warehouseId === v.warehouseId && record.itemId === v.itemId ? record.qty : 0);
      if (base(v) > here) return { qty: `Only ${num(here, 1)} ${itemMap[v.itemId].unit} in that warehouse` };
    }
    const problem = C.stockProblem(db, { stockEntries: [...db.stockEntries.filter((e) => e.id !== record?.id), { ...prepare(v), id: record?.id || 'new' }] });
    return problem ? { qty: problem } : {};
  };
  return (
    <Resource module={module} collection="stockEntries" singular="stock transaction" autoKey={autoKey} fields={fields} rule={rule} prepare={prepare} addLabel="New transaction"
      rows={db.stockEntries.filter((e) => ids.has(e.itemId)).map((e) => ({ ...e, unit: itemMap[e.itemId]?.unit })).sort((a, b) => b.date.localeCompare(a.date))}
      defaults={() => ({ type: types[0], date: today(), itemId: '', qty: '', unit: '', warehouseId: '', toWarehouseId: '', farmId: '', flockId: '', note: '' })}
      deleteRule={(r) => C.stockProblem(db, { stockEntries: db.stockEntries.filter((e) => e.id !== r.id) })}
      label={(r) => `${r.type || 'transaction'} ${r.date ? fmtDate(r.date) : ''}`}
      filters={[{ label: 'Type', get: (r) => r.type }]}
      columns={[dateCol(), badgeCol('Type', (r) => r.type), strongCol('Product', (r) => nameOf(db, 'items', r.itemId)), numCol('Quantity', (r) => r.qty, 1), col('Unit', (r) => r.unit), col('Warehouse', (r) => `${nameOf(db, 'warehouses', r.warehouseId)}${r.toWarehouseId ? ` → ${nameOf(db, 'warehouses', r.toWarehouseId)}` : ''}`), moneyCol('Value', (r) => Math.abs(r.qty) * (r.unitCost || 0)), col('Reference', (r) => r.note)]} />
  );
}
