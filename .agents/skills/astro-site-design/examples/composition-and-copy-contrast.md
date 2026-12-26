# Composition and copy contrast examples

Concrete Good-vs-Bad pairs for `astro-site-design` page assembly and interface copy. Canonical rules live in [astro-site-design/SKILL.md](../SKILL.md), [site-art-direction/references/distinctive-direction.md](../../site-art-direction/references/distinctive-direction.md), and [new-site-workflow/references/copy-voice.md](../../new-site-workflow/references/copy-voice.md).

---

## 1. Earned vs. unearned kickers and section openings

Plain marketing sections start directly with `<h1>` or `<h2>`. A small label above a heading is earned only when it carries a concrete subject datum a visitor uses (a route code, date, price, count, or lot number).

### Bad: decorative echo kickers, fake status badges, and unearned counters

```astro
<section class="section">
  <span class="eyebrow">01 // OUR SERVICES</span>
  <h2>Our Services</h2>
  <p class="lead">Discover what we can do for you below.</p>
</section>

<section class="section">
  <span class="badge">LIVE • UPDATED</span>
  <h2>Current Timetable</h2>
</section>
```

**Why this fails:**
- `"01 // OUR SERVICES"` repeats `<h2>Our Services</h2>` and stamps an unearned counter onto an unnumbered marketing band (`kicker-openings`).
- `"Discover what we can do for you below."` is the page talking about itself.
- `"LIVE • UPDATED"` mimics live telemetry on a static seasonal schedule.

### Good: standalone heading for prose, earned factual datum for objects

```astro
<!-- Plain marketing/editorial section: heading stands alone -->
<Section labelledBy="joinery-heading">
  <Container width="wide">
    <h2 id="joinery-heading">Tables, benches, and fitted shelving</h2>
    <p>Built from kiln-dried local oak and ash to the room's measurements.</p>
  </Container>
</Section>

<!-- Schedule object: small label carries a real operational code and date -->
<Section labelledBy="timetable-heading">
  <Container width="wide">
    <p class="meta-code">LINE 4B · SUMMER TIMETABLE (1 MAY – 30 SEP)</p>
    <h2 id="timetable-heading">North Pier to Island Slip</h2>
  </Container>
</Section>
```

**Why this works:**
- The joinery section opens cleanly with its benefit-led `<h2>` and no redundant kicker.
- The ferry schedule keeps a compact label because `LINE 4B` and the seasonal effective dates are facts commuters check before boarding, with at most one middle-dot (`·`) separator on the line.

---

## 2. Content-as-object vs. generic card grids

Stop wrapping every content type in a 3-column bordered card grid. Use `<Card>` for items that behave like cards (member passes, tickets), and set lists, schedules, rates, and works as the objects they actually are.

### Bad: every content type forced into identical bordered cards

```astro
<!-- Bad: pricing, opening hours, and documents all stuffed into the same equal card grid -->
<Grid minimum="standard">
  <Card
    title="Foot passenger"
    href="/fares/"
    description="Travel easily across the bay with our seamless single crossing."
    action="Learn more →"
  >
    <p class="price">£6.50</p>
  </Card>
  <Card
    title="Bicycle"
    href="/fares/"
    description="Bring your bike along for an effortless coastal ride."
    action="Learn more →"
  >
    <p class="price">£3.00</p>
  </Card>
  <Card
    title="Standard car"
    href="/fares/"
    description="Comfortable drive-on crossing for vehicles up to 2.4 m."
    action="Learn more →"
  >
    <p class="price">£24.00</p>
  </Card>
</Grid>
```

**Why this fails:**
- Turns a 3-row fare sheet into three padded marketing cards with filler prose and identical trailing arrows (`card-grids`, `arrow-links`).
- Numbers are not aligned in a scannable column with `.tabular-nums`.

### Good: content staged as its real-world object using Baseline primitives

