import { useApp } from '../context/AppContext.jsx';
import { inRange } from '../utils/date.js';
import { lookup } from '../services/calculations.js';

/** Farm + date filtering shared by every list and chart. */
export function useScope() {
  const { db, farmId, range } = useApp();
  const flocks = lookup(db, 'flocks');
  const farmOf = (r) => r.farmId || flocks[r.flockId]?.farmId;
  const byFarm = (list) => (farmId === 'all' ? list : list.filter((r) => farmOf(r) === farmId));
  const byDate = (list, field = 'date') => list.filter((r) => inRange(r[field], range));
  return {
    byFarm, byDate,
    scope: (list, field) => byDate(byFarm(list), field),
    farms: farmId === 'all' ? db.farms : db.farms.filter((f) => f.id === farmId),
    flocks: byFarm(db.flocks),
  };
}
