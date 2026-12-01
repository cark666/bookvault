import { Link, useParams } from 'react-router';

import { buttonClassName } from '../../../components/ui/button';
import { ErrorState } from '../../../components/ui/error-state';
import { Skeleton } from '../../../components/ui/skeleton';
import { ApiError, messageForApiError } from '../../../lib/api-error';
import { isValidBookId } from '../../../lib/book-id';
import { useDocumentTitle } from '../../../lib/use-document-title';
import { useBook } from '../use-books';
import { BookForm } from './book-form';
import styles from './form-page.module.css';

export interface FormPageProps {
  mode: 'create' | 'edit';
}

function FormNotFound() {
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

function FormSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Cargando libro…</span>
      <div className={styles.skeleton} aria-hidden="true">
        <Skeleton className={styles.skeletonTitle} />
        <Skeleton className={styles.skeletonField} />
        <Skeleton className={styles.skeletonField} />
        <Skeleton className={styles.skeletonField} />
      </div>
    </div>
  );
}

export function FormPage({ mode }: FormPageProps) {
  const edit = mode === 'edit';
  const { id } = useParams<{ id: string }>();
  const validId = !edit || isValidBookId(id);
  const bookQuery = useBook(edit && validId && id ? id : null);
  const title = edit ? 'Editar libro' : 'Añadir libro';
  useDocumentTitle(title);

  if (!validId) {
    return <FormNotFound />;
  }

  if (edit && bookQuery.isPending) {
    return <FormSkeleton />;
  }

  if (edit && bookQuery.isError) {
    if (bookQuery.error instanceof ApiError && bookQuery.error.code === 'book_not_found') {
      return <FormNotFound />;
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

  if (edit && !bookQuery.data) {
    return <FormNotFound />;
  }

  return (
    <section className={styles.page} aria-labelledby="form-title">
      <h1 id="form-title" className={styles.title}>
        {title}
      </h1>
      <BookForm mode={mode} initialBook={bookQuery.data} />
    </section>
  );
}
