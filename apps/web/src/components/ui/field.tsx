import { TriangleExclamationPoint } from 'lucide-react';
import type { ReactNode } from 'react';

import styles from './field.module.css';

export interface FieldControl {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

export interface FieldProps {
  id: string;
  label: string;
  help?: string;
  error?: string;
  children: (control: FieldControl) => ReactNode;
}

/** Label visible, ayuda y error junto al campo, con `aria-describedby` correcto. */
export function Field({ id, label, help, error, children }: FieldProps) {
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        'aria-invalid': Boolean(error),
      })}
      {help && !error ? (
        <p id={helpId} className={styles.help}>
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={styles.error}>
          <TriangleExclamationPoint size={14} strokeWidth={1.5} aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
