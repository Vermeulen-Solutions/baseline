---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Fix Met Museum v1.1 search, flag raw markdown in meta descriptions, add mobile emulation and atomic motion recording

- Updated `scripts/design-world.mjs` to query The Met's `/public/collection/v1.1/search` endpoint (replacing `/v1/search`, which was retired on 2026-10-01 and returns HTTP 410), passing `limit` and `offset` while keeping `/v1/objects/{id}` unchanged.
- Added `descriptionMarkdownIssues` (`description-markdown`) in `scripts/lib/quality-rules.mjs` (re-exported by `scripts/check-quality.mjs`) to catch unstripped markdown (`**bold`, leading `# `, `[text](url)`) in `<meta name="description">` without flagging `#1` or ordinary punctuation.
- Added opt-in `--mobile-emulation` (`isMobile`, `hasTouch`, default 2x DPR on widths `< 500px`) and `--dpr <1..4>` flags to `scripts/capture-routes.mjs`, preserving the existing 1x default.
- Updated `scripts/record-motion.mjs` with atomic sibling `.part` writes (plus `EXDEV`-safe cross-drive moves), an optional H.264 MP4 preset (`--out clip.mp4`, default 30 fps), and post-encode `ffprobe` stream/duration verification that skips gracefully with a warning when `ffprobe` is absent.

## For sites

Nothing required; `sync:baseline` updates the synced tooling scripts on the next adoption. Existing 1x capture baselines and default GIF motion recording remain unchanged.
