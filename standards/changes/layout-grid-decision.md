---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills, docs]
adoption: sync
visible: no
database: no
---

# The Art Direction Record decides the layout grid, and the composition audit checks it was built

The column grid reached the starter without anything that asked for it, so sites would go on stacking every section at full width. The record now has a **Layout Grid** line: `columns` with the 12-column lines where pieces start (labels in 1–3, text from line 4), or `intrinsic` with the reason (most pages are repeated records or one reading column). Each aesthetic lane names its default, `site-art-direction` has a "Record the layout grid" step, world-building places each section's pieces at the recorded lines, and the prompt library and both AGENTS files list it.

`check:art-direction -- --require-references` (a new direction) fails until the line is there, and a `columns` line must name a column number; a line that is present is always checked, and older records without it stay valid. `audit:composition` gains a floor finding, `layout-grid`: on a `columns` record, no audited route places a piece on a page grid (eight or more column tracks, at least half the screen wide, a child starting after the first track, children of unequal widths).

## For sites

Nothing for a site whose record has no Layout Grid line: the check and the audit leave it alone. The skill sync brings the new step and lane defaults. The two scripts (`scripts/check-art-direction.mjs`, `scripts/audit-composition.mjs`) and the AGENTS.md sentence come with the next reviewed update. A site that starts a new direction, or wants the decision now, adds the line to its record; on `columns` it also needs the `.column-grid` CSS from the column grid change.
