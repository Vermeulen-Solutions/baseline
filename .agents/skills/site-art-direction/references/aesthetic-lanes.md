# Aesthetic Lanes Reference

When setting art direction for a site or landing page, choose a primary lane from the seven starting profiles below (four for software and product sites, three for organisations, places and makers), or **Custom / existing brand — rationale**. These profiles are hypotheses, not sector rules or universal coverage. Brief, real brand evidence, accessibility, language coverage, and user tasks override their sample fonts, palettes, radii, and anti-patterns.

The four lanes below each have a `design:tokens` preset (`--lane <lane-id> --write`). A preset is a seed that makes the contrast pairs pass on the first run; it is not the site's palette or its type. [World building](world-building.md) applies to these lanes as it does to the three for organisations: set the ground and the accent from the colours `npm run design:world -- palette <folder>` reads off the client's own material, and choose the display face by looking, from a specimen sheet (`npm run design:world -- faces <kind> --text "<the site's display line>"`). Three of these lane characters are the looks generated pages reach for whatever the client: Editorial Paper's warm paper with a display serif and a terracotta accent, and the near-black ground with one bright accent associated with Technical Systems and Luminous Futurism (note that the `design:tokens` presets for Technical Systems and Luminous Futurism seed a daylight light `--color-page` with dark `[data-surface="dark"]` bands so default contrast pairs pass; building a dark-first ground requires [token handoff](token-handoff.md)). World building's "Write the decisions down" names both as the easy version. A direction that still has its lane's seed ground, sample face and sample accent together is the preset, not a direction: the colours and faces each lane names below are examples of the kind of answer.

---

## 1. Technical Systems

High-density instrument panels, telemetry readouts, terminal precision, and industrial laboratory clarity. Ideal for developer tools, real-time data feeds, fintech infrastructure, and engineering platforms.

- **Narrative Anchors:** Radar sweeps, space observatory telemetry, server racks, high-precision laboratory calipers, airfield instrument HUDs.
- **Typography:**
  - *Display / Metrics:* Character examples like monospace (`JetBrains Mono`, `Geist Mono`, `IBM Plex Mono`). Several of these (`JetBrains Mono`, `Space Grotesk`, `Inter`) are in `design-world.mjs`'s from-memory shortlist: include one on a `design:world -- faces` specimen sheet beside open alternatives rather than picking it unviewed.
  - *UI Labels:* Crisp geometric or neutral sans (`Space Grotesk`, `Inter` as character examples; verify via specimen sheet).
  - *Details:* Uppercase tracking (`0.06em` to `0.12em`), small font steps (11px–13px) for data tags and metadata.
- **Color Physics:**
  - *Canvas:* Dark slate or charcoal foundations (`oklch(16% 0.01 260)` to `oklch(22% 0.015 260)`) when building dark-first via [token handoff](token-handoff.md); the `--lane technical-systems` preset seeds a daylight `--color-page` (`oklch(98.5% ...)`) with dark `[data-surface="dark"]` bands.
  - *Borders:* Hairline 1px zinc/slate rules (`oklch(32% 0.01 260)`).
  - *Accents / Status:* High-visibility functional colors — phosphor amber (`oklch(75% 0.18 65)`), telemetry green (`oklch(78% 0.20 145)`), or radar cyan (`oklch(80% 0.14 210)`).
