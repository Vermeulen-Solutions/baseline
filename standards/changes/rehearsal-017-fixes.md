---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills, styles, components, docs]
adoption: manual
visible: no
database: no
---

# Improve design:review UX, retire external canvas skills and fix rehearsal gaps

Updates `npm run design:review` so `wait` wakes strictly on **Send**, adds an **Approve / Settled** direction verdict, pins the `Replay` and `Full | 1440 | 768 | 390` viewport bar at the top right, shows an unsent-changes badge on **Send**, and warns on invalid `#review-tuner` manifests. Retires the four external design canvas skills and onboarding docs (`opendesign-site-design`, `openpencil-site-design`, `penpot-site-design`, `brilliant-site-design`, plus `design:canvas-kit`, `design:comments`, and `design:canvas-check`) in favor of browser-native `npm run design:review`, records those retired paths in `scripts/retired-paths.mjs`, and adds pre-review spacing, alignment, and empty-space guardrails in `site-art-direction`.

Fixes layout, media, i18n, and CLI bugs uncovered during end-to-end verification: restores horizontal gutters on `.container-shell` and `.content-grid` when sections use full-bleed `data-ground` or `data-surface` wrappers (`src/styles/global.css`), allows safe `<4KB` inline SVG `data:image/svg+xml` URIs in `ResponsiveImage` helpers, decouples `PostListItem.astro` from static `emdash-env` types, avoids WAL sidecar creation during read-only `check:i18n-facts` inspection and prints slugs in `--parity` output, increases the Windows `doctor` Git status timeout cap, treats loopback IPv4/IPv6 preview hosts properly in `audit:html` without breaking external-snapshot checks, adds `--dimensions` to `migration:verify`, accepts backticked CSS attribute selectors and zero-photo greenfield worlds with `audit/world/` references in `check:art-direction`, preserves CRLF line endings and validates `[data-ground]` action contrast pairs in `design:tokens`, skips Tailwind `-*` reset tokens in `token-coverage.test.mjs`, adds a `verify:site` downstream script for EmDash sites, and detects client checkouts cleanly in `check:pr`.

## For sites

Run your Baseline update workflow and delete any locally kept retired canvas skills, onboarding docs, `canvas-kit.mjs`, `opendesign-comments.mjs`, or `canvas-board-check.mjs` scripts listed by `npm run doctor`. Update existing `src/styles/global.css`, `src/lib/responsive-image.ts`, `src/components/PostListItem.astro`, and updated CLI helpers (`scripts/design-review.mjs`, `scripts/lib/review-overlay.js`, `scripts/check-i18n-facts.mjs`, `scripts/doctor.mjs`, `scripts/audit-html-integrity.mjs`, `scripts/check-art-direction.mjs`, `scripts/design-system.mjs`, `scripts/check-merge-readiness.mjs`, `scripts/migration-verify.mjs`) as needed, and use `npm run design:review` for all browser concept and live Astro review passes.
