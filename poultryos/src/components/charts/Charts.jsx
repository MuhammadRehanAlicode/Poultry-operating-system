// Small responsive SVG charts (line/area, grouped bar, donut) with hover tooltips.
import { useEffect, useRef, useState } from 'react';
import { CHART_COLORS } from '../../constants/index.js';
import { compact, num } from '../../utils/format.js';
import { EmptyState, cx } from '../common/ui.jsx';

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function scale(values, zero) {
  const finite = values.filter(Number.isFinite);
  let max = Math.max(0, ...finite);
  let min = zero ? Math.min(0, ...finite) : Math.min(...finite);
  if (!zero) {
    const pad = (max - min) * 0.2 || max * 0.05 || 1;
    min = Math.max(0, min - pad);
    max += pad;
  }
  if (max === min) max = min + 1;
  const rough = (max - min) / 4;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= rough);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return { lo, hi, ticks };
}

export const Legend = ({ series }) => (
  <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-muted">
    {series.map((s) => (
      <li key={s.name} className="flex items-center gap-1.5">
        <span className="inline-block h-[3px] w-4 rounded" style={{ background: s.dashed ? `repeating-linear-gradient(90deg, ${s.color} 0 4px, transparent 4px 7px)` : s.color }} />
        {s.name}
      </li>
    ))}
  </ul>
);

