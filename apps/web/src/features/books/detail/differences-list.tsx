import type { IsbnDifference } from '@bookvault/shared';

import { differenceFieldLabel } from '../../../lib/labels';
import styles from './differences-list.module.css';

export interface DifferencesListProps {
  differences: IsbnDifference[];
}

/** Diferencias como pares etiqueta/valor; en móvil se apilan sin scroll horizontal. */
export function DifferencesList({ differences }: DifferencesListProps) {
  if (differences.length === 0) {
    return null;
  }

  return (
    <dl className={styles.list}>
      {differences.map((difference) => (
        <div className={styles.row} key={difference.field}>
          <dt className={styles.field}>{differenceFieldLabel(difference.field)}</dt>
          <dd className={styles.values}>
            <span className={styles.value}>
              <span className={styles.valueLabel}>Enviado</span>
              {difference.submitted}
            </span>
            <span className={styles.value}>
              <span className={styles.valueLabel}>Registro</span>
              {difference.registry}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
