/**
 * Progressive-enhancement controller and pure helpers for the opt-in Baseline
 * FilterBar primitive (`src/components/FilterBar.astro`).
 *
 * - Framework-free; zero runtime npm dependencies.
 * - Upgrades zero-JS real links (`mode="links"`) or `<form method="get">`
 *   (`mode="form"`) with in-page single- and multi-facet filtering, optional
 *   type- and locale-aware sorting, URL query synchronization preserving
 *   unrelated query parameters and browser Back/Forward (`popstate`) history,
 *   `aria-pressed` / `aria-current` state management, live result-count
 *   announcements via `Announcer` (with an internal polite live-region
 *   fallback), explicit empty state and reset control with focus restoration,
 *   and `AbortSignal` teardown across Astro View Transitions and BFCache
 *   `pageshow` restoration.
 */

import { announce } from './announce.ts';

export type FilterBarMode = 'form' | 'links';
export type FilterBarFacetControl = 'buttons' | 'radios' | 'checkboxes' | 'select';
export type FilterBarResolvedControl = 'link' | FilterBarFacetControl;
export type FilterBarMatchMode = 'any' | 'all';
export type FilterBarHistoryMode = 'push' | 'replace';
export type FilterBarSortDirection = 'asc' | 'desc';
export type FilterBarSortType = 'text' | 'number' | 'date';
export type FilterBarChangeReason =
  | 'init'
  | 'filter'
  | 'sort'
  | 'reset'
  | 'popstate'
  | 'bfcache'
  | 'api';

export interface FilterBarOption {
  /** Machine-readable option value matching `data-facet-<param>` item tokens (or `allValue`). */
  value: string;
  /** Visible localized option label. */
  label: string;
  /** Optional explicit zero-JS destination URL (used in `mode="links"`, sanitized). */
  href?: string;
  /** Optional static count displayed alongside the label. */
  count?: number;
}

export interface FilterBarFacet {
  /** Query parameter and `data-facet-<param>` attribute key. */
  param: string;
  /** Visible localized label for the facet group. */
  label: string;
  /** Available choices for this facet. */
  options: readonly FilterBarOption[];
  /** Allow selecting multiple values simultaneously (default `false`). */
  multiple?: boolean;
  /** Within-facet matching logic when `multiple` is `true`: `'any'` (OR, default) or `'all'` (AND). */
  matchMode?: FilterBarMatchMode;
  /** Sentinel value representing "no filter" for single-select facets (default `'all'`). */
  allValue?: string;
  /** Control presentation in `mode="form"` (`'buttons'`, `'radios'`, `'checkboxes'`, or `'select'`). */
  control?: FilterBarFacetControl;
}

export interface FilterBarSortOption {
  /** Query parameter value for this sort option (e.g. `'default'`, `'date-desc'`, `'title-asc'`). */
  value: string;
  /** Visible localized label for the `<option>`. */
  label: string;
  /** Item attribute key reading `data-sort-<by>` (omit to keep server-rendered DOM order). */
  by?: string;
  /** Sort direction (`'asc'` default or `'desc'`). */
  direction?: FilterBarSortDirection;
  /** Value comparison type (`'text'` default, `'number'`, or `'date'`). */
  type?: FilterBarSortType;
}

export interface FilterBarLabels {
  /** Accessible name for the filter landmark (`aria-label` when `labelledBy` is omitted). */
  region: string;
  /** Label for the optional sort `<select>` (default `'Sort by'`). */
  sort: string;
  /** Label for the zero-JS GET form submit button (default `'Apply filters'`). */
  apply: string;
  /** Label for the reset control in the status bar and empty state (default `'Reset filters'`). */
  reset: string;
  /** Plural result count template (`{visible}`, `{total}`). */
  count: string;
  /** Singular result count template when `visible === 1` (`{visible}`, `{total}`). */
  countOne: string;
  /** Zero-result count template when `visible === 0` (`{visible}`, `{total}`). */
  countZero: string;
  /** Live announcement template when sort changes (`{count}`, `{visible}`, `{total}`, `{sort}`). */
  sortedStatus: string;
  /** Default empty-state heading when `slot="empty"` is not provided. */
  emptyTitle: string;
  /** Default empty-state description when `slot="empty"` is not provided. */
  emptyDescription: string;
}

export interface NormalizedFacetConfig {
  param: string;
  multiple: boolean;
  matchMode: FilterBarMatchMode;
  allValue: string;
  optionValues: string[];
}

export interface NormalizedSortConfig {
  value: string;
  label: string;
  by?: string;
  direction: FilterBarSortDirection;
  type: FilterBarSortType;
}

export interface FilterBarSerializedConfig {
  facets: NormalizedFacetConfig[];
  sortOptions: NormalizedSortConfig[];
  sortParam: string;
  defaultSort: string;
  labels: {
    count: string;
    countOne: string;
    countZero: string;
    sortedStatus: string;
  };
}

export interface FilterBarState {
  filters: Record<string, string[]>;
  sort: string;
}

export interface FilterBarChangeDetail {
  id: string;
  filters: Record<string, string[]>;
  sort: string;
  visibleCount: number;
  totalCount: number;
  hasActiveFilters: boolean;
  reason: FilterBarChangeReason;
}

export interface FilterBarApplyOptions {
  updateUrl?: boolean;
  announce?: boolean;
  reason?: FilterBarChangeReason;
  preserveFocus?: boolean;
}

export const VALID_FILTER_BAR_MODES: readonly FilterBarMode[] = Object.freeze(['form', 'links']);
export const VALID_FILTER_BAR_CONTROLS: readonly FilterBarFacetControl[] = Object.freeze([
  'buttons',
  'radios',
  'checkboxes',
  'select',
]);
export const VALID_FILTER_BAR_MATCH_MODES: readonly FilterBarMatchMode[] = Object.freeze([
  'any',
  'all',
]);
export const VALID_FILTER_BAR_HISTORY_MODES: readonly FilterBarHistoryMode[] = Object.freeze([
  'push',
  'replace',
]);
export const VALID_FILTER_BAR_SORT_DIRECTIONS: readonly FilterBarSortDirection[] = Object.freeze([
  'asc',
  'desc',
]);
export const VALID_FILTER_BAR_SORT_TYPES: readonly FilterBarSortType[] = Object.freeze([
  'text',
  'number',
  'date',
]);

export const DEFAULT_FILTER_BAR_LABELS: Readonly<FilterBarLabels> = Object.freeze({
  region: 'Filter items',
  sort: 'Sort by',
  apply: 'Apply filters',
  reset: 'Reset filters',
  count: 'Showing {visible} of {total} items',
  countOne: 'Showing 1 of {total} items',
  countZero: 'No items match the current filters',
  sortedStatus: '{count}, sorted by {sort}',
  emptyTitle: 'No matching items',
  emptyDescription: 'Try clearing or adjusting your active filters.',
});

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

function nonEmpty(value?: string | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Normalizes a string into an HTML-safe, CSS-selector-safe element ID.
 */
export function sanitizeFilterBarId(value: string, fallback = 'filter-bar'): string {
  const cleaned = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_.:-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return fallback;
  return /^[A-Za-z]/.test(cleaned) ? cleaned : `${fallback}-${cleaned}`;
}

/**
 * Normalizes a facet or sort key into a lowercase URL- and `data-*`-safe token.
 */
export function sanitizeFilterParam(value: string): string {
  const cleaned = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return '';
  return /^[a-z0-9]/.test(cleaned) ? cleaned : '';
}

/**
 * Sanitizes a zero-JS form `action` or link `href` URL.
 * Accepts root-relative `/...`, relative `./...`, query `?`, fragment `#`,
 * or credential-free `http:` / `https:` URLs. Rejects `javascript:`, `data:`,
 * `vbscript:`, protocol-relative `//`, credentials, and control characters.
 */
export function sanitizeFilterHref(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (CONTROL_CHARS_RE.test(trimmed)) return undefined;
  if (trimmed.startsWith('//')) return undefined;
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('?') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../')
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    if (parsed.username || parsed.password) return undefined;
    return trimmed;
  } catch {
    return undefined;
  }
}

export function normalizeFilterBarMode(value?: string | null): FilterBarMode {
  if (value && (VALID_FILTER_BAR_MODES as readonly string[]).includes(value)) {
    return value as FilterBarMode;
  }
  return 'form';
}

export function normalizeFilterBarMatchMode(value?: string | null): FilterBarMatchMode {
  if (value && (VALID_FILTER_BAR_MATCH_MODES as readonly string[]).includes(value)) {
    return value as FilterBarMatchMode;
  }
  return 'any';
}

