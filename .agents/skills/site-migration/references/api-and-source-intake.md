# API, headless CMS and source-repository intake

Use this intake protocol when migrating from a source repository, Markdown/MDX folder or headless CMS (such as Strapi, Contentful, Sanity or a custom GraphQL/REST backend).

## 1. Trace consumers before designing schemas

Trace the active source client, endpoint or query declarations, TypeScript interfaces and every rendering route or component before writing Content Collections or EmDash schemas:

- Browser network traffic is fallback evidence only: SSR loaders and build-time queries do not appear in browser network logs.
- Map every item from `sourceFile` and `sourceKey` to its target collection/field and consuming Astro route. Data found without a consumer, or a schema built without planned entries, is an incomplete handoff.
- When moving local Markdown/MDX into EmDash, split editable prose around executable MDX/component imports so interactive components stay in their original render order; do not strip executable components or append an extra "Page content" block.
- When replacing local static content with EmDash queries, preserve the delivery mode (`new-site-workflow/references/build-verify-launch.md`, "Content-delivery transport parity"): keep build-time/SSR reads on the server and use direct slug/entry lookups on detail routes rather than fetching and filtering full collections.

## 2. Retrieval waterfall and safety bounds

Retrieve API-backed content in this exact order of authority:

1. **Authoritative backend source schemas** when the backend repository is present.
2. **Public OpenAPI / schema metadata** (`/swagger.json`, `/openapi.json`, schema endpoints).
3. **GraphQL introspection** when a GraphQL endpoint is exposed.
4. **Paginated, field-selected REST endpoints** for only the active routes and types the site consumes.

Enforce four read-only safety invariants on every retrieval script or request:

- **No credentials in URLs or logs:** pass scoped tokens via request headers from environment variables only. Refuse URLs containing `user:pass@` or credential query parameters (`token`, `api_key`, `key`, `secret`), and never print or persist secret values into plans or artifacts.
- **Root confinement:** any local schema or export reader resolves paths strictly inside the declared source root (`path.resolve` containment check) and refuses symlink traversal or `..` escapes.
- **Monotonic pagination and bounds:** check page counts and advancing cursors/page numbers with a hard page ceiling so an empty or looping API cannot spin forever; record partial failures with the failed endpoint and page number rather than silently truncating.
- **Bounded read-only extractors:** when repeated frontmatter, JSON/YAML exports or paginated REST calls are faster with a small temporary script, write a read-only script inside `.baseline/backups/` (outside tracked source) that preserves source identities, spot-check its output counts against the source, and remove it once payloads are saved. Do not build a generic AST codemod or let an extraction helper mutate target files or CMS data.

## 3. Separate locale claims

Keep these five claims separate until source evidence proves each one:

1. **Dictionary locale candidates** (translation JSON/YAML files on disk)
2. **Configured locales** (router or CMS i18n configuration)
3. **Default locale**
4. **Publicly routable locales** (routes that actually build and answer HTTP 200)
5. **Localized pathnames** (translated route slugs)

A translation file on disk never proves a locale is publicly routable. Read the source router config, middleware and call sites directly before deciding which locales to migrate. On EmDash imports, verify non-default locale items attach to the default locale's `translation_group` (`npm run migration:check-locale -- --groups`).

## 4. Preserve source order and missing-records preflight

Preserve explicit source ordering by importing entries in source order, or by modeling an explicit sort field when editors manually order items (such as menus or team rosters). Do not invent synthetic `sortOrder` or `sourceId` fields in visitor schemas solely to mirror database creation IDs (keep import-matching IDs in migration mapping receipts or non-editorial metadata).

When a repository holds CMS schemas and rendering code but zero exported or reachable records, stop before schema writes and run the three-choice Missing CMS Records preflight question in `SKILL.md` §3.
