---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# Site quality, SEO, privacy, media and inspection upgrades

`check:quality`, `copy-tells`, `check:live`, `audit:ui`, `audit:html`, `migration:check-editorial`, `fleet:status`, `audit:cms-roundtrip`, `check:i18n-facts` and `baseline:inspect` gain SERP pixel-width and title-suffix checks, preview-canonical and runtime-glitch scans, empty-control detection, opt-in `--only pre-consent` privacy checks, live internal link-graph and `/robots.txt` audits, post-deploy `--expect-text`/`--expect-header` guards, `editorial-absolute-link` detection, `--parity` translation staleness, `--tree` bounded inspection, `@head:*` SEO roundtrip targets and explicit `notChecked` coverage lists, alongside `scripts/annotate-shot.mjs` for measured screenshot callout badges and matching skill/doc rules.

## For sites

Update the shipped check scripts (`check-quality.mjs`, `copy-tells.mjs`, `audit-ui.mjs`, `audit-html-integrity.mjs`, `inspect-project.mjs`) and add `scripts/annotate-shot.mjs` when adopting the release; existing routes and builds stay unchanged until the new checks or `--only pre-consent` flag are run.
