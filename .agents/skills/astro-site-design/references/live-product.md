# Scroll-guided live product and demo takeover

Read when composing an interactive software or product showcase stage (`Opening: hero` or a flagship demonstration band) where visitors step through live interface states as they scroll or switch tabs. Leave this reference unread on static content pages, standard forms, and sites that use a single non-interactive `.ui-specimen`.

## Architecture and non-negotiables

Build every scroll-guided product takeover on HTML-first structure and explicit user control:

- **HTML-first `.ui-specimen` or stepped panels (zero `<iframe>` loops, zero fake cursors):** render each product state as real HTML/CSS/SVG UI inside `.ui-specimen` or discrete panel elements (or prepared `<ResponsiveImage>` captures for rich data views). Omit self-referential `<iframe>` embeds of the site itself and omit fake animated mouse cursors sliding across screenshots.
- **Explicit keyboard and click step controls:** expose visible step triggers alongside scroll progress — either `role="tablist"` (`role="tab"`, `aria-selected`, `aria-controls`, Left/Right/Home/End arrow keys) paired with `role="tabpanel"` regions, or crisp step buttons with `aria-pressed` — so visitors and keyboard/screen-reader users can inspect any state directly without scroll-hunting.
- **CSS `view()` or ScrollTrigger `--step` driver:** bind scroll progression to a `--step` custom property or discrete `stageBeats()` thresholds inside `@media (min-width: 64rem) and (prefers-reduced-motion: no-preference)` where the stage is pinned; skip scroll auto-switching on unpinned `< 64rem` mobile stacks so varying panel heights never cause mid-scroll layout jumps. Keep manual tab/button clicks authoritative (`userLocked` or direct scroll-to-anchor sync) so scroll updates never overwrite a step the visitor explicitly selected.
- **Reduced-motion static stepped layout (`prefers-reduced-motion: reduce`):** bypass sticky scroll pinning and motion choreography when `prefers-reduced-motion: reduce` matches; keep the interactive tab/step switcher active so every panel switches cleanly in place with zero scroll traps.
- **EmDash `?_edit` neutral rest view:** check `new URLSearchParams(location.search).has('_edit')` or `#emdash-toolbar` before mounting scroll takeover scripts, setting `data-live-product-bypass="edit"` and showing the default panel at rest so inline CMS editing stays stable.
- **Script budget and clean teardown:** stay inside the route's `page-budget.json` `scriptKB` ceiling (`120 KB` default, `260 KB` on `impression`), avoid heavy framework runtimes for simple panel switches, and wire client listeners through `registerBehaviours` (`src/lib/behaviours.ts`) so `astro:before-swap`, `astro:page-load`, BFCache `pagehide`/`pageshow`, and `AbortSignal` teardown stay leak-free.

## Reference pattern

```astro
<section class="live-product" data-live-product aria-labelledby="demo-heading">
  <div class="live-product__controls">
    <h2 id="demo-heading">Walk through the workflow</h2>
    <div role="tablist" aria-label="Product workflow steps" class="live-product__tabs">
      {steps.map((step, index) => (
        <button
          type="button"
          role="tab"
          id={`tab-${step.id}`}
          aria-selected={index === 0 ? 'true' : 'false'}
          aria-controls={`panel-${step.id}`}
          tabindex={index === 0 ? 0 : -1}
          data-live-step={index}
        >
          {step.label}
        </button>
      ))}
    </div>
  </div>
  <div class="live-product__stage">
    {steps.map((step, index) => (
      <div
        role="tabpanel"
        id={`panel-${step.id}`}
        aria-labelledby={`tab-${step.id}`}
        inert={index !== 0 ? '' : undefined}
        class="ui-specimen live-product__panel"
        data-live-panel={index}
        data-active={index === 0 ? 'true' : undefined}
      >
        <p>{step.summary}</p>
      </div>
    ))}
  </div>
</section>
```

```css
@layer components {
  .live-product {
    display: grid;
    gap: var(--spacing-content);
    --step: 0;
  }

  .live-product__stage {
    display: grid;
  }

  /* Single-cell grid stacking holds the tallest panel's intrinsic height for zero CLS across switches. */
  .live-product__panel {
    grid-area: 1 / 1;
    z-index: var(--z-raised);
  }

  .live-product__panel:not([data-active="true"]) {
    visibility: hidden;
    opacity: 0;
    pointer-events: none;
    z-index: 0;
  }

  @media (min-width: 64rem) {
    :root:not(:has(#emdash-toolbar)) .live-product[data-live-product]:not([data-live-product-bypass="edit"]) {
      grid-template-columns: minmax(16rem, 1fr) minmax(0, 1.4fr);
      align-items: start;
    }
  }

  @media (min-width: 64rem) and (prefers-reduced-motion: no-preference) {
    :root:not(:has(#emdash-toolbar)) .live-product:not([data-live-product-bypass="edit"]) .live-product__stage {
      position: sticky;
      inset-block-start: calc(var(--header-height, 0px) + var(--scroll-offset, 1.5rem));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .live-product__stage {
      position: static;
    }
  }
}
```

## Verification before handoff

1. Exercise keyboard navigation (`Tab`, `ArrowLeft`/`ArrowRight`, `Enter`/`Space`) across every step tab and confirm `aria-selected` and visible panel state stay synchronized.
2. Test under `prefers-reduced-motion: reduce` and narrow `390px` viewports to verify static stepped panels render at full opacity with zero clipped sticky regions.
3. Verify `?_edit` bypass leaves the neutral rest panel editable, and run `npm run audit:motion -- --base <origin> --routes <route>` plus `npm run check:quality` (`script-weight`, `first-viewport-hidden`) with zero `pageerror` or `console.error`.
