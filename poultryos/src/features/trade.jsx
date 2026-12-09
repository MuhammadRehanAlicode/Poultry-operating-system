// Shared page body for Purchases and Sales.
import { useState } from 'react';
import { LuPlus, LuPencil, LuTrash2, LuEye, LuWallet, LuBookOpen } from 'react-icons/lu';
import { useApp } from '../context/AppContext.jsx';
import { useScope } from '../hooks/useScope.js';
import { Badge, Button, Card, IconButton, Overlay, PageHeader, StatCard, StatGrid, useTabs } from '../components/common/ui.jsx';
import { DataTable } from '../components/tables/DataTable.jsx';
import { BarChart, DonutChart, timeBuckets } from '../components/charts/Charts.jsx';
import { Resource, useAutoOpen } from './Resource.jsx';
import { DocumentEditor, DocumentView, PaymentModal, KINDS } from './documents.jsx';
import { col, dateCol, moneyCol, numCol, strongCol, badgeCol } from './columns.jsx';
import { nameOf } from './options.js';
import { useSearchParams, useLocation } from '../lib/router.jsx';
import { store } from '../services/store.js';
import * as C from '../services/calculations.js';

import { moneyShort, money, sum } from '../utils/format.js';

export function Ledger({ kind, party, onClose }) {
  const { db } = useApp();
  const rows = C.partyLedger(db, kind, party);
  return (
    <Overlay title={`Ledger · ${party.name}`} wide onClose={onClose}>
      <LedgerTable rows={rows} name={party.name} />
    </Overlay>
  );
}
export const LedgerTable = ({ rows, name }) => (
  <DataTable exportName={`ledger-${name.replace(/\W+/g, '-').toLowerCase()}`} title={`Ledger: ${name}`} rows={rows} pageSize={12}
    columns={[dateCol(), col('Reference', (r) => r.ref), col('Entry', (r) => r.text), moneyCol('Billed', (r) => r.debit), moneyCol('Paid / credit', (r) => r.credit), moneyCol('Balance', (r) => r.balance)]} />
);

export function Parties({ kind }) {
  const { db, level } = useApp();
  const K = KINDS[kind];
  const customer = kind === 'sales';
  const [ledger, setLedger] = useState(null);
  const [pay, setPay] = useState(null);
  const balance = (p) => C.partyBalance(db, K.party, p);
  const categories = customer ? ['Egg wholesaler', 'Live bird trader', 'Processor', 'Chick buyer', 'Retailer', 'Other'] : ['Feed', 'Chicks', 'Vaccines & medicines', 'Packaging', 'Equipment', 'Other'];
  return (
    <>
      <Resource module={K.module} collection={K.parties} singular={K.party} autoKey={K.parties}
        fields={[{ name: 'name', label: `${customer ? 'Customer' : 'Supplier'} name` }, { name: 'category', label: 'Category', type: 'select', options: categories }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'openingBalance', label: 'Opening balance', type: 'number', required: false, min: -1e12 }, { name: 'address', label: 'Address', type: 'textarea' }]}
        defaults={{ name: '', category: '', phone: '', openingBalance: 0, address: '' }}
        filters={[{ label: 'Category', get: (r) => r.category }]}
        rowActions={(r) => <>
          <IconButton icon={LuBookOpen} label="Ledger and history" onClick={() => setLedger(r)} />
          {balance(r) > 0.5 && <IconButton icon={LuWallet} label={customer ? 'Receive payment' : 'Pay supplier'} onClick={() => setPay(r)} />}
        </>}
        extraDetails={(r) => <Button className="mt-4" icon={LuBookOpen} onClick={() => setLedger(r)}>Open ledger</Button>}
        columns={[strongCol('Name', (r) => r.name), col('Category', (r) => r.category), col('Phone', (r) => r.phone), col('Address', (r) => r.address), moneyCol('Opening balance', (r) => r.openingBalance || 0), moneyCol('Outstanding', balance)]} />
      {level(K.module) > 0 && ledger && <Ledger kind={K.party} party={ledger} onClose={() => setLedger(null)} />}
      {pay && <PaymentModal kind={kind} party={pay} onClose={() => setPay(null)} />}
    </>
  );
}