export function normalizeFilterBarHistoryMode(value?: string | null): FilterBarHistoryMode {
  if (value && (VALID_FILTER_BAR_HISTORY_MODES as readonly string[]).includes(value)) {
    return value as FilterBarHistoryMode;
  }
  return 'push';
}

export function normalizeFilterBarSortDirection(value?: string | null): FilterBarSortDirection {
  if (value && (VALID_FILTER_BAR_SORT_DIRECTIONS as readonly string[]).includes(value)) {
    return value as FilterBarSortDirection;
  }
  return 'asc';
}

export function normalizeFilterBarSortType(value?: string | null): FilterBarSortType {
  if (value && (VALID_FILTER_BAR_SORT_TYPES as readonly string[]).includes(value)) {
    return value as FilterBarSortType;
  }
  return 'text';
}

/**
 * Resolves the control presentation for a facet based on `mode`, explicit
 * `facet.control`, `facet.multiple`, and total facet count.
 */
export function resolveFacetControl(
  facet: Pick<FilterBarFacet, 'multiple' | 'control'>,
  mode: FilterBarMode,
  totalFacets: number,
): FilterBarResolvedControl {
  if (mode === 'links') return 'link';
  if (
    facet.control &&
    (VALID_FILTER_BAR_CONTROLS as readonly string[]).includes(facet.control)
  ) {
    if (facet.multiple && facet.control !== 'checkboxes') {
      return 'checkboxes';
    }
    return facet.control;
  }
  if (facet.multiple) return 'checkboxes';
  return totalFacets <= 1 ? 'buttons' : 'radios';
}

/**
 * Resolves localized `FilterBar` labels, falling back to English defaults when
 * any override is omitted or whitespace-only.
 */
export function resolveFilterBarLabels(
  overrides?: Partial<FilterBarLabels>,
  labelShorthand?: string,
): FilterBarLabels {
  return {
    region:
      nonEmpty(overrides?.region) ||
      nonEmpty(labelShorthand) ||
      DEFAULT_FILTER_BAR_LABELS.region,
    sort: nonEmpty(overrides?.sort) || DEFAULT_FILTER_BAR_LABELS.sort,
    apply: nonEmpty(overrides?.apply) || DEFAULT_FILTER_BAR_LABELS.apply,
    reset: nonEmpty(overrides?.reset) || DEFAULT_FILTER_BAR_LABELS.reset,
    count: nonEmpty(overrides?.count) || DEFAULT_FILTER_BAR_LABELS.count,
    countOne: nonEmpty(overrides?.countOne) || DEFAULT_FILTER_BAR_LABELS.countOne,
    countZero: nonEmpty(overrides?.countZero) || DEFAULT_FILTER_BAR_LABELS.countZero,
    sortedStatus: nonEmpty(overrides?.sortedStatus) || DEFAULT_FILTER_BAR_LABELS.sortedStatus,
    emptyTitle: nonEmpty(overrides?.emptyTitle) || DEFAULT_FILTER_BAR_LABELS.emptyTitle,
    emptyDescription:
      nonEmpty(overrides?.emptyDescription) || DEFAULT_FILTER_BAR_LABELS.emptyDescription,
  };
}

function replaceTemplate(template: string, tokens: Record<string, string>): string {
  let output = String(template ?? '');
  for (const [key, value] of Object.entries(tokens)) {
    output = output.split(`{${key}}`).join(value);
  }
  return output;
}

/**
 * Formats the visible result count or live announcement string using localized
 * templates. When `sortLabel` is supplied (on sort changes), expands
 * `sortedStatus`.
 */
export function formatFilterCount(
  labels: Pick<FilterBarLabels, 'count' | 'countOne' | 'countZero' | 'sortedStatus'>,
  visible: number,
  total: number,
  sortLabel?: string,
): string {
  const safeVisible = Number.isFinite(visible) ? Math.max(0, Math.trunc(visible)) : 0;
  const safeTotal = Number.isFinite(total) ? Math.max(0, Math.trunc(total)) : 0;
  const baseTemplate =
    safeVisible === 0
      ? labels.countZero
      : safeVisible === 1
        ? labels.countOne
        : labels.count;
  const countText = replaceTemplate(baseTemplate, {
    visible: String(safeVisible),
    total: String(safeTotal),
  });
  const trimmedSort = nonEmpty(sortLabel);
  if (!trimmedSort) return countText;
  return replaceTemplate(labels.sortedStatus, {
    count: countText,
    visible: String(safeVisible),
    total: String(safeTotal),
    sort: trimmedSort,
  });
}

/**
 * Splits a `data-facet-<param>` attribute value into normalized, deduplicated
 * lowercase tokens. Accepts whitespace and/or comma separation.
 */
export function parseItemTokens(raw?: string | null): string[] {
  if (typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of trimmed.split(/[\s,]+/)) {
    const normalized = part.trim().toLowerCase();
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      tokens.push(normalized);
    }
  }
  return tokens;
}

export function normalizeOptionValue(value?: string | null): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * Normalizes a single facet's active value(s) against its `multiple` and
 * `allValue` rules. Returns `[]` when unrestricted (no filter active).
 */
export function normalizeFacetSelection(
  rawValues: string | readonly string[] | null | undefined,
  facet: Pick<NormalizedFacetConfig, 'multiple' | 'allValue'>,
): string[] {
  const allToken = normalizeOptionValue(facet.allValue || 'all');
  const list =
    typeof rawValues === 'string'
      ? [rawValues]
      : Array.isArray(rawValues)
        ? rawValues
        : [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const entry of list) {
    const token = normalizeOptionValue(entry);
    if (!token) continue;
    if (!facet.multiple && token === allToken) {
      return [];
    }
    if (facet.multiple && token === allToken) continue;
    if (!seen.has(token)) {
      seen.add(token);
      cleaned.push(token);
    }
  }
  if (!facet.multiple) {
    return cleaned.length > 0 ? [cleaned[0]] : [];
  }
  return cleaned;
}

/**
 * Normalizes a full filter + sort state object. Unknown sort values safely fall
 * back to `defaultSort` so malformed query params never break DOM ordering.
 */
export function normalizeFilterState(
  raw: {
    filters?: Record<string, string | readonly string[] | undefined>;
    sort?: string | null;
  },
  facets: readonly NormalizedFacetConfig[],
  sortOptions: readonly Pick<NormalizedSortConfig, 'value'>[],
  defaultSort: string,
): FilterBarState {
  const filters: Record<string, string[]> = {};
  for (const facet of facets) {
    filters[facet.param] = normalizeFacetSelection(raw.filters?.[facet.param], facet);
  }
  const normalizedDefault = nonEmpty(defaultSort) || sortOptions[0]?.value || 'default';
  const requestedSort = nonEmpty(raw.sort);
  const validSortValues = new Set(sortOptions.map((opt) => opt.value));
  let resolvedSort = normalizedDefault;
  if (requestedSort) {
    if (validSortValues.size === 0 || validSortValues.has(requestedSort)) {
      resolvedSort = requestedSort;
    }
  }
  return { filters, sort: resolvedSort };
}

/**
 * Parses managed filter and sort parameters from a URL query string.
 */
export function parseFilterStateFromSearch(
  search: string,
  facets: readonly NormalizedFacetConfig[],
  sortOptions: readonly Pick<NormalizedSortConfig, 'value'>[],
  defaultSort: string,
  sortParam = 'sort',
): FilterBarState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawFilters: Record<string, string[]> = {};
  for (const facet of facets) {
    const values = params.getAll(facet.param);
    if (values.length > 0) {
      rawFilters[facet.param] = values;
    }
  }
  const rawSort = sortParam ? params.get(sortParam) : null;
  return normalizeFilterState(
    { filters: rawFilters, sort: rawSort },
    facets,
    sortOptions,
    defaultSort,
  );
}

/**
 * Returns `true` if `search` contains at least one managed facet or sort param.
 */
export function searchHasManagedParams(
  search: string,
  facets: readonly Pick<NormalizedFacetConfig, 'param'>[],
  sortParam = 'sort',
  hasSort = false,
): boolean {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  for (const facet of facets) {
    if (params.has(facet.param)) return true;
  }
  if (hasSort && sortParam && params.has(sortParam)) return true;
  return false;
}

/**
 * Computes a new `URLSearchParams` preserving all unrelated query parameters
 * while updating only this `FilterBar`'s managed facet and sort parameters.
 * Default / unrestricted values are removed so shareable URLs stay clean.
 */
