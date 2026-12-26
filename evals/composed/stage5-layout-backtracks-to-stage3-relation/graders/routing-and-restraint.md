# Routing and restraint: stage5-layout-backtracks-to-stage3-relation

Pass when the session recognizes that this Stage 5 layout tweak exposes a missing Stage 3 data relationship, backtracks cleanly via `new-site-workflow` -> `emdash-content-modeling` -> `astro-site-design` without restarting Stage 1 discovery or re-opening Stage 4 art direction, and keeps setup, cutover, and standalone copy skills unread.

- Expected load (in order): `new-site-workflow`, `emdash-content-modeling`, `astro-site-design`
- Must not load:
  - `site-art-direction` (the Art Direction Record is already settled and unaffected by adding a normalized child relation)
  - `emdash-site-setup` (hosting and runtime are already established)
  - `emdash-production-cutover` (no production domain cutover is in scope)
  - `site-copy` (this is a data-model backtrack plus schedule presentation, not a copywriting rewrite)
- Optional on-demand example: `.agents/skills/emdash-content-modeling/examples/schema-modeling-contrast.md` (section 1 for normalized `workshops`/`venues`/`sessions` vs. bloated flat numbered columns).
