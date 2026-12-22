---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: manual
visible: no
database: no
---

# GSAP-native impression motion tier, required Stage 4 motion choice, and all-lane SVG discipline

`Motion Tier: impression` now scaffolds a shared Astro + GSAP runtime (`src/lib/motion.ts` using `gsap`, `ScrollTrigger`, `SplitText`, and `CustomEase`) and bumps `page-budget.json` `scriptKB` to `200` via `npm run setup:impression`, making Lenis (`--lenis`), Codrops Interlude (`--interlude-src`), and pure-CSS `PinnedScene.astro` (`--css-scene`) opt-in add-ons instead of mandatory prerequisites. Stage 4 (`check:art-direction -- --require-references`) now requires an explicit `Motion Tier` line so new showcase, studio, agency, portfolio, product-launch, hospitality, and brand directions make a deliberate motion choice instead of silently defaulting to zero motion, while `audit:composition` and `check:quality` verify active GSAP choreography and allow opening arrivals that settle cleanly. Reference research now includes motion-curated directories and GSAP runtime detection in `design:world -- digest`, and both `site-art-direction` and `astro-site-design` enforce photography/imagery over multi-part hand-coded SVG product/scene illustrations across every lane.

## For sites

Existing sites keep their current `AGENTS.md` and motion setup unchanged (`check:art-direction -- --require-record` remains backwards-compatible). Sites starting a new direction or adopting `Motion Tier: impression` run `npm run setup:impression -- --target . --apply` and `npm install --save-exact gsap@3.15.1`, then follow `astro-site-design/references/impression-motion.md`.
