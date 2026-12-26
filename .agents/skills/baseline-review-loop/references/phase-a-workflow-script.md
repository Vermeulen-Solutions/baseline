# Phase A: Studio Shell v3 workflow and overlay harness

Read when exercising `npm run design:review` end to end to uncover browser UI bugs, clipping or overlap regressions, SSE `/__review/events` sync races, `wait` wakeup issues, variant/insert preview bugs, or skill ambiguities.

## 1. Frozen post-Stage-4.5 checkpoint fixture

Reuse or prepare a lightweight fixture under `C:\dev\baseline-trials\fixtures\phase-a-seed` already past Stage 4.5:

- At least 2 routes (`/`, `/detail/`), calibrated `src/styles/global.css` `:root` palette tokens (including `oklch()` or hex tokens so the Mood studio discovers pairs), and an `## Art Direction Record` in `AGENTS.md`.
- One valid `<script type="application/json" id="review-tuner">` manifest using Baseline's schema (`label`, `var` or `variable`, `min`, `max`, `unit`, `step`, `default`), plus one intentionally invalid key (for example `"cssVar"`) to verify eager load console warnings fire cleanly.
- At least 3 top-level `main > section` bands (with headings or `aria-label` values to verify human-readable `Layers` labels), one `<details>` disclosure (to test `Inspect` -> `Open details` / `Close details`), one interactive focusable CTA (to test `Focus rings`), one `.surface-glass` sticky bar, and one longer multi-word heading (to test inline Copy Edit diffs and viewport reflow).
- Publish one `replace` remix and one `mode: "insert"` preview in a scratch store when testing variant switching so the Owner Persona can test `Current | A | B | C` and `None | A` live toggling without waiting for an Implementer turn.

Before cloning `phase-a-seed`, sync `scripts/design-review.mjs`, `scripts/lib/review-shell.mjs`, `scripts/lib/review-overlay.js`, `scripts/lib/review-variants.mjs`, `scripts/lib/review-capture.mjs`, and `.agents/skills/site-art-direction/references/design-iteration.md` from `main` into `C:\dev\baseline-trials\fixtures\phase-a-seed` after any merged PR so each iteration tests current `main`. Start a run by copying the fixture cleanly (without junctioning `node_modules`; on Windows use root-qualified `robocopy /XD "<seed>\.astro" "<seed>\dist"`) into `C:\dev\baseline-trials\loop-runs\<timestamp>-phase-a\`, then launching `BASELINE_SOURCE_LOC=1` `astro dev` on a free port and proxying it via `npm run design:review -- serve --proxy http://127.0.0.1:<astroPort> --port <reviewPort> --store <runDir>\audit\review-comments.json` (both as tracked `IsDaemon: true` background processes).

## 2. Owner Persona browser script (`browser` subagent)

Send the `browser` subagent only the `http://127.0.0.1:<reviewPort>/__review/shell?path=%2F&dual=1` URL and the test matrix below. Ask it to operate Studio Shell v3 strictly as a demanding designer/owner using the real UI and report exact observed DOM state, measurements, clipping, friction, console errors, and HTTP `>= 400` responses at every step:

