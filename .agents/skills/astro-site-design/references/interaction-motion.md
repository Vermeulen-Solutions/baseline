# Interaction motion and polish review

Read when implementing or reviewing motion on repeated UI controls (buttons, links, menus, disclosures, dialogs, popovers, tabs, toasts, cards, hover/press states) or whole-page motion on `Motion Tier: task` and `editorial`. **Scope boundary:** the sub-300 ms duration caps, CSS-first dependency restraint, and no-stylistic-movement rules in this file govern repeated interface controls across all tiers plus page-level motion on `task` and `editorial` sites. When the Art Direction Record selects `Motion Tier: impression`, five-act page choreography (Acts I through V, ending on the monumental Closing Curtain), `SplitText` entrances, multi-plane `ScrollTrigger` stages, `Flip` layout/filter/tab/specimen state morphs, and `gsap.quickTo()` pointer physics follow [impression-motion.md](impression-motion.md) (`src/lib/motion.ts`, `gsap@3.15.1`, proven in the Stage 4.5 Kinetic Sandbox and carried across lower sections and secondary routes), while repeated UI controls on that same `impression` site still obey the fast, interruptible, keyboard-instant control rules below. When migrating a Framer or Webflow site under an explicit brief for faithful motion parity, read `site-migration/references/motion-extraction.md` and run `npm run migration:extract-motion` before implementing transitions. Progressive-enhancement effects (`src/lib/behaviours.ts`, [motion effects toolbox](motion-effects-toolbox.md)) keep content visible without JavaScript, add zero layout shift, and stand still under `prefers-reduced-motion: reduce`.

## Decide whether it moves

Name one purpose before writing code: feedback, state change, spatial continuity, preventing a jarring jump, explanation, or a rare delight moment. If none applies, do not animate.

Match motion to how often the visitor sees it:

| Frequency | Decision |
| --- | --- |
| Repeated constantly, or triggered from the keyboard (search shortcuts, list navigation, tab switching by key) | No animation. Change state instantly. |
| Many times per visit (link and button hover, filters, accordions) | Fast and subtle, or nothing |
| Occasional (menu, dialog, toast, disclosure) | Standard interface motion |
| Rare or first-time (one authored hero sequence, a completed enquiry) | The place for an authored focal moment |

Content the visitor is reading or acting on should not move for style. Decorative pointer-tracking belongs on a deliberately expressive surface, not on prices, forms or data.

## Motion-language spec and hierarchy

Pick one quadrant of the tone and energy matrix for the whole site and keep every component inside it: **Calm + Soft** (editorial, hospitality, craft: unhurried eases, generous holds, zero overshoot), **Calm + Sharp** (technical, civic, financial: crisp deceleration, tight travel, zero overshoot), **Kinetic + Soft** (playful, community: springy accent feedback), or **Kinetic + Sharp** (sports, events: brisk cuts, strong deceleration).

