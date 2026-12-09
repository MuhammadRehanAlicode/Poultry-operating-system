import { useState } from 'react';
import { LuPlus, LuWrench, LuCircleCheck } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, Card, IconButton, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { FormModal } from '../../components/forms/Form.jsx';
import { BarChart } from '../../components/charts/Charts.jsx';
import { Resource } from '../../features/Resource.jsx';
import { accountOptions, farmOptions, nameOf } from '../../features/options.js';
import { col, dateCol, moneyCol, numCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { useNavigate } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { addDays, diffDays, today } from '../../utils/date.js';
import { moneyShort, nextCode, sum } from '../../utils/format.js';

const TYPES = ['Generator', 'Fan', 'Cooling system', 'Heating equipment', 'Feeder', 'Drinker', 'Water pump', 'Incubator', 'Vehicle', 'Other'];
const EQ_STATUS = ['Operational', 'Under repair', 'Out of service', 'Retired'];

export function Maintenance() {
  const { db, level, toast, farmId } = useApp();
  const { byFarm, byDate } = useScope();
  const navigate = useNavigate();
  const [close, setClose] = useState(null);
  const [tab, tabs] = useTabs([['equipment', 'Equipment'], ['schedule', 'Maintenance schedule'], ['records', 'Service & repair history'], ['costs', 'Expenses']]);
  const equipment = byFarm(db.equipment);
  const ids = new Set(equipment.map((e) => e.id));
  const eq = C.lookup(db, 'equipment');
  const records = db.maintenance.filter((m) => ids.has(m.equipmentId)).sort((a, b) => b.date.localeCompare(a.date));
  const period = byDate(records);
  const due = equipment.filter((e) => e.status !== 'Retired').map((e) => ({ ...e, next: C.nextService(db, e) })).filter((e) => e.next).sort((a, b) => a.next.localeCompare(b.next));
  const manage = level('maintenance') >= 2;
  const cost = (list) => sum(list.filter((m) => m.status === 'Completed'), (m) => m.cost);

  const setStatus = (tx, record) => {
    const open = tx.db.maintenance.some((m) => m.equipmentId === record.equipmentId && m.status === 'Open' && m.type !== 'Preventive');
    const current = tx.db.equipment.find((e) => e.id === record.equipmentId);
    if (current && current.status !== 'Retired' && current.status !== 'Out of service') tx.update('equipment', current.id, { status: open ? 'Under repair' : 'Operational' });
  };

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Maintenance" description="Equipment register, service schedule, breakdowns and repair costs." crumbs={[['Maintenance']]}
        actions={manage && <><Button icon={LuWrench} onClick={() => navigate('/maintenance?tab=records&new=maintenance')}>Log service or breakdown</Button><Button variant="primary" icon={LuPlus} onClick={() => navigate('/maintenance?tab=equipment&new=equipment')}>Register equipment</Button></>} />
      <StatGrid>
        <StatCard label="Equipment" value={equipment.length} hint={`${equipment.filter((e) => e.status === 'Operational').length} operational`} />
        <StatCard label="Service due in 7 days" value={due.filter((e) => e.next <= addDays(today(), 7)).length} tone="warning" to="/maintenance?tab=schedule" />
        <StatCard label="Open breakdowns" value={records.filter((m) => m.status === 'Open').length} tone="danger" />
        <StatCard label="Maintenance cost in period" value={moneyShort(cost(period))} />
      </StatGrid>
      {tabs}
      {tab === 'equipment' && <Resource module="maintenance" collection="equipment" singular="equipment" rows={equipment} wide
        fields={[{ name: 'code', label: 'Asset code' }, { name: 'name', label: 'Equipment name' }, { name: 'type', label: 'Type', type: 'select', options: TYPES }, { name: 'farmId', label: 'Farm', type: 'select', options: farmOptions(db) }, { name: 'purchaseDate', label: 'Purchase date', type: 'date', maxDate: today() }, { name: 'warrantyUntil', label: 'Warranty until', type: 'date', required: false }, { name: 'cost', label: 'Purchase cost', type: 'number', required: false }, { name: 'intervalDays', label: 'Service interval (days)', type: 'number', integer: true, required: false, hint: '0 for no schedule' }, { name: 'status', label: 'Status', type: 'select', options: EQ_STATUS }]}
        defaults={() => ({ code: nextCode(db.equipment, 'code', 'EQ-', 3), name: '', type: '', farmId: farmId === 'all' ? '' : farmId, purchaseDate: today(), warrantyUntil: '', cost: '', intervalDays: 90, status: 'Operational' })}
        filters={[{ label: 'Type', get: (r) => r.type }, { label: 'Status', get: (r) => r.status }]}
        columns={[strongCol('Equipment', (r) => r.name), col('Code', (r) => r.code), col('Type', (r) => r.type), col('Farm', (r) => nameOf(db, 'farms', r.farmId)), dateCol('Purchased', (r) => r.purchaseDate), col('Warranty', (r) => r.warrantyUntil || '', (r) => (!r.warrantyUntil ? '—' : <Badge tone={r.warrantyUntil >= today() ? 'green' : 'grey'}>{r.warrantyUntil >= today() ? 'In warranty' : 'Expired'}</Badge>)), moneyCol('Cost', (r) => r.cost), moneyCol('Repair spend', (r) => cost(db.maintenance.filter((m) => m.equipmentId === r.id))), badgeCol('Status', (r) => r.status)]} />}
      {tab === 'schedule' && <DataTable exportName="maintenance-schedule" rows={due} caption="Next service = last completed preventive service (or purchase date) + interval."
        actions={(r) => manage && <Button size="sm" onClick={() => navigate(`/maintenance?tab=records&new=maintenance&equipmentId=${r.id}`)}>Log service</Button>}
        columns={[strongCol('Equipment', (r) => r.name), col('Farm', (r) => nameOf(db, 'farms', r.farmId)), numCol('Every (days)', (r) => r.intervalDays), dateCol('Next service', (r) => r.next), col('Due', (r) => diffDays(r.next, today()), (r) => { const d = diffDays(r.next, today()); return <Badge tone={d < 0 ? 'red' : d <= 7 ? 'amber' : 'green'}>{d < 0 ? `${-d} days overdue` : d === 0 ? 'Today' : `In ${d} days`}</Badge>; })]} />}
      {tab === 'records' && <Resource module="maintenance" collection="maintenance" singular="maintenance record" autoKey="maintenance" rows={records} wide label={(r) => eq[r.equipmentId]?.name || 'record'}
        fields={[{ name: 'equipmentId', label: 'Equipment', type: 'select', options: db.equipment.map((e) => [e.id, `${e.code} · ${e.name}`]) }, { name: 'type', label: 'Record type', type: 'select', options: ['Preventive', 'Repair', 'Breakdown'] }, { name: 'date', label: 'Date', type: 'date', maxDate: today() }, { name: 'status', label: 'Status', type: 'select', options: ['Open', 'Completed'] }, { name: 'cost', label: 'Cost', type: 'number', required: false, hint: 'Counted as expense once completed' }, { name: 'accountId', label: 'Paid from', type: 'select', options: accountOptions(db) }, { name: 'vendor', label: 'Technician / vendor' }, { name: 'downtimeHours', label: 'Downtime (hours)', type: 'number', required: false }, { name: 'description', label: 'Work done / fault', type: 'textarea' }]}
        defaults={() => ({ equipmentId: '', type: 'Preventive', date: today(), status: 'Completed', cost: 0, accountId: db.accounts[0]?.id, vendor: '', downtimeHours: 0, description: '' })}
        afterSave={setStatus} afterDelete={setStatus}
        rowActions={(r) => r.status === 'Open' && <IconButton icon={LuCircleCheck} label="Mark completed" onClick={() => setClose(r)} />}
        filters={[{ label: 'Type', get: (r) => r.type }, { label: 'Status', get: (r) => r.status }]}
        columns={[dateCol(), strongCol('Equipment', (r) => eq[r.equipmentId]?.name), badgeCol('Type', (r) => r.type), col('Description', (r) => r.description), col('Vendor', (r) => r.vendor), numCol('Downtime (h)', (r) => r.downtimeHours), moneyCol('Cost', (r) => r.cost), badgeCol('Status', (r) => r.status)]} />}
      {tab === 'costs' && <>
        <Card title="Completed maintenance cost by equipment" subtitle="Selected period"><BarChart labels={equipment.map((e) => e.code)} series={[{ name: 'Cost', data: equipment.map((e) => cost(period.filter((m) => m.equipmentId === e.id))) }]} /></Card>
        <DataTable exportName="maintenance-expenses" rows={period.filter((m) => m.status === 'Completed')} columns={[dateCol(), strongCol('Equipment', (r) => eq[r.equipmentId]?.name), col('Description', (r) => r.description), col('Vendor', (r) => r.vendor), moneyCol('Cost', (r) => r.cost)]} />
      </>}
      {close && <FormModal title={`Complete · ${eq[close.equipmentId].name}`} onClose={() => setClose(null)}
        fields={[{ name: 'cost', label: 'Final cost', type: 'number' }, { name: 'downtimeHours', label: 'Total downtime (hours)', type: 'number' }]} initial={{ cost: close.cost, downtimeHours: close.downtimeHours }}
        onSubmit={(v) => { store.transact((tx) => { tx.update('maintenance', close.id, { ...v, status: 'Completed' }); setStatus(tx, close); }, `Completed repair: ${eq[close.equipmentId].name}`); toast('Repair completed and expense posted'); }} />}
    </div>
  );
}