1. **Top bar, geometry, and responsive resize (`1440px` and `~1024px` narrow):** confirm `header.bar` stays a single row (`<= 48px`) without wrapping or clipping; confirm `#stage` sits cleanly left of `#inspector-rail` with zero overlap; check `Inspector` toggle collapse/expand; test viewport switching (`Dual` -> `Full` -> `1440` -> `768` -> `390` -> drag resize handle -> `Dual`) and confirm `Full` stays inside the shell (`?full=1`) with all chrome accessible.
2. **Route switcher, `Checks OK`, and `Inspect` popover:** open the route pill, confirm discovered routes load and filter cleanly, switch to `/detail/` and back to `/`. Open `Checks OK` and confirm live diagnostics render. Open `Inspect` and test `Sync scroll (Dual)` toggle, `Layout guides`, `Focus rings` (verify visible in both panes), `Open details` / `Close details`, `Pause motion`, `Reduced motion`, `Replay motion` (confirm preview reloads while preserving viewport mode), and `Clear state overrides`.
3. **`Harness` tab & `Tune` drawer (Context + Mood/Element Tune):** confirm `Notes` is the default active tab on load; switch to **`Harness`** and confirm the site's Art Direction Record, Decisions, Anti-Patterns, Settled Treatments, and any `[guess]` assumptions render from `/__review/context`. Toggle **`Tune`** in the top bar (confirm `#pane-design` opens with `:root` palette swatches and live WCAG 2.1 contrast badges); tweak a color token (e.g. `--color-action`) and macro dial (`Display scale`, `Vertical airiness`, `Card radius`) and verify **both** `Dual` panes update instantaneously plus contrast ratios recalculate; check `Type candidates` selector (confirm single chevron, `Keep site fonts` default makes zero external requests, and no hardcoded startup font pairings appear); click **`Pick element`**, pick a heading on the page, confirm element sliders appear at 100% scale inside the rail, drag a slider, and verify live update; click **`Reset`** and **`Done`** to return cleanly.
4. **`Layers` tab (Section Order + `+ Add section`):** confirm sections show human-readable labels (headings/`aria-label`, not bare `#id`); hover a row to verify live canvas highlight and click to jump; click `↓` on section 1 and confirm live DOM swap in **both** `Dual` panes, then click **`Reset`** to restore exact original order; hover between rows to confirm full-width `+` insertion dividers; open **`+ Add section`** (`Before | After`, site-derived/neutral type chips with no hardcoded SaaS boilerplate, direction note, `2 | 3`), verify no clipping inside the rail, and test submitting or closing cleanly with `Escape`.
5. **`Remix` mode & tab (variants + `mode: "insert"`):** confirm the centered bottom mode pill (`Comment | Remix | Edit text`) never wraps or obscures critical actions. Click **`Remix`**, click a section on the Desktop pane, and confirm the hoisted `#remix-composer` opens inside the `Remix` tab at 100% scale with **`Section | Block`**, **`↑ Parent | ↓ Inner`**, 8 intent chips, direction note, `2 | 3`, and zero horizontal clipping. If seeded remixes exist, verify `#variant-select` shows a single clean chevron, switch between `Current | A | B | C` (and `None | A` for any `mode: "insert"` preview), confirming clean DOM restoration on `Current` / `None`.
6. **`Notes` tab, comment composer, copy edit, SSE, and `wait` non-interruption:** click **`Comment`** in the mode pill, click a primary element to open the full-size inline composer inside `Notes`, attach a quick tag and note (without clicking `Send`), save, and note timestamp `T1` (confirm Implementer `wait` stays asleep across `T1`). Test region drag pin, `Mark Keep`, and **`Edit text`** inline copy edit diff. Confirm unsent badge updates on top-bar `Send` and `Send to agent` footer, verify `Copy`, `Resolve`, and zero `405`/SSE errors on `/__review/events`. Finish by choosing a verdict (`refine`), optional score `/10`, and clicking **`Send review`** (note timestamp `T2`).
7. **`Site` view and `CMS stress test`:** switch the top bar to **`Site`**, confirm discovered routes render with HTTP status and live check badges, test **`1440 | 390 | Both`** density and **`All | With notes | With issues`** filters, switch **`Live | Thumbnails`** (confirm loading shimmer clears cleanly when PNGs arrive), and pin a shared **`+ Site note`** (confirm no `Jump` button appears on the note card and long titles truncate cleanly inside the `320px` rail). Return to **`Page`** view, open **`Inspect -> CMS stress test`**, and cycle **`Long copy`** (confirm header brand wordmark stays intact at `390px`), **`Short copy`**, **`No media`** (confirm large content SVG plates become placeholders with word-boundary alt labels while logos/icons stay intact), **`Many items`** and **`Empty`** (confirm Hero CTA button clusters stay intact), verify **`Edit text`** is locked while stressed, and return to **`Real`** (confirm byte-for-byte DOM restoration and **`Checks OK`** CLS resets to `0`).
8. **Overlay capture check (Orchestrator via Playwright):** confirm `snapshot` / `captureCommentCrop` appends `?__br_nocap=1` and produces a crop with zero overlay pin badges covering headings.

