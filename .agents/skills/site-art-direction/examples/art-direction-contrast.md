# Art direction contrast examples

Concrete Good-vs-Bad pairs for the highest-friction judgment calls in `site-art-direction`. Keep the rules in [SKILL.md](../SKILL.md), [distinctive-direction.md](../references/distinctive-direction.md), and [world-building.md](../references/world-building.md); use these contrasts to check whether your own draft is specific enough before running `npm run check:art-direction -- --require-record --require-references`.

---

## 1. Art Direction Record

Fictional fixture: **Kestrel Joinery**, a five-person oak-and-ash furniture workshop in Bristol whose timber yard, stamped dovetail jigs, and chalked cutting boards appear across the owner's photographs.

### Bad: lane defaults, mood words, vague bans, and invented clichés

```markdown
## Art Direction Record
- **Aesthetic Lane:** Editorial Paper — warm, modern, authentic craft feel
- **Narrative Metaphor:** A quiet, unhurried studio showcase with refined elegance
- **Typography Pairing:** Display: Cormorant Garamond, Body: Inter, Utility: JetBrains Mono
- **Token Physics:**
  - Canvas: Warm cream (#FAF7F2)
  - Action/Accent: Terracotta (#C45D3A)
  - Borders: 1px hairline rules and rounded 12px cards
  - Spatial Density: Balanced and airy
- **Site Anti-Patterns:** No generic layouts; avoid clutter
- **Motion Tier:** editorial — smooth animations throughout
- **Governing Idea:** A modern portfolio for a bespoke furniture workshop
- **Signature Moments:** Split hero with heading on the left and workshop photo on the right; 3-card process section
- **Decisions:**
  - Look. Easy: dark purple SaaS with neon gradients. Ours: warm cream editorial broadsheet with terracotta rules.
```

