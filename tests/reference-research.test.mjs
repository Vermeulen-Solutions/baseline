import test from 'node:test';
import assert from 'node:assert/strict';
import { comparisonPages, validateBriefReconciliation, validateComparison, validateReferences, validateTextOutcomes, COMPARISON_BAR, REFERENCE_BAR } from '../scripts/check-art-direction.mjs';

// Portable: synthetic references files only. The scorecard order is first screen, specificity,
// type, photographs, composition, craft, phone, fit.
const row = (id, source, kind, scores, verdict) => `| ${id} | ${source} | ${kind} | ${scores.join(' | ')} | ${scores.reduce((a, b) => a + b, 0)} | ${verdict} |`;
const strong = [3, 3, 2, 3, 2, 3, 2, 3]; // 21
const good = [2, 2, 3, 2, 2, 2, 3, 2]; // 18
const weak = [1, 1, 1, 2, 1, 2, 2, 1]; // 11
const madeWorld = [2, 2, 3, 2, 2, 3, 2, 2]; // 18, craft 3: a case study that shows a made world (same design total as good)

function file({ candidates, concepts, selectedSections = ['a', 'b', 'c'], searches = '"furniture maker workshop site", "stone carver portfolio", "woodworker studio"' } = {}) {
  const header = '| id | source | kind | first screen | specificity | type | photographs | composition | craft | phone | fit | total | verdict |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|';
  const list = candidates ?? [
    row('a', 'https://maker-one.test', 'site', strong, 'selected'),
    row('b', 'https://maker-two.test', 'site', good, 'selected'),
    row('c', 'https://studio.test/work/market-bakery', 'study', madeWorld, 'selected'),
    row('d', 'https://maker-three.test', 'site', weak, 'rejected: kicker and split hero on every section'),
    row('e', 'https://maker-four.test', 'site', weak, 'rejected: stock photographs'),
    row('f', 'https://maker-five.test', 'site', weak, 'rejected: page builder theme'),
    row('g', 'https://museum.test/wood', 'site', [2, 2, 2, 2, 2, 2, 1, 1], 'rejected: fit, a museum not a maker'),
    row('h', 'https://maker-six.test', 'site', weak, 'rejected: broken on a phone'),
  ];
  const conceptHeader = '| concept | first screen | specificity | type | photographs | composition | craft | phone | fit | total | verdict |\n|---|---|---|---|---|---|---|---|---|---|---|';
  const conceptRows = concepts ?? [
    `| A | ${good.join(' | ')} | 18 | chosen |`,
    `| B | ${weak.join(' | ')} | 11 | not chosen |`,
  ];
  const sections = selectedSections.map(id => `#### ${id} — source\n- **Captured:** audit/references/${id}/\n- **Idea we take:** the work at full width, then a dated register\n- **What we refuse:** its grey sans-serif labels`).join('\n\n');
  return `## Reference research\n- **Brief:** a furniture maker who builds tables from local oak\n- **Searches:** ${searches}\n- **Judged by:** a reviewer sub-agent given only the screenshots and this card\n\n### Candidates\n${header}\n${list.join('\n')}\n\n### Selected\n${sections}\n\n### Concepts against the bar\n${conceptHeader}\n${conceptRows.join('\n')}\n`;
}
const images = (count) => ({ capturedImages: () => count });

test('a complete, judged record passes', () => {
  assert.deepEqual(validateReferences(file(), images(2)), []);

  // Multiline indented bullets under Traits & analogs and backticked <Component> / Astro [id] routes pass cleanly.
  const multilineTraits = file().replace(
    '- **Brief:** a furniture maker who builds tables from local oak\n',
    [
      '- **Brief:** a furniture maker who builds tables from local oak (`/works/[id]/` via `<ResponsiveImage>`)',
      '- **Traits & analogs:**',
      '  - Wide end-grain oak planks set flush against lime walls (analog: monastery refectory benches)',
      '  - Stamped brass joinery numbers at mortise joints (analog: horological movement plates)',
      '  - Quiet tabular timber dimensions beside `<figure>` plates (analog: lumber mill tally sheets)',
      '',
    ].join('\n'),
  );
  assert.deepEqual(validateReferences(multilineTraits, images(2)), []);

  // Placeholder markers inside multiline Traits & analogs still fail.
  const placeholderTraits = multilineTraits.replace('monastery refectory benches', '<insert analog>');
  assert.match(validateReferences(placeholderTraits, images(2)).join('\n'), /Traits & analogs needs 3-5 concrete visible traits/);
});

