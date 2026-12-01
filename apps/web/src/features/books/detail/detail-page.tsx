import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import { Button, buttonClassName } from '../../../components/ui/button';
import { ConfirmInline } from '../../../components/ui/confirm-inline';
import { Cover } from '../../../components/ui/cover';
import { ErrorState } from '../../../components/ui/error-state';
import { Skeleton } from '../../../components/ui/skeleton';
import { ApiError, messageForApiError } from '../../../lib/api-error';
import { isValidBookId } from '../../../lib/book-id';
import { flashOf } from '../../../lib/flash';
import { formatAuthors, formatDate, formatIsbn } from '../../../lib/format';
import { useDocumentTitle } from '../../../lib/use-document-title';
import { useBook, useDeleteBook } from '../use-books';
import { ValidationSummary } from './validation-summary';
import styles from './detail-page.module.css';

function DetailNotFound() {
  return (
    <section className={styles.state}>
      <h1 className={styles.stateTitle}>Este libro no existe</h1>
      <p className={styles.stateText}>Puede que se haya eliminado.</p>
      <Link to="/" className={buttonClassName('secondary')}>
        Volver a la biblioteca
      </Link>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Cargando libro…</span>
      <div className={styles.article} aria-hidden="true">
        <Skeleton className={styles.skeletonCover} />
        <div className={styles.skeletonText}>
          <Skeleton className={styles.skeletonTitle} />
          <Skeleton className={styles.skeletonLine} />
          <Skeleton className={styles.skeletonLineShort} />
          <Skeleton className={styles.skeletonBlock} />
          <Skeleton className={styles.skeletonBlock} />
        </div>
      </div>
    </div>
  );
}

export function DetailPage() {
  const { id } = useParams<{ id: string }>();
  const validId = isValidBookId(id);
  const bookQuery = useBook(validId && id ? id : null);
  const book = bookQuery.data;
  useDocumentTitle(book?.title ?? 'Ficha del libro');

  const navigate = useNavigate();
  const location = useLocation();
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(false);
  const mutation = useDeleteBook();

  // Al cerrar la confirmación, el botón «Eliminar» vuelve a montarse: se le
  // devuelve el foco para no dejarlo en el cuerpo.
  useEffect(() => {
    if (!confirming && restoreFocusRef.current) {
      restoreFocusRef.current = false;
      deleteButtonRef.current?.focus();
    }
  }, [confirming]);

  const cancelDelete = () => {
    restoreFocusRef.current = true;
    setConfirming(false);
    setDeleteError(null);
  };

  // Anuncia y consume el aviso que llega tras crear o guardar (una sola vez).
  useEffect(() => {
    const message = flashOf(location.state);

    if (!message) {
      return;
    }

    setFlash(message);
    navigate(
      { pathname: location.pathname, search: location.search },
      { replace: true, state: null },
    );
  }, [location, navigate]);

  const leaveAfterDelete = (title: string) => {
    navigate('/', { state: { flash: `Libro eliminado: ${title}` } });
  };

  const confirmDelete = () => {
    if (!book) {
      return;
    }

    setDeleteError(null);
    mutation.mutate(book.id, {
      onSuccess: () => leaveAfterDelete(book.title),
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'book_not_found') {
          leaveAfterDelete(book.title);
          return;
        }

        setDeleteError(messageForApiError(error));
      },
    });
  };

  if (!validId) {
    return <DetailNotFound />;
  }

  if (bookQuery.isPending) {
    return <DetailSkeleton />;
  }

  if (bookQuery.isError) {
    if (bookQuery.error instanceof ApiError && bookQuery.error.code === 'book_not_found') {
      return <DetailNotFound />;
    }

    return (
      <ErrorState
        title="No se pudo cargar el libro."
        description={messageForApiError(bookQuery.error)}
        onRetry={() => {
          void bookQuery.refetch();
        }}
      />
    );
  }

  if (!book) {
    return <DetailNotFound />;
  }

  return (
    <article className={styles.page}>
      {flash ? (
        <p className={styles.flash} role="status">
          {flash}
        </p>
      ) : null}
      <div className={styles.article}>
        <Cover size="detail" title={book.title} coverUrl={book.coverUrl} />
        <div className={styles.content}>
          <header className={styles.header}>
            <h1 className={styles.title}>{book.title}</h1>
            <p className={styles.authors}>{formatAuthors(book.authors)}</p>
            <div className={styles.meta}>
              {book.isbn13 ? (
                <span className={styles.isbn}>ISBN {formatIsbn(book.isbn13)}</span>
              ) : null}
              {book.publishedYear ? <span>{book.publishedYear}</span> : null}
              {book.publisher ? <span>{book.publisher}</span> : null}
            </div>
          </header>

          {book.synopsis ? (
            <section aria-labelledby="synopsis-title">
              <h2 id="synopsis-title" className={styles.sectionTitle}>
                Sinopsis
              </h2>
              <div className={styles.prose}>
                {book.synopsis.split(/\n{2,}/).map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </section>
          ) : null}

          <ValidationSummary validation={book.validation} noIsbnReason={book.noIsbnReason} />

          <dl className={styles.dates}>
            <div>
              <dt>Alta</dt>
              <dd>{formatDate(book.createdAt)}</dd>
            </div>
            <div>
              <dt>Actualizado</dt>
              <dd>{formatDate(book.updatedAt)}</dd>
            </div>
          </dl>

          <div className={styles.actions}>
            <Link to={`/books/${book.id}/edit`} className={buttonClassName('secondary')}>
              Editar
            </Link>
            {!confirming ? (
              <Button
                ref={deleteButtonRef}
                variant="ghost"
                onClick={() => {
                  setDeleteError(null);
                  setConfirming(true);
                }}
              >
                Eliminar
              </Button>
            ) : null}
          </div>

          {confirming ? (
            <ConfirmInline
              question={`¿Eliminar «${book.title}»?`}
              confirmLabel="Confirmar eliminación"
              isPending={mutation.isPending}
              errorMessage={deleteError}
              onConfirm={confirmDelete}
              onCancel={cancelDelete}
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}
