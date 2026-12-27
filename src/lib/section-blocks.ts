/**
 * Bounded site section kit: presentation prop normalization, opt-in semantic EmDash `blocks`
 * schema builders, and plain-language `editor-ui` / `handover-policy` integration helpers.
 *
 * Shared across EmDash and static profiles with zero CMS runtime imports. Every visual choice
 * stays bounded to declared CSS tokens, named `[data-ground]` rules, and site-owned variants
 * in `src/styles/global.css`.
 */
import {
  SPACE_STEPS,
  SPACE_PAIRS,
  SEMANTIC_GAPS,
  type LayoutGap,
} from './layout-style.ts';
import { publicLink } from './public-link.ts';
import { highlightProblem } from './quotes.ts';

const SAFE_GAP_TOKENS = new Set<string>(['none', ...SEMANTIC_GAPS, ...SPACE_STEPS, ...SPACE_PAIRS]);

export const SECTION_SPACING_VALUES = ['default', 'medium', 'content', 'tight', 'pause', 'none'] as const;
export type SectionBlockSpacing = (typeof SECTION_SPACING_VALUES)[number];

export const SECTION_WIDTH_VALUES = ['reading', 'content', 'wide'] as const;
export type SectionBlockWidth = (typeof SECTION_WIDTH_VALUES)[number];

export const DEFAULT_GROUND_TOKENS = ['default', 'none', 'surface', 'light', 'dark'] as const;
export const SECTION_PRESENTATION_FIELDS = ['ground', 'spacing', 'variant'] as const;

export const SECTION_BLOCK_ARCHETYPES = [
  'editorial_band',
  'collection_list',
  'testimonials_proof',
  'faq_disclosure',
  'pricing_comparison',
  'cta_band',
] as const;
export type SectionBlockArchetype = (typeof SECTION_BLOCK_ARCHETYPES)[number];

export type SectionPolicyRole = 'SUBSCRIBER' | 'CONTRIBUTOR' | 'AUTHOR' | 'EDITOR' | 'ADMIN';

const SAFE_SLUG_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9_-]{0,62}[a-zA-Z0-9])?$/;
const SAFE_ID_RE = /^[A-Za-z][\w:.-]{0,127}$/;
const RESERVED_NEUTRAL_GROUNDS = new Set(['default', 'none', 'surface']);
const RESERVED_NEUTRAL_VARIANTS = new Set(['default', 'none']);

/**
 * Returns true when `value` is a bounded CSS-attribute-safe token slug (`[a-zA-Z0-9_-]`),
 * rejecting raw colours (`#fff`, `oklch(...)`), inline CSS, whitespace, and markup characters.
 */
export function isSafeSectionSlug(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && SAFE_SLUG_RE.test(trimmed);
}

export interface NormalizedSectionGround {
  dataGround?: string;
  dataSurface?: 'light' | 'dark';
}

/**
 * Maps a bounded CMS ground value onto Baseline's surface or named-ground attributes.
 * Neutral values (`default`, `none`, `surface`) and unsafe strings emit no attribute.
 * Built-in `light`/`dark` map to `data-surface`; site-declared names map to `data-ground`.
 */
export function normalizeSectionGround(
  raw: unknown,
  allowedGrounds?: readonly string[],
): NormalizedSectionGround {
  if (!isSafeSectionSlug(raw)) return {};
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();

  if (allowedGrounds !== undefined) {
    const allowed = allowedGrounds.some(candidate => {
      const clean = typeof candidate === 'string' ? candidate.trim() : '';
      return clean === trimmed
        || (RESERVED_NEUTRAL_GROUNDS.has(lower) && clean.toLowerCase() === lower)
        || ((lower === 'light' || lower === 'dark') && clean.toLowerCase() === lower);
    });
    if (!allowed) return {};
  }

  if (RESERVED_NEUTRAL_GROUNDS.has(lower)) return {};
  if (lower === 'light' || lower === 'dark') return { dataSurface: lower };
  return { dataGround: trimmed };
}

export interface NormalizedSectionSpacing {
  sectionSpacing: 'section' | 'medium' | 'content' | 'none';
  dataPause?: '';
  dataJoin?: 'tight';
}

/**
 * Maps bounded CMS spacing choices onto Baseline's `<Section spacing>`, `data-pause`, and
 * `data-join="tight"` rhythm contracts.
 */
export function normalizeSectionSpacing(raw: unknown): NormalizedSectionSpacing {
  if (typeof raw !== 'string') return { sectionSpacing: 'section' };
  switch (raw.trim().toLowerCase()) {
    case 'medium':
      return { sectionSpacing: 'medium' };
    case 'content':
      return { sectionSpacing: 'content' };
    case 'none':
      return { sectionSpacing: 'none' };
    case 'pause':
      return { sectionSpacing: 'section', dataPause: '' };
    case 'tight':
      return { sectionSpacing: 'section', dataJoin: 'tight' };
    case 'default':
    case 'section':
    default:
      return { sectionSpacing: 'section' };
  }
}

