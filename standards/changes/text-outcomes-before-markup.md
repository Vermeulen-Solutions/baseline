---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling]
adoption: copy
visible: no
database: no
files: [scripts/check-art-direction.mjs, tests/reference-research.test.mjs]
---

# What a text does when it is longer is decided before its markup

Stage 5 of the new-site workflow now has the agent choose, before a representative page's markup is written, what each text that comes from a content field, a data file or a translation does when it is longer than the sample: it wraps, it is cut to a set number of lines with the full text on the item's own page, or it moves behind a disclosure. Prices, dates, counts, statuses, telephone numbers, action labels and error messages are always shown whole. Until now these faults were only found after the build, by `audit:composition` (`text-cut`, `text-squeezed`, `text-covered`) and by `audit:ui` for enlarged text.

The choices are written as rows of a table, `### Texts that can be longer`, in `audit/references/references.md`, and `check:art-direction -- --require-comparison` reads it at the Stage 5 gate: every representative page has rows, each with one of the three outcomes. A first trial showed why: the agent read the rule, wrote nothing down and passed every gate. The pinned-scene recipe gains a rule that a step's words share the stage's grid cell and are not placed with offsets; the trial's scene captions were, and stood 38px wide at doubled text size. The Express track, the blueprint a start session writes, and the audit's list of usual causes each point to the rule. The Art Direction Record schema in `site-art-direction` now lists all seven lanes that `check:art-direction` accepts; it listed four.

The table and its check have not yet been tried in a trial build; the trial ran on the wording before them.

## For sites

Take the skills by the normal sync and copy the two files. A finished site does nothing more: the plain `check:art-direction` in `verify` does not ask for the table. The table is asked for the next time the Stage 5 gate is run with `--require-comparison`, on a new build or a redesign; add each representative page's rows then, as Stage 5 in `new-site-workflow/references/build-verify-launch.md` sets out.