```astro
<!-- Good: fares as a ruled rate sheet following references/data-tables.md -->
<div class="data-table-wrap">
  <table class="data-table">
    <caption>Single crossing fares (return is twice the single fare)</caption>
    <thead>
      <tr>
        <th scope="col">Ticket</th>
        <th scope="col">Conditions</th>
        <th scope="col" class="cell-num">Single</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <th scope="row">Foot passenger</th>
        <td>Walk-on up to 5 min before sailing</td>
        <td class="cell-num tabular-nums">£6.50</td>
      </tr>
      <tr>
        <th scope="row">Bicycle</th>
        <td>Deck rack, max 12 bikes per crossing</td>
        <td class="cell-num tabular-nums">£3.00</td>
      </tr>
      <tr>
        <th scope="row">Standard car</th>
        <td>Under 2.4 m high; check in 15 min early</td>
        <td class="cell-num tabular-nums">£24.00</td>
      </tr>
    </tbody>
  </table>
</div>
```

Quick mapping for other common sections (full table in [distinctive-direction.md](../../site-art-direction/references/distinctive-direction.md#2-set-content-as-the-real-object-it-is)):

| Content type | Instead of | Build as |
| --- | --- | --- |
| Workshops / courses / fixtures | 3-column image cards | `<IndexList>` with dated or coded `lead` rows |
| Opening hours | Bordered card or generic table | `<Hours />` styled as the sign on the door |
| Portfolio / finished pieces | Uniform thumbnail grid | 2–3 large works (`<MediaStage>`, `<PhotoSet>`) + `<IndexList preview>` for the rest |
| Minutes / PDFs / tariffs | Download cards with big icons | Ruled document register: date, title, file size |

---

## 3. Interface microcopy and copy voice: before vs. after

Full rules and device budgets live in [copy-voice.md](../../new-site-workflow/references/copy-voice.md). Match the site's voice card and keep French narrow non-breaking spaces (`\u202f`) before `?`, `!`, `:`, `;`, `%` and inside `« »`.

| Surface | Bad (model tells / vague UI) | Good (factual, action-clear, calm) |
| --- | --- | --- |
| **Marketing lead** | `Elevate your dining room with our seamless, bespoke oak furniture — crafted with passion.` | `Oak and ash dining tables built to your room's measurements in 10 to 14 weeks.` |
| **Section heading** | `2.6 kg Cabin Mass` *(raw spec)* or `A tree falls. It stays.` *(repeated two-fragment tell)* | `Carry it up four flights with one hand` *(benefit-led)* |
| **Primary CTA button** | `Get Started →` or `Submit` | `Request a timber quote` *(verb + real object)* |
| **Destructive dialog** | Title: `Are you sure?` <br> Body: `This will delete the item.` <br> Button: `OK` | Title: `Delete "Autumn timetable"?` <br> Body: `Passengers will no longer see these sailings. You can't undo this.` <br> Button: `Delete timetable` |
| **Reversible action** | Modal dialog: `Are you sure you want to archive Route 4B?` | Apply immediately + 6 s toast: `Route 4B archived.` + `Undo` button |
| **Form validation error** | `Error: Invalid email! You forgot the @ symbol.` | `Enter an address with @ and a domain, like name@example.com.` *(No blame, no `!`, under 140 chars; keep raw `error.message` out of the UI.)* |
| **Confirmation toast** | `Success! Saved!` | `Ada Lin removed from Dispatch.` *(Object first, past-tense verb, destination, distinct from `deleted`.)* |
| **Empty state (first-use vs. filtered)** | `No data found.` *(same copy for both states)* | First-use: `No sailings scheduled yet.` + `Add sailing` <br> Filtered: `No sailings match "Sunday".` + `Clear filters` |
| **Form label + placeholder** | No visible `<label>`, `placeholder="Enter your email address"` | Persistent `<label for="email">Work email</label>` + `placeholder="name@company.com"` *(example value, not an instruction)* |
| **French punctuation & casing** | `Supprimer "Rapport T4" ?` / `text-transform: capitalize` (`Horaires De Traversée`) | `Supprimer « Rapport T4 » ?` *(narrow NBSP `\u202f`)* / sentence case (`Horaires de traversée`) |
