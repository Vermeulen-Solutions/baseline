# Design Canvas (`npm run design:review`)

Baseline ships a context-first browser review studio (**Studio Shell v3**) for inspecting HTML concepts, static builds, and live local Astro/Worker sites side by side at desktop and phone width. Instead of dragging boxes in a page builder or pasting screenshots into chat, you inspect the rendered site beside its active design constraints, answer explicit doubts from your coding assistant, edit copy or dial tokens live, compare scoped variants in place, and approve or reject learned rules before sending structured feedback back.

![Studio Shell v3 showing a Motion Tier impression Baseline showcase site side by side at 1440px and 390px next to the docked Harness inspector](images/review-canvas-harness.png)

## Quick start

### Opening the Design Canvas on an existing site

To review and steer a live local Astro or EmDash site with your coding assistant, run the site dev server, proxy it through Studio Shell, and keep your assistant listening for feedback. Older Baseline sites that predate Studio Shell v3 need a reviewed [Baseline update](baseline-updates.md) before `npm run design:review` is available.

1. **Start Astro with source locations enabled** (attaches exact `.astro` file and line numbers to every pin and copy diff):

macOS / Linux:

```sh
BASELINE_SOURCE_LOC=1 npm run dev
```

Windows PowerShell:

```powershell
$env:BASELINE_SOURCE_LOC = '1'; npm.cmd run dev
```

2. **Open Studio Shell against the printed local origin** (replace `4321` with the port Astro printed; defaults to **`Harden`** mode):

macOS / Linux:

```sh
npm run design:review -- serve --proxy http://127.0.0.1:4321 --open
```

Windows PowerShell:

```powershell
npm.cmd run design:review -- serve --proxy http://127.0.0.1:4321 --open
```

When `--proxy` points to a strict loopback origin (`127.0.0.1`, `[::1]`, or `localhost`), `design:review serve` probes reachability at startup and fails over automatically across IPv4 and IPv6 loopback (`127.0.0.1` <-> `[::1]` <-> `localhost`) on `ECONNREFUSED` for HTTP requests, WebSocket HMR upgrades, and `/__review/pages` route discovery while preserving strict loopback-only validation and exact `Host` header forwarding. On Windows hosts where `astro dev` binds `[::1]:4321`, `--proxy http://127.0.0.1:4321` logs the failover to `http://[::1]:4321` automatically; if neither IPv4 nor IPv6 is listening, startup prints an actionable hint naming the failing URL and `npm run dev`.

