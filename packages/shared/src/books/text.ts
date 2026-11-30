import { BOOK_MAX_SYNOPSIS_LENGTH } from '../constants/books.js';

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
};

/**
 * Limpia un texto libre: elimina bloques de script/style y etiquetas HTML,
 * decodifica entidades básicas y colapsa los espacios. El resultado se guarda y
 * se muestra siempre como texto, nunca como HTML.
 */
export function sanitizePlainText(value: string): string {
  return value
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(nbsp|amp|lt|gt|quot|#39|apos);/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? entity)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Recorta por puntos de código para no partir emojis ni otros caracteres
 * representados con pares surrogados.
 */
export function truncateText(value: string, max: number): string {
  const characters = Array.from(value);

  if (characters.length <= max) {
    return value;
  }

  return characters.slice(0, Math.max(0, max)).join('').trimEnd();
}

/**
 * Prepara una sinopsis que viene del proveedor: limpia el HTML, recorta al
 * límite de guardado y la trata como ausente si no queda texto.
 */
export function normalizeSynopsisText(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const cleaned = truncateText(sanitizePlainText(value), BOOK_MAX_SYNOPSIS_LENGTH);

  return cleaned === '' ? undefined : cleaned;
}
