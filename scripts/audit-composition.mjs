#!/usr/bin/env node
// Composition audit: does a rendered page read as a template, and is the recorded world built?
//
//   npm run audit:composition -- --base http://127.0.0.1:4321 --routes /,/about
//   npm run audit:composition -- --base https://preview.example.workers.dev --routes / --json --out ../evidence/composition.json
//
// Sites built from shared primitives pass every functional check and still look alike: a kicker
// label above every heading, the heading on the left and a lead on the right, a grid of equal
// cards, a band of another colour, the same again, a centred closing call to action. Found across
// a fleet of six sites that were accessible, fast and forgettable. For each route (at 1440px, and
// the narrowest width for the first-screen checks) this reads the page's top-level sections and
// reports:
// - kicker-openings: three or more sections open with a small label above the heading that only names
//   the section (a label that carries a fact, a date, an hour, a price, a count, is earned and not counted);
// - split-openings: three or more sections open with the heading on one side and a lead beside it;
// - card-grids: two or more sections are grids of three or more equal boxed items;
// - repeated-run: four or more sections in a row are built the same way whatever their grounds, or four
//   or more neighbouring tall items inside one section are laid out the same way (picture size and
//   placement, ground; a mirror image counts as the same): a register of twelve works as twelve blocks;
// - repeated-neighbours: two adjacent sections share the same opening, content kind and ground,
//   when that repeat is structural (cards, media, or a kicker or split opening);
// - no-full-width-media: photographs cover at least a tenth of the page but none spans the viewport;
// - closing-band: the page ends on a centred heading and button on a ground of its own;
// - even-rhythm: five or more sections, every gap between one's content and the next's within 16px (or a tenth):
//   one even beat, which Baseline's single section step produced on every page until data-pause and
//   data-join="tight" gave it a pause and a run-on;
// - arrow-links: four or more links and buttons in main end on an arrow (a → or › glyph, or an .icon-nudge);
//   world-building names "an arrow on every link" as chrome of a generated page, and Baseline's own utilities
//   used to pair every button with one. ↗ on a link that leaves the site is not counted;
// - split-hero: the page opens with its heading beside a photograph narrower than 60% of the screen;
// - hero-copy, hero-actions, hero-strip: the opening (the first section when it holds the page heading, is
//   at most 1.6 screens tall and is followed by others) holds more than its budget: over 25 words of copy
//   under the heading beside a button, two filled buttons or three buttons in all, or a row of three to
//   five figures with labels that holds no hour, price or date. These three limits are working ones: they
//   were not measured on the ranked pages the label and accent findings were set on;
// - uniform-gallery: six or more pictures in equal frames in one grid, none larger than the rest;
// - no-signature: nothing on the page is larger or different in kind (no stage, fitted line or
//   index with previews, and no heading markedly larger than the page's other headings, such as
//   an opening line at least twice their size);
// - first-screen-heading (narrowest width): the page's h1 is not on the first screen;
// - bare-page (advisory): the page is made only of type, photographs and rules. Three or more of four things
//   from a made world are missing: a surface (a textured or patterned ground, an edge), drawn objects
//   (three or more SVG or canvas drawings at least 32px), depth (a rotated or masked object) and motion
//   (an animation running after a scroll). Advisory for briefs aiming at a layered visual world; expected
//   on deliberately stark, utilitarian, or purely typographic sites. The number of type voices is not
//   counted: designer-made pages use two as often as three.
// - kicker-openings and accent-word are floor findings for a direction made with sources (a record
//   with a World › Sources line) and advisories elsewhere: on the same 95 pages no designer-made
//   page had a small label above three section headings or one italic word in its headline, every one
//   of the best-ranked generated pages had the first and a third had the second. Both are counted only
//   when unearned: a label that carries a fact is kept, and an accented phrase is kept once, in the page
//   heading, or as the way every heading is set (accent-word reports it in some headings and not others).
//   A label counts in capitals or tracked small type, and also as a line of a few words under half the
//   heading's size in lower case or a handwritten face (found on a trial site: five chalk labels above
//   five headings passed the first rule). The wider rule gives the same shares on the 95 pages.
// - text-collision (floor on every site): one line of text lies over another, at the wide width,
//   at the narrow width or at three depths of the first pinned scene. Lines are read from the page's
//   text nodes, trimmed to their letters and cut to the frames that clip them; faint text (under 0.6),
//   text in a fixed layer, in a turned object, on a path, or printed twice in one place is left out.
//   Found on trial sites: a dial's caption printed across its number, a scene's two steps on screen at
//   once. On 43 earlier trial sites it reports five places.
// - text-cut, text-squeezed, text-tiny, text-unreadable (floor on every site), at the wide and the
//   narrow width: a line cut off by a frame or the edge of the screen (a tenth of its width or more; not a
//   strip made to move, an ellipsis, or a word over 72px); one run of text wrapped onto three lines or
//   more of under eight characters; text painted under 9px; a line that would stand out from the picture
//   behind it by less than 2 to 1 (large type) or 3 to 1 over 30% of its box, read from screenshots taken
//   with the text unpainted, with and without its shadows. Found on scored trial sites: date cards a few
//   letters wide on a phone, a ticket wider than the phone, a plan's labels at 5px, a caption in white
//   script over white flowers. Scored by eye, craft was the lowest of six questions in every round.
// - text-covered (floor on every site): a line whose letters change nothing in the picture at one end
//   (or anywhere) while something else than its own element lies on top there. Two of four trial sites of one
//   round shipped a caption running under the photograph laid over its neighbour, on the phone only.
//   It also reads each letter of a line: one that changes nothing while its neighbours show is behind a
//   drawn part. One trial site of the next round struck each of five labels through with a valve's stem.
// - text-against-edge (floor on every site): a line of up to 72px that begins or ends within 4px of
//   the side of the ground it stands on (a block in another colour than what it stands on, or with a border
//   on that side) or of the screen, where the picture shows the ground changing colour beside the line.
//   Found on scored trial sites: a heading flush with the side of the phone, a closing block without
//   padding, a date against the side of its row. Eight scored sites give twenty places.
// - placeholder-text (floor on every site): "à confirmer", a "bientôt" tag on its own, digits
//   followed by a row of dashes. One trial site printed its call plate as "079 __ __ __".
// - text-stranded (advisory), at the wide and the narrow width: a ? ! : ; % or » on the line below the word
//   before it, or a « on the line above its word. French sets a space there, and an ordinary space lets the
//   line break at it. Not taken from a trial: no Baseline site or trial was measured for it before it was added.
// - soft-photo (floor on every site): a photograph at least 40% of the screen wide, or a smaller picture a transform enlarges
//   (its srcset file was chosen for the width before the transform), is shown wider than its pixels (a phone
//   photograph stretched across a desktop). Owners' photographs are often 600 to 1,500px wide; a
//   trial home page opened on one at 1,440px and every reviewer named it as the design's ceiling;
// - world-motion (advisory, once per run): an animation the Art Direction Record names in World › Motion
//   (its @keyframes name) never ran on the audited routes while scrolling. Read from AGENTS.md in the
//   working directory, or --record <file>.
// - header-world (advisory, once per run): the record says Header: world, and on no audited route does the header carry a
//   surface, a drawn object of 32px or more outside the logo link, depth (turned or masked) or a fact (a time, an
//   hour, a date range): it is still the starter's bar.
// - layout-grid (advisory, once per run): the record says Layout Grid: columns, and no audited route places a piece
//   on a page grid (eight or more column tracks, at least half the screen wide, a child starting after the
//   first track, children of unequal widths).
// - with --references <references.md>: each selected reference's live page is measured the same way
//   (at the wide width, consent declined) and every route is printed beside the references' median on
//   drawn objects, running animations, rotated or masked objects, surfaces, colours, type sizes and
//   elements, and the studio level (STUDIO_LEVEL), with an arrow where the page has under half of the
//   higher. Advisory: the Stage 5 comparison reads it.
// It also prints the measurements behind them: largest h1 and h2, body size, image cover and
// full-width media count. soft-photo and the legibility findings (LEGIBILITY_FLOOR) are the floor on every site:
// broken text legibility or stretched photography fails the run (exits 1). Stylistic and structural findings
// (including bare-page, world-motion, impression-motion, layout-grid, header-world, and layout/rhythm prompts) are
// advisory prompts (failing only with --strict), except kicker-openings and accent-word when a record cites World › Sources.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DECLINE, isBotWall, msysToNative, reachableBase, restoreGitBashRoute } from './capture-routes.mjs';
import { headerKind, layoutGrid, motionTier, worldMotionNames, worldSources } from './check-art-direction.mjs';

/** Text legibility failures that always fail the audit regardless of art direction. */
export const LEGIBILITY_FLOOR = Object.freeze(['text-collision', 'text-cut', 'text-squeezed', 'text-tiny', 'text-unreadable', 'text-covered', 'text-against-edge', 'placeholder-text']);
/** Findings that fail the run on every site: stretched photography and text legibility failures. */
export const FLOOR = Object.freeze(['soft-photo', ...LEGIBILITY_FLOOR]);
/** Stylistic template-tell findings enforced on records that cite World › Sources; advisories elsewhere. */
/** Style signals that stay advisory even when World › Sources is recorded: the brief and Art Direction Record decide them. */
export const SOURCED_FLOOR = Object.freeze([]);
export const floorCodes = () => [...FLOOR];
/**
 * Five or more sections whose gaps all lie within the larger of 16px and a tenth of the middle gap: an even beat.
 * A page with a pause (data-pause gives three steps) or a tight join (half a step) breaks it.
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

export function parseArgs(argv) {
  const out = { routes: [], widths: [1440, 390], laptop: true, json: false, strict: false, out: null, base: null, record: null };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = () => { const v = argv[++i]; if (v === undefined || v.startsWith('--')) throw Error('Missing value for ' + flag); return v; };
    if (flag === '--base') out.base = value().replace(/\/+$/, '');
    else if (flag === '--routes') out.routes = value().split(',').map((r) => restoreGitBashRoute(r.trim())).filter(Boolean);
    else if (flag === '--widths') out.widths = value().split(',').map(Number);
    else if (flag === '--no-laptop') out.laptop = false;
    else if (flag === '--json') out.json = true;
    else if (flag === '--strict') out.strict = true;
    else if (flag === '--out') out.out = msysToNative(value());
    else if (flag === '--record') out.record = msysToNative(value());
    else if (flag === '--references') out.references = msysToNative(value());
    else if (flag === '--refresh-references') out.refreshReferences = true;
    else if (flag === '--help' || flag === '-h') out.help = true;
    else throw Error('Unknown flag ' + flag);
  }
  if (out.help) return out;
  if (!out.base || !/^https?:\/\//.test(out.base)) throw Error('--base must be an http(s) origin');
  if (!out.routes.length) throw Error('--routes needs a comma-separated list such as /,/about');
  for (const route of out.routes) if (!route.startsWith('/')) throw Error(`Route "${route}" must start with "/" (in Git Bash set MSYS_NO_PATHCONV=1 if it was rewritten to a Windows path)`);
  if (out.widths.some((w) => !Number.isInteger(w) || w < 280 || w > 3840)) throw Error('--widths must be integers between 280 and 3840');
  return out;
}

/** Signature of a section for neighbour comparison: how it opens, what it holds, what it stands on. */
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

export function assessComposition(model) {
  const findings = [];
  const sections = model.sections ?? [];
  const add = (code, message, detail = {}) => findings.push({ code, message, ...detail });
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
  return findings;
}