3. **Keep your assistant on standby:** ask your coding assistant to run `npm run design:review -- wait --timeout 600` (see the copy-paste prompt in [Prompt Library](prompt-library.md#opening-the-design-canvas-on-an-existing-site-live-review-loop)). While a `wait` process is active, the top bar and `SEND TO AGENT` manifest show a green **`Agent ready`** indicator so notes, copy edits, remixes, and token changes are picked up within seconds. If **`No agent waiting`** is shown, you can still pin notes and edit copy, then ask your assistant to read `npm run design:review -- list` or start `wait` whenever you are ready.

### Serving static HTML concepts

Serve a concept directory directly (defaults to **`Explore`** mode for `audit/visual-concepts/`):

```sh
npm run design:review -- serve --dir audit/visual-concepts/round-1 --open
```

### Useful `serve` flags and direct URLs

Pass `--mode explore`, `--mode harden`, or `--mode client` to set the review posture explicitly, `--routes /,/about,/pricing` to specify an explicit route list for the switcher and bird's-eye **`Site`** view, `--compare-url https://staging.example` to enable split-curtain **Compare** mode against a reference deployment, or `--client-share` to create a tokenized read-only preview for a client. Open `Dual` view directly at `http://127.0.0.1:4410/__review/shell?path=%2F&dual=1`, bird's-eye overview at `http://127.0.0.1:4410/__review/shell?view=site`, or local Client Review Mode at `http://127.0.0.1:4410/__review/shell?mode=client`.

## Shell layout

- **Single-row `44px` top bar:** SSE connection dot, **`Page | Site`** view toggle, route switcher (discovers same-origin sitemap, navigation links, nested `--dir` HTML routes, or explicit `--routes`, keeping Dual panes synced across navigations), **`Explore | Harden`** posture badge (`Explore` allows freeform concept adjustments; `Harden` activates nearest-token `Snap` / `Snapped` hints in `Tune`), **`Checks`** live diagnostics pill (starting at **`Connecting`**, switching to **`Proxy error`** with an inline stage recovery banner, **`Retry now`**, and live SSE `upstream` auto-reconnect whenever the upstream dev server is unreachable or stops, or **`Unavailable`** on HTTP `>= 400` responses so **`Checks OK`** only renders after an HTML `200` preview mounts the review overlay; combining live DOM checks for horizontal overflow exempting `.bleed` wrappers while catching non-bleed overflowing descendants, `clipped-text` inside `overflow: hidden` / `overflow-x: clip` containers, self-clipped `<button>` / `<summary>` controls, and fixed-height vertical text boxes, `stuck-invisible` `opacity: 0` elements in view, `squeezed-column` `< 150px` mobile prose columns at `<= 480px`, `broken-images`, `upscaled-image` `> 2×` natural width, in-view or `0x0` `unready-canvas` shader surfaces, heading wrapping, CLS, and console errors with imported `check:quality`, `audit:ui`, `audit:composition`, and `audit:motion` findings including `blank-screen` and advisory copy diagnostics, where each element-scoped item in `#diag-pop` includes one-click **`Jump`** to scroll and highlight the exact element in the right `desktop` or `phone` pane and **`Pin`** to open the comment composer pre-targeted to that element, while route-scoped findings offer **`Pin route note`** targeting `main`), segmented viewport switcher (**`Dual | Full | 1440 | 768 | 390`** plus optional **`Compare`** and **`Rounds`** Time Machine toggle in `Page` view, swapping cleanly to **`1440 | 390 | Both`** density in `Site` view), **`Tune`** slide-over drawer button, **`⌘K`** command palette and shortcut cheat-sheet button, **`Inspect`** popover (with an amber indicator dot while a stress preset is active), **`Inspector`** rail toggle, honest 3-state status pill (**`Queued: <subject> (Send)`** while queued locally, clicking jumps to the `Send` card; **`Waiting: <subject>`** after dispatch while waiting for pickup; **`Adding <section>...`** / **`Remixing <section>...`** with a live elapsed timer once the agent acknowledges with `ack`), and **`Send`**.
- **`Inspect` popover:** groups **`Sync scroll (Dual)`**, **`Focal point & contrast`** (contextual photo focal-point reticle and real-pixel overlay text contrast inspector), **`Motion scrubber`** (manual override for the 0% to 100% scroll-choreography timeline and slow-motion bar), **`Layout guides`**, **`Focus rings`**, **`Pause motion`**, **`Reduced motion`**, **`Open details` / `Close details`**, **`Replay motion`**, **`Clear state overrides`**, and the **`CMS stress test`** selector.
- **Keyboard shortcuts & Command Palette (`Cmd/Ctrl+K` or `?`):** shortcuts work both from the outer shell and from inside focused preview iframes (`C` Comment, `R` Remix, `E` Edit text, `G` Guides, `P` Pause motion, `1`–`5` viewports, `[` / `]` routes, `Esc` exit active tool or close overlays). While an inline `Edit text` field has focus, single-key shortcuts yield to normal typing.
- **Centered floating mode pill:** only the three mutually exclusive canvas interaction modes: **`Comment`**, **`Remix`**, and **`Edit text`** (plus a one-click **`Exit stress`** chip while stressed). In `Dual` mode, modes arm both `1440px` and `390px` panes so clicks never pass through to the live site, and `Edit text` mirrors live edits across both panes. While a stress preset other than `Real` is active, **`Edit text`** is disabled so synthetic copy is never saved as a real copy diff.
- **Docked `320px` right inspector rail:** pushes the preview stage cleanly with zero overlap and never scales down with wide viewports. Organized around four workflow tabs (**`Notes | Harness | Remix | Layers`**), keeping token and motion sliders out of the daily review path inside the top-bar **`Tune`** drawer.

## Whole-site bird's-eye view (`Site`)

Switch the top bar to **`Site`** (or open `http://127.0.0.1:4410/__review/shell?view=site`) to inspect every discovered public route side by side as a contact sheet. Routes come from `--routes`, `sitemap.xml` / `sitemap-index.xml`, same-origin navigation links, or `--dir` HTML files (capped cleanly at 36 overview cards with lazy `IntersectionObserver` mounting and a concurrency limit for live previews).

- **Density & filters:** swap the center control between **`1440`**, **`390`**, and **`Both`**, and filter cards by **`All`**, **`With notes`**, or **`With issues`**.
- **Card telemetry:** each card displays its route path, HTTP status badge (`200`, `404`, etc.), live check badge (overflow, broken images, console errors, `<h1>` wrapping, CLS, active stress issues, and imported `check:quality`, `audit:ui`, `audit:composition`, and `audit:motion` findings for that route), and open review note count.
- **Thumbnails & live upgrade:** switch the **`Live | Thumbnails`** toggle to **`Thumbnails`** to render cached Playwright PNG snapshots (`?__br_nocap=1`, honoring the active `stressPreset`) through `/__review/thumb` with a loading shimmer until each frame finishes rendering. Hovering or focusing a thumbnail card upgrades it to a live iframe, and active Tune or Remix previews automatically reflect across mounted cards.
- **Cross-site notes & Carry Across:** click **`+ Site note`** to pin a shared note (`kind: "site"`, `scope: "shared"`, `page: "*"`) for header, footer, button, or spacing drift that applies across routes. When one or more sections are pinned under **Settled DNA** in `Layers`, each route card for another route also offers a one-click **`Carry from <Section>`** button (`kind: "carry"`) to apply the settled section's surface, typography, border/radius, and rhythm physics across routes while diverging layout geometry.
- **Jump straight in:** clicking any route card returns to **`Page`** view on that route while preserving your active viewport, **`Dual`**, **`Stress`**, Tune, and Remix state. Everything stays ephemeral and read-only inside the review session.

## CMS stress-test toggle (`Inspect → CMS stress test`)

Stress-test layouts inside **`Page`**, **`Dual`**, **`Remix`**, and **`Site`** views using purely client-side, reversible DOM transforms (zero EmDash, SQLite, or D1 writes):

- **`Real`** (default): untouched original DOM.
- **`Long copy`:** expands headings, navigation links, buttons, and body copy by roughly `1.8×` using natural same-language phrasing (French-aware when `<html lang="fr">` is set; never gibberish lorem ipsum).
- **`Short copy`:** compresses headings and descriptions to `2–4` words to expose empty voids and collapsing cards.
- **`No media`:** replaces content `<img>` sources with aspect-ratio-preserving SVG missing-media placeholders while excluding small icons, `.svg` assets, and logos.
- **`Many items`:** clones repeated list and card-grid items (`max(count + 4, ceil(count × 2.5))`, capped at 24) to reveal uneven rows, orphan cards, and overflow.
- **`Empty`:** temporarily detaches children from non-essential feed and list sections to surface missing empty states.

Switching back to **`Real`** restores the original DOM byte-for-byte with zero reload. Any pin, tune, reorder, remix, or insert note saved while stressed automatically records `stressPreset` so your agent knows which condition exposed the defect. Playwright crop captures and site thumbnails also honor `?__br_nocap=1&__br_stress=<preset>` without rendering overlay chrome.

## The four inspector tabs and Tune drawer

### 1. Notes (Pins, doubts, copy diffs, and verdict)

Clicking an element, dragging across a region seam, or saving an inline copy edit (`Edit text`, locked strictly to leaf text elements so container sections cannot be wiped) adds a structured note card with exact `copy` before/after diffs, `design` token changes, `insert` placement, quick tag pills, **`Jump`**, **`Dismiss`**, and **`Resolve`**. On `emdash` profile sites, element and region note composers also include an **`Editable as CMS block`** (`promoteToBlock`) checkbox (omitted on `static` and `static-sveltia` profiles and cross-site `*` notes) so you can flag a section for promotion into a bounded EmDash CMS block ([site section kit](site-section-kit.md)). Comments trigger non-blocking Playwright crop captures (`?__br_nocap=1` suppresses pin badges during capture) saved under `audit/review-captures/`.

When the agent hits an ambiguous layout or brand trade-off, it raises an explicit **`DOUBT -> PERSON`** question (`raise-doubt`). Open doubts surface at the top of **`Notes`** inside the **`Needs your call`** banner so you can pick an option or reply directly in context instead of answering buried chat prompts. A unified pre-`Send` manifest summarizes pending notes, Tune overrides, and section reorders alongside a live **`Agent ready`** / **`No agent waiting`** listener pill (backed by `design:review -- wait`'s PID-verified `.review-wait.json` heartbeat) and the overall verdict (**`Approve`**, **`On track`**, **`Refine`**, or **`Rethink`**) before waking your assistant over `/__review/events` SSE. If you click **`Send`** while no `wait` listener is active, `#send-status` shows an immediate actionable hint instead of waiting 60 seconds, and once a round finishes it records turnaround telemetry (`lastAckAt`, `lastProgressAt`, `lastResolvedAt`, and `turnaround` durations) directly in the review store.

![Notes tab showing Needs your call doubt pin, copy diff, element note, and pre-Send manifest](images/review-canvas-notes-v3.png)

### 2. Harness (Context, Brief Confidence, and Human-Gated Learnings)

Keeps the site's active design constraints visible right beside the live preview: Aesthetic Lane, Narrative Metaphor, Typography Pairing, Motion Tier, `Easy -> Ours` anti-template `Decisions`, `Site Anti-Patterns`, `Settled Treatments` (with their `- **Why:**` rationale), and visual reference cards loaded from `AGENTS.md`, `PRODUCT.md`, and `audit/references/`.

The **`Brief & Assumptions`** card reads `PRODUCT.md` directly to surface unconfirmed `[guess]` items from `## Assumptions`, out-of-scope boundaries from `Capabilities and Constraints -> Deferred or excluded`, and claim confidence context from `## Evidence on Hand`, `## Positioning`, `## Decisions and open questions`, and `## Placeholders`. Each `[guess]` item uses the same one-click **`Confirm`** / **`Reject`** (plus **`Undo`**) flow as **`Proposed Learnings`**: decisions queue into the pre-`Send` manifest without editing `PRODUCT.md` until the agent applies them with `apply-assumption`. Directly below it, the **`Heading & Claim Spine`** card reads the current route's live `H1`–`H6` outline (flagging heading-level skips) alongside counts of imported route `copy-tell`, `unverified-claim`, and P0 findings.

Under **`Proposed Learnings`**, recurring review corrections appear as candidate rules with evidence and rationale. No rule promotes itself silently: you explicitly click **`Promote`** (to `Site` or `Global` craft instincts), **`One-off`**, or **`Reject`**, and you can **`Loosen`** or **`Retire`** an active rule when a constraint turns stale.

![Harness tab showing the Art Direction Record, Decisions, and human-gated Proposed Learnings](images/review-canvas-harness.png)

### 3. Remix (In-place variants)

Pick **`Remix`** in the bottom mode pill and click any section or block to open the hoisted composer with **`Section | Block`**, **`↑ Parent | ↓ Inner`**, 8 intent chips, optional direction notes, and `2` or `3` variants (`kind: "remix"`). Choose **`Generate now`** to dispatch that single remix request immediately without sending other draft notes, or **`Queue with review`** to hold it with your unsent notes until you click **`Send`**. Both **`Generate now`** and queued requests in **`Remix`** and **`+ Add section`** automatically deal `3` (or `2`) structurally divergent `design:layout` grammars onto the request and print them under `grammars:` in `design:review -- list` and `wait` so the agent generates genuinely distinct architectures rather than minor tweaks of one layout. Rendered `<img>` URLs (`mediaAssets`) are attached automatically so the agent can reuse real site photography.

Published variants preview in place via native CSS `@scope` (with hoisted, prefixed `@keyframes` and rejected global selectors). Quality checks automatically flag stripped inline `<script>` tags, vague CTA labels, Title Case multi-word headings, and custom `[data-shader-surface]` motion lacking `@media (prefers-reduced-motion: reduce)`, surfacing a compact warning count badge on variant pills and 3-up cards while keeping tooltips neutral in Blind mode so candidate identities stay hidden until revealed. When the **`Remix`** tab or **`Remix`** mode is active, each ready remix projects a crisp `100%`-scale floating **A/B/C staging strip** right above its target section (showing `Current | A | B | C`, or `None | A` for `mode: "insert"`, plus **`3-up`** and `Keep`) so you can compare and keep variants directly on the canvas across both `Dual` panes. Multi-grammar and 3-variant remixes default to **Blind mode**, presenting candidates unlabeled (`A | B | C`) with labels, summaries, and dealt grammar badges hidden until you click **`Reveal`** so you judge purely by eye. Click **`Compare 3-up`** (or **`3-up`** on the staging strip) to open the side-by-side live section comparison stage at `1440px` or `390px` (with optional **`Include Current`** and direct **`Keep A` / `Keep B` / `Keep C`** actions). On `emdash` profile sites, keeping a variant in the Remix rail also exposes the **`Editable as CMS block`** (`promoteToBlock`) toggle so the kept layout can be wired as a bounded CMS block (`[cms-block]` in CLI output). Switching back to **`Notes`** or **`Harness`** hides the staging strip so the page renders unobstructed.

![Remix tab previewing a scoped alternate hero layout across Dual panes with the floating A/B staging strip](images/review-canvas-remix-v3.png)

### 4. Layers (Settle & Carry Across, Reorder, and Add section)

Lists top-level page bands using human-readable titles (preferring `aria-label` or heading text over bare `#id`), highlights on hover, scrolls smoothly on click, and swaps sections live across both `Dual` panes with **`↑` / `↓`**. **`Send order`** saves a structured `kind: "reorder"` comment.

Click **`Settle section`** on any band to capture a live **Settled DNA** card (ground, rhythm, type scale, border/radius physics, media treatment, layout hint, and cropped Playwright preview) pinned at the top of `Layers`. Select any settled card as the active source, then click **`Carry from <Section>`** on another band in `Layers` (or on another route card in `Site` view) to queue a structured `kind: "carry"` request instructing the agent to match the settled section's visual physics while diverging layout geometry. When saved Round checkpoints exist for the route, each section row also offers a one-click **`Revert`** action (`kind: "revert"`).

### Round Time Machine (`Rounds` wipe curtain)

Every time you click **`Send`** or **`Keep`** a variant, Studio Shell saves a lightweight sanitized frozen HTML+CSS checkpoint (`Round 1`, `Round 2`, ...) under `audit/review-rounds/` (served with `script-src 'none'`). Click **`Rounds`** in the top bar (or **`Compare Round curtain`** inside `Notes -> Resolved last round`) to drag or keyboard-wipe a live before/after curtain (`Round N | Current`) with synchronized scrolling, inspect the pinned notes resolved since that round, and queue a one-click single-section **`Revert`** (`kind: "revert"`) if an edit went backwards without rolling back other sections.

![Round Time Machine before/after wipe curtain comparing Round 1 against Current with resolved notes and single-section revert chips](images/review-canvas-rounds-v3.png)

Hover between rows to reveal **`+`** insertion slots, or click **`+ Add section`** to choose `Before` or `After`, pick from 15 built-in section types (`Editorial band`, `Feature split`, `Index / List`, `Gallery`, `Pricing`, `Reviews / Proof`, `FAQ`, `Call to action`, `Comparison`, `Metrics / Facts`, `Schedule / Facts`, `Process`, `Team`, `Contact`, `Custom`, plus any site-declared archetypes), select a **`Target ground`** swatch pill (`Default`, `Dark surface`, or any `[data-ground="<slug>"]` rule parsed from `src/styles/global.css`), add optional direction notes, toggle **`Editable as CMS block`** (`promoteToBlock`) on `emdash` sites, and request `2` or `3` variants (`kind: "insert"`) using **`Generate now`** (immediate scoped dispatch) or **`Queue with review`** (batched until **`Send`**).

![Layers tab showing section order and the Add section composer](images/review-canvas-layers-v3.png)

### Tune drawer (Tokens, WCAG contrast, and motion sliders)

Click **`Tune`** in the top bar whenever you want to adjust typography, palette, spacing, or motion live without cluttering the main review tabs. The slide-over drawer auto-discovers `:root` palette tokens (resolving `oklch()`, `color-mix()`, `hsl()`, `rgb()`, and `#hex` via canvas probe), calculates real-time **WCAG 2.1 contrast badges** (`AAA`, `AA`, `AA Lg`, `FAIL`), offers macro dials that work safely with `clamp()` (`Display scale`, `Vertical airiness`, `Card radius`), includes an on-demand Google Fonts pairing preview (`Keep site fonts` makes zero external requests), and hosts **Element Tune**, automatic live **Motion scrub** (`--motion-scrub`), **Motion parallax** (`--motion-parallax`), and **Lenis lerp** (`--lenis-lerp`) sliders whenever `MotionHead` or motion tokens are present, plus a dedicated **Shader** group (`--shader-speed`, `--shader-intensity`, `--shader-rig-amplitude`, `--shader-wipe`, and a `rig` / `wipe` preset switcher broadcasting `baseline:tune` and `baseline:shader-redraw` across preview frames) whenever `[data-shader-surface]` mounts on the page. Active `:root` Tune token overrides and Shader preset switches replay automatically across Dual-pane route swaps, 3-up Remix comparison frames, Round curtains, and `Site` overview cards over the shared `scripts/lib/review-protocol.mjs` Shell <-> Overlay `postMessage` contract (which also enforces an 8-action client allowlist in Client Review Mode). In **`Explore`** mode, sliders stay freeform for concept exploration; in **`Harden`** mode, macro dials and Element Tune sliders display nearest-token **`Snap`** / **`Snapped`** hints (`~ var(--token)` to `= var(--token)`) so adjustments lock onto declared CSS custom properties instead of drifting to raw pixel values. **`Send changes`** saves a single structured `kind: "tune"` note and wakes `design:review -- wait`, and agents can persist shader dials directly into `:root` with `apply-token --scope root`.

### Photography focal-point and real-pixel contrast inspector

Open **`Inspect → Focal point & contrast`** (or click any `<ResponsiveImage>`, `<MediaStage>`, `<PhotoSet>`, or `<img>` using **`Tune → Pick element`**) to surface a contextual focal-point inspector without permanent top-bar clutter. Drag the crosshair directly on the live photograph or on the rail pad to update `object-position` (`--stage-focus` on `<MediaStage>`, `--photo-focus` on `<PhotoSet>`) simultaneously across **both `1440px` and `390px`** in `Dual` mode. As the crop shifts, Studio Shell samples the actual rendered pixels behind any overlay text (compositing intervening CSS scrims and handling cross-origin/tainted canvases gracefully) to report real WCAG 2.1 contrast and warn whenever a scrim is needed. Click **`Save focal note`** to queue a structured `kind: "focal"` note containing the exact `focus="38% 24%"` coordinate and contrast findings for the agent.

### Visual Taste Compass (4-up exploration without CSS vocabulary)

Open **`Tune → Open Taste Compass`** (or **`Harness → Compass`** / **`⌘K`**) without adding permanent top-bar chrome to render the actual page live across a **4-up thumbnail matrix** at `1440px` or `390px`. Each card applies a distinct WCAG-safe ground, contrast, type-scale, rhythm, radius, and voice combination sampled around a 2D **`Quiet ↔ Expressive` × `Editorial ↔ Architectural`** taste pad. Click **`Closer to that one`** on any card to converge the neighborhood around your eye, refine optionally with plain-language nudges (**`Warmer`**, **`Cooler`**, **`Tighter`**, **`More air`**, **`Bolder type`**, **`Quieter type`**, **`Higher contrast`**, **`Softer contrast`**, **`Sharper edges`**, **`Softer corners`**), and click **`Promote direction`** to queue a structured `kind: "compass"` note (`compassSpec`) asking the agent to update `src/styles/global.css` tokens and the Art Direction Record in `AGENTS.md`.

![Visual Taste Compass showing the 2D taste pad, plain-language nudges, and 4 live rendered site directions](images/review-canvas-compass-v3.png)

### Motion and scroll-choreography scrubber (mini video timeline)

On **`Motion Tier: impression`** and **`custom`** pages (or any route where `MotionHead` runtime, `[data-shader-surface]`, or `--motion-scrub` / `--motion-parallax` / `--lenis-lerp` tokens are detected), Studio Shell automatically docks a compact **0% to 100% scroll-progress scrubber** at the bottom of the stage, while ordinary `task` and `editorial` sites remain visually quiet and unobstructed (toggle anytime from **`Inspect → Motion scrubber`** or **`⌘K`**). Dragging the timeline or clicking **`load`**, **`25%`**, **`50%`**, **`95%`**, or dynamic **section seam markers** scrubs both `1440px` Desktop and `390px` Phone panes in lockstep and dispatches `baseline:shader-redraw` with the current scroll ratio and elapsed time. Use **`1× | 0.5× | 0.25×`** to slow GSAP timelines, WAAPI animations, and CSS transitions/animations across all preview panes without double-slowing token durations, and click **`Pin this frame`** to save a `kind: "motion"` note carrying the stop sequence (`motionSpec.pathSpec`) plus an automatic **5-frame Playwright motion filmstrip** (`review-captures/<id>-f1.png` through `f5.png`) attached directly onto the Notes card and `design:review -- list`. Agents can turn that pinned `pathSpec` directly into a clip with `design:review -- snapshot --id <id> --clip <out.mp4|webm|gif>`.

![Top-bar Tune drawer showing macro dials, palette swatches, live WCAG 2.1 contrast badges, and motion scrub, parallax, and Lenis lerp sliders](images/review-canvas-tune-v3.png)

## Agent CLI commands

```sh
# Block until the user clicks Send / Send changes / Send order / Request variants
npm run design:review -- wait --timeout 600

# Read active comments and metadata (includes kind, source, mediaAssets, capture path)
npm run design:review -- list

# Update comment state and stream live step progress into #send-status
npm run design:review -- ack <id> --note "Working on it"
npm run design:review -- progress "Updating Hero.astro spacing"
npm run design:review -- resolve <id> --note "Fixed in Hero.astro"
npm run design:review -- dismiss <id> --note "Duplicate"

# Raise a DOUBT -> PERSON question pinned to a route/section instead of guessing silently
npm run design:review -- raise-doubt --route "/" --selector "#hero" --question "Keep the full-bleed darkroom plate or shift to high-contrast stone?" --options "Keep darkroom|Shift to stone"

# Import mechanical audit findings (audit:ui, audit:composition, audit:motion) into the Checks pill
npm run design:review -- import-findings --source audit-ui --file audit/ui-findings.json

# Propose, inspect, apply, or retire human-gated learnings
npm run design:review -- propose-learning --rule "Keep darkroom hero scrim above 0.72 opacity" --why "Ensures legibility over bright mirror plates" --scope site --evidence c-12,c-19
npm run design:review -- suggest-learnings
npm run design:review -- learnings
npm run design:review -- apply-learning <id> [--write]
npm run design:review -- apply-assumption <id|--all>
npm run design:review -- retire-rule --target site --match "Keep darkroom hero scrim" --reason "Superseded by calibrated plate brightness" [--write]

# Capture a clean ?__br_nocap=1 crop manually, or export a motion clip from a pinned motionSpec.pathSpec
npm run design:review -- snapshot --id <comment-id>
npm run design:review -- snapshot --id <motion-comment-id> --clip audit/review-captures/motion.mp4

# Publish and manage scoped section remixes or new-section insert previews (--verify runs 390px + 1440px Playwright checks; --strict fails on warnings; --grammar tags the dealt design:layout blueprint; --blind keeps labels hidden until revealed)
npm run design:review -- variant-publish --id r-hero --key a --html a.html --css a.css --label "A · Editorial split" --grammar offset --blind --route "/" --section "#hero" --verify
npm run design:review -- variant-publish --id ins-faq --key a --html faq.html --css faq.css --mode insert --position after --section "#services"
npm run design:review -- variants
npm run design:review -- variant-clean --all

# Fast-path deterministic apply helpers (dry-run by default; --write applies, --resolve closes the pin)
npm run design:review -- apply-copy <id> [--file <path>] [--line <n>] [--write] [--resolve]
npm run design:review -- apply-focal <id> [--file <path>] [--line <n>] [--write] [--resolve]
npm run design:review -- apply-token --var --color-page --value "#18181b" --file src/styles/global.css [--scope <theme|dark|light|root>] [--write]
```

## Client Review Mode (`?mode=client` and `--client-share`)

Use Client Review Mode when you want a client to inspect real desktop and mobile previews, pin comments, suggest inline copy edits, and approve or request changes without seeing designer tools (`Harness`, `Tune`, `Remix`, `Layers`, `Inspect`, `Checks`, `CMS stress test`, `Rounds`, `Motion Scrubber`, `Focal`, `Taste Compass`, `⌘K`, or agent internals).

![Client Review Mode showing the stripped Dual preview, EN/FR switcher, Comment and Suggest copy edit bar, and Feedback rail](images/review-canvas-client-v3.png)

### Step-by-step walkthrough

1. **Local walkthrough (sitting with your client or screen-sharing):** start your site (`BASELINE_SOURCE_LOC=1 npm run dev`) and launch Studio Shell in client mode (loopback only, no token required):

```sh
npm run design:review -- serve --proxy http://127.0.0.1:4321 --mode client --open
```

You can also open `?mode=client` (and `?lang=fr` for French) directly on any running Studio Shell URL (`http://127.0.0.1:4410/__review/shell?mode=client`).

2. **Share remotely over Cloudflare Tunnel:** start `design:review` with `--client-share`, then expose its local port with `cloudflared` (install `cloudflared` once from Cloudflare if you do not already have it):

```sh
# Terminal 1: start Astro with source locations (use $env:BASELINE_SOURCE_LOC='1'; npm.cmd run dev in PowerShell)
BASELINE_SOURCE_LOC=1 npm run dev

# Terminal 2: start tokenized Client Review Mode (prints a one-time token URL at startup)
npm run design:review -- serve --proxy http://127.0.0.1:4321 --client-share

# Terminal 3: open a temporary HTTPS tunnel to the review port (4410 by default)
cloudflared tunnel --url http://127.0.0.1:4410
```

Optional flags: pass `--client-token <secret>` if you want a specific token, and `--client-host preview.example.com` if you are using a named Cloudflare Tunnel hostname instead of a quick `trycloudflare.com` URL.

3. **Send the link to your client:** take the HTTPS URL printed by `cloudflared` (for example `https://amber-cedar.trycloudflare.com`) and append the `?token=<...>` query string printed by `design:review` (plus `&lang=fr` if you want it to open in French). When the client opens that link, the server exchanges `?token=` for an `HttpOnly` cookie and immediately redirects to a clean URL with the token stripped from the address bar.
4. **What the client sees and does:** the top bar shows only a clean `Site review` (`Revue du site`) title, `Page | Site`, page switcher, friendly viewports (`Both | Desktop | Phone`), `EN | FR` toggle, and `Send feedback` (`Envoyer`). The bottom pill offers only **Comment** (`Commenter`) and **Suggest copy edit** (`Suggérer un texte`). In the right Feedback rail, the client can optionally enter their name, choose **Approve** (`Valider`) or **Request changes** (`À modifier`), add an overall note, and click **Send feedback** (`Envoyer`) to see a persistent confirmation banner (`Feedback sent. Thank you!` / `Retours envoyés. Merci !`).
5. **Apply their feedback with your assistant:** every client pin and copy suggestion lands straight in `review-comments.json` with `author: "client"`, optional `authorName` (printed as `[client: Claire]` in `design:review -- list`), exact DOM selectors, and `.astro` file/line metadata. If your assistant is parked on `npm run design:review -- wait`, it wakes immediately and can apply copy suggestions in under a second with `apply-copy` (see the copy-paste prompt in [Prompt Library](prompt-library.md#sharing-a-client-review-mode-link---client-share)).
6. **Close and revoke access:** stop `cloudflared` and the `design:review` server when the review session ends. Restarting without `--client-token` generates a fresh random token so earlier links no longer work.

### Security boundaries under `--client-share`

Default loopback behavior without `--client-share` is unchanged. When `--client-share` is enabled, the server enforces strict isolation:

- **Token and cookie exchange:** auto-generates a 24-byte URL-safe random token (`crypto.randomBytes(24).toString('base64url')`) unless `--client-token` is passed, checks it with `crypto.timingSafeEqual`, sets an `HttpOnly; SameSite=Lax; Path=/` cookie (`Secure` under HTTPS / `x-forwarded-proto: https`) on a `302` redirect stripping `?token=`, and returns `401` (or a localized access-required page for HTML requests) when missing or invalid.
- **Locked read-only surface:** client sessions cannot leave `mode=client`, receive `403` on all internal endpoints (`/__review/context`, `/__review/variants*`, `/__review/learnings*`, `/__review/retirements*`, `/__review/assumptions*`, `/__review/settled*`, `/__review/rounds*`, `/__review/thumb*`, `/__review/progress`, `/__review/diagnostics`) and disallowed comment kinds, fields, or verdict directions, and are restricted to read-only `GET`/`HEAD` requests on proxied site routes.
- **Admin, cookie, and source redaction:** blocks `/_emdash/*` admin and dev endpoints (while still allowing public `/_emdash/api/media/file/*` image assets), strips `br_client_token` from upstream `Cookie` headers on HTTP requests and WebSocket upgrades, redacts `.astro` `source` file paths and internal agent state from `GET /__review/comments` and `/__review/events` SSE responses while saving full metadata on disk for the local assistant, enforces same-origin `Host`/`Origin` checks, and applies per-IP write rate limiting (`429 Too Many Requests`).

## Fast Inner-Loop protocol

During live review rounds over `astro dev` (`--proxy`), agents keep turnaround fast by staying parked on `npm run design:review -- wait` (turning Studio Shell's listener badge to **`Agent ready`**), firing `ack` and `progress "<step>"` within two seconds of waking, applying mechanical copy, focal-point, and scoped token pins directly with `apply-copy`, `apply-focal`, and `apply-token --scope <theme|dark|light|root>` (exact commands print under `guide:` in `design:review -- list`), validating intermediate HMR iterations with fast `npm run check:css` and `npm run lint:templates` (~3s), and saving the full `npm run verify`, `npm run build`, `npm run audit:html`, and `npm run audit:ui` pass for `Approve` or final handoff.

All screenshots on this page show a `Motion Tier: impression` Baseline showcase site served live through `design:review --proxy`. For the agent playbook on designing high-quality remixes, see [section-remix.md](../.agents/skills/site-art-direction/references/section-remix.md); for the full Stage 4 workflow, see [Art Direction Workflow](art-direction-workflow.md).
