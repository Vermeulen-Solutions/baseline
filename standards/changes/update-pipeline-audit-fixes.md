---
bump: patch
platforms: [emdash, static]
areas: [tooling, docs]
adoption: none
visible: no
database: no
---

# Fleet status pnpm and upstream skill notes, App-authenticated upstream PRs, and safer auto-update

`fleet:status` now parses `pnpm-lock.yaml` via the shared `packageLockEvidence` helper, accepts an optional `hosting` value in `fleet.json` (for hosts without a config file such as Cloudflare Pages), and reports diffs in upstream-mirrored EmDash skills (`building-emdash-site`, `creating-plugins`, `emdash-cli`, `upgrading-emdash`) as informational notes instead of standards-release lag. `upstream-update.yml` now mints the Renovate GitHub App token when configured so its pull requests trigger checks directly, retiring the daily schedule from `automation-verification.yml` (kept on manual dispatch). `auto-update.mjs` now requires `--apply` before mutating files and warns that `--revert` only restores tracked files. `standards/manifest.json` updates `certification.receipt` to `verification-0.17.0.json`.

## For sites

Nothing is required in sites; these improvements apply when running Baseline's own tooling.
