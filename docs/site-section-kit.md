# Bounded Site Section Kit

The site section kit gives EmDash and static sites an opt-in, token-bound wrapper (`src/components/SectionBlock.astro`) and pure TypeScript helpers (`src/lib/section-blocks.ts`) for editor-assembled page sections without installing a second styling system or visual page builder. Nothing is added to the neutral starter `seed/seed.json`: each site opts into only the 2 to 6 section archetypes its brief needs, and 100% of colours, typography, radii, and spacing remain in `src/styles/global.css` and the site's Art Direction Record.

## `<SectionBlock>` primitive

`src/components/SectionBlock.astro` wraps Baseline's `<Section>` and `<Container>` and normalizes bounded CMS presentation props onto Baseline's existing CSS contracts:

| Prop | Accepted values | Rendered HTML / CSS contract |
| --- | --- | --- |
| `ground` | `'default'`, `'none'`, `'surface'`, `'light'`, `'dark'`, or a site-declared `[data-ground]` slug | Neutral values omit both attributes; `'light'` / `'dark'` emit `data-surface`; declared slugs emit `data-ground="<slug>"` |
| `allowedGrounds` | Optional allowlist of slugs | Drops any `ground` outside the list (passing `[]` disables all non-default grounds) |
| `spacing` | `'default'`, `'medium'`, `'content'`, `'tight'`, `'pause'`, `'none'` | Maps onto `<Section spacing>`, `data-pause`, or `data-join="tight"` |
| `variant` | Bounded token slug (`[a-zA-Z0-9_-]`) | Emits `data-block-variant="<slug>"` (`'default'` / `'none'` omitted) |
| `allowedVariants` | Optional allowlist of variant slugs | Drops any `variant` outside the list (passing `[]` disables all variants) |
| `width` | `'reading'`, `'content'` (default), `'wide'` | Forwarded to `<Container width>` |
| `gap` | Declared Baseline gap token (`'none'`, semantic gap, or fluid space step/pair) | Forwarded to `<Container>` (or `<Section>` when `container={false}`); raw CSS lengths are dropped |
| `breakout` | `boolean` (default `false`) | Switches `<Container>` to `.content-grid` editorial breakout tracks |
| `container` | `boolean` (default `true`) | Set `false` for full-bleed stages (such as `MediaStage`) that own their own inner container |
| `labelledBy` / `label` | Heading ID or fallback accessible name | Sets `aria-labelledby` (or `aria-label` when no heading ID is supplied) |

Arbitrary CSS, raw colours (`#fff`, `oklch(...)`, `rgb(...)`), raw `gap` lengths, whitespace, and raw `style` / `aria-labelledby` / `data-ground` / `data-surface` / `data-spacing` / `data-pause` / `data-join` / `data-block-variant` / `data-palette` / `data-layout` spreads are rejected or stripped so CMS values cannot bypass the site stylesheet.

```astro
---
import SectionBlock from '../components/SectionBlock.astro';
---
<SectionBlock
  ground={block.ground}
  allowedGrounds={['default', 'warm', 'slate']}
  spacing={block.spacing}
  variant={block.variant}
  width="content"
  labelledBy={`section-${block._key}`}
>
  <h2 id={`section-${block._key}`}>{block.heading}</h2>
  <slot />
</SectionBlock>
```

## Opt-in semantic EmDash `blocks` schema builders

`src/lib/section-blocks.ts` exports six EmDash 1.8 seed-compatible block type builders (version 1) plus `buildSectionBlocksField()` and `buildPresentationFields()`. Import only the archetypes the brief calls for when composing a site's `seed/seed.json` or schema plan:

| Builder | Default slug | Purpose and Baseline contract alignment |
| --- | --- | --- |
| `buildEditorialBandBlock` | `editorial_band` | Eyebrow, heading, `portableText` body, optional `image` with bounded placement, and bounded presentation fields |
| `buildCollectionListBlock` | `collection_list` | Parameterized query loop over allowlisted `collections`, optional `taxonomies` / `filter_term`, `sort_order`, bounded `limit`, `display_style`, and archive link |
| `buildTestimonialsProofBlock` | `testimonials_proof` | Verbatim `quote`, exact `highlight`, `author`, `role`, `context`, `date`, and verifiable public `source_url` / `rating`; pair with `verifyTestimonialItem()`, `src/lib/quotes.ts`, and `Stars.astro` |
| `buildFaqDisclosureBlock` | `faq_disclosure` | Repeater of questions/answers rendered with zero-JS `Disclosure.astro`, optional native `<details name>` `exclusive_group`, and opt-in `emit_json_ld` flag |
| `buildPricingComparisonBlock` | `pricing_comparison` | Plan `tiers` repeater with `name`, `price`, `cadence`, `highlighted`, newline-separated `features` (parsed by `parseFeatureLines()`), and action link |
| `buildCtaBandBlock` | `cta_band` | Focused heading, lead, and primary/secondary action URLs with bounded presentation fields |

```ts
import {
  buildEditorialBandBlock,
  buildCollectionListBlock,
  buildFaqDisclosureBlock,
  buildCtaBandBlock,
  buildSectionBlocksField,
} from '../lib/section-blocks.ts';

const grounds = ['default', 'warm', 'slate'] as const;

export const siteBlockTypes = [
  buildEditorialBandBlock({ grounds, variants: ['split', 'centered'] }),
  buildCollectionListBlock({ grounds, collections: ['posts', 'events'], taxonomies: ['category'] }),
  buildFaqDisclosureBlock({ grounds }),
  buildCtaBandBlock({ grounds }),
];

export const sectionsField = buildSectionBlocksField(siteBlockTypes, {
  slug: 'sections',
  label: 'Page sections',
  maxItems: 20,
});
```

