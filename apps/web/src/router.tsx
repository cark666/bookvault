import { createBrowserRouter, type RouteObject } from 'react-router';

import { AppShell } from './components/layout/app-shell';
import { DetailPage } from './features/books/detail/detail-page';
import { FormPage } from './features/books/form/form-page';
import { ListPage } from './features/books/list/list-page';
import { DiscoveryPage } from './features/discovery/discovery-page';
import { NotFoundPage } from './pages/not-found-page';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <ListPage /> },
      { path: 'discover', element: <DiscoveryPage /> },
      { path: 'books/new', element: <FormPage mode="create" /> },
      { path: 'books/:id', element: <DetailPage /> },
      { path: 'books/:id/edit', element: <FormPage mode="edit" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
