---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling]
adoption: sync
visible: no
database: no
---

# Extract standalone lightweight site-copy skill

Extracts website copywriting, microcopy, tone, and translation rules out of `new-site-workflow/references/` into a dedicated, lightweight `.agents/skills/site-copy/` skill distributed across all profiles (`emdash`, `static`, `static-sveltia`).

- Adds `.agents/skills/site-copy/SKILL.md` and `.agents/skills/site-copy/agents/openai.yaml` with a strict context boundary: day-2 copy, microcopy, tone, and translation edits load only `PRODUCT.md` (or `AGENTS.md`) voice/audience facts, `references/copy-voice.md`, `page-budget.json` copy rules (`copy`, `copyAllow`, `copyTerms` / `glossary`), and the target content file, keeping layout, token, art-direction, and CMS-architecture context out of the window.
- Moves `copy-voice.md` to `.agents/skills/site-copy/references/copy-voice.md` (folding `copywriting.md`'s working rules into `site-copy/SKILL.md`) and updates links across `new-site-workflow`, `astro-site-design`, `scripts/copy-tells.mjs`, `scripts/audit-baseline.mjs`, `AGENTS.md`, `profiles/static/project/AGENTS.md`, `profiles/manifests/shared.json`, `scripts/skill-sync.mjs`, `scripts/sync-baseline.mjs`, `docs/prompt-library.md`, and `docs/skill-writing.md`.
- Adds a discriminative turn-1 trigger and boundary eval case under `evals/skills/site-copy/`.

## For sites

On EmDash sites, update `scripts/skill-sync.mjs` and run `npm run sync:site-skills -- --stage` (or pass `--add-skill site-copy` on an older helper), review the diff, and `--apply`. On generated static sites, update `scripts/sync-baseline.mjs`, add `"site-copy"` to `baseline.config.json`, run `sync:baseline` to stage `.agents/skills/site-copy/SKILL.md` and `references/copy-voice.md` via skill-link discovery (copy `.agents/skills/site-copy/agents/openai.yaml` if your harness uses it), and remove the retired `new-site-workflow/references/copywriting.md` and `copy-voice.md`. No template, runtime, or database change is required.