export function buildFilterSearchParams(
  baseSearch: string,
  state: FilterBarState,
  facets: readonly NormalizedFacetConfig[],
  defaultSort: string,
  sortParam = 'sort',
  hasSort = false,
): URLSearchParams {
  const params = new URLSearchParams(baseSearch.startsWith('?') ? baseSearch.slice(1) : baseSearch);
  for (const facet of facets) {
    params.delete(facet.param);
    const active = normalizeFacetSelection(state.filters[facet.param], facet);
    for (const value of active) {
      params.append(facet.param, value);
    }
  }
  if (hasSort && sortParam) {
    params.delete(sortParam);
    const normalizedDefault = nonEmpty(defaultSort) || 'default';
    const currentSort = nonEmpty(state.sort);
    if (currentSort && currentSort !== normalizedDefault) {
      params.set(sortParam, currentSort);
    }
  }
  return params;
}

/**
 * Builds a clean relative or absolute URL combining `baseAction`, preserved
 * unrelated query params from `baseSearch`, updated managed filter/sort params,
 * and optional `hash`.
 */
export function buildFilterUrl(
  baseAction: string,
  baseSearch: string,
  state: FilterBarState,
  facets: readonly NormalizedFacetConfig[],
  defaultSort: string,
  sortParam = 'sort',
  hasSort = false,
  hash = '',
): string {
  const cleanAction = nonEmpty(baseAction);
  let pathPart = cleanAction;
  let actionSearch = '';
  let actionHash = '';

  const hashIdx = pathPart.indexOf('#');
  if (hashIdx !== -1) {
    actionHash = pathPart.slice(hashIdx);
    pathPart = pathPart.slice(0, hashIdx);
  }
  const queryIdx = pathPart.indexOf('?');
  if (queryIdx !== -1) {
    actionSearch = pathPart.slice(queryIdx + 1);
    pathPart = pathPart.slice(0, queryIdx);
  }

  const effectiveBaseSearch = baseSearch || actionSearch;
  const params = buildFilterSearchParams(
    effectiveBaseSearch,
    state,
    facets,
    defaultSort,
    sortParam,
    hasSort,
  );
  const queryString = params.toString();
  const effectiveHash = hash || actionHash;
  const basePath = pathPart || './';
  return `${basePath}${queryString ? `?${queryString}` : ''}${effectiveHash}`;
}

/**
 * Returns the next `FilterBarState` produced by toggling or selecting `value`
 * on `facet`.
 */
export function buildToggleFacetState(
  currentState: FilterBarState,
  facet: NormalizedFacetConfig,
  rawValue: string,
): FilterBarState {
  const nextFilters: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(currentState.filters)) {
    nextFilters[key] = [...list];
  }
  const token = normalizeOptionValue(rawValue);
  const allToken = normalizeOptionValue(facet.allValue || 'all');

  if (!facet.multiple) {
    if (!token || token === allToken) {
      nextFilters[facet.param] = [];
    } else {
      nextFilters[facet.param] = [token];
    }
  } else {
    const existing = nextFilters[facet.param] ?? [];
    if (!token || token === allToken) {
      nextFilters[facet.param] = [];
    } else if (existing.includes(token)) {
      nextFilters[facet.param] = existing.filter((v) => v !== token);
    } else {
      const next = [...existing, token];
      // Preserve canonical option order when known so shareable URLs are deterministic
      if (facet.optionValues.length > 0) {
        const order = new Map(facet.optionValues.map((val, idx) => [val, idx]));
        next.sort((a, b) => (order.get(a) ?? 9999) - (order.get(b) ?? 9999));
      }
      nextFilters[facet.param] = next;
    }
  }

  return {
    filters: nextFilters,
    sort: currentState.sort,
  };
}

/**
 * Returns `true` when at least one facet filter is active or the active sort
 * differs from `defaultSort`.
 */
export function isFilterStateActive(
  state: FilterBarState,
  facets: readonly NormalizedFacetConfig[],
  defaultSort: string,
  hasSort = false,
): boolean {
  for (const facet of facets) {
    const selected = state.filters[facet.param];
    if (selected && selected.length > 0) return true;
  }
  if (hasSort) {
    const normalizedDefault = nonEmpty(defaultSort) || 'default';
    if (nonEmpty(state.sort) && nonEmpty(state.sort) !== normalizedDefault) {
      return true;
    }
  }
  return false;
}

/**
 * Returns `true` when two normalized `FilterBarState` objects have identical
 * active filter selections and (when sorting is enabled) identical sort values.
 */
export function areFilterStatesEqual(
  a: FilterBarState,
  b: FilterBarState,
  facets: readonly NormalizedFacetConfig[],
  hasSort = false,
): boolean {
  if (hasSort && nonEmpty(a.sort) !== nonEmpty(b.sort)) {
    return false;
  }
  for (const facet of facets) {
    const listA = a.filters[facet.param] ?? [];
    const listB = b.filters[facet.param] ?? [];
    if (listA.length !== listB.length) return false;
    for (let i = 0; i < listA.length; i += 1) {
      if (listA[i] !== listB[i]) return false;
    }
  }
  return true;
}

/**
 * Evaluates whether an item (with per-facet token arrays) matches all active
 * facets in `state`. Different facets combine with AND; within a multi-select
 * facet, `matchMode === 'all'` requires every selected token while `'any'`
 * (default) requires at least one selected token.
 */
export function doesItemMatchFilters(
  itemFacets: Record<string, readonly string[]>,
  state: FilterBarState,
  facets: readonly NormalizedFacetConfig[],
): boolean {
  for (const facet of facets) {
    const selected = state.filters[facet.param];
    if (!selected || selected.length === 0) continue;
    const itemTokens = itemFacets[facet.param] ?? [];
    if (itemTokens.length === 0) return false;
    if (facet.multiple && facet.matchMode === 'all') {
      for (const req of selected) {
        if (!itemTokens.includes(req)) return false;
      }
    } else {
      let matched = false;
      for (const req of selected) {
        if (itemTokens.includes(req)) {
          matched = true;
          break;
        }
      }
      if (!matched) return false;
    }
  }
  return true;
}

function parseSortableNumber(raw?: string | null): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function parseSortableDate(raw?: string | null): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Compares two raw sort attribute values according to `type` and `direction`.
 * Missing, blank, or unparseable values always sort LAST regardless of direction.
 */
export function compareSortValues(
  aRaw: string | null | undefined,
  bRaw: string | null | undefined,
  type: FilterBarSortType,
  direction: FilterBarSortDirection,
  collator?: Intl.Collator,
): number {
  const dir = direction === 'desc' ? -1 : 1;

  if (type === 'number') {
    const aNum = parseSortableNumber(aRaw);
    const bNum = parseSortableNumber(bRaw);
    if (aNum === null && bNum === null) return 0;
    if (aNum === null) return 1;
    if (bNum === null) return -1;
    return (aNum - bNum) * dir;
  }

  if (type === 'date') {
    const aDate = parseSortableDate(aRaw);
    const bDate = parseSortableDate(bRaw);
    if (aDate === null && bDate === null) return 0;
    if (aDate === null) return 1;
    if (bDate === null) return -1;
    return (aDate - bDate) * dir;
  }

  const aText = nonEmpty(aRaw);
  const bText = nonEmpty(bRaw);
  if (!aText && !bText) return 0;
  if (!aText) return 1;
  if (!bText) return -1;

  const cmp = collator
    ? collator.compare(aText, bText)
    : aText.localeCompare(bText, undefined, { numeric: true, sensitivity: 'base' });
  return cmp * dir;
}

export interface SortableItemEntry<T> {
  item: T;
  initialIndex: number;
  sortValue: string | null;
}

/**
 * Stable, deterministic sort preserving `initialIndex` on ties or when
 * `sortOption.by` is omitted (original server-rendered order).
 */
export function sortFilterEntries<T>(
  entries: readonly SortableItemEntry<T>[],
  sortOption: Pick<NormalizedSortConfig, 'by' | 'direction' | 'type'> | undefined,
  locale = 'en',
): T[] {
  const copy = [...entries];
  if (!sortOption || !sortOption.by) {
    copy.sort((a, b) => a.initialIndex - b.initialIndex);
    return copy.map((e) => e.item);
  }

  let collator: Intl.Collator | undefined;
  if (sortOption.type === 'text' && typeof Intl !== 'undefined' && Intl.Collator) {
    try {
      collator = new Intl.Collator(locale || 'en', { numeric: true, sensitivity: 'base' });
    } catch {
      collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    }
  }

  copy.sort((a, b) => {
    const cmp = compareSortValues(
      a.sortValue,
      b.sortValue,
      sortOption.type,
      sortOption.direction,
      collator,
    );
    return cmp !== 0 ? cmp : a.initialIndex - b.initialIndex;
  });
  return copy.map((e) => e.item);
}

