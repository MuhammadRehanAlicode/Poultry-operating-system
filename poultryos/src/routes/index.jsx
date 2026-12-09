import { useEffect } from 'react';
import { LuLock, LuPowerOff, LuSearchX } from 'react-icons/lu';
import { Dashboard } from '../pages/dashboard/Dashboard.jsx';
import { Farms, FarmDetail, ShedDetail } from '../pages/farms/Farms.jsx';
import { Flocks } from '../pages/flocks/Flocks.jsx';
import { FlockDetail } from '../pages/flocks/FlockDetail.jsx';
import { Operations } from '../pages/operations/Operations.jsx';
import { Broiler } from '../pages/broiler/Broiler.jsx';
import { Layers } from '../pages/layers/Layers.jsx';
import { Breeder } from '../pages/breeder/Breeder.jsx';
import { Hatchery } from '../pages/hatchery/Hatchery.jsx';
import { Feed } from '../pages/feed/Feed.jsx';
import { Health } from '../pages/veterinary/Health.jsx';
import { Inventory } from '../pages/inventory/Inventory.jsx';
import { Purchases } from '../pages/purchases/Purchases.jsx';
import { Sales } from '../pages/sales/Sales.jsx';
import { Finance } from '../pages/finance/Finance.jsx';
import { Employees } from '../pages/employees/Employees.jsx';
import { Maintenance } from '../pages/maintenance/Maintenance.jsx';
import { Reports } from '../pages/reports/Reports.jsx';
import { Tasks } from '../pages/tasks/Tasks.jsx';
import { Users } from '../pages/users/Users.jsx';
import { Settings } from '../pages/settings/Settings.jsx';
import { Routes, useLocation, useNavigate } from '../lib/router.jsx';
import { useApp } from '../context/AppContext.jsx';
import { Button, EmptyState } from '../components/common/ui.jsx';
import { MODULES } from '../constants/index.js';

const ROUTES = [
  ['/', 'dashboard', Dashboard],
  ['/farms', 'farms', Farms],
  ['/farms/:id', 'farms', FarmDetail],
  ['/sheds/:id', 'farms', ShedDetail],
  ['/flocks', 'flocks', Flocks],
  ['/flocks/:id', 'flocks', FlockDetail],
  ['/operations', 'operations', Operations],
  ['/broiler', 'broiler', Broiler],
  ['/layers', 'layers', Layers],
  ['/breeder', 'breeder', Breeder],
  ['/hatchery', 'hatchery', Hatchery],
  ['/feed', 'feed', Feed],
  ['/health', 'health', Health],
  ['/inventory', 'inventory', Inventory],
  ['/purchases', 'purchases', Purchases],
  ['/sales', 'sales', Sales],
  ['/finance', 'finance', Finance],
  ['/employees', 'employees', Employees],
  ['/maintenance', 'maintenance', Maintenance],
  ['/reports', 'reports', Reports],
  ['/tasks', 'tasks', Tasks],
  ['/users', 'users', Users],
  ['/settings', 'settings', Settings],
];

function Guard({ module, children }) {
  const { level, enabled, user } = useApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const home = MODULES.find(([k]) => level(k) > 0 && enabled(k));
  const allowed = level(module) > 0;
  // Roles without the dashboard land on their first permitted module.
  const redirect = !allowed && pathname === '/' && home ? home[2] : null;
  useEffect(() => { if (redirect) navigate(redirect); }, [redirect]);
  if (redirect) return null;
  const back = home && <Button variant="primary" onClick={() => navigate(home[2])}>Go to {home[1]}</Button>;
  if (!allowed) return <EmptyState icon={LuLock} title="Access restricted" message={`The ${user.role} role does not include this module in the prototype permissions.`} action={back} />;
  if (!enabled(module)) return <EmptyState icon={LuPowerOff} title="Module switched off" message="Turn it on under Settings, Modules." action={level('settings') > 0 ? <Button variant="primary" onClick={() => navigate('/settings?tab=modules')}>Open settings</Button> : back} />;
  return children;
}

function NotFound() {
  const navigate = useNavigate();
  return <EmptyState icon={LuSearchX} title="Page not found" message="That address does not match any screen." action={<Button variant="primary" onClick={() => navigate('/')}>Go to dashboard</Button>} />;
}

export function AppRoutes() {
  const routes = ROUTES.map(([path, module, Page]) => ({
    path,
    render: () => <Guard key={window.location.hash.split('?')[0]} module={module}><Page /></Guard>,
  }));
  return <Routes routes={routes} fallback={<NotFound />} />;
}
