# Refinement passes and craft floor

Scoped passes for improving an existing Baseline site or closing findings from [design-critique.md](../../new-site-workflow/references/design-critique.md). Preserve the Art Direction Record, incumbent identity, content, and everything outside the named target. Read the craft floor before any UI edit, including small refinements.

## Craft floor

Check these together whenever editing rendered UI. A pinned brief or recorded `World` overrides category defaults where noted in [design-critique.md](../../new-site-workflow/references/design-critique.md#before-the-first-pass); bans hold unchanged.

- **Contrast and hue tinting:** body and placeholder text >= 4.5:1, large text >= 3:1. On colored surfaces, tint secondary text from that surface's hue or foreground instead of dropping neutral gray onto color. When landscape photography sits behind text, verify the `390px` crop too: if bright subjects shift behind copy on phones, add a directional scrim or stack copy on a solid plate above the photo.
- **Depth and elevation:** declare elevation once (border or shadow, never a 1px border under a wide soft shadow). Shadows carry an offset and soft blur; zero-offset colored halos are decoration. Hard offset shadows belong only to physical plates, stamps, or signs recorded in `World`.
- **Browser surfaces:** theme text selection, caret, scrollbars, focus rings, underline offset, and `.tabular-nums` from the site's palette instead of shipping unstyled defaults.
- **Type:** body measure `60ch–68ch`, display tracking floor `-0.04em` (tight `-0.02em` to `-0.03em` usually reads best), balanced headings, clear scale/weight steps. Keep `>= 16px` on mobile form inputs so iOS Safari does not force-zoom on focus. Use real self-hosted/loaded display fonts, never `Impact`/`Arial Black`/platform fallback as an intentional display voice. Reserve italic emphasis inside headings for 1–2 focal display moments (the hero `h1` or one feature statement) and set functional ledger/FAQ headings upright; keep one brand wordmark voice across bands and footer, omit echoing count kickers, and keep at most one trailing arrow on the primary action.
- **Media and icons:** use real icons from one consistent stroke/weight set, never Unicode glyphs or emoji as UI icons. Never approximate an organic photo contour with a geometric CSS mask (circle/polygon/radial cutout); use a real alpha cutout or frame. Keep crisp geometric diagrams/linework in SVG, and skip sketch-style SVG scenes or fake `feTurbulence` grain outside recorded world materials.
- **Surface modes:** match ambition to the page job. On *Persuade / Experience* pages (marketing, portfolios, events) the world may structure the page, keeping working parts live rather than painting a static picture. On *Operate* pages (dashboards, tools, filters) the world lends type, palette, density, and one move — standard navigation and controls stay familiar. On *Read* pages (articles, docs, guides) the world owns the frame while the reading column stays calm.
- **Color theme from the use scene:** pick light or dark from who uses the site, where, and under what ambient light, not by industry cliché.
- **No decorative strips on boxes:** avoid a colored accent bar down one side of a rounded card or box (one-sided border, inset shadow, or pseudo-element); use a full border, subtle tint, or leading icon/label.
- **Interactive states without layout shift:** reserve space for hover, selected, and loading states, and avoid changing `font-weight` on `:hover`, `:focus`, or active states (use colour, underline, background, or variable-font `GRAD` instead; `check:css` reports `font-weight-state-shift`). Keep clickable rows visibly interactive before hover so touch visitors recognise them, never nest modals, and sync shareable tab or filter views to the URL (`Tabs` `urlParam` or `[data-filter-root][data-filter-param]`).
- **No loaded symbols (ban):** omit emblems tied to militarism, supremacy, or hate movements as ornament. Factual documentation stays as is.
- **Async media swap discipline (`A -> B -> A`):** decode incoming images before swapping (`img.decode()`), keep the previous frame visible if loading or decoding fails, and cancel stale updates via a request token or `AbortController` even when the visitor switches quickly from A to B and back to A before B finishes loading. Keep the image, label, accessible name, and saved choice synchronized.
- **No invented proof:** claims, figures, and testimonials come from supplied truth; label samples and concepts plainly.

## Craft heuristics

Apply these five checks during Stage 5 refinement and pre-handoff polish:

- **Swap / Squint / Describe:** (1) *Swap* the brand name and logo with a competitor and rewrite any section or copy line that still fits; (2) *Squint* at the 25% thumbnail view (`design:review` `Site` overview) to verify one unmistakable focal mass; (3) *Describe* the section-weight rhythm in one sentence and break up flat consecutive bands.
- **Theme-not-costume:** differentiate the site through display-to-body scale ratio, surface physics, grid density, and real artifacts rather than pinning decorative badges, corner glyphs, or novelty fonts onto an unchanged template layout.
- **Pixel-ceiling zoom:** verify hero and detail photographs stay within `<= 2x` upscaling of natural dimensions (`audit:composition` `soft-photo`) and check `200%` text scaling (`npm run audit:ui -- --text-scale text:2`) for clipped text or covered controls.
- **4x CPU throttle check:** measure initial load, transfer, and render cost under 4× CPU throttling via `npm run audit:page -- --cpu-rate 4 --url <origin>/ --out <dir>` (and use `audit:motion` or Playwright CDP `Emulation.setCPUThrottlingRate({ rate: 4 })` to verify live scroll and input transitions stay responsive).
- **"Remove one thing" subtraction pass:** delete one redundant eyebrow, border, chip, shadow, or secondary action per major section and confirm clearer hierarchy before shipping.

## Refinement verbs

Pick the verb matching the finding. Fix the root in shared tokens or components, never with one-off page patches.

### `polish`

Refinement, never concealed redesign. Classify each drift before editing: missing token, one-off markup that belongs in a shared component, conceptual mismatch with neighboring routes, or local defect.

Triage order (fix the top layer before the bottom):
1. Broken or blocked tasks, data loss, misleading state, inaccessible paths.
2. Missing loading, empty, error, success, disabled, and permission states.
3. Flow, hierarchy, responsive, and design-system drift.
4. Visual and motion inconsistencies.
5. Code and asset cleanup (remove dead styles, debug logs, temporary files).

Verify across mouse, keyboard, touch, zoom, reduced motion, and supported viewports, then confirm zero new `audit:ui`, `audit:composition`, or `check:css` issues.

### `bolder`

Scoped amplification for a section that already shipped but reads flat. Touch only the named target; do not add new colors, fonts, radii, shadows, or primitives without asking.

- Diagnose why it reads flat: usually it opts out of the system's strongest display scale, structural devices, signature motif, or density shifts that neighboring sections already use.
- Commit to one decisive move and quiet everything around it so the move reads clearly. Reaching for extra effects (glows, gradients, borders) makes it flatter.
- **Skeleton test:** remove the copy from the planned section mentally; if the structure alone no longer communicates hierarchy and job, the boldness is only font size, not composition.

### `quieter`

Dial back visual weight, saturation, or motion without flattening hierarchy. Reduce competing colors to the primary role and tinted neutrals; replace heavy borders/shadows with whitespace or subtle surface steps; drop repetitive motion or ambient loops outside the recorded world; keep focus indicators and primary actions crisp.

### `distill`

Remove what does not help the visitor decide or act: duplicate headings or captions, redundant chrome, nested boxes, extra steps in a flow, secondary stats competing with the main offer, and unused CSS/markup. Reserve badges for exceptions the visitor needs to notice rather than default statuses ("Active", "Open") or plain metadata. Preserve accessibility cues, legal/credit lines, and essential state feedback.

### `typeset`

Strengthen typographic hierarchy and readability: check display-to-body contrast (size, weight, or face), line-height, measure (`60ch–68ch`), heading rag/widows, `text-wrap: balance` on display lines, optical margin alignment, `.tabular-nums` on aligned numbers, and non-breaking spaces in French punctuation (`site-copy/references/copy-voice.md`).

### `layout`

Fix spatial rhythm and hierarchy: tight internal groups, generous section separation, more space above a heading than below it, alternating scale/geometry across neighboring bands, and consistent `.column-grid` alignment when `Layout Grid: columns` is active. Remove empty unsupported columns beside short lists or forms.

### `colorize`

Give color a clear job across the system: separate structural color from interactive action color (never spending the primary action color on decoration), tint secondary text and borders from their ground, distinguish data/status series by lightness/shape/label as well as hue, verify AA contrast across every surface and state (rest, hover, active, focus, disabled), and sample palette ideas from real photography rather than generic presets.

### `clarify`

Improve action labels, navigation, forms, errors, and state copy: label controls with the exact next step (verb + object), state who sends a `mailto:` draft, make empty states distinguish first-use from filtered-empty (with a reset action), keep errors inline near the field naming what happened and how to fix it without raw `error.message` text, blame words, or `!` (never wiping entered values), write destructive confirmations that repeat the verb instead of `"Are you sure?"` / `"Êtes-vous sûr ?"`, show examples rather than instructions in placeholders, write UI copy in source sentence case (CSS `uppercase` only for short metadata, never `capitalize`, locale-aware `toLocaleUpperCase(locale)`), and pair [copy-voice.md](../../site-copy/references/copy-voice.md) editing tests ("hide the paragraph" and heading-plus-button scan) with factual microcopy.

### `adapt`

Adapt across viewports, input modes, and print: test `320px`, `390px`, `768px`, `1366x768`, and `1440px` plus breakpoint edges (`audit:ui -- --widths auto`). Let tall sticky bars scroll away on short screens or enlarged text so they never cover active controls. Check `390x844` first-screen clearance so hero actions and stat/spec strips fit cleanly above the fold rather than wrapping an orphan metric across the bottom edge. Match the mobile `Menu` toggle to the desktop header archetype (un-boxed on hairline or minimal headers) while keeping `>= 44x44px` touch targets spaced to avoid mis-taps, check tablet intermediate columns, orientation changes, and `@media print` cleanup for printable schedules, tickets, or documents.

### `harden`

Test against realistic worst-case data, errors, languages, and interrupted input — never against only kind demo fixtures ("Jane Doe, 12 members"). Change data at the fixture/prop boundary, never by hand-editing component CSS to fake a test.

#### Worst-case data checklist

| Data class | Realistic worst case to test | Common CSS/code fix |
| --- | --- | --- |
| Long name / title | Multi-part hyphenated name (50+ chars), long German/French compound word | `min-width: 0` on flex/grid text column (`minmax(0, 1fr)`); wrap with `overflow-wrap: anywhere`, not `word-break: break-all` |
| Unbreakable string | Long email (`firstname.lastname@subdomain-example-org.example`), URL, SKU, token | `overflow-wrap: anywhere`; `flex-shrink: 0` on trailing action buttons/menus |
| One-letter / missing optional field | Single-char name, absent role/subtitle/avatar | Omit optional line instead of leaving an orphaned `—` or empty gap; initials fallback with `Intl.Segmenter` |
| Avatar / icon beside wrapping text | 3-line name beside avatar or badge | `flex-shrink: 0` on avatar/icon/badge; `align-items: flex-start` once text wraps; `white-space: nowrap` on short badges |
| Count = 0, 1, or huge | 0 items (empty state with next action), 1 item ("1 member", not "1 members"), 1,284+ items | `Intl.PluralRules` and `Intl.NumberFormat`; `.tabular-nums` so numbers do not jitter or wrap mid-digit |
| Diacritics / tall scripts / CJK | Vietnamese, Thai, French accents, CJK, emoji | Generous `line-height` and avoid clipping text boxes with `overflow: hidden` |
| RTL / Arabic-script | `dir="rtl"`, Persian/Kurdish/Arabic | Logical CSS properties (`margin-inline`, `padding-inline`, `border-inline-end`), preserve ZWNJ (`U+200C`), match Yeh/Kaf search variants (`U+06CC`/`U+064A`, `U+06A9`/`U+0643`), `Intl.NumberFormat` & `Intl.DateTimeFormat` for locale digits/calendars |
| Fixed-width buttons / translated labels | German/French labels 30–40% longer than English | Content-driven width with padding and `min-width`, never fixed `width` |
| Scroll / image edge cases | Pure white/black/missing image, 1,000-row list | Hairline/scrim/fallback for extreme photos; paginate or virtualize large unpaginated lists |
| Broken user input / API errors | `400/401/403/404/429/500`, offline, timeout, rapid double submit | Inline error with retry, preserve entered input, guard double submission, distinguish uncertain outcome before retrying |
| Interrupted gestures | Second finger mid-drag, `pointercancel`, `lostpointercapture`, release outside, `blur` | Clear dragging state and release capture cleanly so the next tap/drag works without reload |

#### Truncate, wrap, or clamp per field

- **Wrap** text the visitor needs in full to identify an item (names, headings, detail titles). Four+ lines means the column is too narrow.
- **Truncate at the end** for secondary metadata where the start carries meaning (role, preview line). Always expose the full value via detail view or tooltip/title.
- **Truncate in the middle** when items differ at the end (filenames, paths, hashes, emails sharing a long domain).
- **Clamp** (`line-clamp`) only for predictable multi-line previews in cards.
- **Never truncate** numbers, prices, amounts, dates, or values visitors compare side by side.
