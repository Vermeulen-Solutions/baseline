---
name: site-art-direction
description: Turn a site brief, content structure, brand assets, and visual evidence into a distinct art direction before Astro implementation. Use for new public sites, redesigns, migrations, and requested website logo/icon or illustration work; leave CMS architecture and frontend mechanics to their specialist skills.
---

# Site art direction

Define what the site should look and feel like before applying the direction across Astro templates. Let the brief take the site anywhere its subject earns, from stark utility to editorial print to tactile craft worlds or interactive 2.5D/WebGL scenes.

## When to read which reference

Open only the references matching the current step (typically 1 workflow, 1 specialist, and at most 3 reference files in context at once) so session context stays lean.

| Read when | Reference |
| --- | --- |
| Every new site, direction, or substantial overhaul (8+ candidates, 3+ above the bar) | [references/reference-research.md](references/reference-research.md) |
| Choosing the governing idea, object-as-content rules, signature moments, pacing | [references/distinctive-direction.md](references/distinctive-direction.md) |
| `Atelier & Craft`, `Civic & Community`, or `Club & Fixture` briefs building a tactile world (`npm run design:world`) | [references/world-building.md](references/world-building.md) |
| Selecting a starting Aesthetic Lane seed | [references/aesthetic-lanes.md](references/aesthetic-lanes.md) |
| Serving `npm run design:review`, comparing concepts, settling one section | [references/design-iteration.md](references/design-iteration.md) |
| Overhauling, refining, or redesigning an existing built site | [references/redesign-and-overhaul.md](references/redesign-and-overhaul.md) |
| Dark-first grounds (`--set`), `Contract gap` CSS, `@contrast-pair`, or `specimenTokens` | [references/token-handoff.md](references/token-handoff.md) |
| Scoring screen-by-screen `audit/look/look.md` after building | [references/scorecard.md](references/scorecard.md) |
| Adapting prompt libraries, `DESIGN.md` systems, or HTML templates (`design:prompt-check`) | [references/external-prompt-adaptation.md](references/external-prompt-adaptation.md) |
| Inspecting UX flow teardowns via Inspicado MCP | [references/inspicado-mcp.md](references/inspicado-mcp.md) |
| Building or replacing a non-trivial interactive widget or flow (search, filter, booking, inline edit, lightbox, undo) | [references/interaction-research.md](references/interaction-research.md) |
| Bespoke motion, illustration, charts, editable vectors, 3D, or video | [references/capability-routing.md](references/capability-routing.md) |
| Logos, marks, favicons, brand assets, or original editorial illustrations | [references/brand-assets.md](references/brand-assets.md), [references/editorial-illustration.md](references/editorial-illustration.md) |
| Checking Good-vs-Bad contrast pairs for the Art Direction Record, `Decisions` (`Easy` -> `Ours`), or `Signature Moments` | [examples/art-direction-contrast.md](examples/art-direction-contrast.md) |

`DESIGN.md` is auxiliary reference material (`AGENTS.md` owns the Art Direction Record, `src/styles/global.css` owns CSS tokens). External MCP catalogs (`designmd-mcp`, `Inspicado`, `Nicelydone`) and component registries enter only when connected and never block work when absent.

## Inputs and reference research

Read the brief (`PRODUCT.md` when present), audience/task evidence, route inventory, real copy, imagery, brand assets, and visual references. Reuse `new-site-workflow` outputs instead of repeating settled discovery. Do not invent facts, testimonials, clients, metrics, team members, or pseudo-real stock content: missing proof calls for an honest alternative or omitted section.

For every new site, new direction, or overhaul, complete [reference research](references/reference-research.md) before concepts: decompose the brief into 3 to 5 literal visible traits with cross-field analogs, find at least eight candidates, capture them, score each on one card, select at least three above the bar (including at least one live kinetic showcase benchmark from `https://gsap.com/showcase/` or a motion gallery when `Motion Tier` is `impression`), reconcile brief adjectives against any owner-supplied references under `### Brief vs. references`, and measure at least one selected real site (including the kinetic benchmark on `impression`) with `npm run design:world -- digest` (plus `layers` on layered craft worlds), verified by `npm run check:art-direction -- --require-record --require-references`. Use `npm run design:review` for the side-by-side comparison of two or three structurally distinct directions before broad implementation (on `Motion Tier: impression`, fold direction comparison directly into two live Astro variants inside the Stage 4.5 Kinetic Sandbox with live `--motion-*` Tune sliders rather than standalone HTML `audit/visual-concepts/`). Then read [distinctive direction](references/distinctive-direction.md) to name the **governing idea** and record at least three `Decisions` (`Easy: ... Ours: ...`).

### Creative Mode (Stages 4–5)

