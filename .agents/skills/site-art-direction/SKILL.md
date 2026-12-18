---
name: site-art-direction
description: Turn a site brief, content structure, brand assets, and visual evidence into a distinct art direction before Astro implementation. Use for new public sites, redesigns, migrations, and requested website logo/icon or illustration work; leave CMS architecture and frontend mechanics to their specialist skills.
---

# Site art direction

Define what the site should look and feel like, and why, before applying the direction across templates. Produce decisions that `astro-site-design` can implement and test. Let the brief take the site anywhere its subject earns, from stark Craigslist-like utility to editorial print to interactive 2.5D parallax or WebGL scenes, anchored by clear craft guardrails rather than one Baseline house style.

## When to read which reference

| Read when | Reference |
| --- | --- |
| Every new site, direction, or substantial overhaul (at least 8 candidates, 3 above the bar) | [references/reference-research.md](references/reference-research.md) |
| Choosing the governing idea, object-as-content rules, signature moments, pacing by weight | [references/distinctive-direction.md](references/distinctive-direction.md) |
| Tactile, hospitality, club, or craft briefs building a physical-material world (`npm run design:world`) | [references/world-building.md](references/world-building.md) |
| Selecting a starting Aesthetic Lane seed or organisation lane | [references/aesthetic-lanes.md](references/aesthetic-lanes.md) |
| Offering a design surface (`design:review` vs canvases), comparing 2–3 concepts, settling one section | [references/design-iteration.md](references/design-iteration.md) |
| Overhauling, refining, or redesigning an existing built site | [references/redesign-and-overhaul.md](references/redesign-and-overhaul.md) |
| Seeding dark-first grounds (`--set`), older `Contract gap` CSS, or `@contrast-pair` / `specimenTokens` | [references/token-handoff.md](references/token-handoff.md) |
| Scoring screen-by-screen `audit/look/look.md` after building | [references/scorecard.md](references/scorecard.md) |
| Adapting prompt libraries, `DESIGN.md` systems, or external HTML templates (`design:prompt-check`) | [references/external-prompt-adaptation.md](references/external-prompt-adaptation.md) |
| Inspecting UX flow teardowns via Inspicado MCP | [references/inspicado-mcp.md](references/inspicado-mcp.md) |
| Building or replacing a non-trivial interactive widget or flow (search, filter, booking, inline edit, lightbox, undo) | [references/interaction-research.md](references/interaction-research.md) |
| Requests for bespoke motion, illustration, charts, editable vectors, 3D, or video | [references/capability-routing.md](references/capability-routing.md) |
| Logos, marks, favicons, brand assets, or original editorial illustrations | [references/brand-assets.md](references/brand-assets.md), [references/editorial-illustration.md](references/editorial-illustration.md) |

