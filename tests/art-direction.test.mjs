import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRecord, validateRecordDecided, validateConfirmedPreferences, settledTreatments, validateSettledExemplar, validateSettledTreatments, settledExemplarWarnings } from '../scripts/check-art-direction.mjs';

// Portable: depends only on scripts/check-art-direction.mjs and synthetic records, so
// generated and older adopting sites can run it (the root design-workflow suite cannot).
const record = `## Art Direction Record
- **Aesthetic Lane:** Custom / existing brand — evolves a dark violet identity into a confident studio presence
- **Narrative Metaphor:** Orbit — the real logo becomes a slowly turning system around the client's project.
- **Typography Pairing:** Display: Clash Display, Body: Satoshi
- **Token Physics:**
  - Canvas: deep violet night page with a raised surface and fine grain
  - Action/Accent: violet action with a rose companion for gradients and focus
  - Borders: hairline white at low opacity, generous card radius
  - Spatial Density: generous section rhythm, dense detail only inside cards
- **Site Anti-Patterns:** no repeated row-and-card skeletons; no placeholder or invented proof; no motion that ignores reduced motion
`;

test('a complete record passes, including a ban that mentions the word "placeholder"', () => {
  assert.deepEqual(validateRecord(record), []);
  assert.deepEqual(validateRecord(record.replaceAll('\n', '\r\n')), []);
});

test('the lanes for organisations, places and makers are accepted, and the optional direction fields do not break the record', () => {
  for (const lane of ['Atelier & Craft', 'Civic & Community', 'Club & Fixture']) {
    const withLane = record.replace(/- \*\*Aesthetic Lane:\*\* .+/, `- **Aesthetic Lane:** ${lane} — the visitor's own world, adapted to this site`);
    assert.deepEqual(validateRecord(withLane), [], lane);
  }
  const withIdea = record.trimEnd() + '\n- **Governing Idea:** The term\'s course catalogue: contents page first, courses as coded entries, prices as a rate card\n- **Signature Moments:** Home: one fitted line; course page: the cover at full width\n';
  assert.deepEqual(validateRecord(withIdea), []);
  assert.ok(validateRecord(record.replace(/- \*\*Aesthetic Lane:\*\* .+/, '- **Aesthetic Lane:** Craftsy Vibes — anything')).length, 'an unknown lane is still rejected');
});

test('template markers and undecided values are rejected', () => {
  const cases = {
    angleTemplate: record.replace('Orbit — the real logo becomes a slowly turning system around the client\'s project.', '<concrete visual narrative>'),
    squareTemplate: record.replace('Display: Clash Display, Body: Satoshi', 'Display: [family], Body: Satoshi'),
    tbd: record.replace('generous card radius', 'TBD'),
    barePlaceholder: record.replace('Orbit — the real logo becomes a slowly turning system around the client\'s project.', 'placeholder'),
    oneBan: record.replace('no repeated row-and-card skeletons; no placeholder or invented proof; no motion that ignores reduced motion', 'no clutter'),
    missingPhysicsField: record.replace('  - Canvas: deep violet night page with a raised surface and fine grain\n', ''),
  };
  for (const [name, markdown] of Object.entries(cases)) assert.ok(validateRecord(markdown).length, name);

  // Concrete Astro dynamic routes (`/editions/[id]/`, `[...slug]`), compound CSS selectors, and backticked
  // `<Component>` or HTML tags are accepted without relaxing real `[family]` or `<slug>` placeholders.
  const concreteSyntax = record.replace(
    'Orbit — the real logo becomes a slowly turning system around the client\'s project.',
    'Orbit — detail sheets on `/editions/[id]/` and `src/pages/posts/[...slug].astro` render `<ResponsiveImage>` and `<ClientRouter />` inside `<figure>` with `html[data-motion-ready="true"]`.',
  );
  assert.deepEqual(validateRecord(concreteSyntax), []);
});

test('a second record body pasted into a sentence is rejected, not silently ignored', () => {
  // Seen on a real site: the newer record was spliced into prose, so its heading was not at the
  // start of a line and the gate kept validating the older section at the end of the file.
  const newer = record.replace('Orbit', 'Reply badge').replace('## Art Direction Record\n', '');
  const spliced = `Before client-specific visual work,\nsave a complete \`## Art Direction Record\n\nSelected by the owner.\n\n${newer}\n## Content\n\nText.\n\n${record}`;
  const errors = validateRecord(spliced);
  assert.ok(errors.some(e => /2 record bodies/.test(e)), errors.join(' | '));
  assert.ok(errors.some(e => /pasted into a sentence/.test(e)), errors.join(' | '));
  // Mentioning the heading in prose, as the shipped AGENTS.md does, stays valid.
  assert.deepEqual(validateRecord(`Save a complete \`## Art Direction Record\` with every field.\n\n${record}`), []);
});

