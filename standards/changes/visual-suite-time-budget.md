---
bump: patch
platforms: [emdash]
areas: [tooling]
adoption: copy
visible: no
database: no
files: [playwright.config.mjs, scripts/test-visual.mjs]
---

# The visual suite gets thirty minutes per pass

A full `npm run test:visual` pass on Windows now takes longer than the ten-minute global limit: 12.6 minutes in the passing run, about three of them setup (development bootstrap and release build). The last tests were cut off without running. The global limit is now thirty minutes per pass, and each `--repeat` adds another thirty. Every test keeps its own limit, so a hung test still fails on its own.

In Baseline's own suite the gallery typecheck test also gets an eight-minute cap for its root `astro check`. A check soon after another takes about 20 seconds, as before, but this one is the first after a pause and took up to four minutes on a machine shared with other builds. It did not get slower with EmDash 1.7.1.

## For sites

Copy both files if the site runs the visual suite. Nothing else changes.
