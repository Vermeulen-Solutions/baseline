---
bump: patch
platforms: [emdash, static]
areas: [components, styles, tooling, skills, docs]
adoption: sync
visible: yes
database: no
---

# Zero-specificity primitives, multi-line photo contrast sampling, refined data-pause pacing, and smooth-scroll-safe browser audits

Samples every wrapped visual line in `linesToSample()` inside `scripts/audit-composition.mjs` before checking `groundsBehind()` photo contrast and occlusion, then deduplicates findings per text node in `unreadableText()` and `covered` (`scripts/lib/composition-rules.mjs`). Previously, `linesToSample()` called `oncePerNode()` before sampling, so multi-line headings and paragraphs over photography only tested line 1 and missed bright highlight pockets behind lines 2 and beyond.

Converts `src/components/Card.astro`, `Callout.astro`, `Steps.astro`, `IndexList.astro`, `Cluster.astro`, and `Sidebar.astro` from Astro-scoped `<style>` blocks to `<style is:global>` with zero-specificity `:where(...)` selectors inside `@layer components` (matching `Tabs.astro` and `Disclosure.astro`). Adds `data-editorial-island` to `Callout.astro` and `Steps.astro`, accepts `gap?: LayoutGap` on `Cluster.astro` and `Sidebar.astro` (matching `Section`, `Container`, and `Grid`), and accepts `readonly` arrays on `IndexList.astro` `items` and `meta` props.

Refines `[data-pause]` vertical pacing in `src/styles/global.css` from `1.5 + 1.5 = 3.0` section steps (`432px` on default spacing, which tripled `sectionJoins="shared"` same-ground joins and tripped `audit:ui`'s `216px` `empty-band` check) to `1.25` steps per side across ground changes (`2.5` steps = `360px` max) and `1.25 + 0.5 = 1.75` steps (`252px`) across same-ground shared joins. Teaches `bandBlocks()` (`scripts/audit-ui.mjs`) and `emptyBands()` (`scripts/lib/audit-ui-rules.mjs`) to allow `1.5x` the normal band threshold across intentional `[data-pause]` joins while still flagging runaway voids.

Adds `padding-block: 0.5rem`, `max-inline-size: 100%`, and `overflow-wrap: break-word` to `:where(.btn)` in `src/styles/global.css` so wrapped two-line and 200%-zoomed buttons keep top and bottom border clearance (`edge-at-rest`) and stay within narrow viewports (`large-text-offscreen`). Adds a high-contrast dual halo on `.skip-link:focus-visible` for dark headers, auto-localizes `SiteShell.astro` default `skipLinkLabel` from `lang` (`fr`, `de`, `it`, `es`, `nl`, `pt`, `en`), forwards `criticalFonts` and `skipLinkLabel` through both `Base.astro` layouts, avoids double-appending site titles in static `resolveStaticMetadata` when `title` already includes `site.title`, gates `ConsentBanner.astro` rendering on configured consent-requiring analytics (or `alwaysRender`), and explains dark-to-light `--color-action` inheritance in `scripts/design-system.mjs` `contrastHint`.

Switches programmatic measurement and capture scroll jumps across `scripts/capture-routes.mjs`, `scripts/capture-sections.mjs`, `scripts/audit-ui.mjs`, `scripts/audit-composition.mjs`, `scripts/check-quality.mjs`, `scripts/design-look.mjs`, and `scripts/record-motion.mjs` to `{ behavior: 'instant' }` so `html { scroll-behavior: smooth }` never leaves sticky headers mid-page during `fullPage: true` captures or mid-scroll bounding-box reads.

## For sites

Run `npm run sync:baseline` (static) or merge the synced `src/components/`, `src/layouts/`, `src/styles/global.css`, `scripts/`, and `.agents/skills/` updates (EmDash). Sites that overrode `.card`, `.callout`, `.steps`, `.index-list`, `.cluster`, or `.sidebar` in `@layer components` can remove specificity bumps or `!important` workarounds.
