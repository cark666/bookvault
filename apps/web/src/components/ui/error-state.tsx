import { TriangleExclamationPoint } from 'lucide-react';

import { Button } from './button';
import styles from './state.module.css';

export interface ErrorStateProps {
  title: string;
  description?: string;
  onRetry: () => void;
}

export function ErrorState({ title, description, onRetry }: ErrorStateProps) {
  return (
    <div className={styles.state}>
      <TriangleExclamationPoint
        size={20}
        strokeWidth={1.5}
        className={styles.icon}
        aria-hidden="true"
      />
      <h2 className={styles.title}>{title}</h2>
      {description ? <p className={styles.description}>{description}</p> : null}
      <Button variant="secondary" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}
