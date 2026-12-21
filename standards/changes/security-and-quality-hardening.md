---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Harden local review and static servers, leak scanning, metadata checks, and preview auth

`scripts/design-review.mjs` and `scripts/serve-static.mjs` now validate request URLs and `Host` headers across all routes (including static and proxy paths), reject protocol-relative `//` targets, `OPTIONS *`, and `CONNECT`, return `400` on invalid `decodeURIComponent` sequences, reject `Sec-Fetch-Site: cross-site` with `403` while allowing absent headers for CLI clients, and emit `X-Content-Type-Options: nosniff` (plus `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, and `frame-ancestors 'none'` on `/__review/shell`).

`scripts/leak-check.mjs` expands secret and private-host scanning (additional API token prefixes, AWS temporary/IAM key IDs, database URIs, credentialed URLs skipping benign placeholders, Slack/Discord/Teams webhook URLs, and internal host suffixes scoped to avoid JS property false positives), exports `hasSensitiveFilename()`, and flags sensitive credential/environment files emitted into scanned output directories.

`scripts/lib/quality-rules.mjs` and `scripts/check-quality.mjs` now verify `og:url` matches `<link rel="canonical">` (`canonicalOgUrlIssues` / `og-url-mismatch`) and inspect every `<meta name="robots">` tag via `querySelectorAll` (`hasNoindexMeta`) so a conflicting `noindex` tag is never ignored.

`scripts/audit-html-integrity.mjs` now detects duplicate `<title>` (ignoring inline `<svg><title>`), `<meta name="description">`, `<link rel="canonical">`, and `<meta name="robots">` tags offline, and validates `twitter:image` and `twitter:image:src` use absolute HTTP(S) URLs.

`scripts/workflow-preview-host.mjs` now compares Bearer tokens in constant time using SHA-256 digests and `crypto.timingSafeEqual`, and exports `tokenMatches()` behind an entrypoint guard.

## For sites

No migration required. Sync the updated tooling to pick up the tighter local server guards, expanded leak detection, and offline metadata checks.
