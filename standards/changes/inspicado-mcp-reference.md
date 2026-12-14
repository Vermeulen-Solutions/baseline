---
bump: minor
platforms: [emdash, static]
areas: [skills, docs]
adoption: sync
visible: no
database: no
---

# Add optional Inspicado MCP reference research integration

Adds `.agents/skills/site-art-direction/references/inspicado-mcp.md` and links it from `site-art-direction`, `astro-site-design` and `docs/agent-documentation.md` as an optional research transport for real product sites, sections and UX flows (`https://inspicado.com/api/mcp`).

## For sites

Run the site's skill sync (`npm run sync:site-skills -- --stage`, review, `--apply`; static sites use `sync:baseline`) to receive the updated `site-art-direction` and `astro-site-design` references. Connecting Inspicado MCP in your agent client is optional and requires a free Inspicado OAuth sign-in.
