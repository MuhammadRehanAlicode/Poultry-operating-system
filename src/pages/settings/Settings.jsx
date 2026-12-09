import { useRef, useState } from 'react';
import { LuDownload, LuUpload, LuRotateCcw, LuImagePlus, LuTrash2, LuWarehouse, LuHouse, LuSave } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { Button, Card, PageHeader, useTabs, cx } from '../../components/common/ui.jsx';
import { useForm, FormError } from '../../components/forms/Form.jsx';
import { ListEditor } from '../../features/ListEditor.jsx';
import { Link } from '../../lib/router.jsx';
import { store } from '../../services/store.js';
import { MODULES, NOTIFICATION_TYPES, OPTIONAL_MODULES, POULTRY_TYPES } from '../../constants/index.js';
import { download } from '../../utils/export.js';
import { today } from '../../utils/date.js';
import { num } from '../../utils/format.js';

const patchSettings = (patch, log) => store.transact((tx) => tx.set('settings', { ...tx.db.settings, ...patch }), log);

function SettingsForm({ title, subtitle, fields, initial, onSave, rule, disabled, children }) {
  const { toast } = useApp();
  const form = useForm(fields.map((f) => ({ ...f, disabled })), initial);
  const submit = form.submit((data) => { onSave(data); toast('Settings saved'); }, rule);
  return (
    <Card title={title} subtitle={subtitle}>
      {children}
      <form onSubmit={submit} noValidate className="max-w-2xl">
        <FormError errors={form.errors} />
        {form.grid}
        {!disabled && <Button type="submit" variant="primary" icon={LuSave} className="mt-4">Save changes</Button>}
      </form>
    </Card>
  );
}

const Check = ({ label, hint, checked, onChange, disabled }) => (
  <label className="flex items-start gap-3 rounded-[10px] border border-line p-3">
    <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-primary)]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <span><span className="block font-medium">{label}</span>{hint && <span className="block text-[0.8rem] text-muted">{hint}</span>}</span>
  </label>
);

/** Reads an image file and returns a small PNG data URL, so storage stays light. */
const shrink = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 240 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    resolve(canvas.toDataURL('image/png'));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read as an image.')); };
  img.src = url;
});

function Company({ manage }) {
  const { db, toast } = useApp();
  const file = useRef(null);
  const upload = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    if (!picked.type.startsWith('image/') || picked.size > 5e6) { toast('Choose an image smaller than 5 MB', 'error'); return; }
    try {
      const logo = await shrink(picked);
      store.transact((tx) => tx.set('company', { ...tx.db.company, logo }), 'Updated company logo');
      toast('Logo updated');
    } catch (error) { toast(error.message, 'error'); }
  };
  return (
    <div className="space-y-4">
      <Card title="Company logo" subtitle="Shown in the sidebar and on printed invoices.">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-20 items-center justify-center rounded-[12px] border border-line bg-canvas">
            {db.company.logo ? <img src={db.company.logo} alt="Company logo" className="max-h-16 max-w-16" /> : <span className="text-[0.78rem] text-muted">No logo</span>}
          </span>
          {manage && <>
            <input ref={file} type="file" accept="image/*" className="hidden" onChange={upload} data-testid="logo-input" />
            <Button icon={LuImagePlus} onClick={() => file.current.click()}>Upload logo</Button>
            {db.company.logo && <Button icon={LuTrash2} onClick={() => { store.transact((tx) => tx.set('company', { ...tx.db.company, logo: '' }), 'Removed company logo'); toast('Logo removed'); }}>Remove</Button>}
          </>}
        </div>
      </Card>
      <SettingsForm title="Company profile" disabled={!manage} initial={db.company}
        fields={[{ name: 'name', label: 'Company name' }, { name: 'owner', label: 'Owner' }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'taxNo', label: 'Tax registration number', required: false }, { name: 'address', label: 'Address', type: 'textarea' }]}
        onSave={(v) => store.transact((tx) => tx.set('company', { ...tx.db.company, ...v }), 'Updated company profile')} />
    </div>
  );
}

function Modules({ manage }) {
  const { db, toast } = useApp();
  const toggle = (key, label, on) => {
    patchSettings({ modules: { ...db.settings.modules, [key]: on } }, `${on ? 'Enabled' : 'Disabled'} module ${label}`);
    toast(`${label} ${on ? 'enabled' : 'hidden'}`);
  };
  return (
    <Card title="Enabled modules" subtitle="Hide what your business does not use. Records are kept and return when you switch a module back on.">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.filter(([k]) => OPTIONAL_MODULES.includes(k)).map(([k, label]) => <Check key={k} label={label} disabled={!manage} checked={db.settings.modules[k] !== false} onChange={(on) => toggle(k, label, on)} />)}
      </div>
    </Card>
  );
}

