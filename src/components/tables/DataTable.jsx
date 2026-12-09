import { useMemo, useRef, useState } from 'react';
import { LuSearch, LuDownload, LuPrinter, LuChevronUp, LuChevronDown, LuChevronsUpDown, LuChevronLeft, LuChevronRight } from 'react-icons/lu';
import { Button, IconButton, EmptyState, cx } from '../common/ui.jsx';
import { toCSV, download, printElement } from '../../utils/export.js';
import { useApp } from '../../context/AppContext.jsx';
import { today } from '../../utils/date.js';

const raw = (col, row) => (col.value ? col.value(row) : row[col.key]);
const text = (col, row) => {
  const v = col.csv ? col.csv(row) : raw(col, row);
  return typeof v === 'number' ? Math.round(v * 100) / 100 : v ?? '';
};

/** Searchable, filterable, sortable, paginated table with CSV export and print. */
export function DataTable({ columns, rows, actions, onRowClick, filters = [], toolbar, exportName = 'poultryos', title, initialSort, pageSize = 10, empty, searchPlaceholder, caption }) {
  const { t, db } = useApp();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(initialSort || null);
  const [page, setPage] = useState(0);
  const [active, setActive] = useState({});
  const printRef = useRef(null);
  const cols = columns.filter(Boolean);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = rows.filter((r) => (!q || cols.some((c) => String(text(c, r)).toLowerCase().includes(q) || String(raw(c, r) ?? '').toLowerCase().includes(q)))
      && filters.every((f) => !active[f.label] || String(f.get(r)) === active[f.label]));
    if (sort) {
      const col = cols.find((c) => c.header === sort.key);
      if (col) {
        out = [...out].sort((a, b) => {
          const x = raw(col, a) ?? '';
          const y = raw(col, b) ?? '';
          const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
          return sort.dir === 'asc' ? d : -d;
        });
      }
    }
    return out;
  }, [rows, query, sort, active, cols, filters]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages - 1);
  const shown = filtered.slice(current * pageSize, current * pageSize + pageSize);

  const exportCSV = () => download(`${exportName}-${today()}.csv`, toCSV(cols.map((c) => c.header), filtered.map((r) => cols.map((c) => text(c, r)))));
  const print = () => printElement(printRef.current);
  const toggleSort = (key) => setSort((s) => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null));
  const render = (c, r) => (c.render ? c.render(r) : raw(c, r) ?? '—');

  return (
    <div className="min-w-0 rounded-[14px] border border-line bg-surface shadow-card">
      <div className="no-print flex flex-wrap items-center gap-2 border-b border-line p-3">
        <label className="relative min-w-40 flex-1 sm:max-w-xs">
          <LuSearch className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input className="input h-9! ps-9!" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} placeholder={searchPlaceholder || `${t('Search')}…`} aria-label="Search table" />
        </label>
        {filters.map((f) => {
          const options = f.options || [...new Set(rows.map((r) => String(f.get(r))))].filter(Boolean).sort();
          return (
            <select key={f.label} className="input h-9! w-auto! max-w-48" value={active[f.label] || ''} onChange={(e) => { setActive((a) => ({ ...a, [f.label]: e.target.value })); setPage(0); }} aria-label={f.label}>
              <option value="">{f.label}: All</option>
              {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          );
        })}
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {toolbar}
          <Button size="sm" icon={LuDownload} onClick={exportCSV} disabled={!filtered.length}>{t('Export CSV')}</Button>
          <Button size="sm" icon={LuPrinter} onClick={print} disabled={!filtered.length}>{t('Print')}</Button>
        </div>
      </div>
      {caption && <p className="border-b border-line px-4 py-2 text-[0.82rem] text-muted">{caption}</p>}

      {!filtered.length ? (
        empty && !rows.length ? empty : <EmptyState title={rows.length ? 'No matching records' : 'No records yet'} message={rows.length ? 'Try a different search term or filter.' : 'Records you add, or that fall in the selected farm and date range, appear here.'} />
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-[0.9rem]">
              <thead>
                <tr className="bg-[#F8FAF8] text-[0.8rem] text-muted">
                  {cols.map((c) => (
                    <th key={c.header} className={cx('border-b border-line px-3.5 py-2.5 font-medium whitespace-nowrap', c.align === 'right' ? 'text-end' : 'text-start')} aria-sort={sort?.key === c.header ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className={cx('inline-flex items-center gap-1 hover:text-ink', c.align === 'right' && 'flex-row-reverse')} onClick={() => toggleSort(c.header)}>
                        {c.header}
                        {sort?.key === c.header ? (sort.dir === 'asc' ? <LuChevronUp className="size-3.5" /> : <LuChevronDown className="size-3.5" />) : <LuChevronsUpDown className="size-3 opacity-40" />}
                      </button>
                    </th>
                  ))}
                  {actions && <th className="border-b border-line px-3.5 py-2.5 text-end font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className={cx('border-b border-line last:border-0 hover:bg-[#FAFCFA]', onRowClick && 'cursor-pointer')} onClick={onRowClick ? () => onRowClick(r) : undefined}>
                    {cols.map((c) => <td key={c.header} className={cx('px-3.5 py-2.5 align-middle', c.align === 'right' && 'tnum text-end whitespace-nowrap')}>{render(c, r)}</td>)}
                    {actions && <td className="px-2 py-1.5" onClick={(e) => e.stopPropagation()}><div className="flex justify-end gap-0.5">{actions(r)}</div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-line md:hidden">
            {shown.map((r) => (
              <li key={r.id} className="p-3.5" onClick={onRowClick ? () => onRowClick(r) : undefined}>
                <div className="font-semibold">{render(cols[0], r)}</div>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {cols.slice(1).map((c) => (
                    <div key={c.header} className="min-w-0">
                      <dt className="text-[0.75rem] text-muted">{c.header}</dt>
                      <dd className="tnum break-words">{render(c, r)}</dd>
                    </div>
                  ))}
                </dl>
                {actions && <div className="mt-2 flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>{actions(r)}</div>}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-line px-3.5 py-2 text-[0.82rem] text-muted">
        <span>{filtered.length ? `${current * pageSize + 1}–${current * pageSize + shown.length} of ${filtered.length}` : '0 records'}</span>
        <div className="flex items-center gap-1">
          <IconButton icon={LuChevronLeft} label="Previous page" disabled={current === 0} className="disabled:opacity-30 rtl:rotate-180" onClick={() => setPage(current - 1)} />
          <span>Page {current + 1} of {pages}</span>
          <IconButton icon={LuChevronRight} label="Next page" disabled={current >= pages - 1} className="disabled:opacity-30 rtl:rotate-180" onClick={() => setPage(current + 1)} />
        </div>
      </div>

      {/* Print copy holds every filtered row, not just the visible page. */}
      <div className="hidden">
        <div ref={printRef}>
          <h1 style={{ fontSize: 18, fontWeight: 700 }}>{db.company.name}</h1>
          <p style={{ marginBottom: 10 }}>{title || exportName.replace(/-/g, ' ')} · {filtered.length} records · Printed {today()} · DEMO DATA</p>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
            <thead><tr>{cols.map((c) => <th key={c.header} style={{ border: '1px solid #ccc', padding: 4, textAlign: c.align === 'right' ? 'right' : 'left' }}>{c.header}</th>)}</tr></thead>
            <tbody>{filtered.slice(0, 1000).map((r) => <tr key={r.id}>{cols.map((c) => <td key={c.header} style={{ border: '1px solid #ccc', padding: 4, textAlign: c.align === 'right' ? 'right' : 'left' }}>{String(text(c, r))}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
