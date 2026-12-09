// Sales and purchase documents: editor, printable view, payments and returns.
import { useRef, useState } from 'react';
import { LuPlus, LuTrash2, LuPrinter, LuWallet, LuUndo2, LuPencil, LuPackageCheck, LuTruck } from 'react-icons/lu';
import { Badge, Button, IconButton, Overlay } from '../components/common/ui.jsx';
import { Field, FormModal, FormError } from '../components/forms/Form.jsx';
import { useApp } from '../context/AppContext.jsx';
import { store } from '../services/store.js';
import * as C from '../services/calculations.js';
import { accountOptions, customerOptions, farmOptions, supplierOptions, warehouseOptions, nameOf } from './options.js';
import { PAYMENT_METHODS, PRODUCT_TYPES, EGGS_PER_TRAY } from '../constants/index.js';
import { today, fmtDate } from '../utils/date.js';
import { money, nextCode, num, round, uid } from '../utils/format.js';
import { printElement } from '../utils/export.js';

export const KINDS = {
  sales: { coll: 'sales', party: 'customer', partyKey: 'customerId', parties: 'customers', title: 'Sales invoice', module: 'sales' },
  purchases: { coll: 'purchases', party: 'supplier', partyKey: 'supplierId', parties: 'suppliers', title: 'Purchase invoice', module: 'purchases' },
};
const CATEGORY_FOR = { Eggs: 'Eggs', Chicks: 'Chicks', Feed: 'Feed' };
const unitsFor = (item, type) => {
  if (type === 'Live birds') return ['kg', 'birds'];
  if (!item) return [];
  if (item.category === 'Feed') return ['bag', 'kg', 'ton'];
  if (item.category === 'Eggs') return ['tray', 'egg'];
  return [item.unit];
};
const priceFor = (item, unit, kind) => (item ? round((kind === 'sales' ? item.price : item.cost) * C.unitFactor(item, unit)) : '');
const newNo = (db, kind, status) => nextCode(db[KINDS[kind].coll], 'no', kind === 'sales' ? 'INV-' : status === 'Order' ? 'PO-' : 'PI-', 4);

const blankLine = (kind, type = 'Eggs') => (kind === 'sales'
  ? { type, itemId: '', flockId: '', birds: '', weightKg: '', qty: '', unit: type === 'Live birds' ? 'kg' : '', price: '', discount: 0 }
  : { itemId: '', qty: '', unit: '', price: '', discount: 0, tax: 0 });