test('a record still marked as lane defaults is not decided; the marker elsewhere does not count', () => {
  const marked = record.replace('## Art Direction Record\n', '## Art Direction Record\n\n<!-- art-direction-record: lane defaults from design:tokens. Replace every line with this site\'s decisions, then delete this comment. -->\n\n');
  assert.deepEqual(validateRecord(marked), []);
  assert.equal(validateRecordDecided(marked).length, 1);
  assert.deepEqual(validateRecordDecided(record), []);
  assert.deepEqual(validateRecordDecided(`${record}\n## Notes\n<!-- art-direction-record: lane defaults -->\n`), []);
});

test('Settled Treatments keeps omitted and prose-only entries valid, and checks cited paths in inline or bullet form', () => {
  // Omitted and prose-only entries stay backwards-compatible.
  assert.deepEqual(settledTreatments(record), []);
  assert.deepEqual(validateSettledTreatments(record), []);

  const proseOnly = `${record.trimEnd()}\n- **Settled Treatments:** Training pills: hairline border + tabular time (owner, 2026-11-20)\n`;
  assert.deepEqual(settledTreatments(proseOnly), ['Training pills: hairline border + tabular time (owner, 2026-11-20)']);
  assert.deepEqual(validateSettledTreatments(proseOnly, { exists: () => false }), []);

  // CSS selectors and tokens in backticks are not treated as missing repo paths.
  const withTokens = `${record.trimEnd()}\n- **Settled Treatments:**\n  - Card row uses \`.card-row\` and \`--radius-card\` on \`/about/\` (owner, 2026-11-20)\n`;
  assert.deepEqual(validateSettledTreatments(withTokens, { exists: () => false }), []);

  // Missing cited audit/settled/<slug>.md fails with actionable message (inline and bullet forms).
  const inlineMissing = `${record.trimEnd()}\n- **Settled Treatments:** Schedule pills -> audit/settled/schedule-pills.md\n`;
  assert.match(
    validateSettledTreatments(inlineMissing, { exists: () => false }).join('\n'),
    /Settled Treatments cites `audit\/settled\/schedule-pills\.md`, which does not exist on disk/,
  );

  const bulletMissing = `${record.trimEnd()}\n- **Settled Treatments:**\n  - Hero lockup (\`src/components/Hero.astro\`) -> \`audit/settled/hero-lockup.md\`\n`;
  const bulletErrors = validateSettledTreatments(bulletMissing, { exists: () => false }).join('\n');
  assert.match(bulletErrors, /Settled Treatments cites `src\/components\/Hero\.astro`, which does not exist on disk/);
  assert.match(bulletErrors, /Settled Treatments cites `audit\/settled\/hero-lockup\.md`, which does not exist on disk/);

  // Placeholder path fails cleanly.
  const placeholder = `${record.trimEnd()}\n- **Settled Treatments:** Hero -> \`audit/settled/<slug>.md\`\n`;
  assert.match(validateSettledTreatments(placeholder, { exists: () => true }).join('\n'), /unresolved placeholder/);
});

