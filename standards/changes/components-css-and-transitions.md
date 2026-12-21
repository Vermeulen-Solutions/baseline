---
bump: patch
platforms: [emdash, static]
areas: [components, styles]
adoption: sync
visible: yes
database: no
---

# Fix Form focus retention and error tokens, CopyButton layout stability, glass fallbacks, typography defaults, and cross-document transition guards

- Updated `src/components/Form.astro`: kept keyboard focus on the submit control during submission by setting `aria-disabled="true"` (with the existing `formSubmitting` guard) instead of native `disabled="true"`, replaced `--color-accent` and undefined `--color-surface-elevated` with `var(--color-error, var(--color-text))`, `var(--color-error, var(--color-border-strong))`, and `var(--color-elevated)`, reserved `min-block-size: 1lh` (with `:empty::before { content: "\200b"; }`) for `.field-error`, and replaced the vague default error copy (at both the prop default and JS fallback) and success default with direct wording.
- Updated `src/components/CopyButton.astro`: stacked idle, copied, and error labels inside a single CSS grid cell (`grid-area: 1 / 1`) so button width never jumps while preserving `[data-copy-text]` on the idle label and `aria-label` stability, switched hardcoded `150ms ease` to `var(--duration-fast) var(--ease-smooth)`, and added compositor-only `:active` press feedback inside `@media (prefers-reduced-motion: no-preference)`.
- Updated `src/styles/global.css`:
  - Added `button[aria-disabled="true"]` styling alongside `button:disabled` and excluded `[aria-disabled="true"]` from `:where(.btn:active)`.
  - Cleared `:where(dialog)::backdrop` blur inside `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)` and `@media (forced-colors: active)`, and added `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` opaque fallbacks for `.surface-glass` and `[data-sticky-header][data-scrolled]`.
  - Added critically damped `--ease-settle` (with `cubic-bezier(0.2, 0.8, 0.2, 1)` fallback and `linear()` spring upgrade inside `@supports`) and registered it in `OPTIONAL_THEME_TOKENS`.
  - Replaced global `text-rendering: optimizeLegibility` with `font-kerning: normal`, added `text-size-adjust: 100%`, `min-block-size: 100dvb` after `100vh`, `hyphens: manual` on headings and controls, `sup, sub { line-height: 0 }`, `font-variant-ligatures: none; font-feature-settings: normal` on code elements, base `tabular-nums` on `table, time, output, kbd`, `text-decoration-thickness: max(1px, 0.06em)` and `text-decoration-skip-ink: auto` on `:where(a)`, and `@media (pointer: coarse)` 16px minimum input font size to avoid iOS Safari focus zoom.
  - Changed default `vt-slide-*` transitions to a sequential 35% out / 65% in fade to avoid double-exposure ghosting.
- Updated `src/lib/page-transition-script.ts`: guarded `hasUAVisualTransition` on `popstate`/`pageswap`/`pagereveal`, skipped slow fresh cross-document reveals past `1000ms` (never skipping BFCache restores), and wrapped `depth(url)` in `try/catch`.

## For sites

Run `sync:baseline` to pick up the updated primitives, stylesheet defaults, and transition script. Re-check local visual regression baselines for `Form`, `CopyButton`, underlines, and focus states if your site pins snapshots. Sites that define `--color-error` will automatically apply it to `Form.astro` inline errors and error summaries.
