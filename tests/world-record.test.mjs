import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hasWorldBlock, tactileLane, validateWorld, worldMotionNames, WORLD_BAR } from '../scripts/check-art-direction.mjs';

// A neutral brief: a beekeeper who sells honey at the market.
const inventory = 'frame of comb; smoker; jar; lid paper; veil; hive record card; harvest label; market price board; wax; kraft paper; queen dot; batch stamp';
const record = ({ world = true, inventoryList = inventory, motion = '`stamp-lands`: the batch stamp on the label; `route-draws`: the flight path; `lid-twists`: the jar lid on hover', decisions = 3 } = {}) => [
  '# Site', '', '## Art Direction Record', '- **Aesthetic Lane:** Atelier & Craft — the hive as a workshop',
  ...(world ? [
    '- **World:**',
    '  - Source object: the harvest label the beekeeper already stamps by hand',
    `  - Inventory: ${inventoryList}`,
    '  - Objects: home: label hero, hive cards, price board; honeys: jars on a shelf',
    '  - Surfaces: kraft paper with grain; wax with a hexagon edge',
    '  - Type: stamped condensed display; book face; mono for batch codes; display 128px',
    `  - Motion: ${motion}`,
    '  - Photographs: in jar-label windows, warm tone',
    '  - Feature: a honey finder that suggests a jar from taste and use, built from the batch records',
  ] : []),
  '- **Decisions:**',
  ...['Look. Easy: cream ground and one amber accent. Ours: kraft label with a batch stamp',
    'Feature. Easy: a contact form. Ours: a honey finder from the batch records',
    'Content. Easy: a list of products. Ours: each batch with its hive and month'].slice(0, decisions).map(line => `  - ${line}`),
  '', '## Next section',
].join('\n');

test('a complete world and three decisions pass', () => {
  assert.deepEqual(validateWorld(record()), []);
});

test('decisions are required while an omitted world block passes cleanly for stark utility or bespoke sites', () => {
  assert.deepEqual(validateWorld(record({ world: false })), []);
  assert.match(validateWorld(record({ decisions: 1 })).join('\n'), /Decisions: 1 entry with "Easy: … Ours: …"; write at least 3/);
});

test('a world block under 3 inventory items or with a placeholder part fails; descriptive motion with zero CSS keyframes passes', () => {
  assert.match(validateWorld(record({ inventoryList: 'jar; smoker' })).join('\n'), new RegExp(`lists 2 things; list at least ${WORLD_BAR.inventory}`));
  assert.deepEqual(validateWorld(record({ inventoryList: 'jar; smoker; veil' })), []);
  assert.deepEqual(validateWorld(record({ motion: 'none — static utilitarian directory' })), []);
  assert.match(validateWorld(record().replace('in jar-label windows, warm tone', '<the frames>')).join('\n'), /"Photographs" needs a concrete value/);
});

test('the world block is read only inside the record section', () => {
  const outside = record({ world: false }).replace('## Next section', '## Next section\n- **World:**\n  - Source object: elsewhere');
  assert.deepEqual(validateWorld(outside), []);
  assert.deepEqual(worldMotionNames(record().replace('## Next section', '## Next section\n- **World:**\n  - Motion: `outside-anim`: ignored')), ['stamp-lands', 'route-draws', 'lid-twists']);
});

test('the motion names are read from the record for the composition audit', () => {
  assert.deepEqual(worldMotionNames(record()), ['stamp-lands', 'route-draws', 'lid-twists']);
  assert.deepEqual(worldMotionNames(record({ world: false })), []);
});

test('only the motions the line describes are promised; the starter\'s own words are never counted', () => {
  // The form design sprints wrote: world motions, then the page transition, the arrival attribute and the scroll library.
  const mixed = '`dial-sweep`: the bezel turns; `stamp-lands`: the age stamp on the door sheet (`CLUB`); `ticket-rises`: the slips enter with `animation-timeline`; plus `curtain` between pages with `data-arrive`, `Lenis` on a desktop, all inside `prefers-reduced-motion`';
  assert.deepEqual(worldMotionNames(record({ motion: mixed })), ['dial-sweep', 'stamp-lands', 'ticket-rises']);
  assert.deepEqual(validateWorld(record({ motion: mixed })), []);
  // Names followed by a bracket are the same form.
  assert.deepEqual(worldMotionNames(record({ motion: '`needle-settles` (the gauge needle), `pipe-draws` (the copper run), `stamp-lands` (the Saturday stamp). Native scroll, no `Lenis`, transition `lift`' })), ['needle-settles', 'pipe-draws', 'stamp-lands']);
  // Any described animations are extracted while plain/scripted motion descriptions also validate cleanly.
  assert.deepEqual(worldMotionNames(record({ motion: '`lift`: between pages; `stamp-lands`: the stamp; `route-draws`: the path; `lid-twists`: the lid' })), ['stamp-lands', 'route-draws', 'lid-twists']);
  assert.deepEqual(validateWorld(record({ motion: 'WebGL shader scene plus native scroll navigation' })), []);
  // An older record that only lists names keeps every one of them.
  assert.deepEqual(worldMotionNames(record({ motion: '`stamp-lands`, `route-draws` and `lid-twists`' })), ['stamp-lands', 'route-draws', 'lid-twists']);
});

