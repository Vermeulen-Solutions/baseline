---
bump: minor
platforms: [emdash, static]
areas: [styles, skills, docs]
adoption: manual
visible: yes
database: no
---

# Eventual plugin blocks take the site's action colour, focus colour and radii

`global.css` now maps Baseline's `--color-action`, `--color-on-action`, `--color-focus` and `--radius-*` onto the documented style hooks of the Eventual event plugins (`--eventual-*` for Core and Registrations, `--eventual-list-*` for the compact list, `--et-*` for Tickets). Before, their blocks showed the plugins' own blue and corner radii on every site. The mapping sits on the root and uses `light-dark()`, so a block in a `data-surface="dark"` section takes the dark link colour, as Baseline's own links do. Neutrals stay with the plugins, which already follow the text colour or `color-scheme`. Without the plugins the properties are inert.

## For sites

Sites without Eventual: nothing to check; merge the block into `global.css` with the rest of the update, or leave it out.

Sites with Eventual: merge the `:where(:root)` block after the `html[data-surface="light"]` rule in the base layer of `global.css`, then open one events page and one registration or ticket form on a light and on a dark section. The plugin's action colour, focus ring and corners change to the site's. A site that already set `--eventual-*` or `--et-*` values on `:root` in unlayered CSS keeps them, because unlayered CSS wins; values set on a wrapper element also keep working.
