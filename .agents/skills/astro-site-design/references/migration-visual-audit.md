# Existing-site visual audit and page QA

Respect machine findings' actionability: `bounded_recipe` still needs reviewed preconditions and authorized scope; `design_judgment` needs brief/rendered assessment; `verification_required` needs evidence; others default to manual review. Missing bento/breakout/dark-surface markers do not establish a design defect. Keep concrete alternatives and brief-led exceptions rather than applying every expressive pattern to raise counts. Newly emitted site audits use v3; current readers also accept legacy v2 reports.

Use this workflow when rebuilding or modernizing an existing site, especially a WordPress, website-builder or URL-only site whose theme or page builder will not be carried forward. For non-WordPress source capture (route/pagination/locale discovery, ready-state probes, network media/font extraction and two-pass behavior inventories), use `site-migration` (`site-migration/references/url-capture.md`). For this user's migrations, improvement is the default; faithful reproduction is an explicit direction. When the brief explicitly requests faithful motion parity on a Framer or Webflow source, read `site-migration/references/motion-extraction.md` and run `npm run migration:extract-motion`. The source is essential evidence of content, function, and identity, but its builder-imposed layout is not the target quality bar. This workflow prevents a content import or a good-looking homepage from being mistaken for a complete migration.

## Before implementation

### 1. Build the route and page-type inventory

List every in-scope public URL and group routes by page archetype, while keeping unique pages visible in the checklist. Include at least:

- Home and global shell (header, navigation, footer, shared banners)
- Standard and long-form content pages
- Every archive/listing type
- Every detail/single-item type, including custom post types and announcements
- Forms, calendars, maps, donation/support pages, and other interactive or functional pages
- Important empty, success, error, and mobile menu states

Record the source URL, target route, source content type, intended EmDash collection/fields (where applicable), target Astro template/component, and QA status. A repeated content type should generally be represented by an EmDash collection and a reusable Astro detail/list template when editors are expected to add more records; don't flatten repeatable records into hand-authored static pages without an explicit reason.

For multilingual sites, inventory every locale's URL variants and language-specific navigation, noting translated route pairs, locale-specific slugs, missing translations, and fallback expectations. Include these variants in visual capture and final route QA; a page verified in one language does not establish that its other translations, navigation, or text expansion render correctly.

### 2. Capture source evidence

Use browser automation to capture source screenshots before coding:

- Full-page desktop screenshots for each unique editorial page and one or more representative records per repeated page archetype. Include records with different field combinations or visual states.
- Full-page mobile screenshots for each page archetype and pages whose layout or controls differ materially on mobile.
- Focused screenshots for menus, forms, accordions, maps, payment instructions, calendars, and other important states.

Inspect below the fold. If a long page cannot fit in one image at useful resolution, capture overlapping viewport sections from top to bottom. When browser automation cannot reach a page or state, record that gap and request only that missing access/evidence; don't silently substitute a guess.

### 3. Create a preserve / improve / replace record and design direction

For each major page type and shared component, write a short record:

| Preserve | Improve | Replace |
| --- | --- | --- |
| Distinctive brand cues, useful content, meaningful imagery, recognizable motifs, working behavior | Specific issues such as cramped spacing, weak hierarchy, unreadable contrast, awkward mobile layout | WordPress-only implementation such as theme wrappers, shortcodes, plugin embeds, inaccessible controls |

Name identifiable elements instead of using general labels. Distinguish source motifs from additions made during the rebuild, and record which images, logo treatments, colors, or functional instructions carry meaning. Do not remove or reinterpret a distinctive element unless the source evidence or an explicit redesign decision supports it.

Translate that record into a short design direction before building pages:

- **Identity anchors:** which real imagery, logo, motifs, tone, colors, and community or product cues must remain recognizable?
- **Problems to solve:** which source decisions weaken hierarchy, readability, wayfinding, credibility, responsiveness, or accessibility? Separate these from actual brand character.
- **Proposed improvement:** describe the new composition, type and image treatment, navigation, and reusable patterns in concrete terms. Name where the design should be more expressive and where it should be quieter. Avoid defaulting every section to the same card grid or stripping away imagery and character in the name of cleanliness.
- **Success evidence:** what would demonstrate that visitors can understand and use the page more easily, while still recognizing the organization? Use this alongside completeness and functionality in the visual review.

