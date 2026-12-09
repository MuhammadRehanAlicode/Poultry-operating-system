// Small form-state hook with Zod validation (stands in for React Hook Form).
import { useState } from 'react';

export function useZodForm(schema, initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});

  const setValue = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => (e[name] || e._form ? { ...e, [name]: undefined, _form: undefined } : e));
  };

  /** Runs the schema, then an optional business rule returning {field: message}. */
  const submit = (onValid, rule) => (event) => {
    event?.preventDefault();
    const result = schema.safeParse(values);
    if (!result.success) {
      const next = {};
      for (const issue of result.error.issues) next[issue.path.join('.') || '_form'] ??= issue.message;
      setErrors(next);
      return;
    }
    const data = { ...values, ...result.data };
    const ruleErrors = rule?.(data);
    if (ruleErrors && Object.keys(ruleErrors).length) {
      setErrors(ruleErrors);
      return;
    }
    setErrors({});
    onValid(data);
  };

  return { values, errors, setValue, setValues, setErrors, submit };
}
