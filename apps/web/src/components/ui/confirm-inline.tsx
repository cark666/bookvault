import { useEffect, useRef, type ReactNode } from 'react';

import { Button } from './button';
import styles from './confirm-inline.module.css';

export interface ConfirmInlineProps {
  question: string;
  confirmLabel: string;
  cancelLabel?: string;
  isPending?: boolean;
  pendingLabel?: string;
  errorMessage?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

/** Confirmación sin modal: el foco va al botón de confirmar y Escape cancela. */
export function ConfirmInline({
  question,
  confirmLabel,
  cancelLabel = 'Cancelar',
  isPending = false,
  pendingLabel = 'Eliminando…',
  errorMessage,
  onConfirm,
  onCancel,
  children,
}: ConfirmInlineProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmRef.current?.focus();
  }, []);

  return (
    <div
      className={styles.confirm}
      role="group"
      aria-label={question}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !isPending) {
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <p className={styles.question}>{question}</p>
      {children}
      <Button
        ref={confirmRef}
        variant="secondary"
        onClick={onConfirm}
        disabled={isPending}
        aria-busy={isPending}
      >
        {isPending ? pendingLabel : confirmLabel}
      </Button>
      <Button variant="ghost" onClick={onCancel} disabled={isPending}>
        {cancelLabel}
      </Button>
      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
    </div>
  );
}
