import {
  NO_ISBN_REASONS,
  type Book,
  type DiscoveryResult,
  type NoIsbnReason,
} from '@bookvault/shared';
import { Library } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router';

import { Button, buttonClassName } from '../../components/ui/button';
import { reasonLabel } from '../../lib/labels';
import type { AddState } from './use-add-discovery-result';
import styles from './add-discovery-result.module.css';

export interface AddDiscoveryResultProps {
  result: DiscoveryResult;
  state: AddState;
  disabled: boolean;
  onAdd: (result: DiscoveryResult, reason?: NoIsbnReason) => void;
}

function addedMessage(book: Book): string {
  switch (book.validation.status) {
    case 'verified':
      return 'Añadido y verificado.';
    case 'mismatch':
      return 'Añadido con discrepancia; revísalo.';
    case 'not_found':
      return 'Añadido sin registro en las fuentes; revísalo.';
    case 'no_isbn':
      return 'Añadido sin ISBN.';
    default:
      return 'Añadido.';
  }
}

/**
 * Acción de alta de un resultado. Con ISBN guarda directamente; sin ISBN pide
 * el motivo antes de enviar. Nunca decide la validación: la calcula el servidor.
 */
export function AddDiscoveryResult({
  result,
  state,
  disabled,
  onAdd,
}: AddDiscoveryResultProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<NoIsbnReason | null>(null);
  const reasonName = `discovery-reason-${useId()}`;

  if (state.status === 'pending') {
    return (
      <Button variant="secondary" disabled aria-busy="true">
        Añadiendo…
      </Button>
    );
  }

  if (state.status === 'added') {
    return (
      <div className={styles.status} role="status" aria-live="polite">
        <p>{addedMessage(state.book)}</p>
        <Link to={`/books/${state.book.id}`} className={buttonClassName('ghost')}>
          Ver ficha
        </Link>
      </div>
    );
  }

  if (state.status === 'duplicate') {
    return (
      <span className={styles.duplicate}>
        <Library size={12} strokeWidth={1.5} aria-hidden="true" />
        Ya en tu biblioteca
      </span>
    );
  }

  if (state.status === 'error') {
    return (
      <div className={styles.error} role="alert">
        <p>{state.message}</p>
        {state.retryable ? (
          <Button
            variant="secondary"
            onClick={() => onAdd(result, reason ?? undefined)}
            disabled={disabled}
          >
            Reintentar
          </Button>
        ) : null}
      </div>
    );
  }

  if (result.isbn13) {
    return (
      <Button variant="secondary" onClick={() => onAdd(result)} disabled={disabled}>
        Añadir
      </Button>
    );
  }

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)} disabled={disabled}>
        Añadir sin ISBN
      </Button>
    );
  }

  return (
    <fieldset className={styles.reasons}>
      <legend className={styles.legend}>Motivo para no tener ISBN</legend>
      {NO_ISBN_REASONS.map((value, index) => (
        <label key={value} className={styles.reason}>
          <input
            type="radio"
            name={reasonName}
            value={value}
            checked={reason === value}
            onChange={() => setReason(value)}
            autoFocus={index === 0}
          />
          {reasonLabel(value)}
        </label>
      ))}
      <div className={styles.reasonActions}>
        <Button
          onClick={() => {
            if (reason) {
              onAdd(result, reason);
            }
          }}
          disabled={!reason || disabled}
        >
          Añadir sin ISBN
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setReason(null);
          }}
        >
          Cancelar
        </Button>
      </div>
    </fieldset>
  );
}
