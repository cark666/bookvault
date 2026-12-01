import { Link } from 'react-router';

import { buttonClassName } from '../components/ui/button';
import { useDocumentTitle } from '../lib/use-document-title';

export function NotFoundPage() {
  useDocumentTitle('Página no encontrada');

  return (
    <section>
      <h1>Esta página no existe</h1>
      <p>La dirección no corresponde a ninguna pantalla de la biblioteca.</p>
      <Link to="/" className={buttonClassName('secondary')}>
        Volver a la biblioteca
      </Link>
    </section>
  );
}