export function DocumentEditor({ kind, record, preset = {}, onClose }) {
  const { db, farmId, toast } = useApp();
  const K = KINDS[kind];
  const sales = kind === 'sales';
  const locked = Boolean(record?.returns?.length);
  const [head, setHead] = useState(() => record ? { ...record } : {
    date: today(), [K.partyKey]: preset.partyId || '', farmId: farmId !== 'all' ? farmId : db.flocks.find((f) => f.id === preset.flockId)?.farmId || '',
    warehouseId: db.warehouses[0]?.id || '', status: preset.status || 'Received', delivery: 'Pending', vehicle: '', discount: 0, notes: '',
    paid: 0, method: PAYMENT_METHODS[0], accountId: db.accounts[0]?.id || '',
  });
  const [lines, setLines] = useState(() => record ? record.lines.map((l) => ({ ...l })) : [{ ...blankLine(kind, preset.lineType), flockId: preset.flockId || '' }]);
  const [errors, setErrors] = useState({});
  const items = C.lookup(db, 'items');
  const set = (name, value) => { setHead((h) => ({ ...h, [name]: value })); setErrors({}); };
  const setLine = (i, patch) => { setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l))); setErrors({}); };

  const clean = lines.map((l) => ({
    ...l, qty: Number(l.qty) || 0, price: Number(l.price) || 0, discount: Number(l.discount) || 0,
    ...(sales ? { birds: Number(l.birds) || 0, weightKg: Number(l.weightKg) || 0 } : { tax: Number(l.tax) || 0 }),
  }));
  const subtotal = clean.reduce((t, l) => t + C.lineAmount(l), 0);
  const total = Math.max(0, round(subtotal - (Number(head.discount) || 0)));

  const validate = () => {
    if (!head.date || head.date > today()) return 'Choose a date that is not in the future';
    if (!head[K.partyKey]) return `Select a ${K.party}`;
    if (!head.farmId) return 'Select a farm';
    if (!sales && !head.warehouseId) return 'Select a receiving warehouse';
    for (let i = 0; i < clean.length; i += 1) {
      const l = clean[i];
      const at = `Line ${i + 1}: `;
      if (sales && l.type === 'Live birds') {
        if (!l.flockId) return `${at}select the batch`;
        if (!(l.birds > 0) || !Number.isInteger(l.birds)) return `${at}enter the number of birds`;
        if (l.unit === 'kg' && !(l.qty > 0)) return `${at}enter the total weight`;
        if (l.unit === 'birds' && l.qty !== l.birds) return `${at}quantity must equal the number of birds`;
      } else if (!l.itemId) return `${at}select a product`;
      if (!l.unit) return `${at}select a unit`;
      if (!(l.qty > 0)) return `${at}quantity must be greater than zero`;
      if (l.price < 0 || l.discount < 0 || l.discount > 100 || (l.tax || 0) < 0 || (l.tax || 0) > 100) return `${at}check price, discount and tax`;
    }
    if (Number(head.discount) < 0 || Number(head.discount) > subtotal) return 'Discount cannot exceed the subtotal';
    if (!record && (Number(head.paid) < 0 || Number(head.paid) > total + 0.5)) return 'Payment cannot exceed the invoice total';
    const candidate = { ...(record || {}), ...head, id: record?.id || 'new', lines: clean, returns: record?.returns || [] };
    const docs = [...db[K.coll].filter((d) => d.id !== record?.id), candidate];
    if (sales) {
      const next = { ...db, sales: docs };
      for (const id of [...new Set(clean.filter((l) => l.type === 'Live birds').map((l) => l.flockId))]) {
        const flock = db.flocks.find((f) => f.id === id);
        if (head.date < flock.placementDate) return `${flock.batchId} was not placed on that date`;
        if (flock.status === 'Closed' && head.date > flock.closedDate) return `${flock.batchId} is closed`;
        if (C.lowestPopulation(C.populationTimeline(next, flock)) < 0) return `Not enough live birds in ${flock.batchId}`;
      }
    }
    return C.stockProblem(db, { [K.coll]: docs });
  };

  const submit = () => {
    const problem = validate();
    if (problem) { setErrors({ _form: problem }); return; }
    const { paid, method, accountId, ...rest } = head;
    const payload = {
      ...rest, discount: Number(head.discount) || 0, returns: record?.returns || [],
      lines: clean.map((l) => (sales ? { ...l, description: l.type === 'Live birds' ? `Live birds, ${nameOf(db, 'flocks', l.flockId, 'batchId')}` : items[l.itemId].name, itemId: l.type === 'Live birds' ? '' : l.itemId, flockId: l.type === 'Live birds' ? l.flockId : '' } : l)),
    };
    if (sales) { delete payload.status; delete payload.warehouseId; } else { delete payload.delivery; delete payload.vehicle; }
    store.transact((tx) => {
      if (record) { tx.update(K.coll, record.id, payload); return; }
      const doc = tx.insert(K.coll, { ...payload, id: uid(sales ? 'sal' : 'pur'), no: newNo(tx.db, kind, payload.status) });
      if (Number(paid) > 0 && payload.status !== 'Order') tx.insert('payments', { party: K.party, partyId: doc[K.partyKey], docId: doc.id, date: doc.date, amount: Number(paid), method, accountId });
    }, `${record ? 'Updated' : 'Created'} ${sales ? 'sales invoice' : payload.status === 'Order' ? 'purchase order' : 'purchase invoice'}${record ? ` ${record.no}` : ''}`);
    toast(`${sales ? 'Invoice' : head.status === 'Order' ? 'Purchase order' : 'Purchase'} ${record ? 'updated' : 'saved'}`);
    onClose();
  };

  const f = (name, label, extra = {}) => <Field field={{ name, label, ...extra }} values={head} value={head[name]} onChange={(v) => set(name, v)} />;
  const lineField = (i, name, label, extra = {}, onChange) => <Field field={{ name: `${name}${i}`, label, ...extra }} values={lines[i]} value={lines[i][name]} onChange={onChange || ((v) => setLine(i, { [name]: v }))} />;

  return (
    <Overlay title={`${record ? `Edit ${record.no}` : sales ? 'New sales invoice' : 'New purchase'}`} wide onClose={onClose}
      footer={<><span className="me-auto self-center text-[1.1rem] font-bold" data-testid="doc-total">Total {money(total)}</span><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} data-testid="save">Save</Button></>}>
      <FormError errors={errors} />
      {locked && <p className="mb-3 rounded-[10px] bg-warning-soft p-3 text-warning-ink">This document has returns, so its lines are locked.</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        {!sales && f('status', 'Document type', { type: 'select', options: [['Received', 'Invoice (goods received)'], ['Order', 'Purchase order']], disabled: record && record.status !== 'Order' })}
        {f('date', 'Date', { type: 'date', maxDate: today() })}
        {f(K.partyKey, sales ? 'Customer' : 'Supplier', { type: 'select', options: sales ? customerOptions(db) : supplierOptions(db), disabled: record && C.docTotals(db, record).paid > 0 })}
        {f('farmId', 'Farm', { type: 'select', options: farmOptions(db) })}
        {sales ? <>{f('delivery', 'Delivery status', { type: 'select', options: ['Pending', 'Dispatched', 'Delivered'] })}{f('vehicle', 'Vehicle number', { required: false })}</> : f('warehouseId', 'Receive into', { type: 'select', options: warehouseOptions(db) })}
      </div>

      <h3 className="mt-5 mb-2 font-semibold">Items</h3>
      <fieldset disabled={locked} className="space-y-3">
        {lines.map((l, i) => {
          const item = items[l.itemId];
          const live = sales && l.type === 'Live birds';
          const products = db.items.filter((x) => !sales || (CATEGORY_FOR[l.type] ? x.category === CATEGORY_FOR[l.type] : !['Eggs', 'Chicks', 'Feed'].includes(x.category)));
          return (
            <div key={i} className="rounded-[12px] border border-line bg-[#FAFBFA] p-3" data-testid={`line-${i}`}>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {sales && lineField(i, 'type', 'Sale type', { type: 'select', options: PRODUCT_TYPES }, (type) => setLine(i, { ...blankLine(kind, type) }))}
                {live ? <>
                  {lineField(i, 'flockId', 'Batch', { type: 'select', options: db.flocks.filter((x) => x.status === 'Active' || x.id === l.flockId).map((x) => [x.id, `${x.batchId} · ${num(C.liveBirds(db, x))} live`]) })}
                  {lineField(i, 'birds', 'Number of birds', { type: 'number' }, (v) => setLine(i, { birds: v, ...(l.unit === 'birds' ? { qty: v } : {}) }))}
                </> : lineField(i, 'itemId', 'Product', { type: 'select', full: !sales, options: products.map((x) => [x.id, sales ? `${x.name} (${num(C.stockOf(db, x.id))} ${x.unit})` : x.name]) }, (id) => {
                  const unit = unitsFor(items[id], l.type)[0] || '';
                  setLine(i, { itemId: id, unit, price: priceFor(items[id], unit, kind) });
                })}
                {lineField(i, 'unit', 'Unit', { type: 'select', options: unitsFor(item, l.type) }, (unit) => setLine(i, { unit, price: live ? l.price : priceFor(item, unit, kind), ...(live && unit === 'birds' ? { qty: l.birds } : {}) }))}
                {lineField(i, 'qty', live && l.unit === 'kg' ? 'Total weight (kg)' : 'Quantity', { type: 'number', hint: l.unit === 'tray' ? `${num((Number(l.qty) || 0) * EGGS_PER_TRAY)} eggs` : undefined })}
                {lineField(i, 'price', `Price per ${l.unit || 'unit'}`, { type: 'number' })}
                {lineField(i, 'discount', 'Discount %', { type: 'number' })}
                {!sales && lineField(i, 'tax', 'Tax %', { type: 'number' })}
                {live && l.unit === 'birds' && lineField(i, 'weightKg', 'Weight (kg, optional)', { type: 'number' })}
              </div>
              <div className="mt-2 flex items-center justify-end gap-2">
                {live && l.flockId && C.withdrawalUntil(db, l.flockId, head.date) && <span className="me-auto text-[0.8rem] text-warning-ink">Withdrawal period active until {fmtDate(C.withdrawalUntil(db, l.flockId, head.date))}. Confirm with your veterinarian.</span>}
                <span className="font-semibold">{money(C.lineAmount(clean[i]))}</span>
                {lines.length > 1 && <IconButton icon={LuTrash2} tone="danger" label={`Remove line ${i + 1}`} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} />}
              </div>
            </div>
          );
        })}
        <Button size="sm" icon={LuPlus} onClick={() => setLines((ls) => [...ls, blankLine(kind, ls[ls.length - 1]?.type)])}>Add item</Button>
      </fieldset>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {f('discount', 'Invoice discount (amount)', { type: 'number' })}
        {!record && head.status !== 'Order' && <>
          {f('paid', sales ? 'Amount received now' : 'Amount paid now', { type: 'number', hint: Number(head.paid) >= total && total > 0 ? 'Paid in full' : Number(head.paid) > 0 ? `Balance ${money(total - head.paid)} on credit` : 'Credit: nothing paid yet' })}
          {f('method', 'Payment method', { type: 'select', options: PAYMENT_METHODS })}
          {f('accountId', 'Account', { type: 'select', options: accountOptions(db) })}
        </>}
        {f('notes', 'Notes', { type: 'textarea', required: false })}
      </div>
    </Overlay>
  );
}

