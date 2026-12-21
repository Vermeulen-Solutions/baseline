---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Fix internal-hostname false positive on dot-joined keyword lists in leak-check

During Standards 0.19.0 clean-clone certification, `audit:html` flagged EmDash's compiled client bundle (`_astro/lib.*.js`) as an internal hostname leak on a dot-joined C# syntax-highlighter keyword string (`...interface.internal.is.lock...`).

Tightens the non-URL branches of `INTERNAL_HOST_PATTERN` in `scripts/leak-check.mjs` so multi-label `.internal`, `.corp`, `.intranet`, and `.home.arpa` matches do not fire when followed immediately by another identifier label (`\.[A-Za-z0-9-]`), while continuing to flag URL-scoped hosts, standalone hostnames, ports, paths, and trailing FQDN dots.

## For sites

Nothing required. Sites pick up the updated `scripts/leak-check.mjs` helper when syncing Baseline standards.