const LEGIBILITY_EXAMPLE = {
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
const LEGIBILITY = [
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
 */
export function textBoxes({ viewportOnly = false, letters = false } = {}) {
  const alphaOf = (color) => {
    const slash = /\/\s*([\d.]+%?)\s*\)/.exec(color);
    if (slash) return slash[1].endsWith('%') ? parseFloat(slash[1]) / 100 : parseFloat(slash[1]);
    const legacy = /^rgba\((?:[^,]+,){3}\s*([\d.]+)\s*\)/.exec(color);
    return legacy ? parseFloat(legacy[1]) : 1;
  };
  const cut = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  const open = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
  const known = new Map();
  // What an element inherits from its frames: opacity, the clipping box, a fixed layer, an unknown clip.
  const frame = (el) => {
    if (!el || el.nodeType !== 1) return { opacity: 1, clip: open, fixed: false, bar: false, turned: false, unknown: false, scale: 1, strip: false, trimmed: false, blend: false, ground: null, tint: null };
    if (known.has(el)) return known.get(el);
    const up = frame(el.parentElement);
    const s = getComputedStyle(el);
    let clip = up.clip;
    let unknown = up.unknown;
    if (s.overflowX !== 'visible' || s.overflowY !== 'visible') clip = cut(clip, el.getBoundingClientRect());
    // Letters mixed into what is behind them (mix-blend-mode) are not painted in their own colour: no colour to hold against the ground.
    // A strip made to move sideways (a scroller, a slider, a ticker) cuts its text on purpose; so does an ellipsis.
    const strip = up.strip || s.overflowX === 'auto' || s.overflowX === 'scroll' || (s.overflowX !== 'visible' && el.scrollWidth > el.clientWidth * 1.5);
    const trimmed = up.trimmed || s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none');
    if (s.clipPath !== 'none') {
      const inset = /^inset\(([^)]*)\)/.exec(s.clipPath);
      const parts = inset ? inset[1].split(/\s+round\s+/)[0].trim().split(/\s+/) : null;
      if (parts && parts.every((p) => /^-?[\d.]+(px|%)$/.test(p))) {
        const r = el.getBoundingClientRect();
        const [t, rt = t, b = t, l = rt] = parts;
        const len = (v, size) => (v.endsWith('%') ? (parseFloat(v) / 100) * size : parseFloat(v));
        clip = cut(clip, { left: r.left + len(l, r.width), top: r.top + len(t, r.height), right: r.right - len(rt, r.width), bottom: r.bottom - len(b, r.height) });
      } else unknown = true;
    }
    // A sticky bar (a header that stays at the top) rides over the page once it is scrolled; a sticky stage is a scene.
    const bar = up.bar || (s.position === 'sticky' && el.getBoundingClientRect().height < innerHeight * 0.4);
    // A turned object (a stamp, a card set at an angle) has boxes wider and taller than its letters: its text is left out.
    const matrix = /^matrix(?:3d)?\(([^)]+)\)/.exec(s.transform)?.[1].split(',').map(Number);
    const angle = matrix ? Math.abs(Math.atan2(matrix[1], matrix[0]) * 180 / Math.PI) : 0;
    const turned = up.turned || angle > 0.5 || (s.rotate && s.rotate !== 'none' && parseFloat(s.rotate) !== 0);
    const scale = up.scale * (matrix ? Math.hypot(matrix[0], matrix[1]) : 1);
    // The ground the element's words stand on: the nearest block that paints a colour, a picture or a border of its own
    // and is large enough to be a ground (a tag or a highlighted word is not).
    const box = el.getBoundingClientRect();
    const coloured = alphaOf(s.backgroundColor) > 0.05;
    const tint = coloured ? s.backgroundColor : up.tint;
    // A wrapper in the colour of what it stands on shows no edge; a rule above a row is a line, not a ground.
    const paints = (coloured && s.backgroundColor !== up.tint) || s.backgroundImage !== 'none';
    const sides = { left: paints || (parseFloat(s.borderLeftWidth) > 0 && s.borderLeftStyle !== 'none' && alphaOf(s.borderLeftColor) > 0.05), right: paints || (parseFloat(s.borderRightWidth) > 0 && s.borderRightStyle !== 'none' && alphaOf(s.borderRightColor) > 0.05), top: paints };
    const large = !s.display.startsWith('inline') && box.width >= 240 && box.height >= 80;
    const ground = large && (sides.left || sides.right) ? { left: sides.left ? box.left : up.ground?.left ?? 0, top: sides.top ? box.top : up.ground?.top ?? -Infinity, right: sides.right ? box.right : up.ground?.right ?? innerWidth } : up.ground;
    const out = { opacity: up.opacity * parseFloat(s.opacity), clip, fixed: up.fixed || s.position === 'fixed', bar, turned, unknown, scale, strip, trimmed, ground, tint, blend: up.blend || (s.mixBlendMode && s.mixBlendMode !== 'normal') };
    known.set(el, out);
    return out;
  };
  // A colour in whatever notation the page uses (rgb, oklch, color-mix), as the three numbers it is painted with.
  const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const painted = new Map();
  const rgbOf = (color) => {
    if (!painted.has(color)) {
      let rgb = null;
      if (swatch) {
        swatch.clearRect(0, 0, 1, 1);
        swatch.fillStyle = '#000';
        swatch.fillStyle = color;
        swatch.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = swatch.getImageData(0, 0, 1, 1).data;
        // Read back unmultiplied; a colour painted fully see-through has no numbers to give.
        rgb = a ? [r, g, b] : null;
      }
      painted.set(color, rgb);
    }
    return painted.get(color);
  };
  const elements = [];
  const boxes = [];
  let nodes = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.replace(/\s+/g, ' ').trim();
    const el = node.parentElement;
    // Text set on a path (a round stamp) has a box as large as the whole path, with room inside for other words.
    if (!text || !el || el.closest('script, style, noscript, template, option, textPath')) continue;
    const s = getComputedStyle(el);
    // A closed <details> keeps its content laid out but unpainted (content-visibility), which checkVisibility knows.
    if (s.visibility !== 'visible' || el.checkVisibility?.({ visibilityProperty: true }) === false) continue;
    const f = frame(el);
    if (f.fixed || f.unknown || (viewportOnly && f.bar)) continue;
    const fill = s.fill && el.namespaceURI === 'http://www.w3.org/2000/svg' ? s.fill : s.color;
    const alpha = f.opacity * alphaOf(fill);
    let index = elements.indexOf(el);
    if (index === -1) index = elements.push(el) - 1;
    const svg = el.namespaceURI === 'http://www.w3.org/2000/svg';
    range.selectNodeContents(node);
    const rects = svg ? [el.getBoundingClientRect()] : [...range.getClientRects()];
    // The size the letters are painted at: a drawing scaled down takes its labels with it.
    const ctm = svg ? el.getScreenCTM?.() : null;
    const size = Math.round(parseFloat(s.fontSize) * (ctm ? Math.hypot(ctm.a, ctm.b) : f.scale) * 10) / 10;
    const upright = svg || s.writingMode === 'horizontal-tb';
    const id = nodes++;
    // Where each letter and digit of the node stands (asked for by the read of covered text): its box, a pixel in from each side.
    const marks = [];
    if (letters && !svg && upright && !f.turned && node.length <= 2000) {
      const one = document.createRange();
      for (let i = 0; i < node.length; i += 1) {
        if (!/[\p{L}\p{N}]/u.test(node.data[i])) continue;
        one.setStart(node, i);
        one.setEnd(node, i + 1);
        const m = one.getBoundingClientRect();
        if (m.width >= 3) marks.push(m);
      }
    }
    for (const r of rects) {
      // The letters sit in the middle of a line's box: leave out the space above capitals and below the baseline.
      const lettered = svg ? { left: r.left, top: r.top + r.height * 0.15, right: r.right, bottom: r.bottom - r.height * 0.15 } : { left: r.left, top: r.top + r.height * 0.2, right: r.right, bottom: r.bottom - r.height * 0.18 };
      const shown = cut(lettered, f.clip);
      const w = shown.right - shown.left;
      const h = shown.bottom - shown.top;
      if (w < 4 || h < 4) continue;
      if (viewportOnly && (shown.bottom < 0 || shown.top > innerHeight || shown.right < 0 || shown.left > innerWidth)) continue;
      // How much of the line's width a frame or the edge of the screen cuts away (not a strip made to move, not an ellipsis).
      const seen = Math.min(shown.right, innerWidth) - Math.max(shown.left, 0);
      const lost = f.strip || f.trimmed || f.turned || !upright || r.width < 1 ? 0 : Math.round(100 * Math.max(0, 1 - seen / r.width)) / 100;
      // Which edge of its ground the line stands against, if any: the words begin or end at the edge, or sit on its top.
      const g = f.ground ?? { left: 0, top: -Infinity, right: innerWidth };
      const near = (gap, room) => gap > -2 && gap < room;
      const edge = f.turned || !upright || f.strip ? null : near(r.left - g.left, 4) ? 'left' : near(g.right - r.right, 4) ? 'right' : null;
      const onLine = marks.filter((m) => m.top + m.height / 2 >= r.top && m.top + m.height / 2 <= r.bottom && m.left >= shown.left && m.right <= shown.right)
        .map((m) => [Math.ceil(m.left + scrollX), Math.floor(m.right + scrollX) - Math.ceil(m.left + scrollX)]).filter(([, width]) => width >= 2);
      boxes.push({ el: index, node: id, chars: text.length, edge, text: text.slice(0, 40), x: Math.round(shown.left + scrollX), y: Math.round(shown.top + scrollY), w: Math.round(w), h: Math.round(h), alpha: Math.round(alpha * 100) / 100, size, lost, upright, turned: f.turned, rgb: f.blend ? null : rgbOf(fill), ...(letters ? { letters: onLine } : {}) });
    }
  }
  // Which lines belong to an element inside another element that also has lines (a link in a paragraph).
  const inside = elements.map((el) => elements.map((other, i) => (other !== el && other.contains(el) ? i : -1)).filter((i) => i >= 0));
  return boxes.map((box) => ({ ...box, inside: inside[box.el] }));
}

/**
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

const solidLines = (boxes, minAlpha) => boxes.filter((b) => b.alpha >= minAlpha && b.upright !== false);
const oncePerNode = (boxes) => { const seen = new Set(); return boxes.filter((b) => !seen.has(b.node) && seen.add(b.node)); };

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
 */
export async function edgesShown([src, lines]) {
  const img = await new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.src = src; });
  const context = new OffscreenCanvas(img.width, img.height).getContext('2d', { willReadFrequently: true });
  context.drawImage(img, 0, 0);
  const column = (x, y, h) => {
    const data = context.getImageData(x, y, 1, h).data;
    const mean = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += data[i + k];
    return mean.map((v) => v / (data.length / 4));
  };
  return lines.map((line) => {
    const outside = line.edge === 'left' ? line.x - 3 : line.x + line.w + 2;
    const inside = line.edge === 'left' ? line.x + 1 : line.x + line.w - 2;
    if (outside < 0 || outside >= img.width) return true;
    if (line.y < 0 || line.y + line.h > img.height || line.h < 2) return false;
    const [a, b] = [column(outside, line.y, line.h), column(inside, line.y, line.h)];
    return Math.max(...a.map((v, k) => Math.abs(v - b[k]))) > 24;
  });
}

const PLACEHOLDER = [
  /(?:^|[^\p{L}])à (?:confirmer|compléter|définir|préciser|mettre)(?![\p{L}])/iu,
  /\b(?:to be confirmed|to be announced|tbc|tbd|todo|lorem ipsum)\b/i,
  /^\W*(?:bientôt|prochainement|coming soon)\W*$/i,
  /\d[\s.]*(?:[_–—-]\s?){3,}/,
];

/**
 * Words that stand in for a fact nobody has given: "à confirmer", a "bientôt" tag on its own, digits
 * followed by a row of dashes where the rest of a number goes.
 */
