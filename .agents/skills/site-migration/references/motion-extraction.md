# Exact-value motion extraction and timing parity

Read this reference only when the brief explicitly requests faithful motion parity or an audit of the source site's animations. For normal rebuilds where improvement is the default, follow `site-art-direction` and `astro-site-design/references/interaction-motion.md` instead.

## 1. Extract literal source values

Do not guess durations, delays, spring stiffness/damping/mass or cubic-bezier curves when the source declares them in code or platform data. For Framer and Webflow sites, run the zero-dependency extractor on one URL per template (home, each archive, each detail route, 404):

```sh
npm run migration:extract-motion -- --url <source-url> --output .baseline/backups/motion.md
```

Pass `--json` when you need machine-readable JSON output, or `--html <file>` for an exported HTML document. The script extracts:

- **Framer:** page-load appear animations (`__framer__appearAnimationsContent`) with element identifiers, scroll and in-view effects (`enter`, `exit`, `transition`), text effects (`tokenization` by character, word or line, `startDelay`, per-token `delay`, `threshold`, `trigger`) and module-referenced videos, textures and fonts that do not appear in `<img>`. A `defaultValue` prop marks a component default; check whether the rendered page uses it before importing.
- **Webflow IX3:** triggers (scroll with ScrollTrigger `start`/`end`/`scrub`, load, hover, click), target selectors and GSAP timelines (properties, duration, position, easing).
- **Webflow IX2:** page and site-wide events (scroll into view, scrolling in view, mouse over/out, load, scroll, navbar, slider) with target selectors, breakpoints and action lists (properties, duration, delay, easing). An initial state applies before the trigger with zero animation; pass the other pages' URLs when site-wide events target them.

A value reported as `{ref}` or `{unparsed}` is a runtime expression the static parser could not resolve; measure it on the rendered page below. Hand-written JS animations (for example custom GSAP) report no declarative platform data and are measured in browser captures.

## 2. Sample rendered states and avoid common traps

Before clicking controls on a hosted builder page, inject a temporary page style in browser automation to hide the platform's floating badge or editor overlay, because those overlays intercept pointer events.

For scroll and text effects not bound directly to selectors in the data, sample computed `opacity`, `transform` and `filter` on each section's elements at three moments:

1. before the element enters the viewport;
2. `60 ms` after it enters;
3. once the transition settles.

Check four common traps during sampling:

- **Breakpoint DOM copies:** hosted builders often render separate hidden copies of a section per breakpoint that stay at their start state. Read only the copy visible at the viewport width being tested.
- **Unnamed elements:** section eyebrows, headings and intro paragraphs frequently reveal in a stagger (`0.1`, `0.2`, `0.3 s`) without explicit layer names.
- **Breakpoint-specific copy:** mobile views sometimes carry shorter text than desktop views; model it as an explicit field or responsive rule rather than hardcoding a second string.
- **Idle-state verification:** capture two frames `250 ms` apart with no scroll or pointer input before implementing ambient motion. Shader grain or a ticker with speed `0` is static; only background video or genuinely animated layers change between the two frames.

## 3. Rebuild cleanly in Astro

- Keep CSS interactions and transitions inside Baseline's zero-JS token rules where they suffice (`AGENTS.md` and `astro-site-design/references/interaction-motion.md`), and use `src/lib/behaviours.ts` or `impression-motion.md` when scroll choreography or pinned scenes require scripts. Pass the source's extracted numbers directly (`--duration-*`, cubic-bezier, spring parameters).
- Keep tickers moving at constant speed in pixels per second rather than a fixed duration, so differing content lengths keep the same speed.
- Keep closed accordion and tab content in the DOM (`<Disclosure>`, `<Tabs>` or `height: 0` with `aria-hidden`) and animate height/opacity rather than mounting/unmounting on click.
- Clip horizontal slide-in reveals on their section (`overflow-x: clip`) and verify zero horizontal scroll at `390 px`.
- Respect `prefers-reduced-motion: reduce` without changing the server-rendered DOM structure (handle it in CSS `@media (prefers-reduced-motion: reduce)` or a global client wrapper after hydration) so SSR markup never mismatches client state.

## 4. Frame-by-frame timing verification

For the load sequence and each interactive animation in the behavior inventory, capture frames every `80` to `100 ms` from the same trigger on both the source and the target (`npm run capture:routes -- --motion --frames <n>` or Playwright screencast frames) and compare at matching timestamps: rotating icon angles, text reveal opacity, panel height and intro lift timing. A curve that finishes early or late is a defect even when the final resting state matches; record an out-of-phase animation or accepted difference explicitly in the migration report.
