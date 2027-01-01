# Design Framework & Token Physics

The existing token audit also checks bounded font-source contracts; see [font preflight](font-preflight.md) for exact-case local paths, format/descriptor evidence and unresolved-source limits. Use the installed `site-art-direction/references/token-handoff.md` when translating a selected canvas change through the CLI preview/apply cycle into native calibration and route acceptance. Implemented CSS remains the token authority.

Baseline supplies fluid type/space scales and small structural layout primitives. Use fluid values for continuous sizing and intrinsic wrapping for content-driven layouts. Media queries remain useful for a deliberate change of composition; avoid accumulating spacing breakpoints to repair unclear ownership. Token mathematics describes reference values, while rendered checks establish whether actual content remains readable and usable.

## Explaining layout spacing during new-site setup

Use **layout spacing** as the plain-language description. **Spacing tokens**, **layout primitives**, **stack/grid gaps**, **fluid spacing** and **flow spacing** describe its individual techniques. This is a composition of CSS techniques, not a standard feature named “automatic spacing”. The internal `automatic-v2` identifier remains a compatibility contract for installed sites, not a user-facing product name. See [Every Layout's Stack](https://every-layout.dev/layouts/stack/) and [CSS gaps](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Gaps/Defining_gaps) for the underlying patterns.

Explain: “Sections, content groups, and grids get consistent spacing that adapts to screen size. Shared settings keep changes consistent across the site, while individual layouts can have their own spacing. Article text uses flow spacing between headings, paragraphs, lists, and media.”

During the visual-direction handoff, the agent explains shared spacing defaults. Express uses them with brief-led density (balanced if unspecified), without a separate CSS-policy question. Standard asks once about shared versus custom spacing when it is a material unresolved choice. Record the approach, spatial density, exceptions and approved/assumed status in the site's `AGENTS.md`. Existing answers and autonomous authorization take precedence; this is not a new maintenance approval gate. Profile generation itself remains noninteractive and enables the current defaults.

Custom spacing retains the current shell policy and token scales: adjust root/context aliases, primitive gap/padding controls, or use `layout="custom"` when owning display/gap. It does not select the legacy compatibility policy. Calibrate actual values on `/_styleguide` and save evidence in `audit/component-calibration.md`. Maintenance stays in CSS and the CLI; no separate settings UI or configuration store.

---

## 1. Continuous Fluid Scaling

Global type and spacing use bounded, ascending CSS `clamp()` expressions with `rem` bounds and a preferred `rem + vi` term. The CLI generator defaults to **20–80rem of viewport inline size**. At a 16px root and horizontal writing, that corresponds to 320–1280 CSS pixels. At a 20px root, it corresponds to 400–1600 CSS pixels. `vi` follows the root writing mode's inline axis; legacy `vw` follows physical viewport width ([CSS Values and Units](https://www.w3.org/TR/css-values-4/#viewport-relative-lengths)).

Authored tokens and aesthetic presets can have different transition ranges. Their actual saturation points follow their own coefficients, with small differences from four-place rounding. Inspect `npm run design:tokens -- --json`: each `fluid.tokens` entry reports its `transitionRem`, five reference samples, changed root-font samples and zoom estimates. Equal bounds are valid constants and report a null transition range. The tables below assume a 16px root, horizontal writing, and whole-pixel rounding; they do not promise exact 20–80rem interpolation for every authored token.

### Mathematics and diagnostic contract

The generator uses linear interpolation between requested sizes and viewport endpoints, consistent with [Utopia's clamp calculation](https://utopia.fyi/blog/clamp/). Utopia is a comparison reference, with no runtime dependency or second generator. Baseline emits logical `vi` units and rounds bounds and coefficients to four decimal places. Independent tests cover both endpoints, midpoint, values outside the range, monotonicity and the rounding-error bound. Golden output hashes preserve the existing named type scales, representative spacing scales and all lane presets.

`buildFluidClamp(minRem, maxRem, minViewportRem = 20, maxViewportRem = 80)` requires finite numeric inputs, `0 < minRem <= maxRem`, and a finite domain satisfying `0 <= minViewportRem < maxViewportRem`. Reversed sizes are unsupported for both type and spacing. A permitted spacing ratio does not guarantee that every combination of base sizes is ascending; adjust the inputs when bounds validation fails. Coefficients that cannot represent growth at four decimal places fail before CSS is emitted.

The global-token validator supports a deliberately bounded grammar: positive ordered `rem` bounds and an affine `rem + vi` term (optionally inside `calc()`), or a direct viewport term. Negative intercepts, finite decimal/exponent numbers and existing `vw` values are supported; generated scales continue to use `vi`. Display tokens named `--text-display*` also permit `cqi` when paired with an inline-size container, while non-display tokens reject `cqi` and general CSS math or variables outside this contract. CSS binary `+`/`-` requires surrounding whitespace. Negative slopes, zero slopes with varying bounds, malformed expressions, non-finite coefficients/domains and overflowing reference evaluations fail.

The JSON report models a fixed 1280px physical viewport, 16px root and horizontal writing. At estimated 200%/400% zoom, CSS viewport size shrinks to 640/320px while the root stays 16 CSS pixels. `effectiveSizeRatio` compares the enlarged modeled size against the initial size. A ratio below the requested zoom factor produces a text-token advisory, not an audit failure or a WCAG verdict. Separately, `design:tokens` **fails** any fluid non-display `--text-*` token whose maximum exceeds 2.5 times its minimum (`--text-display*` tokens are exempt for monumental showcase typography, which is still checked for wrapping and reflow at 320px and 200% zoom): under that bound, 200% text enlargement is reachable at every viewport width with browser zoom (WCAG 1.4.4 resize text; see [Maxwell Barvian, Smashing Magazine](https://www.smashingmagazine.com/2023/11/addressing-accessibility-concerns-fluid-type/)). Raise the minimum, or record a reviewed exception with a `/* resize-text-exception: <reason> */` comment directly before the declaration, for example for display text that is verified to wrap at 200%. The type-scale generator raises a bridge or high step's minimum to that floor. A stylesheet that predates the rule (no strict theme and no `--text-step-3`) gets a warning naming the fix instead of a failure, so syncing the script does not stop an older site's verification; merging the current `global.css` adopts the scale and the rule then fails. `rootFontSamples` separately evaluate 16/20/32px roots at a fixed 1280 CSS-pixel viewport. These calculations describe assumptions; they do not reproduce text-only browser resizing, font metrics, clipping, wrapping or focus behavior.

Use `npm run test:design` and `npm run verify` for mathematical checks. Run the existing local `npm run test:visual:functional` (Windows, macOS or Linux) for actual Chromium 200%/400% zoom, 320px reflow, text spacing and keyboard journeys. Numerical results do not replace rendered acceptance or manual assistive-technology and text-only resize checks. No browser/screenshot suite runs in CI or production builds.

### Fluid Typography Scale

Defined in `src/styles/global.css` under Tailwind v4's `@theme`:

| Token | Formula | 320px Viewport | 1280px Viewport | Intended Role |
| :--- | :--- | :--- | :--- | :--- |
| `--text-body` | `1rem` | 16px | 16px | Body copy and default interface text: the reader's own size, not fluid |
| `--text-step--1` | `clamp(0.875rem, calc(0.8333rem + 0.2083vi), 1rem)` | 14px | 16px | Captions, metadata, fine print, `<h5>`/`<h6>` |
| `--text-step-0` | `clamp(1rem, calc(0.8333rem + 0.8333vi), 1.5rem)` | 16px | 24px | Lead and large text, `<h3>`, card titles |
| `--text-step-1` | `clamp(1.25rem, calc(1rem + 1.25vi), 2rem)` | 20px | 32px | Section headings (`<h2>`) |
| `--text-step-2` | `clamp(1.75rem, calc(1.25rem + 2.5vi), 3.25rem)` | 28px | 52px | Page titles (`<h1>`) |
| `--text-step-3` | `clamp(2.125rem, calc(1.4167rem + 3.5417vi), 4.25rem)` | 34px | 68px | Hero display |
| `--text-step-4` | `clamp(2.5rem, calc(1.5rem + 5vi), 5.5rem)` | 40px | 88px | Large display |
| `--text-step-5` | `clamp(3rem, calc(1.6667rem + 6.6667vi), 7rem)` | 48px | 112px | Poster display |
| `--text-step-2-to-0` | `clamp(1.3125rem, calc(0.6667rem + 3.2292vi), 3.25rem)` | 21px | 52px | High-contrast display bridge |
| `--text-step-3-to-1` | `clamp(1.75rem, calc(0.9167rem + 4.1667vi), 4.25rem)` | 28px | 68px | Dramatic hero display bridge |

**Body text is `1rem`, not fluid.** `--text-step-0` is lead or large text; never set paragraphs to it by default. Following [OddBird's advice on fluid type](https://oddbird.net/2025/02/12/fluid-type/), the root size stays the reader's, and only headings and display text scale with the viewport.

**Heading map.** `h1` uses step 2, `h2` step 1, `h3` step 0, `h4` the body size (bold), and `h5`/`h6` step −1. Card titles use step 0 inside the card. `/_styleguide` shows the map. A site that wants a different hierarchy changes these rules once in `global.css`, not per page.

Every fluid text token keeps its maximum at most 2.5 times its minimum (see the diagnostic contract above). The two bridges were retuned to meet it: `--text-step-2-to-0` now starts at 21px instead of 16px and `--text-step-3-to-1` at 28px instead of 20px.

All headings apply `text-wrap: balance` by default to prevent awkward single-word typographic orphans.

### Fluid Spatial Density Scale

Spacing grows proportionally with the screen, maintaining balanced visual weight from mobile phones to 4K monitors:

| Token | Formula | 320px Viewport | 1280px Viewport | Intended Role |
| :--- | :--- | :--- | :--- | :--- |
| `--spacing-content` | `clamp(1rem, calc(0.8333rem + 0.8333vi), 1.5rem)` | 16px | 24px | Flow margins, card inner padding |
| `--spacing-grid` | `clamp(1.25rem, calc(0.9167rem + 1.6667vi), 2.25rem)` | 20px | 36px | Column gaps, figure margins |
| `--spacing-container`| `clamp(1rem, calc(0.6667rem + 1.6667vi), 2rem)` | 16px | 32px | Page horizontal gutter padding |
| `--spacing-section` | `clamp(3rem, calc(1rem + 10vi), 9rem)` | 48px | 144px | Vertical section breathing room (full section step) |
| `--spacing-section-m` | `clamp(2rem, calc(0.6667rem + 6.6667vi), 6rem)` | 32px | 96px | Medium section step (`<Section spacing="medium">`) |
| `--spacing-xl-to-sm` | `clamp(0.75rem, calc(-0.3333rem + 5.4167vi), 4rem)` | 12px | 64px | High-contrast padding/gap bridge |
| `--spacing-2xl-to-md` | `clamp(1.25rem, calc(-0.5rem + 8.75vi), 6.5rem)` | 20px | 104px | Hero/spotlight padding bridge |

#### Fluid space scale (primitives)

Below the semantic tokens sits a complete fluid space scale with [Utopia's](https://utopia.fyi/blog/painting-with-a-fluid-space-palette/) step multipliers of a base step `s` (1rem at 20rem, 1.5rem at 80rem). Use a step or a pair instead of inventing a value; Tailwind turns them into utilities such as `p-s`, `gap-m` or `py-xl-3xl`.

| Step | 320px | 1280px | | Pair | 320px | 1280px |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `--spacing-3xs` | 4px | 6px | | `--spacing-3xs-2xs` | 4px | 12px |
| `--spacing-2xs` | 8px | 12px | | `--spacing-2xs-xs` | 8px | 18px |
| `--spacing-xs` | 12px | 18px | | `--spacing-xs-s` | 12px | 24px |
| `--spacing-s` | 16px | 24px | | `--spacing-s-m` | 16px | 36px |
| `--spacing-m` | 24px | 36px | | `--spacing-m-l` | 24px | 48px |
| `--spacing-l` | 32px | 48px | | `--spacing-l-xl` | 32px | 72px |
| `--spacing-xl` | 48px | 72px | | `--spacing-xl-2xl` | 48px | 96px |
| `--spacing-2xl` | 64px | 96px | | `--spacing-2xl-3xl` | 64px | 144px |
| `--spacing-3xl` | 96px | 144px | | `--spacing-s-l`, `--spacing-l-2xl`, `--spacing-xl-3xl` | 16/32/48px | 48/96/144px |

The semantic tokens keep their names and values and sit on this scale: `--spacing-content` equals `--spacing-s`, `--spacing-section` equals `--spacing-xl-3xl` and `--spacing-section-m` equals `--spacing-l-2xl` (a unit test holds these equal). `--spacing-grid` and `--spacing-container` sit between steps. The semantic tokens stay literal `clamp()` values rather than `var()` aliases, because older sites adopt required contract tokens one at a time and need self-contained values. `npm run design:tokens -- --space-scale <ratio>` regenerates the semantic set and the primitives (`generateSpacePrimitives`) together; a stylesheet without the primitives keeps its own set.

`--spacing-section` interpolates between its bounds without per-breakpoint padding overrides. Check actual page pacing and use a deliberate layout breakpoint when the content requires a different composition.

### Section rhythm: one fluid step, set once

Baseline follows the fluid-spacing model of builders such as Bricks and Automatic.css: **one fluid section step is set once and used by every section**. Pages do not tune section padding per breakpoint or per page; a site that wants roomier or tighter pacing recalibrates `--spacing-section` (or the `--layout-section-padding` alias) once.

- **Same-ground joins pay one step.** When two sections stand on the same ground, the second drops its start padding: the first section's end padding is the whole join. Two full paddings stacked on one ground read as an empty band, not as a stronger break.
- **Pauses and tight joins.** `data-pause` on a section widens the gap before it (1.75 section steps across a same-ground shared join, or 2.5 steps, 1.25 on each side, across a ground change or unshared join) and `data-join="tight"` makes it half a step, under either spacing policy; each side keeps its own ground. They are how a page varies its beat, never per-page padding.
- **A ground change keeps both paddings.** Where the background changes (a `data-surface`, a `data-ground`, a background or surface class such as `.surface-spotlight` or `bg-*`, an inline background, or an `.is-bg` child), both sections keep their full padding, because each needs room inside its own ground.
- **Exceptions are named sizes, not numbers.** `<Section spacing="medium">` uses `--spacing-section-m`, `spacing="content"` uses `--spacing-content`, and `spacing="none"` removes the padding. `data-join="separate"` on a section keeps its joins at full padding.
- **Contextual spacing is for content inside text, not for sections.** Bricks' contextual spacing (space that depends on the neighbouring element) corresponds to Baseline's editorial flow controls (`--heading-spacing`, `--list-spacing` and the others in section 4). It never sizes sections.

The join rule is opted in per site with `data-section-joins="shared"` on the root element, which `SiteShell sectionJoins="shared"` writes. The starter's Base layouts and newly generated static sites set it. A section that paints its own background through a scoped style the rule cannot see must say so with `data-ground` (any value) or `data-surface`; otherwise the next section joins it without start padding. CSS cannot compare two sections' `data-ground` values, so two adjacent sections with the same custom ground keep both paddings unless the second takes `spacing="none"` deliberately.

Existing sites keep their current spacing until they adopt the rule: both the `legacy` and the versioned `automatic-v2` spacing policies are unchanged without the attribute. To adopt it, add `sectionJoins="shared"` to the site-owned Base's `SiteShell`, then inspect each stacked-section join; `npm run audit:ui` reports remaining `empty-band` joins measured against the page's own `--spacing-section`.

---

## 2. Typographic Measures (Line Lengths)

Unconstrained line lengths make paragraphs exhausting to read on wide screens. Baseline enforces three typographic boundaries plus a gutter-safe content measure:

```css
--measure-reading: 68ch;   /* Ideal line length for body prose (~60-75 characters) */
--measure-content: 76rem;  /* Standard content container (~1216px) */
--measure-content-safe: min(var(--measure-content), calc(100% - var(--spacing-container) * 2));
--measure-wide:    88rem;  /* Wide layouts, navbars, and media galleries (~1408px) */
```

Editorial prose is constrained by its reading container; generic component paragraphs and structural lists do not receive prose indentation or media margins.

---

## 3. Structural Layout Primitives

Baseline provides small, semantic Astro layout primitives located in `src/components/` (`Section`, `Container`, `Grid`, `Card`, `SectionBlock` for bounded CMS/static sections, `Cluster`, `Sidebar`, `Disclosure`, and `RichText`, alongside accessible interactive primitives such as `MegaMenu`, `Modal`, `Carousel`, `PopoverMenu`, `FilterBar`, `Pagination`, `Breadcrumbs`, `Tabs`, and `SearchDialog` in [reusable public patterns](reusable-public-patterns.md)). They accept standard slots and forward custom class names.

### Cascade and layout spacing contract

Owned CSS uses `@layer base` or `@layer components`. The document establishes `theme, base, vendor, astro, components, utilities` before stylesheet loading. PhotoSwipe is imported into `vendor`; contextual defaults use `:where()` so utilities override them. A plugin's own layer that this list does not name, such as the `eventual` layer of the Eventual event plugins, joins after `utilities`, so it beats every Baseline layer and loses only to unlayered site CSS. Style such a plugin through its documented custom properties, not by competing with its selectors: `global.css` already maps Baseline's action colour, focus colour and radii onto Eventual's `--eventual-*` and `--et-*` hooks on the root, with `light-dark()` so a block in a `data-surface="dark"` section takes the dark link colour. Changing `--color-action`, `--color-focus` or `--radius-*` therefore restyles the plugins too; a site that wants them different sets the hook on `:root` in unlayered CSS (Tickets' `--et-*` hooks follow the `--eventual-*` ones). `check:css` parses owned CSS, Astro styles and local imports, including static overlays. This does not certify third-party admin/editor CSS.

**Token guardrails.** `@import "tailwindcss"` brings Tailwind's whole default vocabulary (`bg-indigo-500`, `text-4xl`, `rounded-xl`, `p-7`, `p-[37px]`), and agents reach for it when a named token would do. `check:css` therefore prints advisory guardrails: default-palette, default type-size, radius and shadow utilities, numeric spacing multipliers, arbitrary values and registry alias classes in Astro markup; raw `gap` props on Section, Container and Grid; and raw colour literals, spacing of 1rem or more and numeric `z-index` in author CSS outside custom property definitions and `@theme` (spacing below 1rem is the compact scale for control internals). Record a reviewed exception with a `token-exempt: <reason>` comment before the declaration, or on the same or previous line in markup. `--strict-guardrails` turns the advisories into failures for a site that wants them enforced.

**Strict theme for new sites.** `design:tokens --init-client` prepends `--color-*: initial`, `--text-*: initial`, `--radius-*: initial` and `--shadow-*: initial` to `@theme`, so those Tailwind defaults no longer compile and the site's own tokens, declared after the reset, are the only vocabulary. `--spacing` (the numeric multiplier) and the font, breakpoint and container namespaces stay, and `bg-transparent`/`bg-current` are static utilities that still work. Existing sites are unchanged; one adopts it deliberately with `design:tokens -- --strict-theme --write` once the guardrails show no default utilities in use. The profile generator does not apply it: the generated `global.css` has to stay byte-identical to upstream so `sync:baseline` can compare it.

`SiteShell spacingPolicy="automatic-v2"` activates structural defaults. Its default is `legacy`, protecting downstream site-owned Bases. Current starter and newly generated Bases explicitly activate v2. Upgrade activation is a reviewed site migration; see [baseline updates](baseline-updates.md).

| Owner | Automatic-v2 behavior | Local control |
| --- | --- | --- |
| Section | Block padding (one section step; same-ground joins share it with `sectionJoins="shared"`); column stack of direct children with container gap | `spacing="section|medium|content|none"`, `gap`, `layout="stack|custom"` |
| Ordinary Container | Centered reading/content/wide measure; column stack with content gap | `width`, `gap`, `layout="stack|custom"` |
| Breakout Container | Named-track grid; content gap, preserving subgrid propagation | `breakout`, `gap`, track classes |
| Grid | Intrinsic auto-fit columns; grid gap; each item a named `card-slot` inline-size query container | `minimum="compact|standard|wide"`, `gap`, `slots={false}` |
| Site main | Horizontal page gutters once; no inferred block spacing | Compose explicit Sections |
| RichText | Editorial sibling rhythm and bounded prose presentation | Six public flow controls, or `flow={false}` |

`spacing="none"` removes Section padding only. It does not zero its child gap or affect a nested Section. Compact spacing uses the existing content scale. Each primitive initializes its local `--section-padding`, `--container-gap`, `--content-gap` or `--grid-gap` from the appropriate `--layout-*` context; local modes do not leak into nested primitives. Intentionally scoped `--layout-*` aliases inherit.

Use `layout="custom"` when the caller owns display, direction and gaps. Ordinary stack mode is appropriate for vertical siblings; change to custom before composing an unrelated row/grid. Breakout always retains its named-grid contract. Avoid adding `space-y-*` or flow margins to an already gapped group; use `gap-0` when deliberately transferring ownership.

```astro
<Section labelledBy="news" spacing="content">
  <Container width="content">
    <h2 id="news">News</h2>
    <Grid minimum="standard" gap="content">
      <!-- Repeated cards -->
    </Grid>
  </Container>
</Section>

<Section labelledBy="actions" spacing="none" layout="custom" class="flex flex-wrap gap-content">
  <h2 id="actions">Actions</h2>
  <!-- Caller-owned composition -->
</Section>

<Container breakout class="flow" data-editorial-content>
  <p>Reading track</p>
  <figure class="content--feature"><!-- Feature track --></figure>
  <figure class="content--wide"><!-- Wide track --></figure>
</Container>
```

`gap` takes a token name or, for compatibility, any CSS length. Names map to custom properties: `none` (0), the semantic `content`, `grid`, `container`, `section` and `section-m`, and the space scale's steps and pairs (`s`, `m`, `xl-3xl` …) become `var(--spacing-<name>)`. TypeScript offers the names (`LayoutGap` in `src/lib/layout-style.ts`); `npm run check:css` reports raw lengths as advisories.

The components preserve ordinary HTML attributes, IDs, ARIA, class/class:list and string/object styles. A `gap` prop wins over the same local custom property in passed style; a real `gap-*` utility wins over the default property through layers. Invalid enum inputs normalize to documented defaults; empty/non-string optional gap values are omitted. These normalization rules do not validate arbitrary caller CSS.

Breakout children normally occupy the reading track (`--measure-reading`). `.content--feature`, `.content--wide`, `.content--full` and `.content--full-safe` select wider named tracks. Within the padded site shell, the grid does not add another gutter; full/full-safe extend to the shell content edge. Viewport-edge bleed requires a caller-owned shell composition and rendered verification. Native image placement hints must match those actual bounds.

### `<Card />` (Turnkey Accessible Card & Concentric Radius)

`layout="horizontal"` is stacked by default and goes side by side only when the card itself is at least 32rem wide: a horizontal card is its own named query container (`container: card / inline-size`) and enhances at `min-width`, so the same card stacks in a narrow grid cell or sidebar and sits side by side as a full-width feature, whatever the viewport. Because it measures its own width, give a horizontal card a definite width when it sits in a flex row. Media and body sit in a `.card-layout` wrapper that has no box (`display: contents`) for a stacked card.

`<Card>` renders a semantic `<article class="card">` and uses `.clickable-parent` on the heading's `<a>` tag so the entire card is clickable while screen readers announce only the heading as the link name. Paired with `.focus-parent` (`:focus-within:has(:focus-visible)`), keyboard navigation draws a single focus ring on the card perimeter without sticky mouse outlines. Customize cards via `--card-bg`, `--card-text`, `--card-muted`, `--card-border-color`, `--card-radius`, `--card-padding`, `--card-frame-padding`, `--card-gap`, `--card-shadow`, `imageFocus` (`--card-focus`, forwarded to `ResponsiveImage` as `focus` for calibrated subject framing), automatic concentric media radius (`--card-media-radius: max(0px, calc(var(--card-radius) - var(--card-frame-padding)))`), the clickable-card media zoom `--card-media-hover-scale` (default `1`, off; a world sets `1.03` to `1.06` where its things are looked at closely; pointer hover and keyboard focus, composited `scale` only, off with reduced motion), and optional `transitionName="<prefix>"` (which sets `view-transition-name: <prefix>-media` and `<prefix>-title` for shared-element View Transition morphing into detail routes alongside `.vt-morph`).

### Surface Depth, 4-Voice Typography & Architectural Utilities (`src/styles/global.css`)

- **Derived Per-Surface Tokens (`color-mix` physics)**: `:where(html, [data-surface="dark"], [data-surface="light"], [data-ground]), :where([data-palette])` derives `--color-elevated` (third surface tier above `--color-page` and `--color-surface`), `--color-border-strong` (emphasized hairline), `--color-action-subtle` (12% brand tint), `--surface-glass` (translucent surface), and `--surface-highlight` (`1px` top inner specular edge) automatically across light, dark, named-ground, and palette contexts.
- **Optical Typography & 4-Voice Helpers**: `h1` and `h2` apply size-linked optical display tracking (`-0.025em` / `-0.018em`) and tight leading (`1.08` / `1.12`); `p, li, dd, figcaption, blockquote` apply `text-wrap: pretty` and `hanging-punctuation: first allow-end`; `::selection` tints text selection with `--color-action`; `.eyebrow-telemetry` formats monospace uppercase labels for real metadata such as dates, versions and status (not kicker labels or decorative section coordinates); `.font-accent` provides an optional inline italic serif contrast voice inside display headlines where the brand has that voice; `.tabular-nums` locks numeric alignment for counters and metrics; `.prose-dropcap` styles 3-line editorial drop caps; and `.badge-pill` + `.status-dot` render live telemetry status pills.
- **Tactile Action Hierarchy & Micro-Physics**: `.btn` (primary solid with `--surface-highlight`), `.btn--secondary` (elevated surface `--color-elevated` with `--color-border-strong`), and `.btn--ghost` provide surface-aware action styling for both `<a>` and `<button>` elements with `:active` press scale (`translateY(1px) scale(0.99)`) and `.icon-nudge` trailing arrow choreography (`var(--ease-spring)`).
- **Optional recipes**: the decorative families below and in the previous bullets (telemetry eyebrow and badges, surface physics, hairline/blueprint grids and crosshair frames, UI specimens, stacked cards, card entrance, data bars, bento grid, grain, drop cap and reel) are optional, marked "Optional recipe" in `global.css`. Use one only when the Art Direction Record selects that aesthetic. They stay in the one stylesheet so reviewed updates keep merging cleanly; a site may delete the recipes it does not use.
- **Scroll reveal**: `data-reveal` is CSS-first. Where `animation-timeline: view()` is supported, the element fades in as it enters the viewport with no script (`--reveal-range`, default 40% of its entry, and `--reveal-distance`); SiteShell's IntersectionObserver path, which also honours `data-reveal-delay`, runs only in browsers without scroll-driven animations. Reduced motion shows the content without movement either way.
- **Asymmetric Bento Grids, Tactile Surfaces & Architectural Utilities**: `.bento-grid` + `.bento-span-4|5|6|7|8|12` + `.bento-row-2` compose asymmetric 12-column Bento layouts; `.reel-snap` provides zero-JS horizontal scroll-snap galleries; `.section-defer` (`content-visibility: auto; contain-intrinsic-block-size: auto 32rem`) defers offscreen section layout/paint; native `<dialog>` elements animate in with `@starting-style` and out with `allow-discrete` (see the choreography contract in section 5) over a blurred, fading `::backdrop`; `.surface-elevated`, `.surface-glass`, `.surface-spotlight`, and `.surface-grain` (zero-asset inline SVG `<feTurbulence>` texture) provide raised, translucent, radial-bleed, and paper/film grain surfaces; `.grid-hairline` builds exposed `1px` cell-wall matrices; `.bg-grid-blueprint` and `.frame-crosshair` add blueprint grid backdrops and corner registration ticks; `.ui-specimen` + `.ui-specimen__header` frame live-coded HTML/SVG hero and feature product consoles; `.stack-cards` + `.stack-card` (`--stack-index`, `--stack-base`, `--stack-step`) build zero-JS sticky physical card stacks with upward depth shadows; and `.viz-bars` + `.viz-bar` (`--bar-value`, `--viz-height`, `--viz-gap`) render pure-CSS telemetry histograms inside Bento cards and interactive links.
- **Navigation, surfaces and declarative interactions (`SiteShell.astro`)**: Opt into ClientRouter through the head slot. Per-navigation ownership governs loading, scroll intent, warming and temporary morph names; the top progress indicator waits 600ms. Directional transitions and targeted/persistent swaps are opt-in contracts with reduced-motion and BFCache cleanup. See [navigation lifecycle](reusable-public-patterns.md#navigation-lifecycle-and-warming), [directional transitions](reusable-public-patterns.md#directional-transitions) and [targeted swaps](reusable-public-patterns.md#targeted-swaps-and-persistence) for selectors, timing, fallback and retained-DOM limits. The shell also supports explicit surface defaults and unified theme controls, sticky-header state, reveal hooks and category filters; [theme selection](reusable-public-patterns.md#theme-selector-and-surface-controls) documents preference/default ownership.
- **Native Astro platform capabilities**: Use the configured Astro fonts API and `astro:assets` for self-hosted fonts, and import local SVGs as Astro components. Shared `Form.astro` provides native submission with optional fetch enhancement; [form transport](reusable-public-patterns.md#progressively-enhanced-forms) documents static endpoint boundaries and EmDash Action handling. [Skeleton geometry](reusable-public-patterns.md#skeleton-loading-geometry) is shared CSS; `server:defer` requires an appropriate EmDash server runtime and must not promote a static profile. Native prefetch/speculation options are site configuration choices; verify the installed Astro API and browser behavior instead of assuming prerender support or a latency guarantee.

---

## 4. Editorial rhythm and boundaries

CMS Portable Text and native Markdown use the platform `RichText` component. It adds `.flow` and `data-editorial-content` by default:

```astro
<RichText value={entry.data.body} /> <!-- EmDash -->
<RichText><Content /></RichText>    <!-- Static native Markdown -->
```

Generic `.flow` / `[data-flow]` supplies only one-sided spacing between visible direct siblings. Handwritten prose opts into element-aware presentation with `data-editorial-content`. Its controls are `--flow-space`, `--heading-spacing`, `--list-spacing`, `--list-item-spacing`, `--figure-spacing` and `--blockquote-spacing`. Each direct child resets a private computed spacing value; a heading's value cannot leak into nested flows. Figures and quotes use leading spacing only, avoiding duplicate trailing margins or a compensation guard.

Nested list indentation, list-item rhythm and internal quote paragraphs are bounded by native CSS `@scope`. Mark composite roots `data-editorial-island`; Card, LogoTicker, PhotoGallery and Disclosure already do so. Disclosure's actual body establishes its own editorial boundary. Do not add editorial defaults to arbitrary descendants or store presentation utilities in CMS data.

`.article-body` is a margin wrapper. Public metadata/listing stacks use layout gaps and block dates, with unindented structural lists; prose lists retain indentation and markers. Each relationship has one owner.

`flow={false}` relinquishes both rhythm and editorial defaults. Without attributes it renders the content without a wrapper; supplied classes/attributes require a plain wrapper. Empty public values/slots are omitted; actual CMS edit metadata retains a selectable empty editor field. A public empty-content test is not proof of live-editor behavior: the maintained E01 rehearsal checks selection, typing, blur save, reload, publish and anonymous reload.

---

## 5. Elevation Shadows, Easing, Masks & Contextual Surfaces

- **Multi-Layer OKLCH Shadows (`@theme`):** `--shadow-sm` (3-stop), `--shadow-md` (4-stop), and `--shadow-lg` (6-stop) derived from `oklch(from var(--color-text) l c h / alpha)`.
- **Curated Easing Curves (`@theme`):** `--ease-smooth` (entrances and state changes), `--ease-snappy`, physics-inspired `--ease-spring` (via CSS `linear()`, small playful details only) and `--ease-exit` (an accelerating curve for closing dialogs and dismissed panels).
- **Motion durations (`@theme`):** `--duration-fast` (150ms, hover and press feedback), `--duration-base` (200ms, header state, dialogs, outgoing view transitions), `--duration-slow` (250ms, incoming view transitions), `--duration-slower` (380ms, shared-element media morphs), `--duration-entrance` (550ms, section reveals and staggered entrances) and `--duration-dramatic` (850ms, masked hero arrivals and multi-part wipes). Loops and progress indicators (shimmer, navigation progress) keep their own lengths. `--duration-normal` remains an optional site override hook for the card entrance and reveal timings: it is deliberately undefined in the starter and always read with a scale-token fallback.
- **Radii (`@theme`):** `--radius-control`, `--radius-card` and `--radius-pill` (fully rounded ends for pills, status dots and circular skeletons). Focus rings read `--focus-ring-width` and `--focus-ring-offset` (also `@theme`); a component never sets its own ring size.
- **Layering (`@theme`):** `--z-behind` (−1, `.is-bg` media), `--z-raised` (1, stretched links, menu panel, grain), `--z-layer-1` (1), `--z-layer-2` (2), `--z-layer-3` (3) and `--z-layer-10` (10) for multi-plane `[data-z-sandwich]` staging, `--z-sticky` (40, sticky header), `--z-skip` (100, skip link above the header) and `--z-overlay` (9999, navigation progress). Card raises its own controls one step above its stretched link.
- **Breakpoints (`@theme`):** `--breakpoint-sm` (40rem) and `--breakpoint-md` (48rem) name the two shared thresholds and drive Tailwind's `sm:` and `md:` variants. Media queries cannot read custom properties, so `@media` rules write the same value and name the token in a comment. Component-specific thresholds (for example PhotoGallery's columns) stay with their component; prefer a container query when a component responds to its slot rather than to the viewport.
- **Background & Mask Helpers:** Mark background media with `.is-bg` (its parent automatically becomes `position: relative; isolation: isolate` via `:where(:has(> .is-bg))`), and apply `.fade--bottom`, `.fade--top`, `.fade--block`, or `.fade--inline` (`--fade-amount: 25%`) for surface-independent `mask-image` fades.
- **Document stability & interaction choreography (`global.css`, `src/lib/behaviours.ts`):**
  - `html` leaves `scrollbar-gutter` unset by default (opt-in per site only when short full-bleed bands will not expose a 15px empty classic-scrollbar gutter on Windows/Linux).
  - Core interactive controls (navigation, disclosures, dialogs, forms) stay zero-JS and token-bound; progressive-enhancement visual behaviours (staggered reveals, sticky-split image swaps, pointer spotlights) mount cleanly through `registerBehaviours` in `src/lib/behaviours.ts` (`data-behaviours-ready="true"`, `AbortSignal`, per-handler error isolation, incremental late-DOM mounting, View Transition swap and BFCache cleanup) while keeping content visible without script and standing still under `prefers-reduced-motion: reduce`. When the Art Direction Record selects `Motion Tier: impression`, the five-act GSAP Astro runtime (`src/lib/motion.ts` with `MotionKit` spatial and tactile helpers plus post-registrar reduced-motion tween/ScrollTrigger settling, `MotionHead.astro` with its `2200ms` morph-aware opening gate, and default ticker-coupled `SmoothScroll.astro` via `lenis@1.3.28` with `--no-lenis` opt-out) plus explicit `--transitions` (`PageCurtain.astro` over `<ClientRouter />`), `--webgl` (`ogl@1.0.11`, `300 KB` decoded script budget vs. `260 KB` default), `--interlude-src`, and `--css-scene` options in `astro-site-design/references/impression-motion.md` apply.
  - Hover styles exist only inside `@media (hover: hover)` (Card uses `(hover: hover) and (pointer: fine)`), so a tapped control on a touch screen does not stay highlighted. Focus styles are never gated, and keyboard focus gets the same feedback as hover wherever hover changes more than colour (Card media zoom, `.icon-nudge`).
  - Animate `opacity`, `transform`, `translate`, `rotate` and `scale` only (plus `stroke-dashoffset` or `clip-path` reveals on drawn world objects). Never transition `width`, `height`, `margin`, `padding` or `top`/`left`; the size change of the sticky header belongs to `[data-compact]`, not to `[data-scrolled]` (`check:css` enforces that one).
  - Entry motion uses `@starting-style`; exit motion of a top-layer element lists `display` and `overlay` with `allow-discrete` so it stays visible until it has faded. Every `@starting-style` block and every new transition sits inside `@media (prefers-reduced-motion: no-preference)`; the global reduced-motion rule is the backstop, not the design.
  - Dialogs rise in over `--duration-base` on `--ease-smooth` and leave over `--duration-fast` on `--ease-exit`, with the backdrop fading alongside. The phone Menu panel settles in from `-0.5rem`; closing a native disclosure is instant.
  - **Cross-document page transitions:** `SiteShell pageTransitions="cross-document"` emits `@view-transition { navigation: auto; }` inside `prefers-reduced-motion: no-preference`, so same-origin page loads crossfade with no script (Chromium and Safari; other browsers load normally). The starter Base layouts opt in; EmDash's Base turns it off in visual edit mode. Mark the single sticky header `data-vt-header`: it is named `site-header` only while a transition is active (`:active-view-transition`), because a permanently named element is composited on its own layer and its text antialiases differently at rest. The starter Base layouts also set `prefetch="moderate"` (speculation-rules prefetch; see [navigation lifecycle](reusable-public-patterns.md#navigation-lifecycle-and-warming)). A site that adds `<ClientRouter />` sets `pageTransitions="none"` and `prefetch="off"`; the router owns navigation and warming then.
  - `npm run check:css -- --guardrails` reports `undefined-token` for any `var()` naming a duration, ease, radius, shadow, z or focus-ring token that no stylesheet or script defines. Tailwind's default theme names (`--ease-out`, `--radius-sm`) are not Baseline vocabulary; use the scale above.
- **Contextual Surface Scopes:** Apply `data-surface="dark"` or `data-surface="light"` to any section or card to remap `--color-surface`, `--color-text`, `--color-muted`, `--color-border`, `--color-focus`, and `--color-link` together. Text links retain action ink by default, use the existing light focus ink on dark surfaces, and restore action ink on nested light surfaces. Optional `--surface-dark-link` / `--surface-light-link` aliases support calibrated overrides without changing solid-action colors.
- **Named grounds:** a site whose world has two or three grounds (kraft paper, slate, a kit colour) declares each in `global.css` as `[data-ground="kraft"] { --ground-bg: …; --ground-text: …; --ground-scheme: light; }`, with optional `--ground-muted`, `--ground-link`, `--ground-focus`, `--ground-border`, `--ground-action`, and `--ground-on-action`, and sets `data-ground="kraft"` on a section or object. The shared `[data-ground]` rule remaps every colour token (including `--color-action` and `--color-on-action`) and `color-scheme` from those values (so plugin blocks follow too); the `--ground-*` values do not inherit, so a nested ground never takes its parent's. `design:tokens` checks text, muted, link, focus and the action colour on each declared ground (plus `on-action-on-action` at `>= 4.5:1` whenever `--ground-action` or `--ground-on-action` is declared), and verifies seed-to-CSS parity whenever `seed/seed.json` defines a `ground` or `section_ground` select enum. `check:css` reports a `data-ground` value used in markup with no declaration (`undeclared-ground`). `data-surface` stays for a plain light or dark scope; a ground change between kinds of content uses a named ground, because one dark band between pale sections is the template's edge.
- **Opt-in curated brand palettes:** a site that offers bounded seasonal or campaign palettes in CMS settings declares `html[data-palette="<name>"]` (or `[data-palette="<name>"]`) rules overriding `--color-*` tokens in `global.css`, plus optional dark-surface pairings (`html[data-palette="<name>"][data-surface="dark"]`). `design:tokens` detects every declared palette, audits its WCAG AA contrast pairs automatically, and exposes `palettes` in `--json`. See [bounded site section kit](site-section-kit.md#opt-in-curated-brand-palette-presets).

---

## 6. Agent-First Token Calibration & WCAG Contrast Audit (`npm run design:tokens`)

Start `npm run dev` and use its **Component calibration** path on the local origin printed by Astro. The path follows `base` and `trailingSlash`: generated static sites default to `/_styleguide/`, whose slashless variant returns 404. EmDash's default accepts `/_styleguide`. A release preview intentionally returns 404; use development or `npm run fixtures:build` followed by `npm run fixtures:serve` for calibration. Do not rebuild fixtures merely to recover from a missing slash.

`npm run verify` continues to audit the installed site's real tokens, contrast, font loading, edit targets and source contracts after `--init-client`. Algorithm tests use fixed neutral specimens and synthetic exception lists; profile-generator rehearsals use a separate synthetic source. They do not restore starter exemptions or neutral colours in the client site. The production generator still refuses unreviewed source bytes.

Baseline treats `src/styles/global.css` as the single source of truth for tokens, backed by an automated CLI engine (`scripts/design-system.mjs`) and live Vite HMR on `/_styleguide`:

1. **List or seed a canonical Aesthetic Lane preset:**
   ```sh
   npm run design:tokens -- --list-lanes
   npm run design:tokens -- --lane editorial-paper --write
   ```
Available presets: `neutral`, `technical-systems`, `product-led-minimalism`, `editorial-paper`, and `luminous-futurism`.
2. **Generate parametric fluid scales or WCAG-safe OKLCH brand palettes:**
   ```sh
   # Derive all --text-step-* and --spacing-* fluid clamp() tokens from mathematical ratios
   npm run design:tokens -- --type-scale major-third --space-scale 1.5 --write

   # Synthesize a complete light + [data-surface="dark"] OKLCH palette from brand hex/OKLCH seeds
   # Add --dark-first (or pass a dark --seed-canvas with lightness < 60) for dark-first sites
   npm run design:tokens -- --seed-accent "#1B4332" --seed-canvas "#FAF8F5" --write

   # Set individual @theme, :root (--root:...), or dark-surface (--dark:...) tokens
   npm run design:tokens -- --set "--radius-card=0.5rem" --set "--root:--measure-reading=64ch" --write
   ```
3. **Run the automated token & WCAG contrast audit and record Stage 4.5 evidence:**
   ```sh
   npm run design:tokens
   npm run design:tokens -- --write-calibration
   npm run test:design
   ```
4. **Export the source tokens as DTCG JSON** for Style Dictionary, Tokens Studio, Penpot or an agent that should read a compact token list instead of the stylesheet:
   ```sh
   npm run design:tokens -- --format dtcg --out audit/tokens.dtcg.json
   ```
The export follows the [DTCG 2025.10 format](https://www.designtokens.org/tr/2025.10/format/): typed colour (OKLCH components), dimension, font family, cubic Bézier, duration and number tokens, `{group.token}` aliases for tokens that are exactly `var(--other)` (the `--layout-*` aliases), and dark-surface overrides under `surface-dark`. A fluid token's `$value` is its minimum; its maximum, viewport range and original `clamp()` sit in `$extensions["dev.baseline.fluid"]`. Values the format cannot express (relative-colour shadows, `color-mix()`, `linear()` easing) are listed under `$extensions["dev.baseline.css-only"]`. CSS stays the authority: regenerate the file, never edit it (for live visual exploration in the browser, use Studio Shell's `Tune` drawer and 4-up Taste Compass in `npm run design:review`).

This directly parses `src/styles/global.css`, verifies the built-in WCAG 2.1 AA contrast pairs across default, dark and restored-light contexts (including 4.5:1 text-link gates, WCAG 1.4.11 control-border contrast, dark elevation monotonicity, OKLab lightness-only contrast fix suggestions, APCA `|Lc| >= 45` on optional `--color-subtle`, any declared `@contrast-pair` comments, every declared `[data-ground]` scope with seed-to-CSS parity, and curated `[data-palette]` presets), checks fluid `clamp()` bounds, confirms `/_styleguide` swatch and `src/` consumer coverage, and writes a deterministic `## Token Calibration` section (bound to the LF-normalised SHA-256 of `src/styles/global.css`) into `audit/component-calibration.md`.

---

## 7. Visual page builders: not by default

Core routes, collections, and long-form articles use Baseline's zero-JS Astro primitives (`<Section>`, `<Container>`, `<Grid>`, `<Card>`, `.flow`). When editors need to assemble landing pages themselves, give them a `blocks` field of predefined sections rendered through `<SectionBlock>` (`src/components/SectionBlock.astro`) and opt-in builders from `src/lib/section-blocks.ts`: see [bounded site section kit](site-section-kit.md), "Versioned Blocks Composition" in `emdash-content-modeling`, and its [versioned-blocks reference](../.agents/skills/emdash-content-modeling/references/versioned-blocks.md). The sections take every value from `src/styles/global.css`, so the contrast pairs, spacing, seed-to-CSS ground parity, and guardrails that `design:tokens` and `check:css` enforce hold on editor-built pages too.

Do not install a drag-and-drop page builder plugin such as EmVB (`@perkyzz/emvb`) by default:

- **A second styling system.** A builder renders its own blocks with its own palette, type scale and spacing. Passing `global.css` to its canvas, or copying values across with its MCP tools, keeps two sources of truth in step by hand; Baseline's token checks and the Art Direction Record do not see the builder's values.
- **Lock-in.** Its pages are stored in the builder's own format. If it stops being maintained, those pages have to be rebuilt.
- **Trust.** Builders are native plugins installed from npm, so the Registry's checks do not apply. When reviewed in November 2026 the EmDash builders had one or two maintainers each, and one had tagged security fixes on GitHub before they reached npm.

If a client still needs a builder, record it as a site decision with the reason: run [Check who stands behind it](plugin-selection.md#check-who-stands-behind-it), keep core collections and primary routes in Astro templates, and check builder pages with `audit:ui --contrast` and `check:quality` like any other route.

## 8. Contextual spacing maintenance

CSS remains the configuration source. Four regular `:root` aliases select the existing spacing scales: `--layout-section-padding`, `--layout-container-gap`, `--layout-content-gap`, and `--layout-grid-gap`. They are not additional Tailwind scales. Regional selectors can override these aliases intentionally; primitive modes and gap props apply locally.

Preview a narrow grid change with `npm run design:tokens -- --set "--root:--layout-grid-gap=calc(var(--spacing-grid) * 0.75)" --json`. Add `--write` to save it. Use `--write --write-calibration` when saved-source calibration is needed. A lane or `--space-scale` operation changes broader base values and therefore affects all their consumers; use those for a deliberate global recalibration.

Unknown names/scopes, ambiguous declarations and unsupported spacing expressions fail validation. The bounded spacing report supports references, fallbacks, nonnegative px/rem/vi/vw lengths, the documented fluid clamp grammar, and proportional/additive calculations. Samples describe reference environments, not a complete CSS engine or downstream consumer inventory. Preview does not write source or calibration. The candidate passes token, font and applicable edit-proxy checks before CSS, records or starter exceptions change. Review the diff, run verification, then inspect the affected compositions at narrow and wide widths.


Choose the smallest scope that answers the change request:

| Request | Change | Example |
| --- | --- | --- |
| Whole site's spatial scale | Existing `@theme --spacing-*` values | Deliberate `--space-scale` recalibration |
| All structural grid gaps | Regular root alias | `--layout-grid-gap: calc(var(--spacing-grid) * 0.75)` |
| One region's density | Layered regional alias | `@layer components { :where(.compact-region) { --layout-content-gap: var(--spacing-content); --layout-container-gap: var(--spacing-content); } }` |
| One primitive | `gap` prop or local property | `<Container gap="none">` |
| One explicit exception | Utility | `<Grid class="gap-0">` |
| Editorial media relationship | Prose control on its boundary | `<RichText style="--figure-spacing: 2rem" ... />` |

For day-2 requests, inspect the route and actual owner, preview the narrow CLI change, review the diff, write explicitly, run `verify`/build and inspect affected pages plus styleguide at narrow/intermediate/wide widths. Regenerate source-bound calibration only after the saved change. No database configuration, admin panel, generated CSS copy or second token store is involved. Keep the art-direction record aligned when changing a client's core visual physics.
