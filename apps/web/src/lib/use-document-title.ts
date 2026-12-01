import { useEffect } from 'react';

export const BASE_TITLE = 'BookVault';

/** Título del documento por pantalla: "Tu biblioteca · BookVault". */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · ${BASE_TITLE}`;
  }, [title]);
}