Lock one five-item motion-language specification per site: signature easing (`--ease-world`), atomic base timing unit (using Baseline's `--duration-*` scale as multiples), page transition family (`SiteShell transitionStyle`), stagger interval (`30–80ms`), and travel and overshoot cap (zero overshoot on serious, civic, or financial content).

Apply a three-tier **Motion hierarchy** in every viewport: **Hero** (the one focal move), **Support** (smaller, faster context that clears out of the way), and **Texture** (slow ambient drift >= 8 s, paused on hover and focus). When two elements move with equal visual weight in one frame, demote one to Support or hold it static.

## Choose the cheapest tool that works

For UI controls and `task` or `editorial` pages, walk down this list and stop at the first fit so you do not add a library for an effect CSS expresses cleanly (`Motion Tier: impression` showcase choreography uses `src/lib/motion.ts` from `npm run setup:impression`; see [impression-motion.md](impression-motion.md)):

| Need | Tool |
| --- | --- |
| Hover, press, colour or a state toggled by a class/attribute | CSS transition |
| Entry when an element is inserted or shown, without script state | CSS transition with `@starting-style` |
| A predetermined sequence that must stay smooth while the page is busy (navigation, hydration) | CSS animation |
| Programmatic control, sequencing or dynamic values without a library | Web Animations API (`element.animate()`) |
| Springs, gestures with momentum or exit animations of removed elements | The site's already adopted motion library; adopt one only as a recorded dependency decision |

A menu, dialog, disclosure or toast is first a component with focus, keyboard and announcement behavior. Use native elements (`<dialog>`, `<details>`, popover) or the site's accessible primitive, then animate it. Never hand-build a `<div>` dropdown to make it animatable. Choose the native feature, and check its browser support and fallback, with [native platform choices](native-platform.md).

## Properties, easing and duration

- Animate `transform` and `opacity` by default. `clip-path` and `filter` are acceptable with a reason. Avoid `width`, `height`, `margin`, `padding`, `top` and `left`; the narrow exception is a disclosure with no transform equivalent, which should still be checked for jank.
- Never write `transition: all`. List the exact properties, so a later layout change does not start animating by accident. `npm run check:css -- --guardrails` reports it as `transition-all`.
- Never grow from `scale(0)`. Start from `scale(0.95)`–`scale(0.97)` with `opacity: 0`.
- Menus, popovers and tooltips grow from their trigger: set `transform-origin` toward the trigger. Centered dialogs keep a centered origin.
- Use percentage translates (`translateY(100%)`) for elements of unknown size rather than fixed pixels.
- Never use `ease-in` on interface motion; it delays the moment the visitor is watching. Use a strong ease-out for entering and exiting, ease-in-out for movement on screen, and `linear` only for constant motion such as progress.
- Extend the site's existing tokens before introducing curves. The starter ships `--ease-smooth` and `--ease-snappy` (both strong ease-out curves), `--ease-spring`, a `linear()` curve that overshoots, and `--ease-exit`, an accelerating curve for an element leaving; keep the overshoot for small playful details, not dialogs, menus or reading content. Durations are `--duration-fast`, `--duration-base`, `--duration-slow` and `--duration-slower` for controls, plus `--duration-entrance` (`550ms`) and `--duration-dramatic` (`850ms`) for focal hero entrances, masked line rises and section choreography. Do not hand-roll a near-duplicate curve, and do not reach for Tailwind's default names (`--ease-out`, `--ease-in-out`, `--radius-sm`): they are not Baseline tokens, and `npm run check:css -- --guardrails` reports them as `undefined-token`.

| Element | Typical duration |
| --- | --- |
| Press feedback | 100–160 ms |
| Tooltip or small popover | 125–200 ms |
| Menu or select | 150–250 ms |
| Dialog or drawer | 200–300 ms, up to about 500 ms for a large drawer |
| Authored focal entrance or explanatory sequence | Longer, matched to the recorded `Motion Tier` |

Repeated interface controls stay under 300 ms unless a recorded reason applies; focal hero arrivals and section choreography use `--duration-entrance` (`550ms`) or `--duration-dramatic` (`850ms`) paired with `--ease-snappy` or `--ease-smooth` (see [motion effects toolbox](motion-effects-toolbox.md) and `src/lib/behaviours.ts`). Exits are as fast as or faster than entrances. Stagger only content that appears as a list, at 30–80 ms per item with a capped total, and never block interaction while it plays.

## Page transitions and arrival

For motion between pages use `SiteShell transitionStyle` and `data-arrive` from the expressive layer before writing anything: they are CSS view transitions with a 3 KB head script for cross-document direction and card morphs, and they work with and without `<ClientRouter />`. A cover that hides the page while the next one loads, a canvas or a shader between pages needs a client router and an animation library; that is a recorded dependency decision for a site whose identity is kinetic, not a default. Smoothed wheel scrolling for an impression-led site is a recorded dependency too: [smooth scroll](smooth-scroll.md) says when it fits, gives a tested component that works with cross-document transitions and `<ClientRouter />`, and lists the checks. Keep page transitions under about 600 ms (`--duration-stage` is 560 ms), let the destination's heading and lead arrive in at most three stages, and never delay a click: a transition that is still running must not block the next navigation.

## Interruption, exit and pointer gating

- Use transitions, not keyframes, for anything a visitor can trigger repeatedly: a transition retargets from its current value, while a keyframe restarts from zero. Click a toggle or open a menu twice quickly to check.
- Animate from where the element sits right now; update application state on the click rather than waiting for `animationend` or `transitionend`, and drop `isAnimating` click guards that make rapid input feel dead.
- Exit along the path the element entered: a drawer from the right leaves to the right.
- Slow where the visitor is deciding, fast where the system responds: a deliberate hold or confirm can take longer, while its release snaps back.
- Set `pointer-events: none` on overlays the moment closing begins so clicks aimed at the page behind are not swallowed during fade-out.
- Cancel pending timers, `animationend` callbacks, and stale async media swaps (`A -> B -> A` image or tab switches) on every state change, checking the active state before unmounting or swapping.
- Add `transform: scale(0.97)` on `:active` for pressable controls (range `0.95` to `0.98`, `100–160 ms`) so presses feel immediate, and skip delay and entrance animation on subsequent adjacent tooltips once the first tooltip in a toolbar is open.
- Use eased gradients (extra color stops along an ease curve) when a linear gradient fade shows a visible banding edge, and switch relative timestamps to absolute dates after one week so readers can compare entries cleanly.
- Gate hover motion behind `@media (hover: hover) and (pointer: fine)`. Touch screens fire a hover on tap, leaving cards lifted or icons nudged after the finger moves on. The starter `global.css` puts every `:hover` rule inside `@media (hover: hover)`; keep new ones there too. Give keyboard focus the same feedback wherever hover does more than change colour (Card's media zoom and `.icon-nudge` do both).
- Exit a top-layer element (dialog, popover) with `display` and `overlay` in the transition list as `allow-discrete`, so it stays visible until it has faded. The starter's `<dialog>` rules show the pattern: `--duration-base` on `--ease-smooth` in, `--duration-fast` on `--ease-exit` out, backdrop fading alongside.
- Every motion-carried state also needs a static cue: colour, icon, label or position. Motion is never the only feedback.

## Interruption test protocol

Static screenshots miss mid-flight jumps. For every dialog, drawer, menu, popover, disclosure, tab group, or toggle, run these probes in the browser (both at full speed and slowed in DevTools' Animations panel):

1. Close it at roughly 30% and 70% of opening, and reopen it while it is closing.
2. Toggle it five times in one second; verify it finishes in the state of the last click.
3. Switch to a third tab or image before the second settles (`A -> B -> A` and `A -> B -> C`).
4. Press `Escape` mid-open; verify it closes and focus returns to the trigger.
5. Click the page behind an overlay while it fades out; verify the click lands.

| Symptom | Cause | Fix |
| --- | --- | --- |
| Jumps to fully open, then closes | `@keyframes` restarts from frame 0 | CSS transition with `@starting-style` or a state attribute |
| Restarts from zero on every click | Element remounted with changing key | Keep the element mounted and change its state |
| Clicks ignored mid-transition | `isAnimating` guard or disabled trigger | Delete the guard and retarget in place |
| Page blocked while overlay fades | Overlay keeps intercepting pointers | Set `pointer-events: none` immediately on close |
| Disappears or stays after rapid toggles | Stale timeout or `animationend` fires | Cancel timers on change and check current state before unmount |

## Multi-element choreography

When two or more elements move from one event, cast each element before picking timings:

- **Lead:** the single item the visitor notices first (title, new view, acted-on object); moves first and travels furthest.
- **Support:** secondary context (subtitle, CTA, sibling items); shorter travel and lighter timing.
- **Decoration:** badges, pills, dividers; fade only, or stay static.
- **Static:** containers whose content animates, plus background chrome.

Pick one relationship per pair: **Together** (same start and timing family, the default for objects sharing one moment), **Overlap** (stagger only when reading order or cause carries meaning), **Sequence** (only when overlap would collide visually), or **Carry** (move the parent container and let children ride along).

- Use one entrance per container: when a panel slides in, its inner items are already visible.
- Vary stagger delays and travel by importance rather than uniform metronome spacing; keep product UI staggers at `30–80 ms` per step and under `~300 ms` total (cap long lists after the first handful).
- Scale container resize duration by distance when deltas vary (`clamp(150ms, deltaHeight / 500, 270ms)`).
- For spatial surface morphs over variable distances `d` (pixels), scale duration with `clamp(160 + 7 * Math.sqrt(d), 240, 520)` ms. When an in-flight transition is interrupted mid-way at `progress`, scale the replacement duration by `D * Math.max(0.2, Math.min(1, progress))` so short reversals stay brisk without snapping.
- Let opacity lead geometry on entering surfaces and hold longer on exit: menus reach full opacity by about 60% of the entrance duration, while dialogs and expanding cards reach full opacity by about 25% and stay opaque until the final 40% of their exit.
- When animating a surface with `clip-path`, end the keyframe just short of settlement (`offset: 0.995`) with `inset(-S)` matching the outer shadow reach before finishing at `inset(0px)` so outer box shadows are not clipped mid-flight or popped on completion. Draw borders with `box-shadow: inset 0 0 0 1px` on clip-animated surfaces so crisp edges survive clipping.
- For size-changing FLIP morphs containing text, animate uniform `scale()` paired with `clip-path` rather than non-uniform `scale(sx, sy)`, so glyphs never stretch during travel. If the originating trigger scrolled offscreen or disappeared before exit, shrink gently to `scale(0.96)` and fade in place.
- Collapse variable-height disclosures with a CSS grid wrapper (`display: grid; grid-template-rows: 0fr` to `1fr`) around an inner element with `min-height: 0; overflow: hidden`, or rely on `interpolate-size: allow-keywords` where supported. Avoid `max-height: 1000px` hacks that distort easing across short and tall content.
- Keep two-state action labels (`Save` / `Saving…`, `Copy` / `Copied!`) stable by stacking both spans in the same CSS grid cell (`grid-area: 1 / 1`) so button width stays reserved while the visible label swaps.
- When serious, civic, or financial surfaces need physical settling with zero overshoot, use a critically damped curve `x(t) = 1 - (1 + ωt) * e^(-ωt)` (`ω ≈ 9.2`) rather than an under-damped spring.
- Make exits simultaneous, shorter, and simpler than entrances; avoid reverse-staggering items out.
- Pause idle attention loops while the user interacts and resume only after reset animations finish.

## Motion-removal hazards

When deleting or toning down motion during a `quieter` or `distill` pass, check five hazards before removing the animation rule:

1. **Hidden start states:** remove `opacity: 0` or `transform` start states alongside the animation, or the element stays invisible permanently.
2. **Wait listeners:** delete `transitionend`, `animationend`, and `setTimeout` calls sized to the removed duration.
3. **Exit-delay unmounts:** move logic previously run inside exit callbacks to the close handler itself.
4. **Layout animations masking shifts:** removing a FLIP or layout transition can expose an underlying layout jump; fix that layout cause separately.
5. **Focus timing:** move focus immediately on close/open when removing a callback that ran after motion finished.

## Reduced motion in the starter

The starter's global `prefers-reduced-motion: reduce` rule collapses every animation and transition to near zero, removes view-transition slides and keeps `data-reveal` content visible. Write new motion inside `@media (prefers-reduced-motion: no-preference)` as well, as the starter's `@starting-style` blocks and cross-document `@view-transition` rule are; the global rule is the backstop. State changes therefore happen instantly for those visitors: a hover, a focus or a press still shows its new state (the colour, the border, the shadow, the place a piece ends up), and only the travel between the two states is gone. So keep the state itself outside the `no-preference` query and put only the transition or animation inside it. Design for that: content and selected state must never depend on an animation completing. When a short opacity or colour transition genuinely aids comprehension under reduced motion, add a deliberately scoped exception for that element and remove only the spatial movement. Do not weaken the global rule.

## Performance diagnosis

Name the cause before changing code. Work down this list, in order of how often it is the problem:

1. **Wrong property.** Layout properties first, then paint-heavy ones such as `box-shadow` and `border-radius`. Swap down: `scale()` for size, `translate()` for position, `opacity` for visibility, and `filter: drop-shadow()` for an animated shadow.
2. **A busy main thread.** Jank only during navigation or loading means script-driven animation is competing with page work; move it to CSS or WAAPI.
3. **Per-frame script work.** A handler on `scroll`, `pointermove` or `requestAnimationFrame` that changes inherited state or writes many styles per frame. Batch DOM reads before writes (measure geometry in one pass, then apply `transform` in the next, as FLIP transitions do) so the browser avoids forced synchronous layout. Give every `requestAnimationFrame` loop an explicit stop condition and pass an `AbortSignal` to window/document listeners so teardown cancels both cleanly.
4. **Off-screen animations.** Decorative loops that keep ticking outside the viewport drain battery on phones; pause them with `IntersectionObserver` when off screen and resume only on entry.
5. **Inherited custom properties.** Driving a child's transform from a CSS variable set on a large parent recalculates styles for every descendant each frame; set `transform` on the moving element directly. Suspect this when the effect slows down as content grows.
6. **Blur.** Keep one-time `blur()` transitions at `8px` or less on small regions; avoid continuous animated blur, because large per-frame blur kernels stall software and mobile GPUs.
7. **Layer hand-off.** Only when a one-pixel shift or first-frame stutter remains, add `will-change: transform` to the animating element itself, never to a container or `*`, and clear `will-change` after the transition finishes so idle layers release GPU memory.

A fast development laptop hides most of these. State which findings are verified from code and which need a recording on a representative phone.

## Inspect the feel

Rendered acceptance follows the root/site verification rules: headless Chromium with `pageerror` and `console.error` listeners, rapid overlapping input, interruption, narrow reflow and the reduced-motion preference. In addition, for feel:

- Replay the motion slowly: the browser's Animations panel at 10–25 % speed, or a temporary 2–5× duration. Check that crossfades blend, easing does not stop abruptly, `transform-origin` is right and coordinated properties stay in sync.
- Walk every state: hover, focus, active, open, closed, loading and error.
- Try touch on an actual device or touch emulation for hover gating and gestures, and say which was used.
- Dial in motion timing and spring values live during review with `npm run design:review`'s **Pause/Resume** toggle (pausing GSAP timelines and Lenis scroll together) and **Tune** panel (auto token sliders or an opt-in `<script type="application/json" id="review-tuner">` manifest on concepts and local prototypes), then write the settled values into CSS tokens without leaving tuning UI in shipped templates.
- If a value depends on feel that cannot be judged from code, say so instead of presenting a guess as settled.

## Review report

When reviewing motion or interface polish, report in this shape rather than as a list of opinions:

1. **Scope and evidence.** State the scope, styling system and boundary. For motion, interaction states and performance, list what was actually inspected and the result: findings, clear, or `Not reviewed` with a reason. Never imply that an uninspected area was reviewed.
2. **Findings.** One row per issue with severity, `path:line` or exact screen/component, before, after and why (the rule above and its visitor impact). `HIGH`: makes an interaction inaccessible, misleading or repeatedly disruptive. `MEDIUM`: a noticeable usability or consistency problem. `LOW`: isolated polish. Consolidate a repeated issue into one row listing every location.
3. **Considered but rejected.** One to five real candidates and why they were left, such as a duration that matches an existing token. Do not invent filler.
4. **Verification and verdict.** The commands and interactions actually run with their observed results, each unrun check marked `Not verified`, and a verdict: `Block` if a `HIGH` remains, `Needs changes` for `MEDIUM`/`LOW`, `Approve` only with no actionable findings.

## Sources

This Baseline-owned procedure distils motion-engineering practices covering easing curves, durations, performance diagnosis, interruption testing, multi-element choreography, and removal hazards, keeping the site's existing runtime, tokens, and accessible primitives. See `THIRD_PARTY_NOTICES.md` for retained third-party license notices.
