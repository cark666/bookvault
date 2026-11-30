import {
  NO_ISBN_REASONS,
  SAVED_VALIDATION_STATUSES,
  type IsbnDifference,
  type NoIsbnReason,
  type SavedValidationStatus,
} from '@bookvault/shared';
import { Schema, model, type Model } from 'mongoose';

export interface BookValidationSnapshot {
  status: SavedValidationStatus;
  checkedAt: Date;
  registryTitle?: string;
  registryAuthors?: string[];
  registrySynopsis?: string;
  differences?: IsbnDifference[];
}

export interface Book {
  title: string;
  authors: string[];
  synopsis?: string;
  isbn13?: string;
  publishedYear?: number;
  publisher?: string;
  coverUrl?: string;
  searchText: string;
  validation: BookValidationSnapshot;
  isSelfPublished?: boolean;
  noIsbnReason?: NoIsbnReason;
  createdAt: Date;
  updatedAt: Date;
}

const differenceSchema = new Schema<IsbnDifference>(
  {
    field: {
      type: String,
      enum: ['title', 'authors', 'year', 'publisher'],
      required: true,
    },
    submitted: { type: String, required: true },
    registry: { type: String, required: true },
  },
  { _id: false },
);

const validationSchema = new Schema<BookValidationSnapshot>(
  {
    status: { type: String, enum: SAVED_VALIDATION_STATUSES, required: true },
    checkedAt: { type: Date, required: true },
    registryTitle: { type: String },
    registryAuthors: { type: [String] },
    registrySynopsis: { type: String },
    differences: { type: [differenceSchema] },
  },
  { _id: false },
);

export const bookDocumentSchema = new Schema<Book>(
  {
    title: { type: String, required: true },
    authors: { type: [String], required: true },
    synopsis: { type: String },
    isbn13: { type: String },
    publishedYear: { type: Number },
    publisher: { type: String },
    coverUrl: { type: String },
    searchText: { type: String, required: true },
    validation: { type: validationSchema, required: true },
    isSelfPublished: { type: Boolean },
    noIsbnReason: { type: String, enum: NO_ISBN_REASONS },
  },
  { collection: 'books', timestamps: true, versionKey: false },
);

/**
 * El índice parcial solo exige unicidad a los documentos que tienen `isbn13`.
 * Al quitar un ISBN se hace `$unset` para que no quede un `null` ocupando el
 * índice y varios libros sin ISBN puedan convivir.
 */
bookDocumentSchema.index(
  { isbn13: 1 },
  { unique: true, partialFilterExpression: { isbn13: { $type: 'string' } } },
);
bookDocumentSchema.index({ createdAt: -1, _id: -1 });
bookDocumentSchema.index({ 'validation.status': 1, createdAt: -1 });

export const BookModel: Model<Book> = model<Book>('Book', bookDocumentSchema);

/**
 * Crea los índices de forma idempotente al arrancar.
 */
export async function ensureBookIndexes(
  modelToSync: Model<Book> = BookModel,
): Promise<void> {
  await modelToSync.createIndexes();
}
