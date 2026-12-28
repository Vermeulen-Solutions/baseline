# Art Direction Workflow & The Design Gate

One of the most persistent frustrations when building websites with AI coding assistants is **"aesthetic drift"**, the tendency of models to default to a generic, corporate "AI slop" template:
- Purplish or indigo linear gradients
- Inter or system sans-serif for everything
- Floating rounded-xl cards with oversized drop shadows
- Meaningless decorative icon badges or feature pills
- Low-contrast light gray body text on white backgrounds
- Monotonous page pacing (repeating the same 3-column card grid four times down the page)

Baseline addresses this with an **Art Direction Gate** (`npm run check:art-direction`) and shared [reference research](../.agents/skills/site-art-direction/references/reference-research.md): real websites and UX references (for example `Nicelydone`, `Refero` or `Inspicado` when available), prompt libraries, and community `DESIGN.md` systems. `21st.dev` component blueprints remain an optional Stage 4.5 input through component quarantine, after the direction is chosen. `AGENTS.md` requires saving a complete Art Direction Record before site-specific visual implementation, then verifying it with `npm run check:art-direction -- --require-record`.

---

## 1. Design Iteration & Browser Review (Stage 4)

Reference research is required for every new site and new direction through [reference research](../.agents/skills/site-art-direction/references/reference-research.md): the agent finds at least eight candidates itself (real sites in the trade and neighbouring ones, prompt libraries, community systems), captures them, scores each on one card, selects at least three above the bar and holds the chosen concept to their level; owner references join the candidates. `check:art-direction -- --require-references` checks the record. The existing [adaptation pass](../.agents/skills/site-art-direction/references/external-prompt-adaptation.md) covers selected prompts, systems and templates before concept comparison.

