# Agency pattern packs

[Design framework](design-framework.md) · [Site section kit](site-section-kit.md) · [Baseline updates](baseline-updates.md)

`npm run patterns:sync` lets an agency share reusable, token-bound Astro components, EmDash `blockType` schema snippets, and `/_styleguide` fixtures across client sites from any local directory or Git repository checkout, with no external cloud registry or lock-in.

## Pack directory layout

A pattern pack is an ordinary folder (typically a Git repository checked out next to client projects) containing one or more pattern folders under `patterns/<slug>/pattern.json` or directly under `<slug>/pattern.json`. An optional top-level `pack.json` may declare `name` (or `label`) as the recorded `sourceLabel`; otherwise the pack directory's basename is used.

```text
agency-pattern-pack/
├── pack.json
└── patterns/
    └── hero-editorial/
        ├── pattern.json
        ├── HeroEditorial.astro
        ├── hero-editorial.block.json
        └── HeroEditorialFixture.astro
```

### Manifest format (`pattern.json`)

```json
{
  "slug": "hero-editorial",
  "version": "1.2.0",
  "title": "Editorial split hero",
  "description": "Token-bound two-column hero band with optional EmDash block schema.",
  "platforms": ["emdash", "static"],
  "requiredTokens": ["--color-surface", "--color-text", "--spacing-section"],
  "blockType": "hero-editorial.block.json",
  "files": [
    {
      "source": "HeroEditorial.astro",
      "target": "src/components/patterns/HeroEditorial.astro"
    },
    {
      "source": "hero-editorial.block.json",
      "target": "src/blocks/hero-editorial.block.json"
    }
  ]
}
```

Manifest rules enforced on every run:

- `slug` must be lowercase kebab-case (`a-z`, `0-9`, single hyphens) and unique inside the pack.
- `version` must be a valid semantic version (for example `1.0.0`).
- `platforms` must be a non-empty subset of `["emdash", "static"]`. Generated `static-sveltia` sites match `"static"`. Installing a pattern incompatible with the target site's platform is refused unless `--force` is passed.
- `files` must list one or more `{ "source", "target" }` relative POSIX paths. Path traversal (`..`), absolute paths, backslashes, Windows drive letters, and symlinked source or target paths are rejected. Targets pointing at `.git/`, `node_modules/`, `data.db*`, `.env*`, `.baseline/`, or `baseline-patterns.json` are always refused.
- `requiredTokens` (optional) lists CSS custom properties (`--token-name`) that the pattern relies on. Missing tokens in the target site's `src/styles/global.css` are reported as warnings during `--plan`, `--add`, and `--update`.
- `blockType` (optional) names a JSON schema file shipped inside the pattern directory for EmDash block registration. It is validated as a contained regular JSON object file.

## Ownership modes and client offboarding

Installed patterns are recorded in `baseline-patterns.json` at the root of the target site, storing the LF-normalized SHA-256 hash of every managed file at install or sync time. Each installed pattern carries one explicit ownership mode:

| Mode | Meaning | Behavior on `--update` |
| --- | --- | --- |
| `synced` | Agency-managed (`baseline-managed`) | Compares each target file's LF-normalized SHA-256 against the ledger hash. Unmodified files update cleanly (saving backups under `.baseline/pattern-backups/<slug>/`). Locally edited files are reported as `modified`, never overwritten without `--force`, and the incoming pack bytes are written to `.baseline/pattern-incoming/<slug>/` for manual review. |
| `detached` | Client-owned (`site-owned`) | Copied once into the site and permanently owned by the client. Future `--update` runs report `detached (skipped)` and never touch its files. |

### Offboarding a client with `--detach`

When handing a site over to a client or an internal team, transition any `synced` pattern to `detached` without deleting or modifying any site files:

```sh
npm run patterns:sync -- --detach hero-editorial --site . --apply
```

Once detached, the site no longer depends on the agency pack repository. Removing a ledger entry completely uses `--remove <slug> --apply` (which leaves site files untouched unless `--delete-files` is also supplied; `--delete-files` never deletes detached or locally modified files without `--force`).

## Token-only styling contract

Pattern components must read the target site's existing design tokens (`--color-page`, `--color-surface`, `--color-text`, `--color-muted`, `--color-border`, `--color-action`, `--spacing-section`, `--radius-card`, and similar tokens from `src/styles/global.css`) rather than hardcoding brand colors or fixed pixel scales. Keep component CSS inside `@layer components`, gate `:hover` rules inside `@media (hover: hover)`, keep focus styles ungated, and declare every custom property the component depends on in `requiredTokens` so `patterns:sync --plan` catches missing tokens immediately.

## Commands

Every mutating action is dry-run by default and prints planned changes without writing disk. Pass `--apply` to write files and update `baseline-patterns.json`, and pass `--json` for machine-readable output.

```sh
# Validate and list all patterns inside a pack checkout
npm run patterns:sync -- --list --source ../agency-pattern-pack

# Inspect installed and available pattern status against the current site
npm run patterns:sync -- --plan --source ../agency-pattern-pack --site .

# Install a pattern in synced mode (default), saving the relative pack path
npm run patterns:sync -- --add hero-editorial --source ../agency-pattern-pack --save-source --apply

# Copy a pattern once as permanent client-owned code (detached)
npm run patterns:sync -- --add hero-editorial --source ../agency-pattern-pack --mode detached --apply

# Preview, then apply updates to all synced patterns (detached and modified files stay protected)
npm run patterns:sync -- --update --source ../agency-pattern-pack
npm run patterns:sync -- --update --source ../agency-pattern-pack --apply

# Update one specific synced pattern and force-overwrite a local edit (backing up the previous copy)
npm run patterns:sync -- --update --slug hero-editorial --source ../agency-pattern-pack --force --apply

# Hand off a synced pattern to permanent site ownership
npm run patterns:sync -- --detach hero-editorial --apply

# Remove a pattern from baseline-patterns.json (keep files on disk by default)
npm run patterns:sync -- --remove hero-editorial --apply
```
