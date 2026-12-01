import {
  BadgeCheck,
  Ban,
  CircleQuestionMark,
  CircleX,
  TriangleExclamationPoint,
} from 'lucide-react';
import { describe, expect, it } from 'vitest';

import {
  differenceFieldLabel,
  providerLabel,
  reasonLabel,
  statusIcon,
  statusLabel,
} from './labels';

describe('statusLabel', () => {
  it('traduce los cinco estados del contrato', () => {
    expect(statusLabel('verified')).toBe('Verificado');
    expect(statusLabel('mismatch')).toBe('Discrepancia');
    expect(statusLabel('not_found')).toBe('No encontrado');
    expect(statusLabel('no_isbn')).toBe('Sin ISBN');
    expect(statusLabel('invalid_isbn')).toBe('ISBN no válido');
  });
});

describe('statusIcon', () => {
  it('asigna un icono distinto a cada estado', () => {
    expect(statusIcon('verified')).toBe(BadgeCheck);
    expect(statusIcon('mismatch')).toBe(TriangleExclamationPoint);
    expect(statusIcon('not_found')).toBe(CircleQuestionMark);
    expect(statusIcon('no_isbn')).toBe(Ban);
    expect(statusIcon('invalid_isbn')).toBe(CircleX);
  });
});

describe('reasonLabel', () => {
  it('traduce los motivos de ausencia de ISBN', () => {
    expect(reasonLabel('self_published')).toBe('Autoeditado');
    expect(reasonLabel('old')).toBe('Antiguo');
    expect(reasonLabel('unknown')).toBe('Desconocido');
  });
});

describe('differenceFieldLabel', () => {
  it('traduce los campos de una diferencia', () => {
    expect(differenceFieldLabel('title')).toBe('Título');
    expect(differenceFieldLabel('authors')).toBe('Autoría');
    expect(differenceFieldLabel('year')).toBe('Año');
    expect(differenceFieldLabel('publisher')).toBe('Editorial');
  });
});

describe('providerLabel', () => {
  it('nombra las fuentes de ISBN', () => {
    expect(providerLabel('open_library')).toBe('Open Library');
    expect(providerLabel('google_books')).toBe('Google Books');
  });
});
