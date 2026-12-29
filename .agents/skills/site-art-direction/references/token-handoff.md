# Selected canvas to native tokens

Use when a selected design changes shared color, typography, spacing, radius or surface behavior. Reuse the current concept/decision and calibration notes. This recipe connects the existing canvas skills and token CLI; it adds no universal importer, parallel token authority or mandatory handoff document. For an unchanged accepted theme, inspect the affected relationship without reimporting the full design.

## Identify the intended change

Record the selected artifact/file/board and revision, approval versus working assumption, affected route/state and the concrete visual decision. Read the relevant canvas values and current `src/styles/global.css` declarations with their selectors, scopes and aliases. A canvas export can contain sampled pixel values, detached text styles or local overrides; an exported property name alone does not establish its production role.

Map only the affected design values to existing semantic tokens and native consumers. For example, a card-corner decision can map to `--radius-card`, while a local component exception may belong to its supported `--card-*` property instead. Keep default/dark/restored-light scopes distinct. Preserve original `clamp()`, `calc()`, `vi`, aliases and root/context assumptions alongside any viewport samples. A 1440px measurement cannot determine a fluid scale; when only samples exist, derive and review the responsive relationship explicitly before proposing CSS.

For typography, map display/body/accent/mono roles to the intended family, weight/style and source. Roles may share a family. Keep canvas-only substitutions explicit, inspect the installed font checks and verify actual browser glyph use after translation. A font listed as available in a canvas is not evidence of the face used on the public route.

## Preview with the installed CLI

Use the site's current CSS and existing `design:tokens` operation. For example, from the site root (use `npm.cmd` in Windows PowerShell):

```sh
npm run design:tokens -- --css src/styles/global.css --set '--radius-card=1rem' --json
```

This illustrative value is not a default design decision. Repeat `--set` for each reviewed existing token; `--root:<token>=<value>` and `--dark:<token>=<value>` target those CLI-supported scopes. Keep each complete expression quoted. An omitted `--write` previews and validates the candidate without saving CSS; `--json` reports proposed changes and diagnostics, not a unified CSS patch. For a literal before/after CSS diff, apply the same operation to an owned disposable copy and compare it with the recorded source. Do not use `--init-client`, `--write-record` or `--write-calibration` to preview a scoped update to an existing site.

**Older sites with an incomplete token set.** A site created before the current token contract can fail `design:tokens` before any change is proposed. The plain audit then reports a `Contract gap` with the number of missing required tokens and any missing scope block (often `[data-surface="dark"]`). A `--set` preview still runs and its `comparison` shows how many errors it resolves or introduces, but `--write` is refused until the whole candidate is valid. To complete the contract, preview `--add-missing`: it inserts only the missing required tokens with Baseline starter values (`added` in `--json`), adds a missing `:root` or dark-surface block beside the existing blocks, and never changes existing declarations. Combine it with `--set` in the same command to replace starter values with the site's own. Starter values are suggestions, not calibration. Inserting them can change rendering wherever components already read those tokens, so treat the migration as a visual change: save it only within an authorized design scope, then inspect the affected routes. A presentation-preserving maintenance update leaves the gap reported and does not add tokens.

Review exactly which declarations would change, token/contrast diagnostics, unresolved mappings and affected consumers. Stop the apply step on a missing/ambiguous mapping or failed candidate validation; do not silently choose a similar token or flatten the artifact's stylesheet into a route. Preserve unrelated CSS and keep source expressions authoritative. If the supported CLI cannot represent the needed contextual scope, use a bounded reviewed source edit and the existing audits rather than broadening an importer.

## Apply and prove the relationship

Check that the source still matches the version used for preview, then apply the same reviewed arguments with `--write` within the existing authorized scope. Run `design:tokens` against the saved CSS. The CLI's validation is not a stale-source lock, canvas comparison or browser acceptance; re-preview if intervening edits changed the inputs.

