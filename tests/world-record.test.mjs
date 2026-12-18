import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWorld, worldMotionNames, WORLD_BAR } from '../scripts/check-art-direction.mjs';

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
  assert.match(validateLayoutGrid(withGrid('- **Layout Grid:** columns — labels on the left, text beside them')).join('\n'), /by column number/);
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
