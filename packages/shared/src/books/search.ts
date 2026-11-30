export interface BookSearchInput {
  title: string;
  authors: string[];
  isbn13?: string;
}

/**
 * Normaliza el texto de búsqueda: sin acentos, minúsculas y sin puntuación. Se
 * aplica igual al campo almacenado y a la consulta para que ambos coincidan.
 * Conserva letras y números de cualquier alfabeto.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function buildBookSearchText({ title, authors, isbn13 }: BookSearchInput): string {
  return normalizeSearchText([title, ...authors, isbn13 ?? ''].join(' '));
}

/**
 * Convierte el texto en un patrón literal para que el usuario busque caracteres
 * y no expresiones regulares.
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
