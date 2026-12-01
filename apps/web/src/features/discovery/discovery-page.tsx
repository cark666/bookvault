import { DISCOVERY_SEARCH_MODES, type DiscoveryMode } from '@bookvault/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { Button } from '../../components/ui/button';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { Field } from '../../components/ui/field';
import { Input } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { ApiError, messageForApiError } from '../../lib/api-error';
import { formatCount } from '../../lib/format';
import { useDocumentTitle } from '../../lib/use-document-title';
import { DiscoveryResultRow } from './discovery-result-row';
import { AddDiscoveryResult } from './add-discovery-result';
import { resultKey } from './add-payload';
import { useAddDiscoveryResult } from './use-add-discovery-result';
import {
  maxDiscoveryQueryLength,
  parseDiscoverySearchParams,
  toDiscoveryQuery,
  toDiscoverySearchParams,
} from './discovery-query';
import { useDiscoverySearch } from './use-discovery';
import { Pagination } from '../books/list/pagination';
import styles from './discovery-page.module.css';

const MODE_LABELS: Record<DiscoveryMode, string> = {
  title: 'Título',
  author: 'Autoría',
  isbn: 'ISBN',
};

const MODE_PLACEHOLDERS: Record<DiscoveryMode, string> = {
  title: 'El nombre de la rosa',
  author: 'Umberto Eco',
  isbn: '9788426418197',
};

const SKELETON_ROWS = 6;

function discoveryErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'providers_unavailable') {
    return 'No se pudo completar la búsqueda porque las fuentes no responden. Vuelve a intentarlo en unos minutos.';
  }

  return messageForApiError(error);
}

function DiscoverySkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Buscando libros…</span>
      <ul className={styles.list} aria-hidden="true">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <li key={index} className={styles.skeletonRow}>
            <Skeleton className={styles.skeletonCover} />
            <span className={styles.skeletonText}>
              <Skeleton className={styles.skeletonTitle} />
              <Skeleton className={styles.skeletonLine} />
            </span>
            <Skeleton className={styles.skeletonBadge} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Búsqueda externa. La URL es la fuente de verdad de `q`, `by` y `page`; el
 * formulario solo envía al pulsar «Buscar» o Enter, nunca por pulsación.
 */