This is a working design brief, not an approval gate. Make reasonable design decisions and test them in the rendered site. A reference screenshot is evidence for comparison, not a pixel-by-pixel specification unless the user explicitly requests one.

Even when faithful visual reproduction of a source site is explicitly requested, fix legacy accessibility defects (insufficient text contrast below WCAG AA 4.5:1, unlabelled linked card images, skipped heading levels) rather than carrying them over; verify the rebuilt routes with `check:quality` and `audit:ui`.

When the user requests a route-by-route proposal or review, present it before changing those routes. Reuse settled approvals; ask only consequential unresolved choices. Distinguish refinement from significant overhaul within the brand or replacement of the visual world. The latter scopes use the representative-page concept pass in `site-art-direction`, including for an existing Baseline site, before broad implementation.

#### Early-Baseline & Legacy Pattern -> Modern Baseline Upgrade Matrix

When auditing either a legacy builder site (WordPress/Elementor/Blocksy) or an earlier-generation Baseline site, use this matrix to translate dated layout patterns into current Baseline primitives:

Use the concrete patterns below as the modernization candidates to inspect, and propose each one where the route shows the problem in its left-hand column. A pattern that solves no observed problem is not an upgrade: adding every row to every site produces Baseline's own generic look. Apply the Visual Self-Critique Rubric in `astro-site-design/SKILL.md`, which checks each page against the Art Direction Record; a row whose upgrade is an optional recipe (glass, telemetry labels, bento, the UI specimen) applies only where the record selects that recipe. When an accepted brand/composition or a route's actual function conflicts with a pattern, record the specific exception and rendered rationale. Capability flags and usage counts are useful diagnostic cues, but cannot replace that visual review or prove quality by themselves.

| Observed Legacy / Early-Baseline Pattern | Modern Baseline Upgrade (`references/astro-primitives.md`, the Art Direction Record and `site-art-direction/references/world-building.md`) |
| --- | --- |
| Flat 1-surface pages where every section stands on the same canvas and the change of content is lost | **The world's grounds**: declare the record's World › Surfaces as named grounds (`data-ground="<material>"` with its texture and edge; `docs/design-framework.md`, Named grounds) and change ground where the kind of content changes. Lift cards with `.surface-elevated` or `.surface-glass` only where the record gives the world depth or selects that recipe; a dropped-in dark band is not an upgrade. |
| Sections stacked one under another at full width: a heading, a paragraph and a photograph, then the same again | **Placement on the recorded grid**: on `Layout Grid: columns`, place each section's unequal pieces on `.column-grid` at the record's lines (`docs/native-composition.md`, Column grid), the same lines on every page. |
| One even gap between every section | **Rhythm**: `data-pause` before the page's signature section and `data-join="tight"` where a section continues the one above (`audit:composition` `even-rhythm`). |
| Dates, prices, counts or status buried in body text; generic bold subheads with no hierarchy | **Facts set as the object they belong to**: dates, prices and counts large in tabular figures (`.tabular-nums`) on the object that carries them (a programme row, a price board, a fixture). A third voice (`--font-mono`, `.eyebrow-telemetry`) or an accent (`.font-accent`) only where the record's World › Type names it. A clean two-voice system is a valid outcome; never add kicker labels or decorative section indices. |
| Back-to-back uniform 3-column card rows (`<Grid minimum="standard">`) | **Content as its object**: a register, a programme or a fixtures list as `IndexList` or a ruled list; works as plates with captions on the column grid; one signature moment per page (`MediaStage`, `.display-fit`, an index with previews). `.bento-grid`, `.grid-hairline` and `.stack-cards` only where the record selects that recipe. |
| Low-res screenshots, generic hero stock photos, or flat boxed callouts | **The world's own pictures, framed by it**: the client's photographs prepared with `media:prepare` and framed by an object from the inventory, with one tone treatment (`data-tone`); a generated artefact from the item's data where photographs are missing. A `.ui-specimen` window only for a software product whose record selects it. |
| Single button style or unstyled text links for secondary actions | **3-Tier Tactile Actions**: Pair primary `.btn` with `.btn--secondary` (translucent surface + hairline border) and `.btn--ghost` for quiet actions; a trailing `.icon-nudge` arrow only on the single next step or a link that leaves the site. |
| The starter's header (logo left, links right) on every kind of site | **The recorded header**: build the record's `Header:` (on `world`, like the thing from the inventory it names), on every page. |
| Abrupt page navigation or static header | **View Transitions & Scroll Choreography**: Pass `transitionName={`post-${slug}`}` on `<Card>` for shared-element morphing, enable `data-sticky-header` on `.site-header`, set the record's `transitionStyle`, give `data-reveal` the world's entrance (`--reveal-name`, `--ease-world`), and offer FOUC-free `[data-surface-toggle]` when the site has a dark theme. |

