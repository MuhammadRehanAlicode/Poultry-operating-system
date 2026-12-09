// Editor for configurable option lists (breeds, categories, units…).
import { useState } from 'react';
import { LuPlus, LuPencil, LuTrash2, LuCheck, LuX } from 'react-icons/lu';
import { Button, Card, IconButton } from '../components/common/ui.jsx';
import { useApp } from '../context/AppContext.jsx';
import { store } from '../services/store.js';

export function ListEditor({ title, listKey, module = 'settings', inUse, onRename, hint, locked = [] }) {
  const { db, level, toast, confirm } = useApp();
  const values = db.settings.lists[listKey] || [];
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(null);
  const manage = level(module) >= 2;
  const save = (next, log) => store.transact((tx) => tx.set('settings', { ...tx.db.settings, lists: { ...tx.db.settings.lists, [listKey]: next } }), log);
  const valid = (v, except) => {
    if (!v) { toast('Enter a name first', 'error'); return false; }
    if (v.length > 60) { toast('Name is too long', 'error'); return false; }
    if (values.some((x) => x.toLowerCase() === v.toLowerCase() && x !== except)) { toast(`"${v}" already exists`, 'error'); return false; }
    return true;
  };
  const add = (e) => {
    e.preventDefault();
    const v = draft.trim();
    if (!valid(v)) return;
    save([...values, v], `Added ${v} to ${title}`);
    setDraft('');
    toast(`${v} added`);
  };
  const rename = (old) => {
    const v = editing.value.trim();
    if (!valid(v, old)) return;
    if (v !== old && inUse?.(old) && !onRename) { toast(`"${old}" is used by existing records and cannot be renamed`, 'error'); return; }
    save(values.map((x) => (x === old ? v : x)), `Renamed ${old} to ${v}`);
    onRename?.(old, v);
    setEditing(null);
  };
  const remove = async (v) => {
    if (inUse?.(v)) { toast(`"${v}" is used by existing records`, 'error'); return; }
    if (await confirm({ title: `Remove ${v}?`, message: `It will no longer be offered in ${title.toLowerCase()}.`, confirmLabel: 'Remove', danger: true })) save(values.filter((x) => x !== v), `Removed ${v} from ${title}`);
  };
  return (
    <Card title={title} subtitle={hint}>
      <ul className="mb-3 divide-y divide-line">
        {values.map((v) => (
          <li key={v} className="flex items-center gap-2 py-1">
            {editing?.old === v ? (
              <>
                <input className="input h-8!" value={editing.value} autoFocus onChange={(e) => setEditing({ old: v, value: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && rename(v)} aria-label={`Rename ${v}`} />
                <IconButton icon={LuCheck} label="Save name" onClick={() => rename(v)} />
                <IconButton icon={LuX} label="Cancel rename" onClick={() => setEditing(null)} />
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate">{v}</span>
                {manage && !locked.includes(v) && <>
                  <IconButton icon={LuPencil} label={`Rename ${v}`} onClick={() => setEditing({ old: v, value: v })} />
                  <IconButton icon={LuTrash2} tone="danger" label={`Remove ${v}`} onClick={() => remove(v)} />
                </>}
              </>
            )}
          </li>
        ))}
        {!values.length && <li className="py-2 text-muted">No entries yet.</li>}
      </ul>
      {manage && (
        <form onSubmit={add} className="flex gap-2">
          <input className="input h-9!" placeholder="Add new…" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={`New entry for ${title}`} />
          <Button type="submit" size="sm" icon={LuPlus} className="h-9!">Add</Button>
        </form>
      )}
    </Card>
  );
}
