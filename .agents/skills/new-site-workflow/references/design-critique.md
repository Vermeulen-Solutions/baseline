# Design critique and Stage 5 to 6 passes

Read at Stage 5 and Stage 6, on a day-2 visible change, or whenever a step asks for a design critique, polish, or hardening pass. Baseline runs critiques natively with two independent assessments, its own browser scripts (`design:look`, `audit:composition`, `audit:ui`, `check:quality`), and saved reports under `audit/critique/`. No external skill launcher or separate `PRODUCT.md`-only reader is required.

For scoped day-2 refinement verbs (`polish`, `bolder`, `quieter`, `distill`, `typeset`, `layout`, `colorize`, `clarify`, `harden`, `adapt`) and the craft-floor checklist, read [refinement-passes.md](../../astro-site-design/references/refinement-passes.md).

## Before the first pass

1. **Gather the context files.** Read the brief (`PRODUCT.md` when present, or the brief section in `AGENTS.md`), the Art Direction Record in `AGENTS.md` (including any `Settled Treatments` and `Site Anti-Patterns`), and the Stage 4 selected references in `audit/references/references.md`.
2. **One direction process.** `site-art-direction` owns Stage 4: candidate ideas, concepts, and the Art Direction Record. Do not open a competing direction flow during critique or polish.
3. **Read the craft floor before every UI edit** made from a finding, including small ones: [refinement-passes.md](../../astro-site-design/references/refinement-passes.md#craft-floor). The recorded `World` (see [world building](../../site-art-direction/references/world-building.md)) settles seven surface exceptions: a label above a heading is allowed when it carries a needed fact (a date, an hour, a price, a count) or is the field label of the object; a word or phrase of a heading set apart is allowed once in the page heading or consistently across every heading; a row of large figures is allowed for real subject data set as one of its objects; a hard offset shadow is allowed on physical plates, stamps, or signs in the world; a textured or ruled ground is allowed when it is a recorded surface; grain from a scanned or drawn material is allowed when it is in the inventory; and the display line recorded in `World` may exceed `6rem` up to eight times body size once or twice a page, held inside the viewport with `min(clamp(...), 17vi)` so it fits at `320px` with enlarged text.

## Stage 5, first: raise each representative page to its references

The comparison pass finds what is missing; the critique finds what is wrong. Run this for the home page and one page per archetype with its own template:

1. Serve the build (`npm run preview`, or `npm run serve:static -- --dir dist`; concept HTML with `--dir audit/visual-concepts`) and capture at `1440` and `390` wide with `npm run capture:routes -- --base <preview origin> --routes <route> --widths 1440,390 --repeat 1 --out audit/compare/<slug>`. Cap viewport-sized stages (`min(100svh, 56rem)`) so full-page captures show what visitors actually see.
2. Build one sheet per width with the built page first and the selected references after it: `npm run design:sheet -- --images audit/compare/<slug>/<file>-1440-full.png,audit/references/<id>/<file>-1440-full.png,... --labels "This page,<id>,..." --out audit/compare/<slug>-1440.jpg` (first 2.5 screens), plus a second with `--screens 8` (`<slug>-1440-page.jpg`). `capture:routes` captures scroll-driven objects at their end state and reports error pages as `SKIPPED`; on `Motion Tier: impression`, also capture a 12-frame wheel-sweep filmstrip (`npm run record:motion -- --base <preview origin> --route <route> --wheel --filmstrip audit/compare/<slug>-motion-strip.png --filmstrip-frames 12`) and pair it with the kinetic showcase benchmark's filmstrip or `digest` so the comparison reviewer judges scroll choreography, multi-plane stage depth, and lower-page kinetic continuity alongside static layout.
3. Measure against the same references: `npm run audit:composition -- --base <preview origin> --routes <route> --references audit/references/references.md`. It compares drawn objects, scroll-linked animations, rotated or masked objects, surfaces, colours, type sizes, and elements against the references' median and the studio level. An arrow marks measures under half of the higher median; answer arrows with objects, layers, or motion from the world, not decoration that moves a counter.
4. Give one fresh sub-agent only the two sheets, the measures, the one-line brief, the record's `World`, recorded `Site Anti-Patterns` / owner bans, and the computed body and heading sizes from the measures (so half-scale sheets do not trigger false size warnings). Ask it to name the five biggest things the references do that this page does not, written as additions from this site's own world (not copies), ranked by impact on first impression, without inventing missing facts or asking for clip-art drawings. In round 2, supply round 1's additions as built so the second reviewer keeps them unless defective. With multiple pages, pass all sheets in one prompt and ask for five per page. Without sub-agents, answer from the sheets yourself and say so.
5. Build the five additions in shared components where they repeat. Write each addition's rules beside its component's existing rules, with the phone rule after the wide rule (appending desktop rules after phone rules breaks mobile layout). Record every round in `audit/references/references.md`:

   ```markdown
   ### Built against the references
   | page | round | sheet | the references do | we built |
   |---|---|---|---|---|
   | / | 1 | audit/compare/home-1440.jpg | full-width object anchors the first screen | hero rendered as the full-width programme board |
   ```

6. Fix visible defects before capturing (collisions, text over busy photos, cramped type, `OVERFLOW-X` at `390`). Serve the build and run `npm run check:quality -- --base <origin> --routes <the compared pages> --only first-viewport-hidden,first-viewport-scroll-motion` so no first screen opens hidden or stuck mid-entrance. Re-capture and re-measure; run a second round (three biggest additions, max two rounds) when round 1 changed the page's composition. `npm run check:art-direction -- --require-comparison` checks the table.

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

Assessment A inspects the live page in its own browser tab at `390` and `1440` wide, exercises live interactions (mobile menu drawer, filters/tabs, `#id` anchor jumps under sticky headers, hover states on rows/cards, and motion-enabled scroll through arrivals or pinned scenes — checking on `Motion Tier: impression` that the four-act kinetic grammar holds from the `SplitText`/curtain opening and scroll-out handoff through multi-plane centerpiece motion, lower-band supporting scroll cadence, `Flip` state changes, and secondary routes rather than starving 80% of the page or freezing a pinned viewport around one thin line), and marks unobservable states `cannot evaluate` (naming the missing capture or interaction) instead of guessing.

Assessment A evaluates:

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
5. **Persona red flags (select 2–3 matching the page, plus 1–2 from the brief's real audience when described):**
   - **Alex (impatient power user):** skips onboarding, wants keyboard shortcuts, Esc dismiss on overlays, skips slow animations, batch actions where natural.
   - **Jordan (confused first-timer):** reads labels literally, hesitates at jargon or unlabeled icons, needs obvious first action within 5 seconds and clear confirmation/next step.
   - **Sam (accessibility-dependent):** keyboard-only and screen reader, needs visible focus, meaningful alt text, 4.5:1 contrast, non-color indicators, announced state changes, 200% zoom.
   - **Riley (stress tester):** tries empty states, long names, special chars/RTL/emoji, refresh mid-flow, unexpected inputs, back button.
   - **Casey (distracted mobile user):** one-handed thumb zone, interrupted mid-flow, slow connection, autocomplete/smart defaults, ≥44px touch targets.

Assessment A returns every defect as its own finding (`F1`, `F2`, ...) with severity (`P0` blocking/inaccessible/data loss, `P1` major UX or brand failure, `P2` noticeable friction or drift, `P3` minor polish), heuristic, exact location, issue, and fix. For each heuristic below 4, it names the finding IDs whose fixes earn the next point (`F3, F7 -> 3`).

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
   - Heuristic table (`# | Heuristic | Score | Key issue / next point`) with normalized total and rating band (`>= 85%` Excellent, `70–84%` Good, `50–69%` Needs work, `< 50%` Poor)
   - Design specificity verdict and cognitive-load failure count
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
