# Opening: hero narrative arc

Read `hero-narrative-arc.md` only on routes whose brief declares `Opening: hero`; leave it unread on `Opening: content` routes (docs, blogs, directories, dashboards, schedules). `PRODUCT.md` remains the single home for project facts (`Users`, `Positioning`, `Evidence on Hand`, `Facts`, `Placeholders`), or `AGENTS.md` when `PRODUCT.md` is not adopted; keep narrative prose and audience claims out of `AGENTS.md` Art Direction Records and `DESIGN.md`.

## The four-beat hero arc

Shape an `Opening: hero` screen around four linked beats so the headline, stage visual, action, and next section work as one argument:

1. **Visitor stakes and specific situation:** name who arrives and what concrete friction, job, or decision brings them to the page, grounded in `PRODUCT.md` audience language rather than generic sector promises.
2. **Visible mechanism or artifact on stage:** tie the opening claim directly to what the first screen shows (a prepared photograph, foreground cutout, working `.ui-specimen`, or interactive demo stage) so the stage demonstrates the offer instead of decorating a slogan.
3. **Single named verb-plus-object action and consequence:** commit to one primary button (`verb + real object`) and state the immediate consequence beside it (what arrives, what starts, or who replies) using only confirmed schedule, pricing, and delivery facts.
4. **Scroll handoff into the first proof section:** lead cleanly into Band 2's proof, demonstration, or index without summarizing the whole page inside the hero.

## Budgets, claims, and heading outline

- **Lead copy budget (`<= 25` words):** keep all `<p>` elements inside the hero `<section>` combined to at most 25 words on monumental openings (`audit:composition` `hero-copy` counts every `<p>` in the hero; render short eyebrows or micro-captions with `<span>` so `390px` and `1440px` screens preserve breathing room and above-the-fold action clearance).
- **Zero rival-swap clichés:** test the `<h1>` and subheadline by substituting a competitor's name or neighboring town; rewrite any line that still holds unchanged from the `PRODUCT.md` fact sheet.
- **Zero unverified claims:** keep unsourced superlatives (`#1`, `best-in-class`, `revolutionary`, `inégalé`), uncited speed/savings multipliers, and placeholder guarantees out of hero headlines and subheadlines (`check:quality` reports unverified claims and copy tells).
- **Inspect the heading spine with `--copy-outline`:** after drafting or revising hero and section headings, run `npm run check:quality -- --base <preview origin> --copy-outline` to inspect the full `H1`–`H6` story progression across every route without opening each page manually.
