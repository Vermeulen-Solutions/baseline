---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Add zero-setup Client Review Mode (?mode=client, EN/FR, and --client-share)

`npm run design:review` now ships a stripped, localized Client Review Mode and a tokenized `--client-share` preview mode so clients can pin comments, suggest inline copy edits, and approve or request changes directly on desktop and mobile previews without seeing designer chrome or internal agent endpoints:

1. **Stripped, localized (`EN | FR`) Client Review UI (`scripts/lib/review-shell.mjs`, `scripts/lib/review-client-mode.js`, `scripts/lib/review-shell.css`, `scripts/lib/review-overlay.js`):** `?mode=client`, `--mode client`, and `--client-share` render a calm review shell hiding `Harness`, `Tune`, `Remix`, `Layers`, `Inspect`, `Checks`, `CMS stress test`, `Explore/Harden`, `Rounds`, `Motion Scrubber`, `Focal`, `Taste Compass`, `⌘K`, `CMS block` checkboxes, agent listener status, and hidden designer shortcuts (`t`, `r`, `g`, `p`, `⌘K`). Clients get `Page | Site` (clean route previews and open feedback counts only), `Both | Desktop | Phone`, `EN | FR` language switching (`?lang=en|fr`), **Comment** (`Commenter`), **Suggest copy edit** (`Suggérer un texte`), optional reviewer name (`localStorage`), friendly verdict (`Approve` / `Request changes`), and a persistent confirmation banner (`Feedback sent. Thank you!` / `Retours envoyés. Merci !`).
2. **Client author attribution and payload redaction (`scripts/lib/review-store.mjs`):** Client pins and copy suggestions persist to `review-comments.json` with `author: "client"`, optional `authorName` (printed as `[client: Name]` in `design:review -- list`), exact DOM selectors, and `.astro` `source` locations (`BASELINE_SOURCE_LOC=1`) while `redactStoreForClient()` and `redactCommentForClient()` strip `source` paths and internal agent state from client-facing API and SSE payloads.
3. **Safe shareable preview and Cloudflare Tunnel support (`scripts/design-review.mjs`):** Default loopback-only behavior without `--client-share` stays unchanged. `serve --client-share [--client-token <secret>] [--client-host <hostname>]` generates a 24-byte URL-safe random token when omitted, verifies it with `crypto.timingSafeEqual`, exchanges `?token=` for an `HttpOnly; SameSite=Lax; Path=/` cookie (`Secure` under `x-forwarded-proto: https`) via a `302` redirect stripping `token` from the URL bar, server-enforces `mode=client`, returns `403` on internal endpoints and disallowed comment kinds or verdict directions, enforces same-origin `Host`/`Origin` matching, and applies per-IP write rate limiting (`429 Too Many Requests`).

## For sites

Sync the updated `scripts/design-review.mjs`, `scripts/lib/review-store.mjs`, `scripts/lib/review-shell.mjs`, `scripts/lib/review-shell.css`, `scripts/lib/review-client-mode.js`, `scripts/lib/review-overlay.js`, `docs/design-canvas.md`, and `.agents/skills/site-art-direction/references/design-iteration.md` files with `npm run sync:baseline` (or on the next standards update). No site routes, styles, or database schemas change.