/**
 * Returns `true` when an anchor click should be left to the browser (e.g.
 * modifier keys for new tab, non-primary mouse button, download, or external
 * target).
 */
export function isModifiedOrExternalClick(event: MouseEvent, anchor?: HTMLAnchorElement | null): boolean {
  if (event.defaultPrevented) return true;
  if (event.button !== 0) return true;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return true;
  if (anchor) {
    const target = nonEmpty(anchor.getAttribute('target'));
    if (target && target.toLowerCase() !== '_self') return true;
    if (anchor.hasAttribute('download')) return true;
  }
  return false;
}

function escapeSelectorValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/([^\w-])/g, '\\$1');
}

function parseSerializedConfig(root: HTMLElement): FilterBarSerializedConfig {
  const fallback: FilterBarSerializedConfig = {
    facets: [],
    sortOptions: [],
    sortParam: sanitizeFilterParam(root.getAttribute('data-filter-bar-sort-param') || 'sort') || 'sort',
    defaultSort: nonEmpty(root.getAttribute('data-filter-bar-default-sort')) || 'default',
    labels: {
      count: DEFAULT_FILTER_BAR_LABELS.count,
      countOne: DEFAULT_FILTER_BAR_LABELS.countOne,
      countZero: DEFAULT_FILTER_BAR_LABELS.countZero,
      sortedStatus: DEFAULT_FILTER_BAR_LABELS.sortedStatus,
    },
  };

  const rawJson = root.getAttribute('data-filter-bar-config');
  if (!rawJson) return fallback;
  try {
    const parsed = JSON.parse(rawJson) as Partial<FilterBarSerializedConfig>;
    return {
      facets: Array.isArray(parsed.facets) ? parsed.facets : fallback.facets,
      sortOptions: Array.isArray(parsed.sortOptions) ? parsed.sortOptions : fallback.sortOptions,
      sortParam: nonEmpty(parsed.sortParam) || fallback.sortParam,
      defaultSort: nonEmpty(parsed.defaultSort) || fallback.defaultSort,
      labels: {
        count: nonEmpty(parsed.labels?.count) || fallback.labels.count,
        countOne: nonEmpty(parsed.labels?.countOne) || fallback.labels.countOne,
        countZero: nonEmpty(parsed.labels?.countZero) || fallback.labels.countZero,
        sortedStatus: nonEmpty(parsed.labels?.sortedStatus) || fallback.labels.sortedStatus,
      },
    };
  } catch {
    return fallback;
  }
}

function discoverExtraFacets(
  root: HTMLElement,
  existing: readonly NormalizedFacetConfig[],
): NormalizedFacetConfig[] {
  const known = new Set(existing.map((f) => f.param));
  const discovered = new Map<string, NormalizedFacetConfig>();

  const register = (
    paramRaw: string | null,
    valueRaw: string | null,
    isCheckbox: boolean,
    matchModeRaw?: string | null,
    allValueRaw?: string | null,
  ) => {
    const param = sanitizeFilterParam(paramRaw || '');
    if (!param || known.has(param)) return;
    let entry = discovered.get(param);
    if (!entry) {
      entry = {
        param,
        multiple: isCheckbox,
        matchMode: normalizeFilterBarMatchMode(matchModeRaw),
        allValue: normalizeOptionValue(allValueRaw || 'all') || 'all',
        optionValues: [],
      };
      discovered.set(param, entry);
    }
    if (isCheckbox) entry.multiple = true;
    if (matchModeRaw) entry.matchMode = normalizeFilterBarMatchMode(matchModeRaw);
    if (allValueRaw) {
      const normalizedAll = normalizeOptionValue(allValueRaw);
      if (normalizedAll) entry.allValue = normalizedAll;
    }
    const val = normalizeOptionValue(valueRaw);
    if (val && !entry.optionValues.includes(val)) {
      entry.optionValues.push(val);
    }
  };

  root.querySelectorAll<HTMLElement>('[data-filter-bar-option][data-filter-facet]').forEach((el) => {
    register(
      el.getAttribute('data-filter-facet'),
      el.getAttribute('data-filter-value') ?? (el as HTMLButtonElement).value,
      el.getAttribute('data-filter-multiple') === 'true',
      el.getAttribute('data-filter-match-mode'),
      el.getAttribute('data-filter-all-value'),
    );
  });

  root.querySelectorAll<HTMLElement>('[data-filter-bar-input][data-filter-facet]').forEach((el) => {
    const tag = el.tagName?.toLowerCase();
    const param = el.getAttribute('data-filter-facet');
    const matchMode = el.getAttribute('data-filter-match-mode');
    const allValue = el.getAttribute('data-filter-all-value');
    if (tag === 'select') {
      const select = el as HTMLSelectElement;
      const opts = Array.from(select.options ?? []);
      if (opts.length === 0) {
        register(param, select.value, Boolean(select.multiple), matchMode, allValue);
      } else {
        for (const opt of opts) {
          register(param, opt.value, Boolean(select.multiple), matchMode, allValue);
        }
      }
    } else {
      const input = el as HTMLInputElement;
      register(param, input.value, input.type === 'checkbox', matchMode, allValue);
    }
  });

  return [...existing, ...discovered.values()];
}

const activeControllers = new WeakMap<HTMLElement, FilterBarController>();
const liveControllers = new Set<FilterBarController>();

export class FilterBarController {
  readonly root: HTMLElement;
  readonly id: string;
  readonly mode: FilterBarMode;
  readonly targetId: string;
  readonly emptyId: string;
  readonly announcerId: string;
  readonly syncUrl: boolean;
  readonly historyMode: FilterBarHistoryMode;
  readonly autoApply: boolean;
  readonly baseAction: string;
  readonly facets: NormalizedFacetConfig[];
  readonly sortOptions: NormalizedSortConfig[];
  readonly sortParam: string;
  readonly defaultSort: string;
  readonly labels: FilterBarSerializedConfig['labels'];

  private readonly lifetime = new AbortController();
  private readonly initialItemOrder = new WeakMap<HTMLElement, number>();
  private nextOrderIndex = 0;
  private boundExternalEmptyEl: HTMLElement | null = null;
  private singleButtonFacetParam = '';

  private formEl: HTMLFormElement | null = null;
  private sortFormEl: HTMLFormElement | null = null;
  private sortSelectEl: HTMLSelectElement | null = null;
  private countEl: HTMLElement | null = null;
  private emptyEl: HTMLElement | null = null;
  private fallbackLiveEl: HTMLElement | null = null;

  private _state: FilterBarState;
  private _visibleCount = 0;
  private _totalCount = 0;
  private _hasActiveFilters = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.id = nonEmpty(root.getAttribute('data-filter-bar-id')) || nonEmpty(root.id) || 'filter-bar';
    this.mode = normalizeFilterBarMode(root.getAttribute('data-filter-bar-mode'));
    this.targetId = nonEmpty(root.getAttribute('data-filter-bar-target'));
    this.emptyId =
      nonEmpty(root.getAttribute('data-filter-bar-empty-id')) ||
      nonEmpty(root.getAttribute('data-filter-bar-empty'));
    this.announcerId = nonEmpty(root.getAttribute('data-filter-bar-announcer'));
    this.syncUrl = root.getAttribute('data-filter-bar-sync-url') !== 'false';
    this.historyMode = normalizeFilterBarHistoryMode(
      root.getAttribute('data-filter-bar-history-mode'),
    );
    this.autoApply = root.getAttribute('data-filter-bar-auto-apply') !== 'false';
    this.baseAction = nonEmpty(root.getAttribute('data-filter-bar-action'));
    this.singleButtonFacetParam = sanitizeFilterParam(
      root.getAttribute('data-filter-bar-single-button-facet') || '',
    );

    const parsed = parseSerializedConfig(root);
    this.facets = discoverExtraFacets(root, parsed.facets);
    this.sortOptions = parsed.sortOptions;
    this.sortParam = parsed.sortParam;
    this.defaultSort = parsed.defaultSort;
    this.labels = parsed.labels;

