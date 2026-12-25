// Pure composition assessment, rhythm, legibility, and photo-resolution rules for scripts/audit-composition.mjs.

export const LEGIBILITY_FLOOR = Object.freeze(['text-collision', 'text-cut', 'text-squeezed', 'text-tiny', 'text-unreadable', 'text-covered', 'text-against-edge', 'placeholder-text']);
/** Findings that fail the run on every site: stretched photography and text legibility failures. */
export const FLOOR = Object.freeze(['soft-photo', ...LEGIBILITY_FLOOR]);
/** Style signals that stay advisory even when World › Sources is recorded: the brief and Art Direction Record decide them. */
export const SOURCED_FLOOR = Object.freeze([]);
/** Layout-policing stylistic advisories gated behind opt-in --editorial-hints in CLI runs so default audits do not homogenize layouts. */
export const EDITORIAL_HINTS = Object.freeze([
  'kicker-openings',
  'accent-word',
  'split-openings',
  'card-grids',
  'repeated-neighbours',
  'repeated-run',
  'no-full-width-media',
  'even-rhythm',
  'arrow-links',
  'closing-band',
  'split-hero',
  'uniform-gallery',
]);
export const floorCodes = () => [...FLOOR];
/**
 * Five or more sections whose gaps all lie within the larger of 16px and a tenth of the middle gap: an even beat.
 * A page with a pause (data-pause gives 1.75 steps on shared ground, 2.5 across a ground change) or a tight join (half a step) breaks it.
 */
export function evenRhythm(gaps = []) {
  if (gaps.length < 4 || gaps.some((gap) => gap < 0)) return false;
  const sorted = [...gaps].sort((a, b) => a - b);
  return sorted.at(-1) - sorted[0] <= Math.max(16, sorted[Math.floor(sorted.length / 2)] * 0.1);
}

/** Links and buttons in main that end on an arrow (a glyph or an .icon-nudge) before arrow-links is reported. */
export const ARROW_LIMIT = 4;
/** Arrow glyphs that end a link or button label; ↗ marks a link that leaves the site and is not counted. */
export const TRAILING_ARROW = /[→⟶➔➜➝➞⇢»›]\s*$/u;
/** What an opening holds before it is reported: words of copy over this, filled buttons or buttons in all from these. */
export const HERO_BUDGET = Object.freeze({ words: 25, filled: 2, actions: 3 });

export function sectionSignature(section) {
  const opening = section.kicker ? 'kicker' : section.split ? 'split' : section.centered ? 'centred' : section.heading ? 'heading' : 'none';
  const kind = section.fullBleedMedia ? 'stage' : section.cardGrid ? 'cards' : section.list ? 'list' : section.mediaCount > 0 ? 'media' : 'text';
  return `${opening}|${kind}|${section.ground ? 'ground' : 'page'}`;
}

/** Findings for one page model, measured in the browser by measurePage(). Pure, so it is unit tested. */
/** Which of the five ingredients of a made world a page lacks (see the bare-page note above). */
export function bareIngredients(craft) {
  const missing = [];
  if (!(craft.surfaces >= 1)) missing.push('surface');
  if (!(craft.drawn >= 3)) missing.push('drawn objects');
  if (!(craft.rotated >= 1 || craft.masked >= 1)) missing.push('depth');
  if (!(craft.motion >= 1)) missing.push('motion');
  return missing;
}

/**
 * How a tall item is laid out, for comparing neighbours: its component, its picture's share of its width
 * (in fifths), picture beside or above the text, one, two or more pictures, and its ground. A mirror image
 * (picture left, then right) is the same layout. A trial's register of works in five arrangements on three
 * grounds was reported as "7 tall items the same way" when items were compared by tag and class only.
 */
export function itemLayoutKey(item) {
  if (!item) return null;
  return [item.tag, item.cls, Math.round(item.share * 5), Math.min(item.pictures, 3), item.beside ? 'beside' : 'stacked', item.ground].join('|');
}

/** The longest run of neighbouring items laid out the same way, over a section's rows of items. */
export function longestItemRun(rows = []) {
  let longest = 0;
  for (const row of rows ?? []) {
    let n = 0, last = null;
    for (const item of row) { const k = itemLayoutKey(item); n = k && k === last ? n + 1 : (k ? 1 : 0); last = k; longest = Math.max(longest, n); }
  }
  return longest;
}

