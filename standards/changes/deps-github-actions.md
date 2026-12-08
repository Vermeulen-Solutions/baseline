---
bump: patch
platforms: [static]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# Dependency update: GitHub Actions (1 packages)

Renovate moved these versions in Baseline on branch `renovate/github-actions`; its pull request links each release's notes.

- `node` 26.13.1 to 26.14.0 (minor, `profiles/static/project/.github/workflows/upstream-update.yml`)
- `node` 26.13.1 to 26.14.0 (minor, `profiles/static/project/.github/workflows/design-checks.yml`)

## For sites

Generated sites own their copy of the workflow. If the site's copy still matches the profile, copy the changed lines from `profiles/static/project/.github/workflows/upstream-update.yml`, `profiles/static/project/.github/workflows/design-checks.yml`; otherwise nothing.
