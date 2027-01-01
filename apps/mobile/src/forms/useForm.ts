import { useState } from 'react';
import type { z } from 'zod';
import { ApiError } from '@/api/client';
import { strings } from '@/i18n/en';

type Errors<Values> = Partial<Record<keyof Values, string>>;

const fieldText = (key: string): string => (strings.fieldErrors as Record<string, string>)[key] ?? strings.errors.unexpected;

/** The first problem of each field, from `{ path, message }` pairs. */
function toErrors<Values>(issues: { path: string; message: string }[]): Errors<Values> {
  const errors: Record<string, string> = {};
  for (const { path, message } of issues) errors[path] ??= fieldText(message);
  return errors as Errors<Values>;
}

/** Form values checked with the same schema the API uses. */
export function useForm<Values extends object, Output>(schema: z.ZodType<Output>, initial: Values) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors<Values>>({});

  return {
    values,
    errors,
    set<Name extends keyof Values>(name: Name, value: Values[Name]) {
      setValues((current) => ({ ...current, [name]: value }));
      setErrors((current) => ({ ...current, [name]: undefined }));
    },
    /** The cleaned values, or null after marking the wrong fields. */
    check(): Output | null {
      const result = schema.safeParse(values);
      if (result.success) return result.data;
      setErrors(toErrors(result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message }))));
      return null;
    },
    /** Marks the fields the server refused. */
    showServerErrors(error: unknown) {
      if (error instanceof ApiError) setErrors(toErrors(error.details));
    },
  };
}
