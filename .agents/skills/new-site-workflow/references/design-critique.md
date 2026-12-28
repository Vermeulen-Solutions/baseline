# Design critique and Stage 5 to 6 passes

Read at Stage 5 and Stage 6, on a day-2 visible change, or whenever a step asks for a design critique, polish, or hardening pass. Baseline runs critiques natively with two independent assessments, its own browser scripts (`design:look`, `audit:composition`, `audit:ui`, `check:quality`), and saved reports under `audit/critique/`. No external skill launcher or separate `PRODUCT.md`-only reader is required.

For scoped day-2 refinement verbs (`polish`, `bolder`, `quieter`, `distill`, `typeset`, `layout`, `colorize`, `clarify`, `harden`, `adapt`) and the craft-floor checklist, read [refinement-passes.md](../../astro-site-design/references/refinement-passes.md).

## Before the first pass

1. **Gather the context files.** Read the brief (`PRODUCT.md` when present, or the brief section in `AGENTS.md`), the Art Direction Record in `AGENTS.md` (including any `Settled Treatments` and `Site Anti-Patterns`), and the Stage 4 selected references in `audit/references/references.md`.
2. **One direction process.** `site-art-direction` owns Stage 4: candidate ideas, concepts, and the Art Direction Record. Do not open a competing direction flow during critique or polish.
3. **Read the craft floor and craft heuristics before every UI edit** made from a finding, including small ones: [refinement-passes.md](../../astro-site-design/references/refinement-passes.md#craft-floor) (covering Swap / Squint / Describe, theme-not-costume, pixel-ceiling zoom, 4x CPU throttle checks, and the "remove one thing" subtraction pass). The recorded `World` (see [world building](../../site-art-direction/references/world-building.md)) settles seven surface exceptions: a label above a heading is allowed when it carries a needed fact (a date, an hour, a price, a count) or is the field label of the object; a word or phrase of a heading set apart is allowed once in the page heading or consistently across every heading; a row of large figures is allowed for real subject data set as one of its objects; a hard offset shadow is allowed on physical plates, stamps, or signs in the world; a textured or ruled ground is allowed when it is a recorded surface; grain from a scanned or drawn material is allowed when it is in the inventory; and the display line recorded in `World` may exceed `6rem` up to eight times body size once or twice a page, held inside the viewport with `min(clamp(...), 17vi)` so it fits at `320px` with enlarged text.

### Owner feedback symptom decoding

Translate vague owner comments into structural root causes and the diagnostic or repair pass that resolves them before changing tokens or markup:

| Owner symptom | Likely structural root cause | Diagnostic command and repair pass |
| --- | --- | --- |
| `"feels busy"` | Competing focal planes, excess badges or borders, tight section spacing, or redundant kickers and secondary buttons | Run `npm run audit:ui` and `npm run check:quality -- --copy-outline`; apply `distill` or `quieter` and run the "remove one thing" subtraction pass in `refinement-passes.md` |
| `"looks generic / template-like"` | Stock split hero, uniform 3-column card grids, or unspecific framing (`Swap / Squint / Describe` failure) | Run `npm run audit:composition -- --editorial-hints` and `npm run design:review` (`Taste Compass` / `Remix`); apply `bolder` or restore the recorded `World` object treatment |
| `"too dark / cold"` | Un-tinted neutral grays on dark or colored surfaces instead of hue-tinted neutrals, or uncalibrated surface steps | Inspect contrast and surface tinting with `npm run audit:ui` and `design:review` `Tune` sliders; apply `colorize` |
| `"hard to scan"` | Buried `H1`/`H2` hierarchy, Title Case or uniform headings, or dense prose blocks hiding the action | Run `npm run check:quality -- --copy-outline` and `npm run audit:composition`; apply `typeset` or `layout` and the hide-the-paragraph test |
| `"buttons feel dead / flat"` | Missing `:hover`/`:focus-visible`/`:active` states, weak action-to-ground separation, or vague labels (`Submit`, `Learn more`) | Run `npm run check:css -- --guardrails` and `npm run check:quality`; sharpen action color separation (`colorize`) and verb-plus-object labels (`clarify`) |
| `"feels slow / heavy"` | Oversized initial decoded payload (`firstScreenKB`), unthrottled scroll animations, or unpaused offscreen media | Run `npm run check:quality` (`firstScreenKB`), `npm run audit:page -- --cpu-rate 4`, and `npm run audit:motion`; trim initial media/scripts and pause offscreen surfaces |

## Stage 5, first: raise each representative page to its references

The comparison pass finds what is missing; the critique finds what is wrong. Run this for the home page and one page per archetype with its own template:

1. Serve the build (`npm run preview`, or `npm run serve:static -- --dir dist`; concept HTML with `--dir audit/visual-concepts`) and capture at `1440` and `390` wide with `npm run capture:routes -- --base <preview origin> --routes <route> --widths 1440,390 --repeat 1 --out audit/compare/<slug>`. Cap viewport-sized stages (`min(100svh, 56rem)`) so full-page captures show what visitors actually see.
2. Build one sheet per width with the built page first and the selected references after it: `npm run design:sheet -- --images audit/compare/<slug>/<file>-1440-full.png,audit/references/<id>/<file>-1440-full.png,... --labels "This page,<id>,..." --out audit/compare/<slug>-1440.jpg` (first 2.5 screens), plus a second with `--screens 8` (`<slug>-1440-page.jpg`). `capture:routes` captures scroll-driven objects at their end state and reports error pages as `SKIPPED`; on `Motion Tier: impression`, also capture a 12-frame wheel-sweep filmstrip (`npm run record:motion -- --base <preview origin> --route <route> --wheel --filmstrip audit/compare/<slug>-motion-strip.png --filmstrip-frames 12`) and pair it with the kinetic showcase benchmark's filmstrip or `digest` so the comparison reviewer judges scroll choreography, multi-plane stage depth, and lower-page kinetic continuity alongside static layout.
3. Measure against the same references: `npm run audit:composition -- --base <preview origin> --routes <route> --references audit/references/references.md`. On `task` and `editorial` sites it compares drawn objects, scroll-linked animations, rotated or masked objects, surfaces, colours, type sizes, and elements against the references' median and the studio level; on `Motion Tier: impression`, `STUDIO_LEVEL` (`654 elements`, `24 typeSizes`, WAAPI-only `136 motion`) is retired so minimalist spatial showcases are compared directly against their selected showcase references' median (crediting GSAP scroll-driven nodes, `<video>`, `<ShaderSurface>`, and floating `IndexList`). Answer arrows with objects, mediums, or motion from the world, not extra `<dl>` tables or decorative counters.
4. Give one fresh sub-agent only the two sheets, the measures, the one-line brief, the record's `World`, recorded `Site Anti-Patterns` / owner bans, and the computed body and heading sizes from the measures (so half-scale sheets do not trigger false size warnings). Branch on the recorded `Motion Tier`:
   - **On `task` and `editorial` sites:** ask it to name the **five biggest things** the references do that this page does not, written as additions from this site's own world (not copies), ranked by impact on first impression, without inventing missing facts or asking for clip-art drawings (3 in round 2).
   - **On `Motion Tier: impression` sites:** ask it to name **1 to 3 structural, scale, or medium moves (where subtractions count)** that close the gap to the showcase references — for example removing a redundant second `<dl>` specification ledger (`spec-ledger-overload`), promoting a small boxed frame into a `100svh` `<AmbientVideo>`, `<ShaderSurface>`, or `[data-z-sandwich]` cutout stage, scaling hero or closing display typography to the reference's measured `10vw`–`25vw` `digest` ratio, or replacing a multi-column sitemap footer with an Act V Closing Curtain (1 to 2 moves in round 2).
   In round 2, supply round 1's moves as built so the second reviewer keeps them unless defective. With multiple pages, pass all sheets in one prompt. Without sub-agents, answer from the sheets yourself and say so.
5. Build the comparison moves in shared components where they repeat (5 additions per page on `task`/`editorial`, or 1 to 3 structural, scale, or medium moves — subtractions count — on `Motion Tier: impression`). Write each move's CSS rules beside its component's existing rules, with the phone rule after the wide rule (appending desktop rules after phone rules breaks mobile layout). Record every round in `audit/references/references.md`:

   ```markdown
   ### Built against the references
   | page | round | sheet | the references do | we built |
   |---|---|---|---|---|
   | / | 1 | audit/compare/home-1440.jpg | full-bleed 100svh atmosphere and single floating index | promoted hero to AmbientVideo + 16vw display and deleted second dl ledger |
   ```

6. Fix visible defects before capturing (collisions, text over busy photos, cramped type, `OVERFLOW-X` at `390`). Serve the build and run `npm run check:quality -- --base <origin> --routes <the compared pages> --only first-viewport-hidden,first-viewport-scroll-motion` so no first screen opens hidden past the `2200ms` arrival window or stuck mid-entrance. Re-capture and re-measure; run a second round (max two rounds) when round 1 changed the page's composition. `npm run check:art-direction -- --require-comparison` checks the table (`5` moves in round 1 on `task`/`editorial`, `1` to `3` moves on `Motion Tier: impression`).

## Stage 5, then: look at every screen

1. Serve the build and run `npm run design:look -- --base <origin> --routes <the representative pages>`. Each page is sliced at `390` and `1440` wide into viewport-height screens on sheets under `audit/look/`.
2. Open every sheet, phone first, and fill each screen line in `audit/look/look.md`: what is read first, and any defect (cut off, overlapping, touching an edge, too small, low contrast on a photo, misaligned, empty stretch, placeholder). Write `none` only after checking each class.
3. Fix each fault in source and add one line under `## Fixed`. Build, serve, and re-run `design:look`; stop when no new fault is named.
4. Score the pages under `## Score` on the six questions of [scorecard.md](../../site-art-direction/references/scorecard.md). Name the lowest question on `Lowest:`, improve the page for it, and re-check changed screens.
5. Verify `npm run design:look -- --check` passes.

## Stage 5, then: dual-assessment critique

Run one critique per representative page (home plus one page per distinct route archetype). Freeze source edits while both assessments run so they judge the exact same build. When a sub-agent tool is exposed, spawn Assessment A and Assessment B as two isolated parallel sub-agents that cannot see each other's output; without a sub-agent tool, finish Assessment A before running Assessment B and open the report with `⚠️ DEGRADED: single-context (<reason>)`.

### Assessment A: blind design review

Give Assessment A the project root, target source path, running preview URL, brief, Art Direction Record (including `Settled Treatments` as intentional items to avoid flagging), and Stage 4 reference screenshots when present. Withhold `audit:ui`, `audit:composition`, and `check:quality` output from Assessment A until it finishes, so automated scores do not anchor human-style judgment.

Assessment A inspects the live page in its own browser tab at `390` and `1440` wide, exercises live interactions (mobile menu drawer, filters/tabs, `#id` anchor jumps under sticky headers, hover states on rows/cards, and motion-enabled scroll through arrivals or pinned scenes — checking on `Motion Tier: impression` that the five-act kinetic grammar holds from the `SplitText`/curtain opening and scroll-out handoff through multi-plane centerpiece motion, lower-band supporting scroll cadence, `Flip` state changes, the Act V Closing Curtain, and secondary routes rather than starving 80% of the page or freezing a pinned viewport around one thin line), and marks unobservable states `cannot evaluate` (naming the missing capture or interaction) instead of guessing.

Assessment A evaluates (branching on `Motion Tier`):

- **When `Motion Tier` is `impression` (Studio Spatial & Kinetic Feel Check):** evaluate **1. Design specificity** (could an unrelated business use this composition, motion grammar, and visual language unchanged?), the **5-axis Studio Spatial & Kinetic Feel Check** (`| # | Feel axis | Verdict | Evidence |`, omitting the 8-item B2B cognitive-load counter and 10-row Nielsen form heuristics on showcase routes), and **Persona red flags** below:
  1. **Arrival & monumental scale:** Act I opens at `10vw` to `25vw` showcase scale (`--text-display-hero` or `.display-fit` with `--display-fit-max`) and settles over `1.2s` to `1.8s` without FOUC or morphed-element flicker.
  2. **Spatial depth & medium variety:** visual atmosphere matches the selected showcase references' mediums (`<AmbientVideo>`, `<ShaderSurface>`, `[data-z-sandwich]` foreground cutouts via `aperture --mode room`, full-bleed `100svh` stages) rather than flat `4:3` photo boxes.
  3. **Scroll physics & pin pacing:** ticker-coupled Lenis inertia, `ScrollTrigger` scrubs, and `100svh` sticky stages advance on one frame without two-RAF jitter, `transform-percent-double-offset`, or frozen plateaus.
  4. **Restraint & breathing room:** at most one `<dl>` or `<table>` specification ledger per page (`spec-ledger-overload`), letting works breathe via `IndexList preview previewMode="floating" vtTitle`, negative space, and varied section weights.
  5. **Act V closing curtain & route handoff:** closes on a monumental Act V Closing Curtain (no multi-column small-type B2B sitemap footer) and transitions cleanly across Cross-Document View Transitions or `<PageCurtain />`.

- **When `Motion Tier` is `task`, `editorial`, or `custom` utility/product:** evaluate all five dimensions below:
1. **Design specificity:** Could an unrelated business use this composition, interaction, and visual language unchanged?
2. **Cognitive load (check the 8 items; 0–1 failures = low, 2–3 = moderate, 4+ = high):**
   - Single focus (primary task free of competing distractions)
   - Chunking (≤4 items per group)
   - Grouping (related items share proximity, border, or ground)
   - Visual hierarchy (most important item is obvious immediately)
   - One thing at a time (one decision per step)
   - Minimal choices (≤4 simultaneous options at any decision point; 5–7 pushes working memory, 8+ overloads)
   - Working memory (no need to memorize step 1 to act on step 3)
   - Progressive disclosure (secondary complexity revealed on demand)
3. **Emotional journey:** Peak-end moment, friction valleys, and reassurance at high-stakes actions (forms, booking, prices).
4. **Nielsen's 10 heuristics (0–4 each; 0 absent/broken, 1 weak, 2 partial, 3 good, 4 excellent):**
   - (1) Visibility of system status
   - (2) Match between system and real world
   - (3) User control and freedom
   - (4) Consistency and standards
   - (5) Error prevention
   - (6) Recognition rather than recall
   - (7) Flexibility and efficiency of use
   - (8) Aesthetic and minimalist design
   - (9) Help users recognize, diagnose, and recover from errors
   - (10) Help and documentation
   On Persuade or Experience pages, genuinely inapplicable heuristics (such as 7 or 10) may be marked `n/a` with a one-line reason; renormalize the total out of `4 × scored_count` rather than `/40`.
5. **Persona red flags (select 2–3 matching the page, plus 1–2 from the brief's real audience when described; applies to every tier including `impression`):**
   - **Alex (impatient power user):** skips onboarding, wants keyboard shortcuts, Esc dismiss on overlays, skips slow animations, batch actions where natural.
   - **Jordan (confused first-timer):** reads labels literally, hesitates at jargon or unlabeled icons, needs obvious first action within 5 seconds and clear confirmation/next step.
   - **Sam (accessibility-dependent):** keyboard-only and screen reader, needs visible focus, meaningful alt text, 4.5:1 contrast, non-color indicators, announced state changes, 200% zoom.
   - **Riley (stress tester):** tries empty states, long names, special chars/RTL/emoji, refresh mid-flow, unexpected inputs, back button.
   - **Casey (distracted mobile user):** one-handed thumb zone, interrupted mid-flow, slow connection, autocomplete/smart defaults, ≥44px touch targets.

Assessment A returns every defect as its own finding (`F1`, `F2`, ...) with severity (`P0` blocking/inaccessible/data loss, `P1` major UX or brand failure, `P2` noticeable friction or drift, `P3` minor polish), disposition (`FIX` for objective floor or contract breaks that route straight back to the builder, or `DOUBT` for genuine hierarchy, aesthetic, or brief-vs-reference trade-offs that require the owner's call), heuristic, exact location, issue, and fix. For each heuristic below 4, it names the finding IDs whose fixes earn the next point (`F3, F7 -> 3`). When `npm run design:review` is active for the site, pin each `DOUBT` directly onto its element via `npm run design:review -- raise-doubt --route <route> --selector "<css>" --question "<trade-off>" --options "<A|B>" --rule-ref "<record line>"` instead of silently picking a side or burying the decision in prose, and load Assessment B's JSON floor output with `npm run design:review -- import-findings --file <report.json> --source <check>` so objective floor failures appear in `Checks` separately from owner doubts.

### Assessment B: automated browser and DOM evidence

Run Baseline's automated checks against the served preview in Assessment B's own context:

- `npm run audit:ui -- --base <origin> --routes <route>` (responsive breakpoints, enlarged text scale, overflow, contrast, image cropping, sticky bars covering actions, number/word wrapping)
- `npm run audit:composition -- --base <origin> --routes <route>` (floor findings and advisory composition signals)
- `npm run check:quality -- --base <origin> --routes <route>` (copy tells, viewport visibility, runtime glitches, pre-consent behavior, SEO pixel widths)
- `npm run check:css -- --guardrails` (interaction CSS, tokens, `transition-all`, reduced motion)
- `npm run audit:motion -- --base <origin> --routes <route>` (when `Motion Tier: impression` is recorded: wheel-scroll FOUC flashes, transform conflicts, dead pinned zones, mid-crossfade overlaps, blurry dynamic upscaling, and reduced-motion settlement)

Assessment B returns exact findings, counts, URLs/viewports inspected, and any skipped or failed checks with reasons.

### Synthesize and persist

1. Reconcile Assessment A and Assessment B into one report. Classify differences as `machine-only`, `review-only`, `false-positive` (for example, closed `<details>` folds verified via `--open-details`), or `cannot evaluate` (missing capture or interaction). Suppress items covered by `Settled Treatments`.
2. Save the report to `audit/critique/<slug>.md` (one file per representative route, where `<slug>` matches `design-look.mjs`: `home` for `/`, `about` for `/about/`, `a-b` for `/a/b`). Include:
   - First-line provenance: `Method: dual-agent (A: <id>, B: <id>)` or `⚠️ DEGRADED: single-context (<reason>)`
   - On `Motion Tier: impression`: the 5-axis Studio Spatial & Kinetic Feel Check table (`| # | Feel axis | Verdict | Evidence |`); on other tiers: the Nielsen Heuristic table (`# | Heuristic | Score | Key issue / next point`) with normalized total and rating band (`>= 85%` Excellent, `70–84%` Good, `50–69%` Needs work, `< 50%` Poor)
   - Design specificity verdict (plus cognitive-load failure count on non-`impression` tiers)
   - Findings table (`ID | Severity | Source | Location | Issue | Fix | Status`)
   - Persona red flags and 2–3 strengths
   - Closing questions if 3+ priority issues remain, or the literal line `Questions skipped: <n> priority issues`
3. When acting on findings, route each fix to the matching verb in [refinement-passes.md](../../astro-site-design/references/refinement-passes.md): bland/template-like -> `bolder`; flat type -> `typeset`; monotonous rhythm -> `layout`; lost accent -> `colorize`; noisy effects -> `quieter`; excess chrome -> `distill`; unclear copy/errors -> `clarify`; edge cases/i18n/forms -> `harden`; broken widths -> `adapt`. Fix in shared tokens or components, then run `polish` across P0 and P1 issues, marking each `fixed` or `deferred with reason` in `audit/critique/<slug>.md`.
4. Verify `npm run check:art-direction -- --require-critique` passes when checking that critique reports exist for the site's representative pages. Re-critique a page only when round 1 left a P0 or P1 open.

## Stage 6: the full route set

- Run `npm run audit:ui`, `npm run audit:composition`, and `npm run check:quality` across every route family.
- Run the `harden` pass ([refinement-passes.md](../../astro-site-design/references/refinement-passes.md#harden)) on pages with forms, errors, dynamic counts, long labels, or translated text.
- Run a final `polish` pass per route family and update `audit/critique/home.md` if the home page changed.
- Verify interactive motion and interruption checks ([interaction-motion.md](../../astro-site-design/references/interaction-motion.md#interruption-test-protocol)) and throttled layout-shift checks ([rollout-verification.md](../../astro-site-design/references/rollout-verification.md#layout-shift-and-slow-load-checks)).

## Day-2 changes

A change is visible when it edits `src/styles/`, a layout, a component template, or page markup/assets in a way that alters rendered appearance; copy-only, metadata, and backend/config edits are excluded. Run the dual-assessment critique when adding a new section or layout; run `polish` (reading the craft floor first) for a narrow visual fix.
