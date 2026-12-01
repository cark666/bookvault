import { describe, expect, it } from 'vitest';

import {
  formatAuthors,
  formatCheckedAt,
  formatCount,
  formatDate,
  formatIsbn,
  formatScore,
} from './format';

const utc = { timeZone: 'UTC' };

describe('formatDate', () => {
  it('formatea la fecha en español sin depender de la zona del equipo', () => {
    expect(formatDate('2026-12-01T10:30:00.000Z', utc)).toBe('1 dic 2026');
  });

  it('devuelve un guion si la fecha no es válida', () => {
    expect(formatDate('no-es-una-fecha', utc)).toBe('—');
  });
});

describe('formatCheckedAt', () => {
  it('incluye la hora de la comprobación', () => {
    expect(formatCheckedAt('2026-12-01T10:30:00.000Z', utc)).toBe('1 dic 2026, 10:30');
  });
});

describe('formatAuthors', () => {
  it('encadena autorías con comas y «y»', () => {
    expect(formatAuthors(['Ursula K. Le Guin', 'Octavia Butler', 'Ted Chiang'])).toBe(
      'Ursula K. Le Guin, Octavia Butler y Ted Chiang',
    );
    expect(formatAuthors(['Ursula K. Le Guin', 'Octavia Butler'])).toBe(
      'Ursula K. Le Guin y Octavia Butler',
    );
    expect(formatAuthors(['Ursula K. Le Guin'])).toBe('Ursula K. Le Guin');
  });

  it('indica la ausencia de autoría y descarta valores vacíos', () => {
    expect(formatAuthors([])).toBe('Sin autoría');
    expect(formatAuthors(['  ', ''])).toBe('Sin autoría');
    expect(formatAuthors([' ', 'Ted Chiang'])).toBe('Ted Chiang');
  });
});

describe('formatIsbn', () => {
  it('muestra el ISBN-13 canónico sin separadores', () => {
    expect(formatIsbn('978-0-306-40615-7')).toBe('9780306406157');
  });

  it('devuelve cadena vacía cuando no hay ISBN', () => {
    expect(formatIsbn(undefined)).toBe('');
  });
});

describe('formatScore', () => {
  it('convierte una puntuación en porcentaje', () => {
    expect(formatScore(0.87)).toBe('87\u00a0%');
    expect(formatScore(1)).toBe('100\u00a0%');
  });

  it('acota valores fuera del rango 0–1', () => {
    expect(formatScore(-1)).toBe('0\u00a0%');
    expect(formatScore(2)).toBe('100\u00a0%');
  });
});

describe('formatCount', () => {
  it('describe el rango visible sobre el total', () => {
    expect(formatCount({ from: 1, to: 20 }, 43)).toBe('1–20 de 43');
  });

  it('usa 0 de 0 cuando no hay resultados', () => {
    expect(formatCount({ from: 0, to: 0 }, 0)).toBe('0 de 0');
  });
});
