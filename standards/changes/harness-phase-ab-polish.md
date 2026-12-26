---
bump: none
platforms: [emdash, static]
areas: [tooling]
adoption: none
visible: no
database: no
---

# Polish Studio Shell v3 interactions, learning promotion, BOM import, and sticky-header section crops

Fixes ten harness and review-canvas issues uncovered during Phase A and Phase B evaluation runs:

- Prevents accidental text selection across Studio Shell chrome and preview iframes during Tune slider drags and region comment drags (`review-shell.css`, `review-shell-client.js`, `review-overlay.js`).
- Restricts floating Remix staging strips to when the Remix tab, Remix tool, or Remix composer is active so Dual-mode headings stay unobstructed while reviewing `Notes`, `Harness`, or `Layers`.
- Tightens narrow-desktop (`1024px`) Studio Shell header spacing so `header.bar` stays at `0px` overflow while keeping the `Harden`/`Explore` mode toggle visible.
- Clamps the overlay Remix selection pill to its measured width and below sticky headers so phone (`390px`) frames never clip off the right edge or cover header controls.
- Keeps `Tune` slider accessible names static (`aria-label`) while updating live formatted values through `aria-valuetext`.
- Strips `[guess]` markers from promoted `PRODUCT.md` assumptions in `applyApprovedLearning` so `AGENTS.md` passes `check:art-direction` cleanly.
- Decodes UTF-8 BOM and UTF-16LE/BE BOM JSON files in `design:review import-findings` so Windows PowerShell redirection outputs import cleanly.
- Focuses inline `Edit text` targets explicitly (`window.focus()`, `el.focus()`) and suppresses outer single-key shortcuts while inline editing is active.
- Stamps `data-baseline-crop-target` once at `scrollY = 0` inside `scripts/capture-sections.mjs` so sticky headers never shift section crop indices or drop footers after scrolling.
- Preserves the active route path when switching between `Full` and `Dual` preview modes in Studio Shell v3.
- Tightens the maintainer-only `baseline-review-loop` Phase B Owner Persona rubric so bare, low-ambition text-and-hairlines pages (`[bare-page]`, `[no-signature]`, near-zero visual depth) are capped at `<= 6.5/10` with `rethink` instead of earning `Approve` for tidy spacing, and raises the recommended `wait` timeout to `600s`.

## For sites

Nothing required for existing sites; sites syncing updated Baseline tooling receive these Studio Shell and capture fixes automatically.
