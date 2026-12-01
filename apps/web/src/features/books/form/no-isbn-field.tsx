import { NO_ISBN_REASONS } from '@bookvault/shared';
import type { UseFormRegister } from 'react-hook-form';

import { reasonLabel } from '../../../lib/labels';
import type { BookFormValues } from './form-values';
import styles from './no-isbn-field.module.css';

export interface NoIsbnFieldProps {
  checked: boolean;
  onToggle: (checked: boolean) => void;
  register: UseFormRegister<BookFormValues>;
  error?: string;
}

/** Interruptor y motivo de ausencia de ISBN; el motivo no se deduce nunca. */
export function NoIsbnField({ checked, onToggle, register, error }: NoIsbnFieldProps) {
  return (
    <div className={styles.wrapper}>
      <div className={styles.switchRow}>
        <input
          id="book-no-isbn"
          className={styles.switch}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(event) => onToggle(event.target.checked)}
          aria-describedby={error ? 'book-no-isbn-error' : undefined}
        />
        <label htmlFor="book-no-isbn" className={styles.switchLabel}>
          Este libro no tiene ISBN
        </label>
      </div>

      {checked ? (
        <fieldset className={styles.reasons}>
          <legend className={styles.legend}>Motivo</legend>
          {NO_ISBN_REASONS.map((reason) => (
            <label key={reason} className={styles.reason}>
              <input type="radio" value={reason} {...register('noIsbnReason')} />
              {reasonLabel(reason)}
            </label>
          ))}
        </fieldset>
      ) : null}

      {error ? (
        <p id="book-no-isbn-error" className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