function Frame({ labels, series, height, format, zero, children, band, label }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const list = series.map((s, i) => ({ color: CHART_COLORS[i % CHART_COLORS.length], ...s }));
  const has = labels.length && list.some((s) => s.data.some((v) => Number.isFinite(v) && v !== 0));
  const M = { l: 46, r: 8, t: 8, b: 24 };
  const w = Math.max(0, width - M.l - M.r);
  const h = height - M.t - M.b;
  const { lo, hi, ticks } = scale(list.flatMap((s) => s.data), zero);
  const y = (v) => M.t + h - ((v - lo) / (hi - lo)) * h;
  const step = band ? w / Math.max(1, labels.length) : w / Math.max(1, labels.length - 1);
  const x = (i) => M.l + (band ? step * i + step / 2 : labels.length === 1 ? w / 2 : step * i);
  const every = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(w / 62))));
  const move = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left - M.l;
    const i = band ? Math.floor(px / step) : Math.round(px / step);
    setHover(Math.max(0, Math.min(labels.length - 1, i)));
  };
  return (
    <div dir="ltr">
      {list.length > 1 && <Legend series={list} />}
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden" style={{ height }}>
        {!has ? <EmptyState title="No data for this selection" message="Try a wider date range or another farm." /> : width > 0 && (
          <>
            <svg width={width} height={height} role="img" aria-label={label || list.map((s) => s.name).join(', ')} onPointerMove={move} onPointerLeave={() => setHover(null)} className="block touch-pan-y">
              {ticks.map((v) => (
                <g key={v}>
                  <line x1={M.l} x2={width - M.r} y1={y(v)} y2={y(v)} stroke="#EDF1EE" />
                  <text x={M.l - 8} y={y(v) + 3.5} textAnchor="end" fontSize="11" fill="#78857E">{compact(v)}</text>
                </g>
              ))}
              {labels.map((l, i) => (i % every === 0 ? <text key={`${l}-${i}`} x={x(i)} y={height - 6} textAnchor={!band && i === 0 ? 'start' : !band && i === labels.length - 1 ? 'end' : 'middle'} fontSize="11" fill="#78857E">{l}</text> : null))}
              {children({ list, x, y, step, h, M, lo, hover })}
            </svg>
            {hover !== null && (
              <div className="pointer-events-none absolute top-1 z-10 min-w-32 rounded-[10px] border border-line bg-surface px-2.5 py-2 text-[0.8rem] shadow-pop" style={x(hover) > width / 2 ? { right: width - x(hover) + 10 } : { left: x(hover) + 10 }}>
                <p className="mb-1 font-semibold">{labels[hover]}</p>
                {list.map((s) => (
                  <p key={s.name} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-1.5 text-muted"><span className="size-2 rounded-sm" style={{ background: s.color }} />{s.name}</span>
                    <span className="tnum font-medium">{Number.isFinite(s.data[hover]) ? (format || ((v) => num(v, 2)))(s.data[hover]) : '—'}</span>
                  </p>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function LineChart({ labels, series, height = 220, format, area, zero = true, label }) {
  return (
    <Frame labels={labels} series={series} height={height} format={format} zero={zero} label={label}>
      {({ list, x, y, h, M, hover }) => (
        <>
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={M.t + h} stroke="#B9C6BE" strokeDasharray="3 3" />}
          {list.map((s) => {
            const pts = s.data.map((v, i) => (Number.isFinite(v) ? [x(i), y(v)] : null)).filter(Boolean);
            if (!pts.length) return null;
            const d = pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a},${b}`).join('');
            return (
              <g key={s.name}>
                {area && list.length === 1 && <path d={`${d}L${pts[pts.length - 1][0]},${M.t + h}L${pts[0][0]},${M.t + h}Z`} fill={s.color} opacity="0.09" />}
                <path d={d} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 4' : undefined} />
                {pts.length < 12 && pts.map(([a, b]) => <circle key={`${a}`} cx={a} cy={b} r="3.5" fill={s.color} stroke="#fff" strokeWidth="1.5" />)}
                {hover !== null && Number.isFinite(s.data[hover]) && <circle cx={x(hover)} cy={y(s.data[hover])} r="4.5" fill={s.color} stroke="#fff" strokeWidth="2" />}
              </g>
            );
          })}
        </>
      )}
    </Frame>
  );
}

export function BarChart({ labels, series, height = 220, format, label }) {
  return (
    <Frame labels={labels} series={series} height={height} format={format} zero band label={label}>
      {({ list, x, y, step, hover }) => {
        const group = Math.min(step * 0.7, list.length * 30);
        const bw = Math.max(1, group / list.length - 2);
        return list.map((s, j) => s.data.map((v, i) => {
          if (!Number.isFinite(v) || v === 0) return null;
          const left = x(i) - group / 2 + j * (bw + 2);
          const top = Math.min(y(v), y(0));
          const hh = Math.max(1, Math.abs(y(v) - y(0)));
          const r = Math.min(4, bw / 2, hh);
          const path = v >= 0
            ? `M${left},${top + hh}V${top + r}Q${left},${top} ${left + r},${top}H${left + bw - r}Q${left + bw},${top} ${left + bw},${top + r}V${top + hh}Z`
            : `M${left},${top}V${top + hh}H${left + bw}V${top}Z`;
          return <path key={`${s.name}-${i}`} d={path} fill={s.color} opacity={hover === null || hover === i ? 1 : 0.55} />;
        }));
      }}
    </Frame>
  );
}

export function DonutChart({ data, format = num, centerLabel = 'Total' }) {
  const [hover, setHover] = useState(null);
  const total = data.reduce((t, d) => t + Math.max(0, d.value), 0);
  if (!total) return <EmptyState title="No data for this selection" />;
  const R = 70;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <svg viewBox="0 0 180 180" className="size-40 shrink-0 -rotate-90" role="img" aria-label="Distribution">
        {data.map((d, i) => {
          const len = (Math.max(0, d.value) / total) * C;
          const el = <circle key={d.name} cx="90" cy="90" r={R} fill="none" stroke={d.color || CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={hover === i ? 28 : 24} strokeDasharray={`${Math.max(0, len - 2)} ${C - len + 2}`} strokeDashoffset={-offset} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />;
          offset += len;
          return el;
        })}
        <g transform="rotate(90 90 90)">
          <text x="90" y="86" textAnchor="middle" fontSize="18" fontWeight="700" fill="#202B27">{compact(hover === null ? total : data[hover].value)}</text>
          <text x="90" y="104" textAnchor="middle" fontSize="11" fill="#78857E">{hover === null ? centerLabel : data[hover].name.slice(0, 18)}</text>
        </g>
      </svg>
      <ul className="w-full min-w-0 flex-1 text-[0.86rem]">
        {data.map((d, i) => (
          <li key={d.name} className={cx('flex items-center gap-2 rounded px-1.5 py-1', hover === i && 'bg-canvas')} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: d.color || CHART_COLORS[i % CHART_COLORS.length] }} />
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            <span className="tnum font-medium">{format(d.value)}</span>
            <span className="tnum w-12 text-end text-muted">{((d.value / total) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Buckets dated values by day, or by week / month for long ranges. */
export function timeBuckets(range) {
  const start = new Date(`${range.from}T00:00:00`);
  const end = new Date(`${range.to}T00:00:00`);
  const days = Math.round((end - start) / 86400000) + 1;
  const unit = days > 120 ? 'month' : days > 45 ? 'week' : 'day';
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const short = (d) => d.toLocaleDateString('en-GB', unit === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
  const keys = [];
  const keyOf = {};
  for (let d = new Date(start), i = 0; d <= end; d.setDate(d.getDate() + 1), i += 1) {
    const k = unit === 'month' ? iso(d).slice(0, 7) : unit === 'week' ? Math.floor(i / 7) : iso(d);
    if (!keys.some((x) => x.key === k)) keys.push({ key: k, label: short(d) });
    keyOf[iso(d)] = keys.length - 1;
  }
  return {
    unit,
    labels: keys.map((k) => k.label),
    sum(list, value, date = (x) => x.date) {
      const out = keys.map(() => 0);
      list.forEach((x) => {
        const i = keyOf[date(x)];
        if (i !== undefined) out[i] += value(x) || 0;
      });
      return out;
    },
  };
}
