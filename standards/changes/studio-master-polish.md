---
bump: patch
platforms: [emdash, static]
areas: [tooling, components, skills]
adoption: sync
visible: no
database: no
---

# Studio Shell master polish: dark scrollbars, live activity ticker, Taste Compass contrast & hierarchy, Round curtain alignment, cross-feature isolation, and CLI hardening

Polishes Studio Shell (`npm run design:review`), focal component props, and the maintainer `baseline-review-loop` evaluation harness across six areas:

1. **Canvas visual craft & live activity feedback:** styles sleek dark thin scrollbars across Studio Shell, adds a live `m:ss` elapsed timer beside `Agent working` / `Sent · waiting for agent`, a subtle indeterminate activity bar, pulsing indicators on active `Working` note cards, a `design:review -- progress "<step>"` CLI + SSE activity ticker streaming into `#send-status`, and an honest heartbeat hint when quiet for more than 60 seconds.
2. **Taste Compass design quality:** computes and emits WCAG-passing `--color-link >= 4.5:1` on dark and light grounds, preserves `.btn--secondary` and `.btn--ghost` hierarchy separate from solid primary CTAs, stops replacing editorial serif display faces with heavy `800`-weight system sans bricks, auto-collapses the `Tune` drawer when Taste Compass opens, syncs `Tune` swatches immediately after `Promote direction`, and aligns the `compass` CLI guide with valid `check:art-direction` lane names and `Base.astro` default `surface` switching.
3. **Round Time Machine curtain alignment & chrome:** drives `#round-top` via `clip-path: inset(0 calc(100% - var(--wipe, 50%)) 0 0)` at full curtain width identical to `#round-frame-after`, and moves the `Round N` and `Current` badges to the bottom corners clear of the site header brand and controls.
4. **Cross-feature leak, isolation, and interaction fixes:** tears down `#remix-compare-grid` iframes on `Keep` and `Exit 3-up` (`0` leaked iframes), scopes variant `Keep` / `Iterate` decisions via `comment.sentAt` + `store.lastVariantRequestAt` so unrelated `Draft` notes stay `Draft`, fixes Focal Inspector clicks behind `.clickable-parent::after` stretched card links, auto-scrolls `#focal-card` into view inside `Tune`, adds optional `focus` to `ResponsiveImage.astro` and `imageFocus` to `Card.astro`, adds SSE refresh + loading shimmer for async Settled DNA thumbnails (`st-*.png`) while preserving active live Compass mood during `st-*.png` and motion filmstrip captures, prevents `1024px` Motion Scrubber marker clipping, eliminates `ResizeObserver loop` console errors via rAF-coalesced observers, parses `motionTier` cleanly to its keyword, and keeps the Remix outline aligned while scrolling.
5. **Mojibake & CLI handoff hardening:** rejects UTF-8 replacement characters (`U+FFFD`) loudly in `variant-publish`, fixes `parseArgs` so `apply-token --var --color-page` and `--var=--color-page` parse CSS custom property names cleanly, and emits `source-capture` with clear store/repo-relative path guidance on `carry` notes whenever the settled source has a capture.
6. **Upgraded `baseline-review-loop` skill:** updates fixture sync instructions to copy `scripts/design-layout.mjs` and `scripts/lib/` recursively (including `scripts/lib/layout-grammars/`), and bakes the Studio UX & Ergonomics Rubric, Cross-Feature Real Designer Journey, Shell Chrome Screenshots, Agent Handoff Clarity Audit, and Footprint Telemetry into Phase A.

## For sites

Sync the updated `scripts/design-review.mjs`, `scripts/lib/review-*`, `src/components/Card.astro`, `src/components/ResponsiveImage.astro`, `src/lib/responsive-image.ts`, and `.agents/skills/site-art-direction/references/design-iteration.md` files with `npm run sync:baseline` (or on the next standards update). New `focus` / `imageFocus` props are optional; existing markup and database schemas remain unchanged.
