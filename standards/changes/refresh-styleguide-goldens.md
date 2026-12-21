---
bump: none
platforms: [emdash]
areas: [tooling]
adoption: none
visible: no
database: no
---

# Refresh Windows visual regression baselines for `/_styleguide` and expressive fixtures

Renewed 38 Windows (`win32`) reference screenshots and `tests/visual/baselines/win32/manifest.json` after PR #360 (`26d4c21d`: palette strip, `.btn`/`.btn--secondary`/`.btn--ghost` role/state matrix across light/dark/named ground, and single-variable `<Card>` layout comparison) and PR #353 (`96e3000c`: zero-specificity `:where()` primitives, `[data-pause]` pacing, and `:where(.btn)` padding). Public route baselines remain byte-for-byte unchanged.

## For sites

No site change required. Maintainer-only Linux/macOS visual baselines under `tests/visual/baselines/` still need to be refreshed on those platforms when next run.