export function assessComposition(model, { editorialHints = true } = {}) {
  const findings = [];
  const sections = model.sections ?? [];
  const add = (code, message, detail = {}) => {
    if (!editorialHints && EDITORIAL_HINTS.includes(code)) return;
    findings.push({ code, message, ...detail });
  };
  // Which sections a finding means: their place on the page and their heading, so the builder need not guess.
  const named = (test) => { const hits = sections.map((s, i) => (test(s) ? `section ${i + 1}${s.heading ? ` ("${s.heading}")` : ''}` : null)).filter(Boolean); return hits.length ? ` They are: ${hits.join(', ')}.` : ''; };
  // A label is earned by a fact; one that only names its section is the reflex. Three of those is the finding.
  const kickers = sections.filter((s) => s.kicker && !s.kickerFact).length;
  if (kickers >= 3) add('kicker-openings', `${kickers} sections open with a small label that only names the section. A label above a heading is earned by a fact the visitor needs: a date, an hour, a price, a count, a distance. Keep the labels that carry one. Remove the others, or give each the fact of its own section; a bare number (01, 02) is not a fact.${named((s) => s.kicker && !s.kickerFact)}`, { count: kickers });
  // An accented phrase is earned once, in the page heading, or as the way every heading is set. In some headings and not others it is the reflex.
  const [accented, headings] = [model.accentHeadings ?? (model.accentWord ? 1 : 0), model.headings ?? 0];
  if (accented >= 2 && accented < Math.ceil(0.8 * headings)) add('accent-word', `${accented} of ${headings} headings set a word or phrase in italics ("${model.accentWord}") and the rest are set in one style. An accented phrase is earned in one of two ways: once, in the page heading, on the words the sentence turns on; or as the direction's way of setting every heading, written in the Art Direction Record. Choose one: keep the page heading's and set the others in one style, or carry it through every heading.`);
  const splits = sections.filter((s) => s.split).length;
  if (splits >= 3) add('split-openings', `${splits} sections open with the heading on one side and a lead beside it. Vary how sections open: a heading alone, a heading in the picture, or a list that explains itself.${named((s) => s.split)}`, { count: splits });
  const grids = sections.filter((s) => s.cardGrid).length;
  if (grids >= 2) add('card-grids', `${grids} sections are grids of equal boxed items. Set lists as the objects they are (a ruled index, a programme, a register) and keep at most one card grid per page.${named((s) => s.cardGrid)}`, { count: grids });
  for (let i = 1; i < sections.length; i++) {
    const a = sectionSignature(sections[i - 1]);
    const [opening, kind] = a.split('|');
    const structural = ['cards', 'media'].includes(kind) || ['kicker', 'split'].includes(opening);
    if (a === sectionSignature(sections[i]) && structural) add('repeated-neighbours', `Sections ${i} and ${i + 1} open, hold and stand the same way (${a.replaceAll('|', ', ')}). Change the width, the ground or the kind of content between neighbours.`, { at: i });
  }
  // A run of four or more sections built the same way reads as one template repeated, even when the
  // grounds alternate (a register of twelve works as twelve identical sections).
  let run = 1;
  for (let i = 1; i <= sections.length; i++) {
    const same = i < sections.length && sectionSignature(sections[i]).split('|').slice(0, 2).join('|') === sectionSignature(sections[i - 1]).split('|').slice(0, 2).join('|');
    if (same) { run++; continue; }
    if (run >= 4) add('repeated-run', `Sections ${i - run + 1} to ${i} are ${run} in a row built the same way (${sectionSignature(sections[i - 1]).split('|').slice(0, 2).join(', ')}), whatever their grounds. Set a run of like items as one object (a register, a woodpile, a wall of plates, an index) with one or two shown large, not as a section each.`, { count: run });
    run = 1;
  }
  for (const [i, section] of sections.entries()) if (section.itemRun >= 4) add('repeated-run', `Section ${i + 1} sets ${section.itemRun} tall items one after another the same way (the same picture size and placement on the same ground). Set the run as one object (a register, a woodpile, a wall of plates, an index) with one or two shown large, and vary scale, arrangement or ground between neighbours; mirroring the picture alone does not count.`, { count: section.itemRun, at: i + 1 });
  const photographic = sections.some((s) => s.mediaCount > 0) && model.imageCover >= 0.1;
  if (photographic && !sections.some((s) => s.fullBleedMedia)) add('no-full-width-media', 'The page has photographs but none spans the viewport. One photograph at full width (MediaStage) usually says more than many small ones.');
  const last = sections.at(-1);
  if (evenRhythm(model.sectionGaps)) add('even-rhythm', `The ${model.sectionGaps.length + 1} sections are spaced evenly (${Math.min(...model.sectionGaps)} to ${Math.max(...model.sectionGaps)}px apart): one even beat from top to bottom. Pause before the page's signature moment (data-pause) and run on where a section continues the one above (data-join="tight").`, { gaps: model.sectionGaps });
  else if ((model.sectionGaps?.length ?? 0) === 3) {
    const sorted = [...model.sectionGaps].sort((a, b) => a - b);
    if (sorted.at(-1) - sorted[0] <= Math.max(12, sorted[1] * 0.1)) {
      add('even-rhythm', `All 4 sections share nearly identical spacing (${sorted[0]} to ${sorted.at(-1)}px). Vary pacing with data-pause before the signature moment and data-join="tight" where sections continue each other.`, { gaps: model.sectionGaps });
    }
  }
  if ((model.arrowActions ?? 0) >= ARROW_LIMIT) add('arrow-links', `${model.arrowActions} links and buttons end on an arrow. An arrow on every action reads as a generated page: keep one on the page's single next step and ↗ on links that leave the site.`, { count: model.arrowActions });
  if (last && last.centered && last.action && last.ground && sections.length >= 4) add('closing-band', 'The page ends on a centred heading and button on a band of its own: the most common template ending. End on something that belongs to the subject, or a quieter, specific next step.');
  if (model.splitHero) add('split-hero', 'The page opens with its heading beside a photograph: the opening of the template, however good the photograph. Put the words on the picture (MediaStage), let one line carry the first screen, or open with the content itself.');
  // The opening's budget: the page heading, a line or two under it, one thing to do. More of any of the three
  // and the heading stops carrying the first screen.
  const hero = model.hero;
  if (hero) {
    if (hero.actions >= 1 && hero.words > HERO_BUDGET.words) add('hero-copy', `The opening sets ${hero.words} words of copy under the page heading. Keep one or two short lines (${HERO_BUDGET.words} words at most) and move the rest into the section it belongs to: the heading and the picture carry the first screen, and a paragraph there is read by few.`, { count: hero.words });
    if (hero.filled >= HERO_BUDGET.filled || hero.actions >= HERO_BUDGET.actions) add('hero-actions', `The opening holds ${hero.actions} button${hero.actions === 1 ? '' : 's'}, ${hero.filled} of them filled. Ask the visitor for one thing: keep one filled button, and a second action only when it is a different job (call or book), set quieter as a link or an outline.`, { count: hero.actions, filled: hero.filled });
    if (hero.strip) add('hero-strip', `The opening ends on a row of ${hero.strip} figures with labels. Keep such a row when it holds what the visitor came for (the next date, today's hours, a price); figures about the organisation (years, clients, a percentage) belong in the section that tells that story, or are left out.`, { count: hero.strip });
  }
  if (model.uniformGallery) add('uniform-gallery', `${model.uniformGallery} photographs sit in a grid of equal frames with none larger: a card grid without the borders. Show a few large and the rest as an index (IndexList preview), or vary the sizes by importance.`, { count: model.uniformGallery });
  if ((model.specLedgers ?? 0) >= 2) add('spec-ledger-overload', `${model.specLedgers} specification ledgers (<dl> or <table>) appear on one page. Cap specification ledgers to at most 1 per page and replace secondary fact dumps with visual mediums (an IndexList with floating previews, a PhotoSet, an AmbientVideo stage, or a tactile cutout).`, { count: model.specLedgers });
  // A statement is a heading markedly larger than the page's other headings, not one of many large ones.
  const statement = (model.h2Max >= 2.5 * model.bodySize && model.h2Max >= 1.6 * (model.h2Median || model.h2Max))
    || (model.h1Size >= 5 * model.bodySize && model.h1Size >= 2 * (model.h2Median || model.h1Size));
  if (!model.signature && !statement && !sections.some((s) => s.fullBleedMedia)) add('no-signature', 'Nothing on the page is larger or different in kind from the rest. Give the page one signature moment: a stage, a fitted line, an index that previews what it lists, a programme with dates set very large.');
  if (model.craft) {
    const missing = bareIngredients(model.craft);
    if (missing.length >= 3) add('bare-page', `The page uses type, photographs and rules without ${missing.join(', or ')}. Advisory for briefs aiming at a layered visual world (site-art-direction/references/world-building.md); expected on deliberately stark, utilitarian, or purely typographic sites.`, { missing });
  }
  for (const photo of model.softPhotos ?? []) {
    if (photo.zoom) add('soft-photo', `A picture enlarged ${photo.zoom} times by a transform is shown ${photo.shown}px wide from ${photo.natural}px (${photo.src}): the browser chose its file for the width before the transform. Lay it out at the size it is shown (a width above 100% inside an \`overflow: hidden\` frame) so the srcset sees that width (astro-site-design SKILL.md, "Enlarge a picture by its layout").`, photo);
    else add('soft-photo', `A photograph is shown ${photo.shown}px wide from ${photo.natural}px (${photo.src}). Show it at its own size or smaller in an object from the world (a plate, a frame, a detail crop), and let the world carry the width (site-art-direction/references/world-building.md).`, photo);
  }
  const places = [
    ...(model.collisions ?? []).map((p) => ({ ...p, where: `at ${model.width ?? 'the wide'}${model.width ? 'px' : ' width'}` })),
    ...(model.laptop?.collisions ?? []).filter((p) => !(model.collisions ?? []).some((q) => q.over === p.over && q.under === p.under)).map((p) => ({ ...p, where: `at ${model.laptop.width}x${model.laptop.viewportHeight}` })),
    ...(model.narrow?.collisions ?? []).map((p) => ({ ...p, where: `at ${model.narrow.width}px` })),
    ...(model.impression?.sceneCollisions ?? []).filter((p) => !(model.collisions ?? []).some((q) => q.over === p.over && q.under === p.under)).map((p) => ({ ...p, where: 'in the pinned scene' })),
  ];
  if (places.length) add('text-collision', `${places.length} place${places.length === 1 ? '' : 's'} where one line of text lies over another: ${places.slice(0, 4).map((p) => `"${p.over}" over "${p.under}" ${p.where}`).join('; ')}${places.length > 4 ? '; and more' : ''}. Give each line its own space: make the object larger, shorten the words or move one line. In a pinned scene, one step's words are gone before the next step's arrive.`, { count: places.length, places: places.slice(0, 12) });
  for (const [code, key, say] of LEGIBILITY) {
    const wideList = model.legibility?.[key] ?? [];
    const wideTexts = new Set(wideList.map((p) => p.text));
    const laptopOnly = (model.laptop?.legibility?.[key] ?? []).filter((p) => !wideTexts.has(p.text));
    const at = [
      [wideList, model.width],
      [laptopOnly, model.laptop ? `${model.laptop.width}x${model.laptop.viewportHeight}` : null],
      [model.narrow?.legibility?.[key], model.narrow?.width],
    ].filter(([list]) => list?.length);
    const count = at.reduce((sum, [list]) => sum + list.length, 0);
    if (count) add(code, say(count, at.map(([list, width]) => `at ${typeof width === 'number' ? `${width}px` : width} ${list.slice(0, 3).map(LEGIBILITY_EXAMPLE[key]).join(', ')}${list.length > 3 ? ' and more' : ''}`).join('; ')), { count, places: at.flatMap(([list, width]) => list.slice(0, 8).map((p) => ({ ...p, width }))) });
  }
  if (model.narrow && model.narrow.h1Bottom !== null && model.narrow.h1Bottom > model.narrow.viewportHeight) add('first-screen-heading', `At ${model.narrow.width}px the page heading starts below the first screen. Shorten the picture above it or move the heading onto it.`);
  else if (model.laptop && model.laptop.h1Bottom !== null && model.laptop.h1Bottom > model.laptop.viewportHeight) add('first-screen-heading', `At ${model.laptop.width}x${model.laptop.viewportHeight} the page heading starts below the first screen. Shorten the media above it or tighten the opening block height.`);
  if (model.narrow && typeof model.narrow.h1Top === 'number' && !model.narrow.hasHeroPhoto && model.narrow.h1Top >= Math.round(model.narrow.viewportHeight * 0.42)) {
    const share = Math.round((model.narrow.h1Top / model.narrow.viewportHeight) * 100);
    add('hero-dead-top', `At ${model.narrow.width}px the page heading sits ${model.narrow.h1Top}px down (${share}% of the screen), leaving empty space above it. Let the hero fit its content on narrow viewports instead of aligning copy to the bottom of 100svh.`);
  }
  const foldCutAt = [
    hero?.foldCutControl ? `${model.width ?? 1440}px` : null,
    model.laptop?.foldCutControl ? `${model.laptop.width}x${model.laptop.viewportHeight}` : null,
    model.narrow?.foldCutControl ? `${model.narrow.width}x${model.narrow.viewportHeight}` : null,
  ].filter(Boolean);
  if (foldCutAt.length) add('hero-fold-cut', `A button, link, stat item, or first content row lands across the bottom edge of the first screen (${foldCutAt.join(', ')}). Adjust opening height or spacing so the item sits cleanly above or below the fold.`, { at: foldCutAt });
  if ((hero?.heavyScrim ?? 0) >= 72) add('hero-scrim-heavy', `A dark overlay scrim reaches ${hero.heavyScrim}% opacity over the hero artwork, muting the image or gradient behind it. Lower scrim opacity below 65% or place copy inside a dedicated calm zone (design:craft layout).`, { opacity: hero.heavyScrim });
  if (hero?.leadingCaptionDot) add('caption-leading-dot', 'A wrapped caption line starts with a stranded middle dot or bullet. Join the separator with a non-breaking space or break into two clean lines.');
  if (hero?.openingStripGap) add('hero-opening-strip', `A ${hero.openingStripGap}px strip of contrasting surface peeks below the opening at the bottom of the first screen. Size header and hero together with a minimum height so the opening settles cleanly.`, { gap: hero.openingStripGap });
  if (hero?.nextHeadingFold) add('hero-next-heading', 'The next section heading lands across the bottom fold of the first screen. Give the opening room to settle, or show enough of the next section so the title reads clearly.');
  if ((hero?.svgLabels ?? 0) >= 6) add('hero-art-labels', `${hero.svgLabels} text labels compete inside the opening SVG illustration. Keep only essential marks on the first screen and move detailed annotations beside the explanation.`, { count: hero.svgLabels });
  return findings;
}

