import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { store } from '../services/store.js';
import { PREFS_KEY } from '../constants/index.js';
import { UR } from '../constants/i18n.js';
import { resolveRange } from '../utils/date.js';
import { setCurrency } from '../utils/format.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const DEFAULT_PREFS = { farmId: 'all', preset: '30d', from: '', to: '', lang: 'en', collapsed: false, userId: 'usr1' };
const loadPrefs = () => {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; } catch { return DEFAULT_PREFS; }
};

export function AppProvider({ children }) {
  const db = useSyncExternalStore(store.subscribe, store.get);
  const [prefs, setPrefsState] = useState(loadPrefs);
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const counter = useRef(0);

  const setPrefs = useCallback((patch) => setPrefsState((p) => {
    const next = { ...p, ...patch };
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* preferences are optional */ }
    return next;
  }), []);

  const toast = useCallback((message, tone = 'success') => {
    const id = ++counter.current;
    setToasts((t) => [...t.slice(-3), { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const confirm = useCallback((options) => new Promise((resolve) => setDialog({ ...options, resolve })), []);

  useEffect(() => { store.setErrorHandler((m) => toast(m, 'error')); }, [toast]);

  setCurrency(db.settings.currency);
  const user = db.users.find((u) => u.id === prefs.userId && u.status === 'Active') || null;
  store.setActor(user);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = prefs.lang;
    root.dir = prefs.lang === 'ur' ? 'rtl' : 'ltr';
    root.dataset.accent = db.settings.theme.accent;
    root.dataset.density = db.settings.theme.density;
  }, [prefs.lang, db.settings.theme]);

  const range = useMemo(() => resolveRange(prefs.preset, prefs), [prefs.preset, prefs.from, prefs.to]);
  const farmId = prefs.farmId !== 'all' && !db.farms.some((f) => f.id === prefs.farmId) ? 'all' : prefs.farmId;

  const level = useCallback((module) => (user ? db.roles[user.role]?.[module] ?? 0 : 0), [db.roles, user]);
  const enabled = useCallback((module) => db.settings.modules[module] !== false, [db.settings.modules]);
  const t = useCallback((s) => (prefs.lang === 'ur' ? UR[s] || s : s), [prefs.lang]);

  const value = {
    db, prefs, setPrefs, farmId, range, user, toast, confirm, t, level, enabled,
    toasts, dialog,
    closeDialog: (answer) => { dialog?.resolve(answer); setDialog(null); },
    inFarm: (record) => farmId === 'all' || record.farmId === farmId,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