**Why this fails:**
- Picks the warm-cream + terracotta + italic serif default instead of deriving ground and lettering from the client's timber-yard photographs.
- Adds a third monospace face from memory without a picture showing monospace lettering in this trade.
- `Site Anti-Patterns` bans vague adjectives (`clutter`) instead of observable layout habits.
- `Governing Idea` names the sector (`a portfolio for a furniture workshop`), not a concrete object that decides structure.
- `Signature Moments` names two patterns that [distinctive-direction.md](../references/distinctive-direction.md#4-give-each-page-archetype-one-signature-moment) explicitly disqualifies (split hero, 3-card row).
- `Decisions` straw-mans a SaaS cliché to justify shipping an editorial cliché, and omits the required `Feature` and `Content` entries.

### Good: grounded in real material, checked syntax, and concrete structural choices

```markdown
## Art Direction Record
- **Aesthetic Lane:** Atelier & Craft — raw timber-yard surfaces and stamped workshop stock from client photos
- **Narrative Metaphor:** The kiln-dried timber rack and bench cutting sheet; each section sits as a dressed board or stamped workshop sheet, never as a glossy showroom brochure
- **Typography Pairing:** Display: Oswald (condensed stencil-like cut matching the end-grain timber stamps in `audit/world/faces.md`), Body: Source Sans 3
- **Token Physics:**
  - Canvas: Planed ash (`oklch(0.93 0.015 88)`), oiled oak bands (`oklch(0.24 0.025 65)`), raw linen backing (`oklch(0.97 0.008 92)`)
  - Action/Accent: Marking-chalk ochre (`oklch(0.62 0.14 72)`) reserved strictly for interactive controls; iron-brand dark ink (`oklch(0.21 0.015 60)`) for passive stamps
  - Borders: 2px saw-kerf rules (`--border-strong`) with 0px sharp timber corners; no drop shadows on flat cards
  - Spatial Density: Standard on reading sections, Compact on the stock-board index
- **Site Anti-Patterns:** No 50/50 split hero with bottom metric strips; no warm-cream terracotta broadsheet hairlines; no uniform 3-column thumbnail card grids for commission pieces
- **Motion Tier:** editorial — "crisp bench precision; boards slide into view cleanly without bounce or scroll-jacking"
- **Layout Grid:** columns — 12-column `.column-grid`: stock code cols 1–2, primary piece or heading cols 3–10, dimension notes cols 11–12
- **Header:** world — built as the workshop's horizontal timber ruler with brand mark left, four single-line links center, and commission link right
- **Governing Idea:** The bench cutting sheet and numbered timber rack (discarded: "woodworking portfolio", "warm craft journal"); page grammar is Catalogue and index (forbids repeated equal thumbnail grids and multi-paragraph intros above the work); decides the opening piece stage, the ruled stock-number commission index, and the full-width timber-grade detail header.
- **Signature Moments:** Home opens on one full-width photographed ash dining table (`MediaStage`, 100vw) with its bench stamp and woodlot code (`#042`) set in `.display-fit` (passes all 4 tests: only Kestrel's timber stamp, 3x scale jump over body sections, unmistakable at 25% width, answers a newcomer's "what do they actually build?" first); Commissions route opens on a previewing `IndexList preview previewMode="floating" vtTitle` stock register; Piece detail opens via `SiteShell pageTransitions="cross-document" transitionStyle="lift"` morphing the picked table into its timber-grade sheet.
- **References:** audit/references/references.md
- **Decisions:**
  - Look. Easy: warm cream paper ground, italic serif headings, terracotta rules, and three equal boxed furniture cards. Ours: cool planed-ash and dark oiled-oak grounds (`[data-ground="ash"]`, `[data-ground="oak"]`), sharp 0px corners, 2px saw-kerf rules, and condensed stamped headings taken from end-grain lumber marks.
  - Feature. Easy: static gallery with a generic contact form at the bottom. Ours: live timber-availability and lead-time estimator built as a ruled bench cutting sheet showing current kiln batches and build slots.
  - Content. Easy: generic "About our passion for wood" paragraph plus three fabricated testimonials. Ours: timber provenance notes naming exact local mills, drying duration in months, and real joinery measurements, omitting testimonials until signed client notes arrive.
- **World:**
  - Source object: The stamped ash cutting board from the bench (`src/assets/workshop-bench.jpg`), because every commission starts as a chalked board on that bench.
  - Sources: `src/assets/workshop-bench.jpg`: chalked timber cut-list on raw ash -> ground color and ruled stock register; `src/assets/ash-table-wide.jpg`: full dining table in side light -> hero `MediaStage` framing and natural warm-neutral photo tone; `audit/world/lumber-stamp.jpg`: branded end-grain timber code -> condensed display voice and passive lot stamp; `audit/world/hand-plane.jpg`: cast-iron plane on shavings -> dark oiled-oak secondary ground and metallic hairline divider.
  - Inventory: Stamped timber end-grain codes; chalked cutting-list board; oiled-oak bench top; brass folding rule; kiln batch tags.
  - Objects: Home hero as finished piece on bench floor, commissions as ruled cutting sheet, workshop story as bare prose section (1 max), timber stock as kiln-batch register.
  - Surfaces: Planed ash (`[data-ground="ash"]`), oiled oak (`[data-ground="oak"]`), raw linen (`[data-ground="linen"]`) with 2px kerf joins.
  - Type: Display `Oswald` chosen from `audit/world/faces.md` (condensed stamp lettering), body `Source Sans 3`, no third voice; largest display line `clamp(3.25rem, 9vi, 7.5rem)`.
  - Motion: `board-slide` (cut-list rows sliding along horizontal grain on scroll), `kerf-rule` (2px divider drawing across width), `stamp-settle` (piece batch tag settling in place); `SiteShell transitionStyle="lift"`.
  - Photographs: Uncropped natural ratios in `.photo-frame` with subtle `data-tone="warm"` unification, never upscaled beyond source pixels.
  - Feature: Kiln-batch and lead-time table letting visitors check current timber species and next available commission slot before enquiring.
```

---

## 2. `Decisions` (`Easy` -> `Ours`)

Each decision must name the **real sector default** under `Easy:` and a **structural or material replacement** under `Ours:`.

| Axis | Bad (`Easy` -> `Ours`) | Good (`Easy` -> `Ours`) |
| --- | --- | --- |
| **Look** | `Easy: dark purple SaaS dashboard. Ours: clean light minimal site with nice typography.` (Straw-mans an unrelated sector and picks a vague default.) | `Easy: white background with blue header bar, stock ferry photo, and rounded shadow cards. Ours: harbor-chart slate ground, signal-yellow active departure marker, and tabular maritime schedule rules.` |
| **Feature** | `Easy: plain text page. Ours: engaging interactive experience with smooth animations.` (Describes a mood, not a working tool.) | `Easy: downloadable PDF timetable buried in the footer. Ours: live next-sailing departure strip filtered by pier (`North Pier` / `Island Slip`) with zero-JS `<details>` fallback for full seasonal hours.` |
| **Content** | `Easy: boring corporate copy. Ours: authentic, human storytelling.` (Adjectives, zero content structure decision.) | `Easy: marketing overview followed by five equal destination cards. Ours: opening directly on today's next three crossings and vehicle-space status, followed by one ruled fare sheet.` |

---

## 3. Signature Moments (passing all 4 tests)

Check every proposed signature moment against the four tests in [distinctive-direction.md](../references/distinctive-direction.md#4-give-each-page-archetype-one-signature-moment): (1) only this subject, (2) scale or medium jump, (3) recognizable at 25% thumbnail width, (4) serves this route's main visitor.

| Route archetype | Bad (fails one or more tests) | Good (passes all 4 tests) |
| --- | --- | --- |
| **Home page of a rowing club** (main visitor: newcomers) | Full 24-row weekly crew training rota placed at the top of the home page. *(Fails test 4: built for existing members, pushes newcomer join path below the fold.)* | Full-bleed river launch photograph (`MediaStage`) paired with a compact 3-line "Tonight on the water" sheet linking to `/schedule/`, while each squad page opens with its own training evenings. *(Passes tests 1–4.)* |
| **Product launch page** (`Motion Tier: impression`) | 50/50 split hero ("headline left, product card right") + 3 equal feature cards + bottom stat bar. *(Fails tests 1, 2, 3: indistinguishable from any template.)* | Full-bleed `100svh` acoustic chamber stage (`[data-z-sandwich]` monumental `--text-display-hero` behind a `design:craft -- aperture` cutout of the studio monitor, scrubbed across 3 synchronized beats in the Stage 4.5 Kinetic Sandbox). *(Passes tests 1–4.)* |
| **Ferry timetable page** (main visitor: commuter checking next boat) | Tall 80vh atmospheric ocean banner with poetic tagline above the departures list. *(Fails test 4: blocks a task-first visitor; route requires `Opening: content`.)* | Route opens directly on the monumental departure board (next crossing time set 5x body size in `.tabular-nums`, pier badge, and boarding status) visible inside the first `390px` screen. *(Passes tests 1–4.)* |
