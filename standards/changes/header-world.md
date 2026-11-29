---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills, docs]
adoption: sync
visible: no
database: no
---

# The composition audit checks that a world header is built

The record's `Header: world` line was enforced only as a line: nothing checked that the built header was more than the starter's bar. `audit:composition` now reads the site header on each audited route and reports `header-world` (a floor finding, once per run) when the record says `Header: world` and no route's header carries anything of its own: a surface (a texture or pattern), a drawn object of 32px or more outside the logo link, depth (turned or masked), or a fact (a `time` element, an hour, a date range). The art-direction skill, world-building, the rubric and the command index name it.

Also: the bento grid's breakpoints in `astro-primitives.md` now match the CSS (one column below `48rem`, twelve from there), and the root's generated `emdash-env.d.ts` gains the `caption` field EmDash 1.6 adds to media.

## For sites

Nothing for a site whose record has no `Header: world` line. A site with one runs `audit:composition` on its served pages after the next reviewed update; if it reports `header-world`, build the header like the thing the record names, or correct the line.
