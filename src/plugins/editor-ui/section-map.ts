// Pure helpers for the editor-ui Section Map panel (tested in tests/handover-policy.test.mjs).
import { choiceLabel, type ChoiceConfig } from './labels.ts';

export interface SectionMapEntryLike {
  id?: string | null;
  slug?: string | null;
  locale?: string | null;
  data?: Record<string, unknown> | null;
}

export interface SectionMapCollectionConfig {
  /** Name of the EmDash `blocks` field on this collection (for example `'sections'` or `'blocks'`). */
  field: string;
  /** Human-readable labels per block `_type` (falls back to formatted `_type`). */
  blockLabels?: Readonly<Record<string, string>>;
  /** Block field storing the visual ground token (default: `'ground'`). */
  groundField?: string;
  /** Block field storing the spacing step token (default: `'spacing'`). */
  spacingField?: string;
  /** Block fields checked in order for a short preview heading (default: `['heading', 'title', 'label']`). */
  titleFields?: readonly string[];
  /** Optional lock summary notes keyed by block `_key` (higher precedence) or block `_type`. */
  locks?: Readonly<Record<string, string>>;
  /**
   * Preview URL template or builder for the entry, for example `'/{slug}'` or
   * `(entry) => entry.slug === 'home' ? '/' : '/' + entry.slug`.
   * Template tokens `{slug}`, `{id}` and `{locale}` are URL-segment encoded.
   */
  previewPath?: string | ((entry: SectionMapEntryLike) => string | null | undefined);
}

export interface SectionMapBadge {
  value: string;
  label: string;
}

export interface SectionMapItem {
  index: number;
  key: string;
  type: string;
  label: string;
  title: string | null;
  ground: SectionMapBadge | null;
  spacing: SectionMapBadge | null;
  lock: string | null;
}

export interface SectionMapSummary {
  field: string;
  items: readonly SectionMapItem[];
  previewUrl: string | null;
}

const DEFAULT_TITLE_FIELDS = ['heading', 'title', 'label'] as const;
const MAX_PREVIEW_TITLE = 80;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Turn a block slug such as `feature_split` or `hero-banner` into a readable label. */
export function formatBlockTypeLabel(type: string): string {
  const cleaned = type.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!cleaned) return 'Section';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/** Reject protocol-relative and non-HTTP(S) schemes so preview links stay safe. */
export function safePreviewUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || /[\r\n\0]/.test(trimmed)) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return null;
  }
  return null;
}

export function resolvePreviewPath(
  entry: SectionMapEntryLike,
  previewPath: SectionMapCollectionConfig['previewPath'],
): string | null {
  if (!previewPath) return null;
  if (typeof previewPath === 'function') return safePreviewUrl(previewPath(entry));
  if (previewPath.includes('{slug}') && !entry.slug) return null;
  if (previewPath.includes('{id}') && !entry.id) return null;
  if (previewPath.includes('{locale}') && !entry.locale) return null;
  const resolved = previewPath
    .replaceAll('{slug}', encodeURIComponent(entry.slug ?? ''))
    .replaceAll('{id}', encodeURIComponent(entry.id ?? ''))
    .replaceAll('{locale}', encodeURIComponent(entry.locale ?? ''));
  return safePreviewUrl(resolved);
}

function readShortText(block: Record<string, unknown>, fields: readonly string[]): string | null {
  for (const field of fields) {
    const raw = block[field];
    if (typeof raw === 'string') {
      const text = raw.replace(/\s+/g, ' ').trim();
      if (text) return text.length > MAX_PREVIEW_TITLE ? `${text.slice(0, MAX_PREVIEW_TITLE - 1).trimEnd()}…` : text;
    }
  }
  return null;
}

function readBadge(block: Record<string, unknown>, fieldName: string, choices: ChoiceConfig): SectionMapBadge | null {
  const raw = block[fieldName];
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const value = String(raw).trim();
  if (!value) return null;
  return { value, label: choiceLabel(choices, value) };
}

export function summarizeSectionMap(
  entry: SectionMapEntryLike,
  config: SectionMapCollectionConfig,
  choices: ChoiceConfig,
): SectionMapSummary {
  const rawBlocks = entry.data?.[config.field];
  const blocks = Array.isArray(rawBlocks) ? rawBlocks.filter(isRecord) : [];
  const groundField = config.groundField ?? 'ground';
  const spacingField = config.spacingField ?? 'spacing';
  const titleFields = config.titleFields ?? DEFAULT_TITLE_FIELDS;

  const items: SectionMapItem[] = blocks.map((block, index) => {
    const type = typeof block._type === 'string' ? block._type : '';
    const key = typeof block._key === 'string' && block._key.length > 0 ? block._key : `section-${index + 1}`;
    const label = (type && config.blockLabels?.[type]) || formatBlockTypeLabel(type);
    const lock = config.locks?.[key] ?? (type ? config.locks?.[type] : undefined) ?? null;

    return {
      index: index + 1,
      key,
      type,
      label,
      title: readShortText(block, titleFields),
      ground: readBadge(block, groundField, choices),
      spacing: readBadge(block, spacingField, choices),
      lock,
    };
  });

  return {
    field: config.field,
    items,
    previewUrl: resolvePreviewPath(entry, config.previewPath),
  };
}
