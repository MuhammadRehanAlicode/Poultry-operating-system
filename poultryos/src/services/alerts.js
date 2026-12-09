// Notifications are derived from live data, so they clear themselves when fixed.
import { today, addDays, diffDays, fmtDate } from '../utils/date.js';
import { money, num, pct } from '../utils/format.js';
import { itemStatus, dailyRows, partyBalance, docTotals, nextService, lookup } from './calculations.js';

const RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };

export function buildAlerts(db, farmId = 'all') {
  const t = today();
  const prefs = db.settings.notifications;
  const flocks = lookup(db, 'flocks');
  const out = [];
  const add = (id, type, priority, title, detail, link, date = t, farm = null) => {
    if (prefs[type] === false) return;
    if (farmId !== 'all' && farm && farm !== farmId) return;
    out.push({ id, type, priority, title, detail, link, date });
  };
  const limit = db.settings.mortalityThreshold;

  db.flocks.filter((f) => f.status === 'Active').forEach((f) => {
    const rows = dailyRows(db, f);
    rows.filter((r) => r.date >= addDays(t, -2) && r.mortalityPct > limit).forEach((r) => {
      add(`mort_${r.id}`, 'High mortality', 'Critical', `High mortality in ${f.batchId}`, `${num(r.dead)} birds (${pct(r.mortalityPct, 2)}) on ${fmtDate(r.date)}. Limit is ${pct(limit, 2)} per day.`, `/flocks/${f.id}`, r.date, f.farmId);
    });
    if (f.placementDate <= t && !rows.some((r) => r.date === t)) {
      add(`pend_${f.id}_${t}`, 'Pending daily record', 'Medium', `Daily record pending: ${f.batchId}`, `No entry yet for ${fmtDate(t)}.`, `/operations?flock=${f.id}`, t, f.farmId);
    }
  });
  db.items.forEach((i) => {
    const s = itemStatus(db, i);
    if (i.reorderLevel > 0 && s.qty <= i.reorderLevel) {
      const feed = i.category === 'Feed';
      add(`low_${i.id}`, feed ? 'Low feed stock' : 'Low stock', s.qty <= 0 ? 'Critical' : 'High', `${s.qty <= 0 ? 'Out of stock' : 'Low stock'}: ${i.name}`, `${num(s.qty)} ${i.unit} on hand, reorder level ${num(i.reorderLevel)} ${i.unit}.`, feed ? '/feed?tab=stock' : '/inventory');
    }
    if (s.expiring || s.expired) {
      add(`exp_${i.id}`, 'Medicine expiry', s.expired ? 'Critical' : 'High', `${s.expired ? 'Expired' : 'Expiring soon'}: ${i.name}`, `Batch ${i.batchNo || '—'} · ${fmtDate(i.expiry)}.`, '/inventory', t);
    }
  });
  db.vaccinations.filter((v) => v.status !== 'Done' && flocks[v.flockId]?.status === 'Active').forEach((v) => {
    const f = flocks[v.flockId];
    if (v.dueDate < t) add(`vo_${v.id}`, 'Overdue vaccination', 'Critical', `Overdue: ${v.vaccine}`, `${f.batchId} was due ${fmtDate(v.dueDate)}.`, '/health?tab=schedule', v.dueDate, f.farmId);
    else if (v.dueDate <= addDays(t, 7)) add(`vu_${v.id}`, 'Upcoming vaccination', 'Medium', `Upcoming: ${v.vaccine}`, `${f.batchId} on ${fmtDate(v.dueDate)}.`, '/health?tab=schedule', v.dueDate, f.farmId);
  });
  db.purchases.filter((p) => p.status !== 'Order').forEach((p) => {
    const x = docTotals(db, p);
    if (x.balance > 0.5 && diffDays(t, p.date) >= 7) add(`ap_${p.id}`, 'Unpaid supplier invoice', 'Medium', `Unpaid invoice ${p.no}`, `${money(x.balance)} due to ${lookup(db, 'suppliers')[p.supplierId]?.name}.`, `/purchases?view=${p.id}`, p.date, p.farmId);
  });
  db.customers.forEach((c) => {
    const bal = partyBalance(db, 'customer', c);
    if (bal > 0.5) add(`ar_${c.id}`, 'Customer outstanding', bal > 500000 ? 'High' : 'Low', `Outstanding: ${c.name}`, `${money(bal)} receivable.`, '/sales?tab=customers');
  });
  db.equipment.filter((e) => e.status !== 'Retired').forEach((e) => {
    const due = nextService(db, e);
    if (due && due <= addDays(t, 7)) add(`mn_${e.id}_${due}`, 'Maintenance due', due < t ? 'High' : 'Medium', `Service ${due < t ? 'overdue' : 'due'}: ${e.name}`, `Scheduled for ${fmtDate(due)}.`, '/maintenance', due, e.farmId);
  });
  db.tasks.filter((k) => k.status !== 'Completed' && k.dueDate < t).forEach((k) => add(`tk_${k.id}`, 'Overdue task', 'High', `Overdue task: ${k.title}`, `Was due ${fmtDate(k.dueDate)}.`, '/tasks', k.dueDate));

  return out.sort((a, b) => RANK[a.priority] - RANK[b.priority] || b.date.localeCompare(a.date));
}
