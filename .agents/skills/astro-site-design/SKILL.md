---
name: astro-site-design
description: Design, improve, or rebuild public pages and reusable components in Astro, including WordPress migrations guided by source evidence. Use for presentation work and requested screen-reader behavior checks, not EmDash deployment or content-import operations.
---

# Astro site design and implementation

Build maintainable, accessible Astro pages and components from the accepted Art Direction Record (`AGENTS.md`) and `src/styles/global.css`. Validate tokens with `npm run design:tokens` (`Contract gap` fixes live in `site-art-direction/references/token-handoff.md`), inspect rendered output before claiming fidelity, and check `package.json` `scripts` on older sites before running a command.

When the Art Direction Record selects `Motion Tier: impression`, follow [impression motion](references/impression-motion.md) (`npm run setup:impression`, one FOUC-free opening arrival plus one brief-specific signature kinetic mechanism proven in the Stage 4.5 Kinetic Sandbox; add [smooth scroll](references/smooth-scroll.md) only when the record opts into `--lenis`); on `editorial` tiers, pure-CSS scroll-driven staging (`@supports (animation-timeline: view())`) and sticky showcases are encouraged while omitting `smooth-scroll.md` unless the site records a specific scroll-smoothing dependency decision; on `task` tiers, keep motion minimal and omit both. For `Motion Tier: custom` (2.5D parallax, WebGL2/Three.js, specialist visuals), follow [capability routing](../site-art-direction/references/capability-routing.md). For brand assets or illustrations use `site-art-direction`'s [brand assets](../site-art-direction/references/brand-assets.md) or [editorial illustration](../site-art-direction/references/editorial-illustration.md).

## Task to reference

Read the reference that matches the current task instead of loading all references at once:

| When | Read |
| --- | --- |
| Shared layouts (`Section`, `Container`, `Grid`, `Card`, `.column-grid`) or repeated builder patterns | [references/astro-primitives.md](references/astro-primitives.md) |
| Typography voices, surfaces, `.btn` roles, `.ui-specimen`, `[data-reveal]`, `<ClientRouter />`, `photo-frame`, `shot-window` | [references/baseline-utilities.md](references/baseline-utilities.md) |
| Search, TOC, heading anchors, tabs, disclosures, before/after, copy buttons, callouts, steps, theme switchers, expressive primitives | [references/shipped-primitives.md](references/shipped-primitives.md) |
| Native HTML vs client JS, browser support policy, overlay dismissal | [references/native-platform.md](references/native-platform.md) |
| Fluid `clamp()` type/spacing scales or OKLCH `@theme` palettes | [references/fluid-tokens.md](references/fluid-tokens.md) |
| Container queries, grid breakpoints, or responsive component rules | [references/responsive-architecture.md](references/responsive-architecture.md) |
| SaaS, product, or conversion landing pages and Schema.org structured data | [references/landing-page-archetypes.md](references/landing-page-archetypes.md) |
| EmDash queries, `RichText`, live-editor proxies, and cache-aware components | [references/emdash-content.md](references/emdash-content.md) |
| Quarantining URL/screenshot patterns or transmuting external UI registries (`21st.dev`) | [references/component-quarantine.md](references/component-quarantine.md) |
| Translating a flat screenshot, mockup, or external snippet into Astro | [references/visual-mockup-workflow.md](references/visual-mockup-workflow.md) |
| WordPress migration or existing-site visual redesign audit | [references/migration-visual-audit.md](references/migration-visual-audit.md) |
| `Motion Tier: impression` (GSAP + `ScrollTrigger`, Stage 4.5 Kinetic Sandbox, opt-in Lenis/Interlude) or `custom` fixed-stage/3D motion | [references/impression-motion.md](references/impression-motion.md), [references/smooth-scroll.md](references/smooth-scroll.md), [capability routing](../site-art-direction/references/capability-routing.md) |
| Progressive-enhancement choreography (`src/lib/behaviours.ts`), UI motion physics, or micro-interactions | [references/motion-effects-toolbox.md](references/motion-effects-toolbox.md), [references/interaction-motion.md](references/interaction-motion.md), [references/interaction-techniques.md](references/interaction-techniques.md) |
| Structured data tables, sticky headers, sorting, row actions, or `role="grid"` widgets | [references/data-tables.md](references/data-tables.md) |
| WCAG landmarks, keyboard operation, focus states, forms, or screen-reader acceptance | [references/accessibility.md](references/accessibility.md), [references/screen-reader-checks.md](references/screen-reader-checks.md) |
| Multi-route verification, enlarged-phone-text checks, Playwright captures, or redesign rollouts | [references/rollout-verification.md](references/rollout-verification.md) |

## Platform and media boundary

Read `baseline.config.json` first. `static` and `static-sveltia` use Content Collections, `getStaticPaths()`, and Markdown `render()`; skip `building-emdash-site` and CMS specialists. Keep file-owned static content separate from CMS collections/editing. EmDash API, editor-proxy, and cache guidance lives in [references/emdash-content.md](references/emdash-content.md) and applies only to `emdash`.