During Stages 4 and 5, work in **Creative Mode** rather than defensive checklist compliance: anchor every visual decision in the brief, the measured `digest` numbers (including `## Motion runtime` and a wheel-sweep dissection of the kinetic benchmark), structural opening and pacing divergence via `npm run design:layout -- --avoid <prior-ids>`, real photography, atmospheric `<AmbientVideo>`, token-coupled `<ShaderSurface>`, and foreground cutouts (`npm run design:craft -- aperture --mode room`), plus a five-act page-wide Motion Thesis on `Motion Tier: impression` sites (`SplitText` + curtain opening and scroll-out handoff, full-bleed `100svh` multi-plane flagship kinetic stage, supporting scroll cadence and floating `IndexList` plates across lower sections and secondary routes, `Flip` / `pointerTo` interactive states, and an art-directed Act V Closing Curtain under one `CustomEase`). `npm run audit:composition` enforces only hard legibility and photo-resolution floors by default, keeping layout-style advisories behind `--editorial-hints` so distinct layouts are never flattened into one five-section ledger.

### Owner craft instincts (non-motif)

When `PRODUCT.md` names an owner craft instincts path under `Operating Context` (for example `~/.baseline/craft-instincts.md`) or `~/.baseline/craft-instincts.md` exists on the machine, read it before concepts and reviews as an evaluation lens alongside the site brief. Keep only reusable craft and ergonomics sensibilities there — density tolerance, card-chrome restraint, copy tells, mobile legibility habits, and motion restraint — split into `Confirmed` and `To confirm` (`[guess]`) sections. Never put client palettes, font pairings, signatures, or layout motifs into that file: every site derives its own visual world from its brief and references so sibling sites stay visually distinct.

Scope `world-building.md` to tactile, hospitality, craft, venue, heritage, or club briefs (`Atelier & Craft`, `Civic & Community`, `Club & Fixture`), gathering numbered contact sheets in one batch with `npm run design:world -- search "<thing1>; <thing2>; <thing3>; <thing4>" --source all` and choosing faces from `npm run design:world -- faces`; `check:art-direction -- --require-references` checks `World`, `Sources`, and `audit/world/faces.md` on those three lanes and on any record that declares a `World` block. Software, utility, documentation, editorial-minimal, brutalist, and bespoke 2.5D/WebGL briefs omit the `World` block cleanly and let typography, proportion, color, and the chosen runtime carry the design.

## Opening format (decide per page archetype, before the hero)

Write `Opening: content` or `Opening: hero` in each page brief (`new-site-workflow/references/discovery-and-content.md`):

- **Content-first (`Opening: content`):** news front pages, blogs, directories, dashboards, docs, schedules, price lists, utility tools, and minimalist CVs open directly into the masthead, live index, or workspace without pushing primary content below a banner.
- **Hero-led (`Opening: hero`):** brands, products, storefronts, events, portfolios, and stories let `<h1>` and the lead visual command full width, center, or depth (centered monumental headline + wide stage, full-bleed photographic/video/shader takeover, layered `[data-z-sandwich]` depth, wall-to-wall poster choreography, or stark typographic statement) instead of defaulting to a `50/50` split hero with bottom KPI strips or caging `<h1>` inside a narrow `<= 35%` sidebar column of a five-cell bordered grid. On `Motion Tier: impression`, scale hero typography to the selected showcase references' measured `digest` display size (`10vw` to `25vw`, or `96px` to `320px` on `1440px` desktop) via `@theme` `--text-display-hero` or `.display-fit` with `--display-fit-max`. Keep supporting copy concise (`<= 25` words when a bold display line leads) and use at most one filled primary CTA button (a second action is a quiet link or outline).



## Define the visual system