- **Surfaces & Borders:** Sharp corners (target `0px` or `2px` after adjusting the preset's `0.25rem`/`0.375rem` seed radii), micro-dot or hairline grid overlays, crosshair markers, corner bracket ticks, zero-blur drop shadows.
- **Density:** Compact / High (`--spacing-content: 0.875rem`, `--spacing-grid: 1.25rem`).
- **Layout Grid:** `columns`: tags, units and labels in 1–3, readouts and text from line 4, hairline rules on the column lines.
- **Header:** `bar`: an exposed multi-cell bar with hairline cells, and a telemetry strip only when there is real status to show.
- **Type scale:** `minor-third` (the preset writes it): compact steps for dense readouts.
- **Anti-Patterns:** Pastel gradients, soft pill buttons with 9999px radius, playful bouncy motion, vague stock photos of people in glass offices.

---

## 2. Product-Led Minimalism

Quiet, confident clarity with high functional readability, purposeful negative space, and crisp micro-interactions. Ideal for modern SaaS, productivity apps, creator tools, and professional utilities (e.g. Linear, Stripe, Apple).

- **Narrative Anchors:** Architectural drafting tables, Swiss mechanical watch faces, precision optical lenses, uncluttered studios.
- **Typography:**
  - *Display & Body:* Modern grotesque sans (`Inter Display`, `Geist`, `Plus Jakarta Sans`, `SF Pro` as character examples; `Inter` and `Plus Jakarta Sans` are in the from-memory set, so pick from a `design:world -- faces` specimen sheet rather than from memory).
  - *Details:* Subtle negative tracking on large display headings (`-0.02em` to `-0.03em`), neutral letter spacing on body copy.
- **Color Physics:**
  - *Canvas:* Clean optical white (`oklch(99% 0.002 240)`) or deep neutral dark (`oklch(14% 0.01 250)`).
  - *Surfaces:* Pure flat planes with crisp 1px borders (`rgba(0, 0, 0, 0.08)` on light, `rgba(255, 255, 255, 0.1)` on dark).
  - *Accents:* Purposeful, restrained single accent (e.g. cobalt blue, neutral graphite, or deep indigo).
- **Surfaces & Borders:** Balanced rounded corners (`6px` to `10px` radius), multi-layered soft drop shadows to create a lifted feel, zero gratuitous noise.
- **Density:** Standard (`--spacing-content: 1.25rem`, `--spacing-grid: 1.75rem`).
- **Layout Grid:** `columns`: heading and lead in 1–7, the product shot from line 7 to the edge; a set of equal features stays on `Grid` inside one placed block.
- **Header:** `capsule`: the floating capsule on a solid lifted surface with a 1px border, no backdrop blur.
- **Type scale:** `major-third` (the preset writes it).
- **Anti-Patterns:** Cluttered tables without visual hierarchy, busy decorative badges, heavy neon glows, dither patterns.

---

## 3. Editorial Paper

Swiss editorial craftsmanship meets technical journalism. Rich typography, physical ink texture, and deep intellectual authority. Ideal for publications, research institutions, bookshops, longform content, law/consulting firms, and architecture studios.

- **Narrative Anchors:** Broadside newspapers, unbleached cotton bond paper, letterpress ink bleed, bookbinding, archival library indices.
- **Typography:**
  - *Display:* A face whose construction matches how this publication, firm or shop letters its own things (its masthead, its covers, its letterhead, its door plate), chosen from a specimen sheet by looking. A high-contrast transitional or modern serif is one answer, right when that lettering is one. `Newsreader`, `Instrument Serif`, `Fraunces` and `Playfair Display` are the faces generated editorial pages name from memory: put one on the sheet beside the others (`--include "<family>"`) before taking it.
  - *Body / UI:* Legible book serifs or clean contrasting grotesque/monospace (`DM Mono`, `Geist Mono`, `Inter`).
  - *Details:* Generous line-height (`1.2` for headings, `1.7` for body); an italic accent once, in the page heading, or as the recorded way of setting every heading.
- **Color Physics:**
  - *Canvas:* The paper this client prints on or the room it works in, read from its covers, pages and photographs. The preset seeds a warm unbleached paper (`#F9F6F0` / `oklch(97% 0.01 85)`); printed paper is white, grey, blue-white, coloured or dark as often as it is cream.
  - *Ink:* Deep carbon black (`#141414` / `oklch(18% 0.01 260)`).
  - *Accents:* One spot colour taken from the client's own printed matter or place (a cover, a spine, a door, the logo). The preset seeds a terracotta; vermilion red (`oklch(58% 0.22 25)`) and forest ink are other spot colours of the kind.
- **Surfaces & Borders:** Hairline solid ink divider rules, sharp square corners (target `0px` radius after adjusting the preset's `0.1875rem`/`0.25rem` seed radii), subtle paper grain texture when the World's sources show paper.
- **Density:** Spacious / Reading-led (`--spacing-content: 1.5rem`, `--measure-reading: 65ch`).
- **Layout Grid:** `columns`: folio and section label in 1–3, text from line 4 at the reading measure, pictures from line 4 to the edge or at full width.
- **Header:** `hairline`: the editorial masthead on an ink rule, numbered only when the order carries information.
- **Type scale:** `perfect-fourth` (the preset writes it): a clear editorial contrast between headline and text.
- **Anti-Patterns:** Floating glassmorphism cards, bright neon buttons, rounded cartoon pills, dark mode with neon gradients; the preset's cream ground, display serif and terracotta accent kept together, which is the look generated pages give every editorial, craft and food brief.

---

## 4. Luminous Futurism

Deep cosmos, refractive glass, glowing edge highlights, dynamic gradients, and high dynamic range lighting. Ideal for next-generation AI platforms, gaming hardware, immersive entertainment, and spatial computing.

- **Narrative Anchors:** Deep space telescopes, fiber-optic conduits, laser optics, iridescent prism reflections, night sky horizons.
- **Typography:**
  - *Display:* Bold geometric or futuristic sans (`Syne`, `Space Grotesk`, `Uncut Sans` as character examples; `Space Grotesk` and `Syne` are in the from-memory set, so choose from a `design:world -- faces` specimen sheet).
  - *Body:* Neutral clean sans (`Inter`, `Geist` as character examples; verify via specimen sheet).
  - *Details:* Monumental light headings paired with micro tracking labels.
- **Color Physics:**
  - *Canvas:* Pitch obsidian or deep cosmic violet (`oklch(8% 0.01 270)`) when building dark-first via [token handoff](token-handoff.md); the `--lane luminous-futurism` preset seeds a daylight `--color-page` (`oklch(98.2% ...)`) with dark `[data-surface="dark"]` bands.
  - *Gradients:* Controlled luminescent accents (electric violet, laser cyan, cyber magenta).
- **Surfaces & Borders:** Frosted glassmorphism (`backdrop-filter: blur(16px)`), luminous edge borders (`box-shadow: inset 0 1px 0 0 rgba(255,255,255,0.2)`), ambient radial backdrops.
- **Density:** Varied / Cinematic (`--spacing-section: clamp(4rem, 12vi, 10rem)`).
- **Layout Grid:** `columns`: the monumental line across 1–10, micro labels from line 10, media set off-centre on the column lines.
- **Header:** `capsule`: the frosted capsule the lane's surfaces already are.
- **Type scale:** `perfect-fifth` (the preset writes it): monumental headings over small text.
- **Anti-Patterns:** Flat washed-out light mode, warm parchment paper, retro serif fonts, low-contrast muddy grays.

---

The three lanes below are for organisations, places and makers: the clubs, associations, schools, churches, workshops and local businesses most Baseline sites serve. The four above suit software, data and product sites. Do not pick a technical lane for an organisation because its palette looks modern; pick the lane whose physical world the visitor recognises, then take the governing idea from [distinctive direction](distinctive-direction.md). These three have no `design:tokens` preset: seed with `--lane neutral`, then set every colour from the client's photographs (`npm run design:world -- palette <folder>`) and every material, face and object from the sources gathered in [world building](world-building.md). A lane here says what the visitor comes for and how the page is composed. It does not say what the site looks like: twenty-one trial sites took their paper ground from one lane's seed and their condensed display face from another's list, whatever the client. The typefaces, grounds and objects each lane names below are examples of the kind of answer, never the answer.

## 5. Atelier & Craft

The maker's bench and the finished piece. For artists, sculptors, craftspeople, restorers, small producers and workshops whose work is physical and photographs well.

- **Narrative Anchors:** A catalogue of works with numbered plates, a workshop bench with tools laid out, material labels and offcuts, an exhibition wall with captions.
- **Typography:**
  - *Display:* A face whose construction matches how this maker letters their own things (their sign, their mark on a finished piece, their labels), chosen from an open catalogue by looking.
  - *Body:* A calm reading face.
  - *Details:* Captions in the body face at a small step, with the material, size and year as facts.
- **Color Physics:**
  - *Canvas:* The material the maker works in or on, at the lightness the photographs of the work sit in best.
  - *Palette:* Four to six colours read from the photographs of the work and the workshop, each with a role; one of them for actions.
- **Surfaces & Borders:** Grounds from the workshop's own materials as the photographs show them, with edges that material has; photographs framed as this workshop presents its work, with the shadow the object would cast; hairline rules for lists.
- **Composition:** Object-led. Each section is one of the workshop's own things, from the inventory; the work at full width (`MediaStage`) when the photograph is strong, otherwise framed; works as plates or an index with previews (`IndexList preview`); one working feature from the craft (a request composed the way the maker prices).
- **Density:** Spacious; few, large pictures.
- **Layout Grid:** `columns`: the work in 1–8, its plate caption (material, size, year) from line 9.
- **Header:** `world`: built like the maker's own label or sign (a stamped tag, an engraved plate), with the mark they put on finished work.
- **Type scale:** `npm run design:tokens -- --type-scale major-third --write`; the work's titles and captions carry the page, not the headings.
- **Token preset to seed:** `neutral`, then the photographs' colours.
- **Anti-Patterns:** Tools in the hero instead of the finished work; thumbnail grids on the home page; stock photographs of hands; a page of headings, paragraphs and bare photographs with no object, surface or motion from the craft.

---

## 6. Civic & Community

The noticeboard, the newsletter and the programme. For associations, municipalities, schools, churches, parishes, cultural centres and charities whose visitors come for dates, people and how to take part.

- **Narrative Anchors:** A village noticeboard with dated notices, a parish newsletter in issues, a school's course catalogue, a building with its history, a programme of events.
- **Typography:**
  - *Display:* A face taken from the organisation's own lettering (its sign, its building, its printed matter), chosen from an open catalogue by looking.
  - *Body:* Highly legible for every age, at least 1.0625rem.
  - *Details:* Dates and times large and in tabular figures; names of people and places as plain text.
- **Color Physics:**
  - *Canvas:* Light and friendly; two to four colours from the organisation's logo or place, used as grounds for distinct kinds of content (agenda, appeals, news), never all on one screen.
  - *Accent:* The strongest logo colour for actions, checked at 4.5:1.
- **Surfaces & Borders:** The organisation's own things from the inventory, a frame shape taken from its place, and grounds from the materials of that place as the photographs show them.
- **Composition:** The next date first. Programmes and registers as `IndexList` with dated leads; one photograph of the people or the place at full width; ways to take part as a short, specific list rather than three cards.
- **Density:** Standard; scannable lists, generous type.
- **Layout Grid:** `intrinsic` when most pages are the agenda, registers and notices, which scan best in one column or as equal items; `columns` when the story and project pages carry the site, with dates in 1–3 and text from line 4.
- **Header:** `world`: built like the organisation's notice board or the sign on its building, with the next date on it when there is one.
- **Type scale:** `npm run design:tokens -- --type-scale minor-third --write`: dates, names and notices read at close sizes.
- **Token preset to seed:** `neutral`.
- **Anti-Patterns:** A corporate hero with a slogan and two buttons; three equal "Our mission / Our values / Our team" cards; dates hidden inside cards.

---

## 7. Club & Fixture

The scoreboard, the team sheet and the season. For sports clubs, leagues, venues and event series whose visitors come for fixtures, results, teams and how to join.

- **Narrative Anchors:** A fixtures list on the clubhouse wall, a team sheet with numbers and positions, a scoreboard, a season table, kit colours.
- **Typography:**
  - *Display:* A face taken from the club's or venue's own lettering (its kit, its board, its sign, its posters), chosen from an open catalogue by looking and set large once per page. A condensed face is one answer, right when that lettering is condensed.
  - *Body:* A sturdy reading face.
  - *Details:* Scores, dates and numbers in tabular figures, set larger than labels.
- **Color Physics:**
  - *Canvas:* The club colours: often a dark ground with one kit colour, or a light ground with two.
  - *Accent:* The kit's brightest colour for actions and live states, checked for contrast on both grounds.
- **Surfaces & Borders:** The club's or venue's own things from the inventory, with the marks of its ground or its room; hairline rules for tables.
- **Composition:** The next fixture and the last result first; teams as line-ups or ruled lists; one team photograph at full width; sponsors as a register, not a logo wall of equal tiles.
- **Density:** Standard to compact for fixtures and results; spacious for the club's story.
- **Layout Grid:** `columns`: dates and scores in 1–3, the fixture or the story from line 4; line-ups and results stay ruled lists inside it.
- **Header:** `world`: built like the club's fixture board or scoreboard, carrying the next fixture.
- **Type scale:** `npm run design:tokens -- --type-scale perfect-fourth --write`: scores and the next fixture large, the rest close to text size.
- **Token preset to seed:** `neutral`.
- **Anti-Patterns:** Fixtures as cards with a date badge; a stock stadium photograph; numbered section indices that are not shirt numbers or ranks.

## Custom / existing brand

Use this lane when the profiles force the wrong identity: organic hospitality, playful illustration, photography-led fashion/travel/retail, or civic and multilingual services. Explain why the defaults do not fit and specify typography, palette roles, surfaces, density, the layout grid, the header (an archetype, or `world`: built like a thing from the inventory), and site-specific anti-patterns in the same record. Choose the layout grid with the Composition row of the expressive range in the skill: `columns` unless most pages are repeated records or a single reading column. A preserve/refine migration may use the existing brand as its visual anchor without inventing a new decorative motif.

## Composing Lanes with 4-Voice Typography & Surface Physics

1. **Pick a Primary Lane (70% weight)** for your canvas physics, border rules, and spatial density, and an optional **Secondary Inflection (30% weight)** for typography or structural tension (for example, *Editorial Paper* canvas paired with exposed `.grid-hairline` cell walls for an architecture practice).
2. **Orchestrate the 4-Voice Typographic Hierarchy** (display and body required; accent and mono only where the content earns them):
   - **Display (`--font-display`):** Primary structural headline voice (`-0.03em` to `-0.04em` tracking, `0.95–1.08` line-height).
   - **Inline Editorial Contrast Accent (`.font-accent` / `--font-accent`):** earned once, in the page heading, or as the recorded way of setting every heading. An italic word in some headings and not others is what `audit:composition` reports as `accent-word`.
   - **Body (`--font-body`):** High-legibility reading and UI copy (`1.6–1.68` line-height, `60ch–68ch` measure).
   - **Telemetry Monospace (`.eyebrow-telemetry` / `--font-mono` + `.tabular-nums`, optional):** Uppercase `0.75rem` labels (`0.12em` tracking) for real metadata: version pills (`.badge-pill`), dates, status and aligned numeric metrics. Not for kicker labels above headings or decorative section coordinates (`[01 // ARCHITECTURE]`).
3. **Choose the Hero Visual Specimen & Surface Architecture:**
   - Select a **Live-Coded UI Specimen** (`.ui-specimen` + `.ui-specimen__header` with real HTML/SVG telemetry and `.tabular-nums` for SaaS/developer/AI/B2B sites), an **Interactive Capability Stage** (for studios/agencies), or **Prepared Editorial Photography** (for craft/hospitality/architecture).
   - Combine 3 surface tiers (`--color-page`, `--color-surface`, `.surface-elevated`) with `1px` top specular highlights (`--surface-highlight`) or exposed hairline cell walls (`.grid-hairline`, `.frame-crosshair`, `.bg-grid-blueprint`).

Narrative anchors guide expressive imagery; functional icons and factual diagrams retain semantic accuracy. State where the metaphor changes visible design and where it stays absent. Never choose dark mode, tiny labels, or glass effects solely because a sector appears in a lane description. Verify font licenses, language coverage, available weights, contrast, and reduced-motion behavior in implementation.