export function placeholderText(boxes = [], { minAlpha = 0.6 } = {}) {
  return oncePerNode(solidLines(boxes, minAlpha).filter((b) => PLACEHOLDER.some((pattern) => pattern.test(b.text))))
    .map((b) => ({ text: b.text, y: b.y }));
}

/**
 * In the page: marks left on a line without the word they belong to. French sets a space before ? ! : ; %
 * and inside « »; when that space is an ordinary one the browser may break the line there, and the mark opens
 * the next line alone (or « ends a line with its word below). A mark counts when it stands on a lower line
 * than the character before the space; a non-breaking space never gives one. Read inside one text node, so a
 * mark in a node of its own (after an emphasised word) is not seen. Code, preformatted text and drawings are left out.
 */
export function strandedMarks({ limit = 40 } = {}) {
  const found = [];
  const range = document.createRange();
  const boxAt = (node, start, end) => { range.setStart(node, start); range.setEnd(node, end); return [...range.getClientRects()].find((r) => r.width > 0 && r.height > 0) ?? null; };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node && found.length < limit; node = walker.nextNode()) {
    if (!/[ \t\n\r][?!:;»%]|«[ \t\n\r]/.test(node.data)) continue;
    const el = node.parentElement;
    if (!el || el.closest('script, style, noscript, template, option, textarea, pre, code, svg')) continue;
    if (getComputedStyle(el).visibility !== 'visible' || el.checkVisibility?.({ visibilityProperty: true }) === false) continue;
    for (const match of node.data.matchAll(/([^\s«])[ \t\n\r]+([?!:;»%])|(«)[ \t\n\r]+(\S)/gu)) {
      const before = match[1] ?? match[3];
      const after = match[2] ?? match[4];
      const end = match.index + match[0].length;
      const first = boxAt(node, match.index, match.index + before.length);
      const second = boxAt(node, end - after.length, end);
      if (!first || !second || second.top < first.bottom - 1) continue;
      const from = Math.max(0, node.data.lastIndexOf(' ', Math.max(0, match.index - 14)));
      found.push({ text: node.data.slice(from, Math.min(node.data.length, end + (match[3] ? 14 : 0))).replace(/\s+/g, ' ').trim(), mark: match[2] ?? '«', y: Math.round(second.top + scrollY) });
    }
  }
  return found;
}

/** The lines worth holding against what is behind them: solid, with a known colour, wide enough to sample. */
export function linesToSample(boxes = [], { minAlpha = 0.6, limit = 500 } = {}) {
  return oncePerNode(solidLines(boxes, minAlpha).filter((b) => b.rgb && !b.turned && b.chars >= 3 && b.w >= 20 && b.h >= 6)).slice(0, limit)
    .map((b) => ({ text: b.text, x: b.x, y: b.y, w: b.w, h: b.h, rgb: b.rgb, alpha: Math.min(1, b.alpha), need: b.size >= 24 ? 2 : 3, ...(b.letters && b.size < 72 ? { letters: b.letters } : {}) }));
}

/**
 * In a blank page: what lies behind each line in a screenshot of the page taken with its text unpainted.
 * `plain` is the same page photographed with its text painted. `low` is the share of the line's box where the letters would stand out by less than `need` to 1 (the
 * contrast ratio of WCAG, held to 2 for large type and 3 for small: well under its own limits, so only
 * text that cannot be told from its ground counts); `spread` says whether the ground is a picture
 * (a flat ground is the contrast check's business, in audit:ui); `painted` is the share of the box the
 * letters change, and a line that changes nothing is covered by something else and is not on show.
 */
export async function groundsBehind([src, lines, plain = null]) {
  const load = (from) => new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.src = from; });
  const draw = (image) => { const context = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true }); context.drawImage(image, 0, 0); return context; };
  const img = await load(src);
  const context = draw(img);
  // The same page with its text painted: where a line's box is the same in both, the line is not on show there (something covers it).
  const shown = plain ? draw(await load(plain)) : null;
  const linear = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const luminance = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return lines.map((line) => {
    if (line.x < 0 || line.y < 0 || line.x + line.w > img.width || line.y + line.h > img.height) return null;
    const data = context.getImageData(line.x, line.y, line.w, line.h).data;
    const lettered = shown ? shown.getImageData(line.x, line.y, line.w, line.h).data : null;
    const step = Math.max(1, Math.floor(Math.sqrt((line.w * line.h) / 1500)));
    const pct = (values, p) => {
      if (!values.length) return undefined;
      const sorted = [...values].sort((a, b) => a - b);
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * (p / 100))));
      return Math.round(sorted[idx] * 100) / 100;
    };
    const ratios = [];
    const botRatios = [];
    const botStart = Math.floor(line.h * 0.7);
    const cols = line.w >= 90 && line.h >= 24 ? 3 : line.w >= 60 && line.h >= 24 ? 2 : 0;
    const rows = line.w >= 90 && line.h >= 24 ? 2 : cols ? 1 : 0;
    const cells = cols ? Array.from({ length: cols * rows }, () => []) : [];
    let count = 0, low = 0, sum = 0, squares = 0, lumaSum = 0, lumaSq = 0, painted = 0;
    // The line in sixteen parts from left to right: how many samples each has, and how many the letters change.
    const parts = Array.from({ length: 16 }, () => [0, 0]);
    for (let y = 0; y < line.h; y += step) {
      for (let x = 0; x < line.w; x += step) {
        const i = (y * line.w + x) * 4;
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        // Letters painted partly see-through take some of the ground's colour.
        const ink = luminance(...line.rgb.map((v, k) => line.alpha * v + (1 - line.alpha) * [r, g, b][k]));
        const ground = luminance(r, g, b);
        const ratio = (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05);
        ratios.push(ratio);
        if (y >= botStart) botRatios.push(ratio);
        if (cols) {
          const cx = Math.min(cols - 1, Math.floor((cols * x) / line.w));
          const cy = Math.min(rows - 1, Math.floor((rows * y) / line.h));
          cells[cy * cols + cx].push(ratio);
        }
        if (ratio < line.need) low += 1;
        lumaSum += ground; lumaSq += ground * ground;
        const grey = 0.299 * r + 0.587 * g + 0.114 * b;
        sum += grey; squares += grey * grey; count += 1;
        const part = parts[Math.min(15, Math.floor(16 * x / line.w))];
        part[0] += 1;
        if (lettered && Math.max(Math.abs(lettered[i] - r), Math.abs(lettered[i + 1] - g), Math.abs(lettered[i + 2] - b)) > 24) { painted += 1; part[1] += 1; }
      }
    }
    const mean = sum / count;
    const lumaMean = lumaSum / count;
    const bgStd = Math.round(Math.sqrt(Math.max(0, lumaSq / count - lumaMean * lumaMean)) * 1000) / 1000;
    const worstP15 = pct(ratios, 15);
    const lastLineP20 = line.h >= 28 && botRatios.length >= 12 ? pct(botRatios, 20) : undefined;
    const cellMeds = cells.filter((c) => c.length >= 4).map((c) => pct(c, 50));
    const worstCellMed = cellMeds.length ? Math.min(...cellMeds) : undefined;
    // How far in from one end the letters change nothing: that end is behind something, or lost in what is behind it.
    const run = (list) => { const at = list.findIndex(([samples, changed]) => !samples || changed); return at === -1 ? list.length : at; };
    const [fromLeft, fromRight] = [run(parts), run([...parts].reverse())];
    const hidden = lettered ? { hidden: Math.max(fromLeft, fromRight) / 16, side: fromLeft >= fromRight ? 'left' : 'right' } : {};
    // Letter by letter, every pixel: which letters change nothing in their own box (a drawn part crossing the line hides one or two).
    if (lettered && line.letters) {
      const read = line.letters.map(([at, width]) => {
        const [from, to] = [Math.max(0, at - line.x), Math.min(line.w, at - line.x + width)];
        if (to - from < 2) return null;
        let changed = 0, most = 0;
        for (let y = 0; y < line.h; y += 1) {
          for (let x = from; x < to; x += 1) {
            const i = (y * line.w + x) * 4;
            const change = Math.max(Math.abs(lettered[i] - data[i]), Math.abs(lettered[i + 1] - data[i + 1]), Math.abs(lettered[i + 2] - data[i + 2]));
            most = Math.max(most, change);
            if (change > 24) changed += 1;
          }
        }
        return [changed / ((to - from) * line.h), most];
      });
      const middle = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
      const [share, depth] = [middle(read.filter(Boolean).map(([part]) => part)), middle(read.filter(Boolean).map(([, deepest]) => deepest))];
      // Gone: next to nothing changes in the letter's box, and nothing changes much. Half gone: two neighbours, each mostly unchanged.
      const gone = (letter) => letter && letter[0] < 0.1 && letter[1] < 0.5 * depth;
      const faint = (letter) => letter && share >= 0.5 && letter[0] < 0.3;
      hidden.struck = read.map((letter, index) => (gone(letter) || (faint(letter) && (faint(read[index - 1]) || faint(read[index + 1]))) ? index : -1)).filter((index) => index >= 0);
    }
    return {
      low: Math.round(100 * low / count) / 100,
      spread: Math.round(Math.sqrt(Math.max(0, squares / count - mean * mean))),
      bgStd,
      ...(worstP15 !== undefined ? { worstP15 } : {}),
      ...(lastLineP20 !== undefined ? { lastLineP20 } : {}),
      ...(worstCellMed !== undefined ? { worstCellMed } : {}),
      ...(lettered ? { painted: Math.round(100 * painted / count) / 100 } : {}),
      ...hidden,
    };
  });
}

/** Lines that cannot be told from the picture behind them: `grounds` is what groundsBehind returned for `lines`. */
export function unreadableText(lines = [], grounds = [], { minLow = 0.3, minSpread = 8, worstFactor = 0.85, maxLumaStd = 0.12 } = {}) {
  return lines.map((line, i) => ({ line, ground: grounds[i] })).map(({ line, ground }) => {
    if (!ground || ground.spread < minSpread || (ground.painted !== undefined && ground.painted < 0.02)) return null;
    if (ground.low >= minLow) return { text: line.text, low: ground.low, y: line.y };
    if (ground.worstCellMed !== undefined && ground.worstCellMed < line.need * worstFactor) {
      return { text: line.text, low: ground.low, y: line.y, reason: 'pocket', worstCellMed: ground.worstCellMed, ...(ground.worstP15 !== undefined ? { worstP15: ground.worstP15 } : {}) };
    }
    if (line.h >= 28 && ground.lastLineP20 !== undefined && ground.bgStd !== undefined && ground.bgStd >= maxLumaStd && ground.lastLineP20 < line.need * worstFactor) {
      return { text: line.text, low: ground.low, y: line.y, reason: 'last-line', lastLineP20: ground.lastLineP20, bgStd: ground.bgStd };
    }
    return null;
  }).filter(Boolean);
}

/**
 * Lines that may be hidden behind something: `grounds` is what groundsBehind returned for `lines`.
 * Either the letters change nothing at one end of the line (a sixteenth of it or more, and 10px or more)
 * while they show elsewhere, or they change nothing at all, or a few letters inside the line are gone
 * (`struck`, of the line's `letters`) while the rest show. Each comes with the point to look at;
 * `coveringShown` keeps the ones where something else than the line's own element lies on top there.
 */
