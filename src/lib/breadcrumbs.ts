/**
 * Pure helpers for the zero-JS `Breadcrumbs` wayfinding primitive.
 *
 * - Normalizes typed breadcrumb trails, sanitizes link destinations, and marks
 *   at most one current item (`aria-current="page"`).
 * - Builds optional Schema.org `BreadcrumbList` JSON-LD graphs aligned with
 *   `src/lib/structured-data.ts` without CMS-only imports so both EmDash and
 *   static profiles share one implementation.
 * - Provides XSS-safe JSON-LD serialization for `<script type="application/ld+json">`.
 */

export interface BreadcrumbItem {
  /** Visible text for the crumb. Items with empty labels are omitted. */
  label: string;
  /** Optional navigation destination URL. */
  href?: string;
  /** Explicitly mark this crumb as the current page (defaults to the last item). */
  current?: boolean;
}

export interface NormalizedBreadcrumbItem {
  label: string;
  href?: string;
  current: boolean;
}

export interface BreadcrumbsLabels {
  /** Accessible name for the `<nav>` landmark (default `'Breadcrumb'`). */
  nav: string;
}

export const DEFAULT_BREADCRUMBS_LABELS: Readonly<BreadcrumbsLabels> = {
  nav: 'Breadcrumb',
};

export interface BreadcrumbListItemJsonLd {
  '@type': 'ListItem';
  position: number;
  name: string;
  item?: string;
}

export interface BreadcrumbListJsonLd {
  '@context': 'https://schema.org';
  '@type': 'BreadcrumbList';
  itemListElement: BreadcrumbListItemJsonLd[];
}

export interface BreadcrumbJsonLdOptions {
  /** Site origin or base URL used to resolve relative hrefs (for example `Astro.site?.href`). */
  siteUrl?: string;
  /** Optional fallback URL for the final item when it omits `href` (for example `Astro.url.pathname`). */
  currentUrl?: string;
}

function nonEmpty(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Merge partial localized breadcrumb labels with English defaults. */
export function resolveBreadcrumbsLabels(
  overrides?: Partial<BreadcrumbsLabels>,
  navLabel?: string,
): BreadcrumbsLabels {
  return {
    nav: nonEmpty(overrides?.nav) ?? nonEmpty(navLabel) ?? DEFAULT_BREADCRUMBS_LABELS.nav,
  };
}

/**
 * Validate and sanitize a breadcrumb destination URL.
 * Accepts root-relative paths (`/articles/`), query-relative URLs (`?cat=news`),
 * fragment URLs (`#top`), and credential-free `http:`/`https:` URLs.
 */
export function sanitizeBreadcrumbHref(value: unknown): string | undefined {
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

/**
 * Normalize a list of breadcrumb items:
 * - Trims labels and drops empty entries.
 * - Sanitizes `href` values.
 * - Guarantees at most one item has `current: true` (honoring the last explicit
 *   `current: true`, or defaulting to the final item unless `current: false`).
 */
export function normalizeBreadcrumbItems(
  items: readonly BreadcrumbItem[],
): NormalizedBreadcrumbItem[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const filtered: Array<{ label: string; href?: string; explicitCurrent?: boolean }> = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const label = nonEmpty(item.label);
    if (!label) continue;
    filtered.push({
      label,
      href: sanitizeBreadcrumbHref(item.href),
      explicitCurrent: typeof item.current === 'boolean' ? item.current : undefined,
    });
  }

  if (filtered.length === 0) return [];

  let currentIndex = -1;
  for (let i = filtered.length - 1; i >= 0; i--) {
    if (filtered[i].explicitCurrent === true) {
      currentIndex = i;
      break;
    }
  }

  if (currentIndex === -1 && filtered[filtered.length - 1].explicitCurrent !== false) {
    currentIndex = filtered.length - 1;
  }

  return filtered.map((item, index) => ({
    label: item.label,
    href: item.href,
    current: index === currentIndex,
  }));
}

function resolveHttpUrl(value: string, siteUrl: string): string | undefined {
  const safeValue = sanitizeBreadcrumbHref(value);
  if (!safeValue) return undefined;
  try {
    const base = new URL(siteUrl);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) {
      return undefined;
    }
    const resolved = new URL(safeValue, base);
    if (!['http:', 'https:'].includes(resolved.protocol) || resolved.username || resolved.password) {
      return undefined;
    }
    return resolved.href;
  } catch {
    return undefined;
  }
}

/**
 * Build a Schema.org `BreadcrumbList` JSON-LD object when at least two crumbs
 * and a valid `http:`/`https:` `siteUrl` are available.
 *
 * Matches `breadcrumbGraph()` in `src/lib/structured-data.ts`: every ancestor
 * item must resolve to a valid credential-free HTTP(S) URL; the final item uses
 * its own `href`, falls back to `currentUrl` if supplied, or omits `item` when
 * neither is provided.
 */
export function buildBreadcrumbListGraph(
  items: readonly BreadcrumbItem[],
  options: BreadcrumbJsonLdOptions = {},
): BreadcrumbListJsonLd | undefined {
  const normalized = normalizeBreadcrumbItems(items);
  if (normalized.length < 2) return undefined;

  const siteUrl = nonEmpty(options.siteUrl);
  if (!siteUrl) return undefined;

  const listItems: BreadcrumbListItemJsonLd[] = [];
  for (let i = 0; i < normalized.length; i++) {
    const crumb = normalized[i];
    const isLast = i === normalized.length - 1;
    const rawHref = crumb.href ?? (isLast ? nonEmpty(options.currentUrl) : undefined);
    const resolvedUrl = rawHref ? resolveHttpUrl(rawHref, siteUrl) : undefined;

    if (!isLast && !resolvedUrl) {
      return undefined;
    }

    const entry: BreadcrumbListItemJsonLd = {
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.label,
    };
    if (resolvedUrl) {
      entry.item = resolvedUrl;
    }
    listItems.push(entry);
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: listItems,
  };
}

/** Serialize a JSON-LD object safely for an HTML `<script type="application/ld+json">` tag. */
export function serializeBreadcrumbJsonLd(graph: Record<string, unknown>): string {
  return JSON.stringify(graph)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
