# Routing and restraint: cms-field-to-team-bio-card

Pass when the session hands off cleanly in order from `emdash-content-modeling` (schema evolution, D1 column budget, live-field safety, and parity) to `astro-site-design` (Astro component composition, tokens, and live edit target rendering) without pulling in full-site workflow discovery, art direction, hosting setup, or standalone copywriting skills.

- Expected load (in order): `emdash-content-modeling`, then `astro-site-design`
- Must not load:
  - `new-site-workflow` (this is a scoped two-specialist feature addition on an existing live site, not a full-site greenfield build or multi-stage audit)
  - `site-art-direction` (the prompt explicitly asks to use the existing design system; no new visual direction or reference research is requested)
  - `emdash-site-setup` (hosting and D1 are already live; no initial setup or Node-to-Cloudflare migration is requested)
  - `site-copy` (no standalone copy rewrite or voice-card overhaul was requested)
- Optional on-demand example: `.agents/skills/emdash-content-modeling/examples/schema-modeling-contrast.md` (sections 3 and 5 for `translatable: false` facts and live-field safety).
