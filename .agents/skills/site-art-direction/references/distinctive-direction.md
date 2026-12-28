# Making a direction distinctive

Read at the concept checkpoint of a new site or a significant redesign, before choosing the lane, and again when a rendered page looks competent but forgettable. The lanes, tokens and recipes give a site a consistent surface; they do not give it an idea. Sites built from them alone come out alike: a kicker label, a heading on the left and a lead on the right, a grid of equal cards, a band of a different colour, the same again, a centred closing call to action. Every check passes and nobody remembers the site.

The sites people remember in the same sectors (a school, a church, a sports club, a sculptor, a village association, an architecture practice, a product studio) make a few decisions that come from the subject, hold them on every page, and then build them out in craft in **Creative Mode**: anchor structure in the brief, the measured `design:world -- digest`, structural opening divergence from `npm run design:layout -- --avoid <prior-ids>`, real photography and cutouts (`npm run design:craft -- aperture`), and one subject-specific kinetic thesis on `Motion Tier: impression` sites rather than defensive checklist compliance. Restraint is not a goal on its own: a page reduced to headings, paragraphs and boxed photographs is the template however tidy it is. Record the results in the Art Direction Record (see [the record's extra fields](#record-it)).

A trial build that followed these steps but took the easy answer at each one (the example idea from the table, a split hero called a "signature moment", every photograph in the same frame) produced a tidier version of the same template. Each step below therefore says what does not count.

## 1. Name the governing idea

Write one sentence that says what the site **is**, as an object, for its visitors. Not a mood ("warm and modern") and not a sector ("a club website"): a thing with a known form.

Write **three** candidate ideas, from the client's own material: their words (what they repeat, what they are proud of, how they describe their work), their photographs (what keeps appearing), their place, their habits. Discard the first one you wrote: it is the one any agent would write for any client in the sector. Choose the one that names something only this client has.

| Subject | The stock idea (do not stop here) | A specific idea from the client's own material |
| --- | --- | --- |
| A school | "A course catalogue" | The term as a timetable on the classroom wall, because the school is known for its Wednesday workshops |
| A church | "The building and its newsletter" | The bell tower that the village sees from everywhere, framing every photograph |
| A rowing club | "Fixtures and team sheets" | The boathouse board where crews are chalked up each morning |
| A potter | "A catalogue of works" | The kiln's firing log: each piece with its firing date, clay and glaze, the way the studio already labels its shelves |
| A village association | "A noticeboard" | The village fountain where neighbours meet, and the dates that bring them there |
| An events product | "The programme" | The door list on the night: the moment the product exists for |

The middle column is what every agent writes; it is only a starting category. The right column shows the kind of specificity to reach, invented here for illustration: never copy it, find the client's own.

The idea passes when it (a) names something no competitor could claim, and (b) changes at least three structural choices (what the home page leads with, how a list is set, how a detail page opens). If it changes only colours or an illustration, it is a mood: try again. A preserve-identity redesign can take its idea from the existing brand.

### Choose a page grammar and its forbids

The world changes how a page looks; the page grammar changes what a page is. Picking a grammar without naming what it forbids lets a build drift back to the default template halfway through Stage 5. Choose one grammar per site from the five below and hold its forbids across every primary route:

- **Chaptered editorial** (long-form story, manifesto, monograph): hard ground cuts between chapters and folio or margin progress; **forbids** fixed floating navigation bars, media bleeding behind body prose, centred hero copy, and button-island closings.
- **Live surface** (tool, booking utility, interactive schedule or calculator): opens directly on the working feature on the first screen; **forbids** a marketing hero above the tool, decorative taglines, and scroll-narrative acts ahead of utility.
- **Catalogue and index** (portfolios, works, collections, menus): a few works shown large and the rest in a previewing index; **forbids** repeating uniform thumbnail card grids across sections and multi-paragraph introductions that push the index below the fold.
- **Narrative showcase** (launches, studios, spatial or impression stories): one linear visual arc building to a deliberate peak and closing on an art-directed **Act V Closing Curtain** (monumental `.display-fit` statement, `<AmbientVideo>` or `<ShaderSurface>`, one threshold action, and at most 3 to 4 bottom-edge utility links); **forbids** unearned decorative section counters (`01 // About`, `02 // Services` stamped onto unnumbered marketing bands; subject-authentic model codes, dates, or coordinates remain valid), two competing peaks, more than one `<dl>` or `<table>` specification ledger per page (`spec-ledger-overload`), cramped multi-column small-type B2B sitemap footers, and administrative FAQ blocks padded to full-viewport height.
- **Reference and schedule** (clubs, institutions, timetables, directories): high-clarity scannable rows and signs; **forbids** viewport-filling decorative heroes, ambient loops behind data tables, and card boxes wrapping ruled lists.

## 2. Set content as the real object it is

For each content type in the route inventory, ask what that thing looks like in the world, and set it that way instead of as a card:

| Content | As a card grid | As the real object |
| --- | --- | --- |
| Courses, classes, programmes | Equal cards with an image | A contents page or timetable: code, title, teacher, day, ruled rows (`IndexList` with `lead`) |
| Works, products, projects | Thumbnail cards | A few works large, each in its own arrangement (`MediaStage`, `PhotoSet`, `AmbientVideo`), and the rest as an index that previews them (`IndexList preview` or `IndexList preview previewMode="floating" vtTitle`) |
| Testimonials | Quote cards with stars | Letters or notes, in the writer's words, signed and dated |
| Prices | Three pricing cards | A rate card or a receipt: items, amounts in tabular figures, what is included |
| Events, fixtures | Cards with a date badge | A programme or fixtures list: date first, large, then time, place, opponent |
| History | A paragraph | A timeline with the years set large |
| Team, committee | Portrait cards | A crew list or credits: role, name, one line |
| Opening hours | A table | The sign on the door (`Hours` with the site's type) |
| Documents, minutes | Download cards | A register: date, title, size, ruled |
| News | A card grid | A dated noticeboard or a front page with one lead story |

Cards remain right for things that really are cards (a member card, a ticket). Rows ruled with hairlines suit most lists; a box around a list makes it look like a card. A grid of equal framed thumbnails is a card grid even without card borders.

## 3. Take the shapes, the palette and the type from the subject

- **Shapes from the world's objects:** an outline taken from something in the photographs or the saved pictures (`data-shape` for photograph frames). Each shape belongs to one object and means it; shapes that belong to nothing read as decoration.
- **A palette of four to six colours with roles,** read from the client's own photographs and artefacts with `npm run design:world -- palette` (logo, sign, packaging, the work itself): a ground, an ink, one or two materials, an action colour and a mark colour. Actions keep one colour so they stay recognisable. A client's, partner's or team's colours stay inside their own material, not in the site's chrome.
- **Type from the subject, in two voices:** a display face with a reason and a treatment from the world (its construction matches lettering you can point at in a photograph or a saved picture) and a reading face; a third voice for labels and figures only when a picture shows the world lettering them another way. Use the scale: one or two display lines a page at six to eight times the body size, section titles clearly smaller, labels at 11 to 13px.

## 4. Give each page archetype one signature moment

The signature moment is what a visitor describes after closing the tab. Decide one per page archetype and make it the largest and most different thing on the page. The other sections are not quiet for it: each is still one of the world's objects, fully made, at a smaller scale.

A signature moment passes **all four** tests:

1. **Only this subject.** It could not appear unchanged on a competitor's site.
2. **Different in scale or kind from everything around it.** At least twice the size of the page's other elements in one dimension (the full width of the screen, most of the first screen, a line set several times the heading size), or a different medium (the page moving as one object between pages, a map or timeline drawn to scale, a before/after comparison).
3. **Recognisable as a thumbnail.** Shrink a screenshot of the page to a quarter of its width: the moment is still the first thing you see.
4. **For the page's main visitor.** It answers the question the visitor this page mostly serves arrives with (the brief's audience for the archetype), and its size matches how many of them need it. A tool for people already inside (a members' timetable, a results table, a rota) is not a home-page moment when the home page is visited mostly by newcomers: give it its own page, link it, and let the home page carry a small piece of it at most. On an item page (one team, one product, one service) the moment shows that item's own data; the overview of every item belongs on the overview page.

A sports club's full-week training board passed the first three tests on its home page, and the owner removed it after launch: the home page is visited mostly by prospective members, and twenty rows of every team's sessions answered a member's question while pushing the ways to join down the page. The same data served both audiences as tonight's sessions on a small sheet in the hero (linking to the schedules page) and each team page opening with its own evenings.

These are **never** signature moments, however they are styled: a heading beside a photograph (the split hero), a row of three steps or cards, a grid of equal thumbnails, a ruled list on its own, a closing call to action, a photograph in the same frame and size as the others, a large heading that is the same size as every other heading on the page.

| Signature moment | Fits | Baseline capability |
| --- | --- | --- |
| The work, the place or the people at full width, words on the picture | Craft, hospitality, places, clubs | `MediaStage` |
| One sentence set as large as the column | Associations, studios, statements | `.display-fit` (once per page) |
| A list that previews what it lists, the preview following the pointer and morphing into the page it opens | Portfolios, studios, editions, course lists, teams | `IndexList preview previewMode="floating" vtTitle` + `SiteShell transitionStyle` + `MediaStage heroMedia` |
| An atmospheric physical loop or living light ground carrying monumental type | Hospitality, studios, architecture, craft, launches | `AmbientVideo` or `ShaderSurface` (`caustics`, `wash`, `cloth`, `grain`) + `.display-fit` (`--display-fit-max`) |
| A timeline or programme with dates set very large | Churches, clubs, festivals, schools | `IndexList` with dated `lead`, `--index-title-size` raised, tabular figures |
| Moving between pages as one object: the picked entry's photograph, title and date travel into the page they open, and back | Catalogues, portfolios, programmes | `SiteShell transitionStyle`, the parts marked at both ends (`data-vt-part` / `data-vt-hero-part`, `[data-vt-title]` / `[data-vt-hero-title]`), `data-arrive` |
| A ground that opens as it arrives | A long home page that needs a turn | `.bleed` + `data-scroll="open"` |
| One brief-specific flagship kinetic centerpiece (`Motion Tier: impression`) | Studios, launches, architecture, venues, brands | Free GSAP 3.15+ plugins (`ScrollTrigger` + `containerAnimation` + `batch()`, `SplitText`, `Flip`, `CustomEase`, `DrawSVGPlugin`, `MorphSVGPlugin`, `MotionPathPlugin`, `Observer`, `Draggable`) + ticker-coupled Lenis via `npm run setup:impression`: full-bleed `100svh` aperture stage, `[data-z-sandwich]` `--text-display*` behind a `design:craft -- aperture --mode room --backend auto` foreground cutout, multi-plane horizontal gallery track, or synchronized hardware/product instrument proven as two live Astro variants in the Stage 4.5 Kinetic Sandbox |

The home page's moment is in its first two screens. One flagship centerpiece per page prevents two competing gimmicks, while on `Motion Tier: impression` the other sections and secondary routes stay kinetically alive at supporting scale under the same `CustomEase` (hero scroll-out handoff, `SplitText` mastheads, scrubbed inner-photo frame depth, `ScrollTrigger.batch()` rows, and `Flip` interactive transitions; see [impression motion](../../astro-site-design/references/impression-motion.md)). Check it on the rendered page at 1440px and 390px with the thumbnail test, a 12-frame `--wheel --filmstrip` sweep on `impression`, and `npm run audit:composition` (add `--editorial-hints` when auditing for template openings and uniform galleries).

## 5. Plan the page's pacing by weight

Before writing markup for a new page, run `npm run design:layout -- --kind <site|product|place|portfolio|software|dashboard> [--media <photo|work|film|ui|model|data|type>] [--avoid <prior-ids>]` to get paired desktop and phone CSS `grid-template-areas` opening blueprints and a non-repeating middle/closing sequence (`T` title, `C` context, `N` menu, `W` main work, `S` counterpart, `D` detail, `A` action, `L` list/rows). Use `--avoid` to pass opening IDs already used on earlier sites so builds do not repeat the same hero structure.

Write each primary page as a sequence of weights before building it: **heavy** (a full-width stage, a fitted line), **medium** (a split, a figure with text), **light** (a ruled list, a short paragraph). Vary the width (bleed, wide, reading), the ground and the density between neighbours, and the space between them: a pause before the heavy section that carries the page (`data-pause`, 1.75 steps on shared ground or 2.5 across a ground change) and a tight join where a light section continues the one above (`data-join="tight"`, half a step). A page of five medium sections is the template look, however different the cards, and so is one even gap between every section (`even-rhythm`).

- Example for a club's home page: heavy (team photograph stage with the next fixture) → light (fixtures list) → medium (one story with its photograph) → light (sponsors as a ruled register) → heavy (closing line, fitted).
- Do not open every section the same way. A section heading with a kicker above it and a lead beside it is one option; a heading alone, a heading inside the picture, or no heading at all (a list that explains itself) are others.
- Do not end every page the same way. A closing call to action on every page is part of the template; end most pages on their own content and a plain, specific next step.
- **Budget the peak and put quiet before it:** give the signature moment the largest visual room and asset budget on the page, place a quiet beat right ahead of it (`data-pause`) once on the page so the peak has contrast to arrive from (do not stack `data-pause` onto routine sections or immediately after a full-bleed `spacing="none"` band when `--spacing-section` is large, which leaves an empty gap), and compress administrative blocks (FAQ, specifications, logistics, legal lines) into tight flow sections instead of spending scroll room on parts visitors forget.
- **Cold scroll-through check:** after building a primary route, scroll it top-to-bottom once at normal reading pace before re-reading the brief, writing one word per section for what it makes the visitor feel or do. Two adjacent sections producing the same word are filler to cut or merge; confirm the intended peak reads as the largest visual shift on the page and that the closing screen settles with real content on it.

## 6. Decide the photographs

- **What they show:** the work, the people, the place. Lead with the strongest real photograph, not with tools or a stock texture.
- **Fewer and larger:** three photographs at full width say more than twelve thumbnails. A gallery belongs on the gallery page, and even there a few works can be large and the rest an index.
- **Different arrangements in different sections:** words beside one photograph once a page; elsewhere a pair, an offset trio of three sizes of one subject, a strip of details, a tall picture with a small one (`PhotoSet`), a full-width stage or an index. Neighbouring sections never use the same one.
- **One or two ratios** for the whole site (a portrait and a landscape), and each frame takes its photograph's ratio or a deliberate crop: never pillarbox a portrait inside a landscape frame.
- **Captions** that say what the photograph shows, in the site's voice.

### Weak or mixed photographs

Owner photographs are often phone pictures of different ages, light and colour. Weak photographs are a reason to choose and treat them, not a reason to make everything a small framed thumbnail:

- **Choose three.** Find the three sharpest, best-lit photographs of the strongest subjects; they carry the large moments. The rest go into an index or a gallery page.
- **Size by what the eye sees.** A photograph about 1000px wide looks fine at full width on a phone and at around 1000px on a desktop. Use `MediaStage bleed={false} stage="ratio"` in a wide column, or crop tighter around the subject with `focus`. Judge the result by eye at 1440px before deciding a photograph cannot be shown large.
- **Frame them in the world.** A phone photograph inside one of the world's objects, from the inventory, reads as chosen; the same photograph in a bare full-width rectangle shows every flaw. See [world building](world-building.md#2-build-the-kit).
- **Unify them.** One treatment on every photograph makes mismatched pictures read as a set: `data-tone="warm"` (evens out colour casts), `"mono"` (black and white), or `"duotone"` (the site's ink and paper), from the expressive layer. Choose one for the site, not one per photograph.
- **Crop to a detail.** A tight crop (the carved eye, the grain, a hand on the ball) holds up at a large size where the whole photograph does not.
- **Let type carry it.** When no photograph can be large, the page's big moment is a fitted line, and the photographs stay honest at their size.
- **Ask for the few that matter.** Name the three photographs the site needs (the team, the building, the best work) in the handoff, and why.

### Sensitive-subject visual guardrails

Apply these visual guardrails whenever the brief involves healthcare or medical care, bereavement, legal or crisis support, minors, debt or finance, or accessibility support:

- **Zero generic stock smiles on clinical or crisis pages:** replace posed stock warmth with documentary photography of real spaces, materials, and practitioners (or clean typographic calm when no real photograph is cleared for publication).
- **Spatial calm and generous reading rhythm:** favor unhurried ground separation, calm surface contrast (`>= 4.5:1` body text, `>= 3:1` large text), and clear section breathing room over stacked urgency strips or visual theatrics.
- **Legible support actions at enlarged text:** verify intake buttons, phone numbers, and eligibility steps at `200%` text scaling without sticky chrome obscuring the primary path (`site-copy/references/copy-voice.md` covers the matching copy guardrails).

## 7. Check for the template look

Before broad implementation, and on every rendered primary route, run `npm run audit:composition` (which enforces hard legibility and photo-resolution floors by default; pass `--editorial-hints` when auditing an editorial or world-built layout for template tells) and look at the page from across the room:

- Cover the logo: could this be any organisation's site in the same sector? Name the elements that say whose it is.
- Is the hero a heading beside a photograph? That is the template's opening, however good the photograph.
- Count the section openings that use the same generic label + heading + lead. More than two on a page is the template. Field labels that belong to an object (a ticket's `START`, a course code) are part of the object and do not count.
- Name the object each section is. A section that is only a heading, a paragraph and a photograph is bare: one a page at most.
- Count equal grids, framed or not. More than one on a page, or one on every page, is the template.
- Is there anything at full width other than a coloured band?
- Does every page end on the same call to action?
- Does the page pass the thumbnail test of section 4?

Fix the cause in the direction and its world, not with effects that belong to no object. A finding the direction keeps is recorded with its reason in the Art Direction Record; "the photographs are low resolution" is not a reason on its own (see section 6).

### Cross-site fingerprint log (multi-site studios)

When a studio or agency builds more than one client site with Baseline, maintain a private six-column fingerprint table in the studio's private fleet folder (placed outside any public repository and without naming one client inside another client's repository): `Site | Grammar | Nav treatment | Hero device | Section sequence shape | Close pattern | Signature move`.

Before writing markup for a new site, compare its planned row against every prior shipped site; require the new site to differ from each existing row on at least 4 of the 6 dimensions (with Signature move unique by definition, at least 3 of the remaining 5 structural dimensions differ against every earlier site). When a planned site collides on 3 or more dimensions with an earlier site, change the plan rather than rewriting an existing row, and append the new row after launch.

## Record it

Add two lines to the Art Direction Record, after the required fields:

```markdown
- **Governing Idea:** [One sentence: what the site is as an object, the three candidates considered, the chosen page grammar and its forbids, and the three structural choices it decides]
- **Signature Moments:** [Per page archetype: the one moment, the capability that delivers it, and how it passes the four tests]
```

`check:art-direction` accepts the record without them, but the site's direction is not complete until they are written. The `World` and `Decisions` blocks from [world building](world-building.md#record-it) follow them; those two are checked with the reference research. For concrete side-by-side Good-vs-Bad examples of the Art Direction Record, `Decisions` (`Easy` -> `Ours`), and `Signature Moments`, see [examples/art-direction-contrast.md](../examples/art-direction-contrast.md).
