---
bump: minor
platforms: [emdash]
areas: [tooling, skills, docs]
adoption: copy
visible: no
database: no
files: [scripts/dev-tools-checks.mjs, scripts/check-dev-tools.mjs, scripts/rehearse-site-audit.mjs, scripts/test-visual.mjs, playwright.config.mjs, tests/visual/contract.mjs, tests/visual/site.mjs, tests/visual/editor-rehearsal.mjs, tests/visual/empty-listings.mjs, tests/visual/spacing-upgrade.mjs, tests/visual/token-handoff-pilot.mjs, tests/visual/workflow-pilot.mjs, tests/dev-tools-checks.test.mjs]
---

# Develop on Windows, macOS and Linux alike

`npm run check:dev-tools` failed on macOS and Linux: its disposable app links `node_modules` from outside its own folder, and Astro reads such a path as relative to the app root on Unix, so dependency component styles failed with "No cached compile metadata". Disposable apps now keep the link paths (Node `--preserve-symlinks` and a stage-only Vite `resolve.preserveSymlinks`); Windows behaviour is unchanged. The local browser harness (`test:visual`, its sensitivity/functional modes and the rehearsals) no longer refuses macOS and Linux; each operating system compares against its own reviewed references under `tests/visual/baselines/<platform>/`, recorded once with `npm run test:visual:update`. Docs and skills give macOS/Linux commands next to the PowerShell ones.

## For sites

Copy the listed files. A site that runs the visual suite on macOS or Linux records that system's references once (`npm run test:visual:update`), reviews them and commits the new folder; Windows references stay as they are.
