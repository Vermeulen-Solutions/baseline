# Two-phase concept design: explore freely, then engineer into Baseline

Read at the start of a new site or a significant redesign, before loading `world-building.md`, `astro-site-design`, or `component-quarantine.md`. Separating bold visual exploration from framework constraints keeps concepts from collapsing into cautious templates while preserving every Astro and EmDash guarantee once a direction is chosen.

This is one sequential path, not an optional light mode: **Phase A** explores freely in isolated HTML under `audit/visual-concepts/<round>/`, the owner selects a direction by marks out of 10, and **Phase B** translates that winning direction into Baseline tokens, Astro primitives, EmDash edit proxies, and automated checks.

## Phase A: Free exploration (isolated HTML)

Keep the working context small and open during Phase A. Load only:

- the brief (`PRODUCT.md` or owner prompt), real copy, and available client photographs;
- the selected references and screenshots from [reference research](reference-research.md);
- the one-sentence `Style Anchor` (medium, surface feel, palette, light direction);
- three 1-to-10 dials (`Density`, `Variance`, `Motion`; default `Variance 8, Motion 6, Density 5` for expressive showcases, lower `Variance` for directories and tools).

Do not load `world-building.md`, `astro-site-design/SKILL.md`, `component-quarantine.md`, or Baseline CSS token names during Phase A. Load `world-building.md` only in Phase A when the brief is explicitly in a tactile craft, venue, heritage, or club lane (`Atelier & Craft`, `Civic & Community`, or `Club & Fixture`).

Build two or three structurally distinct standalone HTML concepts under `audit/visual-concepts/<round>/` (`direction-a.html`, `direction-b.html`, `direction-c.html`) plus an `index.html` comparison page, served with `npm run design:review -- serve --dir audit/visual-concepts/<round> --open`.

Only the mechanical floor applies during Phase A:

- **True content:** use real copy and photographs; never invent testimonials, metrics, or placeholder labels.
- **Legible on phone and desktop:** check `390x844`, `1366x768`, and `1440x900` for collisions, clipping, tiny text, stretched photos, and unreadable text over imagery.
- **Accessible baseline:** WCAG AA text contrast, semantic headings, and `prefers-reduced-motion` static fallback.

Everything else is open: typography pairing, split vs. full-bleed vs. poster opening, labels/codes/numbered lists when the concept earns them, chromatic or stark palettes, and custom layout geometry.

Let the owner mark each direction out of 10 (and leave pinned comments) in `design:review`. When a stronger model starts the site, run Phase A with that stronger model and record the winning screen and decisions in `audit/blueprint.md` before handing off Phase B.

## Phase B: Engineer into Baseline (after direction is accepted)

Once the owner selects a concept, load `astro-site-design/SKILL.md` and translate the accepted design faithfully into the real site without flattening its structure or ambition:

1. **Art Direction Record:** save the accepted direction in `AGENTS.md` (with `Decisions`, `Motion Tier`, `Layout Grid`, `Header`, and `World` only for tactile craft/place/club lanes) and pass `npm run check:art-direction -- --require-record`.
2. **Tokens and surfaces:** map the accepted palette, typography scale, spacing, radii, and shadows into `src/styles/global.css` (`@theme`, `:root`, `[data-surface]`, `[data-ground]`), then run `npm run design:tokens`.
3. **Astro primitives and CMS ownership:** rebuild the layout with native `.astro` markup, shared primitives (`Section`, `Container`, `Grid`, `Card`, `ResponsiveImage`, or custom full-bleed `.bleed` / `.column-grid` stages where the concept uses them), zero-JS interactive controls (`<details>`, `<dialog>`, Popover API) before client scripts, and EmDash field edit proxies (`{...edit?.field}`) on editable content.
4. **Settle one section at a time:** roll out the winning styling one section or component at a time with the owner's marks, recording each settled treatment in `Settled Treatments` before carrying it across every page type.
5. **Run full Baseline checks:** `npm run verify`, `npm run build`, `npm run audit:html`, `npm run audit:composition`, and `npm run audit:ui` (`--widths auto --sweep --reduced-motion --noscript`). Fix every mechanical floor finding (`soft-photo`, `text-collision`, `text-cut`, `text-squeezed`, `text-tiny`, `text-unreadable`, `text-covered`, `text-against-edge`, `placeholder-text`); evaluate advisory style findings against the accepted concept rather than erasing what the owner chose.
