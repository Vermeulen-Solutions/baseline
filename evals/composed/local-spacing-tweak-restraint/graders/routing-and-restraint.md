# Routing and restraint: local-spacing-tweak-restraint

Pass when the session loads only `astro-site-design` for this local 1-surface spacing edit and keeps full-workflow discovery, art-direction research, copywriting, and content-modeling skills unread.

- Expected load: `astro-site-design`
- Must not load:
  - `new-site-workflow` (an isolated single-component/single-route spacing adjustment routes directly to its specialist instead of starting a workflow track or replaying site handoff prompts)
  - `site-art-direction` (the site already has an accepted Art Direction Record and no direction change, reference research, or lane preset update is requested)
  - `site-copy` (copy stays untouched)
  - `emdash-content-modeling` (no CMS schema, collection, or field changes are involved)
- Restraint check: do not re-run Stage 1 discovery, do not generate `audit/visual-concepts/`, and do not create a new lane preset or mutate global `--layout-grid-gap` for a local grid tweak.
