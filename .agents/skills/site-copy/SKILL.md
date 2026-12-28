---
name: site-copy
description: "Write, rewrite, clarify, or translate website copy, headings, calls to action, interface microcopy, form errors, empty states, and tone on any Baseline site (static, static-sveltia, or EmDash). Loads only the site's voice and audience facts (PRODUCT.md or AGENTS.md), references/copy-voice.md, and page-budget.json copy rules (copy, copyAllow, copyTerms / glossary), and verifies rendered text with check:quality (copy-tell, copy-glossary). Do not use for layout, spacing, CSS tokens, art direction, component markup, CMS schema changes, or full-site workflows; use astro-site-design, site-art-direction, emdash-content-modeling, or new-site-workflow instead."
---

# Site copy

Edit, clarify, rewrite, or translate website copy, microcopy, tone, and page metadata without pulling layout, token, art-direction, or CMS-architecture context into the session. This skill works on every Baseline profile (`static`, `static-sveltia`, and `emdash`) for standalone day-2 copy requests and for Stage 3 / Stage 5 copy passes inside `new-site-workflow`.

## Context boundary

Read only the inputs a copy task depends on:

1. **Voice, audience, and verified facts:** `PRODUCT.md` (`Users`, `Positioning`, `Brand Commitments`, `Evidence on Hand`, `Facts`, `Placeholders`, `Terminology`), or `AGENTS.md` when `PRODUCT.md` is not adopted.
2. **Copy rules and checks:** `page-budget.json` when present (inspect only `copy`, `copyAllow`, `copyTerms` or `glossary`, and `copyTells`), plus [references/copy-voice.md](references/copy-voice.md).
3. **Hero opening arc (conditional):** read [references/hero-narrative-arc.md](references/hero-narrative-arc.md) only on routes whose brief declares `Opening: hero`; leave it unread on `Opening: content` routes (docs, blogs, directories, dashboards, schedules).
4. **Target text:** only the content file, locale dictionary, or template that owns the words being changed.

Leave `new-site-workflow`, `site-art-direction`, `astro-site-design`, `src/styles/global.css`, `DESIGN.md`, and CMS schema/setup skills unread for a pure copy edit. Unrelated layout and infrastructure context crowds out the client's voice and tempts unrequested markup changes.

## Step-by-step copy loop

### 1. Read voice, facts, and active copy rules first

Before writing a line, confirm from `PRODUCT.md` (or `AGENTS.md`) and `page-budget.json`:

- **Voice card:** register, who speaks (*I*/*je*, *we*/*nous*, or the business name), visitor address (*vous* or *tu*), house words, and banned phrases.
- **Verified facts and limits:** real prices, dates, response times, places, quotes, and exclusions.
- **Mechanical rules already enforced:** `copy` regex bans, `copyAllow` trade exceptions, and `copyTerms` / `glossary` preferred-term maps in `page-budget.json`.

Then read [references/copy-voice.md](references/copy-voice.md) for the fact sheet, register choice, interface microcopy rules, per-page device budget, and model-copy tells.

### 2. Edit copy in its real content home

Check whether `baseline.config.json` exists so edits land where the site actually reads them:

- **`static` or `static-sveltia` (`baseline.config.json` present):** edit Markdown/data files under `src/content/`, site metadata in `src/config/site.ts`, or static UI strings in the specific Astro page or component.
- **`emdash` (no `baseline.config.json`):** edit live CMS entries through the admin or `emdash-cli` for editorial content, and edit Astro templates only for static UI labels, form messages, or chrome strings. Editing `seed/seed.json` does not update live CMS records.

Keep editable prose in its content home instead of hard-coding it into components, and leave layout structure, CSS classes, component props, and schema fields unchanged during a copy-only edit.

### 3. Draft and revise from real facts