/** Hard floor findings only (`soft-photo` and `LEGIBILITY_FLOOR`), independent of stylistic hints. */
export function assessFloor(model) {
  return assessComposition(model, { editorialHints: false }).filter((finding) => FLOOR.includes(finding.code));
}

/** Opt-in layout-policing editorial hints only (`EDITORIAL_HINTS`). */
export function assessStylistic(model) {
  return assessComposition(model, { editorialHints: true }).filter((finding) => EDITORIAL_HINTS.includes(finding.code));
}

export const LEGIBILITY_EXAMPLE = {
  cut: (p) => `"${p.text}" (${Math.round(p.lost * 100)}% cut off)`,
  squeezed: (p) => `"${p.text}" (${p.lines} lines of ${p.perLine} characters)`,
  tiny: (p) => `"${p.text}" (${p.size}px)`,
  unreadable: (p) => p.reason === 'pocket' ? `"${p.text}" (pocket ${p.worstCellMed}:1)` : p.reason === 'last-line' ? `"${p.text}" (last line ${p.lastLineP20}:1, busy ground)` : `"${p.text}"`,
  covered: (p) => `"${p.text}" (${p.hidden === 1 ? 'all of it' : p.letters ? `${p.letters} ${p.letters === 1 ? 'letter' : 'letters'} inside the line` : `${Math.round(p.hidden * 100)}% of the line`})`,
  edge: (p) => `"${p.text}" (${p.edge} edge)`,
  placeholder: (p) => `"${p.text}"`,
  stranded: (p) => `"${p.text}" (${p.mark})`,
};
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
export const LEGIBILITY = [
  ['text-cut', 'cut', (count, where) => `${plural(count, 'line of text is', 'lines of text are')} cut off by a frame or the edge of the screen: ${where}. Make the words fit: a smaller size, fewer words, a wider frame, or let the line wrap.`],
  ['text-squeezed', 'squeezed', (count, where) => `${plural(count, 'run of text stands', 'runs of text stand')} in a column a few letters wide: ${where}. Give the text the width: stack the objects one under another at this size instead of side by side, or set the label above its value.`],
  ['text-tiny', 'tiny', (count, where) => `${plural(count, 'line of text is', 'lines of text are')} painted under 9px: ${where}. Set no text under 11px. Where a drawing is scaled down for this width its labels shrink with it: set the labels in HTML over the drawing, make the drawing larger, or show fewer labels.`],
  ['text-unreadable', 'unreadable', (count, where) => `${plural(count, 'line of text cannot', 'lines of text cannot')} be told from the picture behind: ${where}. Put a ground under the words (a plate, a band, a darkened part of the picture), move them to a calm part of the picture, or change their colour.`],
  ['text-covered', 'covered', (count, where) => `${plural(count, 'line of text is', 'lines of text are')} hidden behind something laid over them: ${where}. Move what covers the words or move the words: a caption goes under its own photograph and clear of the one laid over it; an object set over a block overlaps its picture, not its text; a drawn part (a stem, a needle, a rule) passes beside a label, never through it.`],
  ['text-against-edge', 'edge', (count, where) => `${plural(count, 'line of text stands', 'lines of text stand')} against the edge of the ground they are on: ${where}. Give the ground an inner margin (padding of 16px or more on a phone, more on a wide screen), or move the words in from the edge; a heading at the top of a new ground needs room above it.`],
  ['placeholder-text', 'placeholder', (count, where) => `${plural(count, 'line stands', 'lines stand')} in for a fact nobody has given: ${where}. Leave the element out (the row, the tag, the link) and list the missing fact in the notes; when it is the page's main action, build it with the example the brief gives.`],
  // Advisory: the words can be read. It is not in SOURCED_FLOOR.
  ['text-stranded', 'stranded', (count, where) => `${plural(count, 'mark stands', 'marks stand')} on a line without the word it belongs to: ${where}. The space before ? ! : ; % and inside « » is an ordinary one, so the line breaks there. Make it a non-breaking space (U+00A0, or the narrow U+202F) in the copy; for text an editor types, replace it where the text is rendered.`],
];

