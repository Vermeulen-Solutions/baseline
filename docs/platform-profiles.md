# Platform Profiles

Baseline has two technical foundations and three Platform Profiles. Profile is independent of the Standard/Express delivery track, visual identity and locale count.

| Profile | Foundation | Editing and rendering | Infrastructure to budget |
| --- | --- | --- | --- |
| `static` | Native Astro, `output: "static"` | Developer/agent edits typed Markdown collections; rebuild publishes | Static hosting and build minutes; optional external forms/search |
| `static-sveltia` | Same static foundation | Sveltia SPA commits the same files through GitHub; rebuild publishes | Static hosting/builds plus OAuth proxy for friendly sign-in, or PAT management |
| `emdash` | Relational SQL with Astro server output | CMS forms, Portable Text, live edit canvas, MCP server | Node/SQLite and persistent media, or Workers/D1/R2; backups, auth and optional sandbox runners |

Choose based on who edits, whether relational/runtime features are needed, release latency, hosting restrictions and ongoing operations. Static content changes need a build; there is no public server runtime to execute CMS queries. Sveltia adds an editor, not relational collections or EmDash's live canvas/MCP. The existing root EmDash application remains the supported Node/SQLite starter; Cloudflare adoption requires separate configuration and verification.

From a Baseline source checkout, generate either static profile into a new or empty destination whose parent exists:

```sh
npm run init:profile -- --profile static --out ../my-site
# Alternatively: --profile static-sveltia
cd ../my-site
npm install
npm run verify
npm run build
npm run check:dev-tools
```

Commit the newly created lockfile and use `npm ci` after that. The generator does not clone the source lockfile, install dependencies, copy credentials or initialize Git. For EmDash, use the full repository template and its CMS setup instructions; `init:profile --profile emdash` is intentionally unavailable rather than claiming an unverified assembly path. Static generation is not an in-place CMS conversion.

`baseline.config.json` records the selected profile, runtime, allowed skills/checks and immutable source commit. `.baseline/managed-files.json` records the exact assembled hashes and dirty-source flag. Keep both tracked. A dirty assembly records its actual bytes rather than claiming they exactly match the base Git commit.

The generator resolves explicit file, dependency and skill allowlists plus profile overlays. Static projects omit seeds, databases, EmDash endpoints/types/packages, server adapters, React integrations, database migration scripts and CMS specialists. Sveltia adds only admin HTML/config, its setup guide and a paired-form test; it adds zero npm dependencies. Generated CI runs a clean install, art gate, token audits, tests, Astro typecheck, static build and release/styleguide isolation checks. Commit the first lockfile before enabling CI. No SQLite fixture is fabricated.

## Shared presentation

`src/styles/global.css`, token tools, layout primitives and `SiteShell.astro` are shared authority. SiteShell owns the document, single title, global styles and landmarks. Its default `metadataOwner="shell"` emits description/canonical for existing static callers. The CMS Base uses `metadataOwner="platform"`, so `EmDashHead` alone resolves description, canonical, social tags and structured data, including editor/plugin overrides; the generated static Base also selects platform ownership and uses a build-time `StaticMetadata` renderer with safe JSON-LD. Static site identity and optional image defaults live in `src/config/site.ts`; `src/config/routing.ts` is shared by Astro config and metadata for deployment base/slash/output policy. `SITE_URL` provides the public origin; without it, URL-dependent metadata is omitted. Platform wrappers supply navigation, settings and header/footer slots. `Card` accepts generic HTML attribute bags. `ResponsiveImage` uses Astro's native image pipeline with metadata from `src/assets`; EmDash's `EmDashImage` adapter resolves storage endpoints before reaching this presentation boundary. Static RichText wraps native Markdown rendering; Portable Text remains an EmDash extension.

The native Posts collection lives in `src/content.config.ts`. Static routes use `getStaticPaths()` and `render()`; drafts are excluded. Site identity/navigation live in `src/config/site.ts`. Sveltia's form must evolve with the same schema. See `docs/sveltia-cms.md` in a generated Sveltia project for authentication and native upload paths. Configure the new site's repository before signing in.

All new profiles include `migration:wordpress` for first-party exporter/WXR capture with media, source/Elementor assessment and generation of migration acceptance expectations, plus the portable `migration:verify` engine. Static output uses native Markdown/assets and a matching Sveltia form; EmDash output hands off to the native importer. See [WordPress dashboard migration](wordpress-migration.md) for scope, protected application and the additive adoption required by existing sites. The migration tools are development tooling and add no CMS/database runtime to static output.

Design calibration and visual review work identically on all three profiles: establish the real Art Direction Record, calibrate tokens and shared primitives (`SectionBlock`, `Carousel`, `MegaMenu`, `Modal`, `PopoverMenu`, `FilterBar`, `Pagination`, `Breadcrumbs`, plus optional agency pattern packs via `npm run patterns:sync`) on `/_styleguide`, and review live desktop and mobile routes or share a stripped `EN/FR` preview with clients in `npm run design:review` (including `--client-share`). Static specimens use native Markdown/images; EmDash extends the common specimens with Portable Text, storage/gallery examples, and EmDash-only admin governance templates (`src/plugins/handover-policy/` and `editor-ui` `SectionMapPanel`). Production builds exclude `/_styleguide`; fixture builds are nondeployable. Static hosting must serve missing paths as HTTP 404 with no SPA catch-all rewrite.

Use `new-site-workflow`, `site-art-direction`, `astro-site-design`, `site-copy` and `site-migration` on all profiles. Load EmDash setup/modeling/building/CLI specialists only on `emdash`. Profile changes require deliberate content/routing/auth migration; changing the profile ID in a receipt is not a migration.

## Updating and delivery

Original receipts and historical standards certification are retained; changing their version fields does not perform an upgrade.

[Baseline updates](baseline-updates.md) describes immutable, staged shared-file and skill synchronization. Client content, settings, routes and admin config are never updated by that tool; calibrated tokens become review conflicts when changed locally. Review dependency upgrades separately with the site's own lockfile. Static sites do not inherit EmDash registry, database audit or screenshot baseline commands. Record their deployment and browser acceptance evidence in project notes; the local visual regression harness runs on Windows, macOS and Linux for EmDash sites.

Baseline CI's `test:profiles` independently generates, installs, clean-installs, checks and builds both static profiles (including production/fixture HTTP verification) without running screenshot regression in CI. Reproduce the automated profile checks from the Baseline root:

```sh
npm ci
npm run verify
npm run build
npm run check:dev-tools
npm run test:profiles
```

For optional local browser acceptance on a generated profile, retain the generated project with `npm run test:profiles -- --profile static-sveltia --keep`, then run `node tests/static-pilot.integration.mjs --root <generated-project> --browser`. Credentialed Sveltia login/upload/publishing requires the destination repository, OAuth proxy or PAT and real editor accounts; it is not certified by these local checks.