export function PaymentModal({ kind, doc, party, onClose }) {
  const { db, toast } = useApp();
  const K = KINDS[kind];
  const who = party || C.lookup(db, K.parties)[doc[K.partyKey]];
  const due = doc ? C.docTotals(db, doc).balance : C.partyBalance(db, K.party, who);
  return (
    <FormModal title={`${K.party === 'customer' ? 'Receive payment from' : 'Pay'} ${who.name}`} submitLabel="Record payment" onClose={onClose}
      fields={[{ name: 'date', label: 'Payment date', type: 'date', maxDate: today() }, { name: 'amount', label: 'Amount', type: 'number', min: 1, hint: `Outstanding ${money(due)}` }, { name: 'method', label: 'Payment method', type: 'select', options: PAYMENT_METHODS }, { name: 'accountId', label: 'Account', type: 'select', options: accountOptions(db) }]}
      initial={{ date: today(), amount: Math.max(0, Math.round(due)), method: PAYMENT_METHODS[0], accountId: db.accounts[0]?.id }}
      rule={(v) => (v.amount > due + 0.5 ? { amount: `Cannot exceed the outstanding ${money(due)}` } : v.date > today() ? { date: 'Date cannot be in the future' } : {})}
      onSubmit={(v) => {
        store.transact((tx) => {
          const base = { party: K.party, partyId: who.id, date: v.date, method: v.method, accountId: v.accountId };
          if (doc) { tx.insert('payments', { ...base, docId: doc.id, amount: v.amount }); return; }
          // Allocate to the oldest unpaid invoices; any remainder settles the opening balance.
          let left = v.amount;
          tx.db[K.coll].filter((d) => d[K.partyKey] === who.id && d.status !== 'Order').sort((a, b) => a.date.localeCompare(b.date)).forEach((d) => {
            const part = Math.min(left, C.docTotals(db, d).balance);
            if (part > 0) { tx.insert('payments', { ...base, docId: d.id, amount: round(part) }); left = round(left - part); }
          });
          if (left > 0) tx.insert('payments', { ...base, docId: '', amount: left });
        }, `${K.party === 'customer' ? 'Received' : 'Paid'} ${money(v.amount)} · ${who.name}`);
        toast('Payment recorded');
      }} />
  );
}

