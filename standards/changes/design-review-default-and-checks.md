---
bump: minor
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Make design:review the default preview surface, fix proxy CSP, and tighten narrow hero checks

Makes `npm run design:review` the default, preferred way to show visual work to the owner (ahead of static screenshots) in `AGENTS.md` and `design-iteration.md`, instructing agents to actively prompt the owner to use the viewport bar, pinned comments, Tune sliders, inline copy edits, motion pause, and Send button. Fixes `relaxLoopbackCsp()` in `scripts/design-review.mjs` so proxying a site whose upstream CSP only sets `frame-ancestors 'self'` no longer injects a restricting `script-src 'self'` that blocks the site's own inline scripts. Upgrades `scripts/audit-composition.mjs` with an advisory `hero-dead-top` check on narrow viewports (when a non-photo hero leaves >= 42% empty space above `h1`) and widens `text-cut`'s `maxCutSize` to `200px` at narrow widths so clipped display wordmarks are caught.

## For sites

No migration required. Syncing brings the updated `design-review.mjs` proxy CSP fix, `audit-composition.mjs` narrow hero/wordmark checks, and updated review-surface guidance.
