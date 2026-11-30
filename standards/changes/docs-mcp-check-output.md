---
bump: patch
platforms: [emdash]
areas: [tooling, docs]
adoption: copy
visible: no
database: no
files: [scripts/check-docs-mcp.mjs]
---

# The docs MCP check prints its results instead of rewriting a dated receipt

`npm run check:docs-mcp` always wrote its results to `audit/native-images-starter-20261005/docs-mcp-check.json`, so every run rewrote that 5 October 2026 receipt and left a diff that would relabel a new run as the old evidence. It now prints the results as JSON to stdout and writes a file only with `--out <path>`; an existing file under `audit/` is refused (before any request is made) unless `--overwrite` is also given.

## For sites

Copy the listed file. A site that relied on the old file being written runs `npm run check:docs-mcp -- --out audit/<new-dated-folder>/docs-mcp-check.json` instead; existing receipts stay as they are.
