import type { Book, DiscoveryResult, NoIsbnReason } from '@bookvault/shared';
import { useRef, useState } from 'react';

import {
  ApiError,
  isRetryableApiError,
  messageForApiError,
} from '../../lib/api-error';
import { useCreateBook } from '../books/use-books';
import { resultKey, toAddPayload } from './add-payload';

export type AddState =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'added'; book: Book }
  | { status: 'duplicate' }
  | { status: 'error'; message: string; retryable: boolean };

const IDLE: AddState = { status: 'idle' };

function addErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'providers_unavailable') {
    return 'No se pudo añadir porque las fuentes no responden. Vuelve a intentarlo en unos minutos.';
  }

  return messageForApiError(error);
}

function isRetryable(error: unknown): boolean {
  return (
    isRetryableApiError(error) ||
    (error instanceof ApiError && error.code === 'too_many_requests')
  );
}

export interface AddDiscoveryResult {
  stateFor: (result: DiscoveryResult) => AddState;
  isAdding: boolean;
  add: (result: DiscoveryResult, reason?: NoIsbnReason) => Promise<void>;
}

/**
 * Alta directa de un resultado. Usa el mismo `POST /api/books` que el formulario
 * y conserva el estado por resultado; el servidor vuelve a validar el ISBN.
 */
export function useAddDiscoveryResult(): AddDiscoveryResult {
  const createBook = useCreateBook();
  const [states, setStates] = useState<Record<string, AddState>>({});
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const pendingRef = useRef(false);

  const setState = (key: string, state: AddState) => {
    setStates((current) => ({ ...current, [key]: state }));
  };

  const add = async (result: DiscoveryResult, reason?: NoIsbnReason): Promise<void> => {
    if (pendingRef.current) {
      return;
    }

    const key = resultKey(result);
    pendingRef.current = true;
    setPendingKey(key);
    setState(key, { status: 'pending' });

    try {
      const book = await createBook.mutateAsync(toAddPayload(result, reason));
      setState(key, { status: 'added', book });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'isbn_exists') {
        setState(key, { status: 'duplicate' });
      } else {
        setState(key, {
          status: 'error',
          message: addErrorMessage(error),
          retryable: isRetryable(error),
        });
      }
    } finally {
      pendingRef.current = false;
      setPendingKey(null);
    }
  };

  return {
    stateFor: (result) => states[resultKey(result)] ?? IDLE,
    isAdding: pendingKey !== null,
    add,
  };
}
