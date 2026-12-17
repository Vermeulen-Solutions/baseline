# Phase A: `design:review` workflow and overlay harness

Read when exercising `npm run design:review` end to end to uncover browser UI bugs, SSE sync races, `wait` wakeup regressions, `#review-tuner` schema gaps, or skill ambiguities.

## 1. Frozen post-Stage-4.5 checkpoint fixture

Reuse or prepare a lightweight fixture under `C:\dev\baseline-trials\fixtures\phase-a-seed` already past Stage 4.5:

- 2 routes (`/`, `/detail/`), minimal calibrated `src/styles/global.css` tokens, and an `## Art Direction Record` in `AGENTS.md`.
- One valid `<script type="application/json" id="review-tuner">` manifest using Baseline's schema (`label`, `var` or `variable`, `min`, `max`, `unit`, `step`, `default`), plus one intentionally invalid key (for example `"cssVar"`) or spacing defect to verify eager load console warnings and comments fire cleanly.
- Clean copy (`data-surface` or `[data-ground]` toggle, one `.surface-glass` sticky bar, 1 interactive disclosure, and 1 longer multi-word heading to exercise inline Copy Edit diffs and viewport reflow).

Before cloning `phase-a-seed`, sync `scripts/design-review.mjs`, `scripts/lib/review-overlay.js`, and `.agents/skills/site-art-direction/references/design-iteration.md` from `main` into `C:\dev\baseline-trials\fixtures\phase-a-seed` after any merged PR so each iteration tests current `main`. Start a run by copying the fixture cleanly (without junctioning `node_modules`; on Windows use root-qualified `robocopy /XD "<seed>\.astro" "<seed>\dist"`) into `C:\dev\baseline-trials\loop-runs\<timestamp>-phase-a\`, then launching `BASELINE_SOURCE_LOC=1` `astro dev` on a free port and proxying it via `npm run design:review -- serve --proxy http://127.0.0.1:<astroPort> --port <reviewPort> --store <runDir>\audit\review-comments.json` (both as tracked `IsDaemon: true` background processes).

## 2. Owner Persona browser script (`browser` subagent)

Send the `browser` subagent only the `http://127.0.0.1:<reviewPort>` URL and the test matrix below. Ask it to report exact observed DOM/UI state at every step:

1. **Top viewport bar while scrolled (`Full` -> `1440` -> scroll -> `768` -> `390` -> `Full`):** confirm `.top-vp-bar` (`Replay` and viewport buttons) stays pinned top-right at every width and scroll depth without overlapping site controls.
2. **Width drag handle & Replay:** drag the resize handle inside `320–1600px` and click **Replay**; confirm the preview reloads cleanly to replay entrance motion while preserving the dragged viewport width and previously saved comments (transient unsaved UI toggles reset on reload).
3. **Tune slider + unsent badge (`wait` non-interruption check):** confirm via Playwright (since browser-subagent HUDs may surface only `console.error`) that `#review-tuner` emitted an eager load `console.warn` for the intentional invalid key, then adjust a Tune slider and click **Save as comment** without clicking **Send**. Verify the unsent-changes badge (`data-unsent-count`) updates on **Send**, and report timestamp `T1` so the Orchestrator confirms the Implementer's `design:review -- wait` stayed asleep across `T1`.
4. **Element pin + quick tag + Keep mark + media scan:** enable pin mode, click a primary element on `/` to attach a `refine` note with a quick tag chip, mark one good section with the one-click **Keep** mark, and scan visible card and media frames for blank or broken images.
5. **Drag-region pin & inline Copy Edit (`e`):** while in Comment mode (`c`), click and drag a rectangle across a spacing seam to create a drag-region pin, then toggle **Edit text** (`e`), rewrite a short headline inline, and save the captured before/after diff comment.
6. **Pause (`p`) & Send verdict:** press Pause (`p`) during a transition/animation, click **Send** with score and verdict (`refine`), and note timestamp `T2`.

## 3. Implementer turn (`Gemini Hydrogen 4 high`)

Before Phase A Step 3 starts, launch the Implementer running `npm run design:review -- wait --timeout 300`:

1. Verify `wait` wakes only after `T2` (**Send**), never at `T1`.
2. Read every active comment (`npm run design:review -- list --json`), verify `.astro` source coordinates (`BASELINE_SOURCE_LOC=1`), call `-- ack <id>` as fixes start, apply edits in the trial checkout, and call `-- resolve <id> --note "<text>"` once verified in Chromium (for `keep`-tagged items, preserve the section unchanged and close with `resolve <id> --note "Kept unchanged per keep mark"`).
3. Record any unclear skill step, CLI error, silent console warning, or missing token rule in a scratch log returned to the Orchestrator.

## 4. Round 2 Owner verify & pass checklist

Reload or revisit `http://127.0.0.1:<reviewPort>` in the same `browser` subagent (or reopen after reload):

- Confirm resolved items display cleanly as handled without page errors or lingering unsent badge count.
- Verify the CSS edits, inline copy replacement, header/section layout, and all visible card/media frames (zero blank images) at `1440px` and `390px`.
- Select **Approve / Settled** and click **Send** cleanly.

| Check | Expected outcome |
| --- | --- |
| Premature wakeups | Zero wakes while pinning, tuning, or clicking **Save as comment** before **Send** |
| Top viewport bar | Accessible at top-right at `Full`, `1440`, `768`, `390`, and scrolled states |
| Unsent feedback | Unsent badge shows count > 0 after comment save until **Send** resets it |
| `.astro` pins | Proxy attaches exact source file and line numbers when `BASELINE_SOURCE_LOC=1` is active |
| Verdict lifecycle | `refine` -> Implementer `ack` / `resolve` -> Owner `approve` roundtrips without SSE stalls |
