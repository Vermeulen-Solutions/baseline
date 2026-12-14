---
bump: minor
platforms: [emdash, static]
areas: [skills, docs]
adoption: sync
visible: no
database: no
---

# Add slow-network, keyboard-flow, font-subsetting and surgical prompt guidance

Stage 6 verification guidance in `astro-site-design` (`accessibility.md`, `rollout-verification.md`) and `new-site-workflow` (`build-verify-launch.md`) now pairs passive `Tab` sweeps and unthrottled loopback checks with an interactive keyboard-only walkthrough across menus, dialogs, disclosures, tabs, and forms, plus a Slow 3G, touch-emulated, and post-interaction layout-shift pass on representative routes. `docs/font-preflight.md` adds a `unicode-range` subsetting and splitting procedure that protects full target locale glyph coverage on CMS and multilingual sites, and `docs/prompt-library.md` adds a symptom-based quick-lookup table alongside surgical polish, font-splitting, LCP-trimming, and short follow-up prompts.

## For sites

Run the site's skill sync (`npm run sync:site-skills -- --stage`, review, and `--apply` on EmDash; `npm run sync:baseline` on static sites) to pick up the updated `astro-site-design` and `new-site-workflow` references, and copy `docs/font-preflight.md` if the site keeps local docs. No layout, stylesheet, or database changes are required.