test('validateSettledExemplar verifies Source, Do, and optional Avoid paths inside audit/settled/<slug>.md', () => {
  const validExemplar = [
    '# Settled: Schedule row',
    '',
    '- **Source:** `src/components/ScheduleRow.astro` (`.schedule-row`)',
    '- **Tokens:** `--color-border`, `--spacing-sm`',
    '- **Do:** `audit/settled/schedule-row-390.png`, `audit/settled/schedule-row-1440.png`',
    '- **Avoid:** `audit/settled/schedule-row-avoid.png` — nested boxes hid evening times',
    '',
    '```astro',
    '<!-- Source: src/ignored-in-fence.astro -->',
    '<ScheduleRow items={sessions} />',
    '```',
  ].join('\n');

  const files = new Set([
    'audit/settled/schedule-row.md',
    'src/components/ScheduleRow.astro',
    'audit/settled/schedule-row-390.png',
    'audit/settled/schedule-row-1440.png',
    'audit/settled/schedule-row-avoid.png',
  ]);
  const exists = (p) => files.has(p);
  const readFile = (p) => (p === 'audit/settled/schedule-row.md' ? validExemplar : '');

  const linkedRecord = `${record.trimEnd()}\n- **Settled Treatments:**\n  - Schedule row: hairline rule + tabular time -> \`audit/settled/schedule-row.md\`\n`;
  assert.deepEqual(validateSettledTreatments(linkedRecord, { exists, readFile }), []);

  // Omitting Avoid or keeping Avoid as a prose-only HTML note passes.
  const withoutAvoid = validExemplar.replace(/- \*\*Avoid:\*\*[^\n]+\n/, '');
  assert.deepEqual(validateSettledExemplar('audit/settled/schedule-row.md', withoutAvoid, { exists }), []);
  const proseAvoid = validExemplar.replace(
    '- **Avoid:** `audit/settled/schedule-row-avoid.png` — nested boxes hid evening times',
    '- **Avoid:** Nested card wrappers stacked the venue label above the time on phone',
  );
  assert.deepEqual(validateSettledExemplar('audit/settled/schedule-row.md', proseAvoid, { exists }), []);

  // Missing Source line or missing Source file fails.
  const noSource = validExemplar.replace(/- \*\*Source:\*\*[^\n]+\n/, '');
  assert.match(validateSettledExemplar('audit/settled/schedule-row.md', noSource, { exists }).join('\n'), /Source must cite an existing component or template file/);
  assert.match(
    validateSettledExemplar('audit/settled/schedule-row.md', validExemplar, { exists: (p) => p !== 'src/components/ScheduleRow.astro' }).join('\n'),
    /Source cites `src\/components\/ScheduleRow\.astro`, which does not exist on disk/,
  );

  // Missing Do line or missing Do capture fails.
  const noDo = validExemplar.replace(/- \*\*Do:\*\*[^\n]+\n/, '');
  assert.match(validateSettledExemplar('audit/settled/schedule-row.md', noDo, { exists }).join('\n'), /Do must cite at least one existing capture path/);
  assert.match(
    validateSettledExemplar('audit/settled/schedule-row.md', validExemplar, { exists: (p) => p !== 'audit/settled/schedule-row-1440.png' }).join('\n'),
    /Do cites `audit\/settled\/schedule-row-1440\.png`, which does not exist on disk/,
  );

  // Missing Avoid capture fails.
  assert.match(
    validateSettledExemplar('audit/settled/schedule-row.md', validExemplar, { exists: (p) => p !== 'audit/settled/schedule-row-avoid.png' }).join('\n'),
    /Avoid cites `audit\/settled\/schedule-row-avoid\.png`, which does not exist on disk/,
  );

  // Bare Windows backslash paths, sentence-ending periods, and file:// URLs are handled strictly.
  const winRecord = `${record.trimEnd()}\n- **Settled Treatments:** Schedule row settled, see audit\\settled\\missing-win.md.\n`;
  assert.match(
    validateSettledTreatments(winRecord, { exists: () => false }).join('\n'),
    /Settled Treatments cites `audit\/settled\/missing-win\.md`, which does not exist on disk/,
  );
  const fileUrlRecord = `${record.trimEnd()}\n- **Settled Treatments:** Schedule row -> file:///C:/repo/audit/settled/schedule-row.md\n`;
  assert.match(validateSettledTreatments(fileUrlRecord, { exists: () => true }).join('\n'), /file:\/\/ URL/);

  const winExemplar = [
    '# Settled: Schedule row',
    '- **Source:** src\\components\\MissingWin.astro',
    '- **Do:** audit\\settled\\missing-390.png, audit\\settled\\missing-1440.png.',
    '- **Avoid:** audit\\settled\\missing-avoid.png — nested cards hid times',
  ].join('\n');
  const winErrors = validateSettledExemplar('audit/settled/schedule-row.md', winExemplar, { exists: () => false }).join('\n');
  assert.match(winErrors, /Source cites `src\/components\/MissingWin\.astro`, which does not exist on disk/);
  assert.match(winErrors, /Do cites `audit\/settled\/missing-390\.png`, which does not exist on disk/);
  assert.match(winErrors, /Do cites `audit\/settled\/missing-1440\.png`, which does not exist on disk/);
  assert.match(winErrors, /Avoid cites `audit\/settled\/missing-avoid\.png`, which does not exist on disk/);

  const fileUrlExemplar = [
    '# Settled: Schedule row',
    '- **Source:** file:///C:/repo/src/components/ScheduleRow.astro',
    '- **Do:** file:///C:/repo/audit/settled/schedule-row-390.png',
    '- **Avoid:** file:///C:/repo/audit/settled/schedule-row-avoid.png',
  ].join('\n');
  const fileUrlErrors = validateSettledExemplar('audit/settled/schedule-row.md', fileUrlExemplar, { exists: () => true }).join('\n');
  assert.match(fileUrlErrors, /Source must use a repo-relative path/);
  assert.match(fileUrlErrors, /Do must use repo-relative capture paths/);
  assert.match(fileUrlErrors, /Avoid must use a repo-relative capture path/);

  // A fenced example ## Art Direction Record earlier in AGENTS.md does not shadow the real record.
  const withFencedExample = `\`\`\`markdown\n## Art Direction Record\n- **Settled Treatments:** Example -> \`audit/settled/example.md\`\n\`\`\`\n\n${linkedRecord}`;
  assert.deepEqual(validateSettledTreatments(withFencedExample, { exists, readFile }), []);
});

