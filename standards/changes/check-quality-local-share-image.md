---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Fall back to loopback origin for undeployed og:image checks in check:quality

`shareImageIssues()` in `scripts/check-quality.mjs` now retries the `og:image` pathname against the local loopback preview origin (`127.0.0.1`, `localhost`, `::1`) when `--base` is a local preview and the canonical `site` origin fails DNS lookup or returns `404` pre-deploy. Missing files, non-image responses, and images over the 600 KB preview limit still fail locally, and non-loopback production checks remain strict with no fallback.

## For sites

Arrives with the next `sync:baseline` or `site:files` sync. No site code or configuration changes are required.
