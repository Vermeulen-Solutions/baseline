# Source platforms and provider files

Use these playbooks to identify what counts as source of truth, what a platform export omits, and how to classify hosting or provider files.

## Webflow

- The strongest source-backed path is a code export paired with CMS CSV exports.
- Code exports include static HTML, CSS, JS and uploaded assets. Interactions live as literal data inside the exported site script: IX3 on current sites and IX2 on older ones (`motion-extraction.md`). Rebuild them from those extracted values in code the target owns rather than loading the exported runtime script.
- CMS data, ecommerce, member accounts, site search, form backends, password protection and dynamic filters are omitted from code exports.
- Treat CMS CSV exports as authoritative for entries, and exported CMS template pages as layout and structure evidence. Preserve slugs, names, rich text, media, dates, categories, authors, metadata and locales when present.
- Rich text fields can hold columns, callouts, `<details>` disclosures and tables of contents that simple Portable Text or Markdown blocks do not represent directly. Model them as explicit components or blocks, or list each one as unresolved; do not drop them during HTML conversion.

## Framer

- Standard hosted Framer sites do not offer a full source code export; CMS CSV exports are the main source-backed input.
- Capture the public site for layout, copy, metadata and behavior (`url-capture.md`). Framer HTML often emits one DOM copy of each section per breakpoint; model those copies as a single responsive section, and extract breakpoint-specific copy into optional fields.
- Rebuild every animation and interaction in target-owned code using the literal values extracted by `npm run migration:extract-motion` (`motion-extraction.md`). Do not ship Framer's runtime scripts, stylesheets, fonts or CDN media (`forbidden-host` in `rendered-guardrails.md`).
- Relative links in Framer pages vary by path depth (`./x` on `/`, `../x` on `/work/item`); resolve every link against its document URL before building the link inventory.

## Squarespace

- Exports typically produce a WordPress-format XML file for pages and posts and a CSV file for products.
- Custom template behavior, forms, search, commerce flows and many media files do not export cleanly.
- Treat the XML as the content source of truth for pages/posts and product CSVs as source data for product collections or data files. Reconcile manually downloaded assets against source URLs by filename and dimensions before upload or asset import.

## Wix

- Expect CSV exports for CMS collections, blog posts and products. Image URLs in CSVs often point to remote CDN files that are not bundled locally.
- App logic, dynamic pages, search, forms, ecommerce, authentication and member areas require explicit replacement plans or unresolved items.
- Large collections can arrive across multiple CSV files; preserve stable source IDs so relational references rebuild cleanly.

## Carrd and static exports

- Usually HTML, CSS and local media only; there is no CMS unless the owner supplies separate data files.
- Map static pages directly to Astro routes and `src/assets/` media. Move repeated sections into CMS collections or Content Collections only when the owner manages recurring entries (`emdash-content-modeling`).

## Hosted AI builders and custom sites

- When a source repository exists, use it directly as a source-backed migration (`api-and-source-intake.md`) rather than scraping rendered pages first.
- When only a URL exists, check whether the server sends full HTML or an empty client root (`#root` / `#app`) that requires hydrated browser capture (`url-capture.md`).
- Search repositories for structured content before assuming hardcoded prose: CSV, JSON, YAML, Markdown/MDX, frontmatter, CMS SDK calls, route loaders and API fixtures.

## Provider-specific hosting files

Provider configuration files (`_redirects`, `_headers`, `vercel.json`, `netlify.toml`, `wrangler.jsonc`, Worker scripts, edge middleware, platform redirect rules) are evidence, not disposable scaffolding. Inventory every rule inside them and record one of four dispositions in the migration plan:

1. **`preserved`**: carried into the target's routing or headers configuration (`astro.config.mjs` for code-owned redirects, EmDash Redirects for CMS-owned paths, `src/middleware.ts` for headers and rewrites) and verified with a request.
2. **`replaced`**: an equivalent mechanism delivers the same visitor-observable behavior, verified with a request.
3. **`safely-unnecessary-implementation-detail`**: provider-internal cache storage, purge endpoints or revalidation hooks with no external caller and no accepted freshness contract depending on them. Do not copy provider cache machinery solely to imitate the old runtime.
4. **`unresolved`**: visitor-observable behavior that cannot yet be reproduced on the target host, recorded with visitor impact and an owner action.

Redirects, security headers, 404 responses, Markdown negotiation, feeds, sitemaps, `llms.txt`, social metadata and form endpoints are public behavior: preserve or replace them and verify the response. Keep a provider file as evidence until every rule inside it has a verified disposition; delete it only after redundancy is proven or the owner accepts the loss.
