// Generic CRUD table: list, view, add, edit, delete (with integrity checks).
import { useEffect, useState } from 'react';
import { LuPlus, LuPencil, LuTrash2, LuEye } from 'react-icons/lu';
import { DataTable } from '../components/tables/DataTable.jsx';
import { FormModal } from '../components/forms/Form.jsx';
import { Button, IconButton, Overlay, Details } from '../components/common/ui.jsx';
import { useApp } from '../context/AppContext.jsx';
import { store, deleteBlocker } from '../services/store.js';
import { useSearchParams, useLocation } from '../lib/router.jsx';

/** Opens a form when the URL carries ?new=<key> (used by quick actions). */
export function useAutoOpen(key, open) {
  const [params] = useSearchParams();
  const { pathname, navigate } = useLocation();
  const wanted = params.get('new') === key;
  useEffect(() => {
    if (!wanted) return;
    open(params);
    const next = new URLSearchParams(params);
    next.delete('new');
    navigate(`${pathname}${next.toString() ? `?${next}` : ''}`);
  }, [wanted]);
}

export function useDelete() {
  const { db, confirm, toast } = useApp();
  return async (collection, record, label, extra) => {
    const blocker = deleteBlocker(db, collection, record.id);
    if (blocker) {
      toast(blocker, 'error');
      return false;
    }
    const yes = await confirm({ title: `Delete ${label}?`, message: 'This permanently removes the record and updates all linked totals. This cannot be undone.', confirmLabel: 'Delete', danger: true });
    if (!yes) return false;
    store.transact((tx) => {
      tx.remove(collection, record.id);
      extra?.(tx, record);
    }, `Deleted ${label}`);
    toast(`${label} deleted`);
    return true;
  };
}

export function Resource({
  module, collection, singular, fields, columns, rows, defaults, rule, prepare, afterSave, afterDelete, rowActions, canEdit, canDelete,
  filters, deleteRule, name, detail, extraDetails, initialSort, toolbar, addLabel, autoKey, readOnly, wide, preview, onRowClick, noAdd, caption, label,
}) {
  const { db, level, toast, t } = useApp();
  const [form, setForm] = useState(null);
  const [view, setView] = useState(null);
  const remove = useDelete();
  const manage = level(module) >= 2 && !readOnly;
  const data = rows ?? db[collection];
  const nameOf = (r) => (label ? label(r) : r.name || r.batchId || r.code || r.no || r.title || singular);

  const openAdd = (preset = {}) => setForm({ record: null, initial: { ...(typeof defaults === 'function' ? defaults(preset) : defaults), ...preset } });
  useAutoOpen(autoKey || collection, (p) => {
    if (manage && !noAdd) openAdd(Object.fromEntries([...p].filter(([k]) => k !== 'new' && k !== 'tab')));
  });

  const save = (values) => {
    const record = form.record;
    let payload = prepare ? prepare(values, record) : values;
    if (record) {
      // Keep only stored or editable keys, so display-only columns are never persisted.
      const stored = db[collection].find((x) => x.id === record.id) || {};
      const editable = new Set((typeof fields === 'function' ? fields(record) : fields).map((x) => x.name));
      payload = Object.fromEntries(Object.entries(payload).filter(([k]) => k in stored || editable.has(k)));
    }
    store.transact((tx) => {
      const saved = record ? (tx.update(collection, record.id, payload), { ...record, ...payload }) : tx.insert(collection, payload);
      afterSave?.(tx, saved, record);
    }, `${record ? 'Updated' : 'Added'} ${singular}: ${nameOf(payload)}`);
    toast(`${singular[0].toUpperCase()}${singular.slice(1)} ${record ? 'updated' : 'added'}`);
    return true;
  };

  const actions = (r) => (
    <>
      <IconButton icon={LuEye} label={t('View')} onClick={() => (detail ? detail(r) : setView(r))} />
      {manage && rowActions?.(r)}
      {manage && fields && (!canEdit || canEdit(r)) && <IconButton icon={LuPencil} label={t('Edit')} onClick={() => setForm({ record: r, initial: { ...r } })} />}
      {manage && (!canDelete || canDelete(r)) && <IconButton icon={LuTrash2} label={t('Delete')} tone="danger" onClick={() => {
        const problem = deleteRule?.(r);
        if (problem) toast(problem, 'error');
        else remove(collection, r, `${singular} ${nameOf(r) === singular ? '' : nameOf(r)}`.trim(), afterDelete);
      }} />}
    </>
  );

  return (
    <>
      <DataTable
        columns={columns} rows={data} actions={actions} filters={filters} initialSort={initialSort} exportName={name || collection} onRowClick={onRowClick} caption={caption}
        toolbar={<>{toolbar}{manage && !noAdd && fields && <Button size="sm" variant="primary" icon={LuPlus} onClick={() => openAdd()}>{addLabel || `${t('Add')} ${singular}`}</Button>}</>}
      />
      {form && (
        <FormModal title={`${form.record ? 'Edit' : 'Add'} ${singular}`} fields={typeof fields === 'function' ? fields(form.record) : fields} initial={form.initial} wide={wide} preview={preview && ((v) => preview(v, form.record))}
          rule={rule && ((v) => rule(v, form.record))} onSubmit={save} onClose={() => setForm(null)} />
      )}
      {view && (
        <Overlay side title={nameOf(view)} onClose={() => setView(null)}>
          <Details items={columns.filter(Boolean).map((c) => [c.header, c.render ? c.render(view) : c.value ? c.value(view) : view[c.key]])} />
          {extraDetails?.(view)}
        </Overlay>
      )}
    </>
  );
}