### Testimonials verification contract

`verifyTestimonialItem()` pairs `testimonials_proof` rows with `highlightProblem()` from `src/lib/quotes.ts` and `Stars.astro`:

- Quote wording is never modified; any `highlight` phrase not found verbatim inside `quote` is reported in `problems` and omitted.
- `verifiedRating` is only populated when `source_url` is a safe public `http(s)` review URL and `rating` is between `0.1` and `5`. Ratings without a verifiable public review link are rejected so templates never render self-awarded star ratings.

## Plain-language `editor-ui` and `handover-policy` integration

Non-technical editors should see plain wording ("Warm paper band") instead of CSS slugs, and locked sections should stay consistent between `src/plugins/handover-policy/` and `src/plugins/editor-ui/`:

- `buildSectionChoiceConfig({ locale, grounds, spacings, variants })` builds a `ChoiceConfig` object directly assignable to `CHOICES` in `src/plugins/editor-ui/config.ts`, with English and French defaults for all six rhythm tokens and built-in ground labels.
- `buildSectionBlockLocks({ field, minRole, allowAddBlocks, allowReorderAll, lockPresentationOn, rules })` builds a `BlocksFieldLockPolicy` directly assignable to `POLICY.entries[].blocks` in `src/plugins/handover-policy/config.ts`. Setting `lockPresentation: true` or `lockPresentationOn` locks `ground`, `spacing`, and `variant` while leaving copy and media editable for lower roles.
- `buildSectionMapConfig({ field, blocks, policy, previewPath })` (and `sectionMapLocksFromPolicy(policy)`) derives `blockLabels` and human-readable `locks` badges for `SECTION_MAP` in `src/plugins/editor-ui/config.ts` from the same definitions.

```ts
import {
  buildSectionChoiceConfig,
  buildSectionBlockLocks,
  buildSectionMapConfig,
} from '../../lib/section-blocks.ts';
import { siteBlockTypes } from '../../lib/site-blocks.ts';

export const CHOICES = buildSectionChoiceConfig({
  locale: 'en',
  grounds: { warm: 'Warm paper band', slate: 'Slate ink band' },
  variants: { split: 'Split media and text', centered: 'Centered band' },
});

export const sectionsLockPolicy = buildSectionBlockLocks({
  field: 'sections',
  minRole: 'ADMIN',
  lockPresentationOn: siteBlockTypes,
  rules: [{ type: 'cta_band', lockDelete: true, lockReorder: true }],
});

export const SECTION_MAP = {
  pages: buildSectionMapConfig({
    blocks: siteBlockTypes,
    policy: sectionsLockPolicy,
    previewPath: entry => (entry.slug === 'home' ? '/' : `/${entry.slug}`),
  }),
};
```

## Seed-to-CSS `[data-ground]` parity (`npm run design:tokens`)

When a site's `seed/seed.json` defines any `blockTypes` or `collections` select field named `ground` or `section_ground`, `npm run design:tokens` (`auditSeedGroundParity()` in `scripts/design-system.mjs`) checks every non-default option against the `[data-ground="<name>"]` blocks declared in `src/styles/global.css`. Built-in neutral and surface options (`default`, `none`, `surface`, `light`, `dark`, and empty strings) are ignored so sites without custom grounds produce zero false positives.

If a seed option names a ground that has no `[data-ground="<name>"]` block in `src/styles/global.css`, `design:tokens` exits non-zero, records the mismatch under `seedGroundParity` in `--json`, and prints the exact missing `[data-ground="<name>"]` rule to declare so WCAG contrast auditing covers it. Pass `--seed <path>` to check an alternate seed file.

## Opt-in curated brand palette presets

Sites that need bounded seasonal or campaign themes in CMS settings without exposing raw colour pickers can declare curated palette rules in `src/styles/global.css` using `html[data-palette="<name>"]` or `[data-palette="<name>"]` (plus optional dark-surface overrides such as `html[data-palette="<name>"][data-surface="dark"]` or `[data-palette="<name>"] [data-surface="dark"]`):

```css
@layer base {
  html[data-palette="harvest"] {
    --color-page: oklch(97% 0.015 80);
    --color-surface: oklch(99% 0.008 80);
    --color-text: oklch(22% 0.03 55);
    --color-muted: oklch(44% 0.03 55);
    --color-action: oklch(42% 0.13 42);
    --color-on-action: oklch(99% 0.005 80);
    --color-focus: oklch(48% 0.15 42);
  }
}
```

`npm run design:tokens` detects every declared `[data-palette="<name>"]` block automatically (including nested `&[data-surface="dark"]`, reversed `[data-surface="dark"][data-palette="<name>"]`, `:where(...)`, and unquoted attribute selectors), audits its WCAG AA contrast pairs (`text-on-page`, `text-on-surface`, `muted-on-page`, `muted-on-surface`, `on-action-on-action`, `action-on-page`, `link-on-page`, `link-on-surface`, `focus-on-page`, plus dark-surface pairs when declared), fails on any contrast violation with an exact lightness-only fix suggestion, and exposes the full breakdown under `palettes` in `--json`. Keep the neutral starter `src/styles/global.css` free of invented palettes; declare palettes only inside a real site's calibrated stylesheet.
