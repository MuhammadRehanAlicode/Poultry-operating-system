import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, PageHeader, StatCard, StatGrid } from '../../components/common/ui.jsx';
import { Resource } from '../../features/Resource.jsx';
import { nameOf } from '../../features/options.js';
import { useNavigate } from '../../lib/router.jsx';
import * as C from '../../services/calculations.js';
import { fmtDate } from '../../utils/date.js';
import { num, pct, sum } from '../../utils/format.js';
import { LuPlus } from 'react-icons/lu';
import { flockDefaults, flockFields, flockRule, prepareFlock, scheduleVaccines, removeFlockExtras } from './flockForm.js';

export function Flocks() {
  const { db, farmId, level } = useApp();
  const { flocks } = useScope();
  const navigate = useNavigate();
  const active = flocks.filter((f) => f.status === 'Active');
  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Flock Management" description="Every batch from placement to closure." crumbs={[['Flock Management']]}
        actions={level('flocks') >= 2 && <Button variant="primary" icon={LuPlus} onClick={() => navigate('/flocks?new=flocks')}>Create flock</Button>} />
      <StatGrid>
        <StatCard label="Active Flocks" value={active.length} />
        <StatCard label="Live Birds" value={num(sum(active, (f) => C.liveBirds(db, f)))} />
        <StatCard label="Closed flocks" value={flocks.length - active.length} />
        <StatCard label="Average mortality (active)" value={pct(active.length ? sum(active, (f) => C.flockMetrics(db, f).mortalityPct) / active.length : NaN, 2)} tone="warning" />
      </StatGrid>
      <Resource module="flocks" collection="flocks" singular="flock" rows={flocks} wide fields={flockFields(db)} rule={flockRule(db)} defaults={flockDefaults(db, farmId)}
        prepare={prepareFlock} afterSave={scheduleVaccines} afterDelete={removeFlockExtras} label={(r) => r.batchId} addLabel="Create flock"
        detail={(r) => navigate(`/flocks/${r.id}`)} onRowClick={(r) => navigate(`/flocks/${r.id}`)}
        filters={[{ label: 'Type', get: (r) => r.type }, { label: 'Status', get: (r) => r.status }, { label: 'Farm', get: (r) => nameOf(db, 'farms', r.farmId) }]}
        columns={[
          { header: 'Batch ID', value: (r) => r.batchId, render: (r) => <span className="font-semibold text-primary">{r.batchId}</span> },
          { header: 'Flock name', key: 'name' },
          { header: 'Type', key: 'type' },
          { header: 'Farm / shed', value: (r) => `${nameOf(db, 'farms', r.farmId, 'code')} · ${nameOf(db, 'sheds', r.shedId, 'code')}` },
          { header: 'Breed', key: 'breed' },
          { header: 'Placed', value: (r) => r.placementDate, render: (r) => fmtDate(r.placementDate) },
          { header: 'Age (d)', align: 'right', value: (r) => C.flockAge(r) },
          { header: 'Live birds', align: 'right', value: (r) => C.liveBirds(db, r), render: (r) => num(C.liveBirds(db, r)) },
          { header: 'Mortality', align: 'right', value: (r) => C.flockMetrics(db, r).mortalityPct, render: (r) => pct(C.flockMetrics(db, r).mortalityPct, 2) },
          { header: 'Status', value: (r) => r.status, render: (r) => <Badge>{r.status}</Badge> },
        ]} />
    </div>
  );
}