`DESIGN.md` is auxiliary reference material; no external exchange tool or schema is required (`AGENTS.md` owns the direction record, `src/styles/global.css` owns implemented CSS, and `npm run design:tokens` validates native tokens). External `designmd-mcp` ([designmd.ai/explore](https://designmd.ai/explore)), Stitch/OpenDesign, `21st.dev`, `Inspicado`, and `Nicelydone` are optional accelerators whose material enters via [reference research](references/reference-research.md), never blocking when absent (`21st.dev` components also follow [component quarantine](../astro-site-design/references/component-quarantine.md) after direction selection). On older sites missing Baseline scripts, check `package.json` `scripts` first per `new-site-workflow` ("Start here"); an incomplete token set reports a `Contract gap` handled in [token handoff](references/token-handoff.md).

## Inputs

Read the available brief, audience and task information, content model, route inventory, real copy and imagery, brand assets, and visual references. For a redesign or migration, use the source audit produced by `astro-site-design`; do not infer the source identity from a logo or homepage screenshot alone.

Reuse the strategic synthesis and priority page briefs from `new-site-workflow` when present. Let visitor questions, actual copy length, available proof and its permitted use inform the composition. A missing testimonial or metric calls for an honest alternative or omitted section, not invented evidence. Reopen discovery only when an open question would change the lane, typography or hero strategy; do not repeat a settled interview.

When evidence is incomplete, make reversible working assumptions and label them. Ask only when plausible answers would lead to a different lane, typography pairing, hero strategy or page layout.

For a new site, a new direction or a substantial overhaul, [reference research](references/reference-research.md) is required before concepts, whether or not the owner supplies references: find at least eight candidates, capture them, score each on one card (by a fresh reviewer when a sub-agent exists), select at least three above the bar, and hold the chosen concept to their median. `npm run check:art-direction -- --require-record --require-references` checks `audit/references/references.md`. This shared step covers supplied sites, prompt libraries (`open-design.ai/prompts`, `superdesign.dev`, `designprompts.dev`), community `DESIGN.md` sources, and public/local systems or templates across HTML/browser concepts and live Astro routes. Read local/public reference files directly without requiring an external canvas app. Use [external reference adaptation](references/external-prompt-adaptation.md) for selected prompts, systems and templates: preserve structural intent, map roles, retain approved typography and require real proof. Run `npm run design:prompt-check -- <file>` on textual instructions; findings require review, and a clean report does not establish approval or rendered acceptance.

Then read [distinctive direction](references/distinctive-direction.md) before choosing a lane: name the **governing idea** (what makes the site unmistakable for this subject, deciding at least three structural choices), honor explicit style requests from the brief (whether stark minimalist utility, brutalist typography, craft storytelling, or experimental 2.5D/WebGL), and give each page archetype a clear visual conviction. Lanes, tokens and recipes give a site a consistent surface; the governing idea keeps unrelated briefs from coming out alike.

When the brief calls for a tactile, hospitality, local-trade, heritage, or physical-craft world built from real objects and photography, follow [world building](references/world-building.md): study client photography with `npm run design:world -- palette` and `-- search` / `-- get`, build an inventory of 3 or more real things, and record the resulting `World` block in `AGENTS.md`. For stark utilitarian directories, text-led tools, software documentation, raw minimalist sites, or bespoke 2.5D/WebGL showcases, omit the `World` block and let typography, proportion, color, and the chosen runtime carry the design directly. Every new direction records at least 3 concrete `Decisions` (`Easy: ... Ours: ...`) comparing the generic template default against what this site does instead.

## Ground UX anatomy before styling

When a site includes non-trivial interactive flows, directories, schedules, pricing structures, or multi-step forms, avoid inventing layouts from statistical LLM averages:

- **Conversion & Funnel Qualification:** When designing marketing, product, or landing pages, anchor intake in the four core vectors (purpose & single primary action, target ICP objections, verifiable proof inventory, and indexing intent) detailed in `astro-site-design/references/landing-page-archetypes.md`.
- **UX Flow Teardowns:** When `Inspicado MCP` ([inspicado-mcp.md](references/inspicado-mcp.md)), `Nicelydone MCP`, `Refero.design`, or `Kombai Gallery` is connected or targeted via web reference lookup, inspect real production web screens for the target archetype through the shared [reference research](references/reference-research.md) step. Inspect actual responsive states and carry the structural lesson, not the brand styling, into the brief-led shortlist and concepts.
- **Interactive Widget Behavior:** When a page adds or replaces a non-trivial interactive control or flow (search or command menu, filterable index, booking or RSVP step, inline edit, carousel or lightbox, undo, or multi-step form), run [interaction research](references/interaction-research.md) to settle states, keyboard/focus behavior, motion, exact copy, and what to skip before writing code; keep [reference research](references/reference-research.md) primary for whole-site direction.
- **Extract Structural Anatomy, Not Branding:** Note what secondary metadata (timestamps, status badges, tabular counts, hairline dividers), filter controls, empty states, and disclosure patterns make the interface credible and scannable.
- **Plan Section Pacing Variance:** Map how consecutive sections on a primary route will vary in geometry and density (e.g., alternating an asymmetric split hero with a compact tabular index, a dark-surface editorial spotlight, and a variable-span bento grid) rather than repeating identical 3-column card rows.

## Read the design problem

Summarize the design problem in a few concrete statements:

- what kind of site this is and what visitors need to accomplish;
- who must trust, understand, or enjoy it;
- what the content naturally emphasizes;
- which brand or source characteristics carry meaning;
- which usability, accessibility, sector, or performance constraints shape the expression;
- which weaknesses or generic tendencies the new direction should correct.

Avoid style labels without interpretation. If a brief says “premium,” “playful,” “editorial,” or names another site, translate that signal into relevant choices for this audience and content.

## Set the expressive range

Choose a level for each dimension and explain it in site-specific terms:

- **Composition:** orderly to highly varied — symmetry, overlap, rhythm, section changes, and use of negative space.
- **Motion:** quiet to expressive — feedback, entrances, scroll behavior, and transitions justified by the content.
- **Density:** spacious to information-rich — how much content appears together and how quickly visitors can scan it.

Set each level from the strongest signal in the brief:

| Dimension | Toward the lower end when… | Toward the upper end when… | Why |
| --- | --- | --- | --- |
| Composition | Visitors complete tasks or compare items (booking, pricing, timetables, documentation), or most pages are repeated records | The site sells a point of view or portfolio, has few routes, and its identity is distinctive | Variation costs scanning speed; spend it where the visitor came to be persuaded, not to find something |
| Motion | The audience is task-focused, includes many older or motion-sensitive visitors, or the performance budget is tight | Motion explains a product, process or sequence, the identity is kinetic, or the site's job is the impression (a portfolio, a place, food, an event): there the scroll itself can be smoothed to carry scroll-linked staging ([smooth scroll](../astro-site-design/references/smooth-scroll.md)) | Motion that neither explains nor gives feedback is load and distraction; reduced-motion behaviour is required at every level |
| Density | There are few high-value actions and the copy carries the brand | Visitors scan many comparable items (schedules, catalogues, data, listings) | Density should match the scanning task: spacious layouts slow comparison, dense ones bury a single message |

### Record the motion tier

Record the motion approach when motion shapes the architecture or brief:

`- **Motion Tier:** impression | custom | editorial | task — "<the client's words or architectural rationale>"`

| Tier | Choose it when | What the site then carries |
| --- | --- | --- |
| `task` | The visitor came to complete a task quickly (call, book, lookup, directory) and motion is purely feedback | Quiet CSS transitions only. Native scroll and ordinary page navigation |
| `editorial` | Reading rhythm, tactile reveals, or transitions support an editorial or brand site | World or scroll-linked CSS motion (`animation-timeline: view()`) and subtle `transitionStyle` page changes |
| `impression` | You adopt Baseline's shipped smooth-scroll + crossfade + sticky-track stack | Lenis smooth scroll ([smooth scroll](../astro-site-design/references/smooth-scroll.md)), `[data-interlude]` page transitions, and a sticky pinned scene from [impression motion](../astro-site-design/references/impression-motion.md) |
| `custom` | The brief calls for bespoke expressive motion or utility minimalism outside those presets | Fixed-viewport 2.5D multi-plane parallax (`position: fixed` stage with `clip-path` wipes per `capability-routing.md`), vanilla Three.js/WebGL2 shaders, custom Astro `<ClientRouter />` choreography, or explicit zero-motion starkness |

`impression` is one proven recipe rather than the only expressive architecture. `check:art-direction` validates `Motion Tier` whenever the line is present, and briefs with straightforward or self-evident motion leave the line out without penalty.

### Record the layout grid

Record the layout geometry when a directional grid or freeform stage governs page composition:

`- **Layout Grid:** columns — <where pieces start, by column: labels in 1–3, text from line 4> | intrinsic — <why equal items or one reading column fits> | freeform — <how the full-bleed stage, poster, or utility layout is arranged>`

| Grid | Choose it when | What the pages carry |
| --- | --- | --- |
| `columns` | Asymmetric alignment on shared vertical axes fits an editorial or portfolio sequence | Pieces placed on `.column-grid` (4/8/12 columns, `docs/native-composition.md`) with equal items inside `Grid` or lists |
| `intrinsic` | Pages are directories, catalogues, indexes, documentation, or single reading columns | `Grid`, `Container`, tables, or dense lists without forced asymmetry |
| `freeform` | Opening composition uses fixed parallax stages, Z-sandwiched foreground occlusion, diagonal poster typography, or raw Craigslist-like blocks | Viewport-led staging, `<Container>` overrides, or intentionally unpadded full-bleed surfaces |

`columns` is no longer assumed by default on asymmetric briefs; use `freeform` or `intrinsic` directly whenever the design earns it. `check:art-direction` validates `Layout Grid` whenever the line is present.

When a request needs motion or another specialist capability, follow [capability routing](references/capability-routing.md): keep the chosen surface, combine craft guidance with the correct runtime adapter, and demonstrate actual behavior. Installed Impeccable motion guidance guides craft across browser routes and CSS/WAAPI timelines. Discover external skills only when the installed guidance leaves a concrete gap.

For logo/icon variants or refinement, read [website brand assets](references/brand-assets.md). For a related illustration set or explanatory artwork, read [editorial illustration](references/editorial-illustration.md), which preserves the requested native/vector medium and resolves upstream picture-format defaults for that scope. These are conditional asset tasks, not a new identity workshop on every site.

Use qualitative levels or a small scale as a thinking aid, not as a formula. Accessibility, content volume, audience expectations, and the existing identity can override an aesthetic preference.

## Define the visual system

Read [`references/aesthetic-lanes.md`](references/aesthetic-lanes.md) before defining the visual direction. Select one primary **Aesthetic Lane** (for software and product sites *Technical Systems*, *Product-Led Minimalism*, *Editorial Paper* or *Luminous Futurism*; for organisations, places and makers *Atelier & Craft*, *Civic & Community* or *Club & Fixture*; or *Custom / existing brand* with a rationale) to anchor typography, surfaces, density, and contrast.

Create one coherent direction covering:

Use the concrete defaults and examples below for new or replacement visual work; they give an implementer observable decisions to make and verify. For refinement, preserve calibrated client choices. When the brief or accepted direction conflicts with a default, record the specific exception and rationale instead of silently weakening the recipe. Capability counts alone do not establish visual quality, and illustrative specimens must not invent factual claims.

- **Narrative Metaphor:** A concrete physical or environmental anchor (e.g., "Observatory telescope monitoring storm fronts", "Archival bond paper and letterpress ink"). Explain its concrete effect on composition, imagery, or material treatment and where it stays absent. Never use it to override functional semantics or faithful brand assets.
- **Aesthetic Lane:** Selected lane and specific site adaptations.
- **Typography roles and rationale:** Display and body pairing from fonts the project can legally and reliably serve.
- **Palette and physics (look beyond warm beige or dark slate + neon):** Explore the full spectrum driven by the subject: bold chromatic color-blocking, deep roast/forest/ink/marine darks, cool architectural stone or silver, sunlit pastels, crisp gallery light, or high-contrast stark black-on-white utility. Avoid defaulting to warm cream + terracotta or dark slate + neon purple glow unless the brief specifically calls for them. Define clean `:root` contrast hierarchy, 3-tier surfaces (`--color-page`, `--color-surface`, `--color-elevated` / `.surface-elevated`) where surfaces step in tone, borders (`--color-border`, `--color-border-strong`), and corner treatment.
  - **Structural vs. interactive color separation:** assign each color role either to read-only structure or to interactive actions, never both, so static pills, badges, and borders do not imitate clickable controls.
- **Typography discipline (2 font families, 3 body sizes, clean headings):**
  1. *Display & Body pairing (`--font-display`, `--font-body`)* — Use at most 2 font families: 1 versatile sans family across weights, or 2 complementary faces matching the subject rather than defaulting to display serif + generic sans. Keep tight display tracking (`-0.02em` to `-0.05em`) and compressed leading (`0.95–1.08`), lock at most 3 distinct body font-size steps below the hero (allowing a 4th step only on dense dashboards or multi-column data tables; the above-the-fold hero `<h1>` and navbar brand wordmark sit outside this limit at genuine architectural scale), keep paragraphs and body lists at one consistent scale (`<= 65ch`), use sentence case for UI labels, and keep text `>= 13px` (`0.8125rem`) above the fold.
  2. *Inline Editorial Contrast Accent (`.font-accent` / `--font-accent`)* — Omitted by default. Keep headlines whole without `<br><em>` italic splits inside headings. Only introduce an italic accent if an established brand voice explicitly specifies it, used cleanly in one coherent way rather than sprinkled sporadically (`audit:composition` flags sporadic `accent-word` splits).
  3. *Numbers & Monospace (`--font-mono` + `.tabular-nums`)* — Do not add a 3rd monospace font for prices, timers, dates, or counts: apply `.tabular-nums` (`font-variant-numeric: tabular-nums`) to the body font. Reserve monospace strictly for code, documentation, terminal tools, or literal machine-printed artifacts shown in client material.
  4. *Zero decorative UI chrome:* Start sections directly with `<h1>` or `<h2>`. Omit `.eyebrow-telemetry` pre-heading kickers and tracked `ALL CAPS` micro-labels unless carrying a concrete user-needed datum; omit decorative non-interactive chips, badges, or category tags of any shape (rounded or square) above headings, over images, or inside cards; omit decorative `01`/`02` numbering, `"LIVE"` dots, `"SCROLL"` cues, nested card-in-card boxes, and automatic primary+secondary button pairs.
- **Opening format (decide per page archetype, before the hero):** Skip a marketing hero completely on news front pages, blogs, directories, dashboards, analytics consoles, documentation, schedules, price lists, utility tools, and minimalist resumes/CVs: open directly into the masthead, live content index, workspace, or typographic sheet without pushing primary content below a banner. Write `Opening: content` or `Opening: hero` in each page brief (`new-site-workflow/references/discovery-and-content.md`). On hero-led pages (brands, products, storefronts, events, portfolios, stories), abandon the `50/50` split hero template and omit bottom 3-4 column KPI/spec strips. Let `<h1>` and the lead visual command the full width, center, or depth of the viewport (`<= 25` words of supporting copy and one primary CTA or immediate interactive canvas), choosing or inventing spatially distinct openings such as:
  1. *Centered monumental headline + wide interactive stage* — A wide `<h1>` (`70%–92%` viewport, with optional inline visual token between words) over a wide live workbench, live-coded `.ui-specimen` console, or preview above the fold.
  2. *Full-bleed photographic or living-canvas takeover* — Edge-to-edge (`min-height: 100dvh`) photography, portrait, or interactive Three.js/WebGL shader bleeding to `y = 0` behind a borderless header, with clean negative space so text hits effortless contrast without muddy full-screen dark scrims.
  3. *Layered depth & Z-sandwiched foreground occlusion* — Giant display lettering (`clamp(3.5rem, min(11vw, 18dvh), 11rem)`) sandwiched between a full-bleed background scene (`z-scene`) and transparent foreground cutout (`z-mid` / `z-near`), paired with hidden chrome at `p = 0` (`capability-routing.md`).
  4. *Wall-to-wall poster or corner-to-corner choreography* — Tightly stacked oversized poster type over chromatic color-blocking, top-edge painterly gradients, or diagonal corner-to-corner tension.
  5. *Direct utilitarian or typographic statement* — Bare type-and-link clarity with minimal ornamentation where speed, density, or stark honesty IS the point.
- **Sustain ambition below the fold and polish the primary task:** Carry the opening screen's conviction, surface craft, and interactivity all the way to the footer instead of collapsing into generic 3-column card rows after screen one. Alternate pacing, scale, and geometry across consecutive sections by content weight ([distinctive direction](references/distinctive-direction.md)), keep at most one primary CTA button per content section unless a distinct second workflow genuinely exists, and inspect the page's primary conversion or task flow closely at desktop and narrow viewports.
  - **Purpose reads before style:** when a signature moment or interactive stage competes with immediate comprehension, move it behind or around the primary message so visitors understand the offer before exploring the stage.
  - **Asymmetric polish on the primary control:** invest extra browser iteration in the page's single primary task or conversion control, including its mobile scroll and sticky behavior, before polishing secondary sections.
- **Signature header & navigation archetype:** Select the header treatment that best fits the opening composition: keep desktop navigation on one compact line with strong brand/wordmark hierarchy, or leave the opening screen completely bar-free on full-bleed / 2.5D covers. Record as `- **Header:** capsule | hairline | bar | world | minimal | overlay | none — <rationale or inventory object>` when specifying a shared site chrome: `minimal` (plain single-line wordmark + text links), `overlay` (bar-free transparent corner anchors revealing on scroll), `none` (frameless poster/cover opening), `capsule`, `hairline`, `bar`, or `world` (built like an object from a tactile world). `check:art-direction` validates `Header` whenever the line is present.
- **Asset generation pre-flight rule:** Generated expressive imagery must embed the Narrative Metaphor and describe its visible application. Functional icons, factual diagrams, and faithful brand assets are exempt: preserve their meaning. Merely appending the metaphor to a generic prompt is not compliance. Avoid unsupported generic requests such as "modern clean tech", "AI network", or "glowing futuristic background".
- **Interaction and motion character:** Feedback, transitions, and reduced-motion behavior.
- **Navigation, hero, editorial flow, and calls to action:** Core page family layouts.
- **Site-specific anti-patterns:** 2-3 visual cliches to avoid for this specific site.

Do not impose a universal anti-pattern list. A centered hero, card grid, serif, subdued neutral palette, asymmetry, or animation can all be correct when the content and identity justify them. Require a reason for repeated motifs and decorative elements.

Do not invent facts, testimonials, clients, metrics, team members, or pseudo-real stock content to make a composition feel complete. Use real material, honest editorial drafts, or clearly marked placeholders whose shape matches expected content.

## Explore enough to make a choice

When the brief supports substantially different directions, develop two or three compact concepts and compare them against audience fit, brand continuity, content fit, accessibility, maintainability, and distinctiveness. Select one direction, or present the choice to the user when the directions differ in lane, hero strategy or density. When you select, choose for distinctiveness and fix the bolder concept's gaps rather than falling back on the safest one; see the selection step in [design iteration](references/design-iteration.md).

For a new site, significant overhaul or replacement visual world, read [references/design-iteration.md](references/design-iteration.md) before starting concepts. It holds the review loop (`npm run design:review` for HTML/browser concepts and live Astro routes with element-pinned, region-drag and copy-diff comments), the side-by-side comparison of two or three structurally distinct directions, and honest efficiency measurement. Reuse a settled review direction rather than repeating discovery. Same-agent work is complete; another agent/handoff is optional.

Use mood boards, community `DESIGN.md` references (`designmd-mcp` / [designmd.ai/explore](https://designmd.ai/explore)), `Claude Design`, or generated visual studies to execute the selected concept approach ([reference research](references/reference-research.md) shares public/local sources without an app or MCP dependency). When a tool emits a `DESIGN.md` file, store it under `audit/visual-concepts/<concept-name>/DESIGN.md`, review its provenance and intent, translate selected decisions into native CSS tokens, run `npm run design:tokens`, and inspect `/_styleguide`. Treat generated images as design references until the user intends them as production assets, and record third-party asset provenance and usage constraints.

### Redesigns, overhauls, and refining an existing site

When overhauling, layer-switching, or refining an existing Baseline site or visual migration, read [references/redesign-and-overhaul.md](references/redesign-and-overhaul.md). Core invariants that always hold: distinguish refinement vs overhaul vs replacement world; keep all concept sources/renders under `audit/visual-concepts/<concept>/`; check recorded owner bans (`PRODUCT.md`, `DESIGN.md`, `Site Anti-Patterns`) before concepts and pass them to reviewers; load replacement directions as ordered `@layer components` stylesheets (never nested `@layer components.direction`); and never overwrite production files or content wholesale from a rehearsed copy.

## Produce the handoff

> [!CAUTION]
> **ART DIRECTION GATE:**
> Follow the canonical visual implementation gate in `AGENTS.md` (*Before client-specific visual implementation* on the EmDash foundation, *Shared design authority* on generated static sites). Save the complete record before site-specific visual implementation and run `npm run check:art-direction -- --require-record`. To write or replace the record manually, find the line that is exactly `## Art Direction Record`, not the first place the words appear: one trial's script matched a mention in the gate paragraph and pasted the record into the middle of a sentence. `npm run design:tokens -- --write-record` only scaffolds a generic 5-field lane-defaults stub carrying `LANE_DEFAULTS_MARKER` (overwriting any existing record and failing `--require-*` until replaced with site decisions and the marker removed). The gate covers all visual implementation, not only templates and components. Its documented scoped exceptions permit infrastructure fixes and isolated concept studies. The CLI/CI validate structure and changed-file exceptions; they do not block writes or prove decision quality.

Use an adopted `PRODUCT.md` as brief evidence when present, and identify the selected `DESIGN.md` or concept reference when used. Keep the brief, larger visual reference and implemented CSS distinct; do not copy the gate record into competing documents. Write the Art Direction Record directly in `AGENTS.md` using this exact markdown schema:

```markdown
## Art Direction Record
- **Aesthetic Lane:** [Technical Systems | Product-Led Minimalism | Editorial Paper | Luminous Futurism | Atelier & Craft | Civic & Community | Club & Fixture | Custom / existing brand — rationale]
- **Narrative Metaphor:** [Physical/environmental anchor; concrete application and boundaries]
- **Typography Pairing:** Display: [Font family], Body: [Font family] (add `Utility: [Font family]` only when a World picture shows small lettering made another way, chosen from a specimen sheet in `audit/world/faces.md` so `validateFaces` passes; rationale and reliably served weights)
- **Token Physics:**
  - Canvas: [Color / texture]
  - Action/Accent: [Color role]
  - Borders: [Hairline 1px / 8px radius / pill / sharp]
  - Spatial Density: [Compact / Standard / Spacious]
- **Site Anti-Patterns:** [First concrete ban; second concrete ban; optional third ban]
- **Motion Tier:** [optional: task | editorial | impression | custom — "<client words or architectural rationale>"]
- **Layout Grid:** [optional: columns — column starts | intrinsic — reason | freeform — stage/layout structure]
- **Header:** [optional: capsule | hairline | bar | world | minimal | overlay | none — rationale]
- **Governing Idea:** [for a new direction: what makes the site unmistakable and the structural choices it decides]
- **Signature Moments:** [for a new direction: per page archetype, the opening moment and capability that delivers it]
- **References:** audit/references/references.md [for a new direction; once named, every check:art-direction run validates the file]
- **Decisions:**
  - Look. Easy: [generic sector default]. Ours: [what this site does]
  - Feature. Easy: [generic sector default]. Ours: [what this site does]
  - Content. Easy: [generic sector default]. Ours: [what this site does]
- **World:** [optional, for tactile/craft/place briefs using world-building.md: omit for stark utility, software, pure typography, or bespoke 2.5D/WebGL briefs]
  - Source object: [the physical anchor and picture showing it]
  - Sources: [`<file>`: `<what it shows>` -> `<what the site builds from it>`, when using audit/world/ sources]
  - Inventory: [three or more entries]
  - Objects: [per page, what each section is staged as]
  - Surfaces: [materials and `[data-ground]` rules]
  - Type: [display treatment, reading face, largest size]
  - Motion: [motion notes and any `@keyframes` names]
  - Photographs: [frames and `data-tone` treatment]
  - Feature: [the working feature, job and material]
- **Settled Treatments:** [optional; added as the owner settles sections: nested "<component>: <treatment> (owner, <date>)" entries]
```

### Agent-First Token Calibration Protocol (`npm run design:tokens` & `/_styleguide`)

When translating the Art Direction Record into `src/styles/global.css`:
1. Seed the closest canonical Aesthetic Lane preset with `npm run design:tokens -- --init-client --lane <lane-id>` (or `--lane <lane-id> --write`, after inspecting available lanes via `npm run design:tokens -- --list-lanes`). The three organisation lanes (`Atelier & Craft`, `Civic & Community`, `Club & Fixture`) have no built-in preset: seed those with `--init-client --lane neutral` plus `--type-scale` and `npm run design:world -- palette <folder>`, then customize brand hues, typography stacks, and spatial density directly in `src/styles/global.css`. For a dark-ground site, older stylesheets with a `Contract gap`, or atmospheric/textured grounds needing `@contrast-pair` or `specimenTokens`, read [token handoff](references/token-handoff.md) (`--seed-accent` refuses dark grounds).
2. Run `npm run design:tokens` (and `npm run test:design`) to verify that all required `@theme`, `:root`, and `[data-surface="dark"]` tokens are present, fluid `clamp()` scales have valid min/max bounds, and all built-in WCAG AA relative luminance contrast pairs, named `[data-ground]` pairs, and `@contrast-pair` declarations pass across light and dark surfaces.
3. Open `/_styleguide` in development (`npm run dev`) to inspect typography, semantic color swatches, native controls, `<Container breakout>`, `<Card>`, and galleries across mobile and wide viewports via Vite HMR.

The record should constrain implementation without prescribing every CSS value. `astro-site-design` turns it into tokens, components, responsive rules, and reviewed pages.

## Review the direction

Before handing off, test the proposal:

- Does the governing idea make this site unmistakable for its subject and drive at least three concrete structural choices?
- Run `npm run design:look` on the served pages (`audit/look/look.md`) and `npm run audit:composition -- --base <origin> --routes <routes>`: treat structural legibility and resolution failures (`soft-photo`, `text-collision`, `text-cut`, `text-squeezed`, `text-tiny`, `text-unreadable`, `text-covered`, `text-against-edge`, `placeholder-text`) as hard gates to fix cleanly, and evaluate advisory findings (`bare-page`, `kicker-openings`, `split-openings`, `even-rhythm`, `accent-word`) against what the brief actually calls for.
- Cover the logo: would replacing the logo and accent color let it pass for an unrelated generic site? Default habits (eyebrow labels above headings, italic headline splits, bottom hero stat strips, 3-column card rows, warm beige + terracotta, dark slate + neon) read as templated regardless of color.
- Does typography discipline hold cleanly across viewports (2 font families max, at most 3 body sizes below the hero, zero `< 13px` text above the fold, real contrast across surfaces)?
- Does the hierarchy support visitor tasks and realistic content lengths?
- Can the direction repeat across all page archetypes without every section using the same composition?
- Do typography, color, imagery, shape, and motion feel like one system?
- Can it remain legible, operable, responsive, and respectful of user preferences?
- For a redesign, is it clear what recognizable character is preserved and what is intentionally improved?

Resolve every check above that fails before broad implementation. Cosmetic variation alone does not make a direction distinctive.

## Engineering verification loop

Run the verification sequence in the site's `AGENTS.md` (*Verify and hand off* on the EmDash foundation, *Verification and release* on generated static sites) before handoff; `new-site-workflow` holds the full sequence and its reasons. Check each command against `package.json` first, and do not add CMS tooling to satisfy an unavailable command.