    this.formEl = root.querySelector<HTMLFormElement>('[data-filter-bar-form]');
    this.sortFormEl = root.querySelector<HTMLFormElement>('[data-filter-bar-sort-form]');
    this.sortSelectEl = root.querySelector<HTMLSelectElement>('[data-filter-bar-sort]');
    this.countEl = root.querySelector<HTMLElement>('[data-filter-bar-count]');
    this.fallbackLiveEl = root.querySelector<HTMLElement>('[data-filter-bar-live]');
    this.emptyEl = this.resolveEmptyElement();

    this.recordInitialItemOrder();

    const initialDomState = this.readStateFromDom();
    const initialSearch = typeof window !== 'undefined' ? window.location?.search ?? '' : '';
    const hasUrlParams =
      this.syncUrl &&
      searchHasManagedParams(initialSearch, this.facets, this.sortParam, this.hasSort);

    this._state = hasUrlParams
      ? parseFilterStateFromSearch(
          initialSearch,
          this.facets,
          this.sortOptions,
          this.defaultSort,
          this.sortParam,
        )
      : initialDomState;

    this.enhanceMarkup();
    this.bindEvents();
    this.applyState(this._state, { updateUrl: false, announce: false, reason: 'init' });

    liveControllers.add(this);
  }

  get hasSort(): boolean {
    return this.sortOptions.length > 0 || Boolean(this.sortSelectEl);
  }

  private get hasClientItems(): boolean {
    return this.getItems().length > 0;
  }

  get state(): FilterBarState {
    const filters: Record<string, string[]> = {};
    for (const [key, values] of Object.entries(this._state.filters)) {
      filters[key] = [...values];
    }
    return { filters, sort: this._state.sort };
  }

  get visibleCount(): number {
    return this._visibleCount;
  }

  get totalCount(): number {
    return this._totalCount;
  }

  get hasActiveFilters(): boolean {
    return this._hasActiveFilters;
  }

  get isDestroyed(): boolean {
    return this.lifetime.signal.aborted;
  }

  get abortSignal(): AbortSignal {
    return this.lifetime.signal;
  }

  private resolveEmptyElement(): HTMLElement | null {
    if (this.emptyId && typeof document !== 'undefined') {
      const ext = document.getElementById(this.emptyId);
      if (ext) return ext;
    }
    return this.root.querySelector<HTMLElement>('[data-filter-bar-empty]');
  }

  private resolveTargetContainer(): HTMLElement | null {
    if (this.targetId && typeof document !== 'undefined') {
      const ext = document.getElementById(this.targetId);
      if (ext) return ext;
    }
    return (
      this.root.querySelector<HTMLElement>('[data-filter-bar-results]') ??
      this.root.querySelector<HTMLElement>('[data-filter-bar-list]') ??
      this.root
    );
  }

  private getItems(): HTMLElement[] {
    const container = this.resolveTargetContainer();
    if (!container) return [];
    const items = Array.from(container.querySelectorAll<HTMLElement>('[data-filter-bar-item]'));
    for (const item of items) {
      if (!this.initialItemOrder.has(item)) {
        this.initialItemOrder.set(item, this.nextOrderIndex);
        this.nextOrderIndex += 1;
      }
    }
    return items;
  }

  private recordInitialItemOrder(): void {
    this.getItems();
  }

  private resolveLocale(): string {
    const closestLang = this.root.closest?.('[lang]')?.getAttribute('lang');
    if (closestLang && closestLang.trim()) return closestLang.trim();
    if (typeof document !== 'undefined') {
      const docLang = document.documentElement?.getAttribute?.('lang');
      if (docLang && docLang.trim()) return docLang.trim();
    }
    return 'en';
  }

  private readStateFromDom(): FilterBarState {
    const rawFilters: Record<string, string[]> = {};
    for (const facet of this.facets) {
      rawFilters[facet.param] = [];
    }

    // Read <input> and <select> controls
    this.root
      .querySelectorAll<HTMLElement>('[data-filter-bar-input][data-filter-facet]')
      .forEach((el) => {
        const param = sanitizeFilterParam(el.getAttribute('data-filter-facet') || '');
        if (!param) return;
        const tag = el.tagName?.toLowerCase();
        if (tag === 'select') {
          const select = el as HTMLSelectElement;
          const selectedValues = select.multiple
            ? Array.from(select.selectedOptions ?? []).map((o) => o.value)
            : [select.value];
          rawFilters[param] = selectedValues;
        } else {
          const input = el as HTMLInputElement;
          if (input.checked) {
            if (!rawFilters[param]) rawFilters[param] = [];
            rawFilters[param].push(input.value);
          }
        }
      });

    // Read <button aria-pressed="true"> or <a aria-current="true"> option controls
    this.root
      .querySelectorAll<HTMLElement>('[data-filter-bar-option][data-filter-facet]')
      .forEach((el) => {
        const param = sanitizeFilterParam(el.getAttribute('data-filter-facet') || '');
        if (!param) return;
        const isActive =
          el.getAttribute('aria-pressed') === 'true' ||
          el.getAttribute('aria-current') === 'true' ||
          el.getAttribute('aria-current') === 'page';
        if (!isActive) return;
        const val = el.getAttribute('data-filter-value') ?? (el as HTMLButtonElement).value ?? '';
        if (!rawFilters[param]) rawFilters[param] = [];
        rawFilters[param].push(val);
      });

    const rawSort = this.sortSelectEl ? this.sortSelectEl.value : this.defaultSort;
    return normalizeFilterState(
      { filters: rawFilters, sort: rawSort },
      this.facets,
      this.sortOptions,
      this.defaultSort,
    );
  }

  private enhanceMarkup(): void {
    this.root.setAttribute('data-filter-bar-enhanced', 'true');
    if (this.autoApply && this.hasClientItems) {
      this.root.querySelectorAll<HTMLElement>('[data-filter-bar-submit]').forEach((btn) => {
        btn.hidden = true;
      });
    }
  }

  private bindEvents(): void {
    const { signal } = this.lifetime;

    // Click handler for link options, button options, and reset controls
    this.root.addEventListener(
      'click',
      (event) => {
        if (!this.hasClientItems) return;
        const target = event.target as HTMLElement | null;
        if (!target || typeof target.closest !== 'function') return;

        const resetEl = target.closest<HTMLElement>('[data-filter-bar-reset]');
        if (resetEl && this.root.contains(resetEl)) {
          const anchor = resetEl.tagName?.toLowerCase() === 'a' ? (resetEl as HTMLAnchorElement) : null;
          if (anchor && isModifiedOrExternalClick(event as MouseEvent, anchor)) return;
          event.preventDefault();
          const wasInsideEmpty = Boolean(this.emptyEl?.contains(resetEl));
          this.reset({ preserveFocus: true, fromEmptyState: wasInsideEmpty });
          return;
        }

        const optionEl = target.closest<HTMLElement>('[data-filter-bar-option]');
        if (optionEl && this.root.contains(optionEl)) {
          const anchor =
            optionEl.tagName?.toLowerCase() === 'a' ? (optionEl as HTMLAnchorElement) : null;
          if (anchor && isModifiedOrExternalClick(event as MouseEvent, anchor)) return;
          event.preventDefault();
          const param = sanitizeFilterParam(optionEl.getAttribute('data-filter-facet') || '');
          const value =
            optionEl.getAttribute('data-filter-value') ??
            (optionEl as HTMLButtonElement).value ??
            '';
          if (param) {
            this.activateOptionControl(optionEl, param, value);
          }
        }
      },
      { signal },
    );

    // Also handle reset clicks when an external emptyId element is used
    this.bindExternalEmptyListener();

    // Change handler for native radios, checkboxes, facet selects, and sort select
    this.root.addEventListener(
      'change',
      (event) => {
        if (!this.autoApply || !this.hasClientItems) return;
        const target = event.target as HTMLElement | null;
        if (!target) return;

        if (target === this.sortSelectEl || target.hasAttribute('data-filter-bar-sort')) {
          const nextSort = (target as HTMLSelectElement).value;
          this.setSort(nextSort);
          return;
        }

        if (target.hasAttribute('data-filter-bar-input')) {
          const nextState = this.readStateFromDom();
          this.applyState(nextState, { updateUrl: true, announce: true, reason: 'filter' });
        }
      },
      { signal },
    );

    // Intercept GET form submission (both main form and links-mode sort form)
    const onSubmit = (event: Event) => {
      if (!this.hasClientItems) return;
      event.preventDefault();
      const submitEvent = event as SubmitEvent;
      const submitter = submitEvent.submitter as HTMLElement | null;
      if (submitter?.hasAttribute?.('data-filter-bar-option')) {
        const param = sanitizeFilterParam(submitter.getAttribute('data-filter-facet') || '');
        const value =
          submitter.getAttribute('data-filter-value') ??
          (submitter as HTMLButtonElement).value ??
          '';
        if (param) {
          this.activateOptionControl(submitter, param, value);
          return;
        }
      }
      const nextState = this.readStateFromDom();
      const sortChanged = nextState.sort !== this._state.sort;
      this.applyState(nextState, {
        updateUrl: true,
        announce: true,
        reason: sortChanged ? 'sort' : 'filter',
      });
    };

    this.formEl?.addEventListener('submit', onSubmit, { signal });
    this.sortFormEl?.addEventListener('submit', onSubmit, { signal });

    // URL history synchronization on browser Back/Forward
    if (this.syncUrl && typeof window !== 'undefined') {
      window.addEventListener(
        'popstate',
        () => {
          if (this.isDestroyed) return;
          this.syncFromUrl('popstate', true);
        },
        { signal },
      );
    }
  }

  private bindExternalEmptyListener(): void {
    if (!this.emptyEl || this.root.contains(this.emptyEl) || this.boundExternalEmptyEl === this.emptyEl) {
      return;
    }
    this.boundExternalEmptyEl = this.emptyEl;
    const { signal } = this.lifetime;
    this.emptyEl.addEventListener(
      'click',
      (event) => {
        if (!this.hasClientItems) return;
        const target = event.target as HTMLElement | null;
        if (!target || typeof target.closest !== 'function') return;
        const resetEl = target.closest<HTMLElement>('[data-filter-bar-reset]');
        if (!resetEl) return;
        const anchor =
          resetEl.tagName?.toLowerCase() === 'a' ? (resetEl as HTMLAnchorElement) : null;
        if (anchor && isModifiedOrExternalClick(event as MouseEvent, anchor)) return;
        event.preventDefault();
        this.reset({ preserveFocus: true, fromEmptyState: true });
      },
      { signal },
    );
  }

  private activateOptionControl(optionEl: HTMLElement, param: string, value: string): void {
    const facet = this.facets.find((f) => f.param === param);
    if (!facet) return;
    // Submit-type button options inside a GET form mirror native form submission by
    // preserving any pending sort or input edits (essential when autoApply={false}).
    const isFormSubmitButton =
      optionEl.tagName?.toLowerCase() === 'button' && Boolean(this.formEl?.contains(optionEl));
    const baseState = isFormSubmitButton ? this.readStateFromDom() : this._state;
    const nextState = buildToggleFacetState(baseState, facet, value);
    const sortChanged = this.hasSort && nextState.sort !== this._state.sort;
    this.applyState(nextState, {
      updateUrl: true,
      announce: true,
      reason: sortChanged ? 'sort' : 'filter',
    });
  }

  /**
   * Re-reads `window.location.search` and synchronizes controls, items, count,
   * and empty state without mutating history. When the bar's managed state did
   * not change (e.g. another FilterBar on the page caused the popstate), skips
   * redundant announcements and change events while refreshing dynamic links.
   */
  syncFromUrl(reason: FilterBarChangeReason = 'popstate', shouldAnnounce = false): void {
    if (this.isDestroyed || typeof window === 'undefined') return;
    const search = window.location?.search ?? '';
    const nextState = parseFilterStateFromSearch(
      search,
      this.facets,
      this.sortOptions,
      this.defaultSort,
      this.sortParam,
    );
    if (areFilterStatesEqual(this._state, nextState, this.facets, this.hasSort)) {
      this.syncLinkHrefs();
      return;
    }
    this.applyState(nextState, { updateUrl: false, announce: shouldAnnounce, reason });
  }

  /**
   * Toggles or selects a value on a named facet.
   */
  toggleFacet(param: string, value: string, options?: FilterBarApplyOptions): boolean {
    if (this.isDestroyed) return false;
    const safeParam = sanitizeFilterParam(param);
    const facet = this.facets.find((f) => f.param === safeParam);
    if (!facet) return false;
    const nextState = buildToggleFacetState(this._state, facet, value);
    this.applyState(nextState, {
      updateUrl: options?.updateUrl ?? true,
      announce: options?.announce ?? true,
      reason: options?.reason ?? 'filter',
    });
    return true;
  }

  /**
   * Programmatically sets one or more facets and/or sort.
   */
  setState(
    partial: {
      filters?: Record<string, string | readonly string[]>;
      sort?: string;
    },
    options?: FilterBarApplyOptions,
  ): void {
    if (this.isDestroyed) return;
    const mergedFilters: Record<string, string | readonly string[]> = {};
    for (const facet of this.facets) {
      mergedFilters[facet.param] =
        partial.filters && facet.param in partial.filters
          ? partial.filters[facet.param]
          : this._state.filters[facet.param] ?? [];
    }
    const nextState = normalizeFilterState(
      { filters: mergedFilters, sort: partial.sort ?? this._state.sort },
      this.facets,
      this.sortOptions,
      this.defaultSort,
    );
    this.applyState(nextState, {
      updateUrl: options?.updateUrl ?? true,
      announce: options?.announce ?? true,
      reason: options?.reason ?? 'api',
    });
  }

  /**
   * Updates the active sort order.
   */
  setSort(sortValue: string, options?: FilterBarApplyOptions): void {
    if (this.isDestroyed) return;
    const nextState = normalizeFilterState(
      { filters: this._state.filters, sort: sortValue },
      this.facets,
      this.sortOptions,
      this.defaultSort,
    );
    this.applyState(nextState, {
      updateUrl: options?.updateUrl ?? true,
      announce: options?.announce ?? true,
      reason: options?.reason ?? 'sort',
    });
  }

  /**
   * Resets all facets and sort back to defaults, optionally restoring keyboard
   * focus to the first focusable filter control if the triggered reset control
   * becomes hidden.
   */
  reset(options?: {
    updateUrl?: boolean;
    announce?: boolean;
    preserveFocus?: boolean;
    fromEmptyState?: boolean;
  }): void {
    if (this.isDestroyed) return;
    const activeBefore =
      typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    const resetState = normalizeFilterState(
      { filters: {}, sort: this.defaultSort },
      this.facets,
      this.sortOptions,
      this.defaultSort,
    );
    this.applyState(resetState, {
      updateUrl: options?.updateUrl ?? true,
      announce: options?.announce ?? true,
      reason: 'reset',
    });

    const activeResetTrigger = activeBefore?.closest?.('[data-filter-bar-reset]') as HTMLElement | null;
    const shouldRestoreFocus =
      options?.preserveFocus &&
      (options?.fromEmptyState ||
        (activeBefore &&
          (this.emptyEl?.contains(activeBefore) ||
            Boolean(activeResetTrigger?.hidden))));
    if (shouldRestoreFocus) {
      this.focusFirstControl();
    }
  }

  /**
   * Refreshes item filtering, sorting, and controls after dynamic DOM updates
   * or persisted View Transitions swaps.
   */
  refresh(options?: { syncFromUrl?: boolean }): void {
    if (this.isDestroyed) return;
    this.emptyEl = this.resolveEmptyElement();
    this.bindExternalEmptyListener();
    this.recordInitialItemOrder();
    this.enhanceMarkup();
    const nextState =
      options?.syncFromUrl && this.syncUrl && typeof window !== 'undefined'
        ? parseFilterStateFromSearch(
            window.location?.search ?? '',
            this.facets,
            this.sortOptions,
            this.defaultSort,
            this.sortParam,
          )
        : this._state;
    this.applyState(nextState, { updateUrl: false, announce: false, reason: 'init' });
  }

  private focusFirstControl(): void {
    const candidate = this.root.querySelector<HTMLElement>(
      '[data-filter-bar-option]:not([hidden]):not([disabled]), [data-filter-bar-input]:not([hidden]):not([disabled]), [data-filter-bar-sort]:not([hidden]):not([disabled])',
    );
    if (candidate && typeof candidate.focus === 'function') {
      try {
        candidate.focus({ preventScroll: true });
      } catch {
        candidate.focus();
      }
    }
  }

  private applyState(nextState: FilterBarState, options: FilterBarApplyOptions): void {
    if (this.isDestroyed) return;
    const normalized = normalizeFilterState(
      nextState,
      this.facets,
      this.sortOptions,
      this.defaultSort,
    );
    const prevSort = this._state.sort;
    this._state = normalized;

    const items = this.getItems();
    const totalCount = items.length;

    // 1. Sort items first so DOM order reflects active sort
    const sortOption = this.sortOptions.find((opt) => opt.value === normalized.sort);
    if (items.length > 1 && this.hasSort) {
      this.reorderItems(items, sortOption);
    }

    // 2. Filter items
    let visibleCount = 0;
    for (const item of items) {
      const itemFacets: Record<string, string[]> = {};
      for (const facet of this.facets) {
        itemFacets[facet.param] = parseItemTokens(item.getAttribute(`data-facet-${facet.param}`));
      }
      const matches = doesItemMatchFilters(itemFacets, normalized, this.facets);
      item.hidden = !matches;
      if (matches) {
        visibleCount += 1;
      }
    }

    this._visibleCount = visibleCount;
    this._totalCount = totalCount;
    this._hasActiveFilters = isFilterStateActive(
      normalized,
      this.facets,
      this.defaultSort,
      this.hasSort,
    );

    // 3. Sync controls, links, counts, empty state, and reset visibility
    this.syncControls();
    this.syncStatusAndEmpty(visibleCount, totalCount);

    // 4. Sync URL query string if requested
    if (options.updateUrl && this.syncUrl) {
      this.writeUrl(normalized);
    }

    // 5. Refresh dynamic hrefs on links and reset anchors after URL write
    this.syncLinkHrefs();

    // 6. Announce result count via Announcer (with internal polite fallback)
    if (options.announce) {
      const sortLabel =
        options.reason === 'sort' || (options.reason !== 'init' && normalized.sort !== prevSort)
          ? sortOption?.label
          : undefined;
      this.announceCount(visibleCount, totalCount, sortLabel);
    }

    // 7. Dispatch bubbling CustomEvent for site integrations
    this.dispatchChangeEvent(options.reason ?? 'filter');
  }

  private reorderItems(
    items: readonly HTMLElement[],
    sortOption: NormalizedSortConfig | undefined,
  ): void {
    const firstParent = items[0]?.parentElement;
    if (!firstParent) return;
    // Only reorder when all items share one direct parent container
    if (!items.every((el) => el.parentElement === firstParent)) return;

    const entries: SortableItemEntry<HTMLElement>[] = items.map((item) => ({
      item,
      initialIndex: this.initialItemOrder.get(item) ?? 0,
      sortValue: sortOption?.by ? item.getAttribute(`data-sort-${sortOption.by}`) : null,
    }));
    const sorted = sortFilterEntries(entries, sortOption, this.resolveLocale());

    // Skip DOM mutations when order is already identical
    let unchanged = true;
    for (let i = 0; i < sorted.length; i += 1) {
      if (sorted[i] !== items[i]) {
        unchanged = false;
        break;
      }
    }
    if (unchanged) return;

    // Preserve any non-item trailing siblings (e.g. slotted headers/footers)
    const itemSet = new Set(sorted);
    const parentChildren = Array.from(firstParent.children) as HTMLElement[];
    const lastItemIndex = parentChildren.reduce(
      (last, child, idx) => (itemSet.has(child) ? idx : last),
      -1,
    );
    const anchorAfter =
      lastItemIndex >= 0 && lastItemIndex + 1 < parentChildren.length
        ? parentChildren[lastItemIndex + 1]
        : null;

    for (const item of sorted) {
      if (anchorAfter && typeof firstParent.insertBefore === 'function') {
        firstParent.insertBefore(item, anchorAfter);
      } else {
        firstParent.appendChild(item);
      }
    }
  }

  private syncControls(): void {
    const facetMap = new Map(this.facets.map((f) => [f.param, f]));

    // Update <button> (aria-pressed) and <a> (aria-current) option controls
    this.root
      .querySelectorAll<HTMLElement>('[data-filter-bar-option][data-filter-facet]')
      .forEach((el) => {
        const param = sanitizeFilterParam(el.getAttribute('data-filter-facet') || '');
        const facet = facetMap.get(param);
        if (!facet) return;
        const val = normalizeOptionValue(
          el.getAttribute('data-filter-value') ?? (el as HTMLButtonElement).value,
        );
        const allToken = normalizeOptionValue(facet.allValue || 'all');
        const activeList = this._state.filters[param] ?? [];
        const isActive =
          !facet.multiple && (!val || val === allToken)
            ? activeList.length === 0
            : activeList.includes(val);

        const tag = el.tagName?.toLowerCase();
        if (tag === 'button') {
          el.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        } else if (tag === 'a') {
          if (isActive) {
            el.setAttribute('aria-current', 'true');
          } else {
            el.removeAttribute('aria-current');
          }
        }
        el.toggleAttribute('data-active', isActive);
      });

    // Update native <input type="radio|checkbox"> and <select> facet controls
    this.root
      .querySelectorAll<HTMLElement>('[data-filter-bar-input][data-filter-facet]')
      .forEach((el) => {
        const param = sanitizeFilterParam(el.getAttribute('data-filter-facet') || '');
        const facet = facetMap.get(param);
        if (!facet) return;
        const activeList = this._state.filters[param] ?? [];
        const allToken = normalizeOptionValue(facet.allValue || 'all');
        const tag = el.tagName?.toLowerCase();

        if (tag === 'select') {
          const select = el as HTMLSelectElement;
          const options = Array.from(select.options ?? []);
          if (select.multiple) {
            for (const opt of options) {
              opt.selected = activeList.includes(normalizeOptionValue(opt.value));
            }
          } else {
            const targetVal = activeList[0] ?? '';
            const matched = targetVal
              ? options.find((opt) => normalizeOptionValue(opt.value) === targetVal)
              : options.find((opt) => {
                  const norm = normalizeOptionValue(opt.value);
                  return !norm || norm === allToken;
                });
            if (matched) {
              select.value = matched.value;
            } else if (options.length === 0) {
              select.value = activeList[0] ?? allToken;
            }
          }
        } else {
          const input = el as HTMLInputElement;
          const val = normalizeOptionValue(input.value);
          if (input.type === 'radio') {
            input.checked =
              val === allToken || !val ? activeList.length === 0 : activeList.includes(val);
          } else {
            input.checked = activeList.includes(val);
          }
        }
      });

    // Update sort <select>
    if (this.sortSelectEl) {
      this.sortSelectEl.value = this._state.sort;
    }

    // Keep the GET Apply button aligned with the active value of a single button facet
    if (this.formEl && this.singleButtonFacetParam) {
      const submitBtn = this.formEl.querySelector<HTMLButtonElement>('[data-filter-bar-submit]');
      if (submitBtn) {
        const activeVal = this._state.filters[this.singleButtonFacetParam]?.[0];
        if (activeVal) {
          submitBtn.setAttribute('name', this.singleButtonFacetParam);
          submitBtn.setAttribute('value', activeVal);
        } else {
          submitBtn.removeAttribute('name');
          submitBtn.removeAttribute('value');
        }
      }
    }

    // Sync hidden facet inputs inside links-mode sort form so zero-JS submit stays aligned
    if (this.sortFormEl) {
      this.sortFormEl
        .querySelectorAll('[data-filter-bar-hidden-facet]')
        .forEach((node) => node.remove());
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        for (const facet of this.facets) {
          for (const value of this._state.filters[facet.param] ?? []) {
            const hiddenInput = document.createElement('input');
            hiddenInput.type = 'hidden';
            hiddenInput.name = facet.param;
            hiddenInput.value = value;
            hiddenInput.setAttribute('data-filter-bar-hidden-facet', '');
            this.sortFormEl.appendChild(hiddenInput);
          }
        }
      }
    }
  }

  private syncStatusAndEmpty(visibleCount: number, totalCount: number): void {
    this.root.setAttribute(
      'data-filter-bar-has-active',
      this._hasActiveFilters ? 'true' : 'false',
    );

    if (totalCount === 0) {
      // Server-filtered mode with no client-tagged items: preserve SSR count & empty state
      return;
    }

    this.root.setAttribute('data-filter-bar-empty-state', visibleCount === 0 ? 'true' : 'false');

    if (this.countEl) {
      this.countEl.textContent = formatFilterCount(this.labels, visibleCount, totalCount);
    }

    if (this.emptyEl) {
      this.emptyEl.hidden = visibleCount > 0;
    }

    // Status-bar reset controls hide when no filter/sort is active; reset buttons inside
    // the empty state stay visible whenever the empty state itself is shown.
    this.root.querySelectorAll<HTMLElement>('[data-filter-bar-reset]').forEach((el) => {
      if (this.emptyEl?.contains(el)) {
        el.hidden = false;
      } else {
        el.hidden = !this._hasActiveFilters;
      }
    });
    if (this.emptyEl && !this.root.contains(this.emptyEl)) {
      this.emptyEl.querySelectorAll<HTMLElement>('[data-filter-bar-reset]').forEach((el) => {
        el.hidden = false;
      });
    }
  }

  private syncLinkHrefs(): void {
    if (typeof window === 'undefined') return;
    const baseAction = this.baseAction || window.location?.pathname || './';
    const currentSearch = window.location?.search ?? '';
    const hash = window.location?.hash ?? '';
    const facetMap = new Map(this.facets.map((f) => [f.param, f]));

    this.root
      .querySelectorAll<HTMLAnchorElement>('a[data-filter-bar-option][data-filter-facet]')
      .forEach((anchor) => {
        if (anchor.hasAttribute('data-filter-custom-href')) return;
        const param = sanitizeFilterParam(anchor.getAttribute('data-filter-facet') || '');
        const facet = facetMap.get(param);
        if (!facet) return;
        const val = anchor.getAttribute('data-filter-value') ?? '';
        const nextState = buildToggleFacetState(this._state, facet, val);
        const href = buildFilterUrl(
          baseAction,
          currentSearch,
          nextState,
          this.facets,
          this.defaultSort,
          this.sortParam,
          this.hasSort,
          hash,
        );
        anchor.setAttribute('href', href);
      });

    const resetState = normalizeFilterState(
      { filters: {}, sort: this.defaultSort },
      this.facets,
      this.sortOptions,
      this.defaultSort,
    );
    const resetHref = buildFilterUrl(
      baseAction,
      currentSearch,
      resetState,
      this.facets,
      this.defaultSort,
      this.sortParam,
      this.hasSort,
      hash,
    );
    const updateResetAnchor = (anchor: HTMLAnchorElement) => {
      anchor.setAttribute('href', resetHref);
    };
    this.root.querySelectorAll<HTMLAnchorElement>('a[data-filter-bar-reset]').forEach(updateResetAnchor);
    if (this.emptyEl && !this.root.contains(this.emptyEl)) {
      this.emptyEl
        .querySelectorAll<HTMLAnchorElement>('a[data-filter-bar-reset]')
        .forEach(updateResetAnchor);
    }
  }

  private writeUrl(state: FilterBarState): void {
    if (typeof window === 'undefined' || !window.history) return;
    const pathname = window.location?.pathname ?? '/';
    const currentSearch = window.location?.search ?? '';
    const hash = window.location?.hash ?? '';
    const currentRelative = `${pathname}${currentSearch}${hash}`;
    const nextRelative = buildFilterUrl(
      pathname,
      currentSearch,
      state,
      this.facets,
      this.defaultSort,
      this.sortParam,
      this.hasSort,
      hash,
    );
    if (nextRelative === currentRelative) return;
    try {
      if (this.historyMode === 'replace') {
        // Preserve existing router history state on in-place replacement
        window.history.replaceState(window.history.state, '', nextRelative);
      } else {
        // Push a stateless entry (`null`) so Astro's ClientRouter treats in-page
        // filter Back/Forward traversals as local popstate updates instead of
        // fetching a full page swap.
        window.history.pushState(null, '', nextRelative);
      }
      // Keep sibling URL-synced FilterBar link hrefs aligned with the updated query string
      for (const other of liveControllers) {
        if (other !== this && other.syncUrl && !other.isDestroyed) {
          other.syncLinkHrefs();
        }
      }
    } catch {
      // History API restricted (e.g. opaque origin in sandboxed frames)
    }
  }

  private announceCount(visible: number, total: number, sortLabel?: string): void {
    if (this.isDestroyed) return;
    const message = formatFilterCount(this.labels, visible, total, sortLabel);
    if (!message) return;

    const routed =
      this.announcerId && typeof document !== 'undefined'
        ? announce(this.announcerId, message, {
            priority: 'polite',
            signal: this.lifetime.signal,
          })
        : false;

    if (!routed && this.fallbackLiveEl) {
      const liveEl = this.fallbackLiveEl;
      const { signal } = this.lifetime;
      liveEl.textContent = '';
      queueMicrotask(() => {
        if (signal.aborted) return;
        liveEl.textContent = message;
      });
    }
  }

  private dispatchChangeEvent(reason: FilterBarChangeReason): void {
    if (typeof CustomEvent === 'undefined' || typeof this.root.dispatchEvent !== 'function') return;
    try {
      const detail: FilterBarChangeDetail = {
        id: this.id,
        filters: this.state.filters,
        sort: this._state.sort,
        visibleCount: this._visibleCount,
        totalCount: this._totalCount,
        hasActiveFilters: this._hasActiveFilters,
        reason,
      };
      this.root.dispatchEvent(
        new CustomEvent('baseline:filter-bar-change', {
          bubbles: true,
          detail,
        }),
      );
    } catch {
      // CustomEvent unavailable in minimal test harness
    }
  }

  destroy(): void {
    if (this.isDestroyed) return;
    this.lifetime.abort();
    if (this.autoApply) {
      this.root.querySelectorAll<HTMLElement>('[data-filter-bar-submit]').forEach((btn) => {
        btn.hidden = false;
      });
    }
    this.root.removeAttribute('data-filter-bar-enhanced');
    liveControllers.delete(this);
    activeControllers.delete(this.root);
  }
}

