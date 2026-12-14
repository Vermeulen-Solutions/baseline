# Font sources before rendering

`npm run design:tokens` includes a read-only font-source preflight alongside the existing token, contrast and family-declaration checks. JSON evidence is under `fontLoading.preflight`. It applies to the root foundation and generated static profiles; it adds no runtime dependency, network request, browser requirement or environment-doctor dependency.

## Normal workflow

Use the four existing typography roles (`--font-display`, `--font-body`, `--font-accent`, `--font-mono`) for the selected direction. Roles may share a family, and system stacks are valid. Prefer WOFF2 for modern web delivery. Use lowercase names for new owned assets and consistent literal paths; preserve established names and package ownership. Do not rename files or convert source archives simply to satisfy a naming convention.

Declare local web faces with accurate family, weight/range, style and format, naming distinct files uniquely by family, weight and style (for example `inter-400-normal.woff2` instead of identical generic basenames across folders) so bundler outputs and preloads never collide. Pass above-the-fold WOFF2 font paths to `SiteShell` via `criticalFonts={['/fonts/inter-400-normal.woff2']}` (or emit `<link rel="preload" as="font" type="font/woff2" crossorigin>` in `<head>`), and prefer `font-display: fallback` for preloaded above-the-fold faces when eliminating late font-swap layout shifts (`swap` remains valid where immediate text swap is desired). Then run:

```sh
npm run design:tokens -- --json
```

(In Windows PowerShell, use `npm.cmd`.)

Inspect errors and advisories before token application or broad page assembly. The existing CLI validates the candidate before saving CSS or companion art-direction/calibration files. Fix the actual missing reference, case mismatch, malformed descriptor or incorrect font container rather than adding the family name to a package/configuration comment. Remote, package, system-installed and dynamic sources need their supported integration and browser verification; a source-only audit cannot fetch or certify them.

## Subsetting and unicode-range splitting

Run this pass when `check:quality` flags `font-preload-weight` (over 120 KB per preloaded file) or `audit:page` shows web fonts dominating initial transfer bytes. Keep existing `font-display` values and fallback stacks intact so font timing and metrics remain comparable.

1. Measure first: record each `.woff2` file size on disk and the total font bytes transferred per representative page using `npm run audit:page` (see [public-page evidence](page-performance.md)) or browser network observations.
2. Audit actual usage: identify the font weights, variable-axis ranges, OpenType features, and character ranges the site actually needs.
3. Preserve full locale character coverage on CMS and multilingual sites: never subset strictly to the characters visible on today's static sample pages when editors publish new entries or when multiple locales are served. Retain the full target locale character sets (for example Basic Latin plus accented letters, guillemets, currency signs, and punctuation for French, German, and English) in the core or extended subset so future editor entries do not fall back to system faces.
4. Split heavy faces into two WOFF2 files: a small core subset preloaded via `SiteShell` `criticalFonts`, and an extended subset behind CSS `unicode-range` that downloads only when a page uses those code points.
5. Verify and report: compare before/after screenshots (`capture:routes` or `test:visual`) and explain any visible rendering difference; run `npm run design:tokens -- --json` and `npm run audit:page` to confirm CSS declarations and rendered platform-font glyph faces; record before/after bytes per font file and per page.

## Evidence and limits

The preflight follows bounded literal local CSS imports and checks referenced owned files without executing configuration. Local paths must resolve inside the inspected project, have exact directory/file casing and avoid links/junctions. The selected CSS source and import graph determine its scope; this is not a recursive archive or dependency-directory scan. Bare CSS filenames prefer an owned local file; a missing bare path naming a declared package remains advisory, using bounded static package metadata without scanning dependencies. Explicit `./` and public-URL references remain owned paths. Package imports and unsupported source expressions remain explicit advisories. Valid non-WOFF2 delivery formats receive advice rather than automatic conversion or a blanket failure.

Inspection is bounded at 64 CSS sources, 1 MiB aggregate CSS, 256 faces/assets and 32 MiB per font file, with additional limits on role expansion and diagnostics. A refusal is an error rather than a completed inspection. Only a small header is read from each font; an unsupported format still has its local path checked but remains unverified. Sources imported only through component styles, JavaScript, framework configuration or a build transform need their supported integration/browser evidence; the preflight does not execute those paths.

File signatures and bounded container-header observations establish format consistency, not complete font decoding, glyph coverage, licensing, internal family naming or selected variable axes. Declared weight/style validation describes the CSS contract. A matching family declaration and a valid container do not prove that a face actually rendered.

During native calibration, inspect the actual route's typography and failed requests after styles/fonts settle, including needed weights and non-ASCII text. The optional local `audit:page` reports sampled platform-font glyph use beside requested CSS; see [public-page evidence](page-performance.md). Verify canvas-specific substitutions separately and preserve the accepted production pairing. Do not require four distinct font families or treat an advisory as human acceptance.

For an accepted canvas change, follow the installed `site-art-direction/references/token-handoff.md`: explicit semantic mapping, read-only proposed changes, reviewed application and native rendered comparison. CSS owns implemented token values; neither a canvas export nor a preflight report is a second token store.
