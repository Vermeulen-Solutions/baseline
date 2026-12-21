# Visual references to maintainable Astro

Read when translating a screenshot, generative concept (`designmd.ai`, Stitch, OpenDesign, Claude Design), source site, UX flow teardown (Inspicado, Nicelydone, Refero), or external component/interaction recipe (`21st.dev MCP`). Select and adapt reference sources through [reference research](../../site-art-direction/references/reference-research.md) and the [adaptation pass](../../site-art-direction/references/external-prompt-adaptation.md); component recipes also follow `references/component-quarantine.md` after direction selection. Keep the existing `AGENTS.md` art-direction gate and specialist sequence. This reference is project-owned; do not patch upstream EmDash mirrors to add these rules.

## Evidence before implementation

Record source URL/file, date, route/archetype, locale, interaction state, CSS viewport, DPR, and full-page versus viewport capture. Separate measured facts, inferred rules and unknowns. A flat screenshot cannot establish mobile behavior, exact fonts, editorial ownership, hidden content or interaction semantics. Inspect real content and assets when available; verify provenance and usage rights.

For a migration classify preserve/refine/overhaul using the existing migration audit and content-candidate register. For a flat mockup or generative prototype capture missing responsive/interaction assumptions explicitly. Do not invent factual copy or shrink an editorial heading merely to match a line break. Additional concept work belongs under `audit/visual-concepts/` until the direction is recorded.

**Screenshot estimate honesty:** convert screenshot dimensions to CSS pixels using the assumed device scale factor and state the assumption, and label color or contrast calls read from flat images as visual estimates until verified against computed styles.

When measuring coordinates, details, or colours on a flat mockup or capture, use the zero-browser Sharp helpers in `scripts/design-world.mjs`: run `npm run design:world -- grid <image> [--step 50]` to overlay a labeled pixel grid, `npm run design:world -- crop <image> --x <n> --y <n> --w <n> --h <n> [--zoom 1..8]` to inspect a region up close with nearest-neighbor zoom, and `npm run design:world -- pick <image> --x <n> --y <n>` to read the 3×3 mean RGB, hex, OKLab, and OKLCH values.

Compare a built route against a target mockup in six passes from coarse to fine so small polish never masks a structural mismatch: (1) outer viewport, aspect, and frame bounds; (2) page ground and surface tier contrast; (3) primary heading scale, weight, and reading measure; (4) media crops and anchor placement; (5) interactive control alignment and state styling; (6) fine spacing, hairlines, and micro-detail.

## Translation order

1. Identify actual fonts, legally available files, supported weights, line height and reading measure. Metric trimming is optional progressive enhancement; check clipping and the unsupported fallback.
2. Map colors to semantic roles: page, surface, text, muted, border, action, on-action, focus and applicable status roles. Tailwind `@theme` namespaces and ordinary custom-property aliases serve different purposes. Preserve fluid `clamp()/vi/calc()` expressions; a computed value at one width is not the source token.
3. Establish container bounds, gutters, intrinsic grids and responsive composition. Use `minmax(0, 1fr)` and `min-width: 0` where intrinsic minimums cause overflow. A valid intrinsic auto-fit grid with `1fr` is not an error. Inspect narrow placement, intermediate widths, long strings, zoom/reflow and translated copy.
4. Compose existing `Section`/`Container`/`Grid`/`Card` APIs. Reuse structures where they match content; allow meaningful differences across archetypes and vary section pacing so consecutive sections do not repeat the same layout. Do not wrap every native element or invent new variants merely to fill a specimen page.
5. Keep meaningful text as HTML. A poetry/address break may warrant `br`; a forced heading wrap usually warrants measure/layout work. Preserve multicolor vector logos; use `currentColor` where the artwork's semantics permit it. Photographs and other raster assets remain appropriate raster assets.
6. Bind CMS identity and each field's edit attributes to the exact stored value, including CTA text spans. Preserve canonical Portable Text in edit mode. Public markup, registered/populated fields and editor save/reload are separate acceptance checks. UI dictionary text and tracked fallbacks need not pretend to be editable fields.
7. Use native image delivery, original dimensions/captions and cache hints for all queries when caching is enabled. Layout quality does not excuse missing content or broken editor behavior.

## Borrowing components and interactions (`21st.dev` & external registries)

Component sourcing follows direction selection; read [component quarantine](component-quarantine.md) for the full 5-step transmutation protocol on `/_styleguide` (inspect source/license, strip React/Framer runtime, replace palette utilities with semantic tokens, bind fluid scales, forward EmDash edit proxies, and test keyboard/motion/responsive behavior). Do not install smooth scrolling or magnetic effects as a default modernization step.

## Verification and handoff

Use `/_styleguide` in development and `npm run design:tokens` for component/token calibration, then inspect representative real routes across mobile, intermediate, and wide viewports. Record each capture's metadata and verify WCAG contrast and fluid `clamp()` bounds via `npm run test:design`.

Example: a supplied 1440px screenshot establishes an image/text composition and visible hierarchy, not a 12-column mobile layout. Record the guessed stacking rule, implement with actual content, then test 320/390/768/1440px and a long title. Example: a dated WordPress source establishes URLs, content and recognizable assets; a refine/overhaul decision can improve composition while retaining those facts. Do not call either example faithful or editor-ready without rendered evidence and actual supported editor tests.

`AGENTS.md` is the project bridge. Harness-specific rule folders are optional adapters, not universal enforcement. CI validates outcomes, not chronology or quality. Preserve upstream skill provenance; review/stage dirty mirrors before synchronization using the repository sync tooling and skill manifests.

The canonical starter includes a [neutral rendered workflow replay](https://github.com/Vermeulen-Solutions/baseline/blob/main/audit/visual-concepts/reference-workflow/README.md) (`audit/visual-concepts/reference-workflow/README.md` in a Baseline checkout): a flat reference and a fixed-width source refinement, with 390/768/1440 captures, semantic address breaks, a valid bounded `1fr` grid, preserved multicolor SVG and complete localized long copy. These are constructed workflow examples, not client migration/editor certification. Retain their evidence bounds when using them as teaching material.
