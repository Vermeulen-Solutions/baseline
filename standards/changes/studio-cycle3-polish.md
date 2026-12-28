---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Studio Shell Cycle 3 UX polish: focal overlay cleanup & Dual preset sync, dynamic Motion Scrubber clearance, 1024px header layout, and Round curtain footer gutter & live Current sync

Polishes four targeted Studio Shell (`npm run design:review`) UX edge cases across editorial and `Motion Tier: impression` review sessions:

1. **Focal Inspector disconnection cleanup & Dual preset sync:** detects when a mounted variant (`Keep B` / variant swap) or DOM update disconnects the active focal `<img>` via synchronous reconciliation and a scoped `MutationObserver`, removing `.focal-overlay` and closing `#focal-card` automatically so no stale focal bounding box lingers over replaced sections. Strengthens cross-pane image matching (`imgIndex` + `resolvedSrc` + non-unique selector disambiguation + `!important` inline `object-position`) so clicking `Top 3rd`, `Center`, `Left`, or `Right` reliably updates inline `object-position` in both `1440px` and `390px` panes, and clears stray text selection highlights on `Save focal note`.
2. **Dynamic Motion Scrubber height clearance:** tracks `#motion-scrubber`'s live rendered height in `--br-scrubber-h` via a rAF-coalesced `ResizeObserver` and positions `.mode-pill` at `calc(var(--br-scrubber-h, 58px) + 12px)`, preserving at least `10px` breathing room above multi-row marker scrubbers at every viewport width.
3. **Non-clipping `1024px` Studio header:** hides `.brand-title` at `<= 1180px` and switches `header.bar` to a non-clipping flex layout at `<= 1240px` so every visible control (`Mode`, `Page/Site`, route, `Checks`, viewport switcher, `Rounds`, status pill, `Tune`, `Inspect`, `Inspector`, `Send`) stays 100% inside the `1024px` viewport without overlap.
4. **Round Wipe Curtain footer gutter & live `Current` sync:** reserves a dedicated `28px` dark footer strip inside `#round-curtain` below both iframes so the `Round N` and `Current` pills never obstruct hero copy when `#round-diff-tray` is open, unloads curtain iframes on exit, and loads `#round-frame-after` with a fresh cache-busting query and live session state sync (mounted variants, Tune/Compass mood, stress preset, section order, element tuner edits, focal position, and inline copy previews) while keeping the overlay toolbar and pins hidden.

## For sites

Sync the updated `scripts/lib/review-overlay.js`, `scripts/lib/review-shell.css`, and `scripts/lib/review-shell-client.js` files with `npm run sync:baseline` (or on the next standards update). No template markup, CSS tokens, or database schemas change.
