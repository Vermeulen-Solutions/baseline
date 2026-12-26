---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Fix GSAP pin-spacer false positives in audit:motion and review:capture-sections

`audit:motion` (`detectTweenConflictSnap`) now applies the bounded viewport-delta check across `position: relative <-> fixed` transitions (`prev.fixedOrSticky !== curr.fixedOrSticky`) so real GSAP `ScrollTrigger` `pin: true` engage and release frames no longer mix viewport and document coordinates into a phantom `|Δy| = scrollY` single-frame snap while still flagging genuine jumps outside the scroll-step envelope. `review:capture-sections` now measures the outer `.pin-spacer` wrapper bottom when computing `gapAbovePx` for the section following a GSAP-pinned stage so pin travel padding is not reported as a false `large-gap-above` flag.

## For sites

No site code changes are required; existing sites receive the updated audit and capture scripts when syncing Baseline tooling.
