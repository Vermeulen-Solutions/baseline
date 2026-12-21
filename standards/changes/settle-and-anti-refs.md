---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling, docs]
adoption: sync
visible: no
database: no
---

# Settle one section workflow, settled exemplars, lab fate gate, and optional anti-references

Wires the settle-one-section rollout into every workflow entrypoint, adds check-backed component exemplar records under `audit/settled/<slug>.md`, gives HTML component labs an explicit fate gate with `Avoid` capture preservation, and adds optional visual anti-references to `audit/references/references.md`.

- `scripts/check-art-direction.mjs`: parses `- **Settled Treatments:**` (inline and indented bullets) inside `## Art Direction Record`, keeping omitted and prose-only entries backwards-compatible while verifying every cited repo path or `audit/settled/<slug>.md` exists on disk. For existing `audit/settled/<slug>.md` exemplars, verifies cited `Source:` component/template paths and cited `Do:`/`Avoid:` capture paths exist on disk. In `validateReferences`, keeps `### Anti-references` non-blocking when omitted and verifies cited `Captured:` screenshot files or folders (at least one screenshot) whenever present.
- `.agents/skills/new-site-workflow/` (`SKILL.md`, `references/art-direction-and-calibration.md`, `references/express-track.md`, `references/start-and-build-out.md`), `AGENTS.md`, and `profiles/static/project/AGENTS.md`: route Standard, Express, and split start/build-out sessions through the seed-section settle step and link `audit/settled/` alongside `audit/blueprint.md` `## The system`.
- `.agents/skills/site-art-direction/` (`SKILL.md`, `references/design-iteration.md`, `references/section-remix.md`, `references/reference-research.md`) and `docs/skill-writing.md`: define the `audit/settled/<slug>.md` exemplar format, expand the two-stage HTML component lab (`lab-<part>.html`) into a 4-line contract with an explicit `Keep`/`Avoid` pair and clean-room promotion gate, preserve one `Avoid` capture or note on `Remix` `Keep` (before `variant-clean`) and 2-strike promotions, document optional `### Anti-references` reusing already-captured rejected candidates, and update the Section 6 rule-home table.

## For sites

Run the site's skill and tooling sync (`npm run sync:site-skills -- --stage`, review, `--apply`; static sites use `npm run sync:baseline`) to receive the updated skills and `scripts/check-art-direction.mjs`. Existing sites with prose-only or omitted `Settled Treatments` and without `### Anti-references` remain unaffected.