### 4. Verify content and asset meaning

Screenshots establish appearance, not the meaning of every asset or behavior. For ambiguous assets and calls to action, inspect surrounding text, alt text/captions, clickable destinations, source media names, and relevant WordPress/plugin configuration. Record the verified role. Do not invent explanatory copy or functionality from visual resemblance alone.

For each page, record required sections and important data/content before composing the Astro version. For repeatable WordPress records, inspect several examples and preserve the field distinctions editors need (title, body, dates, contact, image, links, status, taxonomy, etc.) in the EmDash schema and reusable template.

When the source uses Blocksy, Stackable, or Elementor, include its design configuration in the evidence: global palette/type/spacing, header/footer and archive/single templates, reusable blocks/widgets, display conditions, dynamic fields, responsive overrides, and interactions. The migration/content skill has a tool-specific checklist. These settings explain the rendered result but are not a mandate to reproduce the builder's implementation.

When repeated items have per-instance IDs or divergent builder styles, compare several instances and record the underlying content shape and any purposeful variants. Do not treat each generated selector as a separate design requirement: normalize recurring cards, feature rows, and calls to action into shared Astro components and data-driven variants, unless the visual audit confirms that a difference is intentional. Use source screenshots to detect genuine variation rather than inferring it from generated CSS alone.

### 5. Classic PHP themes, layout selection, and asset rights

When the source is a classic or block WordPress theme (`style.css`, `theme.json`, PHP templates, `functions.php`) rather than a page builder, map only the templates and registrations the target site uses instead of recreating WordPress's implicit template hierarchy:

| WordPress source | Astro / target destination | Decision rule |
| --- | --- | --- |
| `front-page.php`, `home.php`, `single*.php`, `page.php`, `archive*.php`, `category.php` / `tag.php`, `search.php`, `404.php` | Explicit Astro routes (`src/pages/...`) matching the target URL plan | Follow the agreed URL inventory rather than WordPress filenames; template parts become ordinary Astro components |
| `register_post_type()`, `register_taxonomy()` | Collections, fields, and taxonomies (EmDash schema or static Content Collections) | Preserve taxonomy hierarchy and match exact taxonomy names across queries |
| `register_nav_menu()`, `register_sidebar()` | Named menus (`primary`, `footer`) and components (or EmDash Widget Areas) | Use a CMS Widget Area only when editors manage that region; keep fixed chrome as plain Astro components |
| Reusable blocks / synced patterns | EmDash Sections (on EmDash sites) or shared Astro components | Use an editor-managed Section only when editors reuse and edit that block across pages |
| Theme Customizer options | Site CSS tokens, Astro config, or CMS settings | Expose a value in the CMS only when an editor changes it independently of a deployment; keep build-time and design-system choices in code |
| `wp_head` / `wp_footer`, `pre_get_posts`, `save_post`, shortcodes | Astro layout `<head>`/`<body>`, route query filters, or EmDash plugins | Keep static markup and query filters in Astro; move CMS-event hooks or runtime endpoints to a plugin rather than template code |

- **Page-template selection:** For WordPress `page-{slug}.php` or page-template dropdowns, add a layout schema field only when editors choose between layouts on a per-page basis. Map the stored field value to a fixed table of statically imported Astro layouts; do not construct dynamic component import paths from CMS content.
- **Theme and demo-asset licensing:** Inspect the source theme's actual license and bundled notices before reusing any code or assets. Do not assume demo content, images, fonts, or icons share the theme code's license: verify rights per asset, record attribution where the license requires it, and replace unlicensed demo assets with licensed or client-owned equivalents of matching proportion. Do not label a rebuilt Astro site GPL-2.0-or-later merely because the source was a WordPress theme.

## During implementation

