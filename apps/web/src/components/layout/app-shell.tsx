import { Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';

import { buttonClassName } from '../ui/button';
import styles from './app-shell.module.css';

/**
 * Barra superior común y contenedor de la aplicación. Al cambiar de ruta,
 * coloca el foco en el título principal (o en el control marcado con
 * `data-route-focus`, como el título del formulario de edición).
 */
export function AppShell() {
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const target =
      mainRef.current?.querySelector<HTMLElement>('[data-route-focus]') ??
      mainRef.current?.querySelector<HTMLElement>('h1');

    if (!target) {
      return;
    }

    if (!target.hasAttribute('tabindex') && target.tagName !== 'INPUT') {
      target.setAttribute('tabindex', '-1');
    }

    target.focus({ preventScroll: true });
  }, [location.pathname]);

  return (
    <>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link to="/" className={styles.brand}>
            BookVault
          </Link>
          <nav className={styles.nav} aria-label="Navegación principal">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                isActive ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink
              }
            >
              Biblioteca
            </NavLink>
          </nav>
          <Link to="/books/new" className={buttonClassName('primary', styles.addButton)}>
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            Añadir libro
          </Link>
        </div>
      </header>
      <main ref={mainRef} className={styles.main}>
        <div className={styles.container}>
          <Outlet />
        </div>
      </main>
      <ScrollRestoration />
    </>
  );
}
