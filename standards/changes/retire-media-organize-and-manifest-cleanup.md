---
bump: patch
platforms: [emdash]
areas: [tooling, docs, skills]
adoption: manual
visible: no
database: no
files: [scripts/retired-paths.mjs]
---

# Remove retired media:organize stub and clean up standards manifest

Remove the retired `scripts/organize-media.mjs` exit-2 stub and its `media:organize` package script, record it in `scripts/retired-paths.mjs` so `doctor` and `update:plan` flag it on older sites, update `docs/commands.md`, `docs/image-delivery.md`, and `wordpress-to-emdash-content/references/media-and-galleries.md`, update the working `standards/manifest.json` (`nodeRecommended`, `automatedCI.node`, and duplicate check entries), and refresh the framing in `docs/workflow-replay.md` to reflect the active control-arm evaluation harness.

## For sites

Delete `scripts/organize-media.mjs` and remove the `media:organize` script from `package.json` if present; use the WordPress importer or `npm run media:migrate-wp` instead.
