import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Cover } from './cover';

describe('Cover', () => {
  it('muestra la portada con texto alternativo', () => {
    render(<Cover title="Dune" coverUrl="https://covers.example/dune.jpg" />);

    expect(screen.getByRole('img', { name: 'Portada de Dune' })).toHaveAttribute(
      'src',
      'https://covers.example/dune.jpg',
    );
  });

  it('usa un sustituto con la inicial cuando no hay portada', () => {
    render(<Cover title="dune" />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('D')).toBeInTheDocument();
  });

  it('cae al sustituto si la imagen no carga', () => {
    render(<Cover title="Dune" coverUrl="https://covers.example/rota.jpg" />);

    fireEvent.error(screen.getByRole('img'));

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('D')).toBeInTheDocument();
  });
});
