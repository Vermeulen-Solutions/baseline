---
bump: patch
platforms: [emdash, static]
areas: [docs, skills]
adoption: sync
visible: no
database: no
---

# Align docs, prompt library, static templates, and skills with all shipped capabilities

Updated front-door docs (`README.md`, `docs/getting-started.md`, `docs/site-delivery-workflow.md`, `docs/platform-profiles.md`, `docs/editor-handoff.md`, `docs/agent-documentation.md`, `AGENTS.md`), generated static templates (`profiles/static/project/{AGENTS,README}.md`), `docs/prompt-library.md` (Quick Links, Quick Lookup table, and redesign/staging/public-page/pre-launch prompts), and workflow skills (`redesign-and-overhaul.md`, `design-iteration.md`, `astro-site-design/SKILL.md`, `new-site-workflow/references/{art-direction-and-calibration,build-verify-launch,day-2-recipes,site-maintenance}.md`) so Studio Shell v3 + Client Review Mode, `Motion Tier: impression`, Agency Pattern Packs (`patterns:sync`), Bounded Site Section Kit (`SectionBlock`), EmDash handover locks (`handover-policy` + MCP draft-only publish/schedule guard + `SectionMapPanel`), the 7 new accessible primitives, `site-copy`, and `site-migration` are discoverable at every relevant stage without contradictions.

## For sites

Run `npm run sync:site-skills` (EmDash) or `npm run sync:baseline` (static) on the next update to refresh the updated skill references; no site runtime, template, or database changes are required.
