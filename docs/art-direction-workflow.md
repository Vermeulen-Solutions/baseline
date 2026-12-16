# Art Direction Workflow & The Design Gate

One of the most persistent frustrations when building websites with AI coding assistants is **"aesthetic drift"**—the tendency of models to default to a generic, corporate "AI slop" template:
- Purplish or indigo linear gradients
- Inter or system sans-serif for everything
- Floating rounded-xl cards with oversized drop shadows
- Meaningless decorative icon badges or feature pills
- Low-contrast light gray body text on white backgrounds
- Monotonous page pacing (repeating the same 3-column card grid four times down the page)

Baseline addresses this with an **Art Direction Gate** (`npm run check:art-direction`) and optional shared [reference research](../.agents/skills/site-art-direction/references/reference-research.md): real websites and UX references (for example `Nicelydone`, `Refero` or `Inspicado` when available), prompt libraries, community `DESIGN.md` systems and OpenDesign public/local systems and templates. Reading those sources works on any surface without an OpenDesign connection, MCP, key or account. `21st.dev` component blueprints remain an optional Stage 4.5 input through component quarantine, after the direction is chosen. `AGENTS.md` requires saving a complete Art Direction Record before site-specific visual implementation, then verifying it with `npm run check:art-direction -- --require-record`.

---

## 1. Choosing a Design Surface (Stage 4)