test('too few candidates, too few real sites, too few searches', () => {
  const few = file({ candidates: [row('a', 'https://a.test', 'site', strong, 'selected'), row('b', 'https://b.test', 'site', good, 'selected'), row('c', 'https://c.test', 'site', good, 'selected')], searches: '"one"' });
  const errors = validateReferences(few, images(2)).join('\n');
  assert.match(errors, new RegExp(`judge at least ${REFERENCE_BAR.candidates}`));
  assert.match(errors, /must be real sites/);
  // A prompt, template or system is a kind a candidate may have, not one the list must include.
  assert.doesNotMatch(errors, /prompt, template or system/);
  assert.match(errors, /at least 3 quoted queries/);
});

test('a selected reference must clear the bar, and totals must add up', () => {
  const list = file().replace(/\| b \| https:\/\/maker-two\.test \| site \|[^\n]+/, row('b', 'https://maker-two.test', 'site', [3, 1, 3, 3, 3, 3, 3, 1], 'selected').replace('| 20 |', '| 19 |'));
  const errors = validateReferences(list, images(2)).join('\n');
  assert.match(errors, /total 19 should be 20/);
  assert.match(errors, /selected with specificity 1/);
  assert.match(errors, /selected with fit 1/);
});

test('every selected reference has its captures, the idea taken and what is refused', () => {
  const errors = validateReferences(file({ selectedSections: ['a', 'b'] }), images(1)).join('\n');
  assert.match(errors, /Selected c needs its own #### c section/);
  assert.match(errors, /audit\/references\/a\/ needs at least two screenshots/);
});

test('a rejected candidate gives its reason', () => {
  const errors = validateReferences(file().replace('rejected: stock photographs', 'rejected'), images(2)).join('\n');
  assert.match(errors, /Candidate e: verdict must be/);
});

test('the chosen concept reaches the selected references\' median and scores 2 or more everywhere', () => {
  const low = file({ concepts: [`| A | ${[2, 2, 2, 2, 2, 2, 2, 2].join(' | ')} | 16 | chosen |`, `| B | ${weak.join(' | ')} | 11 | not chosen |`] });
  assert.match(validateReferences(low, images(2)).join('\n'), /chosen concept scores 14\/21 on the design lines \(photographs aside\), under the selected references' median of 16/);
  const gap = file({ concepts: [`| A | ${[3, 3, 3, 3, 3, 3, 1, 3].join(' | ')} | 22 | chosen |`, `| B | ${weak.join(' | ')} | 11 | not chosen |`] });
  assert.match(validateReferences(gap, images(2)).join('\n'), /under 2 on phone/);
  const none = file({ concepts: [`| A | ${good.join(' | ')} | 18 | not chosen |`, `| B | ${weak.join(' | ')} | 11 | not chosen |`] });
  assert.match(validateReferences(none, images(2)).join('\n'), /exactly one concept "chosen"/);
  assert.match(validateReferences(file().replace(/### Concepts against the bar[\s\S]*$/, ''), images(2)).join('\n'), /Missing the ### Concepts against the bar table/);
});

test('the concept bar leaves the photographs line out: the owner\'s camera does not hold the design down', () => {
  // References with strong photography (3) and a concept with phone photographs (1), equal elsewhere.
  const conceptScores = [2, 2, 3, 1, 2, 2, 3, 2]; // 17 in all, 16 on the design lines
  const other = `| B | ${weak.join(' | ')} | 11 | not chosen |`;
  assert.deepEqual(validateReferences(file({ concepts: [`| A | ${conceptScores.join(' | ')} | 17 | chosen |`, other] }), images(2)), []);
  const weakType = [2, 2, 1, 3, 2, 2, 3, 2];
  assert.match(validateReferences(file({ concepts: [`| A | ${weakType.join(' | ')} | 17 | chosen |`, other] }), images(2)).join('\n'), /under 2 on type/);
});

test('a real site at craft 3 sets the level, whether or not it is a studio case study', () => {
  // a scores craft 3 as a plain site; no case study is needed.
  const noStudy = file().replace('| c | https://studio.test/work/market-bakery | study |', '| c | https://maker-seven.test | site |');
  assert.deepEqual(validateReferences(noStudy, images(2)), []);
  // A source may carry a note after its URL.
  assert.deepEqual(validateReferences(file().replace('| c | https://studio.test/work/market-bakery |', '| c | https://studio.test/work/market-bakery (case study by a small studio) |'), images(2)), []);
});

test('at least one selected real site sets an exemplar bar (3 on first screen, type, composition, or craft)', () => {
  // Pure typographic excellence passes even when craft/visual decoration is restrained.
  const typoLeader = [2, 2, 3, 2, 2, 2, 2, 2]; // 17, type 3
  const typographic = file()
    .replace(/\| a \| https:\/\/maker-one\.test \| site \|[^\n]+/, row('a', 'https://maker-one.test', 'site', typoLeader, 'selected'))
    .replace(/\| c \| https:\/\/studio\.test\/work\/market-bakery \| study \|[^\n]+/, row('c', 'https://studio.test/work/market-bakery', 'study', good, 'selected'));
  assert.deepEqual(validateReferences(typographic, images(2)), []);

  // All selected real sites capped at 2 across first screen, type, composition, and craft fail to set an exemplar bar.
  const middling = [2, 3, 2, 3, 2, 2, 3, 2]; // 19 total, but max 2 across exemplar axes
  const allMiddling = file()
    .replace(/\| a \| https:\/\/maker-one\.test \| site \|[^\n]+/, row('a', 'https://maker-one.test', 'site', middling, 'selected'))
    .replace(/\| b \| https:\/\/maker-two\.test \| site \|[^\n]+/, row('b', 'https://maker-two.test', 'site', middling, 'selected'))
    .replace(/\| c \| https:\/\/studio\.test\/work\/market-bakery \| study \|[^\n]+/, row('c', 'https://studio.test/work/market-bakery', 'study', middling, 'selected'));
  assert.match(validateReferences(allMiddling, images(2)).join('\n'), new RegExp(`at least one real site that scores ${REFERENCE_BAR.studyCraft} on first screen, type, composition, or craft`));
});

const comparison = (rows) => `### Built against the references\n| page | round | sheet | the references do | we built |\n|---|---|---|---|---|\n${rows.join('\n')}\n`;
const addition = (page, round, n) => `| ${page} | ${round} | audit/compare/home-1440.jpg | reference ${n} sets its works as numbered plates on a wall | the register as plates hung on a ruled board |`;

test('each compared page builds the five biggest differences in its first round', () => {
  const exists = { exists: (file) => file === 'audit/compare/home-1440.jpg' };
  assert.deepEqual(validateComparison(comparison([1, 2, 3, 4, 5].map((n) => addition('/', 1, n))), exists), []);
  assert.match(validateComparison(comparison([1, 2].map((n) => addition('/', 1, n))), exists).join('\n'), new RegExp(`round 1 builds 2 additions; build the ${COMPARISON_BAR.additions} biggest`));
  assert.match(validateComparison(comparison([addition('/', 3, 1)]), exists).join('\n'), /round must be 1 or 2/);
  assert.match(validateComparison(comparison([addition('/', 1, 1).replace('home-1440', 'missing')]), exists).join('\n'), /the sheet audit\/compare\/missing\.jpg does not exist/);
  assert.match(validateComparison(comparison(['| / | 1 | audit/compare/home-1440.jpg | TBD | more |']), exists).join('\n'), /"the references do" needs a concrete description/);
  assert.match(validateComparison('## Nothing here', exists).join('\n'), /Missing the ### Built against the references table/);
});

const texts = (rows) => `### Texts that can be longer\n| Page | Text | Comes from | When longer |\n| --- | --- | --- | --- |\n${rows.join('\n')}\n`;

test('each representative page lists its texts and what each does when it is longer', () => {
  const home = '| / | fixture title | `fixtures` collection, `title` | wraps |';
  const full = texts([
    home,
    '| / | news summary in the list | `news` collection, `summary` | `cut to 3 lines`; full text on /news/… |',
    '| /about/ | membership conditions | `src/data/membership.json`, `conditions` | disclosure, summary line "Conditions" |',
  ]);
  assert.deepEqual(validateTextOutcomes(full, { pages: ['/', '/about/'] }), []);

  // The pages come from the comparison table: a representative page without rows is named.
  const compared = comparison([addition('/', 1, 1), addition('/about/', 1, 1), addition('/', 2, 2)]);
  assert.deepEqual(comparisonPages(compared), ['/', '/about/']);
  assert.deepEqual(comparisonPages('## Nothing here'), []);
  assert.match(validateTextOutcomes(texts([home]), { pages: comparisonPages(compared) }).join('\n'), /\/about\/ has no rows/);

  // An outcome is one of the three; a cut text names the page that shows it in full.
  assert.match(validateTextOutcomes(texts(['| / | fixture title | `fixtures` collection, `title` | truncated |'])).join('\n'), /"when longer" begins with one of: wraps, cut to <a number> lines, disclosure/);
  assert.match(validateTextOutcomes(texts(['| / | news summary | `news` collection, `summary` | cut to 3 lines |'])).join('\n'), /names the route of the page that shows it in full/);
  assert.match(validateTextOutcomes(texts(['| / | news summary | `news` collection, `summary` | cut to a few lines; full text on /news/ |'])).join('\n'), /"when longer" begins with one of/);

  // The schema's placeholder row, an empty table and a missing table are not a list.
  assert.match(validateTextOutcomes(texts(['| / | <the text, as a visitor would name it> | <collection and field> | wraps |'])).join('\n'), /"text" needs a concrete value/);
  assert.match(validateTextOutcomes(texts(['| home | fixture title | `fixtures` collection | wraps |'])).join('\n'), /page must be a route such as \//);
  assert.match(validateTextOutcomes(texts([])).join('\n'), /list the texts of at least the home page/);
  assert.match(validateTextOutcomes('## Nothing here').join('\n'), /Missing the ### Texts that can be longer table/);
});

test('after three scored rounds, a concept within two points of the bar may stand with a recorded gap', () => {
  // Bar: the selected references' median on the design lines is 16. This concept is 14 there.
  const close = [2, 2, 2, 3, 2, 2, 2, 2];
  const rounds = [`| A | ${close.join(' | ')} | 17 | chosen |`, `| A2 | ${weak.join(' | ')} | 11 | not chosen |`, `| A3 | ${weak.join(' | ')} | 11 | not chosen |`];
  const gap = '\n### Gap to the bar\n- Every reviewer names the stand-in photographs: they do not read as one shoot of this house. The commissioned shoot closes it.\n';
  assert.deepEqual(validateReferences(file({ concepts: rounds }) + gap, images(2)), []);
  assert.match(validateReferences(file({ concepts: rounds }), images(2)).join('\n'), /### Gap to the bar section/);
  assert.match(validateReferences(file({ concepts: rounds.slice(0, 2) }) + gap, images(2)).join('\n'), /under the selected references' median of 16/);
  const low = [2, 2, 2, 3, 2, 2, 1, 2]; // 13 on the design lines: three under, and phone under 2
  assert.match(validateReferences(file({ concepts: [`| A | ${low.join(' | ')} | 16 | chosen |`, ...rounds.slice(1)] }) + gap, images(2)).join('\n'), /under the selected references' median of 16/);
});

test('built pages of the chosen direction are "built: <route>" rows; the bar reads the home page as it stands', () => {
  const concepts = (...extra) => file({ concepts: [`| A | ${good.join(' | ')} | 18 | chosen |`, `| B | ${weak.join(' | ')} | 11 | not chosen |`, ...extra] });
  const low = [2, 2, 2, 2, 2, 2, 2, 2]; // 14 on the design lines, under the median of 16
  // Several built rows sit beside the one chosen concept; none has to be marked "not chosen".
  assert.deepEqual(validateReferences(concepts(`| A, built | ${low.join(' | ')} | 16 | built: / round 1 |`, `| A, built | ${good.join(' | ')} | 18 | built: / final |`, `| A, built | ${good.join(' | ')} | 18 | built: /works final |`), images(2)), []);
  // The last home-page row is judged: a final home page under the bar fails even though the concept cleared it.
  assert.match(validateReferences(concepts(`| A, built | ${good.join(' | ')} | 18 | built: / round 1 |`, `| A, built | ${low.join(' | ')} | 16 | built: / final |`), images(2)).join('\n'), /The built page \/ scores 14\/21 on the design lines/);
  // Another page under the bar is advice, never a failure.
  const notes = [];
  assert.deepEqual(validateReferences(concepts(`| A, built | ${low.join(' | ')} | 16 | built: /works final |`), { ...images(2), notes }), []);
  assert.match(notes.join('\n'), /^Advisory: the built page \/works scores 14\/21/m);
  // A built row names its page; built rows do not count as concepts.
  assert.match(validateReferences(concepts(`| A, built | ${good.join(' | ')} | 18 | built: final |`), images(2)).join('\n'), /a built row names its page/);
  const one = file({ concepts: [`| A | ${good.join(' | ')} | 18 | chosen |`, `| A, built | ${good.join(' | ')} | 18 | built: / final |`] });
  assert.match(validateReferences(one, images(2)).join('\n'), /Score at least two concepts/);
});

test('a concept verdict may carry its reason after a colon, like a candidate verdict', () => {
  assert.deepEqual(validateReferences(file().replace('| 18 | chosen |', '| 18 | chosen: the strongest idea, built as the pages |'), images(2)), []);
});

test('before Stage 5 the concept bar is reported, not failed; Stage 5 enforces it', () => {
  const low = file({ concepts: [`| A | ${[2, 2, 2, 2, 2, 2, 2, 2].join(' | ')} | 16 | chosen |`, `| B | ${weak.join(' | ')} | 11 | not chosen |`] });
  const notes = [];
  assert.deepEqual(validateReferences(low, { ...images(2), deferBar: true, notes }), []);
  assert.match(notes.join('\n'), /under the selected references' median of 16/);
  assert.match(validateReferences(low, images(2)).join('\n'), /under the selected references' median of 16/);
});

test('a concept verdict may give its reason after a dash', () => {
  assert.deepEqual(validateReferences(file().replace('| 18 | chosen |', '| 18 | chosen — improved in round 2 |'), images(2)), []);
});

test('a verdict reason may sit in brackets, and a second round table may repeat the header', () => {
  assert.deepEqual(validateReferences(file().replace('| 18 | chosen |', '| 18 | chosen (16 of 18 on the design lines) |'), images(2)), []);
  const exists = { exists: (f) => f === 'audit/compare/home-1440.jpg' };
  const twoTables = comparison([1, 2, 3, 4, 5].map((n) => addition('/', 1, n)))
    + '\nRound 2 below.\n\n| page | round | sheet | the references do | we built |\n|---|---|---|---|---|\n' + addition('/', 2, 6) + '\n';
  assert.deepEqual(validateComparison(twoTables, exists), []);
});

test('a candidate above the bar may be left out with "not selected: <reason>"', () => {
  const list = file().replace('rejected: stock photographs', 'not selected: the same lesson as a, a second time');
  assert.deepEqual(validateReferences(list, images(2)), []);
});

test('backticked route paths in comparison and text-outcome tables pass column 1 route checks', () => {
  const exists = { exists: (f) => f === 'audit/compare/home-1440.jpg' };
  const cmp = comparison([1, 2, 3, 4, 5].map((n) => addition('`/`', 1, n)).concat([1, 2, 3, 4, 5].map((n) => addition('`/about/`', 1, n))));
  assert.deepEqual(validateComparison(cmp, exists), []);
  assert.deepEqual(comparisonPages(cmp), ['/', '/about/']);
  const txt = texts([
    '| `/` | fixture title | `fixtures` collection, `title` | wraps |',
    '| `/about/` | intro summary | `about` data | wraps |',
  ]);
  assert.deepEqual(validateTextOutcomes(txt, { pages: comparisonPages(cmp) }), []);
});

test('cited digest and layers paths must exist on disk, and requireMeasured checks real evidence on at least one selected real site', () => {
  const validDigest = JSON.stringify({ viewport: { width: 1440, height: 900 }, type: [{ family: 'Inter', size: '16px' }], ink: [{ hex: '#111111' }], fill: [{ hex: '#fafafa' }] });
  const withDigest = file().replace(
    '- **Captured:** audit/references/a/\n- **Idea we take:**',
    '- **Captured:** audit/references/a/\n- **Digest:** audit/references/a/digest/digest.md — Inter 16px body, dark charcoal ink\n- **Idea we take:**',
  );

  // Missing cited digest file fails even when requireMeasured is false.
  const missingDigest = validateReferences(withDigest, { ...images(2), exists: () => false });
  assert.match(missingDigest.join('\n'), /Digest cites audit\/references\/a\/digest\/digest\.md, which does not exist/);

  // Missing cited layers.md file fails even when requireMeasured is false.
  const withLayers = file().replace(
    '- **What we refuse:** its grey sans-serif labels',
    '- **What we refuse:** its grey sans-serif labels\n- **How it is made:** stacked grain and gradient, from audit/references/a/layers.md',
  );
  const missingLayers = validateReferences(withLayers, { ...images(2), exists: () => false });
  assert.match(missingLayers.join('\n'), /How it is made cites audit\/references\/a\/layers\.md, which does not exist/);

  // requireMeasured fails when no selected real site has digest.json, layers.md, or a concrete blocked reason.
  const unmeasured = validateReferences(file(), { ...images(2), exists: () => false, readFile: () => '', requireMeasured: true });
  assert.match(unmeasured.join('\n'), /Measure at least one selected real site before concepts/);

  // Malformed or stub digest.json does not satisfy requireMeasured.
  const stubDigest = validateReferences(withDigest, {
    ...images(2),
    exists: (p) => p === 'audit/references/a/digest/digest.md' || p === 'audit/references/a/digest/digest.json',
    readFile: () => '{}',
    requireMeasured: true,
  });
  assert.match(stubDigest.join('\n'), /Measure at least one selected real site before concepts/);

  // Valid digest.json passes requireMeasured and logs an advisory when Traits & analogs is omitted.
  const notes = [];
  const measuredDigest = validateReferences(withDigest, {
    ...images(2),
    exists: (p) => p === 'audit/references/a/digest/digest.md' || p === 'audit/references/a/digest/digest.json',
    readFile: (p) => (p.endsWith('digest.json') ? validDigest : '# Digest'),
    requireMeasured: true,
    notes,
  });
  assert.deepEqual(measuredDigest, []);
  assert.match(notes.join('\n'), /Advisory: record "- \*\*Traits & analogs:\*\*"/);

  // Valid non-empty layers.md passes requireMeasured.
  const measuredLayers = validateReferences(withLayers, {
    ...images(2),
    exists: (p) => p === 'audit/references/a/layers.md',
    readFile: () => '# Layers behind the first screen\n\n1. `section.hero`: 1440 x 900px, radial-gradient background.',
    requireMeasured: true,
  });
  assert.deepEqual(measuredLayers, []);

  // Single-site blocked reason on only 1 of 3 real sites fails while other selected real sites remain unmeasured.
  const oneBlocked = file().replace(
    '- **Captured:** audit/references/a/\n- **Idea we take:**',
    '- **Captured:** audit/references/a/\n- **Digest:** blocked: Cloudflare challenge returned 403 on site a\n- **Idea we take:**',
  );
  assert.match(
    validateReferences(oneBlocked, { ...images(2), exists: () => false, requireMeasured: true }).join('\n'),
    /recorded "blocked:", but b, c remain unmeasured/,
  );

  // Blocking every selected real site OR recording a session-wide environment block passes requireMeasured.
  const allBlocked = file().replaceAll(
    '- **Idea we take:**',
    '- **Digest:** blocked: Cloudflare bot wall returned 403 on live fetch\n- **Idea we take:**',
  );
  assert.deepEqual(validateReferences(allBlocked, { ...images(2), exists: () => false, requireMeasured: true }), []);

  const offlineSession = file().replace(
    '- **Captured:** audit/references/a/\n- **Idea we take:**',
    '- **Captured:** audit/references/a/\n- **Digest:** blocked: offline session without Chromium installed\n- **Idea we take:**',
  );
  assert.deepEqual(validateReferences(offlineSession, { ...images(2), exists: () => false, requireMeasured: true }), []);

  // Windows backslash paths and trailing periods in Digest and How it is made are normalized and verified.
  const winPaths = file().replace(
    '- **Captured:** audit/references/a/\n- **Idea we take:** the work at full width, then a dated register\n- **What we refuse:** its grey sans-serif labels',
    '- **Captured:** audit/references/a/\n- **Digest:** audit\\references\\a\\digest\\missing.md.\n- **Idea we take:** the work at full width, then a dated register\n- **What we refuse:** its grey sans-serif labels\n- **How it is made:** stacked grain from audit\\references\\a\\missing-layers.md.',
  );
  const winPathErrors = validateReferences(winPaths, { ...images(2), exists: () => false }).join('\n');
  assert.match(winPathErrors, /Digest cites audit\/references\/a\/digest\/missing\.md, which does not exist/);
  assert.match(winPathErrors, /How it is made cites audit\/references\/a\/missing-layers\.md, which does not exist/);

  // Placeholder Traits & analogs fails; concrete Traits & analogs clears the advisory.
  const placeholderTraits = withDigest.replace('- **Brief:**', '- **Traits & analogs:** <3-5 traits>\n- **Brief:**');
  assert.match(validateReferences(placeholderTraits, images(2)).join('\n'), /Traits & analogs needs 3-5 concrete visible traits/);

  const concreteTraits = withDigest.replace('- **Brief:**', '- **Traits & analogs:** mortised frame rule (joinery ledger), numbered timber cuts (botanical plate), stark black ink on raw birch\n- **Brief:**');
  const concreteNotes = [];
  assert.deepEqual(validateReferences(concreteTraits, {
    ...images(2),
    exists: (p) => p === 'audit/references/a/digest/digest.md' || p === 'audit/references/a/digest/digest.json',
    readFile: (p) => (p.endsWith('digest.json') ? validDigest : '# Digest'),
    requireMeasured: true,
    notes: concreteNotes,
  }), []);
  assert.doesNotMatch(concreteNotes.join('\n'), /Traits & analogs/);
});

test('optional ### Anti-references stays non-blocking when omitted and validates Captured paths when present', () => {
  // Omitted ### Anti-references passes cleanly (backwards compatible).
  assert.deepEqual(validateReferences(file(), images(2)), []);

  const antiRefFolder = `\n### Anti-references\n#### d — generic studio template\n- **Captured:** audit/references/d/\n- **Why not:** repeated eyebrow chips over equal three-column cards\n`;
  const withFolder = file().replace('\n### Concepts against the bar', `${antiRefFolder}\n### Concepts against the bar`);

  // Existing folder with >= 1 screenshot passes.
  assert.deepEqual(validateReferences(withFolder, {
    capturedImages: (dir) => (dir === 'audit/references/d/' ? 1 : 2),
  }), []);

  // Missing folder or 0 screenshots fails with actionable message.
  const emptyFolder = validateReferences(withFolder, {
    capturedImages: (dir) => (dir === 'audit/references/d/' ? 0 : 2),
  });
  assert.match(emptyFolder.join('\n'), /Anti-references: Captured folder audit\/references\/d\/ needs at least one screenshot/);

  // Single screenshot file path passes when it exists and fails when missing.
  const antiRefFile = `\n### Anti-references\n#### d — rejected concept\n- **Captured:** \`audit/references/d/desktop.png\`\n- **Why not:** dark glass panels obscured the product photography\n`;
  const withFile = file().replace('\n### Concepts against the bar', `${antiRefFile}\n### Concepts against the bar`);
  assert.deepEqual(validateReferences(withFile, {
    ...images(2),
    exists: (p) => p === 'audit/references/d/desktop.png',
  }), []);
  const missingFile = validateReferences(withFile, {
    ...images(2),
    exists: () => false,
  });
  assert.match(missingFile.join('\n'), /Anti-references: Captured cites audit\/references\/d\/desktop\.png, which does not exist/);

  // Placeholder Captured or Why not fails cleanly.
  const placeholderAnti = file().replace(
    '\n### Concepts against the bar',
    `\n### Anti-references\n#### d — rejected\n- **Captured:** audit/references/<id>/\n- **Why not:** <reason>\n\n### Concepts against the bar`,
  );
  const placeholderErrors = validateReferences(placeholderAnti, images(2)).join('\n');
  assert.match(placeholderErrors, /Captured needs a concrete screenshot file or folder path/);
  assert.match(placeholderErrors, /Why not needs a concrete one-line reason/);

  // Anti-reference entries omitting Captured: or Why not: fail instead of silently passing.
  const missingCapturedLine = file().replace(
    '\n### Concepts against the bar',
    `\n### Anti-references\n#### d — generic card soup\n- **Why not:** equal three-column cards flatten the portfolio\n\n### Concepts against the bar`,
  );
  assert.match(validateReferences(missingCapturedLine, images(2)).join('\n'), /Anti-references: d — generic card soup needs a Captured screenshot file or folder path/);

  const missingWhyLine = file().replace(
    '\n### Concepts against the bar',
    `\n### Anti-references\n#### d — generic card soup\n- **Captured:** audit/references/d/\n\n### Concepts against the bar`,
  );
  assert.match(
    validateReferences(missingWhyLine, { capturedImages: () => 2 }).join('\n'),
    /Anti-references: d — generic card soup needs a concrete Why not one-line reason/,
  );

  // Empty ### Anti-references heading fails instead of silently passing.
  const emptyAnti = file().replace(
    '\n### Concepts against the bar',
    `\n### Anti-references\n\n### Concepts against the bar`,
  );
  assert.match(validateReferences(emptyAnti, images(2)).join('\n'), /Anti-references: Captured needs a concrete screenshot file or folder path/);
});

test('### Brief vs. references reconciles stated brief adjectives against owner-supplied references', () => {
  const validDigest = JSON.stringify({ viewport: { width: 1440, height: 900 }, type: [{ family: 'Inter', size: '16px' }], ink: [{ hex: '#111111' }], fill: [{ hex: '#fafafa' }] });
  const baseWithDigest = file().replace(
    '- **Captured:** audit/references/a/\n- **Idea we take:**',
    '- **Captured:** audit/references/a/\n- **Digest:** audit/references/a/digest/digest.md — Inter 16px body\n- **Idea we take:**',
  );
  const ioMeasured = {
    ...images(2),
    exists: (p) => p === 'audit/references/a/digest/digest.md' || p === 'audit/references/a/digest/digest.json',
    readFile: (p) => (p.endsWith('digest.json') ? validDigest : '# Digest'),
    requireMeasured: true,
  };

  // Without owner candidates, omitting ### Brief vs. references stays non-blocking.
  assert.deepEqual(validateReferences(baseWithDigest, ioMeasured), []);

  // With an owner candidate and requireMeasured, missing ### Brief vs. references fails.
  const withOwner = baseWithDigest.replace(
    '| h | https://maker-six.test | site |',
    '| o | https://owner-pick.test | owner |',
  ).replace(
    '| o | https://owner-pick.test | owner | 1 | 1 | 1 | 2 | 1 | 2 | 2 | 1 | 11 | rejected: broken on a phone |',
    '| o | https://owner-pick.test | owner | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 16 | owner |',
  );
  assert.match(validateReferences(withOwner, ioMeasured).join('\n'), /Missing ### Brief vs\. references/);
  // Without requireMeasured (legacy non-Stage-4 calls), omitting it stays backwards-compatible.
  assert.deepEqual(validateReferences(withOwner, images(2)), []);

  // Concrete Said | Shown | Resolution entries pass.
  const reconciled = withOwner.replace(
    '\n### Concepts against the bar',
    '\n### Brief vs. references\n- **Said:** quiet and minimal | **Shown:** dark high-contrast bands with dense tabular dates | **Resolution:** keep dense tabular dates on a calm light ground\n\n### Concepts against the bar',
  );
  assert.deepEqual(validateReferences(reconciled, ioMeasured), []);

  // Concrete No contradiction confirmation also passes.
  const aligned = withOwner.replace(
    '\n### Concepts against the bar',
    '\n### Brief vs. references\n- **No contradiction:** brief asks for crisp daylight tables and every owner reference uses stark white ruled lists\n\n### Concepts against the bar',
  );
  assert.deepEqual(validateReferences(aligned, ioMeasured), []);

  // Unresolved [guess] in Resolution fails with an actionable owner-confirmation message.
  const unresolvedGuess = withOwner.replace(
    '\n### Concepts against the bar',
    '\n### Brief vs. references\n- **Said:** quiet and minimal | **Shown:** dark high-contrast bands | **Resolution:** stay light with crisp rules [guess]\n\n### Concepts against the bar',
  );
  assert.match(validateReferences(unresolvedGuess, ioMeasured).join('\n'), /unresolved "\[guess\]" in Resolution/);

  // Empty section, malformed bullets, and placeholder values fail cleanly.
  assert.match(validateBriefReconciliation('### Brief vs. references\n\n### Next').join('\n'), /Brief vs\. references: list each contradiction/);
  assert.match(validateBriefReconciliation('### Brief vs. references\n- Just a freeform note\n').join('\n'), /Said.*Shown.*Resolution/);
  assert.match(validateBriefReconciliation('### Brief vs. references\n- **Said:** <words> | **Shown:** dark cards | **Resolution:** keep light ground\n').join('\n'), /need a concrete value/);
  assert.match(validateBriefReconciliation('### Brief vs. references\n- **No contradiction:** ok\n').join('\n'), /No contradiction needs a concrete confirmation/);
});

test('validateComparison requires 1-3 structural/scale/medium moves on Motion Tier: impression while keeping 5 additions on other tiers', async () => {
  const { validateComparison } = await import('../scripts/check-art-direction.mjs');
  const twoMoves = [
    '### Built against the references',
    '| Page | Round | Sheet | What the references do | What we built |',
    '| --- | --- | --- | --- | --- |',
    '| / | 1 | audit/compare/home-r1.png | Full-bleed 100svh video stage with corner HUD caption | Replaced boxed card stage with 100svh AmbientVideo and corner HUD |',
    '| / | 1 | audit/compare/home-r1.png | Single ruled index instead of 3 spec tables | Removed two extra `<dl>` tables and merged works into floating IndexList |',
  ].join('\n');

  assert.deepEqual(validateComparison(twoMoves, { tier: 'impression', exists: () => true }), []);
  assert.match(validateComparison(twoMoves, { tier: 'editorial', exists: () => true }).join('\n'), /builds 2 additions; build the 5/);

  const fourMoves = [
    twoMoves,
    '| / | 1 | audit/compare/home-r1.png | Monumental closing curtain | Added 18vw closing curtain handoff |',
    '| / | 1 | audit/compare/home-r1.png | Extra decorative badge | Added fourth floating badge |',
  ].join('\n');
  assert.match(validateComparison(fourMoves, { tier: 'impression', exists: () => true }).join('\n'), /cap Motion Tier: impression to at most 3/);

  // On Motion Tier: impression, Stage 4 (deferBar: true) defers ### Concepts against the bar until Stage 4.5 scores the two live Astro sandbox variants, while Stage 5 (deferBar: false) enforces it.
  const withoutConcepts = file().replace(/### Concepts against the bar[\s\S]*$/, '');
  const notes = [];
  assert.deepEqual(validateReferences(withoutConcepts, { ...images(2), tier: 'impression', deferBar: true, notes }), []);
  assert.ok(notes.some((n) => /Stage 4\.5 Kinetic Sandbox/.test(n)));
  assert.match(
    validateReferences(withoutConcepts, { ...images(2), tier: 'impression', deferBar: false }).join('\n'),
    /Missing the ### Concepts against the bar table/,
  );
  assert.match(
    validateReferences(withoutConcepts, { ...images(2), tier: 'editorial', deferBar: true }).join('\n'),
    /Missing the ### Concepts against the bar table/,
  );
});
