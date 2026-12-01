import type { BookSummary } from '@bookvault/shared';
import { Pencil } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router';

import { StatusBadge } from '../../../components/ui/badge';
import { buttonClassName } from '../../../components/ui/button';
import { Cover } from '../../../components/ui/cover';
import { formatAuthors, formatIsbn } from '../../../lib/format';
import { DeleteBookAction } from './delete-book-action';
import styles from './book-row.module.css';

export interface BookRowProps {
  book: BookSummary;
  onDeleted: (book: BookSummary) => void;
}

/**
 * Fila del catálogo. El título es un enlace real (teclado y lector de pantalla);
 * pulsar el resto de la fila navega igual, y las acciones no disparan la ficha.
 */
export function BookRow({ book, onDeleted }: BookRowProps) {
  const navigate = useNavigate();
  const detailPath = `/books/${book.id}`;

  const handleRowClick = (event: MouseEvent<HTMLLIElement>) => {
    if ((event.target as HTMLElement).closest('a, button')) {
      return;
    }

    navigate(detailPath);
  };

  return (
    <li className={styles.row} onClick={handleRowClick}>
      <div className={styles.main}>
        <Cover title={book.title} coverUrl={book.coverUrl} />
        <div className={styles.text}>
          <Link to={detailPath} className={styles.title}>
            {book.title}
          </Link>
          <span className={styles.authors}>{formatAuthors(book.authors)}</span>
          {book.isbn13 ? <span className={styles.isbn}>{formatIsbn(book.isbn13)}</span> : null}
        </div>
      </div>
      <div className={styles.meta}>
        <StatusBadge status={book.validation.status} />
      </div>
      <div className={styles.actions}>
        <Link
          to={`${detailPath}/edit`}
          className={buttonClassName('ghost', styles.iconButton)}
          aria-label={`Editar ${book.title}`}
        >
          <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />
        </Link>
        <DeleteBookAction book={book} onDeleted={onDeleted} />
      </div>
    </li>
  );
}
