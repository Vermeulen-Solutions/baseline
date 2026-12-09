---
bump: patch
platforms: [emdash, static]
areas: [skills]
adoption: sync
visible: no
database: no
---

# What a text does when it is longer is decided before its markup

Stage 5 of the new-site workflow now has the agent choose, for each text that comes from a content field, a data file or a translation, what happens when the text is longer than the sample: it wraps, it is cut to a set number of lines with the full text on the item's own page, or it moves behind a disclosure. Prices, dates, counts, statuses, telephone numbers, action labels and error messages are always shown whole. Until now these faults were only found after the build, as `text-cut`, `text-squeezed` and `text-covered` in `audit:composition`. The Express track, the blueprint a start session writes, and the audit's list of usual causes each point to the rule. The Art Direction Record schema in `site-art-direction` now lists all seven lanes that `check:art-direction` accepts; it listed four.

The rule has not yet been tried in a trial build.

## For sites

Nothing beyond the normal skill sync. The rule applies when pages are next built or reworked; existing pages are not affected.