export function coveredText(lines = [], grounds = [], { minShare = 1 / 16, minWidth = 10, minPainted = 0.03, maxStruck = 0.4 } = {}) {
  return lines.map((line, i) => ({ line, ground: grounds[i] })).filter(({ ground }) => ground && ground.hidden !== undefined)
    .map(({ line, ground }) => {
      const whole = ground.painted < 0.01;
      const width = Math.round(ground.hidden * line.w);
      if (!whole && (ground.painted < minPainted || ground.hidden < minShare || width < minWidth)) {
        // No end of the line is hidden: is a letter inside it? A few letters gone while most of the line shows.
        const [struck, count] = [ground.struck ?? [], line.letters?.length ?? 0];
        if (ground.painted < minPainted || !struck.length || count < 4 || struck.length > maxStruck * count) return null;
        const [at, wide] = line.letters[struck[0]];
        return { text: line.text, hidden: Math.max(0.01, Math.round(100 * struck.length / count) / 100), letters: struck.length, x: Math.round(at + wide / 2), y: Math.round(line.y + line.h / 2) };
      }
      const x = whole ? line.x + line.w / 2 : ground.side === 'left' ? line.x + width / 2 : line.x + line.w - width / 2;
      return { text: line.text, hidden: whole ? 1 : Math.round(100 * ground.hidden) / 100, x: Math.round(x), y: Math.round(line.y + line.h / 2) };
    }).filter(Boolean);
}

/**
 * In the page: for each point (page coordinates, with the words of the line it belongs to), whether the
 * element on top there is something else than the one holding those words: a photograph laid over a
 * caption, a card over a heading. The page is scrolled to each point and back.
 */
export function coveringShown(points) {
  const [left, top] = [scrollX, scrollY];
  const flat = (text) => text.replace(/\s+/g, ' ');
  const shown = points.map((point) => {
    scrollTo(0, Math.max(0, point.y - innerHeight / 2));
    const [x, y] = [point.x - scrollX, point.y - scrollY];
    if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) return false;
    const over = document.elementFromPoint(x, y);
    // A bar that rides over the page (a header, a call bar) covers whatever is scrolled under it: not a fault of the line.
    for (let el = over; el && el.nodeType === 1; el = el.parentElement) { const position = getComputedStyle(el).position; if (position === 'fixed' || position === 'sticky') return false; }
    return Boolean(over) && !flat(over.textContent ?? '').includes(point.text.slice(0, 16));
  });
  scrollTo(left, top);
  return shown;
}

// A transform that enlarges a picture acts after the browser chose its file from the srcset, and
// `sizes="auto"` (ResponsiveImage's lazy default) reads the width before the transform: a product
// screenshot zoomed in a card loaded a file sized for the card and looked soft at a third of the screen.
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

/**
 * In the page: how many screens of scrolling are left, after the scene's scroll-driven animations stop
 * changing, before its pinned stage scrolls away. It scrolls through the pinned range in small steps and
 * notes the last step at which any animation on the track (the stage's parent) changed its progress.
 * Null when the track has no scroll-driven animation (a scripted scene is not read).
 */
export async function sceneHold({ top, height, stage, inset }) {
  const track = [...document.querySelectorAll('body *')].find((el) => {
    if (getComputedStyle(el).position !== 'sticky' || !el.parentElement) return false;
    return Math.abs(el.parentElement.getBoundingClientRect().top + scrollY - top) < 2;
  })?.parentElement;
  const start = top - inset;
  const end = top + height - stage - inset;
  if (!track || end - start < innerHeight * 0.5) return null;
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const driven = () => track.getAnimations({ subtree: true }).filter((a) => a.timeline && !(a.timeline instanceof DocumentTimeline));
  const steps = 40;
  let last = null;
  let settled = start;
  let any = false;
  for (let i = 0; i <= steps; i++) {
    const y = Math.round(start + ((end - start) * i) / steps);
    scrollTo(0, y);
    await frame();
    const animations = driven();
    if (animations.length) any = true;
    const state = animations.map((a) => { const p = a.effect?.getComputedTiming().progress; return p === null || p === undefined ? '-' : p.toFixed(3); }).join(',');
    if (last !== null && state !== last) settled = y;
    last = state;
  }
  if (!any) return null;
  return Math.round(((end - settled) / innerHeight) * 100) / 100;
}

export function assessImpression(tier, routes) {
  if (tier !== 'impression' || !routes.length) return null;
  const missing = [];
  if (!routes.some((r) => r.smoothScroll)) missing.push('a smoothed scroll (astro-site-design/references/smooth-scroll.md: no page has the lenis class on <html>)');
  if (!routes.some((r) => r.pageTransitions)) missing.push('page changes that move (astro-site-design/references/impression-motion.md, "Page transitions": no page has the transition layer, [data-interlude])');
  if (!routes.some((r) => r.pinnedScenes > 0)) missing.push('a pinned scene (impression-motion.md, "A pinned scene": no page has a stage that stays on screen while a taller section scrolls past)');
  else {
    const changes = routes.map((r) => r.sceneChange).filter((value) => typeof value === 'number');
    const best = changes.length ? Math.max(...changes) : null;
    if (best !== null && best < SCENE_CHANGE) missing.push(`a pinned scene that carries the subject (impression-motion.md, "A pinned scene": through the scene only ${Math.round(best * 100)}% of the screen changes; show the site's photographs or content at stage size, so that at least ${Math.round(SCENE_CHANGE * 100)}% changes)`);
    const holds = routes.map((r) => r.sceneHold).filter((value) => typeof value === 'number');
    const longest = holds.length ? Math.max(...holds) : null;
    if (longest !== null && longest < SCENE_HOLD) missing.push(`a pinned scene that holds its last step (impression-motion.md, "A pinned scene": the scene is complete only ${longest.toFixed(2)} of a screen before its stage scrolls away; end the last step's animation-range earlier, by contain 70% on a 300svh track, so that at least ${SCENE_HOLD} of a screen shows the finished scene)`);
  }
  if (!missing.length) return null;
  return { code: 'impression-motion', missing, message: `The record says Motion Tier: impression, and the built pages lack the default recipe (${missing.join('; ')}). Build those pieces if using astro-site-design/references/impression-motion.md, or record Motion Tier: custom when using another expressive architecture such as fixed-stage 2.5D parallax, WebGL/Three.js, or View Transitions.` };
}

/** The record's named motions that never ran on any audited route (null when all ran or none are named). */
export function assessWorldMotion(named, ran) {
  const seen = new Set(ran);
  const missing = named.filter((name) => !seen.has(name));
  if (!missing.length) return null;
  return { code: 'world-motion', missing, message: `The Art Direction Record names ${missing.map((n) => `\`${n}\``).join(', ')} in World › Motion, and ${missing.length === 1 ? 'it never ran' : 'none of them ran'} on these routes while scrolling. Build each on the object it belongs to as a CSS animation of that name (with prefers-reduced-motion: no-preference), or correct the record.` };
}

/**
 * The record says Header: world, and on no audited route does the header carry anything of its own: no surface,
 * no drawn object outside the logo, no depth and no fact. It is still the starter's bar (null otherwise).
 */
export function assessHeader(kind, headers) {
  if (kind !== 'world') return null;
  const read = headers.filter(Boolean);
  if (read.some((h) => h.surface || h.drawn > 0 || h.depth || h.fact)) return null;
  return { code: 'header-world', message: `The Art Direction Record says Header: world, and the header ${read.length ? 'on these routes is still the starter\'s bar: no surface, drawn object, depth or fact of its own' : 'was not found on these routes'}. Build it like the thing the record names (its material as a surface, its drawn parts, the fact it carries, such as the next fixture or today's hours), or correct the Header line.` };
}

/** The record says Layout Grid: columns, and no audited route places a piece on a page grid (null otherwise). */
export function assessLayoutGrid(grid, placements) {
  if (grid !== 'columns') return null;
  const total = placements.reduce((sum, n) => sum + (n || 0), 0);
  if (total > 0) return null;
  return { code: 'layout-grid', message: 'The Art Direction Record says Layout Grid: columns, and no audited route places a piece on a page grid: every section is stacked at full width or laid out as equal items. Place the pieces the record names on .column-grid (docs/native-composition.md, Column grid), or correct the record to intrinsic with the reason.' };
}

/** What a made page has in quantity, measured the same way on the page and on its references. */
export const GAP_MEASURES = Object.freeze([
  ['drawn', 'drawn objects (SVG or canvas, 32px or more)'],
  ['motion', 'animations running while scrolling'],
  ['layers', 'rotated or masked objects'],
  ['surfaces', 'surfaces (textured or patterned grounds)'],
  ['colours', 'colours'],
  ['typeSizes', 'type sizes'],
  ['elements', 'visible elements'],
]);

const median = (values) => { const v = [...values].sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : 0; };
const measureOf = (craft, key) => key === 'layers' ? (craft.rotated ?? 0) + (craft.masked ?? 0) : craft[key] ?? 0;

/**
 * The level of a made world: the median of three home pages that small independent studios built for
 * small clients (a race, an embroidery shop, a school), measured with this audit. Trial builds that
 * passed every other check had 2 to 20 drawings, 19 to 156 running animations and 8 to 18 colours.
 * The selected references can be quiet, well-set sites (one trial's measured 1 drawing, 5.5 animations
 * and 12.5 colours), so the page is marked against whichever level is higher.
 */
export const STUDIO_LEVEL = Object.freeze({ drawn: 10, motion: 136, layers: 26, surfaces: 8, colours: 41, typeSizes: 24, elements: 654 });

/**
 * The page against its selected references and the studio level, measure by measure: the references'
 * median, the studio level and the page's count, with `short` set where the page has under half of the
 * higher of the two.
 */
export function assessAgainst(craft, references, { studio: useStudio = true } = {}) {
  if (!references.length) return [];
  return GAP_MEASURES.map(([key, label]) => {
    const ref = median(references.map((r) => measureOf(r, key)));
    // The studio level is measured on home pages: inner pages are held to the references only.
    const studio = useStudio ? STUDIO_LEVEL[key] : null;
    const target = Math.max(ref, studio ?? 0);
    const value = measureOf(craft, key);
    return { key, label, page: value, references: ref, studio, short: target >= 3 && value < target / 2 };
  });
}

/** The selected references' live sources in a references file (owner references aside). */
export function selectedSources(markdown) {
  const out = [];
  for (const line of markdown.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 6 || !/^https?:\/\//.test(cells[2] ?? '')) continue;
    const verdict = cells.at(-2) ?? '';
    // The first URL in the cell: a source may carry a note after it (the studio a case study comes from).
    if (/^selected\b/i.test(verdict) && cells[3] !== 'owner') out.push({ id: cells[1], url: cells[2].match(/^https?:\/\/\S+/)[0].replace(/[),.;]+$/, ''), kind: cells[3] });
  }
  return out;
}

export function formatAgainst(gap, count) {
  const short = gap.filter((g) => g.short);
  const rows = gap.map((g) => `    ${g.short ? '→' : ' '} ${g.label}: ${g.page} here, ${g.references} on the references${g.studio === null ? '' : `, ${g.studio} at the studio level`}`);
  const head = `  Against the ${count} selected reference${count === 1 ? '' : 's'} (median)${gap.some((g) => g.studio !== null) ? ' and the studio level (studio-built home pages)' : ''}: ${short.length ? `under half on ${short.map((g) => g.key).join(', ')}` : 'at least half of both on every measure'}`;
  return [head, ...rows].join('\n');
}

/** Summarizes rendered page density normalized to a 900px viewport height. */
export function summarizeDensity(raw = {}) {
  const height = Math.max(0, Number(raw?.scrollHeight ?? raw?.pageHeight ?? raw?.height ?? 0) || 0);
  const viewports = Number(raw?.viewports) > 0 ? Number(raw.viewports) : Math.max(1, height / 900);
  const chars = Math.max(0, Number(raw?.chars ?? raw?.textChars ?? raw?.nonNavChars ?? 0) || 0);
  const actions = Math.max(0, Number(raw?.actions ?? raw?.actionCount ?? 0) || 0);
  const gaps = Array.isArray(raw?.sectionGaps ?? raw?.gaps)
    ? (raw.sectionGaps ?? raw.gaps).filter((g) => Number.isFinite(g))
    : [];
  const medianGapPx = gaps.length ? Math.round(median(gaps)) : 0;
  let mediaShare = 0;
  if (Number.isFinite(raw?.mediaShare)) {
    mediaShare = Math.max(0, Math.min(1, +Number(raw.mediaShare).toFixed(3)));
  } else {
    const width = Math.max(1, Number(raw?.width ?? raw?.viewportWidth ?? 1440) || 1440);
    const pageArea = Math.max(1, Number(raw?.pageArea) || width * Math.max(1, height || 900));
    const mediaArea = Math.max(0, Number(raw?.mediaArea ?? 0) || 0);
    mediaShare = Math.max(0, Math.min(1, +(mediaArea / pageArea).toFixed(3)));
  }
  return {
    charsPerViewport: Math.round(chars / viewports),
    actionsPerViewport: +(actions / viewports).toFixed(2),
    medianGapPx,
    mediaShare,
  };
}

