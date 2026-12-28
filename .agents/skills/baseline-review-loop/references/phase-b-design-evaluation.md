# Phase B: design quality and feedback fidelity evaluation

Read after Phase A is green to stress-test whether Baseline's art-direction and Astro skills generate distinctive designs and whether the Implementer executes Owner Persona design critiques accurately without introducing regressions.

## 1. Rotating compact briefs (prevent overfitting)

Alternate across four concise starting briefs under `C:\dev\baseline-trials\fixtures\` with pre-gathered `audit/world/` images so the loop evaluates design judgment instead of asset scraping or CMS scaffolding:

| Rotation | Brief summary | Visual challenge tested |
| --- | --- | --- |
| **Brief 1 (Bilingual Atelier)** | Independent bicycle framebuilder in Swiss French + English (default), dark/light surface toggle, one `.surface-glass` header/callout | Long French title reflow, tabular pricing/hours facts, missing testimonials honesty, dark/light contrast |
| **Brief 2 (Nocturnal Concert Hall)** | Small independent chamber & electronic venue (`Motion Tier: impression`), dark-first grounds, schedule table + programme highlights | Dark-ground elevation monotonicity, asymmetric split vs. calendar legibility, motion containment at `390px` |
| **Brief 3 (Civic Makerspace Timetable)** | Community wood/metal shop directory (`Layout Grid: columns`), filterable workshop table, open-hours strip | Non-card list presentation, tabular numbers, dense multi-column collapse to `390px` without squeezed strips |
| **Brief 4 (Kinetic Sound & Light Pavilion)** | Seasonal spatial acoustics and kinetic light installation venue (`Motion Tier: custom`, `Layout Grid: freeform`), bespoke interactive `<canvas>`/2.5D acoustic depth stage + filterable installation chambers | Asymmetric dark-gallery composition, reduced-motion static canvas fallback, `--noscript` readability, custom interactive state cleanup |

Start directly at Stage 4 concepts (`audit/visual-concepts/round-1/`) or a Stage 5 seed section, using pre-populated Stage 1–3 context files.

## 2. Per-component/section capture & objective metrics (Before and After)

Before asking the Owner Persona to inspect and again after the Implementer finishes fixing pins, the Orchestrator captures component/section evidence and automated metrics against the running server:

1. **Cropped screenshots per section/component (plus live-motion scroll probes on `impression`):**
   `npm run review:capture-sections -- --base http://127.0.0.1:<port> --routes /,/detail/ --out <run>/crops-before` (or `node C:\dev\emdash-baseline\scripts\capture-sections.mjs ...` on static trial fixtures), and repeat into `crops-after`.
   Inspect individual `<header>`, `<section>`, `<footer>`, and `.card` PNGs directly at `1440px` and `390px` so small layout defects, broken edges, or vertical emptiness are never masked by scaled-down full-page thumbnails. Because `capture-sections.mjs` captures reduced-motion static fallbacks by default, supplement it on `Motion Tier: impression` builds with a Playwright live-scroll probe sampling every ~5% across pinned scene tracks so brief mid-crossfade caption collisions cannot hide between settled plateaus.
2. **Check `manifest.json` flags & Silent Defect Recall Check:** record counts of `tall-heading` (`>500px`), `horizontal-overflow`, `clipped-text` (text overflowing an `overflow: hidden` / `overflow-x: clip` ancestor, viewport right edge, or fixed-height `overflow-y: hidden|clip` box), `squeezed-column` (`< 150px` multi-column prose at `<= 480px`), `stuck-invisible` (`opacity: 0` content), `broken-image`, `shader-not-ready`, `wrapped-header` (`>1` row), `overlay-occlusion`, `anchor-clipped-by-header`, `large-gap-above` (`>180px`), and `empty-band`. Cross-check every `clipped-text`, `squeezed-column`, `stuck-invisible`, `broken-image`, and `shader-not-ready` flag from `review:capture-sections` and `audit:ui` against Studio Shell's live `Checks` pill (`#diag-pop`) at `1440px` and `390px` so silent defects never hide behind a green `Checks OK` badge. On `Motion Tier: impression`, confirm `.curtain-stack` crops preserve rounded curtain headroom (`--curtain-overlap`), `[data-shader-surface]` plates paint non-blank WebGL frames (`[data-shader-ready="true"]` / `[data-shader-texture-ready="true"]`), and `--compare` matches pinned notes using document scroll offsets.
3. **Run Baseline UI/quality gates (prefer built `dist/` preview for clean final verification):**
   Run `audit:ui` and `check:quality` against a local `npm run build` + `astro preview` server when confirming clean final gates so `astro-dev-toolbar` never injects false `focus-invisible`/`focus-obscured` or dev-bundle noise, while keeping `BASELINE_SOURCE_LOC=1` dev + `design:review` for interactive pin review and `review:capture-sections`:
   - `npm run audit:ui -- --base <origin> --routes <routes> --widths auto` (includes `dead-arbitrary-class`, `nav-weight-mismatch`, `control-misaligned`, `collapsed-focus-leak`, enlarged phone text, and explicit `notChecked`)
   - `npm run audit:composition -- --base <origin> --routes <routes>` (checks `hero-copy`, `closing-band`, `layout-grid`, `even-rhythm`, `text-cut`, `text-squeezed`, `placeholder-text`)
   - `npm run check:quality -- --base <origin> --routes <routes>` (weights, CLS, SERP meta, runtime glitch, pre-consent cleanliness)