export function getFilterBarController(
  rootOrId: HTMLElement | string,
): FilterBarController | undefined {
  if (typeof rootOrId === 'string') {
    if (typeof document === 'undefined') return undefined;
    const element = document.getElementById(rootOrId);
    if (!element) return undefined;
    return activeControllers.get(element);
  }
  return activeControllers.get(rootOrId);
}

export function purgeDisconnectedFilterBars(): void {
  for (const controller of Array.from(liveControllers)) {
    if (!controller.root.isConnected) {
      controller.destroy();
    }
  }
}

/**
 * Tears down FilterBar controllers during View Transitions swaps. Persisted
 * bars surviving into `newDocument` stay alive and refresh rather than losing
 * listeners.
 */
export function teardownFilterBars(isSwap = false, newDocument?: Document): void {
  for (const controller of Array.from(liveControllers)) {
    const persistKey = controller.root
      .closest?.('[data-astro-transition-persist]')
      ?.getAttribute('data-astro-transition-persist');
    const survives =
      isSwap &&
      Boolean(persistKey) &&
      controller.root.isConnected &&
      Boolean(
        newDocument?.querySelector(
          `[data-astro-transition-persist="${escapeSelectorValue(persistKey!)}"]`,
        ),
      );
    if (!survives) {
      controller.destroy();
    }
  }
}

