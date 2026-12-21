---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# Harden review shell splitters, overlay IME/drag handling, and editorial order drag UX

Hardened interactive drag, keyboard, IME, and accessibility behavior across `design:review` and the `editorial-order` admin plugin template.

- `scripts/lib/review-shell.mjs`, `scripts/lib/review-shell.css`, `scripts/lib/review-shell-client.js`: `#compare-divider` now exposes `aria-controls="compare-top"`, `aria-valuemin="0"`, `aria-valuemax="100"`, and live `aria-valuenow`; supports `ArrowLeft`/`ArrowRight` (2%, or 10% with `Shift`), `Home`/`End`, double-click reset to 50%, and `Escape` cancel/restore; caches `compareStage.getBoundingClientRect()` at `pointerdown`; batches updates in `requestAnimationFrame`; disables iframe pointer events and `user-select` while dragging; cleans up on `pointercancel` and `lostpointercapture`; and widens its interactive hit target to 12px on desktop and 24px on coarse pointers. `#resize-handle` now batches `applyWidth()` in `requestAnimationFrame`, defers `history.replaceState()` and follow-up sync work until commit, handles `lostpointercapture`, `pointercancel`, and `Escape` (restoring pre-drag width), supports `Home`/`End` and double-click reset, disables `user-select` during drag, and widens to 24px on coarse pointers.
- `scripts/lib/review-overlay.js`: `_startCopyEdit` now checks `event.isComposing || event.keyCode === 229` on both `Escape` and `Enter` and fixes capture-flag removal on `keydown` cleanup. Region drag now stores scroll-adjusted page coordinates, updates the drag box on scroll, cancels cleanly on `Escape` and `lostpointercapture`, and avoids leaving stale drag state.
- `src/plugins/editorial-order/admin.tsx`, `config.ts`, `styles.css`: caches row rects at `pointerdown` instead of measuring every row per `pointermove`, adds a 4px drag slop threshold, handles `onLostPointerCapture` and `Escape` cancel, and announces reorders politely through a persistent `role="status"` `aria-live="polite"` region.

## For sites

Sites using `design:review` receive these improvements automatically on update. Sites that copied `src/plugins/editorial-order/` can optionally port the updated `admin.tsx`, `config.ts`, and `styles.css` changes during their next sync.
