import { LuPlus } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Button, Card, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { DonutChart } from '../../components/charts/Charts.jsx';
import { Resource } from '../../features/Resource.jsx';
import { ItemTable, StockEntries } from '../../features/items.jsx';
import { ListEditor } from '../../features/ListEditor.jsx';
import { farmOptions, nameOf } from '../../features/options.js';
import { col, dateCol, moneyCol, numCol, strongCol } from '../../features/columns.jsx';
import { useNavigate } from '../../lib/router.jsx';
import * as C from '../../services/calculations.js';
import { moneyShort, sum } from '../../utils/format.js';

export function Inventory() {
  const { db, level } = useApp();
  const { byDate } = useScope();
  const navigate = useNavigate();
  const [tab, tabs] = useTabs([['products', 'Products'], ['transactions', 'Stock in / out / transfer'], ['history', 'Movement history'], ['setup', 'Categories & warehouses']]);
  const status = db.items.map((i) => ({ item: i, ...C.itemStatus(db, i) }));
  const value = db.settings.lists.stockCategories.map((c) => ({ name: c, value: sum(status.filter((s) => s.item.category === c), (s) => s.value) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  const top = value.slice(0, 4).concat(value.length > 4 ? [{ name: 'Other categories', value: sum(value.slice(4), (x) => x.value) }] : []);
  const moves = byDate(C.stockMoves(db)).reverse();

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Inventory" description="Products, warehouses, expiry and every stock movement." crumbs={[['Inventory']]}
        actions={level('inventory') >= 2 && <><Button icon={LuPlus} onClick={() => navigate('/inventory?tab=transactions&new=stockEntries')}>Stock transaction</Button><Button variant="primary" icon={LuPlus} onClick={() => navigate('/inventory?tab=products&new=items')}>Register product</Button></>} />
      <StatGrid>
        <StatCard label="Total inventory value" value={moneyShort(sum(status, (s) => s.value))} hint="At cost" />
        <StatCard label="Low-stock items" value={status.filter((s) => s.status === 'Low stock').length} tone="warning" />
        <StatCard label="Expiring or expired" value={status.filter((s) => s.expiring || s.expired).length} tone="warning" hint="Within 45 days" />
        <StatCard label="Out-of-stock items" value={status.filter((s) => s.status === 'Out of stock').length} tone="danger" />
      </StatGrid>
      {tabs}
      {tab === 'products' && <><ItemTable module="inventory" rows={db.items} /><Card title="Inventory value by category"><DonutChart centerLabel="Value" format={moneyShort} data={top} /></Card></>}
      {tab === 'transactions' && <StockEntries module="inventory" />}
      {tab === 'history' && <DataTable exportName="stock-movements" rows={moves} pageSize={15} filters={[{ label: 'Movement', get: (r) => r.type }, { label: 'Product', get: (r) => nameOf(db, 'items', r.itemId) }]}
        columns={[dateCol(), strongCol('Product', (r) => nameOf(db, 'items', r.itemId)), col('Movement', (r) => r.type), numCol('Quantity', (r) => r.qty, 1), col('Unit', (r) => nameOf(db, 'items', r.itemId, 'unit')), col('Warehouse', (r) => nameOf(db, 'warehouses', r.warehouseId)), col('Reference', (r) => r.ref || '—')]} />}
      {tab === 'setup' && <div className="grid gap-4 xl:grid-cols-2">
        <ListEditor title="Stock categories" listKey="stockCategories" module="inventory" locked={["Feed", "Vaccines", "Medicines", "Supplements", "Packaging", "Eggs", "Chicks"]} inUse={(v) => db.items.some((i) => i.category === v)} />
        <div className="min-w-0">
          <Resource module="inventory" collection="warehouses" singular="warehouse"
            fields={[{ name: 'name', label: 'Warehouse name', full: true }, { name: 'farmId', label: 'Located at farm', type: 'select', options: farmOptions(db) }]}
            defaults={{ name: '', farmId: '' }}
            columns={[strongCol('Warehouse', (r) => r.name), col('Farm', (r) => nameOf(db, 'farms', r.farmId)), numCol('Products held', (r) => db.items.filter((i) => C.stockIn(db, i.id, r.id) > 0).length), moneyCol('Value', (r) => sum(db.items, (i) => Math.max(0, C.stockIn(db, i.id, r.id)) * i.cost))]} />
        </div>
      </div>}
    </div>
  );
}
