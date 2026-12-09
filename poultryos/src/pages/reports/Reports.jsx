import { useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Card, PageHeader, cx } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { useSearchParams } from '../../lib/router.jsx';
import { fmtDate } from '../../utils/date.js';
import { REPORTS } from './definitions.jsx';

const GROUPS = [...new Set(REPORTS.map((r) => r.group))];

export function Reports() {
  const { db, farmId, range, setPrefs } = useApp();
  const { farms, flocks } = useScope();
  const [params, setParams] = useSearchParams();
  const [shedId, setShed] = useState('');
  const [batch, setBatch] = useState('');
  const report = REPORTS.find((r) => r.key === params.get('report')) || REPORTS[0];

  const farmIds = new Set(farms.map((f) => f.id));
  const shedOptions = db.sheds.filter((s) => farmIds.has(s.farmId));
  const shed = shedOptions.some((s) => s.id === shedId) ? shedId : '';
  const batchOptions = flocks.filter((f) => (!shed || f.shedId === shed) && (!report.types || report.types.includes(f.type)));
  const selected = report.scope === 'batch' && batchOptions.some((f) => f.id === batch) ? batch : '';
  const result = report.build({
    db, range, farms, farmId, allFarms: farmId === 'all', batch: selected,
    sheds: shedOptions.filter((s) => !shed || s.id === shed),
    flocks: batchOptions.filter((f) => !selected || f.id === selected),
  });
  const withShed = report.scope === 'shed' || report.scope === 'batch';

  const select = (label, value, onChange, options, all) => (
    <label className="min-w-40 flex-1 sm:max-w-60">
      <span className="mb-1 block text-[0.8rem] text-muted">{label}</span>
      <select className="input h-9!" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value={all[0]}>{all[1]}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Reports & Analytics" description="Choose a report, filter it, then export to CSV or print." crumbs={[['Reports & Analytics']]} />
      <div className="grid gap-4 xl:grid-cols-[15rem_minmax(0,1fr)]">
        <nav className="no-print hidden self-start rounded-[14px] border border-line bg-surface p-2 shadow-card xl:block" aria-label="Reports">
          {GROUPS.map((g) => (
            <div key={g} className="mb-2">
              <p className="px-2.5 py-1 text-[0.7rem] font-semibold tracking-wider text-muted uppercase">{g}</p>
              {REPORTS.filter((r) => r.group === g).map((r) => (
                <button key={r.key} type="button" aria-current={r.key === report.key ? 'page' : undefined} onClick={() => setParams({ report: r.key })} className={cx('block w-full rounded-lg px-2.5 py-1.5 text-start', r.key === report.key ? 'bg-primary-soft font-semibold text-primary' : 'hover:bg-canvas')}>{r.title}</button>
              ))}
            </div>
          ))}
        </nav>
        <div className="min-w-0 space-y-4">
          <div className="no-print flex flex-wrap items-end gap-3 rounded-[14px] border border-line bg-surface p-3 shadow-card">
            <label className="w-full xl:hidden">
              <span className="mb-1 block text-[0.8rem] text-muted">Report</span>
              <select className="input h-9!" value={report.key} onChange={(e) => setParams({ report: e.target.value })}>
                {GROUPS.map((g) => <optgroup key={g} label={g}>{REPORTS.filter((r) => r.group === g).map((r) => <option key={r.key} value={r.key}>{r.title}</option>)}</optgroup>)}
              </select>
            </label>
            {report.scope !== 'none' && select('Farm', farmId, (v) => setPrefs({ farmId: v }), db.farms.map((f) => [f.id, f.name]), ['all', 'All farms'])}
            {withShed && select('Shed', shed, setShed, shedOptions.map((s) => [s.id, `${s.code} · ${s.name}`]), ['', 'All sheds'])}
            {report.scope === 'batch' && select('Batch', selected, setBatch, batchOptions.map((f) => [f.id, `${f.batchId}${f.status === 'Closed' ? ' (closed)' : ''}`]), ['', 'All batches'])}
            <p className="pb-2 text-[0.82rem] text-muted">{report.dated ? `${fmtDate(range.from)} – ${fmtDate(range.to)} (change in the top bar)` : 'Not date-filtered'}</p>
          </div>
          <div>
            <h2 className="text-[1.2rem] font-semibold" data-testid="report-title">{report.title}</h2>
            {report.note && <p className="text-[0.85rem] text-muted">{report.note}</p>}
            {result.summary && <p className="mt-1 font-semibold">{result.summary}</p>}
          </div>
          {result.chart && <Card title={result.chartTitle}>{result.chart}</Card>}
          {result.custom || <DataTable key={report.key} exportName={`report-${report.key}`} title={`${report.title}${report.dated ? ` · ${fmtDate(range.from)} to ${fmtDate(range.to)}` : ''}`} rows={result.rows} columns={result.columns} pageSize={12} />}
        </div>
      </div>
    </div>
  );
}
