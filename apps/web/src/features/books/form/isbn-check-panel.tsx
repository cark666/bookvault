import type { IsbnCandidate, IsbnValidateResponse } from '@bookvault/shared';
import { TriangleExclamationPoint } from 'lucide-react';

import { Button } from '../../../components/ui/button';
import { ApiError, messageForApiError } from '../../../lib/api-error';
import { formatAuthors } from '../../../lib/format';
import { statusIcon, statusLabel } from '../../../lib/labels';
import { DifferencesList } from '../detail/differences-list';
import { CandidatesList } from './candidates-list';
import styles from './isbn-check-panel.module.css';

type PanelStatus = 'verified' | 'mismatch' | 'not_found' | 'invalid_isbn';

/** El contrato comparte la forma de `verified` y `mismatch`; el estado distingue el caso. */
type MatchResult = Extract<IsbnValidateResponse, { status: 'verified' | 'mismatch' }>;

export interface IsbnCheckPanelProps {
  response: IsbnValidateResponse | null;
  error: Error | null;
  isChecking: boolean;
  isStale: boolean;
  onCheck: () => void;
  onUseRegistry: () => void;
  onKeepMine: () => void;
  onSelectCandidate: (candidate: IsbnCandidate) => void;
}

function StatusLine({ status, message }: { status: PanelStatus; message: string }) {
  const Icon = statusIcon(status);

  return (
    <p className={styles.status}>
      <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
      <span className={styles.statusLabel}>{statusLabel(status)}</span>
      <span className={styles.statusText}>{message}</span>
    </p>
  );
}

function VerifiedResult({
  response,
  isStale,
  onUseRegistry,
}: {
  response: MatchResult;
  isStale: boolean;
  onUseRegistry: () => void;
}) {
  return (
    <>
      <StatusLine status="verified" message="El registro coincide con los datos enviados." />
      <div className={styles.registry}>
        <p className={styles.registryTitle}>{response.registryTitle}</p>
        <p className={styles.registryAuthors}>{formatAuthors(response.registryAuthors)}</p>
      </div>
      <DifferencesList differences={response.differences} />
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onUseRegistry} disabled={isStale}>
          Completar con el registro
        </Button>
      </div>
    </>
  );
}

function MismatchResult({
  response,
  isStale,
  onUseRegistry,
  onKeepMine,
}: {
  response: MatchResult;
  isStale: boolean;
  onUseRegistry: () => void;
  onKeepMine: () => void;
}) {
  return (
    <>
      <StatusLine
        status="mismatch"
        message="Hay diferencias entre el registro y los datos enviados."
      />
      <DifferencesList differences={response.differences} />
      <div className={styles.actions}>
        <Button onClick={onUseRegistry} disabled={isStale}>
          Usar datos del registro
        </Button>
        <Button variant="ghost" onClick={onKeepMine}>
          Mantener los míos
        </Button>
      </div>
    </>
  );
}

function NotFoundResult({
  response,
  isStale,
  onSelectCandidate,
}: {
  response: Extract<IsbnValidateResponse, { status: 'not_found' }>;
  isStale: boolean;
  onSelectCandidate: (candidate: IsbnCandidate) => void;
}) {
  return (
    <>
      <StatusLine
        status="not_found"
        message="No se encontró en las fuentes consultadas. Puedes guardar el libro o completar los datos desde un candidato."
      />
      <CandidatesList
        candidates={response.candidates}
        disabled={isStale}
        onSelect={onSelectCandidate}
      />
    </>
  );
}

/**
 * Panel de comprobación del ISBN. El botón es la única acción que consulta la
 * API y el resultado se anuncia con `aria-live`; un resultado obsoleto no se
 * puede aplicar sin volver a comprobar.
 */
export function IsbnCheckPanel({
  response,
  error,
  isChecking,
  isStale,
  onCheck,
  onUseRegistry,
  onKeepMine,
  onSelectCandidate,
}: IsbnCheckPanelProps) {
  const invalidIsbn = error instanceof ApiError && error.code === 'invalid_isbn';
  const visibleResponse = response?.status === 'no_isbn' ? null : response;

  return (
    <section className={styles.panel} aria-label="Comprobación de ISBN">
      <div className={styles.toolbar}>
        <Button variant="secondary" onClick={onCheck} disabled={isChecking} aria-busy={isChecking}>
          {isChecking ? 'Comprobando…' : 'Comprobar ISBN'}
        </Button>
        <p className={styles.hint}>
          Requiere título e ISBN. La comprobación es de mejor esfuerzo contra registros públicos.
        </p>
      </div>

      <div className={styles.result} aria-live="polite" aria-atomic="true">
        {isChecking ? <p className={styles.message}>Comprobando el ISBN…</p> : null}

        {!isChecking && error && invalidIsbn ? (
          <StatusLine status="invalid_isbn" message={messageForApiError(error)} />
        ) : null}

        {!isChecking && error && !invalidIsbn ? (
          <>
            <p className={styles.error}>
              <TriangleExclamationPoint size={16} strokeWidth={1.5} aria-hidden="true" />
              {messageForApiError(error)}
            </p>
            <div className={styles.actions}>
              <Button variant="secondary" onClick={onCheck}>
                Reintentar
              </Button>
            </div>
          </>
        ) : null}

        {!isChecking && visibleResponse?.status === 'verified' ? (
          <VerifiedResult
            response={visibleResponse}
            isStale={isStale}
            onUseRegistry={onUseRegistry}
          />
        ) : null}

        {!isChecking && visibleResponse?.status === 'mismatch' ? (
          <MismatchResult
            response={visibleResponse}
            isStale={isStale}
            onUseRegistry={onUseRegistry}
            onKeepMine={onKeepMine}
          />
        ) : null}

        {!isChecking && visibleResponse?.status === 'not_found' ? (
          <NotFoundResult
            response={visibleResponse}
            isStale={isStale}
            onSelectCandidate={onSelectCandidate}
          />
        ) : null}

        {!isChecking && visibleResponse && isStale ? (
          <p className={styles.stale}>
            Los datos han cambiado desde la comprobación. Vuelve a comprobar el ISBN para aplicar el
            resultado.
          </p>
        ) : null}
      </div>
    </section>
  );
}
