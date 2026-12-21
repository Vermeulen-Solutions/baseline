---
bump: patch
platforms: [emdash, static]
areas: [skills, tooling]
adoption: sync
visible: no
database: no
---

# Fix E2E workflow edge cases in design:world and check:art-direction

Tightens end-to-end reliability across `scripts/design-world.mjs`, `scripts/check-art-direction.mjs`, and `site-art-direction` world-building wording following full live and adversarial verification.

- `scripts/design-world.mjs`: excludes generated contact sheets (`search-*.png`), face specimen sheets (`faces-*.png`), and grid/crop overlays during directory scans in `photoFiles()` so `design:world -- palette audit/world` reads only downloaded photographs; runs `DECLINE` cookie-banner dismissal on local HTML fixtures as well as remote URLs in `digest()`, recording portable repo-relative local source labels; clarifies tile-ref guidance in `get` parse errors.
- `scripts/check-art-direction.mjs`: strips fenced code blocks in `recordSection()` so fenced schema examples never shadow real records; rejects generated contact/face sheets cited in `World › Sources`; normalizes Windows backslashes and trailing sentence punctuation in `Digest:`, `How it is made:`, `Settled Treatments`, and `audit/settled/*.md` paths while rejecting non-portable `file://` URLs; requires both `Captured:` and `Why not:` on every `### Anti-references` entry; prevents a single-site `blocked:` note from waiving unmeasured sibling real sites unless all selected real sites are blocked or a session-wide block applies; aligns `Recheck:` flags on gate failures.
- `.agents/skills/site-art-direction/SKILL.md` and `.agents/skills/site-art-direction/references/world-building.md`: align the `World` schema note with the Stage 4 requirement on tactile lanes (`Atelier & Craft`, `Civic & Community`, `Club & Fixture`).

## For sites

Run the site's skill and tooling sync (`npm run sync:site-skills -- --stage`, review, `--apply`; static sites use `npm run sync:baseline`) to receive the updated scripts and skills. No site migration is required; existing passing Art Direction Records remain valid.