/** Normalizes a named layout variant slug for `data-block-variant`. */
export function normalizeSectionVariant(
  raw: unknown,
  allowedVariants?: readonly string[],
): string | undefined {
  if (!isSafeSectionSlug(raw)) return undefined;
  const trimmed = raw.trim();
  if (RESERVED_NEUTRAL_VARIANTS.has(trimmed.toLowerCase())) return undefined;
  if (allowedVariants !== undefined && !allowedVariants.some(candidate => typeof candidate === 'string' && candidate.trim() === trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Normalizes a `<SectionBlock gap>` prop to a declared Baseline spacing token (`none`,
 * semantic gaps, fluid space steps, or fluid pairs), rejecting raw CSS lengths and unsafe strings.
 */
export function normalizeSectionGap(raw: unknown): LayoutGap | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return SAFE_GAP_TOKENS.has(trimmed) ? (trimmed as LayoutGap) : undefined;
}

/** Normalizes a container width prop onto Baseline's three Container measures. */
export function normalizeSectionWidth(raw: unknown): SectionBlockWidth {
  if (typeof raw !== 'string') return 'content';
  const lower = raw.trim().toLowerCase();
  if (lower === 'reading' || lower === 'wide') return lower;
  return 'content';
}

/** Normalizes an HTML element ID or `aria-labelledby` reference. */
export function normalizeSectionId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return SAFE_ID_RE.test(trimmed) ? trimmed : undefined;
}

export interface SectionBlockInput {
  ground?: unknown;
  allowedGrounds?: readonly string[];
  spacing?: unknown;
  variant?: unknown;
  allowedVariants?: readonly string[];
  width?: unknown;
  id?: unknown;
  labelledBy?: unknown;
}

export interface ResolvedSectionBlockProps {
  sectionSpacing: 'section' | 'medium' | 'content' | 'none';
  dataGround?: string;
  dataSurface?: 'light' | 'dark';
  dataPause?: '';
  dataJoin?: 'tight';
  dataBlockVariant?: string;
  width: SectionBlockWidth;
  id?: string;
  labelledBy?: string;
}

/** Resolves every bounded presentation prop for `<SectionBlock>` in one pure pass. */
export function resolveSectionBlockProps(input: SectionBlockInput): ResolvedSectionBlockProps {
  const ground = normalizeSectionGround(input.ground, input.allowedGrounds);
  const spacing = normalizeSectionSpacing(input.spacing);
  return {
    sectionSpacing: spacing.sectionSpacing,
    dataGround: ground.dataGround,
    dataSurface: ground.dataSurface,
    dataPause: spacing.dataPause,
    dataJoin: spacing.dataJoin,
    dataBlockVariant: normalizeSectionVariant(input.variant, input.allowedVariants),
    width: normalizeSectionWidth(input.width),
    id: normalizeSectionId(input.id),
    labelledBy: normalizeSectionId(input.labelledBy),
  };
}

/** Splits newline-separated pricing or checklist feature text into trimmed non-empty items. */
export function parseFeatureLines(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map(item => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
  }
  if (typeof raw !== 'string') return [];
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.replace(/^\s*[-*•]\s+/, '').trim())
    .filter(Boolean);
}

export interface TestimonialProofItemLike {
  quote?: unknown;
  highlight?: unknown;
  author?: unknown;
  role?: unknown;
  context?: unknown;
  date?: unknown;
  source_url?: unknown;
  source_label?: unknown;
  rating?: unknown;
}

export interface VerifiedTestimonialItem {
  quote: string;
  highlight?: string;
  author: string;
  role?: string;
  context?: string;
  date?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  /** Only populated when `sourceUrl` is a verifiable public http(s) URL and `0 < rating <= 5`. */
  verifiedRating?: number;
  problems: readonly string[];
}

/**
 * Validates a `testimonials_proof` item against Baseline's `src/lib/quotes.ts` and `Stars.astro`
 * rules: never alters quote text, rejects highlights not copied verbatim from the quote, and
 * refuses to surface a star rating unless a verifiable public review URL accompanies it.
 */