function Lists({ manage }) {
  const { db, toast } = useApp();
  const lists = db.settings.lists;
  const toggleType = (type, on) => {
    if (!on && db.flocks.some((f) => f.type === type)) { toast(`${type} is used by existing flocks`, 'error'); return; }
    if (!on && lists.poultryTypes.length === 1) { toast('Keep at least one poultry type', 'error'); return; }
    patchSettings({ lists: { ...lists, poultryTypes: POULTRY_TYPES.filter((t) => (t === type ? on : lists.poultryTypes.includes(t))) } }, `${on ? 'Enabled' : 'Disabled'} poultry type ${type}`);
  };
  const breed = (v) => db.flocks.some((f) => f.breed === v);
  const sub = (v) => db.items.some((i) => i.subCategory === v);
  return (
    <div className="space-y-4">
      <Card title="Poultry types" subtitle="Types offered when creating a flock.">
        <div className="grid gap-2 sm:grid-cols-3">{POULTRY_TYPES.map((t) => <Check key={t} label={t} disabled={!manage} checked={lists.poultryTypes.includes(t)} onChange={(on) => toggleType(t, on)} />)}</div>
      </Card>
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ListEditor title="Broiler breeds" listKey="breedsBroiler" inUse={breed} />
        <ListEditor title="Layer breeds" listKey="breedsLayer" inUse={breed} />
        <ListEditor title="Breeder breeds" listKey="breedsBreeder" inUse={breed} />
        <ListEditor title="Feed categories" listKey="feedCategories" inUse={(v) => sub(v) || db.formulas.some((f) => f.stage === v)} />
        <ListEditor title="Medicine categories" listKey="medicineCategories" inUse={sub} />
        <ListEditor title="Units" listKey="units" locked={['kg', 'bag', 'ton', 'egg', 'chick', 'dose']} inUse={(v) => db.items.some((i) => i.unit === v)} />
        <ListEditor title="Farm types" listKey="farmTypes" inUse={(v) => db.farms.some((f) => f.type === v)} />
        <ListEditor title="Ventilation types" listKey="ventilation" inUse={(v) => db.sheds.some((s) => s.ventilation === v)} />
        <ListEditor title="Departments" listKey="departments" inUse={(v) => db.employees.some((e) => e.department === v)} />
        <ListEditor title="Stock categories" listKey="stockCategories" locked={['Feed', 'Vaccines', 'Medicines', 'Supplements', 'Packaging', 'Eggs', 'Chicks']} inUse={(v) => db.items.some((i) => i.category === v)} />
        <ListEditor title="Expense categories" listKey="expenseCategories" locked={['Chick purchases', 'Feed expenses', 'Medicine expenses', 'Vaccination', 'Employee salaries', 'Maintenance', 'Packaging', 'Miscellaneous']} inUse={(v) => db.expenses.some((e) => e.category === v)} />
        <ListEditor title="Income categories" listKey="incomeCategories" inUse={(v) => db.incomes.some((e) => e.category === v)} />
      </div>
    </div>
  );
}

function DataManagement({ manage }) {
  const { db, toast, confirm } = useApp();
  const file = useRef(null);
  const [error, setError] = useState('');
  const size = JSON.stringify(db).length / 1024;
  const restore = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setError('');
    if (!(await confirm({ title: 'Replace all data?', message: `Everything in this browser will be replaced with the contents of ${picked.name}.`, confirmLabel: 'Import', danger: true }))) return;
    try {
      store.import(await picked.text());
      toast('Backup imported');
    } catch (err) {
      setError(err.message);
      toast(err.message, 'error');
    }
  };
  const reset = async () => {
    if (!(await confirm({ title: 'Reset demo data?', message: 'All your changes are discarded and the original demonstration records are rebuilt around today\'s date.', confirmLabel: 'Reset demo data', danger: true }))) return;
    store.reset();
    toast('Demo data restored');
  };
  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      <Card title="Export backup" subtitle={`Current data: about ${num(size)} KB in this browser.`}>
        <Button variant="primary" icon={LuDownload} onClick={() => { download(`poultryos-backup-${today()}.json`, store.export(), 'application/json'); toast('Backup downloaded'); }}>Export data</Button>
      </Card>
      <Card title="Import backup" subtitle="Load a file exported from PoultryOS.">
        <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={restore} data-testid="import-input" />
        <Button icon={LuUpload} disabled={!manage} onClick={() => file.current.click()}>Import data</Button>
        {error && <p className="mt-2 text-danger-ink" role="alert">{error}</p>}
      </Card>
      <Card title="Reset demonstration" subtitle="Start the presentation again from clean demo records.">
        <Button variant="danger" icon={LuRotateCcw} disabled={!manage} onClick={reset}>Reset demo data</Button>
      </Card>
      <p className="text-[0.84rem] text-muted lg:col-span-3">Data lives only in this browser on this device. Clearing browser data removes it, and it is not shared between users or computers.</p>
    </div>
  );
}

