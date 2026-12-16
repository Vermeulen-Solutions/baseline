---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: copy
files: [astro.config.mjs, profiles/static/project/astro.config.mjs, scripts/design-review.mjs, scripts/lib/review-overlay.js, tests/design-review.test.mjs, .agents/skills/site-art-direction/references/design-iteration.md, docs/commands.md]
visible: no
database: no
---

# Add instant CLI-to-browser SSE sync, UX focus hardening, Astro source mapping, runtime context, and motion Pause to design:review

`npm run design:review` now watches `review-comments.json` from the running server to push CLI `ack` / `resolve` / `dismiss` / `reopen` / `reply` updates immediately over SSE (paired with a live SSE status dot and non-stealing Jump toast in the overlay), adds `ack` and `dismiss` subcommands with `acknowledged` pin badges, adds unanchored-pin counts and drawer-aware `scrollClear`, a one-click `Keep` mark, `Alt`-hold temporary picking with IME/stray-key/yield safeguards, a zero-dependency **Pause** (`p`) toggle for CSS/WAAPI/video motion, lightweight runtime context capture (console/resource errors, broken images, `:hover`/`:focus` state, media prefs, and compact a11y attributes), and Astro `data-astro-source-file` / `data-astro-source-loc` + `<astro-island>` source extraction gated by `BASELINE_SOURCE_LOC=1` while stripping Astro's dev-toolbar entrypoint script in `--proxy` HTML.

## For sites

- Run `npm run site:files -- --site <path>` to adopt the updated `scripts/design-review.mjs`, `scripts/lib/review-overlay.js`, and `tests/design-review.test.mjs` (and update `devToolbar: { enabled: process.env.BASELINE_SOURCE_LOC === '1' }` in `astro.config.mjs` if you want `.astro` file and line numbers on `--proxy` pins).
- Run `npm run sync:site-skills -- --stage` (or `npm run sync:baseline` on generated static sites) to adopt the updated `.agents/skills/site-art-direction/references/design-iteration.md` guidance.
