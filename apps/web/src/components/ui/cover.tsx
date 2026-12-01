import { useState } from 'react';

import styles from './cover.module.css';

export type CoverSize = 'row' | 'detail';

export interface CoverProps {
  title: string;
  coverUrl?: string;
  size?: CoverSize;
}

/**
 * Portada con sustituto monocromo cuando no hay imagen o falla la carga.
 * El sustituto es decorativo: el título siempre está al lado como texto.
 */
export function Cover({ title, coverUrl, size = 'row' }: CoverProps) {
  const [failed, setFailed] = useState(false);
  const className = `${styles.cover} ${styles[size]}`;

  if (coverUrl && !failed) {
    return (
      <span className={className}>
        <img
          className={styles.image}
          src={coverUrl}
          alt={`Portada de ${title}`}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  return (
    <span className={className} aria-hidden="true">
      <span className={styles.fallback}>{title.trim().charAt(0).toUpperCase() || '?'}</span>
    </span>
  );
}
