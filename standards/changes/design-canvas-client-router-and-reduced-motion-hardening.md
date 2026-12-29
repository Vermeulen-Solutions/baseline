---
bump: patch
platforms: [emdash, static]
areas: [tooling, components]
adoption: sync
visible: yes
database: no
---

# Harden Dual-pane ClientRouter sync, live reduced-motion controls, and root ground action fallback

Separated in-pane peer-sync tracking (`peerSync`) from shell-initiated navigation (`pendingNavTarget`) in Studio Shell and Client Review Mode so rapid back-and-forth `<ClientRouter />` swaps never desynchronize Dual panes; preserved active `:root` Tune tokens, reduced-motion, pause-motion, slow-motion speed, pick/focus stylesheets, and stress transforms across Astro `<ClientRouter />` head and root-attribute swaps; enforced symmetric `validateOverlayMessage` validation on all outbound overlay `postMessage` payloads and routed `baseline-review:outline` and `baseline-review:tuner-data` shader metadata exclusively through the active preview frame; wired Studio Shell's `Inspect -> Reduced motion` toggle (`baseline:reduced-motion` / `data-baseline-reduced-motion`) dynamically into `ShaderSurface`, `PageCurtain`, `SmoothScroll`, and `motion.ts` (including reversible reduced-motion hydration on photo shaders and rest-progress `wipe` settles); fixed `:root[data-ground]` action-color fallback in `src/styles/global.css`; and aligned `audit:composition` and `audit:ui` with Lenis scroll jumps, sticky scroll-runway `empty-band` handoffs, and `Motion Tier: custom` stage sweeps.

## For sites

Run `npm run sync:site-skills` (EmDash) or `npm run sync:baseline` (static) on your next update to pick up the updated `design:review` bundles, `ShaderSurface`, `setup:impression` templates, and `audit:composition`; merge the `:root[data-ground]` action fallback in `src/styles/global.css` if your site places `data-ground` directly on `<html>`.
