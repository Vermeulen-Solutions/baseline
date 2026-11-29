# Baseline HTML/CSS specimen and token mapping for OpenDesign

Read [connection-and-cli.md](connection-and-cli.md) and the bundled [Baseline Design System plugin](../assets/plugins/baseline-design-system/DESIGN.md) first. Unlike vector scene graphs, OpenDesign renders real HTML and CSS in Chromium. Author prototypes directly against Baseline's semantic CSS custom properties and structural class vocabulary so approved concepts translate into Astro primitives without rewriting token names or layout math.

## 1. Semantic token mapping rule (`token-map` to Baseline)

Whether you start from an existing site's `npm run design:canvas-kit` output ([canvas-kit.md](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/canvas-kit.md) (`docs/canvas-kit.md` in a Baseline checkout)), the site's Art Direction Record and world (one of Baseline's seven Aesthetic Lanes is only its seed), or one of OpenDesign's 154 bundled `DESIGN.md` systems, always declare the prototype's `:root` block and its named grounds using Baseline's canonical property names:

```css
:root {
  /* Surfaces: values from the site's global.css or the record's World (its ground and accent come from
     the client's photographs and printed matter, read with design:world palette), never from this file. */
  --color-page: <the world's main ground>;
  --color-surface: <a card or panel on it>;
  --color-elevated: <only where the record gives the world depth>;

  /* Ink & Action Hierarchy */
  --color-text: <ink at 4.5:1 or more on page and surface>;
  --color-muted: <secondary ink at 4.5:1 or more>;
  --color-action: <the action colour>;
  --color-on-action: <label ink on the action colour>;

  /* Borders & Radii */
  --color-border: <a quiet 1px rule>;
  --color-border-strong: <an emphasised rule>;
  --radius-card: <the world's corner>;
  --radius-control: <the controls' corner>;

  /* Type: display and body are required; a third voice only where the record's World › Type names it. */
  --font-display: <the face chosen from the specimen sheet>, <fallback>;
  --font-body: <a calm reading face>, <fallback>;

  /* Fluid type and spacing: copy --text-step-* and --spacing-* from the site's global.css
     (each lane writes its own type ratio). */
}

/* A ground from the record's World › Surfaces, set on the sections where the content changes. */
[data-ground="<material>"] {
  --ground-bg: <the material's colour>;
  --ground-text: <ink on it>;
  --ground-scheme: light;
  background-image: <the material's texture>;
}
```

If an OpenDesign reference system uses custom names (such as `--paper`, `--ink`, `--coral`), alias them onto the `--color-*` roles above rather than referencing non-Baseline names across component rules.

## 2. Structural HTML pattern (`od lint` clean)

Structure every top-level section with `data-od-id="<section-id>"` and match Baseline's primitive ownership (`Section` owns block padding; `Container` owns max-width, horizontal gutter and stack gap; `.column-grid` places unequal pieces at the record's Layout Grid lines; `Grid` owns the gap between equal items; `Card` owns surface, border, radius and internal padding; `.flow` spaces editorial siblings):

```html
<!-- Layout Grid: columns — section labels in 1–3, text from line 4 (the record's own lines). -->
<section class="section" data-od-id="programme-preview" data-ground="<material>" aria-labelledby="section-heading">
  <div class="container">
    <div class="column-grid">
      <p class="section__label" style="--column-sm: 1 / 3; --column-md: 1 / 4">Programme</p>
      <div class="flow" style="--column-sm: 3 / -1; --column-md: 4 / 11">
        <h2 id="section-heading" class="section__title">The next three evenings</h2>
        <ol class="programme" role="list">
          <li><time class="tabular-nums" datetime="2026-10-27">27 October</time> <a href="#evening">An evening's title</a></li>
        </ol>
        <a class="btn" href="#primary">The page's one next step</a>
      </div>
    </div>
  </div>
</section>
```

## 3. Pre-handoff checklist (artifact preflight & export)

Run `npm run design:artifact-check -- <artifact.html> --opendesign --json` when installed. Resolve P1 findings and review P2 signals with the actual render. Native `od lint` is optional for app/seed-specific policy; neither source pass measures contrast or clipping. See [artifact lint](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/artifact-lint.md) (`docs/artifact-lint.md` in a Baseline checkout).

1. **Uppercase tracking (`all-caps-no-tracking`):** Every element with `text-transform: uppercase` must include `letter-spacing: 0.06em` to `0.12em`. Uppercase labels are a choice of the record, not a default.
2. **Section anchors (`missing-section-anchor`):** Every `<section>` must carry a descriptive `data-od-id` attribute.
3. **Dual-viewport verification:** Inspect both `1440×900` and `390×844` renders (`od export`) or responsive preview frames to verify that long titles wrap cleanly and multi-button rows stack or reflow without horizontal overflow.
4. **Astro transmutation:** Follow [Handoff to Baseline Astro](../assets/plugins/od-astro-baseline-export/SKILL.md) to decompose the approved artifact into `<Section>`, `<Container>`, `<Grid>`, `<Card>` and `.flow` on `/_styleguide` before route assembly.