function ReturnModal({ kind, doc, onClose }) {
  const { db, toast } = useApp();
  const K = KINDS[kind];
  const returned = (i) => (doc.returns || []).filter((r) => r.line === i).reduce((t, r) => t + r.qty, 0);
  const open = doc.lines.map((l, i) => ({ l, i, left: round(l.qty - returned(i), 3) })).filter((x) => x.left > 0);
  const label = (l) => l.description || nameOf(db, 'items', l.itemId);
  return (
    <FormModal title={`${kind === 'sales' ? 'Sales' : 'Purchase'} return · ${doc.no}`} submitLabel="Record return" onClose={onClose}
      fields={[{ name: 'date', label: 'Return date', type: 'date', maxDate: today() }, { name: 'line', label: 'Item', type: 'select', options: open.map((x) => [String(x.i), `${label(x.l)} (${num(x.left, 2)} ${x.l.unit} returnable)`]) }, { name: 'qty', label: 'Quantity returned', type: 'number', min: 0.001 }, { name: 'reason', label: 'Reason' }]}
      initial={{ date: today(), line: open.length === 1 ? String(open[0].i) : '', qty: '', reason: '' }}
      rule={(v) => {
        const x = open.find((o) => String(o.i) === v.line);
        if (v.qty > x.left) return { qty: `Only ${num(x.left, 2)} can be returned` };
        if (v.date < doc.date || v.date > today()) return { date: 'Date must be between the invoice date and today' };
        const problem = C.stockProblem(db, { [K.coll]: db[K.coll].map((d) => (d.id === doc.id ? { ...d, returns: [...(d.returns || []), { ...v, line: x.i }] } : d)) });
        return problem ? { qty: problem } : {};
      }}
      onSubmit={(v) => {
        store.update(K.coll, doc.id, { returns: [...(doc.returns || []), { date: v.date, line: Number(v.line), qty: v.qty, reason: v.reason }] }, `Return recorded on ${doc.no}`);
        toast('Return recorded. Stock and balances updated.');
      }} />
  );
}

