# Planning and scope pushback contrast examples

Concrete Good-vs-Bad pairs for Stage 1 and Stage 3 planning in `new-site-workflow`. The canonical rules live in [discovery-and-content.md](../references/discovery-and-content.md); check your own page briefs and scope proposals against these contrasts before creating routes, collections, or custom widgets.

---

## 1. Page brief and section argument

### Example A: Task-led route (fictional **Harborline Ferry** `/timetable/`)

#### Bad: marketing funnel forced onto a utility page

| Page brief field | Bad draft |
| --- | --- |
| Visitor and arrival context | Anyone interested in ferries and coastal travel. |
| Page purpose | Showcase our reliable service and encourage bookings. |
| Lead message | Seamless coastal crossings since 1984. |
| Opening | `hero` — full-width sunset photo, tagline, "Learn more" and "Book now" buttons, and a 3-stat strip ("500k passengers", "99.9% on time", "40 years"). |
| Section argument | 1. Hero banner -> 2. Three benefit cards -> 3. Customer testimonials -> 4. FAQ accordion -> 5. Closing CTA band. |
| Copy and material | Draft marketing copy; pull quotes from general reviews. |

**Why this fails:**
- Sets `Opening: hero` on a schedule route, burying today's crossings below a banner and stat strip.
- Plans the section argument as visual layout widgets (`3 benefit cards`, `FAQ accordion`) instead of ordered visitor questions and evidence.
- Invents unverified statistics (`500k`, `99.9%`) and unverified testimonials.

#### Good: visitor-question argument matched to `Opening: content`

| Page brief field | Good draft |
| --- | --- |
| Visitor and arrival context | Commuters and day-trippers on mobile checking the next boat from North Pier or Island Slip, often already walking toward the dock. |
| Page purpose | Confirm the next departure time, boarding pier, and vehicle fare in under 10 seconds; main action is checking live sailings or jumping to `/fares/` for season passes. |
| Lead message | Next crossings from North Pier and Island Slip, with foot-passenger and vehicle boarding cutoffs. |
| Opening | `content` — compact `<h1>` ("Daily timetable"), pier switcher (`North Pier` / `Island Slip`), and today's next three sailings visible inside the first `390px` screen. |
| Section argument | 1. *When is the next boat?* -> Next three departures by pier with boarding cutoff -> Official seasonal schedule table (`data/sailings.json`, owner-verified) -> Immediate utility -> Switch pier or view full week. <br> 2. *Does my car fit, and when do I arrive?* -> Vehicle check-in cutoff (15 min before departure) and max height (`2.4 m`) -> Port authority tariff sheet -> Prevent missed boarding -> None. <br> 3. *What does a single crossing cost?* -> Foot passenger, bicycle, and car single fares in one ruled rate row -> Current season fare card -> Remove fare surprise -> Link to `/fares/` for multi-ride passes. |
| Copy and material | Owner-supplied seasonal sailing times (approved); winter holiday exceptions (`[[placeholder: confirm Dec 25 service]]`, owner: port office); no testimonials section (not needed on a timetable route). |

---

### Example B: Service introduction route (fictional **Kestrel Joinery** `/commissions/`)

#### Bad: vague promise and symmetric filler

- **Opening:** `hero` with a 60-word paragraph, three buttons (`Get a quote`, `See gallery`, `Download brochure`), and four equal cards (`Quality`, `Craftsmanship`, `Sustainability`, `Service`).
- **Section argument:** Intro -> 6-step process cards (padded from 4 real steps to fill two rows of 3) -> 3 invented quotes -> Contact banner.

#### Good: evidence-backed argument with honest limits

- **Opening:** `hero` — single full-bleed finished piece (`MediaStage`), 12-word lead naming local oak/ash tables and lead times, one filled primary action (`Request a timber quote`).
- **Section argument:**
  1. *What do you actually make, and what is out of scope?* -> Dining tables, benches, and built-in shelving in local oak or ash; no kitchen cabinetry or flat-pack repairs -> Owner brief + 4 photographed finished pieces -> Filter out poor-fit enquiries early.
  2. *How long does a commission take, and how does pricing work?* -> 4 real stages (timber selection -> drawing sign-off -> bench build -> delivery), typical 10 to 14 week lead time, indicative starting figures per table length -> Workshop price ledger (owner-supplied) -> Give realistic budget expectations before enquiry.
  3. *How do I start?* -> Plain enquiry form asking only piece type, rough length, and target season, stating a 2-working-day reply window -> Form endpoint verified in Stage 2 -> Primary conversion.

---

## 2. `Reuse or cut first` scope pushback

Every contrast below follows [Reuse or cut first](../references/discovery-and-content.md#reuse-or-cut-first): inspect the simpler option, name the real trade-off in plain language, present both options without silently dropping requirements, and record the settled choice in `PRODUCT.md`.

### Case 1: Proposed new page archetype (`/faq/` and `/sustainability/` on a 4-page workshop site)

- **Bad (rubber-stamp):** Silently creates `/faq/` with four short Q&As and `/sustainability/` with two paragraphs, adding two thin routes, two nav links, and two templates to maintain.
- **Bad (silent drop):** Deletes both pages from the route inventory without telling the owner.
- **Good (transparent pushback):**
  > "Your brief mentions an FAQ page (4 questions) and a Sustainability page (2 paragraphs about local mills). Before adding two new routes and nav links, here are two options:
  > - **Recommended (reuse existing routes):** Put the 4 commission questions directly below the pricing ledger on `/commissions/` (where buyers actually hesitate) and put the timber-mill provenance on `/workshop/`. That keeps the site at 4 focused routes with zero thin pages.
  > - **Separate routes:** Create `/faq/` and `/sustainability/` if you plan to grow both into full reference pages later (adds 2 templates, 2 nav items, and ongoing content upkeep).
  > Which way would you like to go?"
  Then record the confirmed choice in `PRODUCT.md` (`Decisions and open questions` and, if cut/folded, `Capabilities and Constraints -> Deferred or excluded`).

### Case 2: Proposed new collection (`certifications` for 3 trade accreditations)

- **Bad (collection sprawl):** Creates a `certifications` EmDash collection, a `/certifications/` listing route, and an admin list view for three badges that change once every two years.
- **Bad (column-budget violation):** Adds 18 flat fields (`cert_1_name`, `cert_1_logo`, `cert_1_year`, ... `cert_6_year`) onto the `pages` collection, pushing the table toward EmDash's 50-physical-column D1 ceiling.
- **Good (bounded reuse):**
  > "Those 3 trade accreditations only appear on the About page and do not need individual detail URLs or cross-linking.
  > - **Recommended:** Store them as a compact repeater on the About page (or in a small `credentials` section block), keeping the admin clean and leaving the D1 column budget untouched.
  > - **Dedicated collection:** Create a `certifications` collection only if multiple routes (such as team bios or individual service pages) need to reference and filter individual accreditations independently."

### Case 3: Proposed new custom interactive widget (bespoke JS category filter + modal viewer)

- **Bad (custom JS by default):** Installs a client-side state library and writes a custom ARIA modal and filter bar in client TypeScript.
- **Good (native and shipped primitives first):**
  > "For switching between the 3 workshop service categories and showing technical specs:
  > - **Recommended:** Use Baseline's shipped `Tabs` component for the 3 categories and native `<details>` (or `<dialog>` if modal focus trapping is needed) for the spec sheet. That ships with zero custom widget JS, built-in keyboard navigation, and reduced-motion compliance.
  > - **Custom widget:** Build a custom client script only if you need multi-facet combined filtering across dozens of entries (for example filtering by species + length + in-stock date at once)."