export function verifyTestimonialItem(item: TestimonialProofItemLike): VerifiedTestimonialItem {
  const quote = typeof item.quote === 'string' ? item.quote.trim() : '';
  const author = typeof item.author === 'string' ? item.author.trim() : '';
  const role = typeof item.role === 'string' && item.role.trim() ? item.role.trim() : undefined;
  const context = typeof item.context === 'string' && item.context.trim() ? item.context.trim() : undefined;
  const date = typeof item.date === 'string' && item.date.trim() ? item.date.trim() : undefined;
  const sourceLabel = typeof item.source_label === 'string' && item.source_label.trim() ? item.source_label.trim() : undefined;
  const rawHighlight = typeof item.highlight === 'string' && item.highlight.trim() ? item.highlight.trim() : undefined;
  const problems: string[] = [];

  if (!quote) problems.push('quote is required');
  if (!author) problems.push('author is required');

  let highlight: string | undefined;
  if (rawHighlight) {
    const mismatch = highlightProblem(quote, rawHighlight);
    if (mismatch) problems.push(mismatch);
    else highlight = rawHighlight;
  }

  let sourceUrl: string | undefined;
  if (typeof item.source_url === 'string' && item.source_url.trim()) {
    const safe = publicLink(item.source_url.trim());
    let validHttpUrl = false;
    if (safe && /^https?:\/\//i.test(safe)) {
      try {
        const parsed = new URL(safe);
        validHttpUrl = (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname.length > 0;
      } catch {
        validHttpUrl = false;
      }
    }
    if (validHttpUrl && safe) sourceUrl = safe;
    else problems.push('source_url must be a public http(s) URL');
  }

  let verifiedRating: number | undefined;
  if (item.rating !== undefined && item.rating !== null && item.rating !== '') {
    const numeric = Number(item.rating);
    if (!Number.isFinite(numeric) || numeric < 0.1 || numeric > 5) {
      problems.push('rating must be a number between 0.1 and 5');
    } else if (!sourceUrl) {
      problems.push('rating requires a verifiable public source_url (Stars.astro rule)');
    } else {
      verifiedRating = Math.round(numeric * 10) / 10;
    }
  }

  return {
    quote,
    highlight,
    author,
    role,
    context,
    date,
    sourceUrl,
    sourceLabel,
    verifiedRating,
    problems,
  };
}

// ---------------------------------------------------------------------------
// Opt-in semantic EmDash `blocks` schema builders (EmDash 1.8 seed compatible)
// ---------------------------------------------------------------------------

export type EmDashBlockFieldType =
  | 'string'
  | 'text'
  | 'url'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'datetime'
  | 'select'
  | 'multiSelect'
  | 'portableText'
  | 'image'
  | 'file'
  | 'repeater';

export type EmDashRepeaterSubFieldType =
  | 'string'
  | 'text'
  | 'url'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'datetime'
  | 'select'
  | 'image';

export interface EmDashBlockSubField {
  slug: string;
  label: string;
  type: EmDashRepeaterSubFieldType;
  required?: boolean;
  options?: string[];
  validation?: {
    allowedMimeTypes?: string[];
  };
  darkVariant?: boolean;
}

export interface EmDashBlockField {
  slug: string;
  label: string;
  type: EmDashBlockFieldType;
  required?: boolean;
  defaultValue?: unknown;
  validation?: {
    options?: string[];
    subFields?: EmDashBlockSubField[];
    min?: number;
    max?: number;
    minLength?: number;
    maxLength?: number;
    minItems?: number;
    maxItems?: number;
    allowedMimeTypes?: string[];
  };
  options?: {
    darkVariant?: boolean;
  };
}

export interface EmDashBlockTypeVersion {
  version: number;
  fields: EmDashBlockField[];
}

export interface EmDashBlockTypeDefinition {
  slug: string;
  label: string;
  description?: string;
  icon?: string;
  category?: string;
  currentVersion: number;
  versions: EmDashBlockTypeVersion[];
}

export interface EmDashBlocksCollectionField {
  slug: string;
  label: string;
  type: 'blocks';
  required?: boolean;
  validation: {
    allowedTypes: string[];
    minItems?: number;
    maxItems?: number;
  };
}

export interface SectionPresentationOptions {
  /** Allowed ground options (default `['default']`). Add declared `[data-ground="..."]` names or `'dark'`/`'light'`. Pass `[]` to omit `ground`. */
  grounds?: readonly string[];
  /** Allowed spacing options (default `SECTION_SPACING_VALUES`). Pass `[]` to omit `spacing`. */
  spacings?: readonly SectionBlockSpacing[];
  /** Optional named layout variant options (`data-block-variant`). Omitted when empty or undefined. */
  variants?: readonly string[];
  /** Optional admin field label overrides for presentation selects. */
  presentationLabels?: Partial<Record<'ground' | 'spacing' | 'variant', string>>;
}

export interface BaseSectionBlockBuilderOptions extends SectionPresentationOptions {
  /** Override the block type slug (must match `/^[a-z][a-z0-9_]*$/`). */
  slug?: string;
  /** Override the admin display label. */
  label?: string;
  /** Override the admin description. */
  description?: string;
  /** Optional category grouping in the block picker. */
  category?: string;
  /** Optional icon identifier in the block picker. */
  icon?: string;
}

const EMDASH_SLUG_RE = /^[a-z][a-z0-9_]{0,62}$/;
const MAX_EMDASH_LABEL_LENGTH = 200;

function assertEmDashSlug(slug: string, kind: string): string {
  const trimmed = slug.trim();
  if (!EMDASH_SLUG_RE.test(trimmed)) {
    throw new Error(`Invalid EmDash ${kind} slug "${slug}": expected lowercase letters, digits, and underscores starting with a letter.`);
  }
  return trimmed;
}

function assertEmDashLabel(label: string, kind: string): string {
  if (typeof label !== 'string' || label.trim().length === 0 || label.length > MAX_EMDASH_LABEL_LENGTH) {
    throw new Error(`Invalid EmDash ${kind} label: expected a non-empty string up to ${MAX_EMDASH_LABEL_LENGTH} characters.`);
  }
  return label;
}

function assertFiniteBound(value: number, name: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid ${name}: expected a finite number between ${min} and ${max}.`);
  }
  return Math.max(min, Math.min(max, Math.round(value)));
}

function dedupeSafeSlugs(values: readonly string[], kind: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    if (!isSafeSectionSlug(raw)) {
      throw new Error(`Invalid ${kind} option "${String(raw)}": expected a bounded token slug (letters, digits, hyphens, underscores).`);
    }
    const trimmed = raw.trim();
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function dedupeSpacings(values: readonly SectionBlockSpacing[]): SectionBlockSpacing[] {
  const validSet = new Set<string>(SECTION_SPACING_VALUES);
  const seen = new Set<SectionBlockSpacing>();
  const out: SectionBlockSpacing[] = [];
  for (const raw of values) {
    if (!validSet.has(raw)) {
      throw new Error(`Invalid spacing option "${String(raw)}": expected one of ${SECTION_SPACING_VALUES.join(', ')}.`);
    }
    if (!seen.has(raw)) {
      seen.add(raw);
      out.push(raw);
    }
  }
  return out;
}

/**
 * Builds bounded presentation select fields (`ground`, `spacing`, optional `variant`) for an
 * EmDash block type. Never creates raw colour pickers or arbitrary CSS inputs.
 */
export function buildPresentationFields(options: SectionPresentationOptions = {}): EmDashBlockField[] {
  const fields: EmDashBlockField[] = [];
  const labels = options.presentationLabels ?? {};

  const grounds = options.grounds === undefined ? ['default'] : dedupeSafeSlugs(options.grounds, 'ground');
  if (grounds.length > 0) {
    fields.push({
      slug: 'ground',
      label: labels.ground ?? 'Background ground',
      type: 'select',
      defaultValue: grounds[0],
      validation: { options: grounds },
    });
  }

  const spacings = options.spacings === undefined ? [...SECTION_SPACING_VALUES] : dedupeSpacings(options.spacings);
  if (spacings.length > 0) {
    fields.push({
      slug: 'spacing',
      label: labels.spacing ?? 'Section rhythm',
      type: 'select',
      defaultValue: spacings[0],
      validation: { options: spacings },
    });
  }

  if (options.variants && options.variants.length > 0) {
    const variants = dedupeSafeSlugs(options.variants, 'variant');
    fields.push({
      slug: 'variant',
      label: labels.variant ?? 'Layout variant',
      type: 'select',
      defaultValue: variants[0],
      validation: { options: variants },
    });
  }

  return fields;
}

function wrapBlockType(
  defaultSlug: string,
  defaultLabel: string,
  defaultDescription: string,
  fields: EmDashBlockField[],
  options: BaseSectionBlockBuilderOptions = {},
): EmDashBlockTypeDefinition {
  const slug = assertEmDashSlug(options.slug ?? defaultSlug, 'block type');
  const label = assertEmDashLabel(options.label ?? defaultLabel, 'block type');
  const def: EmDashBlockTypeDefinition = {
    slug,
    label,
    description: options.description ?? defaultDescription,
    category: options.category ?? 'sections',
    currentVersion: 1,
    versions: [{ version: 1, fields }],
  };
  if (options.icon) def.icon = options.icon;
  return def;
}

export interface EditorialBandBlockOptions extends BaseSectionBlockBuilderOptions {
  /** Include optional media, caption, and media placement fields (default `true`). */
  includeMedia?: boolean;
  /** Media placement options when `includeMedia` is enabled. */
  mediaPositions?: readonly string[];
}

/**
 * Opt-in `editorial_band` block: heading, Portable Text narrative body, optional media with
 * bounded placement, and bounded section presentation controls.
 */
export function buildEditorialBandBlock(options: EditorialBandBlockOptions = {}): EmDashBlockTypeDefinition {
  const includeMedia = options.includeMedia !== false;
  const mediaPositions = dedupeSafeSlugs(
    options.mediaPositions ?? ['none', 'end', 'start', 'above', 'below'],
    'media_position',
  );
  if (includeMedia && mediaPositions.length === 0) {
    throw new Error('buildEditorialBandBlock requires at least one media_position option when includeMedia is enabled.');
  }

  const fields: EmDashBlockField[] = [
    { slug: 'eyebrow', label: 'Eyebrow label', type: 'string', validation: { maxLength: 80 } },
    { slug: 'heading', label: 'Heading', type: 'string', required: true, validation: { maxLength: 160 } },
    { slug: 'body', label: 'Body', type: 'portableText', required: true },
  ];

  if (includeMedia) {
    fields.push(
      { slug: 'media', label: 'Media', type: 'image' },
      { slug: 'media_caption', label: 'Media caption', type: 'string', validation: { maxLength: 200 } },
      {
        slug: 'media_position',
        label: 'Media placement',
        type: 'select',
        defaultValue: mediaPositions[0] ?? 'none',
        validation: { options: mediaPositions },
      },
    );
  }

  fields.push(...buildPresentationFields(options));
  return wrapBlockType(
    'editorial_band',
    'Editorial band',
    'Structured heading, rich text narrative, and optional supporting image with bounded ground and rhythm.',
    fields,
    options,
  );
}

export interface CollectionListBlockOptions extends BaseSectionBlockBuilderOptions {
  /** Allowed collection slugs the block may query (default `['posts']`). */
  collections?: readonly string[];
  /** Optional allowed taxonomy slugs for filtering (e.g. `['category', 'tag']`). */
  taxonomies?: readonly string[];
  /** Allowed sort order keys (default `['newest', 'oldest', 'title_asc', 'title_desc']`). */
  sortOrders?: readonly string[];
  /** Allowed display styles (default `['grid', 'list', 'index', 'compact']`). */
  displayStyles?: readonly string[];
  /** Maximum entries per query loop (default `24`). */
  maxLimit?: number;
}

/**
 * Opt-in `collection_list` block (parameterized query loop): lets editors list entries from
 * allowlisted collections with bounded filtering, sort order, limit, and display style.
 */
export function buildCollectionListBlock(options: CollectionListBlockOptions = {}): EmDashBlockTypeDefinition {
  const collections = (options.collections ?? ['posts']).map(slug => assertEmDashSlug(slug, 'collection'));
  if (collections.length === 0) {
    throw new Error('buildCollectionListBlock requires at least one collection slug.');
  }
  const sortOrders = dedupeSafeSlugs(
    options.sortOrders ?? ['newest', 'oldest', 'title_asc', 'title_desc'],
    'sort_order',
  );
  if (sortOrders.length === 0) {
    throw new Error('buildCollectionListBlock requires at least one sort_order option.');
  }
  const displayStyles = dedupeSafeSlugs(
    options.displayStyles ?? ['grid', 'list', 'index', 'compact'],
    'display_style',
  );
  if (displayStyles.length === 0) {
    throw new Error('buildCollectionListBlock requires at least one display_style option.');
  }
  const maxLimit = assertFiniteBound(options.maxLimit ?? 24, 'maxLimit', 1, 100);

  const fields: EmDashBlockField[] = [
    { slug: 'heading', label: 'Heading', type: 'string', required: true, validation: { maxLength: 160 } },
    { slug: 'intro', label: 'Introduction', type: 'text', validation: { maxLength: 400 } },
    {
      slug: 'collection',
      label: 'Content collection',
      type: 'select',
      required: true,
      defaultValue: collections[0],
      validation: { options: [...new Set(collections)] },
    },
  ];

  if (options.taxonomies && options.taxonomies.length > 0) {
    const taxonomies = options.taxonomies.map(slug => assertEmDashSlug(slug, 'taxonomy'));
    fields.push({
      slug: 'taxonomy',
      label: 'Filter taxonomy',
      type: 'select',
      validation: { options: [...new Set(taxonomies)] },
    });
  }

  fields.push(
    { slug: 'filter_term', label: 'Filter term slug', type: 'string', validation: { maxLength: 80 } },
    {
      slug: 'sort_order',
      label: 'Sort order',
      type: 'select',
      defaultValue: sortOrders[0],
      validation: { options: sortOrders },
    },
    {
      slug: 'limit',
      label: 'Maximum items',
      type: 'integer',
      defaultValue: Math.min(6, maxLimit),
      validation: { min: 1, max: maxLimit },
    },
    {
      slug: 'display_style',
      label: 'Display style',
      type: 'select',
      defaultValue: displayStyles[0],
      validation: { options: displayStyles },
    },
    { slug: 'empty_message', label: 'Empty state message', type: 'string', validation: { maxLength: 200 } },
    { slug: 'view_all_label', label: 'Archive link label', type: 'string', validation: { maxLength: 80 } },
    { slug: 'view_all_url', label: 'Archive link URL', type: 'url' },
    ...buildPresentationFields(options),
  );

  return wrapBlockType(
    'collection_list',
    'Collection list',
    'Parameterized listing of entries from an allowed CMS collection with bounded filter, sort, limit, and layout.',
    fields,
    options,
  );
}

export interface TestimonialsProofBlockOptions extends BaseSectionBlockBuilderOptions {
  /** Maximum quote items in one block (default `12`). */
  maxItems?: number;
  /** Include optional author photo sub-field (default `true`). */
  includePhoto?: boolean;
}

/**
 * Opt-in `testimonials_proof` block aligned with `src/lib/quotes.ts` and `Stars.astro`:
 * stores verbatim quote text, optional exact highlight phrase, author attribution, and
 * verifiable public review source + rating fields.
 */
export function buildTestimonialsProofBlock(options: TestimonialsProofBlockOptions = {}): EmDashBlockTypeDefinition {
  const maxItems = assertFiniteBound(options.maxItems ?? 12, 'maxItems', 1, 50);
  const subFields: EmDashBlockSubField[] = [
    { slug: 'quote', label: 'Quote (exact words, without quote marks)', type: 'text', required: true },
    { slug: 'highlight', label: 'Key phrase copied verbatim from quote', type: 'string' },
    { slug: 'author', label: 'Author name (as signed)', type: 'string', required: true },
    { slug: 'role', label: 'Role or organisation', type: 'string' },
    { slug: 'context', label: 'Context note (optional)', type: 'string' },
    { slug: 'date', label: 'Permission or review date (YYYY-MM-DD)', type: 'string' },
    { slug: 'source_url', label: 'Public review URL (required for star ratings)', type: 'url' },
    { slug: 'source_label', label: 'Review platform or source name', type: 'string' },
    { slug: 'rating', label: 'Public review rating (1 to 5, only with source URL)', type: 'number' },
  ];

  if (options.includePhoto !== false) {
    subFields.push({ slug: 'photo', label: 'Author photo (with permission)', type: 'image' });
  }

  const fields: EmDashBlockField[] = [
    { slug: 'heading', label: 'Heading', type: 'string', required: true, validation: { maxLength: 160 } },
    { slug: 'intro', label: 'Introduction', type: 'text', validation: { maxLength: 400 } },
    {
      slug: 'items',
      label: 'Quotes and reviews',
      type: 'repeater',
      required: true,
      validation: { minItems: 1, maxItems, subFields },
    },
    ...buildPresentationFields(options),
  ];

  return wrapBlockType(
    'testimonials_proof',
    'Testimonials and proof',
    'Verbatim client quotes and verifiable public reviews paired with quotes.ts highlight checks and Stars.astro.',
    fields,
    options,
  );
}

export interface FaqDisclosureBlockOptions extends BaseSectionBlockBuilderOptions {
  /** Maximum FAQ entries per block (default `30`). */
  maxItems?: number;
}

/**
 * Opt-in `faq_disclosure` block rendered with zero-JS `Disclosure.astro`, optional exclusive
 * native `<details name>` group, and optional Schema.org `FAQPage` JSON-LD opt-in flag.
 */
export function buildFaqDisclosureBlock(options: FaqDisclosureBlockOptions = {}): EmDashBlockTypeDefinition {
  const maxItems = assertFiniteBound(options.maxItems ?? 30, 'maxItems', 1, 100);
  const fields: EmDashBlockField[] = [
    { slug: 'heading', label: 'Heading', type: 'string', required: true, validation: { maxLength: 160 } },
    { slug: 'intro', label: 'Introduction', type: 'text', validation: { maxLength: 400 } },
    { slug: 'exclusive_group', label: 'Exclusive disclosure group name', type: 'string', validation: { maxLength: 64 } },
    { slug: 'emit_json_ld', label: 'Emit FAQPage structured data (JSON-LD)', type: 'boolean', defaultValue: false },
    {
      slug: 'items',
      label: 'Questions and answers',
      type: 'repeater',
      required: true,
      validation: {
        minItems: 1,
        maxItems,
        subFields: [
          { slug: 'question', label: 'Question', type: 'string', required: true },
          { slug: 'answer', label: 'Answer', type: 'text', required: true },
          { slug: 'open_by_default', label: 'Open by default', type: 'boolean' },
        ],
      },
    },
    ...buildPresentationFields(options),
  ];

  return wrapBlockType(
    'faq_disclosure',
    'FAQ disclosure',
    'Expandable question-and-answer list rendered with zero-JS native Disclosure elements.',
    fields,
    options,
  );
}

export interface PricingComparisonBlockOptions extends BaseSectionBlockBuilderOptions {
  /** Maximum plans/tiers in one comparison block (default `6`). */
  maxTiers?: number;
}

/**
 * Opt-in `pricing_comparison` block: bounded repeater of tiers with highlight flag, price,
 * billing cadence, newline-separated feature list, and action link.
 */
export function buildPricingComparisonBlock(options: PricingComparisonBlockOptions = {}): EmDashBlockTypeDefinition {
  const maxTiers = assertFiniteBound(options.maxTiers ?? 6, 'maxTiers', 1, 12);
  const fields: EmDashBlockField[] = [
    { slug: 'heading', label: 'Heading', type: 'string', required: true, validation: { maxLength: 160 } },
    { slug: 'intro', label: 'Introduction', type: 'text', validation: { maxLength: 400 } },
    { slug: 'currency_note', label: 'Billing or tax note', type: 'string', validation: { maxLength: 200 } },
    {
      slug: 'tiers',
      label: 'Plans and tiers',
      type: 'repeater',
      required: true,
      validation: {
        minItems: 1,
        maxItems: maxTiers,
        subFields: [
          { slug: 'name', label: 'Plan name', type: 'string', required: true },
          { slug: 'summary', label: 'Short summary', type: 'text' },
          { slug: 'price', label: 'Price', type: 'string', required: true },
          { slug: 'cadence', label: 'Cadence (e.g. /month, one-time)', type: 'string' },
          { slug: 'highlighted', label: 'Highlight this plan', type: 'boolean' },
          { slug: 'badge', label: 'Highlight label (optional)', type: 'string' },
          { slug: 'features', label: 'Included features (one per line)', type: 'text', required: true },
          { slug: 'cta_label', label: 'Action label', type: 'string' },
          { slug: 'cta_url', label: 'Action URL', type: 'url' },
        ],
      },
    },
    ...buildPresentationFields(options),
  ];

  return wrapBlockType(
    'pricing_comparison',
    'Pricing comparison',
    'Structured plan tiers with price, cadence, feature list, highlight flag, and call to action.',
    fields,
    options,
  );
}

/**
 * Opt-in `cta_band` block: focused heading, lead copy, primary/secondary actions, and bounded
 * section presentation controls.
 */
export function buildCtaBandBlock(options: BaseSectionBlockBuilderOptions = {}): EmDashBlockTypeDefinition {
  const fields: EmDashBlockField[] = [
    { slug: 'heading', label: 'Heading', type: 'string', required: true, validation: { maxLength: 160 } },
    { slug: 'lead', label: 'Supporting lead', type: 'text', validation: { maxLength: 400 } },
    { slug: 'primary_label', label: 'Primary action label', type: 'string', required: true, validation: { maxLength: 80 } },
    { slug: 'primary_url', label: 'Primary action URL', type: 'url', required: true },
    { slug: 'secondary_label', label: 'Secondary action label', type: 'string', validation: { maxLength: 80 } },
    { slug: 'secondary_url', label: 'Secondary action URL', type: 'url' },
    ...buildPresentationFields(options),
  ];

  return wrapBlockType(
    'cta_band',
    'Call to action band',
    'Closing or mid-page action section with primary and optional secondary links.',
    fields,
    options,
  );
}

export interface SectionBlocksFieldOptions {
  /** Field slug on the collection (default `'sections'`). */
  slug?: string;
  /** Admin display label (default `'Page sections'`). */
  label?: string;
  /** Whether at least one block is required (avoid setting true on already populated collections). */
  required?: boolean;
  minItems?: number;
  maxItems?: number;
}

/** Builds an EmDash collection `blocks` field bound to an allowlisted list of block type slugs. */
export function buildSectionBlocksField(
  allowedTypes: readonly (string | EmDashBlockTypeDefinition)[],
  options: SectionBlocksFieldOptions = {},
): EmDashBlocksCollectionField {
  const slugs = allowedTypes.map(item => assertEmDashSlug(typeof item === 'string' ? item : item.slug, 'block type'));
  const unique = [...new Set(slugs)];
  if (unique.length === 0) {
    throw new Error('buildSectionBlocksField requires at least one allowed block type.');
  }
  const validation: EmDashBlocksCollectionField['validation'] = { allowedTypes: unique };
  if (options.minItems !== undefined) validation.minItems = assertFiniteBound(options.minItems, 'minItems', 0, 100);
  if (options.maxItems !== undefined) validation.maxItems = assertFiniteBound(options.maxItems, 'maxItems', 1, 100);
  if (validation.minItems !== undefined && validation.maxItems !== undefined && validation.minItems > validation.maxItems) {
    throw new Error(`Invalid blocks field bounds: minItems (${validation.minItems}) cannot exceed maxItems (${validation.maxItems}).`);
  }

  const field: EmDashBlocksCollectionField = {
    slug: assertEmDashSlug(options.slug ?? 'sections', 'field'),
    label: assertEmDashLabel(options.label ?? 'Page sections', 'field'),
    type: 'blocks',
    validation,
  };
  if (options.required !== undefined) field.required = options.required;
  return field;
}

// ---------------------------------------------------------------------------
// Plain-language `editor-ui` and `handover-policy` integration helpers
// ---------------------------------------------------------------------------

export interface SectionChoiceConfig {
  labels: Readonly<Record<string, string>>;
  localeValues?: Readonly<Record<string, readonly string[]>>;
  order?: readonly string[];
}

export interface SectionChoiceConfigOptions {
  /** Editor locale (`'en'`, `'fr'`, etc.) for built-in spacing and default ground wording. */
  locale?: string;
  /** Human-readable ground labels keyed by CSS `[data-ground]` / surface slug. */
  grounds?: Readonly<Record<string, string>>;
  /** Human-readable spacing label overrides keyed by spacing slug. */
  spacings?: Readonly<Record<string, string>>;
  /** Human-readable variant labels keyed by `data-block-variant` slug. */
  variants?: Readonly<Record<string, string>>;
  /** Any additional select choice labels to merge into `CHOICES.labels`. */
  extraLabels?: Readonly<Record<string, string>>;
  /** Optional locale-scoped value lists passed straight through to `ChoiceConfig.localeValues`. */
  localeValues?: Readonly<Record<string, readonly string[]>>;
  /** Explicit display order; defaults to grounds, then spacings, then variants. */
  order?: readonly string[];
}

const DEFAULT_LOCALE_LABELS: Readonly<Record<string, { shared: Readonly<Record<string, string>>; grounds: Readonly<Record<string, string>>; spacings: Readonly<Record<Exclude<SectionBlockSpacing, 'default'>, string>> }>> = {
  en: {
    shared: {
      default: 'Default',
    },
    grounds: {
      light: 'Light band',
      dark: 'Dark band',
    },
    spacings: {
      medium: 'Medium spacing',
      content: 'Compact spacing',
      tight: 'Joined to section above',
      pause: 'Breathing pause before section',
      none: 'No outer padding',
    },
  },
  fr: {
    shared: {
      default: 'Par défaut',
    },
    grounds: {
      light: 'Bande claire',
      dark: 'Bande sombre',
    },
    spacings: {
      medium: 'Espacement moyen',
      content: 'Espacement compact',
      tight: 'Relié à la section précédente',
      pause: 'Pause visuelle avant la section',
      none: 'Sans marge externe',
    },
  },
};

function baseLocaleCode(locale?: string): string {
  const normalized = String(locale ?? 'en').trim().toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(DEFAULT_LOCALE_LABELS, normalized) ? normalized : 'en';
}

/**
 * Generates an `editor-ui` `ChoiceConfig` mapping ground, spacing, and variant slugs to plain
 * language in the editors' locale, so non-technical editors see "Warm paper band" instead of
 * raw CSS tokens. Note that `editor-ui`'s `ChoiceConfig.labels` is a flat value-to-label map
 * shared across fields, so `'default'` stays neutral unless explicitly overridden.
 */
export function buildSectionChoiceConfig(options: SectionChoiceConfigOptions = {}): SectionChoiceConfig {
  const defaults = DEFAULT_LOCALE_LABELS[baseLocaleCode(options.locale)];
  const labels: Record<string, string> = {
    ...defaults.shared,
    ...defaults.grounds,
    ...defaults.spacings,
    ...(options.grounds ?? {}),
    ...(options.spacings ?? {}),
    ...(options.variants ?? {}),
    ...(options.extraLabels ?? {}),
  };

  const defaultOrder = [
    ...Object.keys(options.grounds ?? {}),
    ...SECTION_SPACING_VALUES,
    ...Object.keys(options.variants ?? {}),
  ];
  const order = options.order ? [...options.order] : [...new Set(defaultOrder)];

  return {
    labels,
    localeValues: options.localeValues ?? {},
    order,
  };
}

export interface SectionBlockLockRuleLike {
  type?: string;
  key?: string;
  label?: string;
  minRole: SectionPolicyRole;
  lockDelete?: boolean;
  lockReorder?: boolean;
  lockedFields?: readonly string[];
  editableFields?: readonly string[];
}

export interface SectionBlocksLockPolicyLike {
  field: string;
  minRole?: SectionPolicyRole;
  allowAddBlocks?: boolean;
  allowReorderAll?: boolean;
  rules: readonly SectionBlockLockRuleLike[];
}

export interface SectionBlockLockEntryOptions {
  type?: string;
  key?: string;
  label?: string;
  minRole?: SectionPolicyRole;
  lockDelete?: boolean;
  lockReorder?: boolean;
  /** Lock `ground`, `spacing`, and `variant` while leaving copy and media editable. */
  lockPresentation?: boolean;
  lockedFields?: readonly string[];
  editableFields?: readonly string[];
}

export interface SectionBlockLocksOptions {
  /** Blocks field name on the collection (default `'sections'`). */
  field?: string;
  /** Default minimum role for container and block rules (default `'ADMIN'`). */
  minRole?: SectionPolicyRole;
  allowAddBlocks?: boolean;
  allowReorderAll?: boolean;
  /** Shorthand: lock presentation fields (`ground`, `spacing`, `variant`) on these block types. */
  lockPresentationOn?: readonly (string | EmDashBlockTypeDefinition)[];
  /** Detailed per-type or per-key lock rules. */
  rules?: readonly SectionBlockLockEntryOptions[];
}

/**
 * Generates a `BlocksFieldLockPolicy` structurally compatible with `src/plugins/handover-policy/config.ts`,
 * making it straightforward to lock section presentation (`ground`, `spacing`, `variant`) or
 * hero/key blocks while keeping copy editable for lower roles.
 */
export function buildSectionBlockLocks(options: SectionBlockLocksOptions = {}): SectionBlocksLockPolicyLike {
  const field = assertEmDashSlug(options.field ?? 'sections', 'field');
  const defaultRole: SectionPolicyRole = options.minRole ?? 'ADMIN';
  const rules: SectionBlockLockRuleLike[] = [];

  for (const target of options.lockPresentationOn ?? []) {
    const type = typeof target === 'string' ? target : target.slug;
    const label = typeof target === 'string' ? undefined : target.label;
    rules.push({
      type: assertEmDashSlug(type, 'block type'),
      ...(label ? { label } : {}),
      minRole: defaultRole,
      lockedFields: [...SECTION_PRESENTATION_FIELDS],
    });
  }

  for (const item of options.rules ?? []) {
    const lockedFields = item.lockPresentation
      ? [...new Set([...SECTION_PRESENTATION_FIELDS, ...(item.lockedFields ?? [])])]
      : item.lockedFields
        ? [...item.lockedFields]
        : undefined;

    const rule: SectionBlockLockRuleLike = {
      ...(item.type ? { type: assertEmDashSlug(item.type, 'block type') } : {}),
      ...(item.key ? { key: item.key } : {}),
      ...(item.label ? { label: item.label } : {}),
      minRole: item.minRole ?? defaultRole,
      ...(item.lockDelete ? { lockDelete: true } : {}),
      ...(item.lockReorder ? { lockReorder: true } : {}),
      ...(lockedFields && lockedFields.length > 0 ? { lockedFields } : {}),
      ...(item.editableFields && item.editableFields.length > 0 ? { editableFields: [...item.editableFields] } : {}),
    };
    rules.push(rule);
  }

  const policy: SectionBlocksLockPolicyLike = {
    field,
    minRole: defaultRole,
    rules,
  };
  if (options.allowAddBlocks !== undefined) policy.allowAddBlocks = options.allowAddBlocks;
  if (options.allowReorderAll !== undefined) policy.allowReorderAll = options.allowReorderAll;
  return policy;
}

const DEFAULT_ROLE_NAMES: Readonly<Record<SectionPolicyRole, string>> = {
  SUBSCRIBER: 'Subscriber',
  CONTRIBUTOR: 'Contributor',
  AUTHOR: 'Author',
  EDITOR: 'Editor',
  ADMIN: 'Admin',
};

/**
 * Derives concise `editor-ui` `SECTION_MAP.locks` badge text keyed by block `_key` or `_type`
 * directly from a `handover-policy` `BlocksFieldLockPolicy`, keeping both plugins in sync.
 */
export function sectionMapLocksFromPolicy(
  policy: SectionBlocksLockPolicyLike,
  options: { roleNames?: Partial<Record<SectionPolicyRole, string>>; blockTypes?: readonly string[] } = {},
): Record<string, string> {
  const roleNames = { ...DEFAULT_ROLE_NAMES, ...(options.roleNames ?? {}) };
  // Group lock phrases per target and role so combined rules (such as lockPresentationOn +
  // a structural rule on the same block type) format as one clean badge without repeating "(Admin)".
  const byTarget = new Map<string, Map<string, Set<string>>>();

  const addParts = (target: string, role: SectionPolicyRole, parts: readonly string[]) => {
    const roleLabel = roleNames[role] ?? role;
    let roleMap = byTarget.get(target);
    if (!roleMap) {
      roleMap = new Map();
      byTarget.set(target, roleMap);
    }
    let phraseSet = roleMap.get(roleLabel);
    if (!phraseSet) {
      phraseSet = new Set();
      roleMap.set(roleLabel, phraseSet);
    }
    for (const part of parts) phraseSet.add(part);
  };

  if (policy.allowReorderAll === false && options.blockTypes) {
    const containerRole: SectionPolicyRole = policy.minRole ?? 'ADMIN';
    for (const blockType of options.blockTypes) {
      addParts(blockType, containerRole, ['Order locked']);
    }
  }

  for (const rule of policy.rules) {
    const target = rule.key ?? rule.type;
    if (!target) continue;
    const parts: string[] = [];
    if (rule.lockDelete && rule.lockReorder) parts.push('Structure locked');
    else if (rule.lockDelete) parts.push('Cannot delete');
    else if (rule.lockReorder) parts.push('Order locked');

    if (rule.lockedFields && rule.lockedFields.length > 0) {
      const onlyPresentation = rule.lockedFields.every(f => (SECTION_PRESENTATION_FIELDS as readonly string[]).includes(f));
      parts.push(onlyPresentation ? 'Layout locked' : `Locked: ${rule.lockedFields.join(', ')}`);
    } else if (rule.editableFields && rule.editableFields.length > 0) {
      parts.push(`Editable: ${rule.editableFields.join(', ')}`);
    }

    if (parts.length === 0) parts.push('Protected');
    addParts(target, rule.minRole, parts);
  }

  const locks: Record<string, string> = {};
  for (const [target, roleMap] of byTarget) {
    const segments: string[] = [];
    for (const [roleLabel, phraseSet] of roleMap) {
      // If "Structure locked" is present, omit redundant "Order locked" or "Cannot delete" for the same role.
      const phrases = [...phraseSet].filter(p => !(phraseSet.has('Structure locked') && (p === 'Order locked' || p === 'Cannot delete')));
      segments.push(`${phrases.join('; ')} (${roleLabel})`);
    }
    locks[target] = segments.join('; ');
  }

  return locks;
}

export interface SectionMapCollectionConfigLike {
  field: string;
  blockLabels?: Readonly<Record<string, string>>;
  groundField?: string;
  spacingField?: string;
  titleFields?: readonly string[];
  locks?: Readonly<Record<string, string>>;
  previewPath?: string | ((entry: { id?: string | null; slug?: string | null; locale?: string | null; data?: Record<string, unknown> | null }) => string | null | undefined);
}

export interface SectionMapConfigBuilderOptions {
  /** Blocks field name on the collection (default `'sections'`, or inherited from `policy.field`). */
  field?: string;
  /** Block definitions from the section kit used to populate `blockLabels` automatically. */
  blocks?: readonly EmDashBlockTypeDefinition[];
  /** Explicit block label overrides keyed by `_type`. */
  blockLabels?: Readonly<Record<string, string>>;
  /** Optional `handover-policy` blocks policy used to populate `locks` automatically. */
  policy?: SectionBlocksLockPolicyLike;
  /** Explicit lock badge overrides keyed by `_key` or `_type` (merged over `policy` locks). */
  locks?: Readonly<Record<string, string>>;
  /** Optional localized role names when deriving lock badges from `policy`. */
  roleNames?: Partial<Record<SectionPolicyRole, string>>;
  groundField?: string;
  spacingField?: string;
  titleFields?: readonly string[];
  previewPath?: SectionMapCollectionConfigLike['previewPath'];
}

/**
 * Builds an `editor-ui` `SECTION_MAP` collection config directly from section-kit block
 * definitions and an optional `handover-policy` lock policy.
 */
export function buildSectionMapConfig(options: SectionMapConfigBuilderOptions = {}): SectionMapCollectionConfigLike {
  const blockLabels: Record<string, string> = {};
  for (const block of options.blocks ?? []) {
    blockLabels[block.slug] = block.label;
  }
  Object.assign(blockLabels, options.blockLabels ?? {});

  const blockSlugs = (options.blocks ?? []).map(b => b.slug);
  const locks: Record<string, string> = {
    ...(options.policy ? sectionMapLocksFromPolicy(options.policy, { roleNames: options.roleNames, blockTypes: blockSlugs }) : {}),
    ...(options.locks ?? {}),
  };

  const config: SectionMapCollectionConfigLike = {
    field: options.field ?? options.policy?.field ?? 'sections',
  };
  if (Object.keys(blockLabels).length > 0) config.blockLabels = blockLabels;
  if (Object.keys(locks).length > 0) config.locks = locks;
  if (options.groundField) config.groundField = options.groundField;
  if (options.spacingField) config.spacingField = options.spacingField;
  if (options.titleFields) config.titleFields = options.titleFields;
  if (options.previewPath) config.previewPath = options.previewPath;
  return config;
}
