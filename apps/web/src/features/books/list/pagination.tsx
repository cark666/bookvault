import type { BookListResponse } from '@bookvault/shared';

import { Button } from '../../../components/ui/button';
import styles from './pagination.module.css';

export interface PaginationProps {
  meta: BookListResponse['meta'];
  onPageChange: (page: number) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export function Pagination({
  meta,
  onPageChange,
  disabled = false,
  ariaLabel = 'Paginación del catálogo',
}: PaginationProps) {
  const lastPage = Math.max(meta.totalPages, 1);

  return (
    <nav className={styles.pagination} aria-label={ariaLabel}>
      <p className="sr-only" role="status" aria-live="polite">
        Página {meta.page} de {lastPage}
      </p>
      <Button
        variant="secondary"
        onClick={() => onPageChange(meta.page - 1)}
        disabled={disabled || meta.page <= 1}
      >
        Anterior
      </Button>
      <Button
        variant="secondary"
        onClick={() => onPageChange(meta.page + 1)}
        disabled={disabled || meta.page >= meta.totalPages}
      >
        Siguiente
      </Button>
    </nav>
  );
}