export function TradePage({ kind }) {
  const { db, level, toast, confirm } = useApp();
  const { scope } = useScope();
  const K = KINDS[kind];
  const sales = kind === 'sales';
  const manage = level(K.module) >= 2;
  const [params] = useSearchParams();
  const { pathname, navigate } = useLocation();
  const [editor, setEditor] = useState(null);
  const [viewId, setViewId] = useState(null);
  const [tab, tabs] = useTabs(sales
    ? [['invoices', 'Sales invoices'], ['returns', 'Sales returns'], ['customers', 'Customers'], ['analysis', 'Analysis']]
    : [['invoices', 'Purchase invoices'], ['orders', 'Purchase orders'], ['returns', 'Purchase returns'], ['suppliers', 'Suppliers']]);

  useAutoOpen(K.coll, (p) => manage && setEditor({ preset: { lineType: p.get('lineType') || undefined, flockId: p.get('flockId') || '', status: p.get('status') || undefined } }));
  const requested = params.get('view');
  const view = db[K.coll].find((d) => d.id === (viewId || requested));
  const closeView = () => { setViewId(null); if (requested) navigate(pathname); };

  const all = scope(db[K.coll]).sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no));
  const invoices = all.filter((d) => d.status !== 'Order');
  const orders = db[K.coll].filter((d) => d.status === 'Order');
  const totals = invoices.map((d) => C.docTotals(db, d));
  const parties = db[K.parties];
  const outstanding = sum(parties, (p) => C.partyBalance(db, K.party, p));
  const partyName = (d) => nameOf(db, K.parties, d[K.partyKey]);

  const remove = async (d) => {
    const problem = C.stockProblem(db, { [K.coll]: db[K.coll].filter((x) => x.id !== d.id) });
    if (problem) { toast(`Cannot delete ${d.no}. ${problem}`, 'error'); return; }
    if (!(await confirm({ title: `Delete ${d.no}?`, message: 'The document and its payments are removed. Stock and balances are recalculated.', confirmLabel: 'Delete', danger: true }))) return;
    store.transact((tx) => {
      tx.remove(K.coll, d.id);
      tx.removeWhere('payments', (p) => p.docId === d.id);
      if (sales) tx.db.chickOrders.filter((o) => o.saleId === d.id).forEach((o) => tx.update('chickOrders', o.id, { status: 'Confirmed', saleId: '' }));
    }, `Deleted ${d.no}`);
    toast(`${d.no} deleted`);
  };
  const actions = (d) => <>
    <IconButton icon={LuEye} label="View / print" onClick={() => setViewId(d.id)} />
    {manage && <IconButton icon={LuPencil} label="Edit" onClick={() => setEditor({ record: d })} />}
    {manage && <IconButton icon={LuTrash2} label="Delete" tone="danger" onClick={() => remove(d)} />}
  </>;

  const returns = all.flatMap((d) => (d.returns || []).map((r, i) => ({ ...r, id: `${d.id}-${i}`, doc: d, l: d.lines[r.line] })));
  const b = timeBuckets(useApp().range);
  const byType = sales ? ['Eggs', 'Live birds', 'Chicks', 'Feed', 'Other'].map((type) => ({ name: type, value: sum(invoices.flatMap((d) => d.lines.filter((l) => l.type === type)), C.lineAmount) })) : [];

  const newButton = manage && <Button size="sm" variant="primary" icon={LuPlus} onClick={() => setEditor({ preset: { status: tab === 'orders' ? 'Order' : undefined } })}>{sales ? 'New invoice' : tab === 'orders' ? 'New order' : 'New purchase'}</Button>;
  const docColumns = [
    strongCol('Number', (d) => d.no), dateCol(), col(sales ? 'Customer' : 'Supplier', partyName),
    col('Items', (d) => d.lines.map((l) => l.description || nameOf(db, 'items', l.itemId)).join(', '), (d) => <span className="block max-w-56 truncate">{d.lines.map((l) => l.description || nameOf(db, 'items', l.itemId)).join(', ')}</span>),
    moneyCol('Total', (d) => C.docTotals(db, d).total),
    ...(tab === 'orders' ? [] : [moneyCol('Paid', (d) => C.docTotals(db, d).paid), moneyCol('Balance', (d) => C.docTotals(db, d).balance), col('Payment', (d) => C.docTotals(db, d).status, (d) => <Badge>{C.docTotals(db, d).status}</Badge>)]),
    ...(sales ? [badgeCol('Delivery', (d) => d.delivery)] : []),
  ];

  return (
    <div className="animate-in space-y-4">
      <PageHeader title={sales ? 'Sales & Customers' : 'Purchases'} description={sales ? 'Invoices, delivery, returns and customer balances.' : 'Orders, invoices, returns and supplier balances.'} crumbs={[[sales ? 'Sales & Customers' : 'Purchases']]}
        actions={manage && <Button variant="primary" icon={LuPlus} onClick={() => setEditor({ preset: {} })}>{sales ? 'New sales invoice' : 'New purchase'}</Button>} />
      <StatGrid>
        <StatCard label={sales ? 'Net sales in period' : 'Net purchases in period'} value={moneyShort(sum(totals, (t) => t.net))} hint={`${invoices.length} invoices`} />
        <StatCard label={sales ? 'Received on these' : 'Paid on these'} value={moneyShort(sum(totals, (t) => t.paid))} />
        <StatCard label={sales ? 'Customer receivable' : 'Supplier payable'} value={moneyShort(outstanding)} tone="warning" hint="All time, including opening" />
        <StatCard label={sales ? 'Awaiting delivery' : 'Open purchase orders'} value={sales ? db.sales.filter((s) => s.delivery !== 'Delivered').length : orders.length} />
      </StatGrid>
      {tabs}
      {tab === 'invoices' && <DataTable exportName={kind} rows={invoices} columns={docColumns} actions={actions} onRowClick={(d) => setViewId(d.id)} toolbar={newButton}
        filters={[{ label: 'Payment', get: (d) => C.docTotals(db, d).status }, { label: sales ? 'Customer' : 'Supplier', get: partyName }]} />}
      {tab === 'orders' && <DataTable exportName="purchase-orders" rows={orders} columns={docColumns} actions={actions} onRowClick={(d) => setViewId(d.id)} toolbar={newButton} />}
      {tab === 'returns' && <DataTable exportName={`${kind}-returns`} rows={returns} onRowClick={(r) => setViewId(r.doc.id)} caption="Open an invoice and choose “Return items” to record a return."
        columns={[dateCol(), strongCol('Invoice', (r) => r.doc.no), col(sales ? 'Customer' : 'Supplier', (r) => partyName(r.doc)), col('Item', (r) => r.l?.description || nameOf(db, 'items', r.l?.itemId)), numCol('Quantity', (r) => r.qty, 2), col('Unit', (r) => r.l?.unit), moneyCol('Value', (r) => (C.lineAmount(r.l) / r.l.qty) * r.qty), col('Reason', (r) => r.reason)]} />}
      {(tab === 'customers' || tab === 'suppliers') && <Parties kind={kind} />}
      {tab === 'analysis' && <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Sales over time"><BarChart labels={b.labels} format={money} series={[{ name: 'Sales', data: b.sum(invoices, (d) => C.docTotals(db, d).net) }]} /></Card>
        <Card title="Sales by product type"><DonutChart centerLabel="Sales" format={moneyShort} data={byType.filter((x) => x.value > 0)} /></Card>
      </div>}
      {editor && <DocumentEditor kind={kind} record={editor.record} preset={editor.preset} onClose={() => setEditor(null)} />}
      {view && !editor && <DocumentView kind={kind} doc={view} onClose={closeView} onEdit={() => { setEditor({ record: view }); closeView(); }} />}
      {requested && !view && <p className="text-muted">That document no longer exists.</p>}
    </div>
  );
}
