# Design Canvas (`npm run design:review`)

Baseline ships an AI-first browser review surface (**Studio Shell v3**) for inspecting HTML concepts, static builds, and live local Astro/Worker sites side by side at desktop and phone width. Instead of dragging boxes in a traditional page builder or pasting screenshots into chat, you point directly at what should change, preview alternatives live, and send structured feedback back to your coding assistant.

![Studio Shell v3 showing a fictional sample site side by side at 1440px and 390px next to the docked Design inspector](images/review-canvas-design.png)

## Quick start

Serve a concept directory:

```sh
npm run design:review -- serve --dir audit/visual-concepts/round-1 --open
```

Or proxy a running local Astro or Worker preview (start Astro with `BASELINE_SOURCE_LOC=1` so pinned notes attach exact `.astro` file and line numbers):

```sh
npm run design:review -- serve --proxy http://127.0.0.1:4321 --open
```

Pass `--compare-url https://staging.example` to enable the split-curtain **Compare** mode against a reference deployment. Open the `Dual` view directly at `http://127.0.0.1:4410/__review/shell?path=%2F&dual=1`.

## Shell layout

- **Single-row `44px` top bar:** SSE connection dot, route switcher (discovers same-origin sitemap and navigation links), **`Checks OK`** live diagnostics pill (overflow, broken images, console errors, `<h1>` wrapping), segmented viewport switcher (**`Dual | Full | 1440 | 768 | 390`** plus optional **`Compare`**), **`Inspect`** popover, **`Inspector`** rail toggle, pulsing live status indicator while the agent works on a remix or section insert, and **`Send`**.
- **`Inspect` popover:** groups **`Sync scroll (Dual)`**, **`Layout guides`**, **`Focus rings`**, **`Pause motion`**, **`Reduced motion`**, **`Open details` / `Close details`**, **`Replay motion`**, and **`Clear state overrides`**.
- **Centered floating mode pill:** only the three canvas interaction modes: **`Comment`**, **`Remix`**, and **`Edit text`**. In `Dual` mode, modes arm both `1440px` and `390px` panes so clicks never pass through to the live site.
- **Docked `320px` right inspector rail:** pushes the preview stage cleanly with zero overlap and never scales down with wide viewports. Organized into four tabs below.

## The four inspector tabs

### 1. `Design` (Mood + Element Tune)

Auto-discovers `:root` palette tokens (resolving `oklch()`, `color-mix()`, `hsl()`, `rgb()`, and `#hex` via canvas probe), calculates real-time **WCAG 2.1 contrast badges** (`AAA`, `AA`, `AA Lg`, `FAIL`), offers macro dials that work safely with `clamp()` (`Display scale`, `Vertical airiness`, `Card radius`), includes an on-demand Google Fonts pairing preview (`Keep site fonts` makes zero external requests), and hosts **Element Tune** (`Pick element` plus spacing/radius/type sliders and numeric `:root` tokens). **`Send changes`** saves a single structured `kind: "tune"` note and wakes `design:review -- wait`.

![Design tab showing Dual preview, macro dials, palette swatches, and live WCAG 2.1 badges](images/review-canvas-design.png)

### 2. `Layers` (Reorder + `+ Add section`)

Lists top-level page bands using human-readable titles (preferring `aria-label` or heading text over bare `#id`), highlights on hover, scrolls smoothly on click, and swaps sections live across both `Dual` panes with **`↑` / `↓`**. **`Send order`** saves a structured `kind: "reorder"` comment.

Hover between rows to reveal **`+`** insertion slots, or click **`+ Add section`** to choose `Before` or `After`, pick one of 12 section types (`Testimonials`, `Pricing`, `FAQ`, `Proof / Stats`, `Feature split`, `Process`, `Team`, `Gallery`, `CTA`, `Logo strip`, `Contact`, `Custom`), add a short direction note, and request `2` or `3` variants (`kind: "insert"`).

![Layers tab showing section order and the Add section composer](images/review-canvas-layers.png)

### 3. `Remix` (In-place `A/B/C` variants)

Pick **`Remix`** in the bottom mode pill and click any section or block to open the hoisted composer with **`Section | Block`**, **`↑ Parent | ↓ Inner`**, 8 intent chips, optional direction notes, and `2` or `3` variants (`kind: "remix"`). Rendered `<img>` URLs (`mediaAssets`) are attached automatically so the agent can reuse real site photography.

Published variants preview in place via native CSS `@scope` (with hoisted, prefixed `@keyframes` and rejected global selectors). For `mode: "insert"` previews, the first pill switches to **`None`** so you can toggle the proposed section on and off without mutating the underlying page. Use **`Keep`**, **`Iterate`**, or **`Discard`** to close the loop.

![Remix tab previewing an alternate dark editorial hero across Dual panes with the hoisted composer](images/review-canvas-remix.png)

### 4. `Notes` (Pins, copy diffs, and verdict)

Clicking an element, dragging across a region seam, or saving an inline copy edit (`Edit text`, locked strictly to leaf text elements so container sections cannot be wiped) adds a rich note card showing exact `copy` before/after diffs, `design` token changes, `insert` placement, quick tag pills, **`Jump`**, **`Dismiss`**, and **`Resolve`**. Comments also trigger non-blocking Playwright crop captures (`?__br_nocap=1` suppresses pin badges during capture) saved under `audit/review-captures/`.

Pick an overall verdict (**`Approve`**, **`On track`**, **`Refine`**, or **`Rethink`**), optional score `/10`, and note, then click **`Send review`** to wake your agent. Live updates stream over `/__review/events` (`store` and `variants` SSE events).

![Notes tab showing copy diff, spacing tag, design token changes, and the Send to agent verdict card](images/review-canvas-notes.png)

## Agent CLI commands

```sh
# Block until the user clicks Send / Send changes / Send order / Request variants
npm run design:review -- wait --timeout 600

# Read active comments and metadata (includes kind, source, mediaAssets, capture path)
npm run design:review -- list

# Update comment state
npm run design:review -- ack <id> --note "Working on it"
npm run design:review -- resolve <id> --note "Fixed in Hero.astro"
npm run design:review -- dismiss <id> --note "Duplicate"

# Capture a clean ?__br_nocap=1 crop manually
npm run design:review -- snapshot --id <comment-id>

# Publish and manage scoped section remixes or new-section insert previews
npm run design:review -- variant-publish --id r-hero --key a --html a.html --css a.css --label "A · Editorial split" --route "/" --section "#hero"
npm run design:review -- variant-publish --id ins-faq --key a --html faq.html --css faq.css --mode insert --position after --section "#services"
npm run design:review -- variants
npm run design:review -- variant-clean --all

# Preview or apply a single CSS custom property change (dry-run by default)
npm run design:review -- apply-token --var --color-action --value "#0f766e" --file src/styles/global.css [--write]
```

All screenshots on this page show a fictional sample site (*Kestrel Press*) served locally via `design:review --dir`. For the agent playbook on designing high-quality remixes, see [section-remix.md](../.agents/skills/site-art-direction/references/section-remix.md); for the full Stage 4 workflow, see [Art Direction Workflow](art-direction-workflow.md).
