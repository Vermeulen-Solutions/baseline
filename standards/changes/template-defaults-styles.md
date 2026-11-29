---
bump: minor
platforms: [emdash, static]
areas: [styles, components]
adoption: manual
visible: yes
database: no
---

# Styles for grounds, rhythm and the world's motion; card zoom off by default

- **Named grounds:** `[data-ground="<name>"]` with a site's declared `--ground-bg`, `--ground-text` and `--ground-scheme` (muted, link, focus and border optional) remaps every colour token and `color-scheme`, so a world's materials replace a single dark band. The values are registered `inherits: false`. `design:tokens` checks each declared ground's contrast; `check:css` reports a `data-ground` used in markup without a declaration.
- **Pauses and tight joins:** `data-pause` gives a section a three-step gap before it and `data-join="tight"` half a step, under either spacing policy and with or without shared joins.
- **The world's motion:** `[data-reveal]` takes `--reveal-name` (a `@keyframes` name; `baseline-reveal` until set), and `--ease-world` (the smooth curve until set) drives the entrance's fallback transition and the card zoom. `--ease-world` is declared in its own `:where(:root)` rule, so the `:root` token contract is unchanged.
- **Card zoom off:** `Card`'s `--card-media-hover-scale` defaults to `1` (no zoom) instead of `1.03`.

## For sites

Merge the new blocks of `global.css` by hand: the `@property --ground-*` lines after `@theme`, the `[data-ground]` rule and the extended derived-token selector in the base layer, the pause and tight-join rules after the section-join rules, and the reveal changes (`--ease-world`, `--reveal-name`). Copy `src/components/Card.astro` or change its default yourself.

Visible change: clickable cards no longer zoom their picture on hover. A site that wants the zoom sets `--card-media-hover-scale: 1.03` on its cards; check one card list at 1440px with a mouse. Nothing else changes until a page uses the new attributes.
