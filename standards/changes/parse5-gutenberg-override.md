---
bump: patch
platforms: [emdash]
areas: [dependencies]
adoption: manual
visible: no
database: no
---

# Scope transitive parse5 override to 8.1.1 for EmDash WordPress importer

`@emdash-cms/gutenberg-to-portable-text@1.8.0` declares `parse5@^7.2.1`, pulling a nested `parse5@7.3.0` affected by `GHSA-wp8c-jm64-5g84` (High: denial of service through incorrect low-surrogate pairing). Because `@emdash-cms/gutenberg-to-portable-text` is ESM-only and only imports `parseFragment` and `serialize`, adding `"overrides": { "@emdash-cms/gutenberg-to-portable-text": { "parse5": "$parse5" } }` deduplicates it onto Baseline's top-level patched `parse5@8.1.1` (verified with `npm run rehearse:importer`).

The remaining transitive `npm audit` items (`domutils` `<=4.0.2` via `htmlparser2`/`css-select` and `css-what` `<=8.0.0` via `svgo`/`css-select`) are intentionally not overridden: `domutils@4` and `css-what@8` dropped CommonJS and break `css-select@6.0.0` (`TypeError: adapter.isTag is not a function`) and `htmlparser2@8.0.2` CJS `__importStar` calls. Neither reaches visitor traffic (`svgo` runs at build time only, and `emdash@1.8.0` only imports `htmlparser2`'s streaming `Parser`). Remove this override once EmDash updates `@emdash-cms/gutenberg-to-portable-text` to `parse5@^8.1.1`.

## For sites

EmDash sites that want to clear `GHSA-wp8c-jm64-5g84` before the next EmDash release can add `"overrides": { "@emdash-cms/gutenberg-to-portable-text": { "parse5": "8.1.1" } }` (or `"$parse5"` if `parse5@8.1.1` is declared) in `package.json` and refresh the lockfile (or `pnpm.overrides` for pnpm sites). Static profiles do not install `@emdash-cms/gutenberg-to-portable-text` and already resolve `parse5@8.1.1` directly.