/**
 * Compares two route or concept models across structural dimensions to detect
 * structurally identical layouts that only swap skin or copy.
 */
export function structuralDivergence(modelA = {}, modelB = {}) {
  const sharedDimensions = [];
  const distinctDimensions = [];
  const record = (name, differs) => {
    if (differs) distinctDimensions.push(name);
    else sharedDimensions.push(name);
  };

  const h1A = Number(modelA?.h1Size ?? 0) || 0;
  const h1B = Number(modelB?.h1Size ?? 0) || 0;
  const h1Differs = (h1A > 0 && h1B > 0)
    ? (Math.max(h1A, h1B) / Math.min(h1A, h1B) >= 1.4 || Math.abs(h1A - h1B) >= 16)
    : (h1A > 0) !== (h1B > 0);
  const openingDiffers = Boolean(modelA?.hero) !== Boolean(modelB?.hero)
    || Boolean(modelA?.splitHero) !== Boolean(modelB?.splitHero)
    || h1Differs;
  record('opening-format', openingDiffers);

  const sigsA = new Set((modelA?.sections ?? []).map(sectionSignature));
  const sigsB = new Set((modelB?.sections ?? []).map(sectionSignature));
  const unionSize = new Set([...sigsA, ...sigsB]).size;
  const intersectionSize = [...sigsA].filter((s) => sigsB.has(s)).length;
  const jaccardDiff = unionSize === 0 ? 0 : 1 - intersectionSize / unionSize;
  record('section-composition', jaccardDiff >= 0.4);

  const hasFullBleed = (m) => Boolean(m?.fullBleedMedia || m?.sections?.some((s) => s.fullBleedMedia) || (m?.fullWidthMedia ?? 0) > 0);
  record('full-bleed-stage', hasFullBleed(modelA) !== hasFullBleed(modelB));

  const hasGrid = (m) => (m?.gridPlacements ?? 0) > 0;
  const hasCardGrid = (m) => Boolean(m?.sections?.some((s) => s.cardGrid));
  const hasList = (m) => Boolean(m?.sections?.some((s) => s.list));
  const gridDiffers = hasGrid(modelA) !== hasGrid(modelB)
    || hasCardGrid(modelA) !== hasCardGrid(modelB)
    || hasList(modelA) !== hasList(modelB);
  record('grid-placement', gridDiffers);

  const total = sharedDimensions.length + distinctDimensions.length;
  const score = total ? +(distinctDimensions.length / total).toFixed(2) : 0;
  const identicalStructure = distinctDimensions.length === 0;
  const summary = identicalStructure
    ? `Identical structure across all ${total} dimensions (${sharedDimensions.join(', ')}).`
    : `Structural divergence ${score.toFixed(2)} (${distinctDimensions.length}/${total} differ: ${distinctDimensions.join(', ')}; shared: ${sharedDimensions.join(', ') || 'none'}).`;

  return { score, identicalStructure, sharedDimensions, distinctDimensions, summary };
}

