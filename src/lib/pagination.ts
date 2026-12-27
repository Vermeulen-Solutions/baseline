/**
 * Pure helpers for the zero-JS `Pagination` wayfinding primitive.
 *
 * - Normalizes page bounds and computes windowed page sequences with smart
 *   ellipsis suppression (never replaces a single missing page with an ellipsis).
 * - Resolves and sanitizes page URLs from a builder function, URL array, or
 *   `{page}` template with optional `firstPageUrl`.
 * - Resolves localized accessible labels with placeholder formatting.
 */

export interface PaginationLabels {
  /** Accessible name for the `<nav>` landmark (default `'Pagination'`). */
  nav: string;
  /** Visible label for the previous-page control (default `'Previous'`). */
  previous: string;
  /** Visible label for the next-page control (default `'Next'`). */
  next: string;
  /** Accessible label template for numbered page links (`{page}`, `{total}`; default `'Page {page}'`). */
  page: string;
  /** Accessible label template for the current page (`{page}`, `{total}`; default `'Page {page}'`). */
  currentPage: string;
  /** Screen-reader label for skipped page ranges (`…`; default `'More pages'`). */
  ellipsis: string;
}

export const DEFAULT_PAGINATION_LABELS: Readonly<PaginationLabels> = {
  nav: 'Pagination',
  previous: 'Previous',
  next: 'Next',
  page: 'Page {page}',
  currentPage: 'Page {page}',
  ellipsis: 'More pages',
};

export interface PaginationUrlSource {
  /** Function returning a URL for a 1-based page number. */
  hrefForPage?: (page: number) => string | undefined | null;
  /** Array of URLs indexed by `page - 1` (e.g. `['/posts/', '/posts/2/']`). */
  pageUrls?: readonly (string | undefined | null)[];
  /** URL template containing `{page}` (e.g. `'/posts/page/{page}/'` or `'?page={page}'`). */
  urlTemplate?: string;
  /** Explicit URL for page 1, overriding `hrefForPage`, `pageUrls`, and `urlTemplate`. */
  firstPageUrl?: string;
}

export interface PaginationRangeOptions {
  /** Number of sibling pages shown on each side of the current page (default `1`). */
  siblingCount?: number;
  /** Number of boundary pages anchored at the start and end (default `1`). */
  boundaryCount?: number;
}

export interface PaginationModelOptions extends PaginationUrlSource, PaginationRangeOptions {
  /** Current 1-based page number. */
  currentPage: number;
  /** Total number of pages. */
  totalPages: number;
  /** When `true` (default), `shouldRender` is `false` when `totalPages <= 1`. */
  hideSinglePage?: boolean;
}

export type PaginationRangeEntry = number | 'start-ellipsis' | 'end-ellipsis';

export type PaginationToken =
  | { type: 'page'; page: number; current: boolean; href?: string }
  | { type: 'ellipsis'; id: 'start' | 'end' };

export interface PaginationBoundaryControl {
  page: number;
  href?: string;
  disabled: boolean;
}

export interface PaginationModel {
  currentPage: number;
  totalPages: number;
  items: PaginationToken[];
  previous: PaginationBoundaryControl;
  next: PaginationBoundaryControl;
  shouldRender: boolean;
}

function nonEmpty(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeNonNegativeInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

/**
 * Merge partial localized pagination labels with English defaults.
 * When `overrides.page` is localized and `overrides.currentPage` is omitted,
 * `currentPage` inherits `overrides.page` so screen-reader text stays consistent.
 */
export function resolvePaginationLabels(
  overrides?: Partial<PaginationLabels>,
  navLabel?: string,
): PaginationLabels {
  const nav = nonEmpty(overrides?.nav) ?? nonEmpty(navLabel) ?? DEFAULT_PAGINATION_LABELS.nav;
  const page = nonEmpty(overrides?.page) ?? DEFAULT_PAGINATION_LABELS.page;
  const currentPage = nonEmpty(overrides?.currentPage) ?? page;

  return {
    nav,
    previous: nonEmpty(overrides?.previous) ?? DEFAULT_PAGINATION_LABELS.previous,
    next: nonEmpty(overrides?.next) ?? DEFAULT_PAGINATION_LABELS.next,
    page,
    currentPage,
    ellipsis: nonEmpty(overrides?.ellipsis) ?? DEFAULT_PAGINATION_LABELS.ellipsis,
  };
}

/** Format a label template replacing `{page}` and `{total}` tokens. */
export function formatPaginationLabel(template: string, page: number, totalPages: number): string {
  const safeTemplate = nonEmpty(template) ?? DEFAULT_PAGINATION_LABELS.page;
  return safeTemplate
    .replaceAll('{page}', String(page))
    .replaceAll('{total}', String(totalPages));
}

/**
 * Validate and sanitize a pagination destination URL.
 * Accepts root-relative paths (`/posts/2/`), query-relative URLs (`?page=2`),
 * fragment URLs (`#page-2`), and credential-free `http:`/`https:` URLs.
 * Rejects protocol-relative (`//`), unsafe schemes (`javascript:`, `data:`),
 * backslashes, whitespace, and control characters.
 */
export function sanitizePaginationHref(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || /[\\\u0000-\u0020\u007f]/.test(trimmed)) return undefined;

  if (/^(?:\/(?!\/)|\?|#)/.test(trimmed)) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (!['http:', 'https:'].includes(parsed.protocol)) return undefined;
      if (parsed.username || parsed.password) return undefined;
      return parsed.href;
    } catch {
      return undefined;
    }
  }

  return undefined;
}

