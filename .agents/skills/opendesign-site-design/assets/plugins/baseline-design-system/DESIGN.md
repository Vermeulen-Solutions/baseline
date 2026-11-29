# Baseline Astro Design System

> Category: Architecture · Editorial · Product · Technical · Organisations, places and makers
> Baseline's canonical CSS custom property contract, fluid type, named grounds, the column grid, Smart Spacing (`.flow`), and zero-JS structural primitives (`Section`, `Container`, `Grid`, `Card`). A concept is built from the site's Art Direction Record and its world, not from this file's seeds.

## 1. Visual Theme & Architecture Philosophy

Baseline separates **structural token architecture** from **the site's own direction**. Every prototype authored with this design system MUST use Baseline's exact CSS custom property names (`--color-*`, `--font-*`, `--text-step-*`, `--spacing-*`, `--radius-*`) and structural class vocabulary so that approved OpenDesign HTML/CSS artifacts translate 1:1 into production Astro components without renaming variables or rewriting layout math.

What a concept looks like comes from the Art Direction Record: its lane, its World (the inventory, the sources under `audit/world/`, surfaces, type and motion) and its decisions (Layout Grid, Header, Motion Tier). A cream ground with a display serif and a terracotta accent, a near-black ground with one bright accent, glass panels, telemetry labels and a bento grid are what generated pages produce for any client; none of them is a default here.

### The 7 Aesthetic Lanes

Select one primary lane (70% weight) and an optional secondary inflection (30% weight), or bind an existing site's extracted `global.css` tokens. The colours and faces named below are seeds, there so a first prototype passes its contrast pairs; a concept shown to the owner takes its ground, accent and display face from the site's own sources. Each lane's default Layout Grid, Header and type scale are in `site-art-direction/references/aesthetic-lanes.md`; the record may choose otherwise.

For software and product sites:

1. **Technical Systems:** Dark slate or laboratory light canvas, `1px` exposed cell dividers, status accents, monospace metrics, sharp `0px–2px` radii, compact density. Header `bar`; columns with labels in 1–3.
2. **Product-Led Minimalism:** Optical white or deep neutral dark, crisp `1px` borders, one restrained accent, a modern grotesque sans, balanced `6px–10px` radii. Header `capsule` on a solid surface.
3. **Editorial Paper:** A paper ground read from the client's printed matter (seed: `oklch(97% 0.01 85)`), deep carbon ink, one spot accent from the same material, a display face matching the client's own lettering, hairline rules, generous reading measure. Header `hairline`.
4. **Luminous Futurism:** Deep obsidian canvas, frosted surfaces with a top specular highlight, geometric display headings, cinematic section spacing. Header `capsule`.

For organisations, places and makers:

5. **Atelier & Craft:** The material the maker works in as the ground, the work at full width or framed as plates with captions. Header `world`: built like the maker's own label or sign.
6. **Civic & Community:** Light and friendly grounds from the organisation's colours, used for distinct kinds of content; the next date first. Header `world`: built like the notice board or the building's sign.
7. **Club & Fixture:** The club colours as grounds; the next fixture and the last result first. Header `world`: built like the fixture board or scoreboard.

## 2. Color, Grounds & Surfaces

Never hardcode raw hex values inside component rules. Declare all colors in `:root` using these semantic roles:

- `--color-page`: Primary background canvas.
- `--color-surface`: Default card, panel, or callout surface.
- `--color-elevated`: A lifted surface, only where the record gives the world depth (`.surface-elevated`).
- `--color-text`: Primary body and heading ink (must pass WCAG AA `>= 4.5:1` against `--color-page` and `--color-surface`).
- `--color-muted`: Secondary descriptions, captions, and metadata ink (`>= 4.5:1` contrast).
- `--color-action`: Primary interactive CTA fill and focal accent.
- `--color-on-action`: High-contrast label ink on top of `--color-action`.
- `--color-border`: Default subtle `1px` structural rule.
- `--color-border-strong`: Emphasized border for active/hover cards and inputs.

**Grounds** are the world's materials, not a dark band. Declare each ground the record's World › Surfaces names as `[data-ground="<material>"] { --ground-bg: …; --ground-text: …; --ground-scheme: light | dark; }` (with optional `--ground-muted`, `--ground-link`, `--ground-focus`, `--ground-border`), give that rule the material's texture and edge, and set `data-ground="<material>"` on the sections where the kind of content changes. `[data-surface="dark"]` stays for a plain dark scope. Glass (`.surface-glass`) only where the record selects it.

