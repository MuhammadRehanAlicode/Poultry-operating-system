let currency = { symbol: 'Rs', decimals: 0 };
export const setCurrency = (c) => { currency = { ...currency, ...c }; };
export const currencySymbol = () => currency.symbol;

export const num = (v, d = 0) => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const fixed = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');
export const pct = (v, d = 1) => (Number.isFinite(v) ? `${v.toFixed(d)}%` : '—');

export const money = (v) => {
  const n = Number(v || 0);
  const body = Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: currency.decimals, minimumFractionDigits: currency.decimals });
  return `${n < 0 ? '-' : ''}${currency.symbol} ${body}`;
};
export const compact = (v) => {
  const n = Number(v || 0);
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
  return num(n, a < 10 ? 1 : 0);
};
export const moneyShort = (v) => `${v < 0 ? '-' : ''}${currency.symbol} ${compact(Math.abs(v || 0))}`;

export const sum = (list, fn = (x) => x) => list.reduce((t, x) => t + (Number(fn(x)) || 0), 0);
export const groupBy = (list, fn) => list.reduce((m, x) => {
  const k = fn(x);
  (m[k] ||= []).push(x);
  return m;
}, {});
export const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
export const round = (v, d = 2) => Math.round((v + Number.EPSILON) * 10 ** d) / 10 ** d;
export const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const nextCode = (list, field, prefix, width = 4) => {
  const max = list.reduce((m, x) => {
    const n = Number(String(x[field] || '').match(/(\d+)$/)?.[1] || 0);
    return String(x[field] || '').startsWith(prefix) ? Math.max(m, n) : m;
  }, 0);
  return `${prefix}${String(max + 1).padStart(width, '0')}`;
};
