# Rendered migration guardrails

Prove brand, legal, compliance, link-resolution, residual-host and editability rules against the final rendered site, never by grepping repository source files. When content moves into EmDash or content files, a source grep for an old phrase can pass by accident while the rendered HTML still leaks a hosted CDN font, an un-rewired string or a broken link.

## 1. Write the cited inventory

Write `audit/migration-guardrails.json` (or pass `--guardrails <file>`) listing every route the migration proves and every rule traced to a concrete `source` (the source URL, source file, or owner decision). A rule without a non-empty `source` fails validation so no unverified rule slips in.

```json
{
  "version": 1,
  "profile": "emdash",
  "routes": ["/", "/about", "/legal/privacy"],
  "rules": [
    { "id": "brand-name", "kind": "required-text", "route": "/", "text": "Target Brand", "source": "source / header" },
    { "id": "no-old-brand", "kind": "forbidden-text", "text": ["Old Brand", "Lorem ipsum"], "source": "owner decision" },
    { "id": "footer-privacy", "kind": "required-link", "route": "/", "href": "/legal/privacy", "source": "source footer" },
    { "id": "nav-resolves", "kind": "links-resolve", "allow": ["/blog"], "source": "source navigation" },
    { "id": "editable-text", "kind": "editable-text", "allow": [], "source": "EmDash: editorial copy carries data-emdash-ref" },
    { "id": "no-old-platform", "kind": "forbidden-host", "hosts": ["cdn.old-builder.example"], "source": "owner decision: old account closes" }
  ]
}
```

Rule kinds:

- **`required-text`**: visible copy (`route` + `text`) that renders on that route.
- **`forbidden-text`**: copy (`text` string or array, optional `routes`) that stays absent from visible text and readable attributes (`alt`, `title`, `aria-label`, `placeholder`, `meta` content). Matches using Unicode whole-word boundaries (`[\p{L}\p{N}_]`), so `NaN` flags `"Value: NaN"` without matching `"financial"`.
- **`required-link`**: an `<a href>` on `route` resolving to `href`.
- **`links-resolve`**: every internal `<a href>` across observed routes resolves to an inventoried route, an allowed prefix in `allow`, or a non-4xx/5xx HTTP response. Fails closed when zero internal links are observed.
- **`forbidden-host`**: no asset (`<img>`, `<script>`, `<link>`, `<video>`, `<source>`, CSS `url(...)`) loads from `hosts` or their subdomains. Plain `<a href>` outbound links are stripped before checking so legitimate external citations pass. In `--base-url` mode, linked `<link rel="stylesheet">` files are fetched and scanned too; an unreadable stylesheet fails closed.
- **`editable-text`**: evaluated when `profile` is `emdash` (reported `skipped` on `static` and `static-sveltia`). Checks that visible text nodes sit inside an element carrying EmDash's `data-emdash-ref` attribute. Put only explicitly approved code-owned chrome (such as a copyright symbol or fixed emblem) in `allow`, with the reason recorded in the migration report.

Add `routes` to a rule when it applies to specific routes rather than all routes.

## 2. Run against the served build or hydrated captures

For server-rendered and static builds, serve the built site and pass `--base-url`:

```sh
npm run migration:guardrails -- --guardrails audit/migration-guardrails.json --base-url http://localhost:4321
```

For client-hydrated captures, save each document as `<dir>/index.html` and `<dir>/<route>.html` with a matching `<slug>.html.json` sidecar `{ "status": 200, "url": "http://localhost:4321/route", "error": null }` and pass `--captures <dir>`. Sidecar mode cannot fetch live stylesheets; check stylesheet and runtime requests with `npm run capture:routes -- --record-requests`.

## 3. Interpret the output

The script fails closed (exit `1`) when routes, rules or observations are empty, when a route returns non-200 or an unexpected redirect, when a rule lacks `source`, or when any rule fails. Usage errors exit `2`. Copy the emitted `## Guardrails` block unmodified into the migration report. Completion requires `Result: passed`.
