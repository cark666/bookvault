import type { IsbnCandidate } from '@bookvault/shared';

import { Button } from '../../../components/ui/button';
import { formatAuthors, formatScore } from '../../../lib/format';
import { providerLabel } from '../../../lib/labels';
import styles from './candidates-list.module.css';

export interface CandidatesListProps {
  candidates: IsbnCandidate[];
  disabled?: boolean;
  onSelect: (candidate: IsbnCandidate) => void;
}

/** Hasta cinco candidatos ordenados por puntuación; elegir uno completa solo vacíos. */
export function CandidatesList({ candidates, disabled = false, onSelect }: CandidatesListProps) {
  if (candidates.length === 0) {
    return <p className={styles.empty}>No hay ediciones alternativas para este ISBN.</p>;
  }

  const ordered = [...candidates].sort((left, right) => right.score - left.score);

  return (
    <ul className={styles.list} aria-label="Candidatos">
      {ordered.map((candidate, index) => {
        const details = [candidate.publishedYear?.toString(), candidate.publisher].filter(
          (value): value is string => Boolean(value),
        );

        return (
          <li
            key={`${candidate.provider}-${candidate.isbn13 ?? candidate.title}-${index}`}
            className={styles.item}
          >
            <div className={styles.info}>
              <p className={styles.title}>{candidate.title}</p>
              <p className={styles.meta}>{formatAuthors(candidate.authors)}</p>
              {details.length > 0 ? <p className={styles.meta}>{details.join(' · ')}</p> : null}
              <p className={styles.source}>
                {providerLabel(candidate.provider)} · {formatScore(candidate.score)}
              </p>
            </div>
            <Button
              variant="secondary"
              aria-label={`Usar el candidato ${candidate.title}`}
              disabled={disabled}
              onClick={() => onSelect(candidate)}
            >
              Usar este candidato
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
