export const APP_VERSION = 1;
export const STORAGE_KEY = 'poultryos.db';
export const PREFS_KEY = 'poultryos.prefs';

export const CHART_COLORS = ['#17855A', '#3B6FD4', '#D9730D', '#B5478F', '#7A6A12'];
export const POULTRY_TYPES = ['Broiler', 'Layer', 'Breeder'];
export const EGG_GRADES = [['small', 'Small', 'egg_small'], ['medium', 'Medium', 'egg_medium'], ['large', 'Large', 'egg_large'], ['xl', 'Extra large', 'egg_xl']];
export const EGGS_PER_TRAY = 30;
export const PAYMENT_METHODS = ['Cash', 'Bank transfer', 'Cheque', 'Mobile wallet'];
export const PRODUCT_TYPES = ['Eggs', 'Live birds', 'Chicks', 'Feed', 'Other'];
export const STOCK_CATEGORIES = ['Feed', 'Vaccines', 'Medicines', 'Supplements', 'Equipment', 'Tools', 'Packaging', 'Cleaning supplies', 'Eggs', 'Chicks', 'Farm products'];
export const EXPENSE_CATEGORIES = ['Chick purchases', 'Feed expenses', 'Medicine expenses', 'Vaccination', 'Employee salaries', 'Electricity', 'Fuel', 'Maintenance', 'Transportation', 'Packaging', 'Miscellaneous'];

// Illustrative broiler reference curve: [age in days, body weight in grams].
export const BROILER_STANDARD = [[0, 42], [7, 189], [14, 480], [21, 945], [28, 1525], [35, 2150], [42, 2770], [49, 3350]];

export const NOTIFICATION_TYPES = [
  'High mortality', 'Low feed stock', 'Low stock', 'Medicine expiry', 'Upcoming vaccination',
  'Overdue vaccination', 'Unpaid supplier invoice', 'Customer outstanding', 'Maintenance due',
  'Pending daily record', 'Overdue task',
];

export const ROLES = ['Owner', 'Administrator', 'Farm Manager', 'Shed Supervisor', 'Veterinarian', 'Accountant', 'Inventory Manager', 'Farm Worker'];

/** key, label, path. Order drives the sidebar. */
export const MODULES = [
  ['dashboard', 'Dashboard', '/'],
  ['farms', 'Farm Management', '/farms'],
  ['flocks', 'Flock Management', '/flocks'],
  ['operations', 'Daily Operations', '/operations'],
  ['broiler', 'Broiler Management', '/broiler'],
  ['layers', 'Layer Management', '/layers'],
  ['breeder', 'Breeder Management', '/breeder'],
  ['hatchery', 'Hatchery', '/hatchery'],
  ['feed', 'Feed Management', '/feed'],
  ['health', 'Health & Veterinary', '/health'],
  ['inventory', 'Inventory', '/inventory'],
  ['purchases', 'Purchases', '/purchases'],
  ['sales', 'Sales & Customers', '/sales'],
  ['finance', 'Finance & Accounting', '/finance'],
  ['employees', 'Employees', '/employees'],
  ['maintenance', 'Maintenance', '/maintenance'],
  ['reports', 'Reports & Analytics', '/reports'],
  ['tasks', 'Tasks & Notifications', '/tasks'],
  ['users', 'User Management', '/users'],
  ['settings', 'Settings', '/settings'],
];
export const OPTIONAL_MODULES = ['broiler', 'layers', 'breeder', 'hatchery', 'feed', 'health', 'inventory', 'purchases', 'sales', 'finance', 'employees', 'maintenance'];

const grant = (manage = [], view = []) => Object.fromEntries(MODULES.map(([k]) => [k, manage.includes(k) ? 2 : view.includes(k) ? 1 : 0]));
const ALL = MODULES.map(([k]) => k);
export const DEFAULT_ROLES = {
  Owner: grant(ALL),
  Administrator: grant(ALL),
  'Farm Manager': grant(['dashboard', 'farms', 'flocks', 'operations', 'broiler', 'layers', 'breeder', 'hatchery', 'feed', 'health', 'inventory', 'maintenance', 'tasks', 'employees'], ['purchases', 'sales', 'reports']),
  'Shed Supervisor': grant(['operations', 'layers', 'tasks'], ['dashboard', 'farms', 'flocks', 'broiler', 'breeder', 'health', 'feed']),
  Veterinarian: grant(['health', 'tasks'], ['dashboard', 'flocks', 'operations', 'inventory', 'reports']),
  Accountant: grant(['finance', 'purchases', 'sales', 'tasks'], ['dashboard', 'reports', 'inventory', 'employees']),
  'Inventory Manager': grant(['inventory', 'feed', 'purchases', 'tasks'], ['dashboard', 'reports', 'sales']),
  'Farm Worker': grant(['operations'], ['tasks', 'flocks']),
};
