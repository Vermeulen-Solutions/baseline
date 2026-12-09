---
bump: patch
platforms: [static]
areas: [docs]
adoption: manual
visible: no
database: no
---

# Static sites' AGENTS.md gains the sentence on settling one section with the owner

The root `AGENTS.md` tells the agent to roll out a design by settling one section with the owner first and recording its treatments under `Settled Treatments`. The static profile's `AGENTS.md` never received that sentence, so static sites started every session without it. The two files now say the same, and Baseline's own `check:skills` reports a paragraph that stands in both files and no longer matches (rule `copy-drift`).

## For sites

EmDash sites: nothing. Static sites own their `AGENTS.md`, so add the sentence by hand: in the paragraph under "Design iteration surface" that begins "At the new-site or significant-redesign concept checkpoint", after "Small refinements reuse the accepted world.", insert the sentence that begins "Roll out and redesign by settling one section with the owner first" from Baseline's `profiles/static/project/AGENTS.md`. Do not copy the whole file: it would replace the site's Art Direction Record.
