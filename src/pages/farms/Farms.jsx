import { useState } from 'react';
import { LuPlus, LuMapPin, LuUserRound, LuPencil, LuTrash2 } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, Card, Details, EmptyState, PageHeader, Progress, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { Resource, useDelete } from '../../features/Resource.jsx';
import { FormModal } from '../../components/forms/Form.jsx';
import { employeeOptions, farmOptions, nameOf } from '../../features/options.js';
import { Link, useNavigate, useParams } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import * as C from '../../services/calculations.js';
import { num, pct, sum, nextCode, moneyShort } from '../../utils/format.js';
import { fmtDate } from '../../utils/date.js';

export const shedBirds = (db, shedId) => sum(db.flocks.filter((f) => f.shedId === shedId && f.status === 'Active'), (f) => C.liveBirds(db, f));

const farmFields = (db) => [
  { name: 'name', label: 'Farm name' },
  { name: 'code', label: 'Farm code', hint: 'Short code used in charts' },
  { name: 'location', label: 'Location', full: true },
  { name: 'type', label: 'Farm type', type: 'select', options: db.settings.lists.farmTypes },
  { name: 'managerId', label: 'Farm manager', type: 'select', options: employeeOptions(db), required: false },
  { name: 'capacity', label: 'Farm capacity (birds)', type: 'number', min: 1, integer: true },
  { name: 'status', label: 'Operational status', type: 'select', options: ['Operational', 'Under maintenance', 'Closed'] },
];
const farmRule = (db) => (v, record) => (db.farms.some((f) => f.id !== record?.id && f.code.toLowerCase() === v.code.toLowerCase()) ? { code: 'This farm code is already in use' } : {});