Calibrate the affected native primitive and meaningful variants on `/_styleguide`, then inspect one representative real route and relevant shared consumers at narrow, intermediate and wide widths. Compare the intended relationship with the selected canvas, retaining text, destinations, content/edit ownership, focus, missing/long content and relevant surface/state behavior. Check actual fonts and prepared media where they changed. Prefer computed relationships plus visual inspection over exact pixel equality when native reflow differs legitimately from a canvas frame.

Record the requested change, source/target mapping, reviewed CSS diff, actual checks and remaining status in the existing evidence. A synthetic rehearsal must label its selection as a fixture decision and report the paths/conditions actually exercised; it does not establish user approval or cross-tool roundtrip fidelity. Continue the installed verification and agreed release endpoint after the representative proof succeeds.

## A site whose ground is dark

Pass `--dark-first` (or a dark `--seed-canvas` with OKLCH lightness `< 60`) to `design:tokens` to synthesize a dark-first palette, flip `:root` to `color-scheme: dark`, rebalance lane polarity on `--init-client --lane <id> --dark-first`, and populate `--surface-light-*` tokens for nested light bands. To set explicit brand colours manually in one command:

```bash
npm run design:tokens -- --set "--color-page=<ground>" --set "--color-surface=<raised ground>" --set "--color-text=<ink>" --set "--color-muted=<quiet ink>" --set "--color-border=<line>" --set "--color-action=<accent>" --set "--color-on-action=<ink on the accent>" --set "--color-focus=<focus ring>" --set "--root:--surface-light-bg=<pale ground>" --set "--root:--surface-light-link=<link on the pale ground>"
```

- Run it without `--write` first. It names every pair that fails with where its two colours come from; add `--write` when none is left.
- A section that carries `data-surface="light"` or `data-surface="dark"` reads `--surface-light-*` and `--surface-dark-*` (`bg`, `text`, `muted`, `border`, `link`) from `:root`, with the starter's white and near-black as fallbacks. On a dark theme the light fallback pairs white with the accent, which usually fails. Give the light surface the site's pale ground and its ink; when no section is pale, give it the theme's own values. `--set "--root:--surface-light-link=<colour>"` adds a value the site has not set yet.
- Change `color-scheme: light` to `dark` in `:root` in `global.css`, so form controls and scrollbars follow.
- Pass `darkReaderLock` to `<SiteShell>` in `src/layouts/Base.astro`, as `astro-site-design/references/landing-page-archetypes.md` section 8 describes.

## Adding tokens and atmospheric grounds

- **New colour tokens are styleguide specimens too.** A site that lists its colour tokens for the styleguide (for example `specimenTokens` in `src/dev/styleguide-fixtures.ts`) fails its tests until the new token is listed there; add it in the same change.
- **Change a token's value instead of bypassing it.** When a refinement needs a larger display size or a new spacing, update the token and keep its consumers; inlining a literal `clamp()` leaves the token without a consumer (a test catches it) and splits the scale. When renaming or replacing a shared token, sweep every form across stylesheets and templates (`var(--old)`, raw color literals, and Tailwind utility aliases) so no stale reference remains.
- **Check text on atmospheric grounds.** Stripes, gradients and washes are not single tokens, so the token contrast matrix cannot see them. Declare the text that sits on each stop in `global.css`, and `design:tokens` checks it like any other pair:
  ```css
  /* @contrast-pair --color-on-supporter on #6a9762 min 4.5 */
  /* @contrast-pair --color-on-turf on --color-turf-stripe */
  ```
  Passing 4.5:1 is the floor, not the goal: small text on a saturated brand ground that only just passes still reads as poor to owners. Aim for 7:1 for body-size text on coloured grounds, or switch to light text.
- **Contrast depth ladder:** for target contrast bands across light text, dark grounds, supporting copy, control borders, and quiet dividers, read [fluid-tokens.md](../../astro-site-design/references/fluid-tokens.md#contrast-depth-ladder).
