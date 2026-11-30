---
bump: patch
platforms: [emdash]
areas: [docs]
adoption: none
visible: no
database: no
---

# The EmDash 1.6 guide explains media usage repairs that fail

EmDash 1.6's media usage repair fails for collections with untyped `json` fields (`CONTENT_USAGE_REPAIR_ERROR`), as an events plugin's collections have; an `--all` run can also fail without detail where per-collection runs complete. `docs/emdash-1.6-upgrade.md` now says to run it per collection, which collections to record, and what editors should know.

## For sites

Sites on EmDash 1.6 whose repair reported `partial` or failed: rerun it per collection, and if a collection with `json` fields fails, tell editors that "Used in" leaves out media used only there, so an image the admin shows unused may still be in use.
