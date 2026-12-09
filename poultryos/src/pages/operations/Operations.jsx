import { useState } from 'react';
import { LuPencil, LuTrash2, LuEye } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, Card, Details, IconButton, Overlay, PageHeader } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { FormError } from '../../components/forms/Form.jsx';
import { useDelete, useAutoOpen } from '../../features/Resource.jsx';
import { nameOf } from '../../features/options.js';
import { useSearchParams } from '../../lib/router.jsx';
import * as C from '../../services/calculations.js';
import { fmtDate } from '../../utils/date.js';
import { num, pct } from '../../utils/format.js';
import { useDailyForm, DailyModal } from './DailyEntry.jsx';

export function useDailyTable(records) {
  const { db, level } = useApp();
  const [edit, setEdit] = useState(null);
  const [view, setView] = useState(null);
  const remove = useDelete();
  const flocks = C.lookup(db, 'flocks');
  const ids = new Set(records.map((r) => r.id));
  const rows = [...new Set(records.map((r) => r.flockId))].flatMap((id) => (flocks[id] ? C.dailyRows(db, flocks[id]) : [])).filter((r) => ids.has(r.id))
    .sort((a, b) => b.date.localeCompare(a.date) || a.flockId.localeCompare(b.flockId));
  const columns = [
    { header: 'Date', value: (r) => r.date, render: (r) => <span className="whitespace-nowrap">{fmtDate(r.date)}</span> },
    { header: 'Batch', value: (r) => flocks[r.flockId].batchId, render: (r) => <b>{flocks[r.flockId].batchId}</b> },
    { header: 'Shed', value: (r) => nameOf(db, 'sheds', r.shedId, 'code') },
    { header: 'Age (d)', align: 'right', value: (r) => r.age },
    { header: 'Opening', align: 'right', value: (r) => r.opening, render: (r) => num(r.opening) },
    { header: 'Dead', align: 'right', value: (r) => r.dead },
    { header: 'Culled', align: 'right', value: (r) => r.culled },
    { header: 'Closing', align: 'right', value: (r) => r.closing, render: (r) => num(r.closing) },
    { header: 'Mortality %', align: 'right', value: (r) => r.mortalityPct, render: (r) => (r.mortalityPct > db.settings.mortalityThreshold ? <Badge tone="red">{pct(r.mortalityPct, 2)}</Badge> : pct(r.mortalityPct, 2)) },
    { header: 'Feed (kg)', align: 'right', value: (r) => r.feedKg, render: (r) => num(r.feedKg) },
    { header: 'g / bird', align: 'right', value: (r) => r.feedPerBird, render: (r) => num(r.feedPerBird, 1) },
    { header: 'Weight (g)', align: 'right', value: (r) => r.avgWeight || '', render: (r) => (r.avgWeight ? num(r.avgWeight) : '—') },
  ];
  const manage = level('operations') >= 2;
  const table = (
    <>
      <DataTable columns={columns} rows={rows} exportName="daily-records" filters={[{ label: 'Batch', get: (r) => flocks[r.flockId].batchId }]}
        actions={(r) => (
          <>
            <IconButton icon={LuEye} label="View" onClick={() => setView(r)} />
            {manage && <IconButton icon={LuPencil} label="Edit" onClick={() => setEdit(db.dailyRecords.find((x) => x.id === r.id))} />}
            {manage && <IconButton icon={LuTrash2} label="Delete" tone="danger" onClick={() => {
              const without = C.populationTimeline(db, flocks[r.flockId], r.id);
              if (C.lowestPopulation(without) < 0) return;
              remove('dailyRecords', r, `daily record ${flocks[r.flockId].batchId} ${fmtDate(r.date)}`);
            }} />}
          </>
        )} />
      {edit && <DailyModal record={edit} onClose={() => setEdit(null)} />}
      {view && (
        <Overlay side title={`${flocks[view.flockId].batchId} · ${fmtDate(view.date)}`} onClose={() => setView(null)}>
          <Details items={[
            ['Farm', nameOf(db, 'farms', view.farmId)], ['Shed', nameOf(db, 'sheds', view.shedId, 'code')], ['Age', `${view.age} days`], ['Opening birds', num(view.opening)], ['Dead birds', view.dead], ['Culled birds', view.culled],
            ['Transferred in', view.transferIn || 0], ['Transferred out', view.transferOut || 0], ['Closing birds', num(view.closing)], ['Mortality %', pct(view.mortalityPct, 3)], ['Cumulative mortality', `${num(view.cumDead)} (${pct(view.cumMortalityPct, 2)})`],
            ['Feed product', nameOf(db, 'items', view.feedItemId)], ['Feed consumed', `${num(view.feedKg)} kg`], ['Feed per bird', `${num(view.feedPerBird, 1)} g`], ['Water', `${num(view.water)} L`], ['Temperature', `${view.temp} °C`], ['Humidity', `${view.humidity}%`],
            ['Average body weight', view.avgWeight ? `${num(view.avgWeight)} g` : ''], ['Notes', view.notes],
          ]} />
        </Overlay>
      )}
    </>
  );
  return { table };
}

function EntryCard({ flockId }) {
  const { form, submit, panel } = useDailyForm({ flockId });
  return (
    <Card title="Daily farm entry" subtitle="Figures on the right update as you type.">
      <div className="grid gap-5 xl:grid-cols-[1fr_20rem]">
        <form onSubmit={submit} noValidate data-testid="daily-form" className="min-w-0">
          <FormError errors={form.errors} />
          {form.grid}
          <div className="mt-4 flex justify-end"><Button type="submit" variant="primary">Save daily record</Button></div>
        </form>
        <aside className="order-first xl:order-none"><div className="xl:sticky xl:top-20"><h3 className="mb-2 font-semibold">Calculated</h3>{panel}</div></aside>
      </div>
    </Card>
  );
}

export function Operations() {
  const { db, level } = useApp();
  const { scope, flocks } = useScope();
  const [params] = useSearchParams();
  const [flockId, setFlockId] = useState(params.get('flock') || '');
  const [modal, setModal] = useState(false);
  const { table } = useDailyTable(scope(db.dailyRecords));
  useAutoOpen('daily', () => level('operations') >= 2 && setModal(true));
  const active = flocks.filter((f) => f.status === 'Active');
  const pending = active.filter((f) => !C.flockMetrics(db, f).today);

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Daily Operations" description="Record mortality, feed, water, environment and weights for each batch." crumbs={[['Daily Operations']]} />
      {level('operations') >= 2 && (
        <>
          {pending.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-warning bg-warning-soft px-4 py-2.5">
              <span className="font-medium text-warning-ink">Pending today:</span>
              {pending.map((f) => <Button key={f.id} size="sm" onClick={() => setFlockId(f.id)}>{f.batchId}</Button>)}
            </div>
          ) : <p className="rounded-[12px] border border-line bg-success-soft px-4 py-2.5 text-success-ink">Today's entries are complete for all active batches.</p>}
          <EntryCard key={flockId} flockId={flockId} />
        </>
      )}
      <h2 className="pt-1 text-[1.1rem] font-semibold">Daily entry history</h2>
      {table}
      {modal && <DailyModal flockId={flockId} onClose={() => setModal(false)} />}
    </div>
  );
}
