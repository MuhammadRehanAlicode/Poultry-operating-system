import { useState } from 'react';
import { LuPlus, LuWheat } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Button, Card, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { FormModal } from '../../components/forms/Form.jsx';
import { BarChart, DonutChart } from '../../components/charts/Charts.jsx';
import { Resource, useAutoOpen } from '../../features/Resource.jsx';
import { ItemTable, StockEntries } from '../../features/items.jsx';
import { flockOptions, itemOptions, nameOf } from '../../features/options.js';
import { col, dateCol, moneyCol, numCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { Link, useNavigate } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { defaultFeed } from '../operations/DailyEntry.jsx';
import { fmtDate, today } from '../../utils/date.js';
import { moneyShort, nextCode, num, sum, uid } from '../../utils/format.js';

const UNITS = { kg: ['kg', 1], bag: ['bags (50 kg)', 50], ton: ['tons', 1000] };

/** Issuing feed adds to that day's record, so stock, consumption and cost move together. */
function IssueModal({ onClose }) {
  const { db, toast } = useApp();
  const flocks = C.lookup(db, 'flocks');
  const kg = (v) => Number(v.qty || 0) * C.unitFactor(C.lookup(db, 'items')[v.itemId], v.unit);
  return (
    <FormModal title="Issue feed to shed" submitLabel="Issue feed" onClose={onClose}
      fields={[
        { name: 'date', label: 'Issue date', type: 'date', maxDate: today() },
        { name: 'flockId', label: 'Shed / batch', type: 'select', options: flockOptions(db).map(([id, l]) => [id, `${nameOf(db, 'sheds', flocks[id].shedId, 'code')} · ${l}`]), onChange: (id) => ({ itemId: defaultFeed(db, flocks[id]) }) },
        { name: 'itemId', label: 'Feed product', type: 'select', full: true, options: db.items.filter((i) => i.category === 'Feed').map((i) => [i.id, `${i.name} (${num(C.stockOf(db, i.id))} kg in stock)`]) },
        { name: 'qty', label: 'Quantity', type: 'number', min: 0.001 },
        { name: 'unit', label: 'Unit', type: 'select', options: [['kg', 'Kilograms'], ['bag', 'Bags'], ['ton', 'Tons']] },
      ]}
      initial={{ date: today(), flockId: '', itemId: '', qty: '', unit: 'bag' }}
      preview={(v) => <p className="mt-3 rounded-[10px] bg-canvas p-3 text-muted">{num(kg(v), 1)} kg will leave stock and be added to the batch's feed consumption for {v.date ? fmtDate(v.date) : 'the date'}.</p>}
      rule={(v) => {
        const f = flocks[v.flockId];
        if (v.date > today() || v.date < f.placementDate) return { date: 'Date must be between flock placement and today' };
        if (kg(v) > C.stockOf(db, v.itemId)) return { qty: `Only ${num(C.stockOf(db, v.itemId))} kg in stock` };
        const record = db.dailyRecords.find((r) => r.flockId === v.flockId && r.date === v.date);
        if (record?.feedKg > 0 && record.feedItemId !== v.itemId) return { itemId: `That day already records ${nameOf(db, 'items', record.feedItemId)}. Edit the daily record to change product.` };
        return {};
      }}
      onSubmit={(v) => {
        const f = flocks[v.flockId];
        const item = db.items.find((i) => i.id === v.itemId);
        store.transact((tx) => {
          const record = tx.db.dailyRecords.find((r) => r.flockId === v.flockId && r.date === v.date);
          if (record) {
            const total = record.feedKg + kg(v);
            tx.update('dailyRecords', record.id, { feedItemId: item.id, feedKg: total, feedCost: (record.feedKg * (record.feedCost || 0) + kg(v) * item.cost) / total });
          } else {
            tx.insert('dailyRecords', { id: uid('day'), date: v.date, flockId: f.id, farmId: f.farmId, shedId: f.shedId, dead: 0, culled: 0, deadMales: 0, transferIn: 0, transferOut: 0, feedItemId: item.id, feedKg: kg(v), feedCost: item.cost, water: 0, temp: 0, humidity: 0, avgWeight: 0, uniformity: 0, notes: 'Created by feed issue. Complete the remaining readings.' });
          }
        }, `Issued ${num(kg(v))} kg ${item.name} to ${f.batchId}`);
        toast(`${num(kg(v))} kg issued to ${f.batchId}`);
      }} />
  );
}

export function Feed() {
  const { db, range, level } = useApp();
  const { scope, byFarm } = useScope();
  const navigate = useNavigate();
  const [unit, setUnit] = useState('kg');
  const [issue, setIssue] = useState(false);
  const [tab, tabs] = useTabs([['stock', 'Feed stock'], ['products', 'Products'], ['issue', 'Issue to sheds'], ['consumption', 'Consumption & cost'], ['purchases', 'Purchases & suppliers'], ['formulations', 'Formulations'], ['batches', 'Feed batches'], ['wastage', 'Wastage & transfers']]);
  useAutoOpen('issue', () => setIssue(true));
  const feeds = db.items.filter((i) => i.category === 'Feed');
  const feedIds = new Set(feeds.map((i) => i.id));
  const records = scope(db.dailyRecords).filter((r) => r.feedKg > 0);
  const summary = feeds.map((i) => ({ ...i, s: C.stockSummary(db, i.id, range) }));
  const [unitLabel, factor] = UNITS[unit];
  const q = (header, get) => numCol(header, (r) => get(r) / factor, unit === 'kg' ? 0 : 2);
  const perFlock = byFarm(db.flocks).map((f) => {
    const list = records.filter((r) => r.flockId === f.id);
    const kg = sum(list, (r) => r.feedKg);
    const cost = sum(list, (r) => r.feedKg * r.feedCost);
    const birds = list.length ? sum(list, (r) => C.openingBirds(db, f, r.date, r.id)) : 0;
    return { id: f.id, batch: f.batchId, type: f.type, kg, cost, perBird: birds ? (kg * 1000) / birds : NaN, days: list.length };
  }).filter((r) => r.kg > 0);
  const purchases = scope(db.purchases).flatMap((p) => p.lines.map((l, i) => ({ ...l, id: `${p.id}-${i}`, p }))).filter((l) => feedIds.has(l.itemId)).sort((a, b) => b.p.date.localeCompare(a.p.date));
  const suppliers = db.suppliers.filter((s) => s.category === 'Feed' || feeds.some((f) => f.supplierId === s.id));
  const low = summary.filter((r) => r.reorderLevel > 0 && C.stockOf(db, r.id) <= r.reorderLevel);

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Feed Management" description="Stock, issues, consumption, cost and formulations." crumbs={[['Feed Management']]}
        actions={level('feed') >= 2 && <Button variant="primary" icon={LuWheat} onClick={() => setIssue(true)}>Issue feed</Button>} />
      <StatGrid>
        <StatCard label="Feed in stock" value={`${num(sum(feeds, (i) => C.stockOf(db, i.id)) / 1000, 1)} tons`} />
        <StatCard label="Stock value" value={moneyShort(sum(feeds, (i) => C.itemStatus(db, i).value))} />
        <StatCard label="Consumed in period" value={`${num(sum(records, (r) => r.feedKg) / 1000, 1)} tons`} hint={`Cost ${moneyShort(sum(records, (r) => r.feedKg * r.feedCost))}`} />
        <StatCard label="Low-stock feeds" value={low.length} tone={low.length ? 'danger' : 'primary'} hint={low.map((l) => l.name).join(', ') || 'None'} />
      </StatGrid>
      {tabs}
      {tab === 'stock' && <>
        <DataTable exportName="feed-stock" rows={summary} caption={`Movement for the selected date range, in ${unitLabel}. Closing = opening + purchased + produced − issued − wastage ± other.`}
          toolbar={<select className="input h-8! w-auto!" value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Display unit"><option value="kg">Kilograms</option><option value="bag">Bags</option><option value="ton">Tons</option></select>}
          columns={[strongCol('Feed product', (r) => r.name), col('Category', (r) => r.subCategory), q('Opening', (r) => r.s.opening), q('Purchased', (r) => r.s.purchased), q('Produced', (r) => r.s.produced), q('Issued', (r) => r.s.issued), q('Wastage', (r) => r.s.wastage), q('Other (sales, adj.)', (r) => r.s.other), q('Closing', (r) => r.s.closing), badgeCol('Status', (r) => C.itemStatus(db, r).status)]} />
        {low.length > 0 && <p className="rounded-[12px] border border-warning bg-warning-soft px-4 py-2.5 text-warning-ink">Low stock: {low.map((l) => `${l.name} (${num(C.stockOf(db, l.id))} kg)`).join(', ')}. <Link to="/purchases?new=purchases" className="font-semibold underline">Raise a purchase</Link></p>}
      </>}
      {tab === 'products' && <>
        <p className="text-muted">Feed categories are managed under <Link to="/settings?tab=lists" className="font-medium text-primary">Settings → Lists</Link>.</p>
        <ItemTable module="feed" category="Feed" rows={feeds} singular="feed product" autoKey="feedProducts" />
      </>}
      {tab === 'issue' && <DataTable exportName="feed-issues" rows={[...records].sort((a, b) => b.date.localeCompare(a.date))}
        toolbar={level('feed') >= 2 && <Button size="sm" variant="primary" icon={LuPlus} onClick={() => setIssue(true)}>Issue feed</Button>}
        caption="Each issue is part of the batch's daily record. To correct one, edit it under Daily Operations." onRowClick={(r) => navigate(`/flocks/${r.flockId}?tab=feed`)}
        columns={[dateCol(), col('Shed', (r) => nameOf(db, 'sheds', r.shedId, 'code')), strongCol('Batch', (r) => nameOf(db, 'flocks', r.flockId, 'batchId')), col('Feed', (r) => nameOf(db, 'items', r.feedItemId)), numCol('Quantity (kg)', (r) => r.feedKg), numCol('Bags', (r) => r.feedKg / 50, 1), moneyCol('Cost', (r) => r.feedKg * r.feedCost)]} />}
      {tab === 'consumption' && <>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card title="Consumption by flock (kg)"><BarChart labels={perFlock.map((r) => r.batch)} series={[{ name: 'Feed (kg)', data: perFlock.map((r) => r.kg) }]} /></Card>
          <Card title="Feed cost by flock"><DonutChart centerLabel="Cost" format={moneyShort} data={[...perFlock].sort((a, b) => b.cost - a.cost).reduce((out, r, i) => { if (i < 4) out.push({ name: r.batch, value: r.cost }); else if (out[4]) out[4].value += r.cost; else out.push({ name: 'Other batches', value: r.cost }); return out; }, [])} /></Card>
        </div>
        <DataTable exportName="feed-cost-by-flock" rows={perFlock} columns={[strongCol('Batch', (r) => r.batch), col('Type', (r) => r.type), numCol('Days recorded', (r) => r.days), numCol('Feed (kg)', (r) => r.kg), numCol('g / bird / day', (r) => r.perBird, 1), moneyCol('Feed cost', (r) => r.cost), moneyCol('Average cost / kg', (r) => r.cost / r.kg)]} />
      </>}
      {tab === 'purchases' && <>
        <DataTable exportName="feed-purchases" rows={purchases} onRowClick={(r) => navigate(`/purchases?view=${r.p.id}`)}
          toolbar={level('purchases') >= 2 && <Button size="sm" variant="primary" icon={LuPlus} onClick={() => navigate('/purchases?new=purchases')}>New feed purchase</Button>}
          columns={[dateCol('Date', (r) => r.p.date), strongCol('Invoice', (r) => r.p.no), col('Supplier', (r) => nameOf(db, 'suppliers', r.p.supplierId)), col('Feed', (r) => nameOf(db, 'items', r.itemId)), numCol('Quantity', (r) => r.qty), col('Unit', (r) => r.unit), moneyCol('Unit price', (r) => r.price), moneyCol('Amount', C.lineAmount), badgeCol('Status', (r) => C.docTotals(db, r.p).status)]} />
        <h2 className="text-[1.05rem] font-semibold">Feed suppliers</h2>
        <DataTable exportName="feed-suppliers" rows={suppliers} onRowClick={() => navigate('/purchases?tab=suppliers')} columns={[strongCol('Supplier', (r) => r.name), col('Phone', (r) => r.phone), col('Address', (r) => r.address), moneyCol('Outstanding', (r) => C.partyBalance(db, 'supplier', r))]} />
      </>}
      {tab === 'formulations' && <Resource module="feed" collection="formulas" singular="formulation"
        fields={[{ name: 'name', label: 'Formulation name' }, { name: 'stage', label: 'Feed category', type: 'select', options: db.settings.lists.feedCategories }, { name: 'protein', label: 'Crude protein (%)', type: 'number', max: 60 }, { name: 'energy', label: 'Energy (kcal/kg)', type: 'number' }, { name: 'costPerKg', label: `Estimated cost per kg`, type: 'number' }, { name: 'ingredients', label: 'Ingredients and inclusion rates', type: 'textarea' }]}
        defaults={{ name: '', stage: '', protein: '', energy: '', costPerKg: '', ingredients: '' }}
        caption="Records of your own formulations. PoultryOS does not recommend rations; have them reviewed by a nutritionist."
        columns={[strongCol('Name', (r) => r.name), col('Category', (r) => r.stage), numCol('Protein %', (r) => r.protein, 1), numCol('kcal/kg', (r) => r.energy), moneyCol('Cost / kg', (r) => r.costPerKg), col('Ingredients', (r) => r.ingredients)]} />}
      {tab === 'batches' && <Resource module="feed" collection="feedBatches" singular="feed batch" label={(r) => r.batchNo}
        fields={[{ name: 'batchNo', label: 'Batch number' }, { name: 'date', label: 'Production date', type: 'date', maxDate: today() }, { name: 'formulaId', label: 'Formulation', type: 'select', options: db.formulas.map((f) => [f.id, f.name]) }, { name: 'itemId', label: 'Adds to feed product', type: 'select', options: itemOptions(db, ['Feed']) }, { name: 'qtyKg', label: 'Quantity produced (kg)', type: 'number', min: 1 }]}
        defaults={() => ({ batchNo: nextCode(db.feedBatches, 'batchNo', 'MIX-', 3), date: today(), formulaId: '', itemId: '', qtyKg: '' })}
        rule={(v, record) => { const p = C.stockProblem(db, { feedBatches: [...db.feedBatches.filter((x) => x.id !== record?.id), { ...v, id: 'x' }] }); return p ? { qtyKg: p } : {}; }}
        deleteRule={(r) => C.stockProblem(db, { feedBatches: db.feedBatches.filter((x) => x.id !== r.id) })}
        caption="A mixed batch adds finished feed to stock."
        columns={[strongCol('Batch', (r) => r.batchNo), dateCol(), col('Formulation', (r) => nameOf(db, 'formulas', r.formulaId)), col('Product', (r) => nameOf(db, 'items', r.itemId)), numCol('Quantity (kg)', (r) => r.qtyKg)]} />}
      {tab === 'wastage' && <StockEntries module="feed" itemFilter={(i) => i.category === 'Feed'} types={['Wastage', 'Transfer', 'Adjustment']} />}
      {issue && <IssueModal onClose={() => setIssue(false)} />}
    </div>
  );
}
