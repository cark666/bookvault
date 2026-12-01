import type { BookValidation, NoIsbnReason } from '@bookvault/shared';

import { StatusBadge } from '../../../components/ui/badge';
import { formatCheckedAt } from '../../../lib/format';
import { reasonLabel } from '../../../lib/labels';
import { DifferencesList } from './differences-list';
import styles from './validation-summary.module.css';

export interface ValidationSummaryProps {
  validation: BookValidation;
  noIsbnReason?: NoIsbnReason;
}

function StatusMessage({ validation }: { validation: BookValidation }) {
  switch (validation.status) {
    case 'verified':
      return <p className={styles.message}>El registro coincide con los datos guardados.</p>;
    case 'mismatch':
      return (
        <p className={styles.message}>Hay diferencias entre el registro y los datos guardados.</p>
      );
    case 'not_found':
      return (
        <p className={styles.message}>
          No se encontró en las fuentes consultadas. Los datos guardados se conservan.
        </p>
      );
    case 'no_isbn':
      return null;
  }
}

export function ValidationSummary({ validation, noIsbnReason }: ValidationSummaryProps) {
  return (
    <section className={styles.card} aria-labelledby="validation-title">
      <div className={styles.header}>
        <h2 id="validation-title" className={styles.title}>
          Validación
        </h2>
        <StatusBadge status={validation.status} />
      </div>
      <p className={styles.date}>Comprobado el {formatCheckedAt(validation.checkedAt)}</p>

      {validation.status === 'no_isbn' ? (
        <p className={styles.message}>
          {noIsbnReason ? `Sin ISBN: ${reasonLabel(noIsbnReason)}.` : 'Sin ISBN.'} Los datos se
          guardaron tal cual.
        </p>
      ) : (
        <StatusMessage validation={validation} />
      )}

      {validation.status === 'verified' || validation.status === 'mismatch' ? (
        <DifferencesList differences={validation.differences} />
      ) : null}
    </section>
  );
}
