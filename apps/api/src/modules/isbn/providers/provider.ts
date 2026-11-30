export type ProviderName = 'open_library' | 'google_books';

export type ProviderFailure = 'timeout' | 'network' | 'http' | 'parse';

export interface ProviderRecord {
  provider: ProviderName;
  isbn13?: string;
  title: string;
  authors: string[];
  publishedYear?: number;
  publisher?: string;
  coverUrl?: string;
  synopsis?: string;
}

export interface ProviderResult {
  provider: ProviderName;
  records: ProviderRecord[];
  raw: unknown;
}

export interface IsbnProvider {
  readonly name: ProviderName;
  lookup(isbn13: string): Promise<ProviderResult>;
}

/**
 * Error de proveedor sin URL, clave ni cuerpo de respuesta. El service decide
 * si el fallo se puede recuperar con el siguiente proveedor.
 */
export class ProviderError extends Error {
  constructor(
    public readonly provider: ProviderName,
    public readonly reason: ProviderFailure,
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
