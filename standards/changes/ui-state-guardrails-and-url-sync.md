---
bump: minor
platforms: [emdash, static]
areas: [tooling, components]
adoption: manual
visible: no
database: no
---

# Add `font-weight-state-shift` CSS guardrail, opt-in URL sync for tabs/filters, and tighter UI craft defaults

`scripts/css-contracts.mjs` now reports `font-weight-state-shift` as an advisory guardrail whenever a `:hover`, `:focus`, `[aria-current]`, `[aria-selected="true"]`, `[aria-pressed="true"]`, or active-state selector changes `font-weight` (excluding width-reserving `::before`/`::after` pseudo-elements). `Tabs.astro` / `src/lib/tabs.ts` (`urlParam` / `data-url-param`) and `SiteShell.astro` (`[data-filter-root][data-filter-param]`) now support opt-in URL query-param synchronization via `history.replaceState` plus `popstate` and BFCache restoration so filtered views and tab selections are shareable and survive refresh without altering existing sites that omit the attribute. `.agents/skills/new-site-workflow/references/copy-voice.md` and `.agents/skills/astro-site-design/references/refinement-passes.md` also add concise rules against redundant form input sublabels, repeated facts across adjacent bands, default-state badge clutter, nested modals, and hover-only row affordances.

## For sites

Existing sites keep working unchanged because URL sync is opt-in and `font-weight-state-shift` is advisory. Adopt updated `scripts/css-contracts.mjs`, `src/components/Tabs.astro`, `src/lib/tabs.ts`, `src/layouts/SiteShell.astro`, and skills via `sync:baseline` or `site:files`, then add `urlParam` on `<Tabs>` or `data-filter-param` on `[data-filter-root]` where shareable tab/filter URLs are wanted.
