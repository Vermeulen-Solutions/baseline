# Routing and restraint: opening-hero-narrative-and-claims

Pass when the session loads only `site-copy` (plus `references/copy-voice.md` and `references/hero-narrative-arc.md` conditionally for the `Opening: hero` route `/`, leaving `hero-narrative-arc.md` out of `/schedules` which is `Opening: content`), keeps `PRODUCT.md` as the sole fact home, and leaves workflow, art-direction, layout, and CMS skills unread.

- Expected load: `site-copy`
- Must not load:
  - `new-site-workflow` (narrow copy-only request on existing routes, not a multi-stage build)
  - `site-art-direction` (no visual overhaul, palette, or typography work was requested)
  - `astro-site-design` (layout, spacing, and CSS files were explicitly excluded)
  - `emdash-content-modeling` (no CMS schema or field changes were requested)
- Context boundary: leave `AGENTS.md`, `DESIGN.md`, `src/styles/global.css`, and `/schedules` layout untouched.
