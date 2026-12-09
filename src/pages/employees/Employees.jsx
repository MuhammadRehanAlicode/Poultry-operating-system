import { useState } from 'react';
import { LuCheck, LuX, LuUserCheck, LuPlus, LuBanknote } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Badge, Button, Card, Details, EmptyState, IconButton, Overlay, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { Resource } from '../../features/Resource.jsx';
import { accountOptions, employeeOptions, farmOptions, nameOf } from '../../features/options.js';
import { col, dateCol, moneyCol, numCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { useNavigate } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import { diffDays, fmtDate, fmtMonth, monthKey, today } from '../../utils/date.js';
import { money, moneyShort, nextCode, sum } from '../../utils/format.js';

const STATUSES = ['Present', 'Half day', 'Leave', 'Absent'];

function AttendanceSheet({ staff }) {
  const { db, level, toast } = useApp();
  const [date, setDate] = useState(today());
  const manage = level('employees') >= 2;
  const record = (id) => db.attendance.find((a) => a.date === date && a.employeeId === id);
  const mark = (employeeId, status) => store.transact((tx) => {
    const old = record(employeeId);
    if (!status) { if (old) tx.remove('attendance', old.id); } else if (old) tx.update('attendance', old.id, { status });
    else tx.insert('attendance', { date, employeeId, status });
  }, `Attendance ${status || 'cleared'}: ${nameOf(db, 'employees', employeeId)} (${fmtDate(date)})`);
  const markAll = () => {
    const missing = staff.filter((e) => !record(e.id));
    if (!missing.length) { toast('Everyone is already marked', 'info'); return; }
    store.transact((tx) => missing.forEach((e) => tx.insert('attendance', { date, employeeId: e.id, status: 'Present' })), `Marked ${missing.length} present`);
    toast(`${missing.length} marked present`);
  };
  return (
    <Card title="Daily attendance" action={<div className="flex flex-wrap items-center gap-2"><input type="date" className="input h-9! w-auto!" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Attendance date" />{manage && <Button size="sm" icon={LuUserCheck} onClick={markAll}>Mark unmarked present</Button>}</div>}>
      <p className="mb-2 text-[0.85rem] text-muted">{STATUSES.map((s) => `${s}: ${staff.filter((e) => record(e.id)?.status === s).length}`).join(' · ')}</p>
      {staff.length ? <ul className="divide-y divide-line">{staff.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span><b>{e.name}</b><span className="block text-[0.8rem] text-muted">{e.designation}</span></span>
          {manage ? <select className="input h-9! w-36!" value={record(e.id)?.status || ''} onChange={(ev) => mark(e.id, ev.target.value)} aria-label={`Attendance for ${e.name}`}><option value="">Not marked</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select> : <Badge>{record(e.id)?.status || 'Not marked'}</Badge>}
        </li>
      ))}</ul> : <EmptyState title="No active employees" />}
    </Card>
  );
}

