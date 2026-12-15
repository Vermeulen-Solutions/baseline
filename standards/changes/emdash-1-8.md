---
bump: minor
platforms: [emdash]
areas: [dependencies, skills, tooling, components, docs]
adoption: manual
visible: no
database: yes
packages: [emdash@1.8.0, @emdash-cms/auth@1.8.0]
---

# Upgrade EmDash runtime to 1.8.0

Pins `emdash` and `@emdash-cms/auth` to `1.8.0`, splits hook imports in `src/layouts/Base.astro` to `emdash/ui/hooks`, updates `scripts/check-hosted-auth.mjs` for 1.8.0 `404 NOT_FOUND` closed setup routes and external-auth bootstrap omission, updates `scripts/emdash-reviewed.mjs` and `standards/emdash-1.8.0-database-tables.json` (74 core tables unchanged), updates `tests/forms.integration.mjs` for `@emdash-cms/plugin-forms@0.2.17`, and adds `docs/emdash-1.8-upgrade.md`. Two core migrations (`101_verify_setup_owner_email`, `102_comments_content_order_index`) run automatically on SQLite/D1 with no table additions or removals. Dev-bypass routes are omitted from production builds (`404`), and HTTPS origins switch session/preview cookies to `__Host-` prefixes.

## For sites

- Install `emdash@1.8.0` and `@emdash-cms/auth@1.8.0` (`npm install --save-exact emdash@1.8.0 @emdash-cms/auth@1.8.0`, plus `@emdash-cms/cloudflare@1.8.0` on Workers and `@emdash-cms/sandbox-workerd@0.9.11` if using local sandboxed plugins).
- In `src/layouts/Base.astro`, import `EmDashHead`, `EmDashBodyStart` and `EmDashBodyEnd` from `emdash/ui/hooks` while keeping `WidgetArea` on `emdash/ui`.
- Copy `scripts/check-hosted-auth.mjs`, `scripts/emdash-reviewed.mjs` and `standards/emdash-1.8.0-database-tables.json` (or take files from this release) and re-run local D1 migration rehearsal (`npm run db:export-d1` then `npm run db:rehearse`), `npm run sync:site-skills`, `npm run verify`, and `npm run build` before deploying.
- Record a D1 Time Travel bookmark before deploying to Cloudflare Workers, verify any custom WAF/cache rules match `__Host-` cookie prefixes on HTTPS, and review `generator: false` / `notFoundLog: false` only if opting out. See [docs/emdash-1.8-upgrade.md](docs/emdash-1.8-upgrade.md).
