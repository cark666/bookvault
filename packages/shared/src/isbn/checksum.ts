const ISBN10_PATTERN = /^\d{9}[\dX]$/;
const ISBN13_PATTERN = /^\d{13}$/;

/**
 * Quita guiones y espacios y unifica la `x` final. El ISBN se trata siempre
 * como texto para no perder ceros a la izquierda.
 */
function compact(value: string): string {
  return value.replace(/[-\s]/g, '').toUpperCase();
}

/**
 * ISBN-10: módulo 11 con pesos 10…1. La `X` final vale 10.
 */
export function isValidIsbn10(value: string): boolean {
  const isbn = compact(value);

  if (!ISBN10_PATTERN.test(isbn)) {
    return false;
  }

  let sum = 0;

  for (let index = 0; index < isbn.length; index += 1) {
    const character = isbn.charAt(index);
    const digit = character === 'X' ? 10 : Number(character);

    sum += digit * (10 - index);
  }

  return sum % 11 === 0;
}

/**
 * ISBN-13: módulo 10 con pesos 1 y 3 alternos.
 */
export function isValidIsbn13(value: string): boolean {
  const isbn = compact(value);

  if (!ISBN13_PATTERN.test(isbn)) {
    return false;
  }

  let sum = 0;

  for (let index = 0; index < isbn.length; index += 1) {
    const digit = Number(isbn.charAt(index));

    sum += digit * (index % 2 === 0 ? 1 : 3);
  }

  return sum % 10 === 0;
}

function calculateIsbn13CheckDigit(firstTwelve: string): string {
  let sum = 0;

  for (let index = 0; index < firstTwelve.length; index += 1) {
    const digit = Number(firstTwelve.charAt(index));

    sum += digit * (index % 2 === 0 ? 1 : 3);
  }

  return String((10 - (sum % 10)) % 10);
}

/**
 * Convierte un ISBN-10 válido a su ISBN-13 canónico. Devuelve `null` si la
 * entrada no es un ISBN-10 válido.
 */
export function isbn10ToIsbn13(value: string): string | null {
  const isbn = compact(value);

  if (!isValidIsbn10(isbn)) {
    return null;
  }

  const firstTwelve = `978${isbn.slice(0, 9)}`;

  return `${firstTwelve}${calculateIsbn13CheckDigit(firstTwelve)}`;
}