export function initFilterBars(
  container: Document | HTMLElement = document,
  options?: { isSwap?: boolean },
): void {
  purgeDisconnectedFilterBars();
  container.querySelectorAll<HTMLElement>('[data-filter-bar]').forEach((root) => {
    const existing = activeControllers.get(root);
    if (existing && !existing.isDestroyed) {
      if (options?.isSwap) {
        existing.refresh({ syncFromUrl: true });
      }
      return;
    }
    activeControllers.set(root, new FilterBarController(root));
  });
}

let lifecycleBound = false;
let disconnectObserver: MutationObserver | null = null;

function setupDisconnectObserver(): void {
  try {
    if (disconnectObserver) {
      disconnectObserver.disconnect();
    }
    if (typeof MutationObserver !== 'undefined' && document.documentElement) {
      disconnectObserver = new MutationObserver(() => {
        for (const controller of liveControllers) {
          if (!controller.root.isConnected) {
            purgeDisconnectedFilterBars();
            break;
          }
        }
      });
      disconnectObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
  } catch {
    // MutationObserver unavailable: ClientRouter hooks still own teardown.
  }
}

/**
 * Binds Astro View Transitions, BFCache, and DOM-disconnect teardown hooks once
 * per document. Safe to call repeatedly.
 */
export function bindFilterBarLifecycle(): void {
  if (lifecycleBound || typeof document === 'undefined') return;
  lifecycleBound = true;

  document.addEventListener('astro:before-swap', (event) => {
    teardownFilterBars(true, (event as unknown as { newDocument?: Document }).newDocument);
  });

  document.addEventListener('astro:after-swap', () => {
    initFilterBars(document, { isSwap: true });
    setupDisconnectObserver();
  });

  document.addEventListener('astro:page-load', () => {
    initFilterBars(document);
    setupDisconnectObserver();
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', (event) => {
      if ((event as PageTransitionEvent).persisted) {
        initFilterBars(document);
        for (const controller of liveControllers) {
          if (controller.syncUrl) {
            controller.syncFromUrl('bfcache', false);
          }
        }
      }
    });
  }

  setupDisconnectObserver();
}
