// Declarative forms: field definitions drive both the layout and the Zod schema.
import { useId } from 'react';
import { z } from 'zod';
import { useZodForm } from '../../lib/form.js';
import { Button, Overlay, cx } from '../common/ui.jsx';
import { useApp } from '../../context/AppContext.jsx';

const visible = (f, values) => !f.show || f.show(values);

export function buildSchema(fields) {
  const shape = {};
  fields.filter((f) => f.name).forEach((f) => {
    const required = f.required !== false && f.type !== 'checkbox';
    if (f.type === 'number') {
      let n = z.number({ invalid_type_error: `${f.label} must be a number`, required_error: `${f.label} is required` }).finite();
      const min = f.min ?? 0;
      n = n.min(min, min === 0 ? `${f.label} cannot be negative` : `${f.label} must be at least ${min}`);
      if (f.max !== undefined) n = n.max(f.max, `${f.label} cannot exceed ${f.max}`);
      if (f.integer) n = n.int(`${f.label} must be a whole number`);
      shape[f.name] = z.preprocess((v) => (v === '' || v === null || v === undefined ? (required ? undefined : 0) : Number(v)), n);
    } else if (f.type === 'checkbox') {
      shape[f.name] = z.boolean().optional();
    } else {
      let s = z.string().trim().max(f.type === 'textarea' ? 2000 : 160, `${f.label} is too long`);
      if (required) s = s.min(1, `${f.label} is required`);
      if (f.type === 'email') s = s.refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Enter a valid email address');
      if (f.type === 'tel') s = s.refine((v) => !v || /^[+\d][\d\s-]{6,}$/.test(v), 'Enter a valid phone number');
      shape[f.name] = z.preprocess((v) => (v === undefined || v === null ? '' : String(v)), s);
    }
  });
  return z.object(shape);
}

export function Field({ field, value, error, onChange, values }) {
  const id = useId();
  const options = typeof field.options === 'function' ? field.options(values) : field.options;
  const common = { id, name: field.name, className: 'input', 'aria-invalid': Boolean(error), disabled: field.disabled, value: value ?? '', onChange: (e) => onChange(e.target.value) };
  let control;
  if (field.type === 'select') {
    control = (
      <select {...common}>
        <option value="">{field.placeholder || 'Select…'}</option>
        {(options || []).map((o) => {
          const [v, label] = Array.isArray(o) ? o : [o, o];
          return <option key={v} value={v}>{label}</option>;
        })}
      </select>
    );
  } else if (field.type === 'textarea') control = <textarea {...common} rows={3} />;
  else if (field.type === 'checkbox') {
    return (
      <label className={cx('flex items-center gap-2 self-end py-2', field.full && 'sm:col-span-2')}>
        <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
        {field.label}
      </label>
    );
  } else control = <input {...common} type={field.type || 'text'} step={field.type === 'number' ? field.step || 'any' : undefined} min={field.type === 'number' ? field.min ?? 0 : field.minDate} max={field.maxDate} inputMode={field.type === 'number' ? 'decimal' : undefined} />;
  return (
    <div className={cx('min-w-0', (field.full || field.type === 'textarea') && 'sm:col-span-2')}>
      <label htmlFor={id} className="mb-1 block text-[0.86rem] font-medium">
        {field.label}
        {field.required === false && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {control}
      {error ? <p className="mt-1 text-[0.8rem] text-danger-ink" role="alert">{error}</p> : field.hint && <p className="mt-1 text-[0.8rem] text-muted">{typeof field.hint === 'function' ? field.hint(values) : field.hint}</p>}
    </div>
  );
}

export function useForm(fields, initial) {
  const form = useZodForm({
    safeParse: (values) => buildSchema(fields.filter((f) => f.name && visible(f, values))).safeParse(values),
  }, initial);
  const change = (field, value) => {
    form.setValue(field.name, value);
    if (field.onChange) form.setValues((v) => ({ ...v, ...field.onChange(value, v) }));
  };
  const grid = (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      {fields.filter((f) => visible(f, form.values)).map((f, i) => (f.heading
        ? <h3 key={f.heading} className="mt-1 border-b border-line pb-1.5 font-semibold sm:col-span-2">{f.heading}</h3>
        : <Field key={f.name || i} field={f} values={form.values} value={form.values[f.name]} error={form.errors[f.name]} onChange={(v) => change(f, v)} />))}
    </div>
  );
  return { ...form, grid };
}

export function FormError({ errors }) {
  return errors._form ? <p className="mb-3 rounded-[10px] bg-danger-soft px-3 py-2 text-danger-ink" role="alert">{errors._form}</p> : null;
}

export function FormModal({ title, fields, initial, onSubmit, onClose, rule, submitLabel, wide, preview }) {
  const { t } = useApp();
  const form = useForm(fields, initial);
  const submit = form.submit((data) => { if (onSubmit(data) !== false) onClose(); }, rule);
  return (
    <Overlay title={title} onClose={onClose} wide={wide}
      footer={<>
        <Button onClick={onClose}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={submit} data-testid="save">{submitLabel || t('Save')}</Button>
      </>}>
      <form onSubmit={submit} noValidate>
        <FormError errors={form.errors} />
        {form.grid}
        {preview?.(form.values)}
        <button type="submit" className="hidden" />
      </form>
    </Overlay>
  );
}