4. **Run dual-assessment design critique pass:** follow [design-critique.md](../../new-site-workflow/references/design-critique.md) (save report under `audit/critique/`, record overall score, P0/P1 findings, and specificity verdict rather than running automated audits alone).

## 3. Owner Persona visual defect rubric (`browser` subagent)

Give the `browser` subagent the review URL plus the cropped section defects flagged above (without exposing source files) and instruct it to behave as a demanding, detail-focused client inspecting at `1440px` and `390px`:

- Flag **spacing and vertical rhythm** faults: dead vertical space, sections touching viewport edges (`padding-inline` missing on full-bleed grounds), inconsistent sibling gaps, or cramped headings.
- Flag **alignment and header defects**: wrapped navigation rows (`headerRowCount > 1`), misaligned toggle/CTA baselines, off-grid captions or labels.
- Flag **typography & copy issues**: oversize hero `<h1>` wrapping across too many lines, orphaned single-word last lines, stiff template wording, missing non-breaking thin spaces before French `:`, `;`, `?`, `!`, or untruthful filler claims.
- Flag **template clichés, generic sameness, & low visual ambition ("too boring")**: uniform stacked bands (generic hero + 3-column card grid + symmetrical sections repeated down the page), or Baseline's recurring structural silhouette (full-bleed photo + left H1 with 1–2 italic accent words + pill CTA + 4-column bottom fact strip hero, uniform 64px top bar, repeated 1–4 left mono rail / 5–12 content splits on every section, and 1px bordered boxes around every component), `.image-fallback` placeholders, crude geometric placeholders instead of real photography/material textures, or decorative index numbers without sequence meaning. Do **not** award `8+/10` or `Approve` to a polite, bare text-and-hairlines spec sheet just because its margins and contrast are tidy: if `audit:composition` flags `[no-signature]` or `[bare-page]`, or the page has near-zero visual media/surface depth/scale contrast when the brief calls for showcase craft, cap the score at `<= 6.5/10` and send verdict `rethink` rather than polishing copy or padding. On `Motion Tier: impression` briefs, also judge spatial continuity (`.curtain-stack`, `.aperture-expand`, `.ground-shift`, `[data-z-sandwich]`), monumental display scale, optical/media depth (`ShaderSurface`, `AmbientVideo`, floating `IndexList` previews), and scroll choreography rather than static cleanliness alone.
- Leave **4 to 6 specific, actionable pins** (including at least 1 drag-region pin on a gap/alignment flaw, 1 `Design` tab macro dial or Element Tune nudge saved via `Send changes`, and 1 inline copy edit at `390px` or `1440px`; use `Remix` or `Layers` `+ Add section` whenever a band needs structural alternatives or a missing section), then send verdict `refine` (or `rethink` when structural layout or templated aesthetic needs a redesign).

## 4. Implementer response & pin-by-pin fidelity grading

After the Implementer finishes its `design:review -- wait --timeout 600`, `ack <id> --note "..."`, edit, and `resolve <id> --note "..."` cycle:

1. **Run After `review:capture-sections`, `audit:ui`, `audit:composition`, and the design critique.** Wait for every background review or critique browser subagent to finish before stopping the Astro dev/preview server so late probes never hit `ERR_CONNECTION_REFUSED`.
2. Send the Owner Persona back into the live `design:review` browser session (Round 2) to inspect every resolved pin alongside adjacent sections at both `1440px` and `390px`.
3. Grade each original pin in the report using exact statuses:
   - `fixed-cleanly`: requested change verified in before/after crops and metrics with zero side regressions.
   - `partially-fixed`: addressed one viewport or part of the pin while leaving an adjacent alignment, contrast, or spacing flaw.
   - `missed`: resolved in `design:review` without solving the visible symptom.
   - `regressed`: fixed the target pin but introduced a new flag (`wrapped-header`, overflow, gap seam, or lower critique rating).
