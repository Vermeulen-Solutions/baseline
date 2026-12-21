# Data tables

Use this contract whenever a page builds a structured `<table>` or `[role="grid"]` for schedules, standings, directories, pricing matrices, or admin lists. Static key-value pairs use a plain `<table>` with `<caption>` and `<th scope="row">`; interactive multi-column datasets add only the behaviours the task calls for. `npm run audit:ui` inspects rendered tables and grids for sticky surface transparency, collapsed sticky borders, unaligned numerics, missing keyboard grid signals, and hover-only row actions.

## Structure, sticky headers, and layering

- Keep `border-collapse: separate; border-spacing: 0;` on any table with sticky headers or pinned columns: collapsed borders detach from sticky cells during scroll.
- Apply `position: sticky` to `<thead>` (rather than individual `<th>` cells) so sibling column resize handles and focus outlines are not clipped by adjacent stacking contexts.
- Give sticky headers and pinned columns an opaque surface background token (`var(--color-surface)`) and an explicit z-index order using the layering scale: plain cells at default, pinned body cells raised, sticky `<thead>` above pinned body cells, the pinned-header corner above both, and floating popovers/tooltips above the corner.
- Add a scroll-linked hairline or subtle shadow only after the table begins scrolling so nothing looks detached at rest.
- Prefer logical CSS properties (`text-align: start` / `end`, `padding-inline`, `inset-inline-start` / `end`, `border-inline-end`) so right-to-left locales flip cleanly without overrides.

```css
@layer components {
  .data-table-wrap {
    overflow-x: auto;
    overscroll-behavior-inline: contain;
  }

  .data-table {
    inline-size: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
  }

  .data-table thead {
    position: sticky;
    inset-block-start: 0;
    z-index: var(--z-sticky);
    background-color: var(--color-surface);
  }

  .data-table th,
  .data-table td {
    padding-block: var(--spacing-xs);
    padding-inline: var(--spacing-s);
    border-block-end: 1px solid var(--color-border);
    text-align: start;
  }

  .data-table .cell-num {
    text-align: end;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
}
```

## Stable widths and text overflow

- Use `table-layout: fixed` with `<colgroup>` column widths derived from headers and content roles so columns do not jump while data loads, sorts, or paginates. Reserve one growing column for the primary identifying name.
- Let identifying text wrap onto multiple lines rather than hiding it behind an ellipsis; end-truncate secondary metadata with a way to read the full value; middle-truncate filenames, paths, and identifiers with `Intl.Segmenter` so combining accents and emoji stay intact.
- Keep numbers, prices, dates, and compared figures unwrapped (`white-space: nowrap`) with `font-variant-numeric: tabular-nums` and `text-align: end`.
- Display missing numeric or optional values as a muted em dash with `.sr-only` text (for example `No value` / `Aucune valeur`), keeping numeric cells distinct from literal `0`.

## Sorting and locale-aware comparison

- Put a real `<button type="button">` inside each sortable `<th>` and set `aria-sort="ascending"` or `aria-sort="descending"` on the active `<th>` only.
- Cycle through three states (ascending, descending, unsorted) and rotate a single arrow indicator rather than swapping Unicode glyphs.
- Sort from raw machine values (`data-value` or the original data array), not formatted display strings. Stripping separators blindly breaks European numbers such as `1.234,56`, apostrophe grouping such as `1’234.50`, `CHF` amounts, and typographic minus (`−`, `U+2212`).
- Construct `new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })` once outside the comparator using the page's BCP-47 locale (`<html lang>`), keeping French accents and German umlauts in the right order.
- Place empty values last in both ascending and descending directions.
- Keep sort state in component state or URL query parameters so refetches preserve the active order.

## Row actions, row click, and selection

- Hide secondary row actions only inside `@media (hover: hover) and (pointer: fine)`. Reveal them on row `:hover`, `:focus-within`, and selected state, and reserve their column width so rows do not shift horizontally on reveal. Touch and coarse-pointer users keep actions visible by default.
- Make whole-row click a progressive convenience around a real `<a href>` in the primary cell so Cmd/Ctrl/middle click and assistive technology continue to work natively.
- Guard delegated row-click handlers so they ignore clicks inside interactive descendants (`a, button, input, select, textarea, label, [data-row-click-stop]`), active text selections (`!window.getSelection()?.isCollapsed`), and pointer drags exceeding 4 px. Leave text selectable rather than applying `user-select: none` across rows.
- For select-all checkboxes, assign the DOM property `input.indeterminate = someSelected && !allSelected` (HTML has no `indeterminate` attribute). Support Shift+click range selection without accidental text highlighting, let `Escape` clear the selection, and announce selection counts politely after a short debounce (around 400 ms) through `<Announcer>` rather than on every keystroke.

## Plain `<table>` versus `role="grid"`

- Default to native `<table>` (`role="table"`), which gives screen readers cell coordinates and header associations automatically.
- Use `role="grid"` only when the widget implements full roving-tabindex keyboard navigation: arrow keys across cells, `Home` and `End` for row edges, `PageUp` and `PageDown` for viewport jumps, `Enter` to activate or edit, and `Escape` to cancel. Keep a single tab stop inside the grid and preserve a transparent outline fallback inside `@media (forced-colors: active)`.

## States, refetching, expansion, and narrow screens

- Keep the table header visible across loading (column-aligned skeleton rows), empty (first-use explanation plus action, or filtered-empty message plus reset), and error (clear reason plus Retry) states.
- During a refetch or filter update, keep existing rows on screen, mark the container `aria-busy="true"`, and show a thin progress line after roughly 300 ms so fast responses never flicker.
- Expand detail rows using measured height, `interpolate-size: allow-keywords`, or a `grid-template-rows: 0fr` to `1fr` inner wrapper; skip fixed `max-height: 1000px` hacks because timing stretches unevenly across short and tall rows.
- Below about 600 px, switch multi-column tables to stacked label-value rows/cards, or pin the first column inside an `overflow-x: auto; overscroll-behavior-inline: contain` scroll container. Keep body font size readable rather than shrinking the whole table to fit.
- When a site includes a booking or filter date-range picker beside a table, keep the calendar grid at a fixed six-week height to prevent layout jumps, hide outside days across multi-month views, localize presets, and preserve narrow non-breaking spaces (`\u202f`) in formatted labels.
