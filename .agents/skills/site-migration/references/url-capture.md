# URL-only site capture

Use this protocol when the source (or part of it) is only a public URL. The published site is the evidence the rebuild starts from, and none of its platform hosts may still serve scripts, stylesheets, fonts or images after cutover (`rendered-guardrails.md`, `forbidden-host`). Keep raw captures outside Git under `.baseline/backups/migration-source/` (or `.emdash/backups/migration-source/`), one folder per route.

## 1. Discover every route and baseline quality

1. Read `robots.txt` and every sitemap it names.
2. Crawl internal links from the home page navigation, footer, calls to action, canonical links and redirects.
3. Identify collections from shared URL shapes, repeated JSON-LD types, dates and listing pages. Entries can also live at the root without a prefix. Follow pagination all the way to the last page; do not treat page 1 of a listing as the full collection.
4. Run `npm run check:quality -- --base <source origin> --routes <discovered routes> --out <private dir>` against the source and keep its output as the never-lower baseline for Stage 6.

## 2. Pair locales as one site

A multilingual site is one site, not separate copies. Discover locales from `<link rel="alternate" hreflang="...">`, the language switcher, sitemap alternates and URL prefixes or subdomains (`/fr/`, `fr.example.com`). Record the default locale and the locale of each URL.

Capture every route in every locale. Pair translated pages using `hreflang` or the language switcher rather than guessing from translated slugs. Record a route that exists in one locale only rather than filling it from another locale. On EmDash, pairs become one native row-per-locale `translation_group` (`docs/internationalization.md`); on static profiles, pair them in `src/config/routing.ts` or locale collections.

## 3. Ready-state probe and double metadata read

- Answer or dismiss consent banners (for `capture:routes`, pass `--decline-consent`) and close chat launchers or pop-ups before reading the DOM.
- Wait for any full-screen loader or splash overlay to clear; a quiet network does not mean interactive controls are hydrated.
- Open one navigation menu, tab or disclosure as a ready-state probe before trusting the captured state. When two captures of the same route disagree, treat timing as the cause rather than a site edit.
- Read each route's `<title>`, meta description, canonical URL and social image twice, one minute apart. Builder edge caches sometimes serve stale or fallback metadata immediately after a publish; keep only the values both reads confirm, and re-read until two consecutive reads match.

## 4. Capture HTML, styles, media and fonts

Capture at `1440`, `1024` and `390` pixels wide for each route archetype, plus full-page screenshots after scrolling to the bottom so lazy images load (`astro-site-design/references/migration-visual-audit.md`). Run `npm run capture:routes -- --base <source origin> --routes <list> --out <private dir> --decline-consent --record-requests` to record screenshots alongside every requested asset host and URL grouped by resource type (`image`, `font`, `media`, `script`, `stylesheet`).

For media and typography obligations, collect from every surface before modeling:

- Raw server HTML before client scripts mutate it (recognizing that builders often emit separate DOM copies per breakpoint for one logical section) and hydrated DOM text when the server response is an empty client shell.
- Every responsive candidate: every `srcset` URL, every `<source media>` URL, video `poster` attributes, CSS `background-image` URLs, social share images and favicons.
- Network-loaded media and canvas/WebGL shader textures or background videos that do not appear in `<img>` tags; on Framer sources, also read the module media list reported by `npm run migration:extract-motion`.
- Exact font files loaded by `@font-face` rules (`.woff2`, `.woff`): a foundry's webfont build differs from a same-named free font in metrics and glyph coverage. When a font is licensed strictly to the old platform domain, record it as unresolved with an owner action and choose the closest licensed or system family.
- Computed styles of headings, body text, buttons and containers (font family, weight, size, line height, colors, spacing, radius).
- Every collection detail route's own body: do not copy a template's sample record across other entries.

## 5. Two-pass behavior inventory before modeling

Scroll, hover and click every interactive element on each route (navigation menus, tabs, accordions, carousels, hover states, sticky elements, scroll choreography, entrance animations, video controls) and record what moves and what responds. Repeat the pass a second time and keep what both passes show.

Finish this behavior inventory and the consolidated media-obligation list before writing content schemas or Content Collections: breakpoint-only copy, canvas/module media and hidden interactive states affect what fields belong in the model.

## 6. Report every cap

When a crawl, entry fetch or capture hits a route cap, entry limit or timeout, record the exact omitted URLs or counts in the capture note and report. Reporting "failed" or "truncated" without a count is incomplete.
