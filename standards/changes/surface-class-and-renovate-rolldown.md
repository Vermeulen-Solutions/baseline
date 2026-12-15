---
bump: patch
platforms: [emdash, static]
areas: [components, tooling, docs]
adoption: manual
visible: no
database: no
---

# Mirror dark/light root classes and hold rolldown in Renovate

Updates `src/layouts/SiteShell.astro` and `src/lib/theme.ts` to keep `.dark`/`.light` classes on `<html>` synchronized with `data-surface` (required by EmDash 1.8 `:where(:root.dark)` responsive image selectors and useful for static dark-mode selectors), holds `"rolldown"` in `.github/renovate/site.json5`, and aligns `docs/cloudflare-cli.md` and `emdash-site-setup` wording (`@astrojs/cloudflare` 15 stable while Baseline stays on 14 + Wrangler for now).

## For sites

- Mirror the `.dark`/`.light` `classList` sync in `src/layouts/SiteShell.astro` and `src/lib/theme.ts` when upgrading EmDash or adopting shared theme utilities.
- Copy `.github/renovate/site.json5` if reusing Baseline's Renovate preset so `rolldown` stays held until Astro/Vite bump intentionally.
- Run `npm run sync:site-skills` to refresh `emdash-site-setup`.
