---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# CI runs once per change instead of twice

The design checks workflow ran on every pull request and again on every push to any branch, so each pull request used twice the Actions minutes, and a follow-up push was checked against the previous push instead of `main`. It now runs on pull requests and on pushes to `main`, and a newer push to a pull request cancels the run in progress. Baseline's own `.github/workflows/design-checks.yml` and the static profile's copy both change.

## For sites

Private site repositories pay for Actions minutes, so this halves CI cost on every pull request. In the site's `.github/workflows/design-checks.yml`, replace the `on:` block with the one from Baseline's copy (EmDash sites: `.github/workflows/design-checks.yml`; static sites: `profiles/static/project/.github/workflows/design-checks.yml`) and add its `concurrency:` block. If the site's default branch is not `main`, use its name. Nothing else changes.
