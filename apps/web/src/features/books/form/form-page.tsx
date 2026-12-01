import type { Book, BookCreateRequest } from '@bookvault/shared';
import { Link, useNavigate, useParams } from 'react-router';

import { buttonClassName } from '../../../components/ui/button';
import { ErrorState } from '../../../components/ui/error-state';
import { Skeleton } from '../../../components/ui/skeleton';
import { ApiError, messageForApiError } from '../../../lib/api-error';
import { isValidBookId } from '../../../lib/book-id';
import { useDocumentTitle } from '../../../lib/use-document-title';
import { useBook, useCreateBook, useUpdateBook } from '../use-books';
import { BookForm, type SaveOutcome } from './book-form';
import type { BookFormValues } from './form-values';
import { toUpdateRequest } from './payload';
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

/**
 * Alta y edición. La escritura vive aquí: el formulario solo valida, traduce
 * errores y delega en `onSubmit`. Tras guardar, la ficha queda en caché, el
 * listado se invalida y se navega con el aviso de éxito.
 */
export function FormPage({ mode }: FormPageProps) {
  const edit = mode === 'edit';
  const { id } = useParams<{ id: string }>();
  const validId = !edit || isValidBookId(id);
  const bookQuery = useBook(edit && validId && id ? id : null);
  const title = edit ? 'Editar libro' : 'Añadir libro';
  const navigate = useNavigate();
  const createMutation = useCreateBook();
  const updateMutation = useUpdateBook();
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

  const book = bookQuery.data;

  if (edit && !book) {
    return <FormNotFound />;
  }

  const save = async (
    values: BookCreateRequest,
    raw: BookFormValues,
  ): Promise<SaveOutcome | undefined> => {
    if (!edit) {
      const created = await createMutation.mutateAsync(values);

      return { status: 'saved', book: created };
    }

    if (!book) {
      return undefined;
    }

    const request = toUpdateRequest(book, raw);

    if (!request) {
      return { status: 'no_changes' };
    }

    const updated = await updateMutation.mutateAsync({ id: book.id, request });

    return { status: 'saved', book: updated };
  };

  const handleSaved = (saved: Book) => {
    navigate(`/books/${saved.id}`, {
      state: { flash: edit ? 'Cambios guardados' : 'Libro creado' },
    });
  };

  return (
    <section className={styles.page} aria-labelledby="form-title">
      <h1 id="form-title" className={styles.title}>
        {title}
      </h1>
      <BookForm
        mode={mode}
        initialBook={book}
        onSubmit={save}
        onSaved={handleSaved}
        isSubmitting={edit ? updateMutation.isPending : createMutation.isPending}
      />
    </section>
  );
}