/** Runs in the page: reads the top-level sections of <main>. */
export function measurePage() {
  const vw = document.documentElement.clientWidth;
  const px = (el, prop) => parseFloat(getComputedStyle(el)[prop]) || 0;
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const main = document.querySelector('main') ?? document.body;
  let sections = [...main.children].filter(visible);
  // Descend through wrappers: a single child, or one child holding most of the page beside thin decoration
  // (a pipe or a rule drawn behind every section), is not the page's section list.
  const mainHeight = main.getBoundingClientRect().height;
  for (;;) {
    if (sections.length === 1 && sections[0].children.length > 1) { sections = [...sections[0].children].filter(visible); continue; }
    const holders = sections.length <= 3 ? sections.filter((s) => s.getBoundingClientRect().height >= mainHeight * 0.8 && [...s.children].filter(visible).length >= 3) : [];
    if (holders.length === 1) { const width = main.getBoundingClientRect().width; sections = [...holders[0].children].filter(visible).filter((c) => c.getBoundingClientRect().width >= width * 0.25); continue; }
    break;
  }
  // The body size is the size most of the reading text is set in: weighted by characters, so a page of short
  // labels (a frieze, tickets) does not report its label size as the body.
  const paragraphs = [...main.querySelectorAll('p')].filter(visible).map((p) => ({ size: px(p, 'fontSize'), chars: p.textContent.trim().length })).filter((p) => p.chars > 0).sort((a, b) => a.size - b.size);
  const totalChars = paragraphs.reduce((sum, p) => sum + p.chars, 0);
  let seen = 0;
  const bodySize = paragraphs.find((p) => (seen += p.chars) >= totalChars / 2)?.size || 16;
  const boxed = (el) => {
    const s = getComputedStyle(el);
    const ground = s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent';
    return ground || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) > 0 || el.querySelector('img');
  };
  const cardGridIn = (root) => [...root.querySelectorAll('*')].some((el) => {
    const kids = [...el.children].filter(visible);
    if (kids.length < 3) return false;
    const rects = kids.map((k) => k.getBoundingClientRect());
    const row = rects.filter((r) => Math.abs(r.top - rects[0].top) < 4);
    if (row.length < 3) return false;
    const w = row.map((r) => r.width);
    if (Math.max(...w) - Math.min(...w) > Math.max(...w) * 0.1 || Math.min(...w) > vw * 0.45) return false;
    return kids.slice(0, row.length).every((k) => k.getBoundingClientRect().height > 120 && boxed(k));
  });
  const records = sections.map((section) => {
    const heading = section.querySelector('h1, h2');
    const s = getComputedStyle(section);
    const ground = (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') || s.backgroundImage !== 'none' || Boolean(section.querySelector(':scope > .is-bg'));
    let kicker = false;
    let kickerFact = false;
    let split = false;
    let centered = false;
    if (heading && visible(heading)) {
      const before = heading.previousElementSibling ?? heading.parentElement?.previousElementSibling ?? null;
      if (before && visible(before)) {
        const b = getComputedStyle(before);
        const chars = before.textContent.trim().length;
        const size = px(before, 'fontSize');
        const short = chars > 0 && chars <= 48;
        const small = size <= bodySize * 0.95;
        const label = b.textTransform === 'uppercase' || parseFloat(b.letterSpacing) / size >= 0.05;
        // The same label in another dress: a line of a few words under half the heading's size, in lower case
        // or in a handwritten face. A sentence that leads into the heading is longer than this.
        const underline = chars > 0 && chars <= 32 && size <= px(heading, 'fontSize') * 0.5;
        kicker = short && ((small && label) || underline) && !before.querySelector('a, button, img');
        // A label is earned by a fact the visitor needs: a date, an hour, a price, a count, a distance. It shows as a
        // figure or a currency in the label once a bare index at its start ("01 //", "[02]", "03 ·") is set aside.
        const said = before.textContent.trim().replace(/^[\s[(#]*(?:n[o°º]\.?\s*)?(?:\d{1,2}\s*[\])]?\s*(?:\/\/|[./·:|—–-])|0\d\b)\s*/i, '');
        kickerFact = kicker && /\d|[€$£]|\bCHF\b/i.test(said);
      }
      const hr = heading.getBoundingClientRect();
      const lead = [...section.querySelectorAll('p')].filter(visible).find((p) => !heading.contains(p) && p !== before);
      if (lead) {
        const lr = lead.getBoundingClientRect();
        split = lr.left >= hr.left + hr.width * 0.6 && lr.top < hr.bottom + 8 && lr.bottom > hr.top - 8;
      }
      centered = getComputedStyle(heading).textAlign === 'center';
    }
    const media = [...section.querySelectorAll('img, video, picture')].filter(visible).filter((m) => m.getBoundingClientRect().width >= 80);
    const sr = section.getBoundingClientRect();
    const fullBleedMedia = media.some((m) => m.getBoundingClientRect().width >= vw * 0.95) || (sr.width >= vw * 0.95 && s.backgroundImage !== 'none' && /url\(/.test(s.backgroundImage));
    // Runs of tall items inside the section (each at least 40% of a screen, holding a picture): a register
    // laid out as one block per entry. Each item is measured by how it is laid out (its picture's share of
    // its width, picture beside or above the text, how many pictures, its ground); longestItemRun compares
    // neighbours outside the page.
    const itemRows = [];
    for (const container of [section, ...section.querySelectorAll('*')]) {
      if (container.children.length < 4) continue;
      const row = [...container.children].map((kid) => {
        if (!visible(kid)) return null;
        const r = kid.getBoundingClientRect();
        if (r.height < innerHeight * 0.4) return null;
        const pictures = [...kid.querySelectorAll('img, video')].filter(visible).map((m) => m.getBoundingClientRect());
        if (!pictures.length) return null;
        const big = pictures.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
        const text = [...kid.querySelectorAll('h2, h3, h4, p, figcaption')].filter(visible).find((t) => t.textContent.trim() && !t.querySelector('img, video'));
        const t = text?.getBoundingClientRect();
        const ks = getComputedStyle(kid);
        return {
          tag: kid.tagName.toLowerCase(),
          cls: kid.classList[0] ?? '',
          share: Math.round((big.width / r.width) * 100) / 100,
          pictures: pictures.length,
          beside: Boolean(t && (t.left >= big.right - 4 || t.right <= big.left + 4)),
          ground: `${ks.backgroundColor}${ks.backgroundImage !== 'none' ? ' image' : ''}`,
        };
      });
      if (row.filter(Boolean).length >= 4) itemRows.push(row);
    }
    const list = Boolean(section.querySelector('.index-list, ol[role="list"], table')) || [...section.querySelectorAll('ul, ol')].some((l) => l.children.length >= 4 && [...l.children].every((li) => li.getBoundingClientRect().width > sr.width * 0.6));
    return {
      tag: section.tagName.toLowerCase(),
      heading: heading ? heading.textContent.trim().slice(0, 60) : null,
      kicker, kickerFact, split, centered, ground,
      action: Boolean(section.querySelector('a.btn, button, [class*="button"], [class*="btn"]')),
      cardGrid: cardGridIn(section),
      list,
      mediaCount: media.length,
      fullBleedMedia,
      itemRows,
      width: Math.round(sr.width),
    };
  });
  const sizes = (sel) => [...main.querySelectorAll(sel)].filter(visible).map((el) => px(el, 'fontSize'));
  let imageArea = 0;
  let fullWidth = 0;
  for (const m of main.querySelectorAll('img, video')) {
    const r = m.getBoundingClientRect();
    if (r.width < 40 || !visible(m)) continue;
    imageArea += r.width * r.height;
    if (r.width >= vw * 0.95) fullWidth++;
  }
  const h1 = main.querySelector('h1') ?? document.querySelector('h1');
  // One word or phrase of a heading in italics while the rest is upright: in the page heading, and in how many of the headings.
  const accentIn = (heading) => (getComputedStyle(heading).fontStyle !== 'italic'
    ? [...heading.querySelectorAll('*')].find((el) => getComputedStyle(el).fontStyle === 'italic' && (el.textContent || '').trim() && (el.textContent || '').trim().length < (heading.textContent || '').trim().length)
    : null) ?? null;
  const headings = [...main.querySelectorAll('h1, h2')].filter((heading) => heading.getClientRects().length && (heading.textContent || '').trim());
  const accents = headings.map(accentIn).filter(Boolean);
  const accent = (h1 && accentIn(h1)) ?? accents[0] ?? null;
  // Split hero: the first section holds the h1 and its largest picture beside it, narrower than 60%.
  let splitHero = false;
  const first = sections[0];
  if (first && h1 && first.contains(h1)) {
    const hr = h1.getBoundingClientRect();
    const pictures = [...first.querySelectorAll('img, video')].filter(visible).map((m) => m.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height);
    const pic = pictures[0];
    if (pic && pic.width < vw * 0.6 && pic.width > vw * 0.2) splitHero = (pic.left >= hr.right - 8 || pic.right <= hr.left + 8) && pic.top < hr.bottom + 200 && pic.bottom > hr.top;
  }
  // The opening as a hero: the first section when it holds the page heading, other sections follow and it is
  // at most 1.6 screens tall (a taller first section is the page's reading text, not an opening). Its copy is
  // the paragraphs outside lists, figures, forms and quotations, labels in capitals left out; its actions are
  // the links and buttons dressed as buttons, controls (tabs, toggles, a form's own button) left out.
  let hero = null;
  if (first && h1 && first.contains(h1) && sections.length >= 2 && first.getBoundingClientRect().height <= innerHeight * 1.6) {
    const said = (el) => (el.textContent || '').trim().replace(/\s+/g, ' ');
    const copy = [...first.querySelectorAll('p')].filter(visible)
      .filter((p) => !h1.contains(p) && !p.closest('li, figure, table, form, dl, address, details, blockquote, [aria-hidden="true"]') && getComputedStyle(p).textTransform !== 'uppercase');
    const filledGround = (el) => {
      const s = getComputedStyle(el);
      if (s.backgroundImage !== 'none') return true;
      const color = s.backgroundColor;
      if (color === 'transparent') return false;
      const alpha = /\/\s*([\d.]+%?)\s*\)/.exec(color)?.[1] ?? /^rgba\((?:[^,]+,){3}\s*([\d.]+)\)/.exec(color)?.[1] ?? '1';
      return (alpha.endsWith('%') ? parseFloat(alpha) / 100 : parseFloat(alpha)) >= 0.5;
    };
    const actions = [...first.querySelectorAll('a.btn, a[class*="btn"], a[class*="button"], button, [role="button"]')].filter(visible)
      .filter((el) => !el.matches('[role="tab"], [aria-pressed], [aria-expanded], [aria-controls], [type="submit"]') && !el.closest('form, nav, [role="tablist"]') && said(el).length >= 2);
    // A row of three to five short items that each hold a figure and a word: years, clients, a percentage.
    // A row that holds an hour, a price or a date is what the visitor came for and is not counted. A date is
    // read with its year or its closing point (14.12.2026, 14/12/26, 14.12.), so a mark such as 4.9/5 is not one.
    const earned = /\b\d{1,2}\s?[:h]\s?\d{2}\b|[€$£]|\b(?:CHF|EUR|USD|GBP)\b|\b\d{1,2}[./]\d{1,2}(?:[./]\d{2,4}\b|\.)/i;
    let strip = 0;
    for (const el of first.querySelectorAll('*')) {
      if (el.closest('table, nav, form')) continue;
      const kids = [...el.children].filter(visible);
      if (kids.length < 3 || kids.length > 5) continue;
      const tops = kids.map((k) => k.getBoundingClientRect().top);
      if (tops.some((top) => Math.abs(top - tops[0]) >= 4)) continue;
      const texts = kids.map(said);
      if (kids.some((k) => k.querySelector('img, video, button, a[class*="btn"]')) || texts.some((t) => t.length > 40 || !/\d/.test(t) || !/\p{L}{2}/u.test(t) || earned.test(t))) continue;
      strip = Math.max(strip, kids.length);
    }
    hero = { words: copy.reduce((sum, p) => sum + (said(p).match(/\S+/g) ?? []).length, 0), actions: actions.length, filled: actions.filter(filledGround).length, strip };
  }
  // Uniform gallery: six or more pictures in equal frames in one grid, none at least 1.5 times larger.
  let uniformGallery = 0;
  for (const el of main.querySelectorAll('*')) {
    const kids = [...el.children].filter(visible).filter((k) => k.querySelector('img'));
    if (kids.length < 6) continue;
    const boxes = kids.map((k) => k.querySelector('img').getBoundingClientRect()).filter((r) => r.width >= 80);
    if (boxes.length < 6) continue;
    const areas = boxes.map((r) => r.width * r.height);
    const widths = boxes.map((r) => r.width);
    if (Math.max(...widths) - Math.min(...widths) <= Math.max(...widths) * 0.06 && Math.max(...areas) < 1.5 * Math.min(...areas)) uniformGallery = Math.max(uniformGallery, boxes.length);
  }
  // Pictures with the width they are shown at (after transforms) and laid out at (before them);
  // main() keeps the photoCandidates() and loads each chosen file on its own to read its real pixel width
  // (with a srcset, naturalWidth is scaled by the candidate's density and hides the stretch).
  // Only the file the browser chose counts: a picture with a srcset that still has not loaded is
  // left out, because its src attribute is a fallback no visitor's browser shows.
  const pictures = [...main.querySelectorAll('img')].filter(visible)
    .map((img) => ({ shown: Math.round(img.getBoundingClientRect().width), laid: img.offsetWidth, url: img.currentSrc || (img.srcset ? '' : img.src) || '' }))
    .filter((p) => p.url && !/\.svg(\?|$)/i.test(p.url) && p.shown >= 120);
  const h2Sizes = sizes('h2').sort((a, b) => a - b);
  const sectionGaps = (() => {
    const edges = sections.map((section) => {
      const boxes = [...section.querySelectorAll('*')].filter(visible).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
      return boxes.length ? { top: Math.min(...boxes.map((r) => r.top)), bottom: Math.max(...boxes.map((r) => r.bottom)) } : null;
    });
    const gaps = [];
    for (let i = 1; i < edges.length; i++) if (edges[i] && edges[i - 1]) gaps.push(Math.round(edges[i].top - edges[i - 1].bottom));
    return gaps;
  })();
  let nonNavChars = 0;
  const textWalker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  for (let node = textWalker.nextNode(); node; node = textWalker.nextNode()) {
    const el = node.parentElement;
    if (!el || el.closest('nav, script, style, noscript, template, [aria-hidden="true"]')) continue;
    if (!visible(el)) continue;
    const text = node.textContent.replace(/\s+/g, ' ').trim();
    if (text) nonNavChars += text.length;
  }
  const actionsCount = [...main.querySelectorAll('a[href], button, [role="button"], input[type="submit"], input[type="button"]')].filter(visible).length;
  let densityMediaArea = 0;
  for (const m of main.querySelectorAll('img, svg, video, canvas')) {
    if (m.tagName.toLowerCase() === 'svg' && m.parentElement?.closest('svg')) continue;
    const r = m.getBoundingClientRect();
    if (r.width < 16 || r.height < 16 || !visible(m)) continue;
    densityMediaArea += r.width * r.height;
  }
  const scrollHeight = Math.max(1, document.documentElement.scrollHeight);
  const viewports = Math.max(1, scrollHeight / 900);
  const sortedGaps = [...sectionGaps].sort((a, b) => a - b);
  const medianGapPx = sortedGaps.length
    ? Math.round(sortedGaps.length % 2 ? sortedGaps[(sortedGaps.length - 1) / 2] : (sortedGaps[sortedGaps.length / 2 - 1] + sortedGaps[sortedGaps.length / 2]) / 2)
    : 0;
  const density = {
    charsPerViewport: Math.round(nonNavChars / viewports),
    actionsPerViewport: +(actionsCount / viewports).toFixed(2),
    medianGapPx,
    mediaShare: Math.min(1, +(densityMediaArea / Math.max(1, vw * scrollHeight)).toFixed(3)),
  };
  return {
    pictures,
    splitHero,
    hero,
    uniformGallery,
    h2Median: h2Sizes.length ? h2Sizes[Math.floor(h2Sizes.length / 2)] : 0,
    width: vw,
    bodySize,
    h1Size: h1 ? px(h1, 'fontSize') : 0,
    accentWord: accent ? (accent.textContent || '').trim().slice(0, 40) : null,
    accentHeadings: accents.length,
    headings: headings.length,
    h2Max: Math.max(0, ...sizes('h2')),
    imageCover: +(imageArea / (vw * document.documentElement.scrollHeight)).toFixed(2),
    fullWidthMedia: fullWidth,
    // A signature is also a drawn object at stage size: an SVG or canvas spanning most of the width or a screen tall.
    // Page grids that place unequal pieces: a grid of eight or more column tracks, at least half the
    // screen wide, with a child starting after its first track and children of unequal widths (a row of
    // equal cards on a twelve-column grid is not a placement). Read by the layout-grid finding.
    gridPlacements: [...document.body.querySelectorAll('*')].filter((grid) => {
      const s = getComputedStyle(grid);
      if (!/grid/.test(s.display) || !visible(grid)) return false;
      const tracks = s.gridTemplateColumns.split(/\s+/).filter((t) => /^[\d.]+px$/.test(t)).map(parseFloat);
      const box = grid.getBoundingClientRect();
      if (tracks.length < 8 || box.width < vw * 0.5) return false;
      const rtl = s.direction === 'rtl';
      const start = rtl ? box.right - parseFloat(s.paddingRight) : box.left + parseFloat(s.paddingLeft);
      const children = [...grid.children].filter(visible).map((child) => child.getBoundingClientRect()).filter((r) => r.width > 0);
      const offset = children.some((r) => (rtl ? start - r.right : r.left - start) >= tracks[0] * 0.9);
      const unequal = children.some((r) => Math.abs(r.width - children[0].width) > 2);
      return offset && unequal;
    }).length,
    // Links and buttons whose label ends on an arrow glyph or that carry an .icon-nudge (same pattern as TRAILING_ARROW).
    arrowActions: [...main.querySelectorAll('a, button')].filter((el) => visible(el)
      && (el.querySelector('.icon-nudge') || /[→⟶➔➜➝➞⇢»›]\s*$/u.test(el.textContent.trim()))).length,
    // The site header, read for the record's Header line: what makes it more than the starter's bar (logo left,
    // links right). A surface (a texture or pattern), a drawn object of 32px or more outside the logo link, depth
    // (turned or masked) or a fact the visitor needs (a time element, an hour, a date range). Read by header-world.
    header: (() => {
      const bar = document.querySelector('.site-header') ?? [...document.querySelectorAll('header')].find((h) => !h.closest('main, article, section'));
      if (!bar || !visible(bar)) return null;
      const brand = bar.querySelector('.site-brand, a[href="/"]');
      const big = (el, w, h) => { const r = el.getBoundingClientRect(); return r.width >= w && r.height >= h; };
      let surface = false, drawn = 0, depth = false;
      for (const el of [bar, ...bar.querySelectorAll('*')].filter(visible)) {
        const s = getComputedStyle(el);
        const pseudo = ['::before', '::after'].some((p) => getComputedStyle(el, p).backgroundImage !== 'none');
        if ((s.backgroundImage !== 'none' || pseudo) && big(el, 120, 24)) surface = true;
        if (['svg', 'canvas', 'img'].includes(el.tagName.toLowerCase()) && big(el, 32, 32) && !(brand && brand.contains(el))) drawn++;
        const matrix = s.transform.match(/^matrix\(([^,]+),\s*([^,]+)/);
        const angle = parseFloat(String(s.rotate ?? 'none').match(/-?[\d.]+(?=deg|rad|turn|grad)/)?.[0] ?? '0');
        const mask = (s.maskImage && s.maskImage !== 'none') || (s.webkitMaskImage && s.webkitMaskImage !== 'none') || s.clipPath !== 'none';
        if ((((matrix && Math.abs(parseFloat(matrix[2])) > 0.005) || Math.abs(angle) > 0.05) || mask) && big(el, 16, 16)) depth = true;
      }
      const fact = Boolean(bar.querySelector('time, [data-header-fact]')) || /\b\d{1,2}[:.h]\d{2}\b|\b\d{1,2}\s*[–-]\s*\d{1,2}\b|\b\d+(?:[.,]\d+)?\s*(?:seats?|places?|RT60|CHF|EUR|USD|dB|Hz|kHz|m²|m2|km)\b|\bRT60\s+\d/i.test(bar.textContent ?? '');
      return { surface, drawn, depth, fact };
    })(),
    signature: Boolean(main.querySelector('.display-fit, .media-stage, .index-list[data-preview]'))
      || [...main.querySelectorAll('svg, canvas')].some((d) => { const r = d.getBoundingClientRect(); return r.width >= vw * 0.6 || r.height >= Math.min(innerHeight, 900) * 0.45; }),
    craft: (() => {
      const all = [...document.body.querySelectorAll('*')].filter(visible);
      const size = (el, w, h) => { const r = el.getBoundingClientRect(); return r.width >= w && r.height >= h; };
      const families = {};
      for (const el of all) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const family = getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim();
        families[family] = (families[family] || 0) + 1;
      }
      let surfaces = 0;
      let drawn = 0;
      let rotated = 0;
      let masked = 0;
      const typeSizes = new Set();
      const colours = new Set();
      for (const el of all) {
        const s = getComputedStyle(el);
        if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { typeSizes.add(Math.round(parseFloat(s.fontSize))); colours.add(s.color); }
        if (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') colours.add(s.backgroundColor);
        // Drawn objects carry colour too: SVG fills, strokes and gradient stops.
        if (el instanceof SVGElement) {
          for (const paint of [s.fill, s.stroke]) if (paint && /^rgb/.test(paint) && paint !== 'rgba(0, 0, 0, 0)') colours.add(paint);
          if (el.tagName.toLowerCase() === 'stop' && s.stopColor) colours.add(s.stopColor);
        }
        const pseudo = ['::before', '::after'].some((p) => getComputedStyle(el, p).backgroundImage !== 'none');
        if (size(el, 120, 40) && (s.backgroundImage !== 'none' || pseudo)) surfaces++;
        if ((el.tagName.toLowerCase() === 'svg' || el.tagName === 'CANVAS') && size(el, 32, 32)) drawn++;
        const matrix = s.transform.match(/^matrix\(([^,]+),\s*([^,]+)/);
        // Turned by transform, or by the independent rotate property ("3deg", "z 3deg", "0 0 1 3deg").
        const angle = parseFloat(String(s.rotate ?? 'none').match(/-?[\d.]+(?=deg|rad|turn|grad)/)?.[0] ?? '0');
        if (((matrix && Math.abs(parseFloat(matrix[2])) > 0.005) || Math.abs(angle) > 0.05) && size(el, 16, 16)) rotated++;
        const mask = (s.maskImage && s.maskImage !== 'none') || (s.webkitMaskImage && s.webkitMaskImage !== 'none') || s.clipPath !== 'none';
        if (mask && size(el, 40, 40)) masked++;
      }
      const voices = Object.values(families).filter((n) => n >= 3).length;
      return { elements: all.length, voices, surfaces, drawn, rotated, masked, typeSizes: typeSizes.size, colours: colours.size, motion: 0 };
    })(),
    sections: records,
    // The space between one section's last content and the next one's first, in page order (read by even-rhythm).
    sectionGaps,
    density,
  };
}

export function formatRoute(route, model, findings) {
  const head = `${route}: h1 ${Math.round(model.h1Size)}px, largest h2 ${Math.round(model.h2Max)}px, body ${Math.round(model.bodySize)}px, image cover ${model.imageCover}, full-width media ${model.fullWidthMedia}, ${model.sections.length} sections`
    + (model.craft ? `; ${model.craft.elements} elements, ${model.craft.voices} type voices, ${model.craft.surfaces} surfaces, ${model.craft.drawn} drawings, ${model.craft.rotated + model.craft.masked} rotated or masked, ${model.craft.motion} animations` : '')
    + (model.density ? `; density ${model.density.charsPerViewport} chars/vp, ${model.density.actionsPerViewport} actions/vp, gap ${model.density.medianGapPx}px, media ${Math.round(model.density.mediaShare * 100)}%` : '');
  if (!findings.length) return `${head}\n  no template signs found`;
  return [head, ...findings.map((f) => `  [${f.code}] ${f.message}`)].join('\n');
}

/**
 * In the page: brings each lazy picture the scroll did not load into view and waits for it. A lazy
 * image that has not loaded has no chosen file yet; read from its `src` attribute (the small
 * fallback beside the srcset) it looked like a photograph stretched to its frame, and design trials
 * got `soft-photo` for a full-width picture the browser shows from a 2000px file.
 */
export async function loadPendingImages() {
  const pending = [...document.querySelectorAll('img')].filter((img) => !img.complete || !img.currentSrc);
  for (const img of pending.slice(0, 60)) {
    if (!img.getClientRects().length) continue;
    img.scrollIntoView({ block: 'center' });
    await Promise.race([
      new Promise((resolve) => { img.addEventListener('load', resolve, { once: true }); img.addEventListener('error', resolve, { once: true }); }),
      new Promise((resolve) => setTimeout(resolve, 4000)),
    ]);
  }
  if (pending.length) scrollTo(0, 0);
  return pending.length;
}

/** In a blank page: the share of the picture that differs between two screenshots (data URLs of the same size). */
export async function changedFraction([first, second]) {
  const load = (src) => new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img); img.src = src; });
  const [a, b] = await Promise.all([load(first), load(second)]);
  const width = 360, height = Math.round(360 * a.height / a.width);
  const pixels = (img) => { const canvas = new OffscreenCanvas(width, height); const context = canvas.getContext('2d'); context.drawImage(img, 0, 0, width, height); return context.getImageData(0, 0, width, height).data; };
  const one = pixels(a), two = pixels(b);
  let changed = 0;
  for (let i = 0; i < one.length; i += 4) if (Math.max(Math.abs(one[i] - two[i]), Math.abs(one[i + 1] - two[i + 1]), Math.abs(one[i + 2] - two[i + 2])) > 32) changed += 1;
  return Math.round(1000 * changed / (width * height)) / 1000;
}

const UNPAINT_TEXT = '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; -webkit-text-stroke-color: transparent !important; text-decoration-color: transparent !important; } svg text, svg tspan { fill: transparent !important; stroke: transparent !important; }';

/**
 * What stands in the way of reading the page as it is now laid out: lines over lines, lines cut off,
 * runs squeezed into a few letters' width, text painted too small, and (from a screenshot taken with the
 * text unpainted) lines that cannot be told from the picture behind them.
 */
export async function readLegibility(browser, page, { maxCutSize = 72 } = {}) {
  const boxes = await page.evaluate(textBoxes, { letters: true });
  const lines = linesToSample(boxes);
  let unreadable = [];
  let edge = [];
  let covered = [];
  const candidates = edgeText(boxes);
  if (lines.length) {
    // Twice: with the letters' shadows and without. A dark shadow under light letters is ground that helps;
    // a glow in the letters' own colour is not ground at all. A line counts when neither picture clears it.
    const grounds = [];
    let bare = null;
    const plain = await page.screenshot({ fullPage: true, type: 'jpeg', quality: 85, animations: 'disabled' }).then((shot) => 'data:image/jpeg;base64,' + shot.toString('base64')).catch(() => null);
    const sampler = await browser.newPage();
    try {
      for (const extra of ['', ' *, *::before, *::after { text-shadow: none !important; }']) {
        const style = await page.addStyleTag({ content: UNPAINT_TEXT + extra });
        const shot = await page.screenshot({ fullPage: true, type: 'jpeg', quality: 85, animations: 'disabled' }).catch(() => null);
        await style.evaluate((node) => node.remove());
        if (shot) { bare = 'data:image/jpeg;base64,' + shot.toString('base64'); grounds.push(await sampler.evaluate(groundsBehind, [bare, lines, plain])); }
        if (shot && extra && candidates.length) { const shown = await sampler.evaluate(edgesShown, [bare, candidates]); edge = candidates.filter((_, i) => shown[i]).map(({ text, edge: side, y }) => ({ text, edge: side, y })); }
      }
    } finally { await sampler.close(); }
    if (grounds.length === 2) unreadable = unreadableText(lines, lines.map((_, i) => (grounds[0][i] && grounds[1][i] ? (grounds[0][i].low <= grounds[1][i].low ? grounds[0][i] : grounds[1][i]) : null)));
    // Hidden in both pictures (a shadow that shows where the letters do not is still something to read by).
    const least = (a, b) => ({ ...(a.hidden <= b.hidden ? a : b), struck: (a.struck ?? []).filter((index) => (b.struck ?? []).includes(index)) });
    const hidden = grounds.length === 2 ? coveredText(lines, lines.map((_, i) => (grounds[0][i] && grounds[1][i] ? least(grounds[0][i], grounds[1][i]) : null))) : [];
    if (hidden.length) { const shown = await page.evaluate(coveringShown, hidden); covered = hidden.filter((_, i) => shown[i]).map(({ text, hidden: share, letters, y }) => ({ text, hidden: share, ...(letters ? { letters } : {}), y })); }
  }
  const stranded = await page.evaluate(strandedMarks).catch(() => []);
  return { collisions: collidingText(boxes), legibility: { cut: cutText(boxes, { maxSize: maxCutSize }), squeezed: squeezedText(boxes), tiny: tinyText(boxes), unreadable, covered, edge, placeholder: placeholderText(boxes), stranded } };
}

/** Loads a page at the wide width, scrolls it with motion allowed, then measures it with motion reduced. */
async function measureWide(browser, url, width, { declineConsent = false, scene = false, legibility = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    // Every animation that starts, from the first paint on: an arrival that plays once at load is over before
    // the scroll below begins, and sprint sites that recorded one were told it never ran.
    await page.addInitScript(() => { window.__animationsStarted = []; document.addEventListener('animationstart', (event) => { if (event.animationName) window.__animationsStarted.push(event.animationName); }, true); });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => page.waitForTimeout(3000));
    if (declineConsent) {
      if (isBotWall(await page.title(), await page.evaluate(() => document.body?.innerText ?? ''))) throw Error('a bot wall answered instead of the site');
      for (const frame of page.frames()) {
        const button = frame.locator('button, [role="button"], a, input[type="button"], input[type="submit"]').filter({ hasText: DECLINE }).first();
        if (await button.count().catch(() => 0) && await button.isVisible().catch(() => false)) { await button.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(600); break; }
      }
    }
    // Motion first, with motion allowed: the most animations running while the visitor scrolls through.
    const motion = await page.evaluate(async () => {
      const height = document.documentElement.scrollHeight;
      let most = 0;
      const names = new Set(window.__animationsStarted ?? []);
      for (let y = 0; y < height; y += 600) {
        scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 100));
        const running = document.getAnimations();
        most = Math.max(most, running.length);
        for (const animation of running) if (animation.animationName || animation.id) names.add(animation.animationName || animation.id);
      }
      scrollTo(0, 0);
      // What an impression site must carry, read while motion is allowed (a pinned scene is an ordinary block under reduced motion).
      const vh = innerHeight;
      const pinnedScenes = [...document.querySelectorAll('body *')].filter((el) => {
        if (getComputedStyle(el).position !== 'sticky') return false;
        const stage = el.getBoundingClientRect();
        const track = el.parentElement?.getBoundingClientRect();
        return stage.height >= vh * 0.8 && track && track.height >= vh * 1.8;
      }).length + document.querySelectorAll('.pin-spacer').length;
      const firstStage = [...document.querySelectorAll('body *')].find((el) => {
        if (getComputedStyle(el).position !== 'sticky') return false;
        const stage = el.getBoundingClientRect();
        const track = el.parentElement?.getBoundingClientRect();
        return stage.height >= vh * 0.8 && track && track.height >= vh * 1.8;
      });
      const trackBox = firstStage?.parentElement.getBoundingClientRect();
      const impression = {
        sceneTrack: trackBox ? {
          top: Math.round(trackBox.top + scrollY),
          height: Math.round(trackBox.height),
          stage: Math.round(firstStage.getBoundingClientRect().height),
          inset: Math.round(parseFloat(getComputedStyle(firstStage).top) || 0),
        } : null,
        smoothScroll: document.documentElement.classList.contains('lenis'),
        pageTransitions: Boolean(document.querySelector("[data-interlude]")),
        pinnedScenes,
      };
      return { most, names: [...names], impression };
    });
    // How much of the screen changes through the first pinned scene: frames near its start, middle and end.
    if (scene && motion.impression.sceneTrack) {
      const { top, height: trackHeight } = motion.impression.sceneTrack;
      const frames = [];
      const over = new Map();
      for (const at of [0.08, 0.5, 0.92]) {
        await page.evaluate((y) => scrollTo(0, y), Math.round(top + (trackHeight - 900) * at));
        await page.waitForTimeout(700);
        frames.push('data:image/png;base64,' + (await page.screenshot()).toString('base64'));
        for (const pair of collidingText(await page.evaluate(textBoxes, { viewportOnly: true }))) over.set(`${pair.over}|${pair.under}`, pair);
      }
      motion.impression.sceneCollisions = [...over.values()];
      motion.impression.sceneHold = await page.evaluate(sceneHold, motion.impression.sceneTrack).catch(() => null);
      await page.evaluate(() => scrollTo(0, 0));
      const differ = await browser.newPage();
      try { motion.impression.sceneChange = Math.max(await differ.evaluate(changedFraction, [frames[0], frames[1]]), await differ.evaluate(changedFraction, [frames[1], frames[2]]), await differ.evaluate(changedFraction, [frames[0], frames[2]])); }
      finally { await differ.close(); }
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(loadPendingImages);
    const model = await page.evaluate(measurePage);
    model.width = width;
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(150);
    Object.assign(model, legibility ? await readLegibility(browser, page) : { collisions: collidingText(await page.evaluate(textBoxes)) });
    for (const section of model.sections) { section.itemRun = longestItemRun(section.itemRows); delete section.itemRows; }
    model.craft.motion = motion.most;
    model.craft.motionNames = motion.names;
    model.impression = motion.impression;
    const measured = await page.evaluate(async (images) => Promise.all(images.map((p) => new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => resolve({ ...p, natural: probe.naturalWidth });
      probe.onerror = () => resolve({ ...p, natural: 0 });
      probe.src = p.url;
    }))), photoCandidates(model.pictures, model.width));
    delete model.pictures;
    model.softPhotos = softPhotos(measured, await page.evaluate(() => devicePixelRatio));
    return model;
  } finally {
    await page.close();
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.help && options.base) options.base = await reachableBase(options.base);
  if (options.help) { console.log('Usage: npm run audit:composition -- --base <origin> --routes /,/about [--widths 1440,390] [--no-laptop] [--record AGENTS.md] [--references audit/references/references.md] [--refresh-references] [--json] [--out file] [--strict]'); return; }
  const recordFile = options.record ?? (existsSync('AGENTS.md') ? 'AGENTS.md' : null);
  if (options.record && !existsSync(options.record)) throw Error(`--record file not found: ${options.record}`);
  if (options.references && !existsSync(options.references)) throw Error(`--references file not found: ${options.references}`);
  const named = recordFile ? worldMotionNames(readFileSync(recordFile, 'utf8')) : [];
  const tier = recordFile ? motionTier(readFileSync(recordFile, 'utf8')) : null;
  const grid = recordFile ? layoutGrid(readFileSync(recordFile, 'utf8')) : null;
  const headerChoice = recordFile ? headerKind(readFileSync(recordFile, 'utf8')) : null;
  const sourced = recordFile ? worldSources(readFileSync(recordFile, 'utf8')) !== null : false;
  const sources = options.references ? selectedSources(readFileSync(options.references, 'utf8')) : [];
  const ran = new Set();
  // The same browser lookup as audit:ui: the site's own @playwright/test first, then Baseline's.
  let chromium;
  for (const base of [path.join(process.cwd(), 'package.json'), import.meta.url]) { try { ({ chromium } = createRequire(base)('@playwright/test')); break; } catch { /* try the next location */ } }
  if (!chromium) throw Error('audit:composition needs @playwright/test and an installed Chromium (npx playwright install chromium).');
  const browser = await chromium.launch();
  const wide = Math.max(...options.widths);
  const narrow = Math.min(...options.widths);
  const results = [];
  const references = [];
  try {
    // The selected references, measured the same way at the same width (their live pages, consent declined).
    // A reference's live page is measured once and kept beside the references file: every later run reuses the
    // numbers (each pass used to spend 20 to 30 seconds on the network). --refresh-references measures again.
    const cacheFile = options.references ? path.join(path.dirname(options.references), 'reference-measures.json') : null;
    let cache = {};
    if (cacheFile && existsSync(cacheFile) && !options.refreshReferences) { try { cache = JSON.parse(readFileSync(cacheFile, 'utf8')); } catch { cache = {}; } }
    for (const source of sources) {
      const key = `${source.url} @${wide}`;
      if (cache[key]?.craft) { references.push({ ...source, craft: cache[key].craft, measured: cache[key].measured }); continue; }
      try { const craft = (await measureWide(browser, source.url, wide, { declineConsent: true })).craft; cache[key] = { craft, measured: new Date().toISOString().slice(0, 10) }; references.push({ ...source, craft }); }
      catch (error) { references.push({ ...source, skipped: error.message.split('\n')[0] }); }
    }
    if (cacheFile && sources.length) writeFileSync(cacheFile, JSON.stringify(cache, null, 1) + '\n');
    const measuredRefs = references.filter((r) => r.craft).map((r) => r.craft);
    if (!options.json) {
      for (const r of references) {
        if (r.craft) console.log(`reference ${r.id} (${r.kind}) ${r.url}: ${GAP_MEASURES.map(([key]) => `${key} ${measureOf(r.craft, key)}`).join(', ')}${r.measured ? ` (measured ${r.measured}, reused; --refresh-references measures again)` : ''}`);
        else console.log(`reference ${r.id} ${r.url}: SKIPPED, ${r.skipped}`);
      }
    }
    for (const route of options.routes) {
      const model = await measureWide(browser, options.base + route, wide, { scene: tier === 'impression', legibility: true });
      for (const name of model.craft.motionNames) ran.add(name);
      if (options.laptop && wide >= 1366) {
        const laptop = await browser.newPage({ viewport: { width: 1366, height: 768 } });
        await laptop.goto(options.base + route, { waitUntil: 'networkidle' }).catch(() => laptop.waitForTimeout(3000));
        model.laptop = await laptop.evaluate(() => { const h1 = document.querySelector('h1'); return { width: innerWidth, viewportHeight: innerHeight, h1Bottom: h1 ? Math.round(h1.getBoundingClientRect().top + Math.min(h1.getBoundingClientRect().height, 40)) : null }; });
        await laptop.emulateMedia({ reducedMotion: 'reduce' });
        await laptop.evaluate(loadPendingImages);
        await laptop.evaluate(() => scrollTo(0, 0));
        await laptop.waitForTimeout(150);
        Object.assign(model.laptop, await readLegibility(browser, laptop));
        await laptop.close();
      }
      if (narrow !== wide) {
        const phone = await browser.newPage({ viewport: { width: narrow, height: 844 } });
        await phone.goto(options.base + route, { waitUntil: 'networkidle' }).catch(() => phone.waitForTimeout(3000));
        model.narrow = await phone.evaluate(() => {
          const h1 = document.querySelector('h1');
          const r = h1?.getBoundingClientRect();
          const hero = h1?.closest('section') ?? document.querySelector('main section');
          const hasHeroPhoto = Boolean(hero && [...hero.querySelectorAll('img')].some((img) => img.getBoundingClientRect().height >= innerHeight * 0.5));
          return {
            width: innerWidth,
            viewportHeight: innerHeight,
            h1Top: r ? Math.round(r.top) : null,
            h1Bottom: r ? Math.round(r.top + Math.min(r.height, 40)) : null,
            hasHeroPhoto,
          };
        });
        await phone.emulateMedia({ reducedMotion: 'reduce' });
        await phone.evaluate(loadPendingImages);
        await phone.evaluate(() => scrollTo(0, 0));
        await phone.waitForTimeout(150);
        Object.assign(model.narrow, await readLegibility(browser, phone, { maxCutSize: 200 }));
        await phone.close();
      }
      const findings = assessComposition(model);
      const against = assessAgainst(model.craft, measuredRefs, { studio: route === '/' });
      results.push({ route, model, findings, against });
      if (!options.json) {
        console.log(formatRoute(route, model, findings));
        if (against.length) console.log(formatAgainst(against, measuredRefs.length));
      }
    }
  } finally {
    await browser.close();
  }
  const worldMotion = assessWorldMotion(named, ran);
  const impression = assessImpression(tier, results.map((r) => r.model.impression).filter(Boolean));
  const layout = assessLayoutGrid(grid, results.map((r) => r.model.gridPlacements));
  const headerFinding = assessHeader(headerChoice, results.map((r) => r.model.header));
  const all = results.flatMap((r) => r.findings).concat(worldMotion ? [worldMotion] : [], impression ? [impression] : [], layout ? [layout] : [], headerFinding ? [headerFinding] : []);
  const floorList = floorCodes(sourced);
  const floor = all.filter((f) => floorList.includes(f.code)).length;
  const advisory = all.length - floor;
  const report = { routes: results, site: [worldMotion, impression, layout, headerFinding].filter(Boolean), named, tier, grid, header: headerChoice, references };
  if (options.json) console.log(JSON.stringify(report, null, 2));
  if (options.out) writeFileSync(options.out, JSON.stringify(report, null, 2));
  if (!options.json) {
    if (worldMotion) console.log(`[world-motion] ${worldMotion.message}`);
    if (impression) console.log(`[impression-motion] ${impression.message}`);
    else if (tier === 'impression') console.log('Motion Tier impression: smoothed scroll, moving page changes and a pinned scene are present.');
    else if (named.length && !worldMotion) console.log(`World › Motion: ${named.map((n) => `\`${n}\``).join(', ')} ran.`);
    if (headerFinding) console.log(`[header-world] ${headerFinding.message}`);
    if (layout) console.log(`[layout-grid] ${layout.message}`);
    else if (grid === 'columns') console.log(`Layout Grid columns: ${results.map((r) => `${r.route} ${r.model.gridPlacements} placed grid${r.model.gridPlacements === 1 ? '' : 's'}`).join(', ')}.`);
    console.log(`Composition audit: ${floor} floor finding${floor === 1 ? '' : 's'} (${floorList.join(', ')}: fix them), ${advisory} advisory, on ${results.length} route${results.length === 1 ? '' : 's'}. See site-art-direction/SKILL.md and site-art-direction/references/distinctive-direction.md.`);
    if (references.length) console.log('The measures against the references are what the page still has to build to reach their level; they go to the Stage 5 comparison (new-site-workflow/references/impeccable-passes.md).');
  }
  if (floor || (options.strict && advisory)) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
