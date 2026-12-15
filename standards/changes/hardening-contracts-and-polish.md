---
bump: minor
platforms: [emdash, static]
areas: [tooling, components, styles, delivery, docs]
adoption: copy
files: [src/components/PartnersPanel.astro, src/components/PhotoGallery.astro, src/lib/partner.ts, src/lib/publication-feed.ts, src/lib/responsive-image.ts, src/lib/search.ts, src/middleware.ts, src/plugins/editor-ui/styles.css, src/plugins/editorial-order/admin.tsx, src/plugins/editorial-order/styles.css, scripts/audit-html-integrity.mjs, scripts/check-live.mjs, scripts/css-contracts.mjs, scripts/html-tags.mjs, scripts/init-profile.mjs, scripts/inspect-project.mjs, scripts/leak-check.mjs, scripts/prepare-images.mjs]
visible: no
database: no
---

# Release hardening, anti-drift contracts, and component/admin UX polish

Tightens supply-chain, release, and build checks with SHA-pinned GitHub Actions workflows, untracked-file release guards, built-output leak scanning, PID-verified image lock recovery, built-CSS undefined custom-property detection, quiet-container HTML scanning, live link crawling, and project freshness verification. Adds small-logo responsive image widths, feed pagination/ETag helpers, private preview response headers, keyboard and chunk-failure recovery in search and gallery primitives, container-query responsiveness and an active-only dirty-leave guard in admin plugins, plus a manifest-verified kept-site corpus and pre-decode layout shift coverage.

## For sites

- Run `npm run site:files -- --site <path>` to adopt updated shared modules (`src/components/PhotoGallery.astro`, `src/lib/search.ts`, `src/lib/responsive-image.ts`, `src/lib/publication-feed.ts`), scripts, and `src/plugins/` templates; review local edits under `.baseline/incoming/`.
- Merge `src/middleware.ts` changes if customizing request policy so `_preview` requests receive `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, and `Cache-Control: private, no-store`.
- Run `npm run baseline:index -- --check` after inspection updates and pass `--links` to `npm run check:live` when validating deployed links and fragment anchors.
