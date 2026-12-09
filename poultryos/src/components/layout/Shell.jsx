import { useEffect, useState } from 'react';
import {
  LuLayoutDashboard, LuWarehouse, LuBird, LuClipboardList, LuDrumstick, LuEgg, LuUsersRound, LuThermometer, LuWheat, LuStethoscope, LuPackage, LuShoppingCart,
  LuReceipt, LuWallet, LuIdCard, LuWrench, LuChartColumn, LuListTodo, LuUserCog, LuSettings, LuChevronDown, LuPanelLeftClose, LuPanelLeftOpen, LuMenu, LuX,
  LuSearch, LuCalendar, LuBell, LuPlus, LuLogOut, LuCheck, LuFlaskConical, LuLanguages,
} from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { Link, useLocation, useNavigate } from '../../lib/router.jsx';
import { MODULES } from '../../constants/index.js';
import { RANGE_PRESETS, fmtDate } from '../../utils/date.js';
import { buildAlerts } from '../../services/alerts.js';
import { Badge, Button, Dropdown, EmptyState, IconButton, MenuItem, cx } from '../common/ui.jsx';

export const MODULE_ICONS = {
  dashboard: LuLayoutDashboard, farms: LuWarehouse, flocks: LuBird, operations: LuClipboardList, broiler: LuDrumstick, layers: LuEgg, breeder: LuUsersRound, hatchery: LuThermometer,
  feed: LuWheat, health: LuStethoscope, inventory: LuPackage, purchases: LuShoppingCart, sales: LuReceipt, finance: LuWallet, employees: LuIdCard, maintenance: LuWrench,
  reports: LuChartColumn, tasks: LuListTodo, users: LuUserCog, settings: LuSettings,
};
const GROUPS = [
  ['Overview', ['dashboard']],
  ['Farm operations', ['farms', 'flocks', 'operations']],
  ['Production', ['broiler', 'layers', 'breeder', 'hatchery']],
  ['Supply & health', ['feed', 'health', 'inventory']],
  ['Commerce', ['purchases', 'sales', 'finance']],
  ['Organisation', ['employees', 'maintenance', 'reports', 'tasks', 'users', 'settings']],
];
const BY_KEY = Object.fromEntries(MODULES.map(([k, label, path]) => [k, { label, path }]));

export const Logo = ({ compactOnly }) => {
  const { db } = useApp();
  return (
    <span className="flex items-center gap-2.5">
      {db.company.logo ? <img src={db.company.logo} alt="" className="size-9 rounded-[10px] object-contain" /> : (
        <span className="flex size-9 items-center justify-center rounded-[10px] bg-primary text-white"><LuEgg className="size-5" aria-hidden /></span>
      )}
      {!compactOnly && (
        <span className="min-w-0 leading-tight">
          <span className="block text-[1.12rem] font-bold tracking-tight">Poultry<span className="text-primary">OS</span></span>
          <span className="block max-w-40 truncate text-[0.74rem] text-muted">{db.company.name}</span>
        </span>
      )}
    </span>
  );
};