export function DiscoveryPage() {
  useDocumentTitle('Buscar libros');

  const [searchParams, setSearchParams] = useSearchParams();
  const state = useMemo(() => parseDiscoverySearchParams(searchParams), [searchParams]);
  const query = useMemo(() => toDiscoveryQuery(state), [state]);
  const [searchInput, setSearchInput] = useState(state.q);
  const [searchError, setSearchError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);
  const { data, error, isPending, isError, isFetching, refetch } = useDiscoverySearch(query);
  const add = useAddDiscoveryResult();

  // El campo sigue a atrás/adelante y a la normalización de la URL.
  useEffect(() => {
    setSearchInput(state.q);
  }, [state.q]);

  // Descarta parámetros inválidos sin añadir entradas al historial.
  useEffect(() => {
    const canonical = toDiscoverySearchParams(state).toString();

    if (canonical !== searchParams.toString()) {
      setSearchParams(canonical, { replace: true });
    }
  }, [state, searchParams, setSearchParams]);

  // Si la página pedida ya no existe, se corrige a la que devolvió el servidor.
  useEffect(() => {
    if (!data || isFetching) {
      return;
    }

    if (state.page !== data.meta.page) {
      setSearchParams(toDiscoverySearchParams({ ...state, page: data.meta.page }), {
        replace: true,
      });
    }
  }, [data, isFetching, state, setSearchParams]);

  const submit = () => {
    const term = searchInput.trim();

    if (term === '') {
      setSearchError('Escribe un título, una autoría o un ISBN.');
      inputRef.current?.focus();
      return;
    }

    setSearchError(undefined);
    setSearchParams(
      toDiscoverySearchParams({
        ...state,
        q: term.slice(0, maxDiscoveryQueryLength(state.by)),
        page: 1,
      }),
    );
  };

  const changeMode = (by: DiscoveryMode) => {
    setSearchError(undefined);
    setSearchParams(toDiscoverySearchParams({ ...state, by, page: 1 }));
  };

  const changePage = (page: number) => {
    setSearchParams(toDiscoverySearchParams({ ...state, page }));
  };

  const showInitial = query === null;
  const showPending = query !== null && isPending;
  const showError = query !== null && isError;
  const showEmpty =
    query !== null && !isPending && !isError && data !== undefined && data.meta.total === 0;
  const showResults =
    query !== null && !isPending && !isError && data !== undefined && data.meta.total > 0;
  const label = MODE_LABELS[state.by];

  return (
    <section
      className={styles.page}
      aria-labelledby="discovery-title"
      aria-busy={isFetching}
    >
      <header className={styles.header}>
        <h1 id="discovery-title" className={styles.title}>
          Buscar libros
        </h1>
        <p className={styles.subtitle}>
          Busca en Open Library y Google Books y añade lo que te interese.
        </p>
      </header>

      <form
        className={styles.form}
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className={styles.mode}>
          <Field id="discovery-mode" label="Buscar por">
            {(controlProps) => (
              <select
                {...controlProps}
                className={styles.select}
                value={state.by}
                onChange={(event) => changeMode(event.target.value as DiscoveryMode)}
              >
                {DISCOVERY_SEARCH_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {MODE_LABELS[mode]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <div className={styles.query}>
          <Field
            id="discovery-query"
            label={label}
            help="La búsqueda se envía al pulsar Buscar; se consultan ambas fuentes."
            error={searchError}
          >
            {(controlProps) => (
              <Input
                {...controlProps}
                ref={inputRef}
                type="search"
                value={searchInput}
                placeholder={MODE_PLACEHOLDERS[state.by]}
                maxLength={maxDiscoveryQueryLength(state.by)}
                autoComplete="off"
                onChange={(event) => {
                  setSearchInput(event.target.value);
                  setSearchError(undefined);
                }}
              />
            )}
          </Field>
        </div>

        <Button type="submit" disabled={isFetching} aria-busy={isFetching} className={styles.submit}>
          {isFetching ? 'Buscando…' : 'Buscar'}
        </Button>
      </form>

      <p className="sr-only" role="status" aria-live="polite">
        {data
          ? `${formatCount(
              {
                from: (data.meta.page - 1) * data.meta.limit + 1,
                to: Math.min(data.meta.page * data.meta.limit, data.meta.total),
              },
              data.meta.total,
            )} resultados`
          : ''}
      </p>

      {showInitial ? (
        <EmptyState
          title="Busca en las fuentes"
          description="Busca por título, autoría o ISBN para empezar."
        />
      ) : null}

      {showPending ? <DiscoverySkeleton /> : null}

      {showError ? (
        <ErrorState
          title="No se pudo completar la búsqueda."
          description={discoveryErrorMessage(error)}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : null}

      {showEmpty ? (
        <EmptyState
          title="No hay resultados"
          description="Prueba con otro título, otra autoría u otro ISBN."
        />
      ) : null}

      {showResults && data ? (
        <>
          <p className={styles.count}>
            {formatCount(
              {
                from: (data.meta.page - 1) * data.meta.limit + 1,
                to: Math.min(data.meta.page * data.meta.limit, data.meta.total),
              },
              data.meta.total,
            )}
          </p>

          {data.meta.truncated || data.meta.degraded ? (
            <div className={styles.notices}>
              {data.meta.truncated ? (
                <p className={styles.notice} role="status">
                  Hay más resultados en las fuentes; afina la búsqueda.
                </p>
              ) : null}
              {data.meta.degraded ? (
                <p className={styles.notice} role="status">
                  Una fuente no respondió; los resultados pueden estar incompletos.
                </p>
              ) : null}
            </div>
          ) : null}

          <ul className={styles.list}>
            {data.data.map((result) => (
              <DiscoveryResultRow
                key={resultKey(result)}
                result={result}
                action={
                  result.alreadyInLibrary ? undefined : (
                    <AddDiscoveryResult
                      result={result}
                      state={add.stateFor(result)}
                      disabled={add.isAdding}
                      onAdd={(item, reason) => {
                        void add.add(item, reason);
                      }}
                    />
                  )
                }
              />
            ))}
          </ul>

          <Pagination
            meta={data.meta}
            onPageChange={changePage}
            disabled={isFetching}
            ariaLabel="Paginación de la búsqueda"
          />
        </>
      ) : null}
    </section>
  );
}
