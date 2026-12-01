import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './styles/global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('No se encontró el elemento raíz');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