function Nav({ collapsed }) {
  const { level, enabled, t } = useApp();
  const { pathname } = useLocation();
  const [closed, setClosed] = useState({});
  const active = (path) => (path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`));
  return (
    <nav className="flex-1 overflow-y-auto px-2.5 py-3" aria-label="Main">
      {GROUPS.map(([group, keys]) => {
        const items = keys.filter((k) => level(k) > 0 && enabled(k));
        if (!items.length) return null;
        const open = collapsed || !closed[group] || items.some((k) => active(BY_KEY[k].path));
        return (
          <div key={group} className="mb-1.5">
            {!collapsed && group !== 'Overview' && (
              <button type="button" aria-expanded={open} className="flex w-full items-center justify-between px-2.5 py-1.5 text-[0.7rem] font-semibold tracking-wider text-muted uppercase hover:text-ink" onClick={() => setClosed((c) => ({ ...c, [group]: !c[group] }))}>
                {t(group)}
                <LuChevronDown className={cx('size-3.5 transition-transform', !open && '-rotate-90 rtl:rotate-90')} aria-hidden />
              </button>
            )}
            {open && items.map((k) => {
              const Icon = MODULE_ICONS[k];
              const { label, path } = BY_KEY[k];
              const on = active(path);
              return (
                <Link key={k} to={path} title={collapsed ? t(label) : undefined} aria-current={on ? 'page' : undefined}
                  className={cx('mb-0.5 flex h-9 items-center gap-3 rounded-[10px] px-2.5 font-medium transition-colors', collapsed && 'justify-center', on ? 'bg-primary-soft text-primary' : 'text-[#47554E] hover:bg-canvas')}>
                  <Icon className="size-[17px] shrink-0" aria-hidden />
                  {!collapsed && <span className="truncate">{t(label)}</span>}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

function GlobalSearch() {
  const { db, t, level, enabled } = useApp();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [index, setIndex] = useState(0);
  const term = q.trim().toLowerCase();
  const results = !term ? [] : [
    ...MODULES.map(([k, label, path]) => ['Page', label, path, k]),
    ...db.farms.map((x) => ['Farm', x.name, `/farms/${x.id}`, 'farms']),
    ...db.sheds.map((x) => ['Shed', `${x.code} · ${x.name}`, `/sheds/${x.id}`, 'farms']),
    ...db.flocks.map((x) => ['Flock', `${x.batchId} · ${x.name}`, `/flocks/${x.id}`, 'flocks']),
    ...db.sales.map((x) => ['Sales invoice', x.no, `/sales?view=${x.id}`, 'sales']),
    ...db.purchases.map((x) => ['Purchase', x.no, `/purchases?view=${x.id}`, 'purchases']),
    ...db.customers.map((x) => ['Customer', x.name, '/sales?tab=customers', 'sales']),
    ...db.suppliers.map((x) => ['Supplier', x.name, '/purchases?tab=suppliers', 'purchases']),
    ...db.items.map((x) => ['Stock item', `${x.name} · ${x.sku}`, '/inventory', 'inventory']),
    ...db.employees.map((x) => ['Employee', x.name, '/employees', 'employees']),
  ].filter(([kind, label, , module]) => level(module) > 0 && enabled(module) && `${kind} ${label} ${kind === 'Page' ? t(label) : ''}`.toLowerCase().includes(term)).slice(0, 8);
  const go = (r) => { if (r) { navigate(r[2]); setQ(''); document.activeElement.blur(); } };
  return (
    <div className="relative min-w-0 flex-1 md:max-w-sm">
      <LuSearch className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input className="input h-9! bg-canvas! ps-9!" placeholder={`${t('Search')}…`} aria-label="Global search" value={q}
        onChange={(e) => { setQ(e.target.value); setIndex(0); }}
        onBlur={() => setTimeout(() => setQ(''), 180)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter') go(results[index]);
          if (e.key === 'Escape') setQ('');
        }} />
      {term && (
        <div className="animate-in fixed inset-x-3 top-16 z-40 rounded-[12px] border border-line bg-surface p-1.5 shadow-pop md:absolute md:inset-x-0 md:top-full md:mt-2">
          {results.length ? results.map((r, i) => (
            <button key={`${r[0]}-${r[1]}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(r)} className={cx('flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-start', i === index ? 'bg-primary-soft' : 'hover:bg-canvas')}>
              <span className="truncate">{r[1]}</span><span className="shrink-0 text-[0.75rem] text-muted">{r[0]}</span>
            </button>
          )) : <p className="px-3 py-3 text-muted">No matches for “{q}”.</p>}
        </div>
      )}
    </div>
  );
}

const QUICK = [
  ['operations', 'Daily farm entry', '/operations?new=daily', LuClipboardList],
  ['layers', 'Egg collection', '/layers?tab=collection&new=eggCollections', LuEgg],
  ['flocks', 'New flock', '/flocks?new=flocks', LuBird],
  ['sales', 'New sales invoice', '/sales?new=sales', LuReceipt],
  ['purchases', 'New purchase', '/purchases?new=purchases', LuShoppingCart],
  ['finance', 'Record expense', '/finance?tab=expenses&new=expenses', LuWallet],
  ['tasks', 'New task', '/tasks?tab=tasks&new=tasks', LuListTodo],
];

