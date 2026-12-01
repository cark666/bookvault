import type { SavedValidationStatus } from '@bookvault/shared';

import { statusIcon, statusLabel } from '../../lib/labels';
import styles from './badge.module.css';

export interface StatusBadgeProps {
  status: SavedValidationStatus;
}

/** Estado de validación: siempre icono + texto, nunca solo color. */
export function StatusBadge({ status }: StatusBadgeProps) {
  const Icon = statusIcon(status);

  return (
    <span className={styles.badge}>
      <Icon size={12} strokeWidth={1.5} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}
