---
bump: patch
platforms: [emdash, static]
areas: [components, skills, tooling]
adoption: sync
visible: no
database: no
---

# Fix Tabs specificity, craft CSS/WebP output, code:map CLI paths, and mobile composition probes

Converts `src/components/Tabs.astro` default styles from Astro-scoped rules to global zero-specificity `:where(...)` selectors inside `@layer components` (matching `Disclosure.astro`) with token-bound transitions gated under `prefers-reduced-motion: no-preference`. Previously, Astro's `[data-astro-cid-*]` attribute gave `.tabs__tab[aria-selected="true"]` higher specificity than site overrides in `@layer components`, leaving active tabs boxed on restyled sites.

Fixes `scripts/design-craft.mjs` and `scripts/lib/craft/gradient-engine.mjs` so `surface.css` references `./wide.webp` and `./phone.webp` when WebP output is produced (and `./wide.png` and `./phone.png` with `--format png`), instead of hardcoding `.png` URLs. Fixes `scripts/lib/craft/ink-source.mjs` so `:focus-visible` is no longer gated behind `@media (hover: hover)` and uses `var(--duration-slower, 380ms)` instead of a hardcoded duration. Extends `scripts/lib/craft/picture-lab.mjs` Playwright resolution to check both `process.cwd()` and `import.meta.url`.

Fixes `scripts/code-map.mjs` to accept optional positional directory arguments after `--summary` (matching its CLI usage) and normalizes Windows backslash paths before `path.posix.normalize()`.

Extends `scripts/audit-composition.mjs` and `scripts/lib/composition-rules.mjs` so `hero-fold-cut` also checks `390x844` phone and `1366x768` laptop viewports (including hero stat and list blocks sliced across the bottom fold), and enables horizontal spatial contrast pockets on single-line body text (`line.h >= 10`) in `groundsBehind()` so bright-photo pockets behind body copy trigger `text-unreadable`.

Updates `.agents/skills/new-site-workflow/references/express-track.md`, `.agents/skills/astro-site-design/references/refinement-passes.md`, and `.agents/skills/site-art-direction/references/distinctive-direction.md` to hold anti-template discipline on secondary routes, keep one brand wordmark voice, include direct per-item actions on priced non-checkout lists, avoid footer self-links, verify mobile photo-crop contrast and fold clearance, match mobile menu chrome to hairline headers, and keep `data-pause` reserved for the signature peak.

## For sites

Run `npm run sync:baseline` (static) or `npm run sync:site-skills -- --stage` (EmDash) to receive the updated `Tabs.astro`, craft helpers, composition audit probes, and workflow references. Sites with custom `.tabs` overrides in `@layer components` can remove any `!important` or specificity workarounds once updated.