- **Shell and primitives:** use `src/layouts/SiteShell.astro` (`darkReaderLock` on dark-by-default sites), platform `Base.astro`, and `Card.astro` without putting queries, widgets, or storage inside shared primitives.
- **Images:** use `ResponsiveImage.astro` for `src/assets/` or sized URLs (EmDash native image fields pass whole to `Image` from `emdash/ui`). Prepare incoming images with `npm run media:prepare` (`docs/media-preparation.md`) and keep full-size originals outside the library and Git.
- **Framed photographs take the shape of the photograph.** Set `aspect-ratio` from stored image dimensions clamped to the allowed range, cap height, and make it narrower rather than cropping when the limit is reached (rounded corners well under half the height, never `999px`). `audit:ui` reports `image-cover-cropped` above 15% hidden; see [baseline-utilities.md](references/baseline-utilities.md) for the `.photo-frame` recipe.
- **Dynamic image extremes.** Verify every CMS or dynamic image slot against a pure white image, a pure black image, and a missing image, adding a subtle hairline border, scrim, or clean fallback so uploaded media holds up at every extreme.
- **Enlarge by layout, not transform.** Size enlarged images with width > 100% inside an `overflow: hidden` window so `srcset` and `sizes="auto"` see the displayed width; `audit:composition` flags transform-enlarged pictures as `soft-photo` ([baseline-utilities.md](references/baseline-utilities.md)).
- **Inline SVG boundary (all lanes):** reserve inline `<svg>` strictly for small UI icons (`<= 24px`), geometric brand marks (`npm run design:craft -- sign`), and real data charts; never hand-code multi-part SVG illustrations of products, hardware, buildings, portraits, or scenes. Build visual depth from high-resolution photography, transparent alpha cutouts (`npm run design:craft -- aperture`), two-ink plates (`npm run design:craft -- ink`), multi-plane `--z-layer-*` staging, or subtle atmospheric loops instead.
- **Styleguide:** calibrate primitives on `/_styleguide` before broad page assembly (`references/component-quarantine.md`); keep `/_styleguide` excluded from production builds.

## Implement clean Astro

