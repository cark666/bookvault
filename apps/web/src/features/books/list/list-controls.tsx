import {
  BOOK_MAX_SEARCH_LENGTH,
  BOOK_SORT_VALUES,
  SAVED_VALIDATION_STATUSES,
  type BookSort,
  type SavedValidationStatus,
} from '@bookvault/shared';
import type { RefObject } from 'react';

import { Button } from '../../../components/ui/button';
import { statusLabel } from '../../../lib/labels';
import styles from './list-controls.module.css';

const SORT_LABELS: Record<BookSort, string> = {
  created_desc: 'Más recientes',
  created_asc: 'Más antiguos',
  title_asc: 'Título A–Z',
  title_desc: 'Título Z–A',
  year_desc: 'Año descendente',
  year_asc: 'Año ascendente',
};

export interface ListControlsProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  status: SavedValidationStatus | undefined;
  onStatusChange: (status: SavedValidationStatus | undefined) => void;
  sort: BookSort;
  onSortChange: (sort: BookSort) => void;
  showClear: boolean;
  onClear: () => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
}

/**
 * Buscador, filtro y orden. La búsqueda solo se envía al pulsar «Buscar» o
 * Enter, nunca en cada pulsación.
 */
export function ListControls({
  searchValue,
  onSearchChange,
  onSearchSubmit,
  status,
  onStatusChange,
  sort,
  onSortChange,
  showClear,
  onClear,
  searchInputRef,
}: ListControlsProps) {
  return (
    <div className={styles.controls}>
      <form
        className={styles.search}
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          onSearchSubmit();
        }}
      >
        <label className={styles.label} htmlFor="catalog-search">
          Buscar
        </label>
        <div className={styles.searchRow}>
          <input
            ref={searchInputRef}
            id="catalog-search"
            className={styles.input}
            type="search"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Título, autoría o ISBN"
            maxLength={BOOK_MAX_SEARCH_LENGTH}
            autoComplete="off"
          />
          <Button type="submit" variant="secondary">
            Buscar
          </Button>
        </div>
      </form>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="catalog-status">
          Estado
        </label>
        <select
          id="catalog-status"
          className={styles.select}
          value={status ?? ''}
          onChange={(event) =>
            onStatusChange(
              event.target.value === '' ? undefined : (event.target.value as SavedValidationStatus),
            )
          }
        >
          <option value="">Todos</option>
          {SAVED_VALIDATION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {statusLabel(value)}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="catalog-sort">
          Orden
        </label>
        <select
          id="catalog-sort"
          className={styles.select}
          value={sort}
          onChange={(event) => onSortChange(event.target.value as BookSort)}
        >
          {BOOK_SORT_VALUES.map((value) => (
            <option key={value} value={value}>
              {SORT_LABELS[value]}
            </option>
          ))}
        </select>
      </div>

      {showClear ? (
        <Button variant="ghost" onClick={onClear} className={styles.clear}>
          Limpiar filtros
        </Button>
      ) : null}
    </div>
  );
}
