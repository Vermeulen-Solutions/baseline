---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: copy
files: [scripts/run-tests.mjs, scripts/check-script-syntax.mjs]
visible: no
database: no
---

# Batch git reads in site-files and scale test concurrency

Reads all `HEAD:<source>` blobs in one `git cat-file --batch` call and skips history scans for local unknown blobs in `scripts/site-files.mjs`, scales `scripts/run-tests.mjs` and `scripts/check-script-syntax.mjs` concurrency with `os.availableParallelism()`, and allows two read-only Playwright workers in `playwright.config.mjs` when not updating baselines.

## For sites

- Copy `scripts/run-tests.mjs` and `scripts/check-script-syntax.mjs` if reusing Baseline's test/lint runners.
