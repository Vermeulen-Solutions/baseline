---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Add GSAP Astro motion runtime scaffold, deterministic motion glitch auditor, wheel recording, and GSAP-aware review controls

`scripts/setup-impression.mjs` now scaffolds a GSAP 3.15.1 Astro runtime (`src/lib/motion.ts`), a FOUC-free head gate (`src/components/MotionHead.astro` with a 900ms CSS reveal fallback), and creates or merges `page-budget.json` (`limits.scriptKB: 200`) by default, while making Lenis smooth scrolling (`--lenis`, dispatching `baseline:lenis`), Interlude page transitions (`--interlude-src`), and the CSS pinned scene (`--css-scene`) opt-in. A new `npm run audit:motion` command (`scripts/audit-motion.mjs`) audits live routes with real mouse wheel scroll profiles and a reduced-motion pass across seven deterministic glitch classes (`hero-fouc-flash`, `tween-conflict-snap`, `sticky-dead-zone`, `continuous-text-overlap`, `blank-stage-hole`, `smooth-scroll-conflict`, `dynamic-soft-photo`, and `reduced-motion-stuck`). `scripts/record-motion.mjs` adds `--wheel` scroll sweeps, `--skip`, GSAP `globalTimeline.timeScale` scaling, and ffmpeg-free `--filmstrip` PNG contact sheets; `scripts/check-quality.mjs` re-checks `first-viewport-hidden` after a 1200ms settle when `data-motion-ready="true"` is set; and `scripts/lib/review-overlay.js` extends Pause/Resume and playback speed hooks to cover GSAP `globalTimeline` and Lenis `window.smoothScroll`.

## For sites

Run `npm run sync:baseline` (static profiles) or `npm run site:files -- --site <path> --apply` to receive `scripts/audit-motion.mjs`, the updated `scripts/setup-impression.mjs`, `scripts/check-quality.mjs`, and `scripts/lib/review-overlay.js`. Sites using `Motion Tier: impression` can run `npm run setup:impression -- --target . --apply` and verify scroll and arrival motion with `npm run audit:motion -- --base http://127.0.0.1:4321 --routes /`.