## 3. Implementer turn (`Gemini Hydrogen 4 high`)

Before Phase A Step 3 starts, launch the Implementer running `npm run design:review -- wait --timeout 300`:

1. Verify `wait` wakes only after `T2` (**Send**), never at `T1`.
2. Read every active comment (`npm run design:review -- list --json`), inspect `kind` (`element`, `region`, `copy`, `tune`, `reorder`, `remix`, `insert`), `source`, `mediaAssets`, and `capture` crops.
3. Call `-- ack <id>` as work starts; for `remix`/`insert` publish previews with `variant-publish` (`--mode insert --position before|after` for inserts); for single-token updates dry-run and apply with `apply-token`; edit `.astro` sources in the trial checkout for code pins; call `-- resolve <id> --note "<text>"` once verified in Chromium (for `keep`-tagged items, preserve unchanged).
4. Record any unclear skill step, CLI error, silent console warning, or missing token rule in a scratch log returned to the Orchestrator.

## 4. Round 2 Owner verify & pass checklist

Reload `http://127.0.0.1:<reviewPort>/__review/shell?path=%2F&dual=1` in the same `browser` subagent:

- Confirm resolved items display cleanly as handled without page errors, `405`s, or lingering unsent badge count.
- Verify CSS edits, inline copy replacements, reordered sections, `remix`/`insert` previews, and visible media frames (zero blank images) at both `1440px` and `390px`.
- Select **`Approve`** and click **`Send review`** cleanly.

| Check | Expected outcome |
| --- | --- |
| Shell geometry | `header.bar <= 48px` single row, `#stage` and `#inspector-rail` zero overlap, zero horizontal rail clipping at `1440px` and `~1024px` |
| Mode pill & `Inspect` | Bottom pill shows only `Comment`, `Remix`, `Edit text`; `Inspect` popover houses overlays/emulation cleanly |
| `Harness` & `Tune` | `Notes` opens by default; `Harness` renders `/__review/context` (Art Direction Record, decisions, settled thumbnails); top-bar `Tune` opens palette, WCAG 2.1, macro dials, site-derived font candidates, and hoisted Element Tune sliders at 100% scale and resets cleanly |
| `Layers` tab | Human-readable labels, hover highlight, live `Dual` reorder + exact `Reset`, full-width `+` slots, and `+ Add section` (`kind: "insert"`) |
| `Remix` tab | Hoisted `Section | Block` + `↑ Parent | ↓ Inner` composer, single `#variant-select` chevron, `Current` / `None` restore cleanly |
| `Notes` & SSE | Full-size composer inside `Notes`, live SSE pushes on `/__review/events` (`store` + `variants`), zero `405` errors |
| Premature wakeups | Zero wakes while pinning, tuning, or saving before **Send** |
| `Site` view & stress test | `Live | Thumbnails` shimmer and fallback work, shared site notes omit `Jump`, long titles truncate inside `320px`, `No media` handles large SVG plates, Hero CTAs survive `Many items`/`Empty`, brand wordmark stays intact, and returning to `Real` clears synthetic CLS |
| Clean captures | `?__br_nocap=1` suppresses overlay pins and toolbar inside `review-captures/<id>.png` |
| Verdict lifecycle | `refine` -> Implementer `ack` / `resolve` -> Owner `approve` roundtrips without SSE stalls |
