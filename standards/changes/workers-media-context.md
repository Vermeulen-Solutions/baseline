---
bump: patch
platforms: [emdash]
areas: [delivery, tooling, docs]
adoption: copy
visible: no
database: no
files: [src/lib/media-edge-cache.mjs, src/middleware.ts, scripts/workers-rules.mjs, scripts/audit-site.mjs, scripts/fleet-status.mjs]
---

# Images answer again on Workers, and old year-long edge copies are never served

Two faults in the media edge cache that standards 0.9.0 introduced, found while a Workers site took 0.11.0:

- **Every image answered 500 on Cloudflare Workers.** The middleware read `context.locals.runtime.ctx` for `waitUntil`; `@astrojs/cloudflare` on Astro 6 and later turns that into a getter that throws. It now reads `context.locals.cfContext`. Baseline's own root runs on Node, where `locals.runtime` does not exist, so no test reached it.
- **Copies stored by the older code stayed for a year.** Up to 0.8.0 the middleware and provider stored media at the edge under the bare URL with a one-year lifetime; the 0.9.0 code read them back without any `Cache-Control`, so a replaced image could stay old for the rest of that year despite the note's "within the hour". Copies are now stored under a marked key (`mediaEdgeKey`, the URL with `__edge=media-1`), so the old entries are never read and expire on their own.

A new Workers rule keeps it from coming back: `audit:site` reports `workers:runtime-locals` (fail) and `fleet:status` lists the files when site code under `src` reads `locals.runtime.ctx`, `.env`, `.cf` or `.caches`.

Proved on a Workers site's local runtime with its old edge cache in place: the first image request went to the origin with `public, max-age=0, must-revalidate`, the second was an edge `HIT` with the same header, and every image answered 200.

## For sites

Workers sites that took the 0.9.0 media change (or a later release that includes it): copy `src/lib/media-edge-cache.mjs` (`site:files` replaces it when the site never edited it), and in `src/middleware.ts` replace `(context.locals as any)?.runtime?.ctx` with `(context.locals as any)?.cfContext`. No cache purge is needed. After the deploy, request one image twice and confirm `Cache-Control: public, max-age=0, must-revalidate` both times and `X-Astro-Cache: HIT` the second time. Node sites: nothing changes.