- Answer the visitor's immediate questions first: what this is, whether it fits them, why to trust it, and what happens next. Cut generic agency language that could sit on any competitor's page.
- Use only facts confirmed in `PRODUCT.md`, existing site content, or the owner's request. Mark any missing fact (turnaround time, price, address, count, quote) with `[[placeholder: …]]` instead of fabricating specifics, testimonials, or filler bullets.
- Hold voice steady across pages and languages: a solo practitioner never implies a team, and first-person pronouns and visitor address stay consistent everywhere.
- Draft at real length so copy fits the existing container without truncation or awkward wrapping.
- For buttons, form labels, placeholders, validation errors, toasts, destructive confirmations, empty states, and casing, follow [copy-voice.md](references/copy-voice.md#4b-interface-microcopy-and-casing), and keep em dashes out of external user-facing copy. For concrete before-and-after microcopy and voice pairs on demand, read only section 3 of [composition-and-copy-contrast.md](../astro-site-design/examples/composition-and-copy-contrast.md#3-interface-microcopy-and-copy-voice-before-vs-after) (leave sections 1–2 unread).

### 4. Handle translations and multilingual edits

When editing a non-default locale or more than one language:

- Write in each site locale by translating meaning and register rather than words literally. Show the owner's working-language gloss beside the translated copy when the owner reviews it.
- Keep one record per locale and preserve invariant facts (prices, dates, phone numbers, codes) without altering or contradicting them across languages. Read `docs/internationalization.md` only when locale routing, `hreflang`, or `Intl` formatting questions arise.
- In French copy, use non-breaking spaces (narrow `\u202f` or `\u00a0`) before `?`, `!`, `:`, `;`, `%`, and inside `« »` ([copy-voice.md](references/copy-voice.md#8-check-before-handoff)).

### 5. Encode durable voice and glossary rules in `page-budget.json`

Turn every mechanically checkable voice or terminology rule into `page-budget.json` so `npm run check:quality` enforces it across every route, and keep the matching policy sentence in `PRODUCT.md` (`Brand Commitments` / `Terminology`) or `AGENTS.md`:

- `copy`: regex bans with a plain reason, such as `{ "pattern": "\\b(we|our|us)\\b", "why": "one person: say I" }` (or `\\bnous\\b` in French) and brand-banned hype words.
- `copyAllow`: literal trade words or real addresses that `copy-tell` would otherwise flag (for example `"bespoke"` for tailoring, or `"au cœur de la vieille ville"` for an actual address).
- `copyTerms` (or `glossary`, never both): preferred term mapped to avoided synonyms, such as `{ "booking": ["reservation", "appointment"] }`, checked as `copy-glossary`.

`check:quality` skips `<blockquote>`, `<q>`, and elements marked `data-copy-ignore`, so a customer's own quotation is never falsely flagged.

### 6. Verify and hand off

1. Run the human editing tests in [copy-voice.md](references/copy-voice.md#8-check-before-handoff): the rival's-name swap on headings, cross-page heading scan, the hide-the-paragraph test, and reading aloud as the owner.
2. Check `package.json` `scripts`. When `check:quality` is installed, run `npm run check:quality -- --base <preview origin> --routes <changed routes>` against a built preview and fix every `copy-tell`, `copy-glossary`, `copy-rule`, `title`/`description`, and `placeholder` finding (or add an explained `copyAllow` entry). Add `--copy-outline` to inspect the semantic `H1`–`H6` heading spine across routes, and review any advisory unverified-claim warnings against `PRODUCT.md` (`--strict-claims` enforces them as errors). When editing French rendered routes and `audit:composition` is installed, run it to confirm zero `text-stranded` findings. On older sites without those scripts, check tells, glossary terms, and French non-breaking spaces manually and report the check as manual.
3. Present the revised copy (with the owner's working-language gloss when locales differ) and the exact checks run. A saved draft is not owner approval; record approved wording and its source in `PRODUCT.md` or page notes once the owner confirms it.

## When to hand off to another skill

Stop and switch skills when the request crosses out of copy:

| Request crosses into | Switch to |
| --- | --- |
| Section layout, responsive wrapping, CSS tokens, spacing, or Astro component markup | `astro-site-design` |
| Art direction, typography pairing, visual references, or browser concept reviews | `site-art-direction` |
| CMS collection schemas, new fields, relations, or migrations | `emdash-content-modeling` or `site-migration` |
| Multi-stage site build, full rebuild, or multi-discipline maintenance | `new-site-workflow` |