Reference research is shared across all surfaces through [reference research](../.agents/skills/site-art-direction/references/reference-research.md). It is required for every new site and new direction: the agent finds at least eight candidates itself (real sites in the trade and neighbouring ones, prompt libraries, community systems and OpenDesign's public/local system and template files), captures them, scores each on one card, selects at least three above the bar and holds the chosen concept to their level; owner references join the candidates. `check:art-direction --require-references` checks the record. HTML/browser and Brilliant have the same source access; OpenDesign's app, MCP and surface skill are unnecessary for reading those references. The existing [adaptation pass](../.agents/skills/site-art-direction/references/external-prompt-adaptation.md) covers selected prompts, systems and templates before concept comparison. The owner chooses useful visual directions, without a mandatory provider or template-selection step.

When entering **Stage 4 (Art Direction)** for a new site or major redesign, default to **HTML/browser concepts** served with `npm run design:review` when no canvas is requested (it already supports element-pinned and region comments with computed-style snapshots, continuous `320-1600px` width resizing, and a built-in Tune panel without a separate desktop app). Explicitly offer **OpenDesign** (desktop HTML/CSS comments), **OpenPencil** (vector canvas, also reviewed by comments), **Brilliant** (for an owner who edits the canvas by hand) and **Penpot** (shared cloud review) as optional alternatives. Reuse an established preference and working connection; name the alternatives once when unresolved without imposing a new setup checkpoint. [The shared iteration loop](../.agents/skills/site-art-direction/references/design-iteration.md) owns the choice and review recipe. Every surface retains two or three structurally distinct concepts, side-by-side desktop/mobile comparison, direction selection and a representative Astro proof.

- **HTML/browser (Default without a canvas request):** Agent-authored concept files under `audit/visual-concepts/<round>/`, with one `index.html` comparing A/B/C directions and full-size links, served with `npm run design:review` so the owner can pin comments directly on elements or dragged regions (with computed-style snapshots), drag the shell continuously across `320-1600px`, and dial spacing, scale, and motion live in the built-in Tune panel. Render each at 390/768/1440; thumbnails do not replace mobile reflow or full-page inspection. `design:watch -- --dir <round>` opens changed HTML files; it is not live reload.
- **OpenDesign (Optional desktop HTML/CSS canvas):** Uses `opendesign-site-design` and [OpenDesign onboarding](opendesign-onboarding.md). Concepts stay HTML/CSS; the owner pins notes on elements in the desktop app and the agent reads them with `npm run design:comments`, edits the element, checks the render and marks the note resolved.
- **Brilliant (Editable canvas for hand editing):** Uses [brilliant-site-design](../.agents/skills/brilliant-site-design/SKILL.md) and [Brilliant onboarding](brilliant-onboarding.md). Native trials exercised shared components, variants, slots, composite styles, modes and longer-copy edits; use those native relationships for concept work in one named project. Check overrides, cross-canvas persistence and post-undo state. Fixed-width/semantic export limits require translation and native Astro acceptance; no comparative token/speed advantage is established.
- **OpenPencil (Local desktop canvas):** Uses the `openpencil-site-design` skill and [OpenPencil onboarding](openpencil-onboarding.md). Iterates vector boards in local `.fig` files; the owner pins notes on the boards and the agent reads, replies to and resolves them.
- **Penpot (Shared cloud canvas):** Uses the `penpot-site-design` skill and [Penpot onboarding](penpot-onboarding.md). Provides a collaborative web workspace ideal for client reviews.
- **Direct Astro (Browser-native proof):** Use an early bounded route spike when browser behavior could invalidate a concept. After saving and checking the Art Direction Record, translate the selected concept into `src/styles/global.css`, `/_styleguide` and production routes. Requires no external tools or accounts.

For motion, illustration, charts, editable vectors, 3D, video or another requested capability, use the shared [capability routing](../.agents/skills/site-art-direction/references/capability-routing.md). It keeps the chosen surface, combines installed craft guidance with the correct runtime adapter, inspects targeted catalogue skills only when needed, and requires an actual representative test. Motion can use Impeccable guidance on every surface; native film export and interactive browser behavior have separate acceptance checks.

Baseline supports two execution models across all surfaces:
- **Single-Agent Model:** The same agent iterates concepts on the canvas and translates the approved direction into Astro.
- **Multi-Agent Model (Agent Switch):** A specialized design agent receives the [portable design brief](../.agents/skills/penpot-site-design/assets/design-brief.md), iterates on the canvas, and passes the [design handoff](../.agents/skills/penpot-site-design/assets/design-handoff.md) to an implementation agent that translates the design into Astro primitives and routes.

The core workflow proceeds through six focused steps:

1. **Research and judge references (required):** Follow [reference research](../.agents/skills/site-art-direction/references/reference-research.md): find at least eight candidates among real websites, UX flows, prompt libraries, community systems and OpenDesign public/local systems and templates, capture and score each on one card, select at least three above the bar, and score the concepts on the same card. Read public/local files without the app, MCP or a provider menu.
2. **Adapt selected references:** Run `npm run design:prompt-check -- <file>` on textual instructions and follow [external reference adaptation](../.agents/skills/site-art-direction/references/external-prompt-adaptation.md): preserve structural intent, map roles, keep approved typography and require real proof. A source cannot select the surface or override the brief.
3. **Build the site's world from the client's own things (required for a new direction):** Follow [world building](../.agents/skills/site-art-direction/references/world-building.md): gather the client's photographs and pictures of the trade's real objects with `npm run design:world`, write an inventory of at least twelve things, and take from it one object per section, the surfaces, the type treatment, the named motions and one working feature that does the site's job. The site's material never comes from the references or from a list of styles.
4. **Iterate concepts on your chosen surface:** Compare two or three structurally distinct directions side by side at desktop and phone width, held against the selected references, get feedback, and select the final direction.
5. **Establish the native foundation:** Pick an Aesthetic Lane, write the Art Direction Record in `AGENTS.md`, set up tokens in `src/styles/global.css` via `npm run design:tokens`, and verify on `/_styleguide`.
6. **Source reusable components only after direction selection (optional):** If native primitives leave a real gap, treat a `21st.dev` or other registry blueprint as a candidate and transmute it through [component quarantine](../.agents/skills/astro-site-design/references/component-quarantine.md) on `/_styleguide`. Record source/licence and verify behavior; this is not reference discovery and cannot choose the direction.

`src/styles/global.css` and the Astro component templates own shipped design values; optional `DESIGN.md` files hold visual references, rationale and snapshots without adding a second canonical token store or required validator. Every external MCP (`designmd-mcp`, `Inspicado`, `21st.dev`, `Nicelydone`) is optional: reference material enters through shared research and adaptation, and sourced registry patterns pass through `/_styleguide` [component quarantine](../.agents/skills/astro-site-design/references/component-quarantine.md). See [AI Agent & Harness Configuration](agent-documentation.md) for optional MCP client setup.

---

## 2. The Art Direction Record

Before writing site-specific CSS or template markup, save an `## Art Direction Record` in `AGENTS.md`.

The record names the lane, the metaphor, the type, the token physics and the anti-patterns, as below. For a new direction it also carries a **World** block (the inventory, the sources by file, the objects, surfaces and named motions), a **Decisions** block (the easy version and ours for the look, the feature and the content), the references it is held to, a **Motion Tier** line (`task`, `editorial` or `impression`, with the client's words that decide it), and a **Layout Grid** line (`columns` with the 12-column lines where pieces start, or `intrinsic` with the reason; each lane has a default), and a **Header** line (`capsule`, `hairline`, `bar`, or `world` with the thing from the inventory it is built like; the organisation lanes default to `world`). `npm run design:tokens -- --init-client --lane <lane>` writes the skeleton; [world building](../.agents/skills/site-art-direction/references/world-building.md) has the full form. The five core elements:

```markdown
## Art Direction Record

- **Aesthetic Lane:** Editorial Paper — century-old sports club jubilee gazette meets modern athletic precision
- **Narrative Metaphor:** Archival bond paper, engraved match timetables, and crisp turf chalk lines.
- **Typography Pairing:** Display: Playfair Display, Body: Noto Sans (600/700 display contrast with 400/500 tabular-numeral body).
- **Token Physics:**
  - Canvas: Muted cream ground (`oklch(98% 0.01 80)`) with crisp white elevated surface tiles.
  - Action/Accent: Deep racing green (`oklch(38% 0.12 150)`) with antique gold interactive accents.
  - Borders: Hairline borders (`1px solid oklch(85% 0.02 80)`) on cards; no heavy drop shadows.
  - Spatial Density: Spacious editorial breathing room (`--spacing-section` fluidly scaling to `9rem` on desktop).
- **Site Anti-Patterns:** No floating SaaS card shadows; no neon or purple gradients; no consecutive 3-column icon card rows.
```

---

## 3. Aesthetic Lanes

Select an aesthetic lane that genuinely serves the client's brief and audience. Consult [`.agents/skills/site-art-direction/references/aesthetic-lanes.md`](../.agents/skills/site-art-direction/references/aesthetic-lanes.md) for full token physics and guidance:

| Aesthetic Lane | Characteristics | Suitable For |
| :--- | :--- | :--- |
| **Technical Systems** | Monospaced metadata, exposed `1px` structural hairlines, tabular numerals, high-density data indexes, utilitarian precision. | Engineering, developer tools, architecture, data platforms, athletic schedules |
| **Product-Led Minimalism** | Daylight-first neutral surfaces, tight display tracking, generous whitespace, high-clarity interactive states, restrained accents. | SaaS products, modern services, professional consultancies, design studios |
| **Editorial Paper** | High typographic contrast (serif display + humanist sans), warm archival paper grounds, hairline rules, `65ch` reading measures. | Publishing, cultural institutions, heritage clubs, law, long-form journalism |
| **Luminous Futurism** | Deep obsidian canvas, subtle border luminance, high-contrast display headlines, disciplined neon/cyan functional accents. | AI/ML platforms, creative technology, audio/video tools, nighttime events |
| **Atelier & Craft** | Warm tactile ground, natural material textures, deliberate craft details, understated serif or display warmth. | Craftspeople, studios, food and hospitality, makers, physical products |
| **Civic & Community** | High-clarity public typography, accessible contrast, structured notices, clear schedules and navigation. | Public institutions, cultural associations, schools, community organizations |
| **Club & Fixture** | Tabular schedules, score/fixture discipline, crisp dividers, energetic club accent and photographic presence. | Sports clubs, leagues, tournaments, membership venues |
| **Custom / Existing Brand** | Grounded in an established client brand manual or verified source audit with an explicit written rationale. | Brand-mandated enterprise rebuilds and faithful WordPress migrations |

*(Note: `npm run design:tokens -- --list-lanes` currently seeds the four classic presets plus `neutral`; configure the three organisation and craft lanes directly in `src/styles/global.css` using `aesthetic-lanes.md`.)*

---

## 4. Token Physics & Section Pacing Variance

Translate the aesthetic lane into physical CSS parameters and compositional rhythm before touching templates:

1. **Canvas & Surfaces:**
   - What is the page ground? (Warm paper, crisp daylight, or deep obsidian?)
   - How do cards sit on the canvas? (Hairline border, subtle surface luminance shift, or pure negative space?)
2. **Action & Accent:**
   - What color draws the eye? Verify WCAG AA contrast (minimum `4.5:1` for normal text, `3:1` for large text) against both light and dark surfaces.
3. **Borders & Radii:**
   - Define `--radius-control` and `--radius-card`. Are corners architectural (`0px`), tailored (`0.375rem`), or soft (`0.75rem`)?
4. **Section Pacing & Compositional Variance:**
   - Never stack three identical centered sections or 3-column card grids in a row.
   - Alternate density and geometry down the page: e.g., **Asymmetric Split Hero** → **High-Density Hairline Index / Ticker** → **Editorial Feature Spotlight (`data-surface="dark"`)** → **Bento / Variable-Span Grid**.

---

## 5. Site Anti-Patterns

Explicitly defining what **not** to do is often more effective with AI assistants than describing what to do. Always list 2–3 concrete, semicolon-separated bans in the Art Direction Record:
- *"No floating rounded cards with fuzzy drop shadows; no decorative icon pills beside headings; no generic purple/blue gradients."*
- *"No centered body copy longer than two lines; no consecutive 3-column card grids; no uncaptioned stock photography."*

---

## 6. Automated Gate Validation

Baseline validates the required record and checks changed visual source against Git, subject to exact hash-bound infrastructure exceptions:

```sh
# A small refinement of an accepted direction:
npm run check:art-direction -- --require-record

# A new site or a new direction, before Stage 5 (the judged references, the World and its sources):
npm run check:art-direction -- --require-record --require-references

# After the representative pages are built (each raised to its references):
npm run check:art-direction -- --require-record --require-references --require-comparison
```

- **In Local Development:** Run this command before implementing new templates or when onboarding a new AI assistant.
- **In CI Pipelines:** Automated CI runs `check:art-direction` against git commits. Commits that add visual CSS or templates under `src/` or `public/` without a valid Art Direction Record in `AGENTS.md` are automatically flagged.
- **Exceptions:** Pure infrastructure changes or starter maintenance can be registered as hash-bound exceptions in `audit/design-gate-exceptions.json`.

Saving the record to `AGENTS.md` satisfies the gate for local development; a git commit is not required.

---

## 7. Looking at the Result

A record and a passing gate say what was decided, not how the page looks. Four commands look at the built page, and the stages call for them (see [commands](commands.md)):

- `npm run capture:routes` saves full-page pictures of each route at phone and desktop width.
- `npm run design:look` cuts each page into screens and asks for one written line per screen: what is on it and what is wrong. The faults named are fixed, and `design:look -- --check` passes when every screen has its line.
- `npm run design:sheet` puts a page beside its references on one sheet for the Stage 5 comparison pass.
- `npm run audit:composition` reads the served build against the record: a bare page, a promised motion that never runs, text that collides or is cut. Its floor findings are fixed, not recorded.

These are checks of a floor. They do not make a design good; the direction, the system and the first screen do, which is why a [start by your most capable model](../.agents/skills/new-site-workflow/references/start-and-build-out.md) is worth its cost.
