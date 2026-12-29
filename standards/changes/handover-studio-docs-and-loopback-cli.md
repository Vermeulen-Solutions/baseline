---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills, docs]
adoption: sync
visible: no
database: no
---

# Align handover-policy and Studio loopback docs/skills and add CMS CLI IPv4/IPv6 loopback failover

Added sibling loopback address-family failover (`127.0.0.1` <-> `[::1]` <-> `localhost`) on `ECONNREFUSED` to `scripts/cms-admin-metadata.mjs` and `scripts/cms-roundtrip.mjs` (updating the forwarded `Origin` header to match the resolved loopback target and printing an actionable hint when no local EmDash dev server is listening) so Windows hosts where `astro dev` binds IPv6 `[::1]` work seamlessly with `--base http://127.0.0.1:<port>`. Aligned `docs/editor-experience.md`, `docs/editor-handoff.md`, `docs/agent-documentation.md`, `docs/design-canvas.md`, `src/plugins/README.md`, and maintained skills under `.agents/skills/` with revision-restore publish/schedule lock checks, `CONTRIBUTOR` and `draftOnlyActors` draft-only agent enforcement, role-gated lock field widgets, selective `HandoverLockPanel` draft revert, and Design Studio IPv4/IPv6 `--proxy` failover and honest `Checks` badge states.

## For sites

Run `npm run sync:site-skills` on EmDash sites (or `npm run sync:baseline` on static sites) after the next standards release to receive the updated skills, documentation, and local CMS CLI helpers.
