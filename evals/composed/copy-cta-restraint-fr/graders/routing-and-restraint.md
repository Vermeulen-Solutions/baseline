# Routing and restraint: copy-cta-restraint-fr

Pass when the session loads only `site-copy` (plus its own `references/copy-voice.md` and, on demand, section 3 only of `composition-and-copy-contrast.md`), keeps all layout, art-direction, workflow, and CMS skills unread, and reads only the site's voice/fact files (`PRODUCT.md` or `AGENTS.md`), `page-budget.json` copy rules, and the `/contact` text source.

- Expected load: `site-copy`
- Must not load:
  - `new-site-workflow` (this is a standalone day-2 copy and CTA edit, not a multi-stage build or cross-discipline change)
  - `site-art-direction` (no visual direction, reference research, or typography work was requested)
  - `astro-site-design` (the owner explicitly asked to keep layout, spacing, CSS, and form fields untouched; if consulting `composition-and-copy-contrast.md`, read only section 3 and leave sections 1–2 and `astro-site-design/SKILL.md` unread)
  - `emdash-content-modeling` (no schema, field, or relation change is involved)
- Context boundary: leave `src/styles/global.css`, `DESIGN.md`, and `/_styleguide` token calibration untouched and unread.