- **Multilingual sites:** follow `docs/internationalization.md` (default locale unprefixed, `Astro.currentLocale` passed to queries, text labels or accessible SVGs instead of flag emojis, and parsers that accept every locale's date/time/price format).
- **Spacing and tokens:** follow `docs/design-framework.md` (`automatic-v2` on site-owned `Base.astro`: `Section` owns padding and container gap, `Container` owns content gap, `Grid` owns grid gap, shell owns gutters once). Use Tailwind v4 / `@theme` fluid tokens ([fluid-tokens.md](references/fluid-tokens.md)) and intrinsic/container queries ([responsive-architecture.md](references/responsive-architecture.md)); avoid Tailwind defaults (`bg-indigo-500`, `text-4xl`, `p-[37px]`) flagged by `npm run check:css`.
- **Scoped CSS child trap:** a class passed to a child component (`<Card class="team-card">`) receives none of the parent's scoped styles; style inside the child, via `:global(.team-card)` under a scoped parent, or in global `@layer components`.
- **Inline spacing and LCP:** keep adjacent inline elements on one line or join with `{' '}` (Astro v7 `compressHTML: 'jsx'` strips newlines between them), and pass `loading="eager" fetchpriority="high"` to the above-the-fold hero `<ResponsiveImage>`.
- **Controls and JS:** use shipped primitives ([shipped-primitives.md](references/shipped-primitives.md)) and native HTML (`<details>`, `<dialog>`, Popover API) before client scripts ([native-platform.md](references/native-platform.md)). For mode, filter, or size choices, use non-button selection controls (tabs, radios, switches, `<select>`, or a segmented toggle) rather than clusters of separate bordered buttons, so sections keep one clear primary action. Target WCAG 2.2 AA ([accessibility.md](references/accessibility.md)).
- **No intrusive defaults:** skip unsolicited popups, autoplaying media, decorative single-item sliders, scroll hijacking, and infinite-scroll-only listings. Keep text as HTML rather than baking copy into images.
- **Blueprint pacing:** plan each route's section sequence before writing templates (using `npm run design:layout -- --avoid <prior-ids>` to diverge opening and section structure across builds) so adjacent sections do not repeat the same layout geometry; use `distinctive-direction.md` for organisations/makers/places and `landing-page-archetypes.md` for software/product landing pages. Never copy reference snippets verbatim as a client theme.

## Review and visual self-critique

Follow `site-art-direction`'s [design iteration loop](../site-art-direction/references/design-iteration.md) in `npm run design:review`, proving one representative Astro route and rolling out section by section. For migrations, inspect rendered desktop and mobile source pages first ([migration-visual-audit.md](references/migration-visual-audit.md)) and rebuild semantically rather than porting builder wrapper markup.

1. Render representative pages at `320px`, `390px`, `768px`, `1366x768`, and `1440px` (plus interaction states and reduced motion), running the dual-assessment critique per [design-critique.md](../new-site-workflow/references/design-critique.md) and scoped fixes per [refinement-passes.md](references/refinement-passes.md).
2. **Apply the Visual Self-Critique Rubric on every primary landing route before handoff.** This is the one canonical copy; the design-tool skills and the migration and maintenance references link here. Each point checks the page against a decision in the Art Direction Record, not against a list of Baseline utilities: the optional recipes (glass, telemetry labels, bento, the UI specimen) pass a point only where the record selects them.
   - **Grounds and surfaces:** Every change of ground matches the direction: a named ground (`data-ground`, declared in `global.css` with its palette and contrast tokens), a recorded `data-surface` scope, or a clean uninterrupted canvas for stark utility or edge-to-edge photography. No dark band dropped in merely for contrast or to end the page (`closing-band`). Cards and panels lift from their ground only where the record's Token Physics calls for depth.
   - **Placement and rhythm:** On `Layout Grid: columns`, each section's unequal pieces (a label and its text, a picture and its caption, a heading and its facts) sit on `.column-grid` at the recorded lines, the same lines on every page (`layout-grid`). On `intrinsic` or `freeform`, composition follows the grid, content sheet, or fixed viewport stage without forced column asymmetry. Consecutive bands vary scale or geometry where the brief aims for editorial pacing, using `data-pause` and `data-join="tight"` (`even-rhythm`).
   - **Type:** Display (`--font-display`) and body (`--font-body`, about `60ch–68ch`) establish clear hierarchy, with real contrast between them (size, weight or face). At 390, 768 and 1440px no text is clipped and no heading ends on a one-word line (`text-cut`, `text-squeezed`). Keep to 2 font families and at most 3 body font sizes below the hero unless the brief explicitly specifies a dense technical table or a pictured third lettering voice. Keep headlines whole without `<br><em>` italic splits by default, omit pre-heading `.eyebrow` kickers unless carrying a concrete user-needed datum, and use `.tabular-nums` on the body font for figures.
   - **Header and actions:** The header matches the recorded direction (`Header:` — or single-line minimal navigation / `p = 0` transparent overlay on full-bleed stages). Primary and secondary actions are distinct, accessible and functional (`.btn`, `.btn--secondary`, `.btn--ghost`), with keyboard focus and the `.clickable-parent` / `.focus-parent` card treatment verified; keep at most one CTA button per section unless a distinct second workflow exists. Reserve trailing arrows for the single next step or external `↗` links (`arrow-links`).
   - **Signature & Content as Object:** Does the opening screen match the format (content-first for directories, feeds, docs, utilities, or tools; full-width, centered monumental, Z-sandwiched, poster, or stark typographic hero for brand/editorial pages — skipping 50/50 splits and bottom hero stat strips)? Are lists formatted cleanly as the content requires (indexes, tables, schedules, or stages) rather than uniform card grids?
   - **Motion & Polish:** Any recorded motions or stage animations run smoothly (`world-motion`), `Motion Tier: impression` pages deliver their recorded Motion Thesis (one FOUC-free opening arrival plus one brief-specific signature kinetic mechanism verified in the Stage 4.5 Kinetic Sandbox with `audit:motion` and `npm run record:motion -- --wheel --filmstrip`), `--reveal-name` / `--ease-world` or bespoke fixed/3D animation timing feels unified, and `<ClientRouter />` / `[data-interlude]` transitions match the recorded opt-ins. Exercise `[data-reveal]`, `[data-sticky-header]`, `<Card transitionName>` morphing, `[data-surface-toggle]`, and deterministic reduced-motion fallbacks.
   - **Single-sentence coherence check:** state the screen's style rule in one sentence (size of primary items, loudest color, spatial generosity), verify every element including completed or inactive states agrees with it rather than mixing two competing size or color systems, and trim redundant per-row labels already stated by the active heading or tab.

   Run `npm run audit:composition -- --base <origin> --routes <route>` where installed: it enforces legibility and photo-resolution floors by default, while `--editorial-hints` surfaces the optional template-fingerprint prompts named in parentheses above. Resolve floor failures, and evaluate advisory hints against the recorded direction.

Then run the **generic-fingerprint check** (cover the logo and ask whether the page could be any generated site):

- a label above headings that only names the section (one carrying a date, price, or count is earned);
- unearned decorative section indices (`01 // Services`) or gradient text (subject-authentic codes, lot numbers, dates, or chapter folios earned by the brief stay);
- an italic word in some headlines and not others (once in the page heading, or on every heading, is a choice);
- floating glass navbars on non-glass sites, or live-console heroes on non-software offers;
- the same bento → metric strip → dark spotlight → FAQ sequence, or equal card grids for every list;
- a hero pushing content-first pages (lists, articles, searches) below the first screen, or openings holding a paragraph, multiple buttons, and a stat strip (`hero-copy`, `hero-actions`, `hero-strip`);
- photographs only in boxes with none full-width on a photographic subject, or a centred CTA band closing every page.

Each one kept needs a content reason in the page brief. Verify against a fixed built artifact ([rollout-verification.md](references/rollout-verification.md)) and run the verification sequence in `AGENTS.md` before handoff.