test('unconfirmed [guess] markers inside Art Direction Record fail with actionable errors while code spans and outside sections stay allowed', () => {
  assert.deepEqual(validateConfirmedPreferences(record), []);

  // Core field with [guess] fails with the specific unconfirmed-guess message (not a duplicate placeholder error).
  const guessInMeta = record.replace('Orbit — the real logo', 'Orbit [guess] — the real logo');
  const metaErrors = validateRecord(guessInMeta);
  assert.equal(metaErrors.length, 1, metaErrors.join(' | '));
  assert.match(metaErrors[0], /Unconfirmed "\[guess\]" in Art Direction Record \(Narrative Metaphor\)/);

  // Optional and extended record fields (Motion Tier, Layout Grid, Header, Governing Idea, Settled Treatments) also fail on [guess].
  const extendedGuesses = [
    record.trimEnd(),
    '- **Motion Tier:** editorial — quiet transitions between plates [guess]',
    '- **Layout Grid:** intrinsic — single reading column [guess]',
    '- **Header:** minimal — single-line navigation links [guess]',
    '- **Governing Idea:** Catalogue sheet with printed codes [guess]',
    '- **Settled Treatments:** Fixture row: hairline rule [guess]',
  ].join('\n') + '\n';
  const extErrors = validateConfirmedPreferences(extendedGuesses);
  assert.equal(extErrors.length, 5, extErrors.join(' | '));
  assert.match(extErrors.join('\n'), /Motion Tier/);
  assert.match(extErrors.join('\n'), /Layout Grid/);
  assert.match(extErrors.join('\n'), /Header/);
  assert.match(extErrors.join('\n'), /Governing Idea/);
  assert.match(extErrors.join('\n'), /Settled Treatments/);
  assert.ok(validateRecord(extendedGuesses).length >= 5);

  // Mentioning `[guess]` inside backticks or outside ## Art Direction Record does not trigger a failure.
  const withCodeSpan = `${record.trimEnd()}\n- **Governing Idea:** Confirm every \`[guess]\` note before adding it here\n\n## Notes\n- Draft preference [guess]\n`;
  assert.deepEqual(validateConfirmedPreferences(withCodeSpan), []);
  assert.deepEqual(validateRecord(withCodeSpan), []);
});

test('settled exemplars support optional Why rationale, warn when missing, and enforce it under requireWhy', () => {
  const files = new Set(['audit/settled/hero.md', 'src/components/Hero.astro', 'audit/settled/hero-1440.png']);
  const exists = (p) => files.has(p);
  const withoutWhy = [
    '# Settled: Hero',
    '- **Source:** `src/components/Hero.astro`',
    '- **Do:** `audit/settled/hero-1440.png`',
  ].join('\n');
  const withWhy = `${withoutWhy}\n- **Why:** Keeps opening headline legible above the fold at 390px and 1440px\n`;
  const withPlaceholderWhy = `${withoutWhy}\n- **Why:** <one-line reason>\n`;

  assert.deepEqual(validateSettledExemplar('audit/settled/hero.md', withWhy, { exists, requireWhy: true }), []);
  assert.deepEqual(validateSettledExemplar('audit/settled/hero.md', withoutWhy, { exists, requireWhy: false }), []);
  assert.match(validateSettledExemplar('audit/settled/hero.md', withoutWhy, { exists, requireWhy: true }).join('\n'), /Why is required/);
  assert.match(validateSettledExemplar('audit/settled/hero.md', withPlaceholderWhy, { exists, requireWhy: false }).join('\n'), /Why needs a concrete/);

  const linked = `${record.trimEnd()}\n- **Settled Treatments:**\n  - Hero lockup -> \`audit/settled/hero.md\`\n`;
  assert.equal(settledExemplarWarnings(linked, { exists, readFile: () => withoutWhy }).length, 1);
  assert.equal(settledExemplarWarnings(linked, { exists, readFile: () => withWhy }).length, 0);
});
