// Column factories so every table aligns and formats the same way.
import { Badge } from '../components/common/ui.jsx';
import { fmtDate } from '../utils/date.js';
import { money, num, pct } from '../utils/format.js';

export const col = (header, value, render) => ({ header, value, render });
export const strongCol = (header, value) => ({ header, value, render: (r) => <span className="font-semibold">{value(r)}</span> });
export const dateCol = (header = 'Date', get = (r) => r.date) => ({ header, value: get, render: (r) => <span className="whitespace-nowrap">{get(r) ? fmtDate(get(r)) : '—'}</span> });
export const numCol = (header, get, d = 0) => ({ header, align: 'right', value: get, render: (r) => (Number.isFinite(get(r)) ? num(get(r), d) : '—') });
export const moneyCol = (header, get) => ({ header, align: 'right', value: get, render: (r) => money(get(r)) });
export const pctCol = (header, get, d = 1) => ({ header, align: 'right', value: get, render: (r) => pct(get(r), d) });
export const badgeCol = (header, get) => ({ header, value: get, render: (r) => <Badge>{get(r)}</Badge> });