const shedFields = (db) => (record) => [
  { name: 'code', label: 'Shed ID' },
  { name: 'name', label: 'Shed name' },
  { name: 'farmId', label: 'Farm', type: 'select', options: farmOptions(db), disabled: record && db.flocks.some((f) => f.shedId === record.id), hint: record && db.flocks.some((f) => f.shedId === record.id) ? 'Locked: flocks are linked to this shed' : undefined },
  { name: 'capacity', label: 'Maximum capacity (birds)', type: 'number', min: 1, integer: true },
  { name: 'length', label: 'Length (ft)', type: 'number', min: 1 },
  { name: 'width', label: 'Width (ft)', type: 'number', min: 1 },
  { name: 'ventilation', label: 'Ventilation type', type: 'select', options: db.settings.lists.ventilation },
  { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Cleaning', 'Under maintenance', 'Inactive'] },
  { name: 'equipment', label: 'Equipment information', type: 'textarea', required: false },
];
const shedRule = (db) => (v, record) => {
  const errors = {};
  if (db.sheds.some((s) => s.id !== record?.id && s.code.toLowerCase() === v.code.toLowerCase())) errors.code = 'This shed ID is already in use';
  if (record && v.capacity < shedBirds(db, record.id)) errors.capacity = `The shed currently holds ${num(shedBirds(db, record.id))} birds`;
  return errors;
};

export function ShedCard({ shed }) {
  const { db } = useApp();
  const birds = shedBirds(db, shed.id);
  const flocks = db.flocks.filter((f) => f.shedId === shed.id && f.status === 'Active');
  const use = (birds / shed.capacity) * 100;
  const records = db.dailyRecords.filter((r) => r.shedId === shed.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  const dead = sum(records, (r) => r.dead);
  return (
    <Link to={`/sheds/${shed.id}`} className="block rounded-[12px] border border-line bg-surface p-3.5 shadow-card transition-colors hover:border-primary">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><p className="truncate font-semibold">{shed.code} · {shed.name}</p><p className="truncate text-[0.8rem] text-muted">{flocks.map((f) => `${f.batchId} (${C.flockAge(f)} d)`).join(', ') || 'No active flock'}</p></div>
        <Badge>{shed.status}</Badge>
      </div>
      <div className="mt-3 flex items-end justify-between"><span className="text-[1.15rem] font-semibold">{num(birds)}</span><span className="text-[0.8rem] text-muted">of {num(shed.capacity)} · {pct(use, 0)}</span></div>
      <div className="mt-1.5"><Progress value={use} tone={use > 97 ? 'danger' : use > 92 ? 'warning' : undefined} /></div>
      <p className="mt-2 text-[0.8rem] text-muted">{shed.ventilation} · 7-day mortality {num(dead)} birds</p>
    </Link>
  );
}

export function Farms() {
  const { db, level } = useApp();
  const { farms, byFarm } = useScope();
  const navigate = useNavigate();
  const [tab, tabs] = useTabs([['overview', 'Overview'], ['farms', 'Farms'], ['sheds', 'Sheds']]);
  const manage = level('farms') >= 2;
  const sheds = byFarm(db.sheds);

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Farm Management" description="Farms, sheds, capacity and occupancy." crumbs={[['Farm Management']]}
        actions={manage && <><Button icon={LuPlus} onClick={() => navigate('/farms?tab=sheds&new=sheds')}>Add shed</Button><Button variant="primary" icon={LuPlus} onClick={() => navigate('/farms?tab=farms&new=farms')}>Add farm</Button></>} />
      {tabs}
      {tab === 'overview' && (farms.length ? farms.map((farm) => {
        const own = db.sheds.filter((s) => s.farmId === farm.id);
        const birds = sum(own, (s) => shedBirds(db, s.id));
        return (
          <Card key={farm.id} title={<Link to={`/farms/${farm.id}`} className="hover:text-primary">{farm.name}</Link>}
            subtitle={<span className="flex flex-wrap items-center gap-x-3"><span className="flex items-center gap-1"><LuMapPin className="size-3.5" />{farm.location}</span><span className="flex items-center gap-1"><LuUserRound className="size-3.5" />{nameOf(db, 'employees', farm.managerId)}</span><span>{farm.type}</span></span>}
            action={<div className="flex items-center gap-3"><span className="text-[0.85rem] text-muted">{num(birds)} birds · {pct((birds / farm.capacity) * 100, 0)} of capacity</span><Badge>{farm.status}</Badge></div>}>
            {own.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{own.map((s) => <ShedCard key={s.id} shed={s} />)}</div> : <EmptyState title="No sheds yet" message="Add a shed to start placing flocks on this farm." />}
          </Card>
        );
      }) : <EmptyState title="No farms yet" message="Add your first farm to begin." />)}
      {tab === 'farms' && (
        <Resource module="farms" collection="farms" singular="farm" rows={farms} fields={farmFields(db)} rule={farmRule(db)}
          defaults={() => ({ code: '', status: 'Operational', type: db.settings.lists.farmTypes[0] })} detail={(r) => navigate(`/farms/${r.id}`)}
          columns={[
            { header: 'Farm', value: (r) => r.name, render: (r) => <span className="font-semibold">{r.name}</span> },
            { header: 'Location', key: 'location' },
            { header: 'Type', key: 'type' },
            { header: 'Manager', value: (r) => nameOf(db, 'employees', r.managerId) },
            { header: 'Sheds', align: 'right', value: (r) => db.sheds.filter((s) => s.farmId === r.id).length },
            { header: 'Capacity', align: 'right', value: (r) => r.capacity, render: (r) => num(r.capacity) },
            { header: 'Status', value: (r) => r.status, render: (r) => <Badge>{r.status}</Badge> },
          ]} />
      )}
      {tab === 'sheds' && (
        <Resource module="farms" collection="sheds" singular="shed" rows={sheds} fields={shedFields(db)} rule={shedRule(db)} detail={(r) => navigate(`/sheds/${r.id}`)}
          defaults={() => ({ code: nextCode(db.sheds, 'code', 'S', 2), status: 'Active', farmId: farms[0]?.id || '', ventilation: db.settings.lists.ventilation[0] })}
          filters={[{ label: 'Farm', get: (r) => nameOf(db, 'farms', r.farmId) }, { label: 'Status', get: (r) => r.status }]}
          columns={[
            { header: 'Shed', value: (r) => `${r.code} · ${r.name}`, render: (r) => <span className="font-semibold">{r.code} · {r.name}</span> },
            { header: 'Farm', value: (r) => nameOf(db, 'farms', r.farmId) },
            { header: 'Capacity', align: 'right', value: (r) => r.capacity, render: (r) => num(r.capacity) },
            { header: 'Current birds', align: 'right', value: (r) => shedBirds(db, r.id), render: (r) => num(shedBirds(db, r.id)) },
            { header: 'Size (ft)', value: (r) => `${r.length} × ${r.width}` },
            { header: 'Ventilation', key: 'ventilation' },
            { header: 'Equipment', key: 'equipment' },
            { header: 'Status', value: (r) => r.status, render: (r) => <Badge>{r.status}</Badge> },
          ]} />
      )}
    </div>
  );
}

function EditDelete({ collection, record, fields, rule, back, label }) {
  const { level, toast } = useApp();
  const [edit, setEdit] = useState(false);
  const remove = useDelete();
  const navigate = useNavigate();
  if (level('farms') < 2) return null;
  return (
    <>
      <Button icon={LuPencil} onClick={() => setEdit(true)}>Edit</Button>
      <Button icon={LuTrash2} onClick={async () => { if (await remove(collection, record, label)) navigate(back); }}>Delete</Button>
      {edit && <FormModal title={`Edit ${label}`} fields={typeof fields === 'function' ? fields(record) : fields} initial={record} rule={(v) => rule(v, record)} onClose={() => setEdit(false)}
        onSubmit={(v) => { store.update(collection, record.id, v, `Updated ${label}`); toast('Changes saved'); }} />}
    </>
  );
}

export function FarmDetail() {
  const { id } = useParams();
  const { db, range } = useApp();
  const farm = db.farms.find((f) => f.id === id);
  if (!farm) return <EmptyState title="Farm not found" action={<Link to="/farms" className="text-primary">Back to farms</Link>} />;
  const sheds = db.sheds.filter((s) => s.farmId === id);
  const flocks = db.flocks.filter((f) => f.farmId === id && f.status === 'Active');
  const pl = C.profitAndLoss(db, id, range);
  const records = C.scoped(db.dailyRecords, id, range);
  return (
    <div className="animate-in space-y-4">
      <PageHeader title={farm.name} description={`${farm.type} farm · ${farm.location}`} crumbs={[['Farm Management', '/farms'], [farm.name]]}
        actions={<EditDelete collection="farms" record={farm} fields={farmFields(db)} rule={farmRule(db)} back="/farms" label={`farm ${farm.name}`} />} />
      <StatGrid>
        <StatCard label="Live Birds" value={num(sum(flocks, (f) => C.liveBirds(db, f)))} hint={`Capacity ${num(farm.capacity)}`} />
        <StatCard label="Mortality in period" value={num(sum(records, (r) => r.dead))} tone="danger" />
        <StatCard label="Feed in period" value={`${num(sum(records, (r) => r.feedKg))} kg`} tone="warning" />
        <StatCard label="Net result in period" value={moneyShort(pl.profit)} hint={`Revenue ${moneyShort(pl.revenue)}`} />
      </StatGrid>
      <Card title="Farm details">
        <Details items={[['Code', farm.code], ['Manager', nameOf(db, 'employees', farm.managerId)], ['Number of sheds', sheds.length], ['Capacity', num(farm.capacity)], ['Status', <Badge key="s">{farm.status}</Badge>], ['Location', farm.location]]} />
      </Card>
      <Card title="Sheds">{sheds.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{sheds.map((s) => <ShedCard key={s.id} shed={s} />)}</div> : <EmptyState title="No sheds on this farm" />}</Card>
    </div>
  );
}

export function ShedDetail() {
  const { id } = useParams();
  const { db } = useApp();
  const shed = db.sheds.find((s) => s.id === id);
  if (!shed) return <EmptyState title="Shed not found" action={<Link to="/farms" className="text-primary">Back to farms</Link>} />;
  const flocks = db.flocks.filter((f) => f.shedId === id);
  const birds = shedBirds(db, id);
  const records = db.dailyRecords.filter((r) => r.shedId === id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  return (
    <div className="animate-in space-y-4">
      <PageHeader title={`${shed.code} · ${shed.name}`} description={nameOf(db, 'farms', shed.farmId)} crumbs={[['Farm Management', '/farms'], [nameOf(db, 'farms', shed.farmId), `/farms/${shed.farmId}`], [shed.code]]}
        actions={<EditDelete collection="sheds" record={shed} fields={shedFields(db)} rule={shedRule(db)} back="/farms?tab=sheds" label={`shed ${shed.code}`} />} />
      <StatGrid>
        <StatCard label="Current bird count" value={num(birds)} />
        <StatCard label="Maximum capacity" value={num(shed.capacity)} />
        <StatCard label="Occupancy" value={pct((birds / shed.capacity) * 100)} />
        <StatCard label="Floor space per bird" value={birds ? `${((shed.length * shed.width) / birds).toFixed(2)} sq ft` : '—'} />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Shed details"><Details items={[['Dimensions', `${shed.length} × ${shed.width} ft`], ['Ventilation', shed.ventilation], ['Equipment', shed.equipment], ['Status', <Badge key="s">{shed.status}</Badge>]]} /></Card>
        <Card title="Flocks in this shed">
          {flocks.length ? <ul className="divide-y divide-line">{flocks.map((f) => <li key={f.id}><Link to={`/flocks/${f.id}`} className="flex justify-between gap-3 py-2.5 hover:text-primary"><span><b>{f.batchId}</b> · {f.breed}<span className="block text-[0.8rem] text-muted">Placed {fmtDate(f.placementDate)} · {num(C.liveBirds(db, f))} live</span></span><Badge>{f.status}</Badge></Link></li>)}</ul> : <EmptyState title="No flock has used this shed" />}
        </Card>
      </div>
      <Card title="Latest daily records" bodyClass="px-0 pb-1 pt-2">
        {records.length ? (
          <div className="overflow-x-auto"><table className="w-full text-[0.88rem]">
            <thead><tr className="text-muted">{['Date', 'Batch', 'Dead', 'Feed (kg)', 'Water (L)', 'Temp °C', 'Humidity %'].map((h, i) => <th key={h} className={`px-4 py-2 font-medium whitespace-nowrap ${i > 1 ? 'text-end' : 'text-start'}`}>{h}</th>)}</tr></thead>
            <tbody>{records.map((r) => <tr key={r.id} className="border-t border-line"><td className="px-4 py-2 whitespace-nowrap">{fmtDate(r.date)}</td><td className="px-4">{nameOf(db, 'flocks', r.flockId, 'batchId')}</td>{[r.dead, r.feedKg, r.water, r.temp, r.humidity].map((v, i) => <td key={i} className="tnum px-4 text-end">{num(v, 1)}</td>)}</tr>)}</tbody>
          </table></div>
        ) : <EmptyState title="No daily records yet" />}
      </Card>
    </div>
  );
}