## 3. Fluid Typography

Display and body are required. A third voice is used only where the record's World › Type names it from a picture; an accent italic only where the pairing has a genuine editorial voice. Neither is a quota.

1. **Display (`--font-display`):** Tight tracking (`-0.03em` to `-0.04em`), compressed line-height (`0.98–1.12`), `text-wrap: balance`.
2. **Body (`--font-body`):** High-legibility copy (`line-height: 1.6–1.68`, measure `60ch–68ch`).
3. **Accent (`.font-accent` / `--font-accent`), optional:** An italic earned in one of two ways: once, in the page heading, on the words the sentence turns on, or as the recorded way of setting every heading. An italic word in some headings and not others is what `audit:composition` reports as `accent-word`.
4. **A third voice (`--font-mono` or the world's own lettering), optional:** For real facts the visitor needs (dates, prices, status, counts) in tabular figures (`.tabular-nums`). Uppercase labels need `letter-spacing` of at least `0.06em`. Never kicker labels above headings or decorative section coordinates (`[01 // ARCHITECTURE]`).

Take `--text-step-*` from the site's `global.css`: each lane writes its own type ratio (`design:tokens -- --lane <lane> --write`, or `--type-scale <ratio>`).

## 4. Spacing Hierarchy & Layout Primitives

Do not combine layout gaps with flow margins on the same relationship. Each primitive owns one spatial relationship:

- **Section (`.section`):** Owns vertical block padding (`--spacing-section`). Every `<section>` MUST carry a `data-od-id="<slug>"` attribute. `data-pause` gives the page's signature section a three-step gap before it; `data-join="tight"` gives a section that continues the one above half a step.
- **Container (`.container`):** Owns horizontal page gutter (`--spacing-container`), max-width (content, wide, reading), and vertical stack gap between section header and body. Never pay the page gutter twice.
- **Column grid (`.column-grid`):** On `Layout Grid: columns`, a 4, 8 and 12 column page grid: place each section's unequal pieces at the record's lines with `style="--column-md: 4 / 11"` (and `--column-sm`, `--column`), the same lines on every page.
- **Grid (`.grid`):** Owns collection gap (`--spacing-grid`) for equal items. A register, a programme or a fixtures list is a list, not a grid of equal cards.
- **Card (`.card`):** Owns surface (`var(--color-surface)`), `1px solid var(--color-border)`, `--radius-card`, and internal padding (`--spacing-content`).
- **Editorial Flow (`.flow > * + *`):** Spaces direct vertical siblings inside prose or cards using `margin-block-start: var(--flow-space, 1em)`.

Vary a route by the world, not by recipes: pieces placed on the recorded lines, a change of ground where the content changes, one pause before the signature moment (a full-width photograph of the real work, a fitted line, an index with previews), tight joins where one section continues another.

## 5. Tactile Actions & States

Support three semantic action roles with visible `:hover` and `:focus-visible` states (`2px solid var(--color-action)` with `2px` offset):

- **Primary (`.btn`):** Background `var(--color-action)`, ink `var(--color-on-action)`, radius `var(--radius-control)`, padding `0.75rem 1.25rem`, font-weight `600`.
- **Secondary (`.btn.btn--secondary`):** Background `var(--color-surface)`, ink `var(--color-text)`, border `1px solid var(--color-border-strong)`.
- **Ghost (`.btn.btn--ghost`):** Transparent background, ink `var(--color-text)`, and, only on the page's single next step or a link that leaves the site, a trailing arrow `.icon-nudge` that translates `2px` on hover; an arrow on every action reads as a generated page.

## 6. Anti-Patterns (`od lint` & Baseline Gate)

- ❌ Never use `text-transform: uppercase` without `letter-spacing >= 0.06em` (`od lint` `all-caps-no-tracking`).
- ❌ Never omit `data-od-id` on top-level `<section>` elements (`od lint` `missing-section-anchor`).
- ❌ Never stack consecutive identical 3-column card grids without varying geometry and density.
- ❌ Never end a page on a centred heading and button on a dark band of its own (`closing-band`), or drop in a dark band where the world has grounds.
- ❌ Never add glass, telemetry labels, a bento grid or a UI specimen window unless the record selects that recipe.
- ❌ Never invent fake testimonials, unverified metrics, or `lorem ipsum` filler; use real brief copy or honest structural drafts.
- ❌ Wrap all hover transforms and entrance transitions in `@media (prefers-reduced-motion: no-preference)`.
