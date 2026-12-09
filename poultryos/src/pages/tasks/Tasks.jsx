import { useState } from 'react';
import { LuPlus, LuPlay, LuCircleCheck, LuRotateCcw, LuCheckCheck, LuMail, LuMailOpen, LuArrowRight, LuBellOff } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { Badge, Button, Card, EmptyState, IconButton, PageHeader, StatCard, StatGrid, cx, useTabs } from '../../components/common/ui.jsx';
import { Resource } from '../../features/Resource.jsx';
import { employeeOptions, nameOf } from '../../features/options.js';
import { col, dateCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { useNavigate } from '../../lib/router.jsx';
import { buildAlerts } from '../../services/alerts.js';
import { store } from '../../services/store.js';
import { fmtDate, today } from '../../utils/date.js';

const STATUSES = ['Pending', 'In progress', 'Completed'];
const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];

const setRead = (ids, read) => store.transact((tx) => {
  const set = new Set(tx.db.readAlerts);
  ids.forEach((id) => (read ? set.add(id) : set.delete(id)));
  tx.set('readAlerts', [...set]);
});

function Notifications() {
  const { db, farmId, toast } = useApp();
  const navigate = useNavigate();
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [limit, setLimit] = useState(20);
  const alerts = buildAlerts(db, farmId);
  const read = new Set(db.readAlerts);
  const shown = alerts.filter((a) => (!category || a.type === category) && (!priority || a.priority === priority) && (!unreadOnly || !read.has(a.id)));
  const unread = shown.filter((a) => !read.has(a.id));
  return (
    <Card bodyClass="p-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <select className="input h-9! w-auto!" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category"><option value="">Category: All</option>{[...new Set(alerts.map((a) => a.type))].sort().map((x) => <option key={x}>{x}</option>)}</select>
        <select className="input h-9! w-auto!" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority"><option value="">Priority: All</option>{PRIORITIES.map((x) => <option key={x}>{x}</option>)}</select>
        <label className="flex items-center gap-2 px-1"><input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />Unread only</label>
        <Button size="sm" icon={LuCheckCheck} className="ms-auto" disabled={!unread.length} onClick={() => { setRead(unread.map((a) => a.id), true); toast(`${unread.length} marked as read`); }}>Mark all read</Button>
      </div>
      {!shown.length ? <EmptyState icon={LuBellOff} title="No notifications" message="Alerts appear here when records need attention, and clear once the cause is fixed." /> : (
        <ul className="divide-y divide-line">
          {shown.slice(0, limit).map((a) => (
            <li key={a.id} className={cx('flex flex-wrap items-center gap-3 px-4 py-3', !read.has(a.id) && 'bg-[#F7FBF8]')} data-testid="alert">
              <span className={cx('size-2 shrink-0 rounded-full', read.has(a.id) ? 'bg-transparent' : 'bg-primary')} aria-label={read.has(a.id) ? 'Read' : 'Unread'} />
              <div className="min-w-48 flex-1">
                <p className={cx(!read.has(a.id) && 'font-semibold')}>{a.title}</p>
                <p className="text-[0.84rem] text-muted">{a.detail}</p>
                <p className="mt-0.5 text-[0.76rem] text-muted">{a.type} · {fmtDate(a.date)}</p>
              </div>
              <Badge>{a.priority}</Badge>
              <IconButton icon={read.has(a.id) ? LuMail : LuMailOpen} label={read.has(a.id) ? 'Mark unread' : 'Mark read'} onClick={() => setRead([a.id], !read.has(a.id))} />
              <Button size="sm" icon={LuArrowRight} onClick={() => { setRead([a.id], true); navigate(a.link); }}>Open record</Button>
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && <div className="border-t border-line p-3 text-center"><Button size="sm" onClick={() => setLimit(limit + 20)}>Show more ({shown.length - limit} left)</Button></div>}
    </Card>
  );
}

export function Tasks() {
  const { db, level, toast, farmId } = useApp();
  const navigate = useNavigate();
  const [tab, tabs] = useTabs([['tasks', 'Tasks'], ['notifications', 'Notifications']]);
  const manage = level('tasks') >= 2;
  const name = (r) => nameOf(db, 'employees', r.assigneeId);
  const overdue = (r) => r.status !== 'Completed' && r.dueDate < today();
  const move = (r, status) => { store.update('tasks', r.id, { status }, `Task "${r.title}" → ${status}`); toast(`Task marked ${status.toLowerCase()}`); };
  const unread = buildAlerts(db, farmId).filter((a) => !db.readAlerts.includes(a.id)).length;
  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Tasks & Notifications" description="Assign work and act on alerts raised from your records." crumbs={[['Tasks & Notifications']]}
        actions={manage && <Button variant="primary" icon={LuPlus} onClick={() => navigate('/tasks?tab=tasks&new=tasks')}>New task</Button>} />
      <StatGrid>
        {STATUSES.map((s) => <StatCard key={s} label={s} value={db.tasks.filter((x) => x.status === s).length} />)}
        <StatCard label="Unread alerts" value={unread} tone="warning" to="/tasks?tab=notifications" />
      </StatGrid>
      {tabs}
      {tab === 'notifications' && <Notifications />}
      {tab === 'tasks' && <Resource module="tasks" collection="tasks" singular="task" autoKey="tasks" label={(r) => r.title}
        rows={[...db.tasks].sort((a, b) => (a.status === 'Completed') - (b.status === 'Completed') || a.dueDate.localeCompare(b.dueDate))}
        fields={[{ name: 'title', label: 'Task title', full: true }, { name: 'assigneeId', label: 'Assign to', type: 'select', options: employeeOptions(db) }, { name: 'dueDate', label: 'Due date', type: 'date' }, { name: 'priority', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'] }, { name: 'status', label: 'Status', type: 'select', options: STATUSES }, { name: 'description', label: 'Description', type: 'textarea', required: false }]}
        defaults={() => ({ title: '', assigneeId: '', dueDate: today(), priority: 'Medium', status: 'Pending', description: '' })}
        filters={[{ label: 'Status', get: (r) => r.status }, { label: 'Priority', get: (r) => r.priority }, { label: 'Assignee', get: name }]}
        rowActions={(r) => <>
          {r.status === 'Pending' && <IconButton icon={LuPlay} label="Start task" onClick={() => move(r, 'In progress')} />}
          {r.status !== 'Completed' && <IconButton icon={LuCircleCheck} label="Complete task" onClick={() => move(r, 'Completed')} />}
          {r.status === 'Completed' && <IconButton icon={LuRotateCcw} label="Reopen task" onClick={() => move(r, 'Pending')} />}
        </>}
        columns={[strongCol('Task', (r) => r.title), col('Assigned to', name), dateCol('Due', (r) => r.dueDate), badgeCol('Priority', (r) => r.priority), badgeCol('Status', (r) => r.status), col('Timing', (r) => (overdue(r) ? 'Overdue' : r.status === 'Completed' ? 'Closed' : 'On time'), (r) => (overdue(r) ? <Badge>Overdue</Badge> : <span className="text-muted">{r.status === 'Completed' ? 'Closed' : 'On time'}</span>)), col('Description', (r) => r.description || '—')]} />}
    </div>
  );
}