/** Resolve and sanitize the URL for a 1-based page number from the configured URL source. */
export function resolvePaginationHref(
  page: number,
  source: PaginationUrlSource,
): string | undefined {
  if (!Number.isInteger(page) || page < 1) return undefined;

  if (page === 1 && source.firstPageUrl !== undefined) {
    const first = sanitizePaginationHref(source.firstPageUrl);
    if (first) return first;
  }

  if (typeof source.hrefForPage === 'function') {
    return sanitizePaginationHref(source.hrefForPage(page));
  }

  if (Array.isArray(source.pageUrls)) {
    return sanitizePaginationHref(source.pageUrls[page - 1]);
  }

  if (typeof source.urlTemplate === 'string' && source.urlTemplate.trim().length > 0) {
    return sanitizePaginationHref(source.urlTemplate.replaceAll('{page}', String(page)));
  }

  return undefined;
}

/**
 * Compute a windowed sequence of page numbers and ellipsis markers.
 * Never replaces a single omitted page with an ellipsis.
 */
export function buildPaginationRange(
  currentPage: number,
  totalPages: number,
  options: PaginationRangeOptions = {},
): PaginationRangeEntry[] {
  const safeTotal = normalizeNonNegativeInt(totalPages, 0);
  if (safeTotal === 0) return [];

  const rawCurrent = typeof currentPage === 'number' && Number.isFinite(currentPage)
    ? Math.floor(currentPage)
    : 1;
  const safeCurrent = Math.min(Math.max(1, rawCurrent), safeTotal);
  const siblingCount = normalizeNonNegativeInt(options.siblingCount, 1);
  const boundaryCount = normalizeNonNegativeInt(options.boundaryCount, 1);

  const visible = new Set<number>();

  for (let p = 1; p <= Math.min(boundaryCount, safeTotal); p++) {
    visible.add(p);
  }

  if (boundaryCount > 0) {
    const endStart = Math.max(1, safeTotal - boundaryCount + 1);
    for (let p = endStart; p <= safeTotal; p++) {
      visible.add(p);
    }
  }

  const windowStart = Math.max(1, safeCurrent - siblingCount);
  const windowEnd = Math.min(safeTotal, safeCurrent + siblingCount);
  for (let p = windowStart; p <= windowEnd; p++) {
    visible.add(p);
  }

  const sorted = [...visible].sort((a, b) => a - b);
  const result: PaginationRangeEntry[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const page = sorted[i];
    if (i > 0) {
      const prev = sorted[i - 1];
      const gap = page - prev;
      if (gap === 2) {
        result.push(prev + 1);
      } else if (gap > 2) {
        result.push(prev < safeCurrent ? 'start-ellipsis' : 'end-ellipsis');
      }
    }
    result.push(page);
  }

  return result;
}

/** Build the complete normalized pagination model for server rendering. */
export function buildPaginationModel(options: PaginationModelOptions): PaginationModel {
  const safeTotal = normalizeNonNegativeInt(options.totalPages, 0);
  const hideSinglePage = options.hideSinglePage ?? true;

  if (safeTotal === 0) {
    return {
      currentPage: 1,
      totalPages: 0,
      items: [],
      previous: { page: 1, disabled: true },
      next: { page: 1, disabled: true },
      shouldRender: false,
    };
  }

  const rawCurrent = typeof options.currentPage === 'number' && Number.isFinite(options.currentPage)
    ? Math.floor(options.currentPage)
    : 1;
  const currentPage = Math.min(Math.max(1, rawCurrent), safeTotal);

  const range = buildPaginationRange(currentPage, safeTotal, {
    siblingCount: options.siblingCount,
    boundaryCount: options.boundaryCount,
  });

  const items: PaginationToken[] = range.map((entry) => {
    if (entry === 'start-ellipsis') return { type: 'ellipsis', id: 'start' };
    if (entry === 'end-ellipsis') return { type: 'ellipsis', id: 'end' };
    const isCurrent = entry === currentPage;
    return {
      type: 'page',
      page: entry,
      current: isCurrent,
      href: isCurrent ? undefined : resolvePaginationHref(entry, options),
    };
  });

  const prevPage = Math.max(1, currentPage - 1);
  const prevHref = currentPage > 1 ? resolvePaginationHref(prevPage, options) : undefined;
  const nextPage = Math.min(safeTotal, currentPage + 1);
  const nextHref = currentPage < safeTotal ? resolvePaginationHref(nextPage, options) : undefined;

  return {
    currentPage,
    totalPages: safeTotal,
    items,
    previous: {
      page: prevPage,
      href: prevHref,
      disabled: currentPage <= 1 || !prevHref,
    },
    next: {
      page: nextPage,
      href: nextHref,
      disabled: currentPage >= safeTotal || !nextHref,
    },
    shouldRender: safeTotal > 1 || !hideSinglePage,
  };
}
