---
bump: patch
platforms: [emdash]
areas: [docs, skills]
adoption: manual
visible: no
database: no
---

# Media caching guidance matches the one-hour edge copy

Four places still told sites to serve `/_image` and `/_emdash/api/media/file/*` with `Cache-Control: public, max-age=31536000, immutable`. Two were in the docs (`docs/image-delivery.md` and `docs/site-working-rules.md`) and two in the skills (`emdash-site-setup` and the new-site launch checklist). A paragraph in `docs/edge-cache-lifecycle.md` said the same. That stopped being true in standards 0.9.0. Replace original keeps the URL, so visitors keep EmDash's `max-age=0, must-revalidate`, and on Workers `src/lib/media-edge-cache.mjs` keeps the edge copy for one hour. The guidance now says so. Code is unchanged.

## For sites

Nothing to copy. If a site's own notes or agent instructions repeat the year-long `immutable` header, correct them. A site that still sends that header takes `src/middleware.ts` and `src/lib/cloudflare-cache-provider.mjs` as described in the 0.9.0 release notes.
