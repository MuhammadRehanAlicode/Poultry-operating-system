import { LuPlus, LuShieldAlert, LuLogIn, LuRotateCcw } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { Button, Card, IconButton, PageHeader, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { Resource } from '../../features/Resource.jsx';
import { col, strongCol, badgeCol } from '../../features/columns.jsx';
import { useNavigate } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import { DEFAULT_ROLES, MODULES, ROLES } from '../../constants/index.js';
import { fmtDate, toISO } from '../../utils/date.js';

const LEVELS = [[0, 'No access'], [1, 'View only'], [2, 'Manage']];
const stamp = (ts) => `${fmtDate(toISO(new Date(ts)))} ${new Date(ts).toTimeString().slice(0, 5)}`;

export function Users() {
  const { db, user, level, setPrefs, toast, confirm } = useApp();
  const navigate = useNavigate();
  const [tab, tabs] = useTabs([['users', 'Users'], ['permissions', 'Roles & permissions'], ['activity', 'Activity history']]);
  const manage = level('users') >= 2;
  const lastOwner = (r) => r.role === 'Owner' && r.status === 'Active' && db.users.filter((u) => u.role === 'Owner' && u.status === 'Active').length === 1;

  const setLevel = (role, module, value) => store.transact(
    (tx) => tx.set('roles', { ...tx.db.roles, [role]: { ...tx.db.roles[role], [module]: value } }),
    `Set ${role} access to ${module}: ${LEVELS[value][1]}`,
  );
  const reset = async () => {
    if (!(await confirm({ title: 'Restore default permissions?', message: 'All role permissions return to their starting values.', confirmLabel: 'Restore' }))) return;
    store.transact((tx) => tx.set('roles', JSON.parse(JSON.stringify(DEFAULT_ROLES))), 'Restored default permissions');
    toast('Default permissions restored');
  };
  const locked = (role) => role === 'Owner' || role === user.role;

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="User Management" description="Demo users, roles, module access and activity." crumbs={[['User Management']]}
        actions={manage && <Button variant="primary" icon={LuPlus} onClick={() => navigate('/users?tab=users&new=users')}>Add user</Button>} />
      <p className="flex items-start gap-2 rounded-[12px] border border-warning bg-warning-soft p-3 text-warning-ink"><LuShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />Prototype permissions only. They control what this interface shows, but there is no password or server, so this is not production security.</p>
      {tabs}
      {tab === 'users' && <Resource module="users" collection="users" singular="user"
        fields={(record) => [{ name: 'name', label: 'Full name' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'role', label: 'Role', type: 'select', options: ROLES, disabled: record?.id === user.id }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'], disabled: record?.id === user.id }]}
        defaults={{ name: '', email: '', role: '', status: 'Active' }}
        rule={(v, r) => (db.users.some((u) => u.id !== r?.id && u.email.toLowerCase() === v.email.toLowerCase()) ? { email: 'Another user has this email' } : r && lastOwner(r) && (v.role !== 'Owner' || v.status !== 'Active') ? { role: 'At least one active Owner is required' } : {})}
        deleteRule={(r) => (r.id === user.id ? 'You cannot delete the profile you are signed in with' : lastOwner(r) ? 'At least one active Owner is required' : null)}
        rowActions={(r) => r.status === 'Active' && r.id !== user.id && <IconButton icon={LuLogIn} label={`Preview as ${r.name}`} onClick={() => { navigate('/'); setPrefs({ userId: r.id }); toast(`Now viewing as ${r.name} (${r.role})`, 'info'); }} />}
        filters={[{ label: 'Role', get: (r) => r.role }, { label: 'Status', get: (r) => r.status }]}
        columns={[strongCol('Name', (r) => r.name), col('Email', (r) => r.email), col('Role', (r) => r.role), badgeCol('Status', (r) => r.status), col('Modules', (r) => MODULES.filter(([k]) => db.roles[r.role]?.[k] > 0).length)]} />}
      {tab === 'permissions' && <Card title="Module access by role" subtitle="Owner always has full access, and you cannot change your own role." action={manage && <Button size="sm" icon={LuRotateCcw} onClick={reset}>Restore defaults</Button>} bodyClass="p-0 pt-3">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[0.86rem]">
            <thead><tr className="bg-[#F8FAF8] text-muted"><th className="sticky start-0 bg-[#F8FAF8] px-3 py-2 text-start font-medium">Module</th>{ROLES.map((r) => <th key={r} className="px-2 py-2 text-start font-medium whitespace-nowrap">{r}</th>)}</tr></thead>
            <tbody>
              {MODULES.map(([key, label]) => (
                <tr key={key} className="border-t border-line">
                  <th className="sticky start-0 bg-surface px-3 py-1.5 text-start font-medium whitespace-nowrap">{label}</th>
                  {ROLES.map((role) => (
                    <td key={role} className="px-2 py-1.5">
                      <select className="input h-8! w-32! text-[0.82rem]" aria-label={`${role} access to ${label}`} value={db.roles[role][key]} disabled={!manage || locked(role)} onChange={(e) => setLevel(role, key, Number(e.target.value))}>
                        {LEVELS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
                      </select>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>}
      {tab === 'activity' && <DataTable exportName="activity-history" pageSize={15} rows={db.activity} filters={[{ label: 'User', get: (r) => r.user }]}
        columns={[col('When', (r) => r.ts, (r) => stamp(r.ts)), strongCol('User', (r) => r.user), col('Activity', (r) => r.text)].map((c) => (c.header === 'When' ? { ...c, csv: (r) => stamp(r.ts) } : c))} />}
    </div>
  );
}
