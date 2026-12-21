---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Expand design:world with contact sheets, open-access museum APIs, style digests, and Sharp inspection helpers

`scripts/design-world.mjs` adds four capabilities while keeping existing Commons `search`/`get`, `palette`, `faces`, and `layers` behaviour backwards compatible:

- Numbered PNG contact sheets (`design:world -- search "<query>" --sheet`) built with `sharp` and bounded concurrent thumbnail downloads (zero browser spawn, partial-failure tolerant).
- Open-access archive search and retrieval (`--source commons|met|cma|vam|nasa|all`, default `commons`), slicing Met `objectIDs` before bounded detail fetches, mapping V&A records strictly to `look`-only (`licenceUse('V&A non-commercial use')`), enforcing safe public HTTP(S) URL checks on remote fetches, and supporting source-prefixed IDs (`met:`, `cma:`, `vam:`, `nasa:`) in `get`.
- Reference style digest (`design:world -- digest <url|path> [--width 1440] [--out <dir>]`) via Playwright with privacy-preserving consent decline, canvas/OKLCH colour parsing, character-weighted typography, distinct borders/radii/shadows/spacing/transitions, used-versus-unused `@keyframes`, `drawn >= 15%` blind-spot warnings, and 2× DPR hover rest/after screenshot pairs.
- Zero-browser `sharp` image inspection commands: `grid <image> [--step <px>]`, `crop <image> --x <n> --y <n> --w <n> --h <n> [--zoom 1..8]`, and `pick <image> --x <n> --y <n>` (3×3 mean RGB, hex, OKLab, and OKLCH).

The art-direction and mockup-workflow references document these commands along with lightweight literal-trait and cross-field analog ideation guidance and compact numeric anti-coordinate rule guidance (guidance only, no new blocking gate).

## For sites

No migration required. Run `npm run design:world -- --help` for the full subcommand list; existing `search` and `get` calls continue defaulting to Wikimedia Commons.
