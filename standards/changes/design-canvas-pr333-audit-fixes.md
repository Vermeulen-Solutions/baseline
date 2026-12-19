---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Fix Studio Shell v3 Site overview and CMS stress-test audit findings

Follows up on the whole-site bird's-eye view and CMS stress-test release after an end-to-end browser audit:

- Keeps `Design -> Reset` anchored to the clean initial CSS baseline so switching routes while Mood overrides are active or sending changes never leaves stale swatches, radii, or WCAG ratios in the right rail.
- Constrains `.note-card`, `.note-meta`, `.note-sel`, `.note-status`, `.note-text`, and `.note-actions` inside the `320px` inspector rail so long selectors and note bodies truncate or wrap cleanly without clipping `open` or `Resolve`, and hides `Jump` on shared cross-site notes.
- Replaces the flipping `Thumbnails` button with a `Live | Thumbnails` segmented toggle and adds a reduced-motion-safe loading shimmer (`Rendering…`) while cold Playwright thumbnails generate.
- Guards `Dual` desktop pane scaling against unmeasured hidden widths (`clientWidth < 100`) so switching views never drops the pane scale to `22%`.
- Updates `No media` to replace large content `.svg` plates while keeping logos/icons untouched and truncating alt subtitles at word boundaries with `…`.
- Excludes pure CTA link/button clusters from `Many items` and `Empty`, preserves header brand wordmarks under `Long copy`, and resets synthetic CLS accumulated from stress mutations when returning to `Real`.
- Expands `baseline-review-loop` Phase A checks to cover `Site` view and `CMS stress test` verification.

## For sites

Nothing. Sites pick up the updated review tooling automatically when they sync Baseline standards.
