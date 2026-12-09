// Egg collection records, shared by Layer and Breeder modules.
import { useApp } from '../context/AppContext.jsx';
import { useScope } from '../hooks/useScope.js';
import { Resource } from './Resource.jsx';
import { flockOptions, nameOf } from './options.js';
import { col, dateCol, numCol, strongCol } from './columns.jsx';
import * as C from '../services/calculations.js';
import { today, fmtDate } from '../utils/date.js';
import { num, pct } from '../utils/format.js';

const count = (name, label) => ({ name, label, type: 'number', integer: true, required: false });

export function EggCollections({ type, module }) {
  const { db } = useApp();
  const { scope, flocks } = useScope();
  const layer = type === 'Layer';
  const ids = new Set(flocks.filter((f) => f.type === type).map((f) => f.id));
  const rows = scope(db.eggCollections).filter((e) => ids.has(e.flockId)).sort((a, b) => b.date.localeCompare(a.date));
  const flockMap = C.lookup(db, 'flocks');
  const hens = (e) => Math.max(0, C.birdsAt(db, flockMap[e.flockId], e.date) - (flockMap[e.flockId].males || 0));

  const fields = [
    { name: 'date', label: 'Collection date', type: 'date', maxDate: today() },
    { name: 'flockId', label: `${type} batch`, type: 'select', options: flockOptions(db, (f) => f.type === type && f.status === 'Active') },
    { heading: layer ? 'Saleable eggs by grade' : 'Hatching egg grading' },
    ...(layer ? [count('small', 'Small eggs'), count('medium', 'Medium eggs'), count('large', 'Large eggs'), count('xl', 'Extra-large eggs')]
      : [count('hatching', 'Hatching eggs'), count('table', 'Table (non-hatching) eggs')]),
    { heading: 'Losses' },
    count('cracked', 'Cracked eggs'), count('damaged', 'Damaged eggs'), count('rejected', 'Rejected eggs'),
    { name: 'avgWeight', label: 'Average egg weight (g)', type: 'number', required: false, max: 100 },
  ];
  const rule = (v, record) => {
    const f = flockMap[v.flockId];
    if (v.date > today() || v.date < f.placementDate) return { date: 'Date must be between flock placement and today' };
    if (db.eggCollections.some((e) => e.id !== record?.id && e.flockId === v.flockId && e.date === v.date)) return { date: 'A collection is already recorded for this batch and date' };
    const total = C.totalEggs(v);
    if (!total) return { _form: 'Enter at least one egg count' };
    const birds = Math.max(0, C.birdsAt(db, f, v.date) - (f.males || 0));
    if (total > birds * 1.05) return { _form: `${num(total)} eggs exceeds what ${num(birds)} hens can lay in a day` };
    const candidate = { ...v, id: record?.id || 'new', farmId: f.farmId };
    const problem = C.stockProblem(db, { eggCollections: [...db.eggCollections.filter((e) => e.id !== record?.id), candidate] });
    return problem ? { _form: problem } : {};
  };

  return (
    <Resource module={module} collection="eggCollections" singular="egg collection" rows={rows} wide fields={fields} rule={rule} addLabel="Record collection"
      defaults={() => ({ date: today(), flockId: '', small: 0, medium: 0, large: 0, xl: 0, hatching: 0, table: 0, cracked: 0, damaged: 0, rejected: 0, avgWeight: '' })}
      prepare={(v) => ({ ...v, farmId: flockMap[v.flockId].farmId })}
      deleteRule={(r) => C.stockProblem(db, { eggCollections: db.eggCollections.filter((e) => e.id !== r.id) })}
      label={(r) => (r.flockId ? `${flockMap[r.flockId]?.batchId} ${fmtDate(r.date)}` : 'egg collection')}
      preview={(v) => (
        <p className="mt-4 rounded-[10px] bg-canvas p-3 font-medium">Total {num(C.totalEggs(toNumbers(v)))} eggs · Saleable {num(C.saleableEggs(toNumbers(v)))} · {pct(C.totalEggs(toNumbers(v)) ? (C.saleableEggs(toNumbers(v)) / C.totalEggs(toNumbers(v))) * 100 : NaN)} saleable</p>
      )}
      filters={[{ label: 'Batch', get: (r) => nameOf(db, 'flocks', r.flockId, 'batchId') }]}
      columns={[
        dateCol(),
        strongCol('Batch', (r) => nameOf(db, 'flocks', r.flockId, 'batchId')),
        ...(layer ? [numCol('Small', (r) => r.small), numCol('Medium', (r) => r.medium), numCol('Large', (r) => r.large), numCol('XL', (r) => r.xl)] : [numCol('Hatching', (r) => r.hatching), numCol('Table', (r) => r.table)]),
        numCol('Cracked', (r) => r.cracked), numCol('Damaged', (r) => r.damaged), numCol('Rejected', (r) => r.rejected),
        numCol('Total', C.totalEggs), numCol('Saleable', C.saleableEggs),
        col('Hen-day %', (r) => (hens(r) ? Math.round((C.totalEggs(r) / hens(r)) * 1000) / 10 : '')),
        numCol('Avg weight (g)', (r) => r.avgWeight || NaN, 1),
      ]} />
  );
}

function toNumbers(v) {
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x) || 0]));
}