function Topbar({ onMenu }) {
  const { db, prefs, setPrefs, farmId, range, user, level, enabled, t } = useApp();
  const navigate = useNavigate();
  const alerts = buildAlerts(db, farmId);
  const unread = alerts.filter((a) => !db.readAlerts.includes(a.id));
  const presetLabel = RANGE_PRESETS.find(([k]) => k === prefs.preset)?.[1];
  const quick = QUICK.filter(([m]) => level(m) >= 2 && enabled(m));
  const farmSelect = (className) => (
    <select className={cx('input h-9! font-medium', className)} value={farmId} onChange={(e) => setPrefs({ farmId: e.target.value })} aria-label="Current farm">
      <option value="all">{t('All farms')}</option>
      {db.farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
    </select>
  );
  const rangeMenu = (
    <Dropdown width="w-64" trigger={({ toggle }) => (
      <Button size="sm" icon={LuCalendar} onClick={toggle} className="h-9!" title={`${fmtDate(range.from)} – ${fmtDate(range.to)}`} data-testid="range">{t(presetLabel)}</Button>
    )}>
      {(close) => (
        <>
          {RANGE_PRESETS.map(([k, label]) => (
            <MenuItem key={k} active={prefs.preset === k} icon={prefs.preset === k ? LuCheck : LuCalendar} onClick={() => {
              if (k === 'custom') setPrefs({ preset: k, from: range.from, to: range.to });
              else { setPrefs({ preset: k }); close(); }
            }}>{t(label)}</MenuItem>
          ))}
          {prefs.preset === 'custom' && (
            <div className="mt-1 grid gap-2 border-t border-line p-2">
              <label className="text-[0.8rem] text-muted">From<input type="date" className="input h-9!" value={prefs.from} onChange={(e) => e.target.value && setPrefs({ from: e.target.value })} /></label>
              <label className="text-[0.8rem] text-muted">To<input type="date" className="input h-9!" value={prefs.to} onChange={(e) => e.target.value && setPrefs({ to: e.target.value })} /></label>
            </div>
          )}
          <p className="px-2.5 py-1.5 text-[0.76rem] text-muted">{fmtDate(range.from)} – {fmtDate(range.to)}</p>
        </>
      )}
    </Dropdown>
  );
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-surface">
      <div className="flex h-15 items-center gap-2 px-3 sm:px-5">
        <IconButton icon={LuMenu} label="Open navigation" onClick={onMenu} className="lg:hidden" />
        {farmSelect('hidden w-52! xl:block')}
        <GlobalSearch />
        <div className="ms-auto flex items-center gap-1.5">
          <span className="hidden items-center gap-1.5 rounded-full border border-warning bg-warning-soft px-2.5 py-1 text-[0.72rem] font-bold tracking-wide text-warning-ink sm:inline-flex" title="All records are fictional and for illustration only">
            <LuFlaskConical className="size-3.5" aria-hidden />{t('DEMO DATA')}
          </span>
          <div className="hidden md:block">{rangeMenu}</div>
          {quick.length > 0 && (
            <Dropdown trigger={({ toggle }) => <Button variant="primary" size="sm" icon={LuPlus} onClick={toggle} className="h-9!" aria-label="Quick action"><span className="hidden 2xl:inline">{t('Quick action')}</span></Button>}>
              {quick.map(([m, label, to, Icon]) => <MenuItem key={label} icon={Icon} onClick={() => navigate(to)}>{label}</MenuItem>)}
            </Dropdown>
          )}
          <Dropdown width="w-80" trigger={({ toggle }) => (
            <span className="relative inline-flex">
              <IconButton icon={LuBell} label={`${t('Notifications')} (${unread.length} unread)`} onClick={toggle} />
              {unread.length > 0 && <span className="pointer-events-none absolute -end-0.5 -top-0.5 min-w-4 rounded-full bg-danger-ink px-1 text-center text-[0.64rem] leading-4 font-bold text-white">{unread.length > 99 ? '99+' : unread.length}</span>}
            </span>
          )}>
            <p className="px-2.5 py-1.5 font-semibold">{t('Notifications')}</p>
            {alerts.length ? unread.concat(alerts.filter((a) => db.readAlerts.includes(a.id))).slice(0, 6).map((a) => (
              <MenuItem key={a.id} onClick={() => navigate(a.link)}>
                <span className="flex items-center justify-between gap-2"><span className={cx('truncate', !db.readAlerts.includes(a.id) && 'font-semibold')}>{a.title}</span><Badge>{a.priority}</Badge></span>
                <span className="block truncate text-[0.78rem] text-muted">{a.detail}</span>
              </MenuItem>
            )) : <EmptyState title="All clear" message="No alerts right now." />}
            <div className="border-t border-line pt-1"><MenuItem onClick={() => navigate('/tasks?tab=notifications')}>View all notifications</MenuItem></div>
          </Dropdown>
          {level('settings') > 0 && <IconButton icon={LuSettings} label={t('Settings')} onClick={() => navigate('/settings')} className="hidden sm:inline-flex" />}
          <Dropdown width="w-64" trigger={({ toggle }) => (
            <button type="button" onClick={toggle} aria-label="User menu" className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-[0.85rem] font-semibold text-primary">
              {user.name.replace(/^(Dr\.|Chaudhry) /, '').split(' ').map((p) => p[0]).slice(0, 2).join('')}
            </button>
          )}>
            {(close) => (
              <>
              <div className="border-b border-line px-2.5 pt-1 pb-2">
                <p className="font-semibold">{user.name}</p>
                <p className="text-[0.8rem] text-muted">{user.role} · {user.email}</p>
              </div>
              {level('users') > 0 && <MenuItem icon={LuUserCog} onClick={() => navigate('/users')}>{t('User Management')}</MenuItem>}
              {level('settings') > 0 && <MenuItem icon={LuSettings} onClick={() => navigate('/settings')}>{t('Settings')}</MenuItem>}
              <MenuItem icon={LuLanguages} onClick={() => { setPrefs({ lang: prefs.lang === 'ur' ? 'en' : 'ur' }); close(); }}>{prefs.lang === 'ur' ? 'Switch to English' : 'اردو میں دیکھیں'}</MenuItem>
              <MenuItem icon={LuLogOut} onClick={() => { navigate('/'); setPrefs({ userId: '' }); }}>{t('Sign out')}</MenuItem>
              </>
            )}
          </Dropdown>
        </div>
      </div>
      <div className="flex gap-2 px-3 pb-2.5 sm:px-5 xl:hidden">
        {farmSelect('min-w-0 flex-1 sm:max-w-64')}
        <div className="md:hidden">{rangeMenu}</div>
      </div>
    </header>
  );
}

