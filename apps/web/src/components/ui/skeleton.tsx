import styles from './skeleton.module.css';

export interface SkeletonProps {
  className?: string;
}

/** Bloque plano de carga, sin shimmer ni pulso. */
export function Skeleton({ className }: SkeletonProps) {
  return (
    <span
      className={className ? `${styles.skeleton} ${className}` : styles.skeleton}
      aria-hidden="true"
    />
  );
}
