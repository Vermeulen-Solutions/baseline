---
bump: minor
platforms: [emdash, static]
areas: [styles, tooling]
adoption: manual
visible: no
database: no
---

# Creative token scale, APCA subtle ink, dark-first seeding, and scroll/pin CSS fixes

Optional `--text-display*` tokens (`--text-display`, `--text-display-hero`, `--text-display-section`, and any `--text-display-*` token) are now exempt from the prose `2.5x` fluid ratio ceiling and accept container-relative `cqi` units in `design:tokens`, while prose `--text-step-*` tokens keep strict WCAG 1.4.4 validation. An optional `--color-subtle` token and `.text-subtle` helper provide quiet structural ink verified by the APCA perceptual contrast engine (`|Lc| >= 45`) without relaxing WCAG AA `4.5:1` on text, muted, link, or action tokens. `design:tokens` adds native `--dark-first` seeding (and automatic dark-first seeding when `--seed-canvas` has lightness below 60) that writes passing dark-first tokens and `color-scheme: dark` on `:root`. `src/styles/global.css` also adds `--z-layer-1`, `--z-layer-2`, `--z-layer-3`, and `--z-layer-10` to `@theme`, excludes `[data-pinned]` and `:has([data-sticky-stage])` sections from `data-pause` top padding, and gates `scroll-behavior: smooth` on `html:not(.lenis):not([data-motion-ready="true"])` inside `prefers-reduced-motion: no-preference`.

## For sites

Existing light-mode and older stylesheets stay valid with no required changes. Sites adopting giant display scales, quiet structural indices, multi-plane z-index layers, pinned scroll stages, or Lenis/GSAP smooth scrolling can merge the updated `src/styles/global.css` rules and token scripts, or initialize new dark-first sites with `npm run design:tokens -- --init-client --lane <lane> --dark-first`.