- **Palette and physics:** derive color from the subject, brand, or photography rather than defaulting to warm beige + terracotta/vermilion hairline broadsheets or dark slate + purple neon (contrasting against one cliché does not make the other cliché original). Define 3-tier surfaces (`--color-page`, `--color-surface`, `--color-elevated`), `--color-subtle` (`|Lc| >= 45` quiet structural ink), borders, and corner treatment; seed dark-native worlds directly with `npm run design:tokens -- --init-client --lane <lane-id> --dark-first`.
- **Structural vs. interactive color separation:** assign each color role either to read-only structure or to interactive actions so static labels and borders do not imitate clickable controls; one declared passive focal mark or seal hue is permitted when its form and placement stay unmistakably distinct from buttons and links.
- **Typography discipline:** default to at most 2 font families (or 1 versatile sans across weights) and `.tabular-nums` for aligned numbers; add a 3rd monospace or display voice when the brief, code content, or reference world earns it (for example printed bibs, tickets, schedules, or code tools). Use `--text-display*` fluid display tokens (exempt from the prose `2.5` ratio and supporting `cqi` container sizing) for monumental hero or stage lettering. Keep body prose `<= 65ch`, tight display tracking (`-0.02em` to `-0.05em`), and text `>= 13px` (`0.8125rem`) above the fold.
- **Inline Editorial Contrast Accent:** omit `.font-accent` italic splits inside headings by default. Introduce an italic accent only when an established brand voice specifies it, used either once in the page heading or consistently across every heading rather than sprinkled sporadically.
- **Earned labels and chrome:** start plain marketing sections directly with `<h1>` or `<h2>` and skip decorative filler chips, unearned `01 // Services` section counters, fake `"LIVE"`/`"SCROLL"` cues, and nested card-in-card boxes. Keep printed labels, codes, lot numbers, chapter folios, dates, counters, or dotted meta lines whenever they carry real subject data (tickets, programmes, bibs, tables, registers, schedules, or editorial indices); `audit:composition` keeps stylistic layout hints behind `--editorial-hints` so earned chrome never blocks a build.
- **Inline SVG boundary (all lanes):** reserve inline `<svg>` strictly for small UI icons (`<= 24px`), geometric brand marks (`npm run design:craft -- sign`), and real data charts; never hand-code multi-part SVG illustrations of products, hardware, buildings, portraits, or scenes, because synthetic vector drawings flatten craft across every lane. Use real photography, transparent alpha cutouts (`npm run design:craft -- aperture`), two-ink plates (`npm run design:craft -- ink`), or raster/3D renders instead.
- **Purpose reads before style:** when a signature moment or interactive stage competes with immediate comprehension, move it behind or around the primary message so visitors understand the offer before exploring the stage.
- **Asymmetric polish on the primary control:** invest extra browser iteration in the page's single primary task or conversion control, including its mobile scroll and sticky behavior, before polishing secondary sections.
- **Asset generation pre-flight:** generated expressive imagery embeds the Narrative Metaphor and its visible application rather than generic prompts. Functional icons, factual diagrams, and faithful brand assets are exempt.
- **Sustain ambition below the fold:** alternate geometry, scale, and density across consecutive sections by content weight ([distinctive direction](references/distinctive-direction.md)).

### Record the motion tier

Required for every new site or direction at Stage 4 (`--require-references`; optional on `--require-record` alone for older sites):

`- **Motion Tier:** impression | editorial | task | custom — "<client words or architectural rationale>"`

| Tier | Choose when | What the site carries |
| --- | --- | --- |
| `impression` | Flagship studios, agencies, portfolios, product launches, hospitality venues, and brand sites (default for showcase and brand work) | `npm run setup:impression` (`src/lib/motion.ts` + `MotionHead` `2200ms` morph-aware gate + ticker-coupled [smooth scroll](../astro-site-design/references/smooth-scroll.md) `lenis@1.3.28` on by default with `--no-lenis` opt-out + `page-budget.json` `scriptKB: 240`, or `300` with `--webgl`, `gsap@3.15.1` with all plugins free), 1 measured kinetic benchmark from `https://gsap.com/showcase/`, and a 5-act full-page Motion Thesis under one `CustomEase` (Act I monumental `10vw`–`25vw` `SplitText`/curtain arrival + hero scroll-out handoff, Act II full-bleed `100svh` flagship stage proven as 2 live Astro variants in the Stage 4.5 Kinetic Sandbox, Act III supporting scroll cadence + floating `IndexList` across lower sections and secondary routes, Act IV `Flip` / `pointerTo` interactive states, Act V monumental Closing Curtain; see [impression motion](../astro-site-design/references/impression-motion.md)); repaired MPA Cross-Document View Transitions are default, while `--transitions` (`<PageCurtain />` + `<ClientRouter />`), `--webgl`, `--interlude-src`, and `--css-scene` are explicit flags |
| `editorial` | Long-form publications, essays, monographs, and reading-led stories | CSS scroll-linked motion (`animation-timeline: view()`) and subtle `SiteShell transitionStyle`, native scroll |
| `task` | Utilities, documentation, directories, dashboards, schedules, and forms | Quiet CSS feedback transitions, native scroll |
| `custom` | Bespoke fixed-stage 2.5D parallax, WebGL/Three.js worlds, or stark zero-motion manifestos | Custom runtime or zero-motion architecture per [capability routing](references/capability-routing.md) |

### Record the layout grid

