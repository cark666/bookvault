const DEFAULTS: Array<{ pattern: RegExp; message: (match: RegExpMatchArray) => string }> = [
  {
    pattern: /^String must contain at least 1 character/,
    message: () => 'es obligatorio',
  },
  {
    pattern: /^String must contain at most (\d+) character/,
    message: (match) => `no puede superar ${match[1] ?? ''} caracteres`,
  },
  {
    pattern: /^Number must be greater than or equal to (\d+)/,
    message: (match) => `debe ser mayor o igual que ${match[1] ?? ''}`,
  },
  {
    pattern: /^Number must be less than or equal to (\d+)/,
    message: (match) => `debe ser menor o igual que ${match[1] ?? ''}`,
  },
  { pattern: /^Expected number, received nan$/, message: () => 'debe ser un número' },
  { pattern: /^Expected integer, received float$/, message: () => 'debe ser un número entero' },
  { pattern: /^Required$/, message: () => 'es obligatorio' },
  { pattern: /^Invalid url$/, message: () => 'debe ser una URL válida' },
  { pattern: /^Invalid input$/, message: () => 'valor no válido' },
];

/**
 * Los esquemas compartidos tienen algunos mensajes por defecto de Zod en
 * inglés. La interfaz los traduce sin duplicar reglas ni tocar el contrato.
 */
export function toSpanishMessage(message: string | undefined): string | undefined {
  if (!message) {
    return message;
  }

  for (const { pattern, message: build } of DEFAULTS) {
    const match = message.match(pattern);

    if (match) {
      return build(match);
    }
  }

  return message;
}
