import type { DiscoveryResult } from '@bookvault/shared';
import { Library } from 'lucide-react';
import type { ReactNode } from 'react';

import { Cover } from '../../components/ui/cover';
import { formatAuthors, formatIsbn } from '../../lib/format';
import { providerLabel } from '../../lib/labels';
import styles from './discovery-result-row.module.css';

export interface DiscoveryResultRowProps {
  result: DiscoveryResult;
  action?: ReactNode;
}

/**
 * Fila de resultado externo. El título no es un enlace porque el libro todavía
 * no existe en la biblioteca; la acción de alta llega desde la página.
 */
export function DiscoveryResultRow({ result, action }: DiscoveryResultRowProps) {
  const details = [
    result.publishedYear !== undefined ? String(result.publishedYear) : undefined,
    result.publisher,
  ]
    .filter((value): value is string => Boolean(value))
    .join(' · ');
  const providers = result.providers.map(providerLabel).join(' · ');

  return (
    <li className={styles.row}>
      <div className={styles.main}>
        <Cover title={result.title} coverUrl={result.coverUrl} />
        <div className={styles.text}>
          <span className={styles.title}>{result.title}</span>
          <span className={styles.authors}>{formatAuthors(result.authors)}</span>
          {details ? <span className={styles.details}>{details}</span> : null}
          {result.isbn13 ? (
            <span className={styles.isbn}>{formatIsbn(result.isbn13)}</span>
          ) : null}
        </div>
      </div>
      <div className={styles.side}>
        <span className={styles.providers}>{providers}</span>
        {result.alreadyInLibrary ? (
          <span className={styles.duplicate}>
            <Library size={12} strokeWidth={1.5} aria-hidden="true" />
            Ya en tu biblioteca
          </span>
        ) : null}
        {action ? <div className={styles.action}>{action}</div> : null}
      </div>
    </li>
  );
}
