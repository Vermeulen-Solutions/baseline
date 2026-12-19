---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Whole-site bird's-eye view and CMS stress-test toggle in Design Canvas

Studio Shell v3 (`npm run design:review`) adds a `Site` overview mode inside the existing 44px top bar so owners can inspect discovered public routes side by side at `1440`, `390`, or `Both` density, filter cards by `All`, `With notes`, or `With issues`, pin shared cross-site notes (`kind: "site"`, `scope: "shared"`), view HTTP status and live diagnostics badges per route, preview Mood tokens and Remix variants across visible cards, and capture cached Playwright thumbnails (`?__br_nocap=1`). It also adds an ephemeral, byte-for-byte reversible `CMS stress test` preset selector (`Real`, `Long copy`, `Short copy`, `No media`, `Many items`, `Empty`) in the `Inspect` popover with French-aware phrasing, `Dual` sync, `Edit text` locking while stressed, `stressPreset` pin metadata, and `?__br_stress=<preset>` support for headless captures.

Hosted review iframes now reuse the outer shell's single SSE connection instead of opening one `EventSource` per iframe, preventing HTTP/1.1 connection-pool starvation in `Dual` and `Site` views.

## For sites

Nothing. Sites pick up the updated review tooling automatically when they sync Baseline standards. Use `npm run design:review -- serve --proxy http://127.0.0.1:4321 --routes /,/about` (or `--dir <folder>`) and switch the top bar to `Site` or open `Inspect -> CMS stress test`.
