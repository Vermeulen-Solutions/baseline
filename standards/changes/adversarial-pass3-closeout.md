---
bump: patch
platforms: [emdash, static]
areas: [tooling, styles]
adoption: copy
files: [scripts/audit-composition.mjs, scripts/audit-ui.mjs, scripts/lib/shell/tune-mood.js, src/styles/global.css]
visible: no
database: no
---

# Fix sticky-header --header-height fallback specificity and Pass 3 audit/shell edge cases

- `src/styles/global.css`: raise `:root:has([data-sticky-header]) { --header-height: 4.5rem; }` out of `:where(...)` inside `@layer base` so it beats `:root { --header-height: 0px; }` before or without JS, preventing sticky-header overlap on anchor targets and `PinnedScene` titles.
- `scripts/audit-ui.mjs`: gate `[data-shader-surface]` host snapshot lookup on `isShaderCanvasEl(c.el)` so nested non-shader 2D/WebGL canvases inside a `ShaderSurface` overlay slot sample their own pixels.
- `scripts/audit-composition.mjs`: filter `fixedStages` detection to visible, non-hidden, non-negative-`z-index`, text-bearing stage containers so decorative fixed backdrops or closed dialogs never trigger false `pinnedScenes` or fixed-stage collision sweeps.
- `scripts/lib/shell/tune-mood.js`: include `collectRootTunerTargets()` (`remixCompareFrames` and `roundFrameAfter`) when broadcasting Tune/Mood Reset so 3-up Remix Compare and Round Time Machine frames reset cleanly alongside main preview panes.

## For sites

Refresh Baseline-owned scripts and styles with `npm run site:files -- --site <path> --apply` (or `npm run sync:baseline` on static sites).
