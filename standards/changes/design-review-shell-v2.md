---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Upgrade design:review shell with outer dock, Dual mode, Compare curtain, and live checks

Hoists the review toolbar controls (`Comment`, `Tune`, `Edit text`, `Pause`, `Reduced`, `Notes`, `Copy`, `Send`) out of the iframe into the outer `/__review/shell` dock via a same-origin `postMessage` bridge so controls stay full-size and single-row at `320px`/`390px` and scaled desktop widths (keeping standalone fallback intact). Adds `Dual` side-by-side `1440px` + `390px` mode with normalized scroll sync and active-pane targeting, optional `--compare-url <http|https-url>` split-curtain comparison, one-click `Reduced` motion emulation, and a live `Checks` diagnostics pill (horizontal overflow with element highlight, narrow non-photo hero dead top gap, narrow clipped display heading, and loaded/error font faces).

## For sites

No migration required. Syncing upgrades `npm run design:review` in place with zero changes to site pages or CSS.
