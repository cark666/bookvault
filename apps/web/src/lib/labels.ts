import type {
  IsbnCandidate,
  IsbnDifference,
  IsbnValidationStatus,
  NoIsbnReason,
} from '@bookvault/shared';
import {
  BadgeCheck,
  Ban,
  CircleQuestionMark,
  CircleX,
  TriangleExclamationPoint,
  type LucideIcon,
} from 'lucide-react';

export const STATUS_LABELS: Record<IsbnValidationStatus, string> = {
  verified: 'Verificado',
  mismatch: 'Discrepancia',
  not_found: 'No encontrado',
  no_isbn: 'Sin ISBN',
  invalid_isbn: 'ISBN no válido',
};

export const STATUS_ICONS: Record<IsbnValidationStatus, LucideIcon> = {
  verified: BadgeCheck,
  mismatch: TriangleExclamationPoint,
  not_found: CircleQuestionMark,
  no_isbn: Ban,
  invalid_isbn: CircleX,
};

export const NO_ISBN_REASON_LABELS: Record<NoIsbnReason, string> = {
  self_published: 'Autoeditado',
  old: 'Antiguo',
  unknown: 'Desconocido',
};

export const DIFFERENCE_FIELD_LABELS: Record<IsbnDifference['field'], string> = {
  title: 'Título',
  authors: 'Autoría',
  year: 'Año',
  publisher: 'Editorial',
};

export const PROVIDER_LABELS: Record<IsbnCandidate['provider'], string> = {
  open_library: 'Open Library',
  google_books: 'Google Books',
};

export function statusLabel(status: IsbnValidationStatus): string {
  return STATUS_LABELS[status];
}

/** Icono del estado: nunca se distingue solo por color. */
export function statusIcon(status: IsbnValidationStatus): LucideIcon {
  return STATUS_ICONS[status];
}

export function reasonLabel(reason: NoIsbnReason): string {
  return NO_ISBN_REASON_LABELS[reason];
}

export function differenceFieldLabel(field: IsbnDifference['field']): string {
  return DIFFERENCE_FIELD_LABELS[field];
}

export function providerLabel(provider: IsbnCandidate['provider']): string {
  return PROVIDER_LABELS[provider];
}
