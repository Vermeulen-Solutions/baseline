---
bump: minor
platforms: [emdash, static]
areas: [tooling, components, skills, docs]
adoption: sync
visible: yes
database: no
---

# Add P0 blank-screen and copy checks, live ShaderSurface controls, and Design Canvas integration

Added the `scripts/lib/blank-screen.mjs` P0 check helper and wired it into `check:quality` (`--copy-outline`, `--only copy-outline`, `--strict-claims`, `advisories[]`, `firstScreenKB`/`scrolledKB` script attribution), `audit:ui`, and `audit:motion` (`--no-blank-check` opt-out); expanded `site-copy` (`hero-narrative-arc.md`) and `astro-site-design` (`live-product.md`) guidance; added `--path <spec>` and programmatic `record`/`recordMotion` exports to `scripts/record-motion.mjs`, `--edge-fade` / `--pair` support to `design:craft aperture`, and `'rig'` / `'wipe'` presets plus `--shader-*` custom property controls and `baseline:tune` / `baseline:shader-redraw` events to `ShaderSurface`; and integrated imported P0/advisory findings (`Site` card summaries and `Pin route note`), `Harness` `Heading & Claim Spine`, variant quality warning badges, `Tune` shader controls with `:root` persistence (`apply-token --scope root`), and `snapshot --clip` export into Studio Shell (`npm run design:review`).

## For sites

Run `npm run sync:site-skills` (EmDash) or `npm run sync:baseline` (static) on your next update to pick up the updated quality/audit helpers, `ShaderSurface` presets, Studio Shell controls, and copy/design skill references; existing tokens in `src/styles/global.css` and site databases require no manual edits or schema migrations.
