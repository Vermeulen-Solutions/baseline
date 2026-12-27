---
bump: patch
platforms: [emdash, static]
areas: [components]
adoption: copy
visible: no
database: no
files: [src/lib/popover-menu.ts]
---

# Clamp PopoverMenu fallback width to remaining viewport space

Apply `--popover-menu-computed-max-width` in `applyFallbackPosition()` before measuring `panel.offsetWidth` and clamp the final `--popover-menu-computed-max-width` to `viewportWidth - gutter - left` so `max-content` panels cannot widen past the right viewport edge on the next frame after Chromium clears `@position-try` layout state at enlarged root font sizes (such as 200% on 390px screens).

Sites using `PopoverMenu` can copy the updated `src/lib/popover-menu.ts`.
