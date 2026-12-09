// Date helpers. All stored dates are local "yyyy-MM-dd" strings.
const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = (s) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const today = () => toISO(new Date());
export const addDays = (s, n) => {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const diffDays = (a, b) => Math.round((parseISO(a) - parseISO(b)) / 86400000);
export const monthKey = (s) => s.slice(0, 7);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (s) => {
  if (!s) return '—';
  const d = parseISO(s);
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export const fmtShort = (s) => {
  const d = parseISO(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const fmtMonth = (s) => `${MONTHS[Number(s.slice(5, 7)) - 1]} ${s.slice(2, 4)}`;

export const RANGE_PRESETS = [
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['month', 'This month'],
  ['year', 'This year'],
  ['custom', 'Custom range'],
];

export function resolveRange(preset, custom = {}) {
  const t = today();
  if (preset === 'today') return { from: t, to: t };
  if (preset === '7d') return { from: addDays(t, -6), to: t };
  if (preset === 'month') return { from: `${t.slice(0, 7)}-01`, to: t };
  if (preset === 'year') return { from: `${t.slice(0, 4)}-01-01`, to: t };
  if (preset === 'custom' && custom.from && custom.to) {
    return custom.from <= custom.to ? { from: custom.from, to: custom.to } : { from: custom.to, to: custom.from };
  }
  return { from: addDays(t, -29), to: t };
}

export const inRange = (date, range) => date >= range.from && date <= range.to;

export function eachDay(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