Record when a directional grid or freeform stage governs composition (naming this site's own column track ranges rather than copying one stock rail):

`- **Layout Grid:** columns — <column track ranges per role> | intrinsic — <why equal items or reading column fits> | freeform — <stage/poster/utility layout>`

### Signature header & navigation archetype

Keep desktop navigation compact and single-line (or bar-free on full-bleed / 2.5D covers). Record when specifying shared site chrome:

`- **Header:** capsule | hairline | bar | world | minimal | overlay | none — <rationale or inventory object>`

## Redesigns and overhauls

Read [references/redesign-and-overhaul.md](references/redesign-and-overhaul.md): distinguish refinement vs. overhaul vs. replacement world, store concepts under `audit/visual-concepts/<concept>/`, check recorded owner bans (`PRODUCT.md`, `DESIGN.md`, `Site Anti-Patterns`), load replacement directions as ordered `@layer components` stylesheets, and preserve existing routes and content.

## Produce the handoff

> [!CAUTION]
> **ART DIRECTION GATE:** Save the complete record before site-specific visual implementation and run `npm run check:art-direction -- --require-record`. Save it directly in `AGENTS.md` on the line that is exactly `## Art Direction Record`. `npm run design:tokens -- --write-record` writes only a stub carrying `LANE_DEFAULTS_MARKER` (failing `--require-*` until replaced).

```markdown
## Art Direction Record
- **Aesthetic Lane:** [Technical Systems | Product-Led Minimalism | Editorial Paper | Luminous Futurism | Atelier & Craft | Civic & Community | Club & Fixture | Custom / existing brand — rationale]
- **Narrative Metaphor:** [Physical/environmental anchor; concrete application and boundaries]
- **Typography Pairing:** Display: [Font family], Body: [Font family] (add `Utility: [Font family]` only when a World picture shows small lettering made another way, chosen from `audit/world/faces.md`)
- **Token Physics:**
  - Canvas: [Color / texture]
  - Action/Accent: [Color role]
  - Borders: [Hairline 1px / 8px radius / pill / sharp]
  - Spatial Density: [Compact / Standard / Spacious]
- **Site Anti-Patterns:** [First concrete ban; second concrete ban; optional third ban]
- **Motion Tier:** [required at Stage 4: impression | editorial | task | custom — "<5-act Motion Thesis & signature CustomEase on impression, or tier rationale>"]
- **Layout Grid:** [optional: columns — track ranges | intrinsic — reason | freeform — structure]
- **Header:** [optional: capsule | hairline | bar | world | minimal | overlay | none — rationale]
- **Governing Idea:** [for a new direction: what makes the site unmistakable]
- **Signature Moments:** [for a new direction: per page archetype, opening moment and capability]
- **References:** audit/references/references.md [validated by check:art-direction once named]
- **Decisions:**
  - Look. Easy: [generic sector default]. Ours: [what this site does]
  - Feature. Easy: [generic sector default]. Ours: [what this site does]
  - Content. Easy: [generic sector default]. Ours: [what this site does]
- **World:** [required for Atelier & Craft, Civic & Community, Club & Fixture using world-building.md; omit for non-tactile lanes]
  - Source object: [physical anchor and picture]
  - Sources: [`<file>`: `<what it shows>` -> `<what the site builds>`]
  - Inventory: [three or more entries]
  - Objects: [per page, what each section is staged as]
  - Surfaces: [materials and `[data-ground]` rules]
  - Type: [display treatment, reading face, largest size]
  - Motion: [motion notes and `@keyframes` names]
  - Photographs: [frames and `data-tone` treatment]
  - Feature: [working feature, job and material]
- **Settled Treatments:** [optional; "<component>: <treatment> (owner, <date>) -> `audit/settled/<slug>.md`"]
```

### Token calibration (`npm run design:tokens` & `/_styleguide`)

1. Seed the closest lane preset via `npm run design:tokens -- --init-client --lane <lane-id>` (organisation lanes `Atelier & Craft`, `Civic & Community`, and `Club & Fixture` seed from `--lane neutral` plus `--type-scale` and `npm run design:world -- palette <folder>`). See [token handoff](references/token-handoff.md) for dark grounds, `Contract gap` CSS, `@contrast-pair`, or `specimenTokens`.
2. Run `npm run design:tokens` and `npm run test:design` to verify token completeness, fluid bounds, and WCAG AA contrast pairs across surfaces and `[data-ground]` rules.
3. Inspect `/_styleguide` in `npm run dev` before broad page assembly, then run `npm run design:look` and `npm run audit:composition` on served pages. Fix every mechanical floor finding (`soft-photo`, `text-collision`, `text-cut`, `text-squeezed`, `text-tiny`, `text-unreadable`, `text-covered`, `text-against-edge`, `placeholder-text`), and evaluate advisory signals against the brief and accepted concept.

Run the verification sequence in `AGENTS.md` before handoff (checking each command against `package.json` first).