export function Shell({ children }) {
  const { prefs, setPrefs, t } = useApp();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => { setDrawer(false); window.scrollTo(0, 0); }, [pathname]);
  const collapsed = prefs.collapsed;
  return (
    <div className="flex min-h-dvh">
      <aside className={cx('sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-line bg-surface transition-[width] duration-200 lg:flex', collapsed ? 'w-17' : 'w-62')}>
        <div className={cx('flex h-15 items-center border-b border-line px-3', collapsed && 'justify-center')}><Link to="/"><Logo compactOnly={collapsed} /></Link></div>
        <Nav collapsed={collapsed} />
        <div className={cx('border-t border-line p-2.5', collapsed && 'flex justify-center')}>
          <Button variant="ghost" size="sm" icon={collapsed ? LuPanelLeftOpen : LuPanelLeftClose} onClick={() => setPrefs({ collapsed: !collapsed })} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="rtl:[&>svg]:rotate-180">
            {!collapsed && 'Collapse'}
          </Button>
        </div>
      </aside>
      {drawer && (
        <div className="no-print fixed inset-0 z-50 bg-[#14231c]/40 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setDrawer(false)}>
          <div className="animate-in flex h-full w-72 max-w-[85vw] flex-col bg-surface shadow-pop" data-testid="drawer">
            <div className="flex h-15 items-center justify-between border-b border-line px-3"><Logo /><IconButton icon={LuX} label="Close navigation" onClick={() => setDrawer(false)} /></div>
            <Nav />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setDrawer(true)} />
        <p className="no-print bg-warning-soft px-3 py-1 text-center text-[0.72rem] font-semibold text-warning-ink sm:hidden">{t('DEMO DATA')} · fictional records</p>
        <main className="mx-auto w-full max-w-[1480px] flex-1 p-3 sm:p-5">{children}</main>
        <footer className="no-print px-5 pb-4 text-[0.76rem] text-muted">PoultryOS prototype · All names, records and figures are fictional demo data · Data is stored only in this browser.</footer>
      </div>
    </div>
  );
}

export function SignIn() {
  const { db, setPrefs } = useApp();
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="animate-in w-full max-w-lg rounded-[14px] border border-line bg-surface p-6 shadow-pop">
        <Logo />
        <h1 className="mt-5 text-[1.35rem] font-bold">Choose a demo profile</h1>
        <p className="mt-1 text-muted">This is a prototype sign-in. No password is used, and role permissions here are not production security.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {db.users.filter((u) => u.status === 'Active').map((u) => (
            <li key={u.id}>
              <button type="button" onClick={() => setPrefs({ userId: u.id })} className="w-full rounded-[10px] border border-line p-3 text-start transition-colors hover:border-primary hover:bg-primary-soft">
                <span className="block font-semibold">{u.role}</span>
                <span className="block text-[0.82rem] text-muted">{u.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
