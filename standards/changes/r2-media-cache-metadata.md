---
bump: patch
platforms: [emdash]
areas: [tooling, docs]
adoption: copy
visible: no
database: no
files: [scripts/sync-r2-media.mjs]
---

# R2 media sync stores a revalidating Cache-Control

`npm run media:sync-r2` stored every object with `Cache-Control: public, max-age=31536000, immutable`, the claim the media caching guidance dropped in the previous change. It now stores `public, max-age=0, must-revalidate` (`R2_MEDIA_CACHE_CONTROL`), the value EmDash itself writes when an editor replaces an original, because Replace original keeps the storage key and the URL.

EmDash's media route sends its own header whatever the object carries, so this matters only for a site that serves its bucket directly through an r2.dev URL or a custom domain. None of the sites checked for this change does: their buckets have no public URL and no custom domain, and media go through `/_emdash/api/media/file/`.

## For sites

Copy `scripts/sync-r2-media.mjs` if the site has it. Objects already uploaded with the old header need nothing while media go through EmDash. A later sync reports such an object as conflicting metadata instead of rewriting it; leave it, or replace it by hand if the bucket is ever served directly.