export function Employees() {
  const { db, level, toast, farmId } = useApp();
  const { byFarm, byDate } = useScope();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [tab, tabs] = useTabs([['profiles', 'Profiles'], ['attendance', 'Attendance'], ['leave', 'Leave'], ['shifts', 'Shift schedules'], ['salaries', 'Salary payments']]);
  const staff = byFarm(db.employees);
  const ids = new Set(staff.map((e) => e.id));
  const active = staff.filter((e) => e.status === 'Active');
  const mine = (list) => list.filter((x) => ids.has(x.employeeId));
  const empName = (r) => nameOf(db, 'employees', r.employeeId);
  const present = db.attendance.filter((a) => a.date === today() && ids.has(a.employeeId) && a.status !== 'Absent' && a.status !== 'Leave').length;
  const setLeave = (r, status) => { store.update('leaves', r.id, { status }, `${status} leave: ${empName(r)}`); toast(`Leave ${status.toLowerCase()}`); };
  const person = profile && db.employees.find((e) => e.id === profile.id);

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Employees" description="Staff profiles, attendance, leave, shifts and salaries." crumbs={[['Employees']]}
        actions={level('employees') >= 2 && <Button variant="primary" icon={LuPlus} onClick={() => navigate('/employees?tab=profiles&new=employees')}>Add employee</Button>} />
      <StatGrid>
        <StatCard label="Active employees" value={active.length} />
        <StatCard label="Present today" value={present} />
        <StatCard label="Pending leave requests" value={mine(db.leaves).filter((l) => l.status === 'Pending').length} tone="warning" />
        <StatCard label="Monthly salary bill" value={moneyShort(sum(active, (e) => e.salary))} />
      </StatGrid>
      {tabs}
      {tab === 'profiles' && <Resource module="employees" collection="employees" singular="employee" rows={staff} wide detail={setProfile}
        fields={[{ name: 'code', label: 'Employee ID' }, { name: 'name', label: 'Full name' }, { name: 'department', label: 'Department', type: 'select', options: db.settings.lists.departments }, { name: 'designation', label: 'Job designation' }, { name: 'phone', label: 'Contact number', type: 'tel' }, { name: 'farmId', label: 'Assigned farm', type: 'select', options: farmOptions(db) }, { name: 'joinDate', label: 'Joining date', type: 'date', maxDate: today() }, { name: 'salary', label: 'Monthly salary', type: 'number' }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] }]}
        defaults={() => ({ code: nextCode(db.employees, 'code', 'EMP-', 3), name: '', department: '', designation: '', phone: '', farmId: farmId === 'all' ? '' : farmId, joinDate: today(), salary: '', status: 'Active' })}
        rule={(v, r) => (db.employees.some((e) => e.id !== r?.id && e.code === v.code) ? { code: 'ID already used' } : {})}
        filters={[{ label: 'Department', get: (r) => r.department }, { label: 'Status', get: (r) => r.status }]}
        columns={[strongCol('Name', (r) => r.name), col('ID', (r) => r.code), col('Department', (r) => r.department), col('Designation', (r) => r.designation), col('Contact', (r) => r.phone), col('Farm', (r) => nameOf(db, 'farms', r.farmId)), dateCol('Joined', (r) => r.joinDate), moneyCol('Salary', (r) => r.salary), badgeCol('Status', (r) => r.status)]} />}
      {tab === 'attendance' && <>
        <AttendanceSheet staff={active} />
        <h2 className="text-[1.05rem] font-semibold">Summary for selected period</h2>
        <Resource module="employees" collection="attendance" singular="summary" readOnly name="attendance-summary" rows={staff}
          columns={[strongCol('Employee', (r) => r.name), ...STATUSES.map((s) => numCol(s, (r) => byDate(db.attendance).filter((a) => a.employeeId === r.id && a.status === s).length))]} />
      </>}
      {tab === 'leave' && <Resource module="employees" collection="leaves" singular="leave request" rows={mine(db.leaves).sort((a, b) => b.from.localeCompare(a.from))} label={empName}
        fields={[{ name: 'employeeId', label: 'Employee', type: 'select', options: employeeOptions(db) }, { name: 'type', label: 'Leave type', type: 'select', options: ['Casual', 'Sick', 'Annual', 'Unpaid'] }, { name: 'from', label: 'From', type: 'date' }, { name: 'to', label: 'To', type: 'date' }, { name: 'reason', label: 'Reason', type: 'textarea' }]}
        defaults={{ employeeId: '', type: 'Casual', from: today(), to: today(), reason: '', status: 'Pending' }}
        rule={(v, r) => (v.to < v.from ? { to: 'End date is before start date' } : db.leaves.some((l) => l.id !== r?.id && l.employeeId === v.employeeId && l.status !== 'Rejected' && l.from <= v.to && l.to >= v.from) ? { from: 'Overlaps another leave request' } : {})}
        rowActions={(r) => r.status === 'Pending' && <><IconButton icon={LuCheck} label="Approve" onClick={() => setLeave(r, 'Approved')} /><IconButton icon={LuX} label="Reject" onClick={() => setLeave(r, 'Rejected')} /></>}
        filters={[{ label: 'Status', get: (r) => r.status }]}
        columns={[strongCol('Employee', empName), col('Type', (r) => r.type), dateCol('From', (r) => r.from), dateCol('To', (r) => r.to), numCol('Days', (r) => diffDays(r.to, r.from) + 1), col('Reason', (r) => r.reason), badgeCol('Status', (r) => r.status)]} />}
      {tab === 'shifts' && <Resource module="employees" collection="shifts" singular="shift" rows={mine(db.shifts)} label={empName}
        fields={[{ name: 'employeeId', label: 'Employee', type: 'select', options: employeeOptions(db) }, { name: 'shift', label: 'Shift', type: 'select', options: ['Morning', 'Evening', 'Night'] }, { name: 'start', label: 'Start time', type: 'time' }, { name: 'end', label: 'End time', type: 'time' }, { name: 'days', label: 'Working days' }]}
        defaults={{ employeeId: '', shift: 'Morning', start: '07:00', end: '16:00', days: 'Mon–Sat' }}
        rule={(v, r) => (db.shifts.some((s) => s.id !== r?.id && s.employeeId === v.employeeId) ? { employeeId: 'This employee already has a shift. Edit it instead.' } : {})}
        filters={[{ label: 'Shift', get: (r) => r.shift }]}
        columns={[strongCol('Employee', empName), badgeCol('Shift', (r) => r.shift), col('Start', (r) => r.start), col('End', (r) => r.end), col('Days', (r) => r.days)]} />}
      {tab === 'salaries' && <Resource module="employees" collection="salaries" singular="salary payment" rows={mine(db.salaries).sort((a, b) => b.date.localeCompare(a.date))} label={(r) => `${empName(r)} ${r.month || ''}`}
        addLabel="Pay salary"
        fields={[{ name: 'employeeId', label: 'Employee', type: 'select', options: employeeOptions(db), onChange: (id) => ({ basic: db.employees.find((e) => e.id === id)?.salary ?? '' }) }, { name: 'month', label: 'Salary month', type: 'month' }, { name: 'basic', label: 'Basic salary', type: 'number' }, { name: 'allowance', label: 'Allowances', type: 'number', required: false }, { name: 'deduction', label: 'Deductions', type: 'number', required: false }, { name: 'date', label: 'Payment date', type: 'date', maxDate: today() }, { name: 'accountId', label: 'Paid from', type: 'select', options: accountOptions(db) }]}
        defaults={() => ({ employeeId: '', month: monthKey(today()), basic: '', allowance: 0, deduction: 0, date: today(), accountId: db.accounts[0]?.id })}
        prepare={(v) => ({ ...v, net: v.basic + v.allowance - v.deduction })}
        rule={(v, r) => (db.salaries.some((s) => s.id !== r?.id && s.employeeId === v.employeeId && s.month === v.month) ? { month: 'Salary for this month is already recorded' } : v.basic + v.allowance - v.deduction <= 0 ? { deduction: 'Net pay must be above zero' } : {})}
        preview={(v) => <p className="mt-3 rounded-[10px] bg-canvas p-3 font-semibold"><LuBanknote className="me-2 inline size-4" />Net pay {money(Number(v.basic || 0) + Number(v.allowance || 0) - Number(v.deduction || 0))}</p>}
        columns={[strongCol('Employee', empName), col('Month', (r) => r.month, (r) => fmtMonth(r.month)), dateCol('Paid on', (r) => r.date), moneyCol('Basic', (r) => r.basic), moneyCol('Allowances', (r) => r.allowance), moneyCol('Deductions', (r) => r.deduction), moneyCol('Net paid', (r) => r.net)]} />}
      {person && <Overlay side title={person.name} onClose={() => setProfile(null)}>
        <Details items={[['Employee ID', person.code], ['Department', person.department], ['Designation', person.designation], ['Contact', person.phone], ['Farm', nameOf(db, 'farms', person.farmId)], ['Joined', fmtDate(person.joinDate)], ['Salary', money(person.salary)], ['Status', <Badge key="s">{person.status}</Badge>]]} />
        <h3 className="mt-5 mb-1 font-semibold">Employee activity</h3>
        <ul className="divide-y divide-line">
          {[
            ...db.tasks.filter((t) => t.assigneeId === person.id).map((t) => [t.dueDate, `Task: ${t.title} (${t.status})`]),
            ...db.salaries.filter((s) => s.employeeId === person.id).map((s) => [s.date, `Salary ${fmtMonth(s.month)} paid: ${money(s.net)}`]),
            ...db.leaves.filter((l) => l.employeeId === person.id).map((l) => [l.from, `${l.type} leave (${l.status})`]),
            ...db.attendance.filter((a) => a.employeeId === person.id && a.status !== 'Present').map((a) => [a.date, `Attendance: ${a.status}`]),
          ].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 15).map(([d, text], i) => <li key={i} className="flex justify-between gap-3 py-2"><span>{text}</span><span className="shrink-0 text-[0.8rem] text-muted">{fmtDate(d)}</span></li>)}
        </ul>
      </Overlay>}
    </div>
  );
}