- Work from the route inventory, not just the homepage or whichever page is currently open.
- For a substantial rebuild, implement the shared shell and a small set of representative page archetypes first. Compare their full-page desktop and mobile renders with the source evidence and the design direction. Check both that content/identity survived and that the recorded weaknesses improved. Record specific differences, fix shared tokens/components and page-level problems, then render again to confirm the changes before applying the design across the remaining routes. Do not scale an unreviewed placeholder design to every page.
- Build shared shell and repeated page types as reusable Astro components/templates, but keep one-off editorial pages appropriately simple.
- Keep imported content, EmDash modeling, and presentation work separate enough to verify each. A correct import does not mean the design, URL, behavior, or content mapping is correct.
- Make improvements against concrete problems while retaining the recorded visual identity. Run the dual-assessment critique ([design-critique.md](../../new-site-workflow/references/design-critique.md)) on the first representative pages and again during the final route pass; apply findings selectively against the brief and real screenshots. A critique is diagnostic evidence, not authority to remove brand elements or a substitute for checking the source.
- Track each route through implementation and review. Mark a finding resolved only after inspecting the rendered fix at the affected viewport; also check other routes that use the changed token or component. Do not mark an entire page type complete after checking only its first entry if records differ materially.

## Before calling the migration complete

1. Render every unique target page and each repeated page archetype; compare with its source reference at the same desktop width. Review the full page, not only the first viewport. For larger collections, sample records with different content shapes and check every migrated URL for status, missing assets, and broken links. Resolve missing sections, wrong content, substituted imagery, overflow, and inconsistent repeated templates.
2. Render mobile for each archetype and important unique interaction. Check navigation, image crop, reading order, form controls, card layout, and horizontal overflow. Also inspect intermediate widths and narrow placements of reusable components. Stress representative pages with long headings, extra or missing items, and unusual image ratios; test translated text where applicable. Check zoom/reflow and text-spacing overrides so content does not clip or disappear. Reserve space for images and late-loading content so the page does not shift while loading.
3. Exercise links and interactions that carry user intent, including forms, navigation, directions, and any functional image or code. Confirm labels and destinations against the source/configuration.
4. Verify editorial behavior in EmDash: create or edit a representative record in every custom collection and confirm the public list/detail templates pick it up without hand-editing Astro pages.
5. Run the project's relevant checks and build, plus `npm run migration:guardrails` (`site-migration/references/rendered-guardrails.md`) against the built preview and `npm run check:quality` against both source and target routes so rebuilt pages do not drop below the source's baseline on SEO, accessibility or integrity findings. Record routes or states that remain unverified, and do not report those as complete.
6. Run the **Visual Self-Critique Rubric** in `astro-site-design/SKILL.md` (grounds and surfaces, placement and rhythm, type, header and actions, signature, motion; each checked against the Art Direction Record, with `audit:composition` measuring it) across every redesigned route at `1440x900` and `390x844`, then the generic-fingerprint check that follows the rubric. Evaluate each point against the record's decision, not for the presence of a utility; document a specific exception when the accepted direction or route function requires it rather than silently omitting a check. Check intermediate/narrow widths where layouts change, validate saved captures using `references/rollout-verification.md` and reconcile evidence with the route inventory before claiming completion.

The acceptance bar is not pixel identity. It is complete route coverage, correct content and asset meaning, retained brand character, visible improvement on the source's documented design problems, functional interactions, responsive rendering, and maintainable templates for repeated content. A technically clean but generic or less compelling result fails this bar even when its content and routes are correct.

## Actionable Audit Handoff

Once the visual audit and Preserve / Improve / Replace table are completed, do not leave the findings as an isolated document. Formulate them into immediate next actions:

Lead the handoff with the recommended plan, reasons and consequential decisions; retain screenshots and the detailed report as supporting evidence. Apply `new-site-workflow`'s **Audit requests and release completion** policy: an audit alone does not authorize implementation. Include the applicable verification, commit/push/deploy endpoint and resolve targets/authority during plan selection, reusing existing authorization.
1. **Translate repeated content into `audit/content-candidate-register.md` (Stage 3):** Repeated card grids, team rosters, or project sections become structured EmDash collections.
2. **Translate visual cues into the Art Direction Record (Stage 4):** Anchored brand colors, typography pairings, and spatial density feed directly into the `AGENTS.md` Art Direction Record.
3. **Report the next authorized action:** For an audit-only request, deliver findings and proposed next steps. When implementation is already requested, continue through the remaining authorized work; pause only for a consequential unresolved decision or unavailable required action. Do not make the user request continuation merely because the audit report is written.
