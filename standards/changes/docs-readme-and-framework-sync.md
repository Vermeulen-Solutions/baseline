---
bump: none
platforms: [emdash, static]
areas: [docs]
adoption: none
visible: no
database: no
---

# Surface Baseline architecture on README and sync design-framework, public-patterns, and working-rules docs

Added a concise "Under the hood" architecture overview and missing everyday workflow links to `README.md` (covering OKLCH/fluid token physics and strict Tailwind v4 guardrails, anti-template creative tools, the 48 shipped primitives, the Chromium verification floor, and handover/pattern-pack tooling). Synced `docs/design-framework.md` (removing an orphaned `390.tokens.json`/`1440.tokens.json` canvas-kit line, adding `--z-layer-1`/`2`/`3`/`10`, updating `design:tokens` coverage for `--dark-first`, APCA `--color-subtle`, OKLab contrast fixes, dark elevation monotonicity, WCAG 1.4.11 borders, `[data-ground]`/`[data-palette]`/seed parity, `<SectionBlock>`, and `Card` `imageFocus`), documented `focus`/`imageFocus` in `docs/reusable-public-patterns.md`, and updated `docs/site-working-rules.md` with `src/plugins/` and Client Review Mode.

## For sites

Nothing. Documentation-only updates; no site runtime, template, or script changes.
