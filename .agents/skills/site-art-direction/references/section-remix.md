# Section Remix Playbook (`design:review` `kind: "remix"`)

A section remix replaces guesswork with real visual options in context. Never generate generic SaaS filler or throw away the site's actual visual identity. Every variant must look like it belongs to **this exact brand**, while exploring a **genuinely different layout axis**.

## 1. Read before designing (mandatory)

Before writing a single line of variant HTML or CSS, read all three:

1. **Art Direction Record & brief** (`AGENTS.md` and `PRODUCT.md`, if present): note `Aesthetic Lane`, `Narrative Metaphor`, `Typography Pairing`, `Token Physics`, `Site Anti-Patterns`, `Layout Grid`, `Header`, and `Settled Treatments`. Respect every settled treatment and anti-pattern.
2. **Design tokens** (`src/styles/global.css`): use real `var(--color-*)`, `var(--font-*)`, `var(--spacing-*)`, `var(--radius-*)`, and `var(--ease-*)` custom properties so variants inherit the site's actual palette, fonts, and motion physics rather than hardcoded hexes.
3. **Target section or component source** (the actual `.astro` component and its styles): extract the **real copy**, **real images/URLs** (including Media Library screenshots rendered on the page), **real brand SVG or mask assets**, **real interactive affordances**, and **signature motion** (keeping `prefers-reduced-motion: reduce` intact). When the request targets a **block or component** (such as a card grid or single card selected via the `Block` / `↑ Parent` / `↓ Inner` controls), preserve its links, CMS fields, and note whether the component is reused across other routes.

Read relevant `site-art-direction` and [refinement-passes.md](../../astro-site-design/references/refinement-passes.md) guidance (`polish` / `bolder` / `quieter`) when the request calls for a tonal shift.

## 2. Choose 2 or 3 genuinely distinct compositional axes

Do not ship three minor spacing tweaks of the same layout, and do not discard the brand's real assets to chase novelty. When `design:review -- list` or `wait` includes a `grammars:` block (auto-dealt from `design:layout` on every `Remix` and `+ Add section` request), implement each candidate (`A`, `B`, `C`) directly from its assigned grammar blueprint and tag it with `--grammar <id> --blind` when publishing so Studio Shell presents unlabeled candidates (`A | B | C`) in Blind mode and in the 3-up live comparison stage. When no grammar block is attached, pick distinct structural architectures from axes such as:

- **Monumental editorial stage**: headline dominates full width; real brand mark or photograph anchors an asymmetric corner or full-bleed edge.
- **Anchored split (60/40 or 55/45)**: narrative lockup left, real visual anchor (product frame, photography, or full-scale brand orbital/mark) right with intentional negative space.
- **Band inversion / tonal flip**: shift the section polarity using existing site tokens (e.g. dark ink on luminous accent surface, or quiet framed paper band against deep ground).
- **Tight index / ledger**: hairline rules, tabular numerals or brand item marks, reading-width copy, zero card soup.
- **Horizon / bottom-anchored poster**: real visual field fills upper frame cleanly while headline and actions lock along a crisp bottom baseline with the next band peeking just below.
- **Framed architectural inset**: rounded or hairline inset stage floating inside the page canvas, creating depth against the neighboring full-bleed band.

### Banned remix clichés

Never substitute these for real design work:
- Replacing the site's real logo mask, custom SVG, or photography with fake primitive CSS circles or generic blurred blobs.
- Random uppercase outlined stroke display type that breaks the site's typographic voice.
- Three identical rounded boxes with colored top bars as a default fallback.
- Dropping a section's signature motion, scroll cue, or primary action hierarchy.
- Hardcoding unrelated brand colors outside `var(--color-*)` tokens.

## 3. Translate intent chips into real craft moves

| Chip | Actual compositional move |
| --- | --- |
| `Bolder` | Sharper scale ratio, tighter headline tracking, stronger mass on the **real** visual anchor or mark, higher figure-ground contrast, or a decisive tonal flip using site tokens. Not just bigger text or neon outlines. |
| `Calmer` | Fewer competing focal points, more quiet negative space, softer hairline separation, single clear primary CTA. |
| `Asymmetric` | Off-axis 60/40 or 70/30 grid, offset lead/CTA column, hanging meta or real visual anchor breaking symmetry intentionally. |
| `Editorial` | Hairline rules, crisp typographic rhythm, tabular numerals, reading-width lead (`<= 58ch`), zero card boxes. |
| `Tighter` | Trim vertical padding 25-35%, tighten headline-to-lead lockup, bring the next section clearly into the first fold. |
| `More spacious` | Generous vertical breathing room, fewer stacked elements, stronger overall silhouette. |
| `High contrast` | Flip surface/ink polarity using existing tokens and confirm WCAG contrast >= 4.5:1 for body text and links. |
| `Cardless` | Strip container fills and box borders; separate content with whitespace, hairlines, or scale contrast alone. |

## 4. Visual QA in `Dual` mode before handing off

Never publish blind and call it done:

1. Publish variants to scratch storage with `npm run design:review -- variant-publish --verify --grammar <id> --blind` (add `--strict` to fail on any quality warning; pure HTML + CSS, no `<script>`, no inline `on*` handlers, no `:root`/`html`/`body` rules). Static checks warn on fixed multi-column grids, unwrapped flex rows, wide fixed widths, missing `prefers-reduced-motion`, hardcoded colors (`#hex`, `oklch()`, `rgb()`, `hsl()`) with no `var(--color-*)` tokens, and reused wrapper classes (`.hero`, `.features`, etc.). `--verify` mounts the variant in headless Chromium at `390px` and `1440px` to catch horizontal overflow, squeezed multi-column rows (`< 150px` wide cards), tiny text (`< 11px`), and broken images. Use fresh prefixed class names on the variant wrapper instead of reusing the original section's class name so the original stylesheet's descendant selectors do not leak over `@scope`.
2. Render and inspect **every** variant (`A`, `B`, `C`) inside the live page at **both `1440px` and `390px`** (`Dual` mode) plus `Full` (`~1384px` inner width) and dark mode when the site includes a surface toggle, checking its handoff with the header above and the next section below.
3. Fix and re-publish any flaw before announcing variants: heading-first DOM order on `390px` (never stack a lead photo above the section `<h2>` on phone), `3+1` orphan grid wraps in `Full` mode, awkward word breaks (e.g. hyphenated single words on `390px`), horizontal overflow, clipped marks, header overlap, dead vertical gaps, or unreadable contrast.
4. Keep `prefers-reduced-motion: reduce` respected on every animated element.
5. On **`Keep`**, before running `variant-clean`, save the single worst or most-likely-to-recur rejected variant screenshot (or a one-line minimal HTML note when no screenshot was captured) as the `Avoid` half of `audit/settled/<slug>.md` alongside the winning `Do` captures, port the winning layout cleanly into the real Astro/EmDash component (preserving edit proxies, CMS bindings, accessibility, native high-res `<ResponsiveImage>` widths, desktop-scoped `white-space: nowrap`, and token guardrails), record the `Settled Treatments` line in `AGENTS.md`, re-verify rendered routes at `1440px` and `390px` (checking zero section horizontal overflow and `2×` text zoom), and then remove scratch variants with `npm run design:review -- variant-clean`. When persisting `:root` shader tokens with `apply-token --scope root --write`, also sync any matching SSR prop defaults (such as `<ShaderSurface rigAmplitude={...} />`) and `#review-tuner` defaults.
