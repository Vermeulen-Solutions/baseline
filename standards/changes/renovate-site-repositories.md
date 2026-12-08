---
bump: none
platforms: [emdash, static]
areas: [tooling, docs]
adoption: none
visible: no
database: no
---

# Renovate for site repositories

Baseline's Renovate workflow gains a `sites` job that proposes updates in every site repository where the organization's Renovate App is installed, with the shared preset `.github/renovate/site.json5`: one weekly tooling pull request per site, security fixes at once, and certified runtime versions (Astro, EmDash, React, Node) held back until a standards release. It reads only the site's own manifests: copies of package files kept as records under `audit/` and `.emdash/` are skipped. `docs/automated-upstream-updates.md` ("Renovate for site repositories") describes it. The job stays off until the maintainer installs the App on the site repositories and sets `RENOVATE_SITES`.

## For sites

Nothing to take. Once the job is on, the site receives a `chore(deps): update site tooling` pull request on Mondays; review it as any dependency update. A site that needs an exception adds `.github/renovate-site.json5`.
