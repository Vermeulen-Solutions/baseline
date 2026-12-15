# Baseline mapping and concrete design recipes

Read the installed `src/styles/global.css` and actual component props first; installed versions and accepted site calibration beat starter samples. CSS owns production values, `AGENTS.md` owns accepted direction, CMS/typed files own copy, Penpot holds proposals and visual references. Do not create another permanent token registry.

## Token and primitive map

| Penpot role | Baseline source/implementation | Preserve during translation |
| --- | --- | --- |
| Canvas, named ground, raised specimen | `[data-ground="<material>"]` (`--ground-bg`, `--ground-text`, `--ground-scheme`), `--color-page`, `--color-surface`, derived `--color-elevated` / `.surface-elevated` or `.surface-glass` (optional recipes) | World ground textures/edges and contextual dark/light derivations; do not flatten all panels into white shadow cards |
| Display, reading, accent, metadata | `--font-display`, `--font-body` (default two voices; add `--font-accent` / `.font-accent` or `--font-mono` / `.eyebrow-telemetry` + `.tabular-nums` only where earned in the record) | Actual served fonts/weights, source fluid sizes, meaningful metadata |
| Section/chapter | `<Section labelledBy="…" spacing="section|medium|content|none" layout="stack|custom">` | Section owns block padding; `none` does not mean all gaps are zero |
| Measure, gutters, and column grid | `<Container width="reading|content|wide">` or `breakout`; `.column-grid` (`--column`, `--column-sm`, `--column-md`) for unequal pieces on recorded column lines | Shell applies horizontal gutters once; preserve named breakout and Layout Grid lines |
| Repeated items | `<Grid minimum="compact|standard|wide">`, `<Sidebar>`, `<Cluster>` | Intrinsic reflow and DOM order; no invented `Grid min` prop |
| Linked editorial tile | `<Card title href description action transitionName>` | Real title/link/edit props, semantic heading level, image fit and aspect |
| Actions | Native `<a>` or `<button>` with `.btn`, `.btn--secondary`, `.btn--ghost`, `.icon-nudge` | Correct semantics, destinations, focus/hover/active/disabled and hit area |

Native example using existing contracts (imports omitted):

```astro
<Section labelledBy="updates-title">
  <Container width="content">
    <h2 id="updates-title">{title}</h2>
    <Grid minimum="standard">
      {items.map(item => <Card title={item.title} href={item.href}
        description={item.excerpt} action={item.action}
        transitionName={`post-${item.slug}`} />)}
    </Grid>
  </Container>
</Section>
```

Uniform comparison listings can legitimately use Grid; vary adjacent sections instead of forcing every list into a bento. For EmDash, forward the actual field proxies through `titleEdit`, `descriptionEdit`, `actionEdit` where applicable and preserve canonical rich text/edit boundaries. Static content stays in its typed source. Do not infer editor behavior from a Penpot component.

## Rubric recipe at 1440×900 and 390×844

The points are the [Visual Self-Critique Rubric](../../astro-site-design/SKILL.md) in `astro-site-design`; these notes say how to show each on a Penpot board.

1. **Grounds and surfaces:** Paint the world's named grounds (the record's World › Surfaces) as their own colour and texture fills, with the edge that material has; no dark band added for contrast. Lift cards from their ground only where the record gives the world depth.
2. **Placement and rhythm:** Lay a 12-column layout grid on the 1440 board and place unequal pieces on the recorded Layout Grid lines, the same lines on every board; stack them in reading order on the 390 board. Mark the one pause before the signature section and the tight joins.
3. **Type:** Display tracking `-0.03em` to `-0.04em`, line-height `0.95–1.08`, balanced wrapping; body line-height `1.6–1.68` and `60–68ch` measure. A third voice only where the record's World › Type names it; small labels only on real facts (dates, prices, counts, status).
4. **Header and actions:** Draw the recorded header (on `world`, built like the thing the record names). Distinguish `.btn` primary, `.btn--secondary` and `.btn--ghost` by role, with one arrow on the single next step; show focused, hovered and disabled states, and implement native keyboard behaviour in Astro. Avoid nested links.
5. **Signature & content as object:** One moment only this subject would have, and lists drawn as the objects they are (a register, a programme, a fixtures list), not equal cards.
6. **Motion & polish:** Annotate the world's named motions, the entrance (`--reveal-name`), `data-sticky-header`, `<Card transitionName>` and `[data-surface-toggle]` states. Card/detail names must match (`post-${slug}` plus the native title/media suffixes). Test reduced motion, ordinary navigation and zero FOUC in the browser.

Keep the selected hero concrete: prepared photography with editorial captions, a capability stage for a studio, or, only where the record selects the software recipe, a `.ui-specimen` with truthful telemetry for a tool. Do not substitute generic AI artwork. Use existing licensed assets, native icon sets and code-native shapes; generate new expressive imagery only within the user's asset scope, with provenance and the narrative metaphor.

## Fluid values and states

For each sampled canvas value, retain the source expression and scope, for example `--spacing-container: clamp(1rem, calc(0.6667rem + 1.6667vi), 2rem)`. The neutral starter samples about 17.17px at 390px and 32px at 1440px (16px rem); an accepted site's expression can differ. Never overwrite it with the sampled number. Preserve `--layout-*` aliases and contextual density instead of flattening all gaps to an 8px grid. Section, Container and Grid own different relationships; do not add flow margins on top of a layout gap.

At 390px inspect equal left/right content bounds, long words, long translated headings, an absent image and touch navigation. At an intermediate width such as 768px inspect the stacking threshold and awkward near-fit text. At 1440px inspect measure, line lengths, lower sections and varied rhythm. Include real content, empty/error states for functional flows, and identify any untested state explicitly.
