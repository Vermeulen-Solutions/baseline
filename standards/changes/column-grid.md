---
bump: minor
platforms: [emdash, static]
areas: [styles, components, skills, docs]
adoption: manual
visible: no
database: no
---

# A column grid for placing unequal pieces on shared lines

`.column-grid` is a fixed page grid of 4, 8 and 12 columns (from `--breakpoint-sm` and `--breakpoint-md`). Its children span the full width until placed with `--column`, `--column-sm` and `--column-md` line numbers, each wider step falling back to the narrower one, so a label can keep the first columns while its text starts further in and the next section's text starts on the same line. `Grid` and `.grid-auto` size equal items from their content; they had no way to do this. The placements are registered with `inherits: false`, so a nested grid's items start full width, and `.column-subgrid` carries the lines to a figure's caption or a card's parts. The styleguide's composition specimen shows it at all three widths.

## For sites

Nothing changes on existing pages: the classes are new. To use it, merge the `@property` lines after `@theme`, the `.column-grid` block after `.grid-auto--wide`, and `.column-grid` in the two spacing-policy gap selectors into the site's `global.css`, then place a section's pieces as `docs/native-composition.md` (Column grid) shows and check it at 375, 700 and 1280px.