export function DocumentView({ kind, doc, onClose, onEdit }) {
  const { db, level, toast } = useApp();
  const K = KINDS[kind];
  const sales = kind === 'sales';
  const printRef = useRef(null);
  const [modal, setModal] = useState(null);
  const t = C.docTotals(db, doc);
  const party = C.lookup(db, K.parties)[doc[K.partyKey]];
  const manage = level(K.module) >= 2;
  const order = doc.status === 'Order';
  const payments = db.payments.filter((p) => p.docId === doc.id);
  const returnable = doc.lines.some((l, i) => l.qty > (doc.returns || []).filter((r) => r.line === i).reduce((s, r) => s + r.qty, 0));
  const cell = 'border-b border-line px-2 py-2';

  const receive = () => {
    const next = { status: 'Received', date: today(), no: newNo(db, kind, 'Received') };
    store.update(K.coll, doc.id, next, `Received purchase order ${doc.no} as ${next.no}`);
    toast(`Goods received. Stock updated as ${next.no}.`);
  };

  return (
    <>
      <Overlay title={`${order ? 'Purchase order' : K.title} ${doc.no}`} wide onClose={onClose}
        footer={<>
          {manage && <Button icon={LuPencil} onClick={onEdit}>Edit</Button>}
          {manage && order && <Button icon={LuPackageCheck} variant="primary" onClick={receive}>Receive goods</Button>}
          {manage && sales && doc.delivery !== 'Delivered' && <Button icon={LuTruck} onClick={() => { const next = doc.delivery === 'Pending' ? 'Dispatched' : 'Delivered'; store.update('sales', doc.id, { delivery: next }, `Marked ${doc.no} ${next}`); toast(`Marked ${next.toLowerCase()}`); }}>Mark {doc.delivery === 'Pending' ? 'dispatched' : 'delivered'}</Button>}
          {manage && !order && returnable && <Button icon={LuUndo2} onClick={() => setModal('return')}>Return items</Button>}
          {manage && !order && t.balance > 0.5 && <Button icon={LuWallet} onClick={() => setModal('pay')}>Record payment</Button>}
          <Button variant={order ? 'secondary' : 'primary'} icon={LuPrinter} onClick={() => printElement(printRef.current)}>Print</Button>
        </>}>
        <div ref={printRef} className="text-[0.92rem] text-ink" data-testid="invoice">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-primary pb-4">
            <div className="flex items-start gap-3">
              {db.company.logo && <img src={db.company.logo} alt="" className="size-14 object-contain" />}
              <div>
                <p className="text-[1.2rem] font-bold">{db.company.name}</p>
                <p className="text-muted">{db.company.address}</p>
                <p className="text-muted">{db.company.phone} · {db.company.email}</p>
                <p className="text-muted">{db.company.taxNo}</p>
              </div>
            </div>
            <div className="text-end">
              <p className="text-[1.15rem] font-bold tracking-wide text-primary uppercase">{order ? 'Purchase order' : K.title}</p>
              <p className="font-semibold">{doc.no}</p>
              <p>{fmtDate(doc.date)}</p>
              <p className="mt-1"><Badge>{t.status}</Badge></p>
            </div>
          </div>
          <div className="flex flex-wrap justify-between gap-4 py-4">
            <div><p className="text-[0.78rem] font-semibold text-muted uppercase">{sales ? 'Bill to' : 'Supplier'}</p><p className="font-semibold">{party?.name}</p><p className="text-muted">{party?.address}</p><p className="text-muted">{party?.phone}</p></div>
            <div className="text-end"><p className="text-[0.78rem] font-semibold text-muted uppercase">{sales ? 'Dispatched from' : 'Deliver to'}</p><p>{nameOf(db, 'farms', doc.farmId)}</p>{sales ? <p className="text-muted">Delivery: {doc.delivery}{doc.vehicle && ` · ${doc.vehicle}`}</p> : <p className="text-muted">{nameOf(db, 'warehouses', doc.warehouseId)}</p>}</div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead><tr className="bg-canvas text-[0.8rem] text-muted"><th className={`${cell} text-start`}>Item</th><th className={`${cell} text-end`}>Quantity</th><th className={`${cell} text-end`}>Price</th><th className={`${cell} text-end`}>Disc.</th>{!sales && <th className={`${cell} text-end`}>Tax</th>}<th className={`${cell} text-end`}>Amount</th></tr></thead>
              <tbody>
                {doc.lines.map((l, i) => (
                  <tr key={i}>
                    <td className={cell}>{l.description || nameOf(db, 'items', l.itemId)}{l.birds > 0 && <span className="block text-[0.8rem] text-muted">{num(l.birds)} birds</span>}</td>
                    <td className={`${cell} text-end whitespace-nowrap`}>{num(l.qty, 2)} {l.unit}</td>
                    <td className={`${cell} text-end whitespace-nowrap`}>{money(l.price)}</td>
                    <td className={`${cell} text-end`}>{l.discount || 0}%</td>
                    {!sales && <td className={`${cell} text-end`}>{l.tax || 0}%</td>}
                    <td className={`${cell} text-end whitespace-nowrap`}>{money(C.lineAmount(l))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="ms-auto mt-3 w-full max-w-xs">
            {[['Subtotal', t.subtotal], doc.discount ? ['Discount', -doc.discount] : null, ['Total', t.total], t.returned ? ['Returns', -t.returned] : null, order ? null : ['Paid', -t.paid], order ? null : ['Balance due', t.balance]].filter(Boolean).map(([label, v]) => (
              <div key={label} className={`flex justify-between py-1 ${label === 'Total' || label === 'Balance due' ? 'border-t border-line font-bold' : ''}`}><dt>{label}</dt><dd>{money(v)}</dd></div>
            ))}
          </dl>
          {(payments.length > 0 || doc.returns?.length > 0) && (
            <div className="mt-3 text-[0.84rem] text-muted">
              {payments.map((p) => <p key={p.id}>Payment {fmtDate(p.date)} · {p.method} · {money(p.amount)}</p>)}
              {(doc.returns || []).map((r, i) => <p key={i}>Return {fmtDate(r.date)} · {num(r.qty, 2)} {doc.lines[r.line]?.unit} · {r.reason}</p>)}
            </div>
          )}
          {doc.notes && <p className="mt-3">{doc.notes}</p>}
          <p className="mt-5 border-t border-line pt-3 text-[0.8rem] text-muted">{sales ? db.settings.invoiceNote : 'Please quote the document number with delivery and payment.'}<br />DEMO DATA: this document is illustrative and not a real transaction.</p>
        </div>
      </Overlay>
      {modal === 'pay' && <PaymentModal kind={kind} doc={doc} onClose={() => setModal(null)} />}
      {modal === 'return' && <ReturnModal kind={kind} doc={doc} onClose={() => setModal(null)} />}
    </>
  );
}