export function Settings() {
  const { db, level, prefs, setPrefs } = useApp();
  const manage = level('settings') >= 2;
  const [tab, tabs] = useTabs([['company', 'Company'], ['farms', 'Farms & sheds'], ['modules', 'Modules'], ['lists', 'Types & categories'], ['finance', 'Currency & invoices'], ['notifications', 'Notifications'], ['preferences', 'Theme & language'], ['data', 'Data management']]);
  const { currency, notifications, theme } = db.settings;
  const choice = (label, options, value, onChange) => (
    <fieldset className="mb-4">
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text, swatch]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={cx('flex items-center gap-2 rounded-[10px] border px-3.5 py-2 font-medium', value === v ? 'border-primary bg-primary-soft text-primary' : 'border-line hover:bg-canvas')}>
            {swatch && <span className="size-3.5 rounded-full" style={{ background: swatch }} />}{text}
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Settings" description="Company details, configuration, preferences and your data." crumbs={[['Settings']]} />
      {tabs}
      {tab === 'company' && <Company key={db.company.name} manage={manage} />}
      {tab === 'farms' && <div className="grid gap-4 sm:grid-cols-2">
        {[['Farm configuration', `${db.farms.length} farms: names, locations, capacity, managers`, '/farms?tab=farms', LuWarehouse], ['Shed configuration', `${db.sheds.length} sheds: size, ventilation, equipment, status`, '/farms?tab=sheds', LuHouse]].map(([title, text, to, Icon]) => (
          <Link key={title} to={to} className="flex items-center gap-3 rounded-[14px] border border-line bg-surface p-4 shadow-card hover:border-primary">
            <span className="flex size-10 items-center justify-center rounded-[10px] bg-primary-soft text-primary"><Icon className="size-5" aria-hidden /></span>
            <span><span className="block font-semibold">{title}</span><span className="block text-[0.85rem] text-muted">{text}</span></span>
          </Link>
        ))}
      </div>}
      {tab === 'modules' && <Modules manage={manage} />}
      {tab === 'lists' && <Lists manage={manage} />}
      {tab === 'finance' && <SettingsForm title="Currency and invoices" subtitle="Changing the currency changes the label only. Amounts are not converted." disabled={!manage}
        initial={{ ...currency, invoiceNote: db.settings.invoiceNote }}
        fields={[{ name: 'code', label: 'Currency code' }, { name: 'symbol', label: 'Symbol' }, { name: 'decimals', label: 'Decimal places', type: 'number', integer: true, max: 2 }, { name: 'invoiceNote', label: 'Note printed on sales invoices', type: 'textarea', required: false }]}
        onSave={({ invoiceNote, ...c }) => patchSettings({ currency: c, invoiceNote }, 'Updated currency and invoice settings')} />}
      {tab === 'notifications' && <div className="space-y-4">
        <Card title="Notification preferences" subtitle="Choose which alerts are raised.">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {NOTIFICATION_TYPES.map((type) => <Check key={type} label={type} disabled={!manage} checked={notifications[type] !== false} onChange={(on) => patchSettings({ notifications: { ...notifications, [type]: on } }, `${on ? 'Enabled' : 'Disabled'} alert: ${type}`)} />)}
          </div>
        </Card>
        <SettingsForm title="Mortality alert threshold" disabled={!manage} initial={{ mortalityThreshold: db.settings.mortalityThreshold }}
          fields={[{ name: 'mortalityThreshold', label: 'Daily mortality limit (% of opening birds)', type: 'number', min: 0.01, max: 100, hint: 'Agree the figure with your veterinarian.' }]}
          onSave={(v) => patchSettings(v, 'Updated mortality alert threshold')} />
      </div>}
      {tab === 'preferences' && <Card title="Theme and language">
        {choice('Accent colour', [['forest', 'Forest green', '#176B45'], ['teal', 'Teal', '#0F6E6E'], ['blue', 'Blue', '#2456A6']], theme.accent, (accent) => manage && patchSettings({ theme: { ...theme, accent } }, `Changed accent to ${accent}`))}
        {choice('Table density', [['comfortable', 'Comfortable'], ['compact', 'Compact']], theme.density, (density) => manage && patchSettings({ theme: { ...theme, density } }, `Changed density to ${density}`))}
        {choice('Language', [['en', 'English'], ['ur', 'اردو (Urdu)']], prefs.lang, (lang) => setPrefs({ lang }))}
        <p className="text-[0.85rem] text-muted">Urdu is interface preparation: navigation, headline labels and common actions are translated and the layout switches to right-to-left. Detailed forms and reports remain in English.</p>
      </Card>}
      {tab === 'data' && <DataManagement manage={manage} />}
    </div>
  );
}
