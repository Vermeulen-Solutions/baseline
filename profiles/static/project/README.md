# Baseline static project

This project was assembled from an explicit Baseline allowlist. It uses native Astro Content Collections, shared design tokens and primitives, and static output. No database, React integration or server adapter is required. Read `baseline.config.json` for the selected profile. `static-sveltia` adds a pinned browser editor at `/admin/`; configure the new site's repository and authentication with `docs/sveltia-cms.md` before using it. Pure `static` includes no admin assets.

## Quick start

Template verification requires Node `^22.23.4 || ^24.22.1 || >=26.12.1` (the current Node LTS recommended). The first install creates a project-specific `package-lock.json`; commit it and use `npm ci` for subsequent clean installs. Dependency versions originate from Baseline's canonical package definition, with no source lockfile copied from EmDash.

```sh
npm install
npm run dev
npm run verify
npm run build
npm run check:dev-tools
npm run preview
```

Optional discovery: `npm run baseline:inspect -- --json` reports the installed profile, commands, skills, source entry points and declared core component props. Run `npm run baseline:index` to refresh `audit/project-index.md` before broad exploration. See [project inspection](docs/project-inspection.md) for its read-only scope and limits. Run `npm run lint:templates` for Astro accessibility checks; `npm run verify` also retains script syntax, tokens, tests and type checking.

## Design Canvas, Pattern Packs, and Section Kit

This static project ships the full **Studio Shell v3** browser review studio (`npm run design:review`), bounded section kit (`SectionBlock` in [docs/site-section-kit.md](docs/site-section-kit.md)), accessible interactive primitives (`Carousel`, `MegaMenu`, `Modal`, `PopoverMenu`, `FilterBar`, `Pagination`, `Breadcrumbs`), agency pattern pack sync (`npm run patterns:sync` in [docs/pattern-packs.md](docs/pattern-packs.md)), standalone copy editing (`site-copy`), and non-WordPress migration tooling (`site-migration`):

- **Live visual review with your assistant:** start Astro with `BASELINE_SOURCE_LOC=1 npm run dev` (`$env:BASELINE_SOURCE_LOC = '1'; npm.cmd run dev` in Windows PowerShell), then launch `npm run design:review -- serve --proxy http://127.0.0.1:4321 --open` and ask your assistant to run `npm run design:review -- wait` (`Agent ready`). Use `Dual` `1440px`/`390px` view, the 4-up Taste Compass, `Settle section` & `Carry Across`, Round before/after wipe curtains, blind `A/B/C` remixes, focal-point & contrast inspection, and the 0%–100% Motion Scrubber (see `.agents/skills/site-art-direction/references/design-iteration.md` and the [Design Canvas guide](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/design-canvas.md)).
- **Client Review Mode (`--client-share`):** share a stripped, localized (`EN | FR`) desktop and mobile preview over Cloudflare Tunnel with `npm run design:review -- serve --proxy http://127.0.0.1:4321 --client-share` plus `cloudflared tunnel --url http://127.0.0.1:4410` so clients can pin comments, suggest inline copy edits, and approve or request changes without seeing designer tools or source paths.

## Project context and resuming

For durable client context, adapt [PRODUCT.example.md](PRODUCT.example.md) into `PRODUCT.md`. [Document scope](docs/project-context.md) separates the brief, working rules, selected design reference, implemented source and current handoff.

To resume an unfinished build, open this same project folder and ask:

```text
Continue the authorized local site build from AGENTS.md, the current source,
and the existing brief and handoff when present. Preserve established decisions
and content, use the installed profile and lockfile, and finish the remaining
local work and verification. Start the preview and report its URL, actual
checks and any pending editor or launch acceptance.
```

Saved progress should identify what is implemented, what was actually checked, and the next local action. Optional context records remain optional; a previous starter build is setup evidence, not proof that the requested site is complete.

## Content, styleguide and metadata

Edit `src/config/site.ts` for navigation and site identity, and `src/content/posts/welcome.md` for sample content. Add Markdown posts to the same collection. Required fields are title, description and publication date; hero images require descriptive alt text. Drafts are excluded from both listings and detail routes. Content changes require a successful rebuild and deployment.

Use the **Component calibration** path printed by `npm run dev` on Astro's local origin to calibrate the common components. With the default routing policy this is `/_styleguide/`, including the trailing slash; `/_styleguide` returns 404. The printed path also follows a configured base or `trailingSlash: 'never'`. `npm run fixtures:build` and `npm run fixtures:serve` create an isolated static specimen build in `dist-fixtures/`; open the same canonical path on its local origin (normally `http://127.0.0.1:4349`). The release checker rejects that artifact. Normal production builds omit the styleguide route; configure static hosting to serve `404.html` with status 404 for missing URLs, without an SPA fallback.

Set `SITE_URL` in the build environment to enable public canonical, social and structured-data URLs, the XML sitemap and the RSS feed. Without it, URL-dependent metadata, the sitemap and the feed are omitted (the build logs both as skipped) rather than using the build/preview hostname, so a local build still works. `src/config/routing.ts` supplies Astro and the metadata resolver with one base/slash/output policy; its default is directory output with trailing slashes. `Base.astro` supplies the sole static metadata renderer through the shared shell's head slot. Posts use their real publication date and native hero; missing author/update fields stay absent. No editorial schema changes or public JavaScript are required. Metadata tests run in `verify`; `parse5` is a development-only parser dependency.

Host the contents of `dist/` on a static host. Astro's preview server is for local inspection. Record browser acceptance and deployment ownership in project notes. The EmDash database audit, site registry and screenshot reference commands are not included in this profile.

## Updating and provenance

`baseline.config.json` records the profile and base source commit. `.baseline/managed-files.json` records source/output hashes and whether assembly used an uncommitted source tree. These receipts are provenance, not certification of future edits. Generated GitHub CI runs clean installs using the committed lockfile, token/art-direction checks, tests, typecheck, static build and release checks.

To bring an older site up to date, follow the [existing-site update workflow and prompt](docs/baseline-updates.md#start-an-update), which covers dependencies, skills and starter capabilities. Use `npm run sync:baseline -- --ref <immutable-40-character-SHA>` to stage shared component/token/tool/skill updates, inspect `.baseline/updates/<SHA>/`, then run `npm run sync:baseline -- --apply <SHA>` and verify. Bounded `sync:baseline` alone does not add new features, scripts or packages; local modifications become conflicts for review, while content, routes, settings, admin config, npm dependencies and original generation provenance stay excluded. The manual upstream workflow verifies a disposable proposal and uploads a review artifact; it never pushes to the site repository.