/**
 * In the page: every painted line of text as a box in page coordinates, with how solid it is painted.
 * A line is one line of a text node (or one SVG text element), trimmed to about where its letters are,
 * cut to the frames that clip it. Text in a fixed layer (a header that rides over the page) is left out;
 * text in a turned object is marked `turned` (its boxes are wider and taller than its letters).
 * `viewportOnly` keeps the lines on screen, for a look at one scroll position, and leaves out a sticky bar.

 * Pairs of text lines that lie over one another: both painted solid (alpha 0.6 or more; a ghost word
 * behind a heading is not), from different elements neither of which is inside the other, sharing at
 * least 8px of width and 40% of the lower line's letter height. One pair per two elements.
 */
export function collidingText(boxes = [], { minAlpha = 0.6 } = {}) {
  const solid = boxes.filter((b) => b.alpha >= minAlpha && !b.turned).sort((a, b) => a.y - b.y);
  const pairs = [];
  const seen = new Set();
  for (let i = 0; i < solid.length; i++) {
    const a = solid[i];
    for (let j = i + 1; j < solid.length; j++) {
      const b = solid[j];
      if (b.y >= a.y + a.h) break;
      // The same words printed twice in one place are one line with a second impression (an offset shadow, an outline).
      if (a.el === b.el || a.text === b.text || a.inside?.includes(b.el) || b.inside?.includes(a.el)) continue;
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (w < 8 || h < Math.min(a.h, b.h) * 0.4) continue;
      const key = a.el < b.el ? `${a.el}:${b.el}` : `${b.el}:${a.el}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ over: a.text, under: b.text, y: Math.max(a.y, b.y) });
    }
  }
  return pairs;
}

export const solidLines = (boxes, minAlpha) => boxes.filter((b) => b.alpha >= minAlpha && b.upright !== false);
export const oncePerNode = (boxes) => { const seen = new Set(); return boxes.filter((b) => b.node === undefined || (!seen.has(b.node) && seen.add(b.node))); };

/**
 * Lines of text that a frame or the edge of the screen cuts off: solid, up to 72px (a word set larger may
 * bleed off the page on purpose), losing a tenth of their width and 6px or more while part of them shows.
 */
export function cutText(boxes = [], { minAlpha = 0.6, maxSize = 72 } = {}) {
  return oncePerNode(solidLines(boxes, minAlpha).filter((b) => b.size <= maxSize && b.lost >= 0.1 && b.lost < 0.9 && (b.w * b.lost) / (1 - b.lost) >= 6))
    .map((b) => ({ text: b.text, lost: b.lost, y: b.y }));
}

/**
 * Text squeezed into a column a few letters wide: one run of text, up to 32px, that wraps onto three lines
 * or more with under eight characters a line. Lines broken on purpose are separate runs and do not count.
 */
export function squeezedText(boxes = [], { minAlpha = 0.6, maxSize = 32 } = {}) {
  const runs = new Map();
  for (const b of solidLines(boxes, minAlpha)) {
    if (b.size > maxSize) continue;
    const run = runs.get(b.node) ?? { text: b.text, chars: b.chars, y: b.y, tops: new Set() };
    run.tops.add(b.y);
    runs.set(b.node, run);
  }
  return [...runs.values()].filter((run) => run.tops.size >= 3 && run.chars / run.tops.size < 8)
    .map((run) => ({ text: run.text, lines: run.tops.size, perLine: Math.round(10 * run.chars / run.tops.size) / 10, y: run.y }));
}

/** Text painted under 9px: three letters or more, solid. A drawing scaled down for a phone takes its labels with it. */
export function tinyText(boxes = [], { minAlpha = 0.6, minSize = 9 } = {}) {
  return oncePerNode(solidLines(boxes, minAlpha).filter((b) => b.size > 0 && Math.round(b.size) < minSize && b.chars >= 3))
    .map((b) => ({ text: b.text, size: b.size, y: b.y }));
}

/**
 * Lines that may stand against the side of the ground they are on (a panel, a band, a card, the screen):
 * the words begin or end within 4px of it. Up to 72px: a word set larger may run to the edge on purpose.
 * These are candidates from the page's boxes; `edgesShown` keeps the ones whose edge shows in the picture.
 */
export function edgeText(boxes = [], { minAlpha = 0.6, maxSize = 72 } = {}) {
  return oncePerNode(solidLines(boxes, minAlpha).filter((b) => b.edge && b.size <= maxSize && b.chars >= 3 && !b.lost))
    .map((b) => ({ text: b.text, edge: b.edge, x: b.x, y: b.y, w: b.w, h: b.h }));
}

/**
 * In a blank page: which of the candidate lines have an edge that shows. `src` is the page photographed
 * with its text unpainted. An edge shows when the column of the picture just outside the line and the
 * column just inside it differ in colour (a wrapper in the colour of its surroundings has no edge to
 * stand against), or when the line starts or ends at the side of the screen.


/** Lines that cannot be told from the picture behind them: `grounds` is what groundsBehind returned for `lines`. */
export function unreadableText(lines = [], grounds = [], { minLow = 0.3, minSpread = 8, worstFactor = 0.85, maxLumaStd = 0.12 } = {}) {
  const failed = lines.map((line, i) => ({ line, ground: grounds[i] })).map(({ line, ground }) => {
    if (!ground || ground.spread < minSpread || (ground.painted !== undefined && ground.painted < 0.02)) return null;
    if (ground.low >= minLow) return { node: line.node, hit: { text: line.text, low: ground.low, y: line.y } };
    if (ground.worstCellMed !== undefined && ground.worstCellMed < line.need * worstFactor) {
      return { node: line.node, hit: { text: line.text, low: ground.low, y: line.y, reason: 'pocket', worstCellMed: ground.worstCellMed, ...(ground.worstP15 !== undefined ? { worstP15: ground.worstP15 } : {}) } };
    }
    if (line.h >= 28 && ground.lastLineP20 !== undefined && ground.bgStd !== undefined && ground.bgStd >= maxLumaStd && ground.lastLineP20 < line.need * worstFactor) {
      return { node: line.node, hit: { text: line.text, low: ground.low, y: line.y, reason: 'last-line', lastLineP20: ground.lastLineP20, bgStd: ground.bgStd } };
    }
    return null;
  }).filter(Boolean);
  return oncePerNode(failed).map(({ hit }) => hit);
}

/**
 * Lines that may be hidden behind something: `grounds` is what groundsBehind returned for `lines`.
 * Either the letters change nothing at one end of the line (a sixteenth of it or more, and 10px or more)
 * while they show elsewhere, or they change nothing at all, or a few letters inside the line are gone
 * (`struck`, of the line's `letters`) while the rest show. Each comes with the point to look at;
 * `coveringShown` keeps the ones where something else than the line's own element lies on top there.
 */
export function hasZSandwichWordBisection(line, ground, { minFragmentLetters = 4 } = {}) {
  if (!line?.zSandwich || line.zSandwichRevealed) return null;
  const struckList = ground?.struck ?? [];
  const letters = Array.isArray(line.letters) ? line.letters : [];
  if (!struckList.length || letters.length < 2) return null;

  let spans = Array.isArray(line.wordSpans) && line.wordSpans.length > 0 ? line.wordSpans : null;
  if (!spans) {
    const widths = letters.map(([, w]) => Number(w || 0)).filter((w) => w > 0).sort((a, b) => a - b);
    const medW = widths[Math.floor(widths.length / 2)] || 12;
    const gapThreshold = Math.max(4, medW * 0.45);
    spans = [];
    let wStart = 0;
    for (let i = 1; i < letters.length; i += 1) {
      const prevEnd = Number(letters[i - 1][0] || 0) + Number(letters[i - 1][1] || 0);
      const nextStart = Number(letters[i][0] || 0);
      if (nextStart - prevEnd > gapThreshold) {
        spans.push([wStart, i - 1]);
        wStart = i;
      }
    }
    spans.push([wStart, letters.length - 1]);
  }

  const struckSet = new Set(struckList);
  for (const [startIdx, endIdx] of spans) {
    if (startIdx < 0 || endIdx < startIdx || endIdx >= letters.length) continue;
    const wordLen = endIdx - startIdx + 1;
    if (wordLen < 2) continue;
    let struckCount = 0;
    let firstStruck = -1;
    let curRun = 0;
    const visibleRuns = [];
    for (let k = startIdx; k <= endIdx; k += 1) {
      if (struckSet.has(k)) {
        struckCount += 1;
        if (firstStruck === -1) firstStruck = k;
        if (curRun > 0) {
          visibleRuns.push(curRun);
          curRun = 0;
        }
      } else {
        curRun += 1;
      }
    }
    if (curRun > 0) visibleRuns.push(curRun);
    if (struckCount <= 0 || struckCount >= wordLen) continue;
    if (visibleRuns.some((len) => len > 0 && len < minFragmentLetters)) {
      const [at, wide] = letters[firstStruck] ?? [line.x + line.w / 2, 0];
      return {
        ...(line.node !== undefined ? { node: line.node } : {}),
        text: line.text,
        hidden: Math.max(0.01, Math.round((100 * struckSet.size) / letters.length) / 100),
        letters: struckSet.size,
        x: Math.round(at + wide / 2),
        y: Math.round(line.y + line.h / 2),
        zSandwichBisected: true,
      };
    }
  }
  return null;
}

export function coveredText(lines = [], grounds = [], { minShare = 1 / 16, minWidth = 10, minPainted = 0.03, maxStruck = 0.4 } = {}) {
  return lines.map((line, i) => ({ line, ground: grounds[i] })).filter(({ ground }) => ground && ground.hidden !== undefined)
    .map(({ line, ground }) => {
      const whole = ground.painted < 0.01;
      // Intentional 3-plane Z-axis depth sandwich ([data-z-sandwich]) on monumental display headings (>= 72px)
      // may tuck behind a foreground cutout when visible ink paints (>= 4% of box), at least 35% of the span
      // stays uncovered, and no word is bisected into < 4-letter fragments without counter-gliding reveal.
      if (
        line.zSandwich &&
        (line.size ?? 0) >= 72 &&
        !whole &&
        (ground.painted ?? 0) >= Math.max(0.04, minPainted) &&
        (ground.hidden ?? 0) <= 0.65
      ) {
        const bisected = hasZSandwichWordBisection(line, ground);
        if (bisected) return bisected;
        return null;
      }
      const width = Math.round(ground.hidden * line.w);
      if (!whole && (ground.painted < minPainted || ground.hidden < minShare || width < minWidth)) {
        // No end of the line is hidden: is a letter inside it? A few letters gone while most of the line shows.
        const [struck, count] = [ground.struck ?? [], line.letters?.length ?? 0];
        if (ground.painted < minPainted || !struck.length || count < 4 || struck.length > maxStruck * count) return null;
        const [at, wide] = line.letters[struck[0]];
        return { ...(line.node !== undefined ? { node: line.node } : {}), text: line.text, hidden: Math.max(0.01, Math.round(100 * struck.length / count) / 100), letters: struck.length, x: Math.round(at + wide / 2), y: Math.round(line.y + line.h / 2) };
      }
      const x = whole ? line.x + line.w / 2 : ground.side === 'left' ? line.x + width / 2 : line.x + line.w - width / 2;
      return { ...(line.node !== undefined ? { node: line.node } : {}), text: line.text, hidden: whole ? 1 : Math.round(100 * ground.hidden) / 100, x: Math.round(x), y: Math.round(line.y + line.h / 2) };
    }).filter(Boolean);
}

export const ZOOMED = 1.1;

/**
 * Pictures soft-photo measures: those at least 40% of the screen wide, and smaller ones (from 120px)
 * that a transform shows at least ZOOMED times their laid-out width (`zoom` on those). `width` is the screen's.
 */
export function photoCandidates(pictures, width) {
  return pictures.flatMap((p) => {
    const zoom = p.laid > 0 && p.shown >= p.laid * ZOOMED ? Math.round((p.shown / p.laid) * 100) / 100 : 0;
    if (p.shown < width * 0.4 && !(zoom && p.shown >= 120)) return [];
    return [zoom ? { ...p, zoom } : p];
  });
}

/** Photographs shown at more than their pixels: `natural` is the file's own width, `dpr` the device pixel ratio. */
export function softPhotos(images, dpr = 1) {
  return images
    .filter((p) => p.natural > 0 && p.natural < p.shown * dpr * 0.9)
    .map((p) => ({ shown: p.shown, natural: p.natural, src: p.url.split('?')[0].split('/').pop(), ...(p.zoom ? { zoom: p.zoom } : {}) }));
}

/**
 * An impression site (Motion Tier: impression in the record) carries three things a visitor feels on
 * every visit: a smoothed scroll, page changes that move, and at least one pinned scene. `routes` are
 * the facts measured per audited route with motion allowed. Null when the tier is not impression or
 * nothing is missing.
 */
// Through a scene that tells something, the screen changes: three trial scenes measured 0.2% (one clock hand
// turning beside three lines of text), 35% (photographs changing in a band) and 58% (five full-screen photographs).
export const SCENE_CHANGE = 0.25;
// Screens of scrolling left, after the scene's last step is in place, before its stage scrolls away. A scene
// that finishes at the end of its pinned range is gone the moment it is complete.
export const SCENE_HOLD = 0.6;
