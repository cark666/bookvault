const DEFAULT_LOCALE = 'es-ES';
const EMPTY_VALUE = '—';

export interface DateFormatOptions {
  locale?: string;
  timeZone?: string;
}

function parseDate(iso: string): Date | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function format(iso: string, options: DateFormatOptions, withTime: boolean): string {
  const date = parseDate(iso);

  if (!date) {
    return EMPTY_VALUE;
  }

  const formatter = new Intl.DateTimeFormat(options.locale ?? DEFAULT_LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    ...(options.timeZone ? { timeZone: options.timeZone } : {}),
  });

  return formatter.format(date);
}

/** Fecha de alta o modificación, sin hora. */
export function formatDate(iso: string, options: DateFormatOptions = {}): string {
  return format(iso, options, false);
}

/** Fecha de comprobación del ISBN, con hora para distinguir consultas del mismo día. */
export function formatCheckedAt(iso: string, options: DateFormatOptions = {}): string {
  return format(iso, options, true);
}

/** "A", "A y B" o "A, B y C". */
export function formatAuthors(authors: readonly string[]): string {
  const clean = authors.map((author) => author.trim()).filter((author) => author !== '');
  const [first, ...rest] = clean;

  if (first === undefined) {
    return 'Sin autoría';
  }

  if (rest.length === 0) {
    return first;
  }

  const last = rest.pop() ?? '';
  return `${[first, ...rest].join(', ')} y ${last}`;
}

/**
 * ISBN-13 canónico. Sin rangos de registro no se pueden insertar guiones sin
 * inventar la agrupación, así que se muestran los trece dígitos.
 */
export function formatIsbn(value: string | undefined): string {
  return value ? value.replace(/[\s-]/g, '') : '';
}

/** Puntuación de un candidato como porcentaje. */
export function formatScore(score: number, locale = DEFAULT_LOCALE): string {
  const clamped = Math.min(1, Math.max(0, score));
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(clamped);
}

export interface CountRange {
  from: number;
  to: number;
}

/** Contador del listado: "1–20 de 43". */
export function formatCount(range: CountRange, total: number): string {
  if (total <= 0) {
    return '0 de 0';
  }

  return `${range.from}–${range.to} de ${total}`;
}