When entering **Stage 4 (Art Direction)** for a new site or major redesign, Baseline uses **HTML/browser concepts** and **live local Astro routes** served with `npm run design:review` (**Studio Shell v3**: `Dual` `1440px`/`390px` side-by-side preview, `Site` bird's-eye overview, 4-up **Taste Compass**, **Settle & Carry Across** visual DNA cards, **Round Time Machine** before/after wipe curtain, **Blind `A/B/C` 3-up Remixing**, **Focal-Point & Real-Pixel Contrast Inspector**, **0%–100% Motion Scrubber**, live silent-defect `Checks`, `Explore | Harden` posture with nearest-token `Snap` hints, context-first `Notes | Harness | Remix | Layers` rail with 15-type ground-aware `+ Add section` and `Generate now` vs `Queue with review`, top-bar `Tune` drawer with WCAG contrast and `--motion-*` sliders, reversible CMS stress-test presets, `DOUBT -> PERSON` calls, human-gated learnings, instant SSE sync, and stripped `EN | FR` **Client Review Mode** via `?mode=client` / `--client-share`; see [Design Canvas](design-canvas.md)). [The shared iteration loop](../.agents/skills/site-art-direction/references/design-iteration.md) owns the review recipe: two or three structurally distinct concepts, side-by-side desktop/mobile comparison, direction selection and a representative Astro proof.

- **HTML/browser concepts (Default on `task` and `editorial` tiers):** Agent-authored concept files under `audit/visual-concepts/<round>/`, with one `index.html` comparing A/B/C directions and full-size links, served with `npm run design:review -- serve --dir audit/visual-concepts/<round> --open` (defaulting to `Explore` mode) so the owner can inspect desktop and mobile side by side in `Dual` view, pin comments on elements or dragged regions, keep good sections with one click, edit copy inline, compare in-place `Remix` variants, and dial spacing, scale, and motion live in the top-bar `Tune` drawer. Render each at 390/768/1440; thumbnails do not replace mobile reflow or full-page inspection. `design:watch -- --dir <round>` opens changed HTML files; it is not live reload.
- **Direct Astro / Live Proxy (Stage 4.5 Kinetic Sandbox on `Motion Tier: impression`, plus section-by-section rollout):** Start `astro dev` with `BASELINE_SOURCE_LOC=1` and proxy it through `npm run design:review -- serve --proxy http://127.0.0.1:<port>` so pins record exact `.astro` source locations alongside runtime and accessibility context while settling one section at a time and carrying settled treatments across every page type. On `Motion Tier: impression`, skip standalone static HTML mockups in `audit/visual-concepts/` and fold direction comparison directly into two live Astro variants inside the Stage 4.5 Kinetic Sandbox (`npm run setup:impression` + `npm run design:layout -- --tier impression`), calibrating real GSAP choreography, ticker-coupled Lenis inertia, `<AmbientVideo>`, and `<ShaderSurface>` with live `--motion-scrub`, `--motion-parallax`, and `--lenis-lerp` Tune sliders before building lower sections.

See [Design Canvas (`npm run design:review`)](design-canvas.md) for the full Studio Shell v3 tour, screenshots, and CLI reference (`Notes`, `Harness`, `Remix`, `Layers`, top-bar `Tune`, `Inspect`, `raise-doubt`, `import-findings`, human-gated learnings, and `apply-token`).

For motion, illustration, charts, editable vectors, 3D, video or another requested capability, use the shared [capability routing](../.agents/skills/site-art-direction/references/capability-routing.md). It keeps the browser runtime, combines installed craft guidance with the correct runtime adapter, inspects targeted catalogue skills only when needed, and requires an actual representative test. Control and `task`/`editorial` motion use [interaction-motion.md](../.agents/skills/astro-site-design/references/interaction-motion.md); studio showcase choreography on `Motion Tier: impression` uses [impression-motion.md](../.agents/skills/astro-site-design/references/impression-motion.md); native film export and interactive browser behavior have separate acceptance checks.

The core workflow proceeds through six focused steps:

1. **Research and judge references (required):** Follow [reference research](../.agents/skills/site-art-direction/references/reference-research.md): find at least eight candidates among real websites, UX flows, prompt libraries, and community systems, capture and score each on one card, select at least three above the bar (including at least one live kinetic showcase benchmark from `https://gsap.com/showcase/` or a motion gallery when `Motion Tier` is `impression`, measured with `design:world -- digest` and a wheel-sweep filmstrip), and score the concepts on the same card.
2. **Adapt selected references:** Run `npm run design:prompt-check -- <file>` on textual instructions and follow [external reference adaptation](../.agents/skills/site-art-direction/references/external-prompt-adaptation.md): preserve structural intent, map roles, keep approved typography and require real proof. A source cannot select the surface or override the brief.
3. **Optionally build a tactile material world (`world-building.md`):** For physical-craft, venue, club, or heritage briefs, gather the client's photographs and pictures of real domain objects with `npm run design:world`, write an inventory of three or more real things, and record the `World` block in `AGENTS.md`. For stark utilitarian directories, raw minimalist sites, text-led tools, software docs, or bespoke 2.5D/WebGL showcases, omit the `World` block and record only the three anti-template `Decisions` (`Easy: ... Ours: ...`) so the design grows directly from the brief without forced props.
4. **Iterate concepts on your chosen surface:** Compare two or three structurally distinct directions side by side at desktop and phone width (`audit/visual-concepts/` on `task` and `editorial`, or two live Astro variants inside the Stage 4.5 Kinetic Sandbox on `Motion Tier: impression`), held against the selected references, get feedback, and select the final direction.
5. **Establish the native foundation:** Pick an Aesthetic Lane, write the Art Direction Record in `AGENTS.md`, set up tokens in `src/styles/global.css` via `npm run design:tokens`, and verify on `/_styleguide`.
6. **Source reusable components only after direction selection (optional):** If native primitives leave a real gap, treat a `21st.dev` or other registry blueprint as a candidate and transmute it through [component quarantine](../.agents/skills/astro-site-design/references/component-quarantine.md) on `/_styleguide`. Record source/licence and verify behavior; this is not reference discovery and cannot choose the direction.

`src/styles/global.css` and the Astro component templates own shipped design values; optional `DESIGN.md` files hold visual references, rationale and snapshots without adding a second canonical token store or required validator. Every external MCP (`designmd-mcp`, `Inspicado`, `21st.dev`, `Nicelydone`) is optional: reference material enters through shared research and adaptation, and sourced registry patterns pass through `/_styleguide` [component quarantine](../.agents/skills/astro-site-design/references/component-quarantine.md). See [AI Agent & Harness Configuration](agent-documentation.md) for optional MCP client setup.

---

## 2. The Art Direction Record

Before writing site-specific CSS or template markup, save an `## Art Direction Record` in `AGENTS.md`.

The record names the lane, the metaphor, the type, the token physics and the anti-patterns, as below. For a new direction it also records `References`, at least three anti-template **Decisions** (`Easy: ... Ours: ...` for the look, the feature and the content), and a **Motion Tier** line (`task`, `editorial`, `impression` or `custom`, with client words or rationale; required at Stage 4 with `--require-references`), plus optional brief-driven lines when they govern the design: a **Layout Grid** line (`columns` with 12-column start lines, `intrinsic` with the reason, or `freeform` with the stage/layout structure), a **Header** line (`capsule`, `hairline`, `bar`, `world`, `minimal`, `overlay`, or `none`), and an optional **World** block for tactile craft worlds. `npm run design:tokens -- --init-client --lane <lane>` writes the skeleton; [site-art-direction](../.agents/skills/site-art-direction/SKILL.md) and [world building](../.agents/skills/site-art-direction/references/world-building.md) have the full form. The five core elements:

```markdown
## Art Direction Record

- **Aesthetic Lane:** Editorial Paper: century-old sports club jubilee gazette meets modern athletic precision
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

A record and a passing gate say what was decided, not how the page looks. Five commands look at the built page, and the stages call for them (see [commands](commands.md)):

- `npm run capture:routes` saves full-page pictures of each route at phone and desktop width.
- `npm run design:look` cuts each page into screens and asks for one written line per screen: what is on it and what is wrong. The faults named are fixed, and `design:look -- --check` passes when every screen has its line.
- `npm run design:sheet` puts a page beside its references on one sheet for the Stage 5 comparison pass.
- `npm run audit:composition` reads the served build against the record: stretched photography (`soft-photo`) and text legibility bugs (`text-collision`, `text-cut`, `text-squeezed`, `text-tiny`, `text-unreadable`, `text-covered`, `text-against-edge`, `placeholder-text`) fail as the universal floor on every site, while style and world checks (`bare-page`, `world-motion`, `impression-motion`, `layout-grid`, `header-world`, `spec-ledger-overload`, rhythm prompts) print as advisory guidance (retiring `STUDIO_LEVEL` element counts on `Motion Tier: impression`).
- `npm run audit:motion` (paired with `npm run record:motion -- --wheel --filmstrip`) drives real wheel-scroll profiles across `Motion Tier: impression` and pinned-stage routes to catch FOUC flashes, CSS-vs-GSAP double transform offsets, dead or single-beat pinned scroll zones, bisected `[data-z-sandwich]` display words, sticky-header collisions, dead column voids, GPU surface overloads, `rAF` stalls, and stuck reduced-motion states.

These are checks of a floor. They do not make a design good; the direction, the system and the first screen do, which is why a [start by your most capable model](../.agents/skills/new-site-workflow/references/start-and-build-out.md) is worth its cost.
