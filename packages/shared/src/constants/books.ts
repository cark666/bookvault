import {
  ISBN_MAX_AUTHOR_LENGTH,
  ISBN_MAX_AUTHORS,
  ISBN_MAX_TITLE_LENGTH,
} from './isbn.js';

export const BOOK_PAGE_DEFAULT = 20;
export const BOOK_PAGE_MAX = 100;

export const BOOK_MAX_TITLE_LENGTH = ISBN_MAX_TITLE_LENGTH;
export const BOOK_MAX_AUTHORS = ISBN_MAX_AUTHORS;
export const BOOK_MAX_AUTHOR_LENGTH = ISBN_MAX_AUTHOR_LENGTH;
export const BOOK_MAX_PUBLISHER_LENGTH = 200;
export const BOOK_MAX_SYNOPSIS_LENGTH = 4000;
export const BOOK_MAX_SYNOPSIS_INPUT_LENGTH = 20000;
export const BOOK_MAX_SEARCH_LENGTH = 100;

export const BOOK_SORT_VALUES = [
  'created_desc',
  'created_asc',
  'title_asc',
  'title_desc',
  'year_desc',
  'year_asc',
] as const;

export const BOOK_DEFAULT_SORT: (typeof BOOK_SORT_VALUES)[number] = 'created_desc';

export type BookSort = (typeof BOOK_SORT_VALUES)[number];

export const  BOOK_READ_FILTER = ['read','unread'] as const

export type BookReadFilter = (typeof BOOK_READ_FILTER)[number]

export const SAVED_VALIDATION_STATUSES = [
  'verified',
  'mismatch',
  'not_found',
  'no_isbn',
] as const;

export const BOOK_ID_PATTERN = /^[a-f\d]{24}$/i;