test('the motion tier is a recorded decision including custom motion architectures', async () => {
  const { motionTier, validateMotionTier, MOTION_TIERS } = await import('../scripts/check-art-direction.mjs');
  assert.deepEqual([...MOTION_TIERS], ['task', 'editorial', 'impression', 'custom']);
  const withTier = (line) => record().replace('- **World:**', `${line}\n- **World:**`);
  const impression = withTier('- **Motion Tier:** impression — "We want a site that strikes from the first second"');
  assert.equal(motionTier(impression), 'impression');
  assert.deepEqual(validateMotionTier(impression, { required: true }), []);
  const custom = withTier('- **Motion Tier:** custom — "Fixed 2.5D multi-plane viewport stage with clip-path scene wipes"');
  assert.equal(motionTier(custom), 'custom');
  assert.deepEqual(validateMotionTier(custom, { required: true }), []);
  // A new direction must record it when required; omitting the line stays valid when optional.
  assert.equal(motionTier(record()), null);
  assert.match(validateMotionTier(record(), { required: true }).join('\n'), /Motion Tier: add the line/);
  assert.deepEqual(validateMotionTier(record()), []);
  // Another word, or no reason, fails whenever the line is there.
  assert.equal(motionTier(withTier('- **Motion Tier:** lively')), 'invalid');
  assert.match(validateMotionTier(withTier('- **Motion Tier:** lively')).join('\n'), /first word must be task, editorial, impression or custom/);
  assert.match(validateMotionTier(withTier('- **Motion Tier:** task')).join('\n'), /quote the client's words or rationale/);
  assert.match(validateMotionTier(withTier('- **Motion Tier:** task — <the client\'s words>')).join('\n'), /quote the client's words or rationale/);
  // The line is read only inside the record section.
  assert.equal(motionTier(record().replace('## Next section', '## Next section\n- **Motion Tier:** impression — outside the record')), null);
});

test('the layout grid accepts columns, intrinsic, and freeform arrangements', async () => {
  const { layoutGrid, validateLayoutGrid, LAYOUT_GRIDS } = await import('../scripts/check-art-direction.mjs');
  assert.deepEqual([...LAYOUT_GRIDS], ['columns', 'intrinsic', 'freeform']);
  const withGrid = (line) => record().replace('- **World:**', `${line}\n- **World:**`);
  const columns = withGrid('- **Layout Grid:** columns — batch labels in 1–3, text from line 4, jars from line 8');
  assert.equal(layoutGrid(columns), 'columns');
  assert.deepEqual(validateLayoutGrid(columns, { required: true }), []);
  const intrinsic = withGrid('- **Layout Grid:** intrinsic — every page is the price list or one reading column');
  assert.equal(layoutGrid(intrinsic), 'intrinsic');
  assert.deepEqual(validateLayoutGrid(intrinsic, { required: true }), []);
  const freeform = withGrid('- **Layout Grid:** freeform — full-bleed fixed 16:9 parallax viewport with Z-sandwiched title');
  assert.equal(layoutGrid(freeform), 'freeform');
  assert.deepEqual(validateLayoutGrid(freeform, { required: true }), []);
  // Omitting the line stays valid when optional.
  assert.equal(layoutGrid(record()), null);
  assert.match(validateLayoutGrid(record(), { required: true }).join('\n'), /Layout Grid: add the line/);
  assert.deepEqual(validateLayoutGrid(record()), []);
  // Another word, no detail, a placeholder, or columns without a column number fails whenever the line is there.
  assert.equal(layoutGrid(withGrid('- **Layout Grid:** bento')), 'invalid');
  assert.match(validateLayoutGrid(withGrid('- **Layout Grid:** bento')).join('\n'), /first word must be columns, intrinsic or freeform/);
  assert.match(validateLayoutGrid(withGrid('- **Layout Grid:** columns')).join('\n'), /where the pieces start, by column/);
  assert.match(validateLayoutGrid(withGrid('- **Layout Grid:** intrinsic — <why>')).join('\n'), /why the pages need no column grid/);
  assert.match(validateLayoutGrid(withGrid('- **Layout Grid:** freeform — <how>')).join('\n'), /how the freeform layout is structured/);
  const missingColumnError = validateLayoutGrid(withGrid('- **Layout Grid:** columns — labels on the left, text beside them')).join('\n');
  assert.match(missingColumnError, /by column number/);
  assert.doesNotMatch(missingColumnError, /labels in 1–3|line 4/, 'Layout Grid guidance must not bias sites toward one stock 1-3 / 4-12 rail');
  // The line is read only inside the record section.
  assert.equal(layoutGrid(record().replace('## Next section', '## Next section\n- **Layout Grid:** columns — outside the record 1–3')), null);
});

test('the header accepts archetypes, world, minimal, overlay, and none', async () => {
  const { headerKind, validateHeader, HEADER_KINDS } = await import('../scripts/check-art-direction.mjs');
  assert.deepEqual([...HEADER_KINDS], ['capsule', 'hairline', 'bar', 'world', 'minimal', 'overlay', 'none']);
  const withHeader = (line) => record().replace('- **World:**', `${line}\n- **World:**`);
  const world = withHeader('- **Header:** world — the market price board, chalk on slate, with the stall\'s opening days');
  assert.equal(headerKind(world), 'world');
  assert.deepEqual(validateHeader(world, { required: true }), []);
  assert.deepEqual(validateHeader(withHeader('- **Header:** hairline — the label is printed matter, so the masthead is a ruled line'), { required: true }), []);
  assert.deepEqual(validateHeader(withHeader('- **Header:** minimal — plain single-line text links above the index table'), { required: true }), []);
  assert.deepEqual(validateHeader(withHeader('- **Header:** overlay — hidden at scroll zero, reveals corner actions after scroll'), { required: true }), []);
  assert.deepEqual(validateHeader(withHeader('- **Header:** none — frameless poster cover opening into direct schedule'), { required: true }), []);
  // Omitting the line stays valid when optional.
  assert.equal(headerKind(record()), null);
  assert.match(validateHeader(record(), { required: true }).join('\n'), /Header: add the line/);
  assert.deepEqual(validateHeader(record()), []);
  // Another word, or no detail, fails whenever the line is there.
  assert.equal(headerKind(withHeader('- **Header:** glass')), 'invalid');
  assert.match(validateHeader(withHeader('- **Header:** glass')).join('\n'), /first word must be capsule, hairline, bar, world, minimal, overlay or none/);
  assert.match(validateHeader(withHeader('- **Header:** world')).join('\n'), /name the thing from the inventory/);
  assert.match(validateHeader(withHeader('- **Header:** bar — <why>')).join('\n'), /say why this archetype fits/);
});

test('a new direction names the photographs and saved pictures its world is taken from', async () => {
  const { validateSources, worldSources, SOURCE_BAR } = await import('../scripts/check-art-direction.mjs');
  assert.deepEqual({ ...SOURCE_BAR }, { total: 4, client: 2, world: 2 });
  const withSources = (line) => record().replace('  - Inventory:', `  - Sources: ${line}\n  - Inventory:`);
  const four = '`src/assets/photos/hives.jpg`: painted hive boxes → the numbered ground; `src/assets/photos/jars.jpg`: jars on a shelf → the product row; `audit/world/12-smoker.jpg`: a tin smoker → the display lettering; `audit/world/34-comb.jpg`: a frame of comb → the edge';
  const files = ['src/assets/photos/hives.jpg', 'src/assets/photos/jars.jpg', 'audit/world/12-smoker.jpg', 'audit/world/34-comb.jpg'];
  const exists = (file) => files.includes(file);
  assert.deepEqual(worldSources(withSources(four)), files);
  assert.deepEqual(validateSources(withSources(four), { required: true, exists }), []);
  // An older record without the line stays valid; a new direction must write it.
  assert.equal(worldSources(record()), null);
  assert.deepEqual(validateSources(record()), []);
  assert.match(validateSources(record(), { required: true }).join('\n'), /add "  - Sources: `<file>`/);
  // A file that is not in the site is named, whenever the line is there.
  assert.match(validateSources(withSources(four), { exists: (file) => file !== 'audit/world/34-comb.jpg' }).join('\n'), /Sources names `audit\/world\/34-comb\.jpg`, which is not in the site/);
  // Two of the client's photographs and two saved pictures are the least.
  const clientOnly = '`src/assets/photos/hives.jpg`: boxes → ground; `src/assets/photos/jars.jpg`: jars → row; `src/assets/photos/veil.jpg`: a veil → frame; `src/assets/photos/market.jpg`: the stall → hero';
  assert.match(validateSources(withSources(clientOnly), { exists: () => true }).join('\n'), /names 4 of the client's photographs and 0 saved pictures under audit\/world\//);
  // Windows separators and a leading ./ are read as the same path; words in backticks without an extension are not files.
  assert.deepEqual(worldSources(withSources('`.\\src\\assets\\a.jpg`: x → y; `audit/world/b.png`: the `enamel` sign → z')), ['src/assets/a.jpg', 'audit/world/b.png']);
  // Contact sheets and face specimen sheets cannot stand in for downloaded world photographs in Sources.
  const sheetCheat = '`src/assets/photos/hives.jpg`: a -> b; `src/assets/photos/jars.jpg`: c -> d; `audit/world/search-a-hive.png`: contact sheet -> ground; `audit/world/faces-1.png`: specimen -> type';
  const sheetErrors = validateSources(withSources(sheetCheat), { required: true, exists: () => true }).join('\n');
  assert.match(sheetErrors, /Sources cites generated sheets `audit\/world\/search-a-hive\.png`, `audit\/world\/faces-1\.png` instead of saved photographs/);
  assert.match(sheetErrors, /and 0 saved pictures under audit\/world\//);
});

test('a new direction chooses its display face from a specimen sheet', async () => {
  const { displayFace, validateFaces } = await import('../scripts/check-art-direction.mjs');
  const withType = (value) => record().replace('- **World:**', `- **Typography Pairing:** ${value}\n- **World:**`);
  const sheet = '# Faces looked at\n\n## Sheet 1: stencil, "Miel du plateau"\n\n- Stardos Stencil (`stardos-stencil`): display, OFL-1.1\n- Tektur (`tektur`): display, OFL-1.1, variable\n';
  assert.equal(displayFace(withType('Display: Tektur Variable (cut like the hive numbers), Body: Work Sans, Utility: Tektur')), 'Tektur');
  assert.equal(displayFace(withType('Display: "Stardos Stencil", Body: Work Sans')), 'Stardos Stencil');
  assert.equal(displayFace(record()), null);
  assert.deepEqual(validateFaces(withType('Display: Tektur Variable, Body: Work Sans'), { required: true, facesText: sheet }), []);
  // No sheet yet: a new direction is told to make one; an older site is left alone.
  assert.match(validateFaces(withType('Display: Tektur, Body: Work Sans'), { required: true }).join('\n'), /no specimen sheet yet\. Run npm run design:world -- faces/);
  assert.deepEqual(validateFaces(withType('Display: Tektur, Body: Work Sans')), []);
  // A face that is on no sheet is named, with the command that puts it on one.
  assert.match(validateFaces(withType('Display: Bodoni Moda (from the dial), Body: Archivo'), { required: true, facesText: sheet }).join('\n'), /the display face "Bodoni Moda" is on no specimen sheet.*--include "Bodoni Moda"/);
});

test('a third voice is chosen from a specimen sheet too, or left out', async () => {
  const { thirdFace, validateFaces } = await import('../scripts/check-art-direction.mjs');
  const withType = (value) => record().replace('- **World:**', `- **Typography Pairing:** ${value}\n- **World:**`);
  const sheet = '# Faces looked at\n\n## Sheet 1: stencil, "Miel du plateau"\n\n- Tektur (`tektur`): display, OFL-1.1, variable\n\n## Sheet 2: typewriter, "N° 0041"\n\n- Cutive Mono (`cutive-mono`): monospace, OFL-1.1\n';
  assert.equal(thirdFace(withType('Display: Tektur, Body: Work Sans, Utility: IBM Plex Mono (dates, prices)')), 'IBM Plex Mono');
  assert.equal(thirdFace(withType('Display: Tektur, Body: Work Sans; Mono: "Cutive Mono"')), 'Cutive Mono');
  assert.equal(thirdFace(withType('Display: Tektur, Body: Work Sans')), null);
  assert.equal(thirdFace(withType('Display: Tektur, Body: Work Sans, Utility: none')), null);
  // A sentence that says there is none names no family, and the reading face used for labels is not a third voice.
  assert.equal(thirdFace(withType('Display: Tektur, Body: Work Sans. No third voice: labels are set in the reading face')), null);
  assert.equal(thirdFace(withType('Display: Tektur, Body: Work Sans; pas de Utility: les étiquettes restent en Work Sans')), null);
  assert.equal(thirdFace(withType('Display: Tektur, Body: Work Sans, Labels: Work Sans')), null);
  assert.deepEqual(validateFaces(withType('Display: Tektur, Body: Work Sans, Utility: Cutive Mono'), { required: true, facesText: sheet }), []);
  // The display face used again for labels is not a third voice.
  assert.deepEqual(validateFaces(withType('Display: Tektur, Body: Work Sans, Utility: Tektur'), { required: true, facesText: sheet }), []);
  const errors = validateFaces(withType('Display: Tektur, Body: Work Sans, Utility: IBM Plex Mono'), { required: true, facesText: sheet });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /the third voice "IBM Plex Mono" is on no specimen sheet.*Name that picture.*remove the third voice and set the labels in the reading face/);
});

test('backticked CSS selectors are not treated as placeholders and greenfield sites with no client photos may cite 4 audit/world pictures', async () => {
  const { validateRecord, validateSources, validateWorld } = await import('../scripts/check-art-direction.mjs');
  const fullRecord = record({
    motion: '`stamp-lands`: the batch stamp; `route-draws`: the flight path; `lid-twists`: the jar lid',
  })
    .replace('- **Aesthetic Lane:**', '- **Narrative Metaphor:** Stamped harvest board\n- **Typography Pairing:** Display: Georgia, Body: Georgia\n- **Token Physics:**\n  - Canvas: brushed steel (`[data-ground="dark-plate"]`)\n  - Action/Accent: vermilion\n  - Borders: crisp 1px lines\n  - Spatial Density: compact\n- **Site Anti-Patterns:** pale cream clutter; generic shadows\n- **Aesthetic Lane:**')
    .replace('  - Surfaces: kraft paper with grain; wax with a hexagon edge', '  - Surfaces: kraft paper with grain; `[data-ground="dark-plate"]` slate bands');
  assert.deepEqual(validateRecord(fullRecord), []);
  assert.deepEqual(validateWorld(fullRecord), []);

  const worldOnlySources = record().replace(
    '  - Inventory:',
    '  - Sources: no client photographs; `audit/world/a.jpg`: x → y; `audit/world/b.jpg`: p → q; `audit/world/c.jpg`: r → s; `audit/world/d.jpg`: t → u\n  - Inventory:',
  );
  assert.deepEqual(validateSources(worldOnlySources, { required: true, exists: () => true }), []);
  const tooFewWorld = record().replace(
    '  - Inventory:',
    '  - Sources: no client photographs; `audit/world/a.jpg`: x → y; `audit/world/b.jpg`: p → q\n  - Inventory:',
  );
  assert.match(validateSources(tooFewWorld, { required: true, exists: () => true }).join('\n'), /save and name at least 4 pictures under audit\/world\//);
});

test('tactile lanes require World, Sources, and faces.md at Stage 4 (--require-references), while non-tactile lanes omit World cleanly', () => {
  assert.equal(tactileLane(record()), 'Atelier & Craft');
  assert.equal(tactileLane(record().replace('Atelier & Craft', 'Club & Fixture')), 'Club & Fixture');
  assert.equal(tactileLane(record().replace('Atelier & Craft', 'Technical Systems')), null);
  assert.equal(hasWorldBlock(record()), true);
  assert.equal(hasWorldBlock(record({ world: false })), false);

  assert.match(validateWorld(record({ world: false }), { requireWorld: true }).join('\n'), /lane "Atelier & Craft" requires a "- \*\*World:\*\*" block/);

  const dir = mkdtempSync(join(tmpdir(), 'world-gate-'));
  const script = fileURLToPath(new URL('../scripts/check-art-direction.mjs', import.meta.url));
  const run = () => spawnSync(process.execPath, [script, '--require-record', '--require-references'], { cwd: dir, encoding: 'utf8' });
  const row = (id, source, kind, scores, verdict) => `| ${id} | ${source} | ${kind} | ${scores.join(' | ')} | ${scores.reduce((a, b) => a + b, 0)} | ${verdict} |`;
  const refsMd = [
    '## Reference research',
    '- **Brief:** an independent woodshop building oak tables',
    '- **Traits & analogs:** stepped notch rule (joinery tally), numbered timber lots (botanical specimen), bare ink typography',
    '- **Searches:** "timber workshop case study", "furniture maker studio", "craft gallery wood"',
    '- **Judged by:** a reviewer sub-agent given only the screenshots and the card',
    '',
    '### Candidates',
    '| id | source | kind | first screen | specificity | type | photographs | composition | craft | phone | fit | total | verdict |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    row('a', 'https://one.test', 'site', [3, 3, 2, 3, 2, 3, 2, 3], 'selected'),
    row('b', 'https://two.test', 'site', [2, 2, 3, 2, 2, 2, 3, 2], 'selected'),
    row('c', 'https://three.test', 'study', [2, 2, 3, 2, 2, 3, 2, 2], 'selected'),
    row('d', 'https://four.test', 'site', [1, 1, 1, 2, 1, 2, 2, 1], 'rejected: generic template'),
    row('e', 'https://five.test', 'site', [1, 1, 1, 2, 1, 2, 2, 1], 'rejected: stock photos'),
    row('f', 'https://six.test', 'site', [1, 1, 1, 2, 1, 2, 2, 1], 'rejected: broken phone'),
    row('g', 'https://seven.test', 'site', [2, 2, 2, 2, 2, 2, 1, 1], 'rejected: wrong fit'),
    row('h', 'https://eight.test', 'site', [1, 1, 1, 2, 1, 2, 2, 1], 'rejected: weak hierarchy'),
    '',
    '### Selected',
    ...['a', 'b', 'c'].map(id => [
      `#### ${id} — source`,
      `- **Captured:** audit/references/${id}/`,
      ...(id === 'a' ? ['- **Digest:** audit/references/a/digest/digest.md — 64px display, 16px body, charcoal ink'] : []),
      '- **Idea we take:** full-bleed timber joinery register',
      '- **What we refuse:** pale grey uppercase eyebrows',
    ].join('\n')),
    '',
    '### Concepts against the bar',
    '| concept | first screen | specificity | type | photographs | composition | craft | phone | fit | total | verdict |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    '| A | 2 | 2 | 3 | 2 | 2 | 2 | 3 | 2 | 18 | chosen |',
    '| B | 1 | 1 | 1 | 2 | 1 | 2 | 2 | 1 | 11 | not chosen |',
    '',
  ].join('\n');

  try {
    for (const id of ['a', 'b', 'c']) {
      mkdirSync(join(dir, 'audit', 'references', id), { recursive: true });
      writeFileSync(join(dir, 'audit', 'references', id, 'desktop.png'), 'png');
      writeFileSync(join(dir, 'audit', 'references', id, 'phone.png'), 'png');
    }
    mkdirSync(join(dir, 'audit', 'references', 'a', 'digest'), { recursive: true });
    writeFileSync(join(dir, 'audit', 'references', 'a', 'digest', 'digest.md'), '# Digest\n');
    writeFileSync(join(dir, 'audit', 'references', 'a', 'digest', 'digest.json'), JSON.stringify({ viewport: { width: 1440, height: 900 }, type: [{ family: 'Tektur', size: '64px' }], ink: [{ hex: '#141414' }], fill: [{ hex: '#f4f0e8' }] }));
    writeFileSync(join(dir, 'audit', 'references', 'references.md'), refsMd);

    // 1. Stage 4 (--require-references) requires Motion Tier, while --require-record alone stays backwards-compatible.
    const techRecordWithoutTier = [
      '## Art Direction Record',
      '- **Aesthetic Lane:** Technical Systems — crisp utility schedule',
      '- **Narrative Metaphor:** Instrument specification sheet',
      '- **Typography Pairing:** Display: Tektur, Body: Work Sans',
      '- **Token Physics:**',
      '  - Canvas: stark cool grey',
      '  - Action/Accent: signal blue',
      '  - Borders: 1px hairline',
      '  - Spatial Density: compact',
      '- **Site Anti-Patterns:** decorative glass cards; rounded pill chrome',
      '- **References:** audit/references/references.md',
      '- **Decisions:**',
      '  - Look. Easy: dark slate neon. Ours: daylight spec sheet',
      '  - Feature. Easy: static table. Ours: filterable timetable',
      '  - Content. Easy: marketing blurbs. Ours: live tolerances',
      '',
    ].join('\n');
    writeFileSync(join(dir, 'AGENTS.md'), techRecordWithoutTier);
    const recordOnly = spawnSync(process.execPath, [script, '--require-record'], { cwd: dir, encoding: 'utf8' });
    assert.equal(recordOnly.status, 0, '--require-record alone stays backwards-compatible without Motion Tier');
    const missingTier = run();
    assert.equal(missingTier.status, 1, '--require-references at Stage 4 must require Motion Tier');
    assert.match(missingTier.stderr, /Motion Tier: add the line/);

    const techRecord = techRecordWithoutTier.replace(
      '- **References:** audit/references/references.md',
      '- **Motion Tier:** task — "Operators scan live tolerances directly without scroll choreography"\n- **References:** audit/references/references.md',
    );
    writeFileSync(join(dir, 'AGENTS.md'), techRecord);
    assert.equal(run().status, 0, 'non-tactile lane without World passes with Motion Tier and valid digest.json');

    // 2. Tactile lane omitting World fails at Stage 4.
    writeFileSync(join(dir, 'AGENTS.md'), techRecord.replace('Technical Systems — crisp utility schedule', 'Atelier & Craft — woodshop bench'));
    const noWorld = run();
    assert.equal(noWorld.status, 1);
    assert.match(noWorld.stderr, /lane "Atelier & Craft" requires a "- \*\*World:\*\*" block/);
    assert.match(noWorld.stderr, /World: add "  - Sources:/);
    assert.match(noWorld.stderr, /Type: no specimen sheet yet/);

    // 3. Tactile lane with World, existing Sources, and faces.md passes cleanly.
    mkdirSync(join(dir, 'audit', 'world'), { recursive: true });
    for (const f of ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg']) writeFileSync(join(dir, 'audit', 'world', f), 'jpg');
    writeFileSync(join(dir, 'audit', 'world', 'search-a-plane.png'), 'png');
    writeFileSync(join(dir, 'audit', 'world', 'faces.md'), '# Faces looked at\n\n## Sheet 1: stencil, "Oak"\n\n- Tektur (`tektur`): display, OFL-1.1\n');
    const tactileComplete = techRecord
      .replace('Technical Systems — crisp utility schedule', 'Atelier & Craft — woodshop bench')
      .replace('- **Decisions:**', [
        '- **World:**',
        '  - Source object: stamped timber tag',
        '  - Sources: no client photographs; `audit/world/a.jpg`: plane -> edge; `audit/world/b.jpg`: chisel -> divider; `audit/world/c.jpg`: bench -> ground; `audit/world/d.jpg`: tag -> card',
        '  - Inventory: block plane; mortise chisel; timber tag',
        '  - Objects: home: timber tag hero, ledger table',
        '  - Surfaces: oiled oak and slate',
        '  - Type: Tektur stencil display; Work Sans body',
        '  - Motion: `tag-settles`: timber tag on scroll',
        '  - Photographs: framed in joinery borders',
        '  - Feature: table sizing calculator from real plank stock',
        '- **Decisions:**',
      ].join('\n'));
    writeFileSync(join(dir, 'AGENTS.md'), tactileComplete);
    const passTactile = run();
    assert.equal(passTactile.status, 0, passTactile.stderr);

    // 4. Settled Treatments exemplar + optional ### Anti-references end-to-end CLI verification.
    mkdirSync(join(dir, 'src', 'components'), { recursive: true });
    mkdirSync(join(dir, 'audit', 'settled'), { recursive: true });
    mkdirSync(join(dir, 'audit', 'references', 'd'), { recursive: true });
    writeFileSync(join(dir, 'src', 'components', 'FixtureRow.astro'), '<div class="fixture-row"></div>\n');
    writeFileSync(join(dir, 'audit', 'settled', 'fixture-row-390.png'), 'png');
    writeFileSync(join(dir, 'audit', 'settled', 'fixture-row-1440.png'), 'png');
    writeFileSync(join(dir, 'audit', 'settled', 'fixture-row-avoid.png'), 'png');
    writeFileSync(join(dir, 'audit', 'references', 'd', 'desktop.png'), 'png');
    writeFileSync(join(dir, 'audit', 'settled', 'fixture-row.md'), [
      '# Settled: Fixture row',
      '',
      '- **Source:** `src/components/FixtureRow.astro` (`.fixture-row`)',
      '- **Tokens:** `--color-border`, `--spacing-sm`',
      '- **Do:** `audit/settled/fixture-row-390.png`, `audit/settled/fixture-row-1440.png`',
      '- **Avoid:** `audit/settled/fixture-row-avoid.png` — nested cards hid the kick-off time on phone',
      '',
      '```astro',
      '<FixtureRow match={item} />',
      '```',
      '',
    ].join('\n'));
    const refsWithAnti = refsMd.replace(
      '### Concepts against the bar',
      '### Anti-references\n#### d — generic template\n- **Captured:** audit/references/d/\n- **Why not:** equal card soup with decorative eyebrow chips\n\n### Concepts against the bar',
    );
    writeFileSync(join(dir, 'audit', 'references', 'references.md'), refsWithAnti);
    const withSettled = `${tactileComplete.trimEnd()}\n- **Settled Treatments:**\n  - Fixture row: hairline border + tabular time (owner, 2026-12-01) -> \`audit/settled/fixture-row.md\`\n`;
    writeFileSync(join(dir, 'AGENTS.md'), withSettled);
    const passSettled = run();
    assert.equal(passSettled.status, 0, passSettled.stderr);

    // Removing the Avoid screenshot fails the CLI gate with an actionable path error.
    rmSync(join(dir, 'audit', 'settled', 'fixture-row-avoid.png'));
    const failAvoid = run();
    assert.equal(failAvoid.status, 1);
    assert.match(failAvoid.stderr, /audit\/settled\/fixture-row\.md: Avoid cites `audit\/settled\/fixture-row-avoid\.png`, which does not exist on disk/);

    // 5. CLI enforces Brief vs. references when an owner candidate is present and rejects [guess] inside Art Direction Record.
    writeFileSync(join(dir, 'audit', 'settled', 'fixture-row-avoid.png'), 'png');
    const refsWithOwner = refsWithAnti.replace(
      row('h', 'https://eight.test', 'site', [1, 1, 1, 2, 1, 2, 2, 1], 'rejected: weak hierarchy'),
      row('o', 'https://owner-site.test', 'owner', [2, 2, 2, 2, 2, 2, 2, 2], 'owner'),
    );
    writeFileSync(join(dir, 'audit', 'references', 'references.md'), refsWithOwner);
    const missingReconcile = run();
    assert.equal(missingReconcile.status, 1);
    assert.match(missingReconcile.stderr, /Missing ### Brief vs\. references/);

    const refsReconciled = refsWithOwner.replace(
      '### Concepts against the bar',
      '### Brief vs. references\n- **Said:** minimal workshop site | **Shown:** dense specification sheets with strong rules | **Resolution:** keep dense spec tables with crisp dividers\n\n### Concepts against the bar',
    );
    writeFileSync(join(dir, 'audit', 'references', 'references.md'), refsReconciled);
    assert.equal(run().status, 0);

    writeFileSync(join(dir, 'AGENTS.md'), withSettled.replace('oiled oak and slate', 'oiled oak and slate [guess]'));
    const guessFail = run();
    assert.equal(guessFail.status, 1);
    assert.match(guessFail.stderr, /Unconfirmed "\[guess\]" in Art Direction Record/);

    // 6. Motion Tier: impression rejects static-only digests (including dormant 0-active ScrollTrigger) and accepts an active kinetic benchmark.
    const impressionRecord = techRecord.replace(
      '- **Motion Tier:** task — "Operators scan live tolerances directly without scroll choreography"',
      '- **Motion Tier:** impression — "Four-act kinetic showcase across arrival, centerpiece, cadence, and Flip states"',
    );
    writeFileSync(join(dir, 'AGENTS.md'), impressionRecord);
    writeFileSync(join(dir, 'audit', 'references', 'references.md'), refsMd);
    writeFileSync(
      join(dir, 'audit', 'references', 'a', 'digest', 'digest.json'),
      JSON.stringify({
        viewport: { width: 1440, height: 900 },
        type: [{ family: 'Tektur', size: '64px' }],
        ink: [{ hex: '#141414' }],
        fill: [{ hex: '#f4f0e8' }],
        motionRuntime: { libraries: ['GSAP', 'ScrollTrigger'], activeScrollTriggers: 0, pinnedStageCount: 0, cssScrollDriven: 0 },
      }),
    );
    const dormantFail = run();
    assert.equal(dormantFail.status, 1);
    assert.match(dormantFail.stderr, /Motion Tier: impression requires at least one selected live kinetic showcase benchmark/);

    writeFileSync(
      join(dir, 'audit', 'references', 'a', 'digest', 'digest.json'),
      JSON.stringify({
        viewport: { width: 1440, height: 900 },
        type: [{ family: 'Tektur', size: '64px' }],
        ink: [{ hex: '#141414' }],
        fill: [{ hex: '#f4f0e8' }],
        motionRuntime: { libraries: ['GSAP', 'ScrollTrigger', 'SplitText'], activeScrollTriggers: 9, pinnedStageCount: 1, cssScrollDriven: 0 },
      }),
    );
    const kineticPass = run();
    assert.equal(kineticPass.status, 0, kineticPass.stderr);

    // Even WITHOUT --require-references, --require-record must still enforce Sources when a World block is declared
    // and must enforce audit/references/references.md when Motion Tier is impression.
    const runRecordOnly = () =>
      spawnSync(process.execPath, [script, '--require-record'], { cwd: dir, encoding: 'utf8' });

    assert.equal(runRecordOnly().status, 0, 'valid impression record passes --require-record');

    // Removing audit/references/references.md must fail --require-record when Motion Tier is impression.
    rmSync(join(dir, 'audit', 'references', 'references.md'));
    const impressionMissingRefs = runRecordOnly();
    assert.equal(impressionMissingRefs.status, 1);
    assert.match(impressionMissingRefs.stderr, /references\.md/);
    writeFileSync(join(dir, 'audit', 'references', 'references.md'), refsMd);

    // Declaring a World block without a Sources list must fail --require-record (even without --require-references).
    const worldNoSources = record({ world: true }).replace(
      '- **Decisions:**',
      '- **Narrative Metaphor:** Beekeepers wooden stamp bench\n- **Typography Pairing:** Display: Tektur, Body: Work Sans\n- **Token Physics:**\n  - Canvas: warm kraft paper\n  - Action/Accent: raw honey amber\n  - Borders: 1px hairline\n  - Spatial Density: balanced\n- **Site Anti-Patterns:** dark purple glass cards; generic stock hero\n- **Decisions:**',
    );
    writeFileSync(join(dir, 'AGENTS.md'), worldNoSources);
    const worldMissingSources = runRecordOnly();
    assert.equal(worldMissingSources.status, 1);
    assert.match(worldMissingSources.stderr, /Sources/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
