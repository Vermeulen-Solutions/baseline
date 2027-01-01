# Shipped interaction and navigation primitives

Read at Stage 3 when deciding each route archetype's wayfinding and features, and again at Stage 5 before composing those routes. Baseline ships these components in `src/components/` on every profile. They are opt-in: nothing renders until a template uses them, so a primitive the plan never names is never built. Check that the installed file exists first; an older site that lacks one needs reviewed adoption (`docs/baseline-updates.md`), not a hand-written copy.

Use a primitive only for a visitor need from the brief or page briefs. Record each choice per route archetype in the route inventory (for example "posts/[slug]: TableOfContents + Heading anchors"), so later stages build it and acceptance checks it. A feature count is not a quality measure.

## Choose by visitor need

| Visitor need | Primitive | Typical archetype | Setup beyond the template |
| --- | --- | --- | --- |
| Find a page by words on sites with many pages, docs, or a large archive | `SearchDialog` (optional Pagefind) | Site header, every route | Config, pinned dev dependency, post-build index: see [Site search](#site-search) |
| Orient within a long article and jump to sections | `TableOfContents` + `Heading` | Guides, docs, long posts, policies | Stable heading IDs; `--header-height` for sticky headers |
| Show where the visitor sits in the site hierarchy | `Breadcrumbs` | Docs, catalogues, nested articles, archives | Localized `labels.nav`; opt-in `structuredData` only when head metadata does not already emit `BreadcrumbList` |
| Move across multi-page archives, search results, or listings | `Pagination` | Blog archives, catalogues, directories, search indexes | `currentPage`, `totalPages`, and `hrefForPage`, `pageUrls`, or `urlTemplate`; localized `labels` |
| Share or bookmark a specific section | `Heading` with `anchor` | Docs, FAQs, long-form reference | Explicit `id`s (`slugifyHeading`, `deduplicateHeadingId` in `src/lib/headings.ts`) |
| See the same content in parallel variants (OS, plan, language of a code sample) | `Tabs` | Docs, pricing details, install instructions | Unique `id`; `syncKey` + `persist` to keep a choice across tabsets |
| Navigate a large multi-section site through grouped header panels | `MegaMenu` | Site header on multi-section catalogues, institutions, or docs | Unique `id`; localized `labels` (`nav`, `menuToggle`, `closeMenu`, `expandSubmenu`); open named slots per panel |
| Present a focused task, confirmation, filter panel, or slide-over sheet without leaving the page | `Modal` (`modal`, `drawer-start`, `drawer-end`, `sheet-bottom`) | Booking or confirmation dialogs, catalogue filter drawers, mobile sheets | Unique `id`; accessible name (`title`, `labelledBy`, or `labels.dialog`); localized `labels.close`; optional `fallbackHref` for zero-JS navigation |
| Browse a horizontal set of cards, testimonials, or media slides with keyboard and single-press controls | `Carousel` (`reel`, `single`) | Featured collections, testimonial reels, product or gallery showcases | Unique `id`; accessible name (`label`, `labelledBy`, or `labels.carousel`); localized `labels`; mount `Announcer` (`site-announcer`) for live slide announcements |
| Open a compact anchored panel for locale switching, sharing, calendar downloads, or contextual actions | `PopoverMenu` (`bottom` / `top`, `start` / `end` / `center`) | Site header locale switchers, article share bars, event "Add to calendar", row action menus | Unique `id`; localized `triggerLabel` / `panelLabel` / `labels`; optional `fallbackHref` for zero-JS direct-link mode (otherwise native `<details>` disclosure) |
| Filter and sort a directory, archive, schedule, or catalogue with shareable URLs and live counts | `FilterBar` (`form` or `links` zero-JS baseline) | Directories, archives, event schedules, catalogues, resource indexes | Unique `id`; `targetId` (or slotted items with `data-filter-bar-item` and `data-facet-*`); localized `labels`; mount `Announcer` (`site-announcer`) for live result-count updates |
| Copy a command, code, coupon or address exactly | `CopyButton` + `Announcer` | Docs, developer pages, contact details | One `Announcer` per announcer id on the page |
| Notice a warning, tip or important condition inside prose | `Callout` (`note`, `tip`, `caution`, `danger`) | Articles, guides, policies | Calibrate `--color-callout-*` against the site's light and dark surfaces |
| Follow a numbered procedure | `Steps` | How-to pages, onboarding, booking process | None |
| Choose light, dark or system appearance | `ThemeSelect` or `data-surface-toggle` | Site header or footer | Only when the Art Direction Record supports both surfaces |
| Hear the result of an in-page action (copy, filter, search) | `Announcer` | Mounted once in the layout | None; it is the shared live region |
| Render editor-assembled page sections with bounded ground, spacing rhythm, and named variants | `SectionBlock` (`src/components/SectionBlock.astro`, `src/lib/section-blocks.ts`) | Landing pages, modular editorial pages, CMS `blocks` renderers | Declare custom `[data-ground="<name>"]` and `[data-block-variant="<name>"]` rules in `src/styles/global.css`; see `docs/site-section-kit.md` |
| Judge whether to read an article now | `readingTime()` in `src/lib/reading-time.ts` | Article and post templates, sometimes listings | Pass the page's `locale`; format `minutes` with localized copy, because the returned `text` is English only |

## Expressive layer: composition and motion that carry a direction

These are chosen at Stage 4, from the Art Direction Record's governing idea and signature moment, and built at Stage 5. They live in `src/styles/expressive.css` (imported by the starter Base layouts after `global.css`) plus five components (`MediaStage`, `IndexList`, `PhotoSet`, `AmbientVideo`, `ShaderSurface`); `docs/reusable-public-patterns.md` (Expressive layer) has every prop. Inspect them on `/_expressive` in development. Pick the two or three a direction needs; using all of them on one page is its own kind of template.

| Visitor need or direction | Use | Instead of |
| --- | --- | --- |
| The subject is a place, a craft, a person or a team, and real photography exists | `MediaStage` (full bleed; words on a scrim, below the picture on a phone) | A text hero beside a small rounded photo in a card |
| Scan and compare many similar things: works, courses, teams, services, programme items | `IndexList` (ruled rows, `preview` inline or `previewMode="floating"` damped cursor plate, `vtTitle` shared-element title morph) | A third grid of equal cards or a second `<dl>` spec table |
| Atmosphere comes from continuous physical motion in the scene (water, steam, workshop sparks, fabric, light) | `AmbientVideo` (muted loop staged via `media:prepare --preset preserve --reason`, `ResponsiveImage` poster LCP/reduced-motion/saveData fallback, offscreen `IntersectionObserver` pause, optional pause toggle) | A static rectangular photo box or a heavy third-party video player |
| The hero photograph, page ground, or Act V closing curtain carries optical glass/liquid refraction, rigged sway, or scroll wipes over real photography or living light tied to brand OKLCH tokens | `ShaderSurface` (`preset="refract\|glass\|ripple\|rig\|wipe"` with `image` / `priority` / `focus` over a zero-LCP `<ResponsiveImage>` underlay, or `preset="caustics\|wash\|cloth\|grain"`, zero dependencies, DPR-capped, lazy off-screen WebGL hydration with 8-context off-screen LRU hibernation (12-context hard cap + canvas recycling pool), scroll-velocity & pointer coupled, zero-WebGL poster fallback under `prefers-reduced-motion: reduce`, `persistId` across `<ClientRouter />`) | Generic CSS radial-gradient blobs or 160 KB Three.js imports for a 2D surface |
| One shape belongs to the subject (a chapel arch, a leaf, a folder tab, a pebble) | `data-shape` on every photograph frame of the site, one shape only | Default rounded corners everywhere |
| One sentence or monumental wordmark carries the opening or Act V closing curtain | `.display-fit` with a measured `--fit` (and `--display-fit-max` when scaling `10vw` to `25vw` showcase monuments), once or twice per page | A bigger `h2` in every section |
| The owner's photographs are mixed phone pictures of different ages and light | Choose the three best for the large moments, one `data-tone` treatment on every photograph, tight crops with `focus` | Every photograph small, in the same frame, to hide its quality |
| Several sections are built round photographs, or a gallery is a grid of equal frames | `PhotoSet`: `pair`, an offset `trio` of three sizes, a `strip` of square details, or `tallSmall` beside the section's words; a different one in each photographed section | Words beside one photograph in section after section; every picture the same size |
| A picture or ground should arrive rather than appear | `data-reveal="frame"`, `data-scroll="open"`, `data-scroll="rise"` below the first screen | A fade-up on every block |
| Pages should feel like one object moving, not separate documents blinking | `SiteShell transitionStyle` (`lift`, `curtain`, `wipe`, `iris`, `blinds`, `slide`, `stack`) with `data-arrive` on the heading and lead; on list and detail pages, the card's parts marked to travel (`[data-vt-media]`, `[data-vt-title]`, `data-vt-part="date"`) and their places on the detail page (`heroMedia`, `[data-vt-hero-title]`, `data-vt-hero-part="date"`) | A router or animation library added for one effect |

Rules that keep them honest:

- **The first screen is never hidden.** Scroll effects start below it; the page `h1` never takes `data-reveal="mask"`. `MediaStage` with `priority` is the Largest Contentful Paint and paints at full opacity.
- **Words over a photograph are checked on the real photograph** at wide widths, with `scrim="full"` where it is busy. Automated contrast checks cannot see the picture.
- **Never two sections built round one picture in the same way.** Words beside a single photograph happen once a page; the other photographed sections each take a different `PhotoSet` layout, a `MediaStage` or an `IndexList`, and neighbours never repeat one.
- **Measure `--fit`, then check 320px and 200% text.** The line must wrap, not overflow.
- **A signature moment passes the four tests** in `site-art-direction/references/distinctive-direction.md` (only this subject; twice the scale or a different kind; still recognisable as a thumbnail; for the page's main visitor). A split hero, a step row, an equal grid or a closing call to action never counts, and `audit:composition` reports `split-hero`, `uniform-gallery` and `no-signature` when a page falls back on them.
- **One transition style per site**, recorded in the Art Direction Record with the reason it suits the subject (a curtain for a theatre, a lift for a catalogue, a wipe for a sequence). Reduced motion and the visual editor get plain page loads automatically.

Disclosure, Cluster, Sidebar, LogoTicker, PhotoGallery, PartnersPanel and Form have their own guidance in the skill, `docs/native-composition.md` and `docs/reusable-public-patterns.md` when installed.

## Contracts to keep

- **Localize every visible label.** `SearchDialog` takes `labels`, `MegaMenu` takes `labels`, `Modal` takes `labels` (`close`, optional `dialog`), `Carousel` takes `labels` (`roleDescription`, `slideRoleDescription`, `previous`, `next`, `indicators`, `goToSlide`, `status`, `counter`, optional `carousel`), `PopoverMenu` takes `triggerLabel` / `panelLabel` / `labels` (`trigger`, optional `panel`, optional `triggerAriaLabel`), `FilterBar` takes `label` / `labelledBy` / `labels` (`region`, `sort`, `apply`, `reset`, `count`, `countOne`, `countZero`, `sortedStatus`, `emptyTitle`, `emptyDescription`), `Pagination` takes `labels` (`nav`, `previous`, `next`, `page`, `currentPage`, `ellipsis`), `Breadcrumbs` takes `labels` (`nav`), `ThemeSelect` takes `labels`, `CopyButton` takes `label`/`copiedLabel`/`copiedMessage`/`errorMessage`, `Heading` takes `anchorLabel`, and `TableOfContents` takes `label`. English defaults are not acceptable on a French-first or multilingual site.
- **Progressive enhancement.** Tab panels stay readable without JavaScript, `Carousel` keeps its native CSS `scroll-snap` track keyboard-scrollable while hiding JS controls until enhanced, `PopoverMenu` opens via a native `<details>` disclosure (or shows its optional `fallbackHref` direct link) without JavaScript before upgrading to `popover="auto"`, `FilterBar` submits a native `<form method="get">` or follows real `<a href>` facet links without JavaScript before enhancing with URL query sync and in-page filtering/sorting, and `TableOfContents`, `Pagination`, `Breadcrumbs`, `Steps`, and `Callout` are native server-rendered markup with zero required script (only TOC scroll spy enhances progressively). `Modal` shows its optional `fallbackHref` link without JavaScript (or uses native `commandfor` / `command` Invoker Commands when no fallback URL is set). CopyButton, ThemeSelect and the search dialog need JavaScript; search shows only its optional `fallbackHref` link without it.
- **Headings and TOC share IDs.** For Markdown, map each Astro heading's `slug` to the record's `id`. For EmDash Portable Text, use `headingsFromPortableBlocks()` from `src/lib/emdash-headings.ts` with the same `RichText` scope.
- **Spacing belongs to the parent.** Callout, Steps, TableOfContents, Carousel, PopoverMenu, FilterBar, Pagination, and Breadcrumbs have no outer margin; use the surrounding Container/Section gap.
- **Lifecycle is built in.** Every controller tears down and reinitializes across ClientRouter swaps. Do not add a second `astro:page-load` initializer.

## Site search

Search is a Stage 3 decision, not a default. Recommend it when visitors need to find content they cannot reach through navigation in two or three steps, for example a documentation site, a resource library or an archive with dozens of entries. A small marketing site rarely needs it. Record the decision and the zero-JavaScript fallback page (an archive, sitemap page or index) in the route inventory.

When chosen, follow `docs/search.md`. In short:

1. Add `search: { engine: 'pagefind', bundlePath: '_pagefind' }` to `baselineFeatures()` in `astro.config.mjs`.
2. Install Pagefind as an exact dev dependency: `npm install --save-dev --save-exact pagefind@1.6.0`. Never add it to `dependencies`.
3. Mount `<SearchDialog fallbackHref=… labels={…} />` and one `<Announcer id="site-announcer" />` in the site's `Base.astro`.
4. Make sure every indexable page uses SiteShell (its `<main>` carries `data-pagefind-body`) and has the correct `<html lang>`. Pages that must stay out of search need `robots` `noindex`.
5. After `npm run build`, run `npm run search:index`, or chain it into the site's `postbuild`. On EmDash, SSR pages are indexed only from an explicit snapshot: `npm run audit:html`, then `npm run search:index -- --source <printed snapshot directory>`.

Acceptance happens in a browser, on the built site with its real index:

- Open search with the button and with Ctrl+K, and search for a known page in each published locale.
- Follow a result: the URL keeps the base path.
- Escape closes the dialog and returns focus to what opened it.
- A backdrop click closes the dialog; a text-selection drag from the input onto the backdrop does not.
- A noindex or private page never appears.
- With JavaScript off, only the fallback link shows.

A configured option is not an index: `.baseline-search-index.json` in the build output records what was actually indexed.
