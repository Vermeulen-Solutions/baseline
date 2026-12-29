import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  parseArgs,
  emptyStore,
  readStore,
  writeStore,
  formatText,
  renderReviewShell,
  loadShellCssBundle,
  loadShellClientBundle,
  sanitizeCommentInput,
  loadOverlayBundle,
  createReviewServer,
  readReviewContext,
  resolveContextAsset,
  parseDeclaredGrounds,
  detectPlatformProfile,
  findNearestToken,
  SCALE_TOKEN_NAMES,
  DEFAULT_SECTION_SUGGESTIONS,
  applyApprovedLearning,
  applyAssumptionDecision,
  applyRuleRetirement,
  sanitizeAssumptionDecisionInput,
  sanitizeLearningInput,
  suggestLearnings,
  validateNonMotifCraftInstinct,
  normalizeImportedFindings,
  readDiagnostics,
  writeDiagnostics,
} from '../scripts/design-review.mjs';
import { validateRecord } from '../scripts/check-art-direction.mjs';
import { publishVariant, recordVariantDecision } from '../scripts/lib/review-variants.mjs';
import { SCRIPT, settleLayoutFrames, waitForRoundSnapshotFrames } from './lib/design-review-helpers.mjs';

test('review shell splitters and overlay expose keyboard, IME, cancel and scroll-coord contracts', () => {
  const shellHtml = renderReviewShell({ path: '/', width: 768, compareUrl: 'http://127.0.0.1:4321' });
  const shellCss = loadShellCssBundle();
  const shellClient = loadShellClientBundle();
  const overlayJs = loadOverlayBundle();

  // Compare divider ARIA and hit-area targets
  assert.match(shellHtml, /id="compare-divider"[^>]*role="separator"[^>]*aria-valuemin="0"[^>]*aria-valuemax="100"[^>]*aria-valuenow="50"/);
  assert.match(shellCss, /\.compare-divider::before\s*\{[^}]*width:\s*12px/);
  assert.match(shellCss, /@media\s*\(pointer:\s*coarse\)\s*\{[^}]*\.compare-divider::before\s*\{\s*width:\s*24px;\s*\}/s);
  assert.match(shellCss, /@media\s*\(pointer:\s*coarse\)\s*\{[\s\S]*?\.resize-handle\s*\{\s*width:\s*24px;\s*\}/);

  // Compare divider and resize handle drag hygiene
  assert.match(shellClient, /compareDivider\.addEventListener\('pointercancel'/);
  assert.match(shellClient, /compareDivider\.addEventListener\('lostpointercapture'/);
  assert.match(shellClient, /compareDivider\.addEventListener\('keydown'/);
  assert.match(shellClient, /handle\.addEventListener\('lostpointercapture'/);
  assert.match(shellClient, /handle\.addEventListener\('dblclick'/);
  assert.match(shellClient, /applyWidth\(next,\s*\{\s*deferCommit:\s*true\s*\}\)/);
  assert.match(shellClient, /document\.documentElement\.style\.userSelect\s*=\s*'none'/);

  // Overlay IME guard (both Escape and Enter), drag cancel, and scroll-adjusted page coords
  assert.match(overlayJs, /const composing = event\.isComposing \|\| event\.keyCode === 229;/);
  assert.match(overlayJs, /event\.key === 'Escape' && !composing/);
  assert.match(overlayJs, /event\.key === 'Enter' && !event\.shiftKey && !composing/);
  assert.match(overlayJs, /el\.removeEventListener\('keydown', onKeyDown, true\)/);
  assert.match(overlayJs, /window\.addEventListener\('lostpointercapture', onPointerCancel, true\)/);
  assert.match(overlayJs, /if \(this\._drag\) \{\s*event\.preventDefault\(\);\s*return cancelDrag\(\);\s*\}/);
  assert.match(overlayJs, /startPageX:\s*event\.clientX \+ sx/);
  assert.match(overlayJs, /startPageY:\s*event\.clientY \+ sy/);
});

test('review-context parses Art Direction Record, settled exemplars, guesses, faces, and de-templates canvas options', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-context-'));
  const storePath = path.join(dir, 'audit', 'review-comments.json');
  const siteDir = path.join(dir, 'concepts');
  const settledDir = path.join(dir, 'audit', 'settled');
  const refsDir = path.join(dir, 'audit', 'references');
  const worldDir = path.join(dir, 'audit', 'world');
  mkdirSync(siteDir, { recursive: true });
  mkdirSync(settledDir, { recursive: true });
  mkdirSync(refsDir, { recursive: true });
  mkdirSync(worldDir, { recursive: true });

  const TINY_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
    'base64',
  );
  writeFileSync(path.join(siteDir, 'index.html'), '<!doctype html><html><body><main><section id="hero"><h1>Workshop</h1></section></main></body></html>');
  writeFileSync(path.join(settledDir, 'schedule-1440.png'), TINY_PNG);
  writeFileSync(path.join(settledDir, 'schedule-avoid.png'), TINY_PNG);
  writeFileSync(path.join(refsDir, 'ref-a-1440.png'), TINY_PNG);
  writeFileSync(path.join(dir, 'secret.png'), TINY_PNG);
  writeFileSync(
    path.join(settledDir, 'schedule.md'),
    [
      '# Settled: Weekly Schedule',
      '',
      '- **Source:** `src/components/Schedule.astro` (`.schedule`)',
      '- **Why:** Visitors scan sessions by day before comparing levels.',
      '- **Tokens:** `--color-page`, `--spacing-content`',
      '- **Do:** `audit/settled/schedule-1440.png`',
      '- **Avoid:** `audit/settled/schedule-avoid.png` — stacked card boxes hid Tuesday slots',
    ].join('\n'),
  );
  writeFileSync(
    path.join(worldDir, 'faces.md'),
    [
      '# Faces',
      '- Bricolage Grotesque (`bricolage-grotesque`): sturdy display lettering',
      '- Newsreader (`newsreader`): crisp editorial serif',
    ].join('\n'),
  );
  writeFileSync(
    path.join(refsDir, 'references.md'),
    [
      '# References',
      '### Selected',
      '| id | note | capture |',
      '| --- | --- | --- |',
      '| Ref A | Wide ruled index with clear hierarchy | `audit/references/ref-a-1440.png` |',
    ].join('\n'),
  );
  writeFileSync(
    path.join(dir, 'PRODUCT.md'),
    [
      '# Brief',
      '## Assumptions',
      '- [guess] Keep footer to a single horizontal strip',
      '- Confirmed multilingual layout',
    ].join('\n'),
  );
  writeFileSync(
    path.join(dir, 'AGENTS.md'),
    [
      '# Site rules',
      '## Art Direction Record',
      '- **Aesthetic Lane:** Atelier & Craft — tactile print register',
      '- **Narrative Metaphor:** The kiln firing log pinned beside the workbench',
      '- **Governing Idea:** Every glaze and firing recorded as a ledger entry',
      '- **Typography Pairing:** Display: Newsreader, Body: Inter',
      '- **Token Physics:**',
      '  - Canvas: Warm unbleached stock',
      '  - Action/Accent: Kiln cobalt',
      '  - Borders: 1px hairline rules',
      '  - Spatial Density: Standard',
      '- **Site Anti-Patterns:** No 50/50 split hero; No FAQ accordion blocks',
      '- **Motion Tier:** editorial — calm scroll reveals',
      '- **Decisions:**',
      '  - Look. Easy: Generic card grid. Ours: Ruled firing ledger with specimen swatches.',
      '  - Feature. Easy: Static gallery. Ours: Filterable glaze index.',
      '  - Content. Easy: Marketing blurb. Ours: Real firing dates and clay bodies.',
      '- **World:**',
      '  - Source object: Ceramic test tile',
      '  - Inventory: Firing log; Glaze test wall; Bench register',
      '  - Objects: Opening ledger; Specimen strip',
      '  - Surfaces: Warm paper',
      '  - Motion: Gentle ink fade',
      '- **Settled Treatments:**',
      '  - Weekly schedule: ruled rows (owner, 2026-12-20) -> `audit/settled/schedule.md`',
    ].join('\n'),
  );

  const ctx = readReviewContext(dir);
  assert.equal(ctx.present, true);
  assert.equal(ctx.isLaneStub, false);
  assert.equal(ctx.record.governingIdea, 'Every glaze and firing recorded as a ledger entry');
  assert.equal(ctx.record.decisions.length, 3);
  assert.equal(ctx.record.decisions[0].category, 'Look');
  assert.equal(ctx.record.decisions[0].easy, 'Generic card grid');
  assert.equal(ctx.record.antiPatterns.length, 2);
  assert.equal(ctx.record.settled.length, 1);
  assert.equal(ctx.record.settled[0].why, 'Visitors scan sessions by day before comparing levels.');
  assert.deepEqual(ctx.record.settled[0].doImages, ['audit/settled/schedule-1440.png']);
  assert.deepEqual(ctx.record.settled[0].avoidImages, ['audit/settled/schedule-avoid.png']);
  assert.equal(ctx.assumptions.filter((a) => a.isGuess).length, 1);
  assert.equal(ctx.references.length, 1);
  assert.deepEqual(ctx.references[0].images, ['audit/references/ref-a-1440.png']);

  // Dynamic section suggestions put World inventory first and strip banned Feature split
  const labels = ctx.sectionSuggestions.map((s) => s.label);
  assert.equal(labels[0], 'Firing log');
  assert.equal(ctx.sectionSuggestions[0].source, 'world');
  assert.ok(!labels.includes('Feature split'));
  assert.ok(!labels.includes('FAQ'));

  // Dynamic font options come from record + faces.md with zero hardcoded startup pairings
  assert.equal(ctx.fontOptions[0].label, 'Keep site fonts');
  assert.ok(ctx.fontOptions.some((f) => /Newsreader/.test(f.label)));
  assert.ok(ctx.fontOptions.some((f) => /Bricolage Grotesque/.test(f.label)));
  assert.ok(!ctx.fontOptions.some((f) => /Space Grotesk|Syne|Fraunces|Instrument Serif/.test(f.label)));

  // insertSpec keeps site-derived section types intact instead of coercing to Custom
  const customInsert = sanitizeCommentInput({
    kind: 'insert',
    page: '/',
    selector: '#hero',
    insertSpec: { position: 'after', anchorSelector: '#hero', anchorLabel: 'Hero', sectionType: 'Firing log' },
    text: 'Add firing log section',
  });
  assert.equal(customInsert.insertSpec.sectionType, 'Firing log');

  // Asset resolver allows settled/references images and blocks traversal or other roots
  assert.ok(resolveContextAsset(dir, 'audit/settled/schedule-1440.png'));
  assert.ok(resolveContextAsset(dir, 'audit/references/ref-a-1440.png'));
  assert.equal(resolveContextAsset(dir, 'audit/settled/schedule.md'), null);
  assert.equal(resolveContextAsset(dir, '../secret.png'), null);
  assert.equal(resolveContextAsset(dir, 'secret.png'), null);

  const server = createReviewServer({ dir: siteDir, port: 0, store: storePath, noCapture: true, projectRoot: dir });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const ctxRes = await fetch(`${base}/__review/context`);
    assert.equal(ctxRes.status, 200);
    const body = await ctxRes.json();
    assert.equal(body.record.governingIdea, 'Every glaze and firing recorded as a ledger entry');

    const imgRes = await fetch(`${base}/__review/context-asset/audit/settled/schedule-1440.png`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/png');

    const blockedMd = await fetch(`${base}/__review/context-asset/audit/settled/schedule.md`);
    assert.equal(blockedMd.status, 404);

    const blockedTrav = await fetch(`${base}/__review/context-asset/audit/settled/..%2F..%2Fsecret.png`);
    assert.equal(blockedTrav.status, 404);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('human-gated learnings loop enforces rationale, non-motif guardrails, approval gate, 2-strike suggestions, and rule retirement', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-learnings-'));
  const siteDir = path.join(dir, 'concepts');
  const storePath = path.join(dir, 'audit', 'review-comments.json');
  mkdirSync(siteDir, { recursive: true });
  mkdirSync(path.dirname(storePath), { recursive: true });
  writeFileSync(path.join(siteDir, 'index.html'), '<!doctype html><html><body><main><section id="hero"><h1>Studio</h1></section></main></body></html>');
  writeFileSync(
    path.join(dir, 'PRODUCT.md'),
    '# Brief\n## Assumptions\n- [guess] Keep primary navigation to 4 links\n',
  );
  writeFileSync(
    path.join(dir, 'AGENTS.md'),
    [
      '# Site rules',
      '## Art Direction Record',
      '- **Aesthetic Lane:** Editorial Paper',
      '- **Narrative Metaphor:** Printed exhibition sheet',
      '- **Typography Pairing:** Display: Newsreader, Body: Inter',
      '- **Token Physics:**',
      '  - Canvas: Warm paper',
      '  - Action/Accent: Deep ink',
      '  - Borders: 1px hairline',
      '  - Spatial Density: Standard',
      '- **Site Anti-Patterns:** No 50/50 split hero; No card soup on lists',
      '- **Motion Tier:** editorial — calm reveals',
    ].join('\n'),
  );

  // Missing rationale (why) is rejected; motif terms are blocked from craft-instinct
  assert.match(sanitizeLearningInput({ rule: 'Keep lines short', scope: 'site-antipattern' }).error, /why/i);
  assert.ok(validateNonMotifCraftInstinct('Use #ff6600 terracotta accent everywhere', 'Looks warm'));
  assert.ok(validateNonMotifCraftInstinct('Use Fraunces serif display headings', 'Editorial feel'));
  assert.equal(validateNonMotifCraftInstinct('Keep body copy under 65ch for fast scanning', 'Long lines slow reading'), null);
  assert.match(
    sanitizeLearningInput({ rule: 'Always use pill header', why: 'Consistent look', scope: 'craft-instinct' }).error,
    /non-motif/i,
  );

  // Unapproved learning MUST be refused by applyApprovedLearning
  assert.throws(
    () => applyApprovedLearning({ learning: { id: 'l-1', status: 'proposed', scope: 'site-antipattern', rule: 'No stat strips', why: 'Distracts from lead' }, projectRoot: dir }),
    /only human-approved learnings/,
  );

  // 2-strike suggestions from review comments + [guess] from PRODUCT.md
  const seedStore = readStore(storePath);
  seedStore.comments = [
    { id: 'c-1', status: 'resolved', kind: 'element', page: '/', selector: '#hero p', sectionSelector: '#hero', sectionLabel: 'Hero', tags: ['too-wordy'], text: 'Trim intro' },
    { id: 'c-2', status: 'open', kind: 'element', page: '/', selector: '#hero h1', sectionSelector: '#hero', sectionLabel: 'Hero', tags: ['too-wordy'], text: 'Shorter lead' },
    { id: 'c-3', status: 'open', kind: 'element', page: '/', selector: '#work', sectionSelector: '#work', sectionLabel: 'Work index', tags: ['keep'], text: 'Ruled rows look crisp' },
  ];
  writeStore(storePath, seedStore);

  const suggested = suggestLearnings({ store: seedStore, projectRoot: dir });
  assert.ok(suggested.some((c) => c.scope === 'site-antipattern' && /copy|word/i.test(c.rule) && c.evidence.length === 2));
  assert.ok(suggested.some((c) => c.scope === 'site-settled' && /Work index/i.test(c.rule)));
  assert.ok(suggested.some((c) => c.sourceGuess === 'Keep primary navigation to 4 links'));

  // HTTP server: propose, human decision, and retirement queueing do NOT stamp lastSentAt before Send
  const server = createReviewServer({ dir: siteDir, port: 0, store: storePath, noCapture: true, projectRoot: dir });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const p1 = await fetch(`${base}/__review/learnings`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rule: 'No bottom hero stat strips',
        why: 'Clutters the opening visual stage without real visitor proof',
        scope: 'site-antipattern',
        evidence: ['c-1', 'c-2'],
      }),
    });
    assert.equal(p1.status, 201);
    const l1 = (await p1.json()).learning;
    assert.equal(l1.id, 'l-1');
    assert.equal(l1.status, 'proposed');

    const p2 = await fetch(`${base}/__review/learnings`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rule: 'Keep primary navigation to 4 links',
        why: 'Owner confirmed concise header keeps single-row clarity on laptops',
        scope: 'site-settled',
        slug: 'header-nav',
        source: 'src/components/Header.astro',
        sourceGuess: 'Keep primary navigation to 4 links',
        evidence: ['PRODUCT.md'],
      }),
    });
    assert.equal(p2.status, 201);
    const l2 = (await p2.json()).learning;

    // Owner approves both via HTTP; lastSentAt stays null until explicit Send
    const dec1 = await fetch(`${base}/__review/learnings/${l1.id}/decision`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'approve' }),
    });
    assert.equal(dec1.status, 200);
    assert.equal((await dec1.json()).store.lastSentAt, null);

    const dec2 = await fetch(`${base}/__review/learnings/${l2.id}/decision`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'approve' }),
    });
    assert.equal(dec2.status, 200);

    // formatText surfaces human-approved learnings with exact apply-learning commands
    const current = readStore(storePath);
    const formatted = formatText([], storePath, current);
    assert.match(formatted, /Approved learnings to apply \(human-approved\):/);
    assert.match(formatted, /apply-learning l-1/);
    assert.match(formatted, /apply-learning l-2/);

    // Apply approved learnings deterministically and verify AGENTS.md remains valid
    const res1 = applyApprovedLearning({ learning: current.learnings[0], projectRoot: dir });
    assert.deepEqual(res1.touched, ['AGENTS.md']);
    const res2 = applyApprovedLearning({ learning: current.learnings[1], projectRoot: dir, date: '2026-12-26' });
    assert.ok(res2.touched.includes('audit/settled/header-nav.md'));
    assert.ok(res2.touched.includes('AGENTS.md'));
    assert.ok(res2.touched.includes('PRODUCT.md'));

    const agentsAfter = readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    assert.deepEqual(validateRecord(agentsAfter), []);
    assert.match(agentsAfter, /No bottom hero stat strips/);
    assert.match(agentsAfter, /audit\/settled\/header-nav\.md/);
    const exemplarAfter = readFileSync(path.join(dir, 'audit', 'settled', 'header-nav.md'), 'utf8');
    assert.match(exemplarAfter, /- \*\*Why:\*\* Owner confirmed concise header/);
    const productAfter = readFileSync(path.join(dir, 'PRODUCT.md'), 'utf8');
    assert.doesNotMatch(productAfter, /\[guess\]/);
    assert.match(productAfter, /Keep primary navigation to 4 links/);

    // Queue and apply rule retirement via HTTP + helper
    const retRes = await fetch(`${base}/__review/retirements`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: 'antipattern', match: 'No bottom hero stat strips' }),
    });
    assert.equal(retRes.status, 201);
    const ret = (await retRes.json()).retirement;
    assert.match(formatText([], storePath, readStore(storePath)), /retire-rule --id ret-1/);

    const retiredAnti = applyRuleRetirement({ retirement: ret, projectRoot: dir });
    assert.equal(retiredAnti.remainingCount, 2);
    assert.doesNotMatch(readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'), /No bottom hero stat strips/);

    // Refuses to drop Site Anti-Patterns below 2 items
    assert.throws(
      () => applyRuleRetirement({ retirement: { target: 'antipattern', match: 'No card soup on lists' }, projectRoot: dir }),
      /at least 2 concrete bans/,
    );

    // Retiring a Settled Treatment removes it cleanly
    const retiredSettled = applyRuleRetirement({ retirement: { target: 'settled', match: 'audit/settled/header-nav.md' }, projectRoot: dir });
    assert.equal(retiredSettled.remainingCount, 0);
    assert.doesNotMatch(readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'), /header-nav\.md/);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('reviewer DOUBT pins, imported floor findings, explore/harden modes, and rethink rule-loosening work end to end', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-doubt-'));
  const conceptsDir = path.join(dir, 'audit', 'visual-concepts', 'r1');
  const storePath = path.join(conceptsDir, 'review-comments.json');
  mkdirSync(conceptsDir, { recursive: true });
  writeFileSync(path.join(conceptsDir, 'index.html'), '<!doctype html><html><body><main><section id="hero"><h1>Opening</h1></section></main></body></html>');

  // parseArgs auto-defaults to explore for visual-concepts dirs and harden for proxy
  assert.equal(parseArgs(['serve', '--dir', 'audit/visual-concepts/r1']).reviewMode, 'explore');
  assert.equal(parseArgs(['serve', '--dir', 'audit/visual-concepts/r1', '--mode', 'harden']).reviewMode, 'harden');
  assert.equal(parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321']).reviewMode, 'harden');
  assert.equal(parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--mode', 'explore']).reviewMode, 'explore');
  assert.throws(() => parseArgs(['serve', '--dir', 'audit/visual-concepts/r1', '--mode', 'bogus']), /explore or harden/);

  // Rethink verdict prompts explicit temporary rule loosening
  const rethinkTxt = formatText([], storePath, { direction: 'rethink', comments: [] });
  assert.match(rethinkTxt, /temporarily loosened/i);

  // CLI raise-doubt + import-findings
  const findingsFile = path.join(dir, 'audit-ui.json');
  writeFileSync(findingsFile, JSON.stringify({
    findings: [
      { severity: 'error', rule: 'covered-action', route: '/', selector: '#hero a', message: 'Sticky header overlaps CTA at 390px' },
      { severity: 'warn', rule: 'even-rhythm', route: '/about', message: 'Repeated section gap' },
    ],
  }));

  execFileSync(process.execPath, [
    SCRIPT, 'raise-doubt',
    '--route', '/',
    '--selector', '#hero',
    '--question', 'Keep full-bleed photo or switch to typographic opening?',
    '--options', 'Full-bleed photo|Typographic opening',
    '--rule-ref', 'Governing Idea vs. Opening format',
    '--store', storePath,
  ], { encoding: 'utf8' });

  execFileSync(process.execPath, [
    SCRIPT, 'import-findings',
    '--file', findingsFile,
    '--source', 'audit:ui',
    '--store', storePath,
  ], { encoding: 'utf8' });

  const afterRaise = readStore(storePath);
  assert.equal(afterRaise.comments.length, 1);
  assert.equal(afterRaise.comments[0].kind, 'doubt');
  assert.equal(afterRaise.comments[0].author, 'reviewer');
  assert.deepEqual(afterRaise.comments[0].options, ['Full-bleed photo', 'Typographic opening']);
  assert.equal(afterRaise.lastSentAt, null);

  const diags = readDiagnostics(conceptsDir);
  assert.equal(diags.findings.length, 2);
  assert.equal(diags.findings[0].severity, 'error');
  assert.equal(diags.findings[0].source, 'audit:ui');

  const server = createReviewServer({ dir: conceptsDir, port: 0, store: storePath, noCapture: true, projectRoot: dir });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    // Shell defaults to explore mode for visual-concepts dir
    const shellRes = await fetch(`${base}/__review/shell?path=%2F`);
    const shellHtml = await shellRes.text();
    assert.match(shellHtml, /data-review-mode="explore"/);

    // Imported diagnostics served cleanly
    const diagRes = await fetch(`${base}/__review/diagnostics`);
    assert.equal(diagRes.status, 200);
    assert.equal((await diagRes.json()).findings.length, 2);

    // Owner answers doubt via HTTP; lastSentAt remains null until explicit Send
    const ansRes = await fetch(`${base}/__review/comments/c-1/answer`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ choice: 'Typographic opening', note: 'Matches print metaphor better' }),
    });
    assert.equal(ansRes.status, 200);
    const ansData = await ansRes.json();
    assert.equal(ansData.comment.resolution.choice, 'Typographic opening');
    assert.equal(ansData.store.lastSentAt, null);

    // formatText renders doubt question, options, rule, and owner call
    const txt = formatText(ansData.store.comments, storePath, ansData.store);
    assert.match(txt, /doubt:\s+Keep full-bleed photo/);
    assert.match(txt, /options:\s+Full-bleed photo \| Typographic opening/);
    assert.match(txt, /rule:\s+Governing Idea vs\. Opening format/);
    assert.match(txt, /call:\s+Typographic opening \(Matches print metaphor better\)/);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('brief & assumptions: parses PRODUCT.md confidence, deferred scope, and [guess] Confirm/Reject/Undo + apply-assumption', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-brief-'));
  const siteDir = path.join(dir, 'concepts');
  const storePath = path.join(dir, 'audit', 'review-comments.json');
  mkdirSync(siteDir, { recursive: true });
  mkdirSync(path.dirname(storePath), { recursive: true });
  writeFileSync(path.join(siteDir, 'index.html'), '<!doctype html><html><body><main><section id="hero"><h1>Workshop</h1></section></main></body></html>');

  // 1. Missing PRODUCT.md returns clean empty brief structure
  const missingCtx = readReviewContext(dir);
  assert.equal(missingCtx.brief.present, false);
  assert.equal(missingCtx.brief.hasContent, false);
  assert.deepEqual(missingCtx.brief.assumptions, []);
  assert.deepEqual(missingCtx.brief.deferred, []);
  assert.deepEqual(missingCtx.brief.evidence, []);

  // 2. Unmodified PRODUCT.example.md template produces present=true, hasContent=false (no template bracket leaks)
  const exampleMd = readFileSync(new URL('../PRODUCT.example.md', import.meta.url), 'utf8');
  writeFileSync(path.join(dir, 'PRODUCT.md'), exampleMd);
  const templateCtx = readReviewContext(dir);
  assert.equal(templateCtx.brief.present, true);
  assert.equal(templateCtx.brief.hasContent, false);
  assert.deepEqual(templateCtx.brief.deferred, []);
  assert.deepEqual(templateCtx.brief.evidence, []);
  assert.equal(templateCtx.brief.leadMessage, null);

  // 3. Populated PRODUCT.md parses lead message, [guess] assumptions, deferred scope, evidence confidence, open questions, and placeholders
  const productContent = [
    '# Product',
    '',
    '<!-- internal comment with - [guess] ignored -->',
    '',
    '## Positioning',
    '- Recommended lead message: Hand-built timber joinery in three weeks (assumed)',
    '',
    '## Capabilities and Constraints',
    '- Included: Service overview and workshop enquiry form',
    '- Deferred or excluded: Online payment portal; Client login area',
    '  - Automated quote calculator (deferred to phase 2)',
    '',
    '## Evidence on Hand',
    '| Claim or material | Source | Permitted use / verification status | Owner | Intended placement or gap action |',
    '| --- | --- | --- | --- | --- |',
    '| 24 completed kitchen commissions since 2021 | Workshop ledger 2026 | approved use | Owner | Home proof strip |',
    '| Three-week lead time for standard benches | Draft note | draft | Agent | Services opening |',
    '| Client residential interior photos | Private folder | restricted (private-only) | Owner | Hold for consent |',
    '',
    '## Placeholders',
    '- Home: [[placeholder: workshop portrait]]',
    '',
    '## Assumptions',
    '- [guess] Keep footer links to a single compact row',
    '- [guess]: Use plain enquiry form without phone number',
    '- Confirmed French-first copy with formal vous',
    '```md',
    '- [guess] Fenced example must never be parsed or mutated',
    '```',
    '',
    '## Decisions and open questions',
    '| Topic | Decision or question | Status | Alternatives rejected & revisit trigger | Evidence / owner |',
    '| --- | --- | --- | --- | --- |',
    '| Domain | Keep existing domain | approved | New domain | Owner |',
    '| Pricing | Show starting ranges or quote-only? | unresolved | Full table | Pending call |',
    '',
  ].join('\n');
  writeFileSync(path.join(dir, 'PRODUCT.md'), productContent);

  const ctx = readReviewContext(dir);
  assert.equal(ctx.brief.present, true);
  assert.equal(ctx.brief.hasContent, true);
  assert.equal(ctx.brief.leadMessage?.confidence, 'assumed');
  assert.match(ctx.brief.leadMessage?.text ?? '', /Hand-built timber joinery/);
  assert.deepEqual(ctx.brief.deferred, [
    'Online payment portal',
    'Client login area',
    'Automated quote calculator (deferred to phase 2)',
  ]);
  assert.equal(ctx.brief.evidence.length, 3);
  assert.deepEqual(ctx.brief.evidenceSummary, { total: 3, backed: 1, unverified: 1, restricted: 1 });
  assert.equal(ctx.brief.evidence[0].confidence, 'backed');
  assert.equal(ctx.brief.evidence[1].confidence, 'unverified');
  assert.equal(ctx.brief.evidence[2].confidence, 'restricted');
  assert.equal(ctx.brief.openQuestions.length, 1);
  assert.equal(ctx.brief.openQuestions[0].topic, 'Pricing');
  assert.equal(ctx.brief.placeholders.length, 1);
  assert.equal(ctx.brief.assumptions.length, 3);
  assert.equal(ctx.brief.assumptions.filter((a) => a.isGuess).length, 2);
  assert.equal(ctx.brief.assumptions[0].text, 'Keep footer links to a single compact row');
  assert.equal(ctx.brief.assumptions[1].text, 'Use plain enquiry form without phone number');

  // Input validation & backward-compatible store loading
  assert.match(sanitizeAssumptionDecisionInput({ action: 'bogus', text: 'x' }).error, /action must be/);
  assert.match(sanitizeAssumptionDecisionInput({ action: 'confirm', text: '' }).error, /text is required/);
  writeFileSync(storePath, JSON.stringify({ version: 1, nextId: 1, revision: 0, comments: [] }));
  const legacyStore = readStore(storePath);
  assert.deepEqual(legacyStore.assumptionDecisions, []);
  assert.equal(legacyStore.nextAssumptionId, 1);

  // parseArgs validation for apply-assumption
  assert.throws(() => parseArgs(['apply-assumption']), /requires <assumption-id>/);
  assert.equal(parseArgs(['apply-assumption', 'a-1']).id, 'a-1');
  assert.equal(parseArgs(['apply-assumption', '--all']).all, true);

  // HTTP server: Confirm / Reject / Reopen endpoints do not stamp lastSentAt before explicit Send
  const server = createReviewServer({ dir: siteDir, port: 0, store: storePath, noCapture: true, projectRoot: dir });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const badRes = await fetch(`${base}/__review/assumptions/decision`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Keep footer links to a single compact row', action: 'invalid' }),
    });
    assert.equal(badRes.status, 400);

    const confirmRes = await fetch(`${base}/__review/assumptions/decision`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Keep footer links to a single compact row', action: 'confirm' }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmData = await confirmRes.json();
    assert.equal(confirmData.decision.id, 'a-1');
    assert.equal(confirmData.decision.status, 'confirmed');
    assert.equal(confirmData.store.lastSentAt, null);

    const rejectRes = await fetch(`${base}/__review/assumptions/decision`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Use plain enquiry form without phone number', action: 'reject' }),
    });
    assert.equal(rejectRes.status, 200);
    const rejectData = await rejectRes.json();
    assert.equal(rejectData.decision.id, 'a-2');
    assert.equal(rejectData.decision.status, 'rejected');

    // GET /__review/assumptions returns both decisions
    const listRes = await fetch(`${base}/__review/assumptions`);
    assert.equal(listRes.status, 200);
    assert.equal((await listRes.json()).assumptionDecisions.length, 2);

    // suggestLearnings skips [guess] assumptions already decided via Brief & Assumptions
    const suggested = suggestLearnings({ store: readStore(storePath), projectRoot: dir });
    assert.equal(suggested.filter((c) => c.sourceGuess).length, 0);

    // formatText renders Brief assumption decisions with apply-assumption CLI commands
    const formatted = formatText([], storePath, readStore(storePath));
    assert.match(formatted, /Brief assumption decisions \(human-decided\):/);
    assert.match(formatted, /a-1 \[confirmed\] Keep footer links to a single compact row -> run: npm run design:review -- apply-assumption a-1/);
    assert.match(formatted, /a-2 \[rejected\] Use plain enquiry form without phone number -> run: npm run design:review -- apply-assumption a-2/);

    // Undo (reopen) removes decision cleanly, then re-reject to test CLI apply
    const undoRes = await fetch(`${base}/__review/assumptions/decision`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Use plain enquiry form without phone number', action: 'reopen' }),
    });
    assert.equal(undoRes.status, 200);
    assert.equal((await undoRes.json()).store.assumptionDecisions.length, 1);

    await fetch(`${base}/__review/assumptions/decision`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Use plain enquiry form without phone number', action: 'reject' }),
    });

    // applyAssumptionDecision refuses non-decided status
    assert.throws(
      () => applyAssumptionDecision({ decision: { id: 'a-1', status: 'applied', text: 'x' }, projectRoot: dir }),
      /only human-confirmed or human-rejected/,
    );

    // CLI apply-assumption --all applies both decisions to PRODUCT.md and preserves fenced block
    const cliOut = execFileSync(process.execPath, [SCRIPT, 'apply-assumption', '--all', '--store', storePath], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.match(cliOut, /a-1: applied \[confirmed\] -> PRODUCT\.md/);
    assert.match(cliOut, /a-3: applied \[rejected\] -> PRODUCT\.md/);

    const productAfter = readFileSync(path.join(dir, 'PRODUCT.md'), 'utf8');
    assert.match(productAfter, /^- Keep footer links to a single compact row$/m);
    assert.doesNotMatch(productAfter, /Use plain enquiry form without phone number/);
    assert.match(productAfter, /Fenced example must never be parsed or mutated/);

    // Applied decision returns 409 on further mutation attempts
    const conflictRes = await fetch(`${base}/__review/assumptions/decision`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Keep footer links to a single compact row', action: 'reject' }),
    });
    assert.equal(conflictRes.status, 409);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('brief & assumptions edge cases: bold labels, negated evidence, >12 priority, >280-char/multi-line guesses, HTML comments, and partial apply-assumption', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-brief-edge-'));
  const storePath = path.join(dir, 'audit', 'review-comments.json');
  mkdirSync(path.dirname(storePath), { recursive: true });
  try {
    const longGuess = 'Assume every service landing page leads with a workshop bench photograph, two-line plain statement of lead time, transparent pricing band, and direct enquiry link instead of a multi-step wizard or quote request modal so small-batch buyers know immediately whether the workshop fits their timeline and budget';
    assert.ok(longGuess.length > 280);

    writeFileSync(path.join(dir, 'PRODUCT.md'), [
      '# Product',
      '',
      '## Positioning',
      '- **Recommended lead message:** Hand-built timber joinery in three weeks (assumed)',
      '',
      '## Capabilities & Constraints',
      '- **Deferred or excluded:** Online checkout; Client portal',
      '',
      '## Evidence on Hand',
      '| **Claim or material** | **Source** | **Permitted use / verification status** | **Owner** | **Placement** |',
      '| --- | --- | --- | --- | --- |',
      '| 24 commissions | Workshop ledger | not confirmed | Owner | Home |',
      '| Local delivery | no source | | Owner | Services |',
      '| Private case study | Client email | internal only (NDA) | Owner | Hold |',
      ...Array.from({ length: 12 }, (_, i) => `| Backed claim ${i + 1} | Ledger ${i + 1} | approved use | Owner | Page ${i + 1} |`),
      '| Late restricted photo | Private folder | restricted | Owner | Hold |',
      '',
      '## Assumptions',
      '<!--',
      '- [guess] Keep footer compact',
      '-->',
      '- [guess] Keep footer compact',
      '  - [guess] Indented sub-assumption',
      '- [guess] Wrapped assumption spanning',
      '  two lines in markdown',
      '- Keep `[guess]` labels out of public copy',
      `- [guess] ${longGuess}`,
      '',
      '## Decisions & open questions',
      '| **Topic** | **Decision or question** | **Status** |',
      '| --- | --- | --- |',
      '| Pricing | Quote-only or ranges? | unresolved |',
      '',
    ].join('\n'));

    const ctx = readReviewContext(dir);
    assert.equal(ctx.brief.leadMessage?.text, 'Hand-built timber joinery in three weeks (assumed)');
    assert.equal(ctx.brief.leadMessage?.confidence, 'assumed');
    assert.deepEqual(ctx.brief.deferred, ['Online checkout', 'Client portal']);
    assert.equal(ctx.brief.evidence.length, 12);
    assert.deepEqual(ctx.brief.evidenceSummary, { total: 16, backed: 12, unverified: 2, restricted: 2 });
    assert.equal(ctx.brief.evidence[0].claim, '24 commissions');
    assert.equal(ctx.brief.evidence[0].confidence, 'unverified');
    assert.equal(ctx.brief.evidence[1].claim, 'Local delivery');
    assert.equal(ctx.brief.evidence[1].confidence, 'unverified');
    assert.equal(ctx.brief.evidence[2].claim, 'Private case study');
    assert.equal(ctx.brief.evidence[2].confidence, 'restricted');
    assert.equal(ctx.brief.evidence.some((e) => e.claim === 'Late restricted photo' && e.confidence === 'restricted'), true);
    assert.equal(ctx.brief.assumptions.some((a) => !a.isGuess && a.text === 'Keep `[guess]` labels out of public copy'), true);
    assert.equal(ctx.brief.assumptions.some((a) => a.isGuess && a.text === 'Wrapped assumption spanning two lines in markdown'), true);
    assert.equal(ctx.brief.openQuestions.length, 1);
    assert.equal(ctx.brief.openQuestions[0].topic, 'Pricing');

    // >280-char assumption round-trips through sanitizer and applyAssumptionDecision
    const san = sanitizeAssumptionDecisionInput({ text: longGuess, action: 'confirm' });
    assert.equal(san.text, longGuess);
    applyAssumptionDecision({ decision: { id: 'a-long', text: san.text, status: 'confirmed' }, projectRoot: dir });

    // HTML comments, leading indentation, and multi-line wrapped bullets update cleanly
    applyAssumptionDecision({ decision: { id: 'a-1', text: 'Keep footer compact', status: 'rejected' }, projectRoot: dir });
    applyAssumptionDecision({ decision: { id: 'a-2', text: 'Indented sub-assumption', status: 'confirmed' }, projectRoot: dir });
    applyAssumptionDecision({ decision: { id: 'a-3', text: 'Wrapped assumption spanning two lines in markdown', status: 'rejected' }, projectRoot: dir });
    const afterMd = readFileSync(path.join(dir, 'PRODUCT.md'), 'utf8');
    assert.ok(afterMd.includes('<!--\n- [guess] Keep footer compact\n-->'));
    assert.ok(afterMd.includes('  - Indented sub-assumption'));
    assert.ok(!afterMd.includes('two lines in markdown'));
    assert.ok(afterMd.includes(`- ${longGuess}`));
    assert.ok(afterMd.includes('- Keep `[guess]` labels out of public copy'));

    // Negated bullet evidence does not falsely classify as backed
    const bulletDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-brief-bullet-'));
    try {
      writeFileSync(path.join(bulletDir, 'PRODUCT.md'), '## Evidence on Hand\n- No testimonials supplied yet — do not fabricate\n');
      assert.equal(readReviewContext(bulletDir).brief.evidence[0]?.confidence, 'unverified');
    } finally {
      rmSync(bulletDir, { recursive: true, force: true });
    }

    // Partial failure in CLI apply-assumption --all persists already-applied decisions before throwing
    writeFileSync(path.join(dir, 'PRODUCT.md'), '## Assumptions\n- [guess] First assumption\n');
    const st = emptyStore();
    st.nextAssumptionId = 3;
    st.assumptionDecisions = [
      { id: 'a-1', text: 'First assumption', status: 'confirmed' },
      { id: 'a-2', text: 'Edited assumption no longer in file', status: 'confirmed' },
    ];
    writeStore(storePath, st);
    assert.throws(() => {
      execFileSync(process.execPath, [SCRIPT, 'apply-assumption', '--all', '--store', storePath], {
        cwd: dir,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    });
    const afterStore = readStore(storePath);
    assert.equal(afterStore.assumptionDecisions[0].status, 'applied');
    assert.equal(afterStore.assumptionDecisions[1].status, 'confirmed');
    assert.match(readFileSync(path.join(dir, 'PRODUCT.md'), 'utf8'), /^- First assumption$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('review-context expands section suggestions with anti-pattern filtering, extracts declared grounds, and detects platformProfile', async () => {
  for (const expected of ['Pricing', 'Reviews / Proof', 'FAQ', 'Call to action', 'Comparison', 'Metrics / Facts']) {
    assert.ok(DEFAULT_SECTION_SUGGESTIONS.includes(expected), `Expected ${expected} in DEFAULT_SECTION_SUGGESTIONS`);
  }

  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-handover-ctx-'));
  const staticDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-static-prof-'));
  const sveltiaDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-sveltia-prof-'));
  const brokenCssDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-badcss-'));
  try {
    mkdirSync(path.join(dir, 'src', 'styles'), { recursive: true });
    mkdirSync(path.join(dir, 'concepts'), { recursive: true });
    writeFileSync(path.join(dir, 'concepts', 'index.html'), '<!doctype html><html><body><main><section id="hero"><h1>Home</h1></section></main></body></html>');
    writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'site-emdash', dependencies: { emdash: '1.8.0' } }));
    writeFileSync(
      path.join(dir, 'src', 'styles', 'global.css'),
      [
        '@theme static {',
        '  --color-kraft: oklch(91% 0.03 75);',
        '  --color-ink: #1a1a1c;',
        '}',
        '[data-ground="kraft"] {',
        '  --ground-bg: var(--color-kraft);',
        '  --ground-text: var(--color-ink);',
        '  --ground-scheme: light;',
        '}',
        '[data-ground="warm-slate"] {',
        '  --ground-bg: oklch(26% 0.02 250);',
        '  --ground-text: oklch(96% 0.006 250);',
        '  --ground-scheme: dark;',
        '}',
      ].join('\n'),
    );
    writeFileSync(
      path.join(dir, 'AGENTS.md'),
      [
        '## Art Direction Record',
        '- **Aesthetic Lane:** Atelier & Craft',
        '- **Narrative Metaphor:** Workshop ledger',
        '- **Governing Idea:** Real craft work without SaaS clichés',
        '- **Typography Pairing:** Display: Newsreader, Body: Inter',
        '- **Token Physics:**',
        '  - Canvas: Warm paper',
        '  - Action/Accent: Cobalt',
        '  - Borders: 1px hairline',
        '  - Spatial Density: Standard',
        '- **Site Anti-Patterns:** No pricing tables; No FAQ accordion; No comparison matrix; No metrics bar; No testimonials; No CTA banners',
        '- **World:**',
        '  - Source object: Press sheet',
        '  - Inventory: Folio index; Studio bench',
        '  - Objects: Ledger strip',
      ].join('\n'),
    );

    const ctx = readReviewContext(dir);
    assert.equal(ctx.platformProfile, 'emdash');
    assert.equal(ctx.grounds.length, 2);
    assert.deepEqual(ctx.grounds[0], {
      name: 'kraft',
      label: 'Kraft',
      bg: 'oklch(91% 0.03 75)',
      text: '#1a1a1c',
    });
    assert.deepEqual(ctx.grounds[1], {
      name: 'warm-slate',
      label: 'Warm slate',
      bg: 'oklch(26% 0.02 250)',
      text: 'oklch(96% 0.006 250)',
    });

    // World items come first; every banned archetype is excluded cleanly
    const labels = ctx.sectionSuggestions.map((s) => s.label);
    assert.equal(labels[0], 'Folio index');
    assert.equal(ctx.sectionSuggestions[0].source, 'world');
    for (const banned of ['Pricing', 'FAQ', 'Comparison', 'Metrics / Facts', 'Reviews / Proof', 'Call to action']) {
      assert.ok(!labels.includes(banned), `Expected banned "${banned}" to be excluded`);
    }
    assert.ok(labels.includes('Editorial band'));
    assert.ok(labels.includes('Contact'));

    // Static and static-sveltia profile detection via baseline.config.json and package.json
    writeFileSync(path.join(staticDir, 'baseline.config.json'), JSON.stringify({ schemaVersion: 1, platformProfile: 'static' }));
    assert.equal(detectPlatformProfile(staticDir), 'static');
    assert.deepEqual(parseDeclaredGrounds(staticDir), []);

    writeFileSync(path.join(sveltiaDir, 'baseline.config.json'), JSON.stringify({ schemaVersion: 1, platformProfile: 'static-sveltia' }));
    assert.equal(detectPlatformProfile(sveltiaDir), 'static-sveltia');

    // Malformed CSS fails closed to empty grounds list without throwing
    mkdirSync(path.join(brokenCssDir, 'src', 'styles'), { recursive: true });
    writeFileSync(path.join(brokenCssDir, 'src', 'styles', 'global.css'), '[data-ground="broken" { --ground-bg: ');
    assert.deepEqual(parseDeclaredGrounds(brokenCssDir), []);

    // Conditional @media :root overrides must not pollute default ground swatches, and unresolved var() becomes ''
    const mediaCssDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-mediacss-'));
    try {
      mkdirSync(path.join(mediaCssDir, 'src', 'styles'), { recursive: true });
      writeFileSync(
        path.join(mediaCssDir, 'src', 'styles', 'global.css'),
        [
          ':root { --color-paper: #f6f2e8; --color-ink: #1b1917; }',
          '@media (prefers-color-scheme: dark) { :root { --color-paper: #0a0a0a; } }',
          '[data-ground="paper"] { --ground-bg: var(--color-paper); --ground-text: var(--color-ink); }',
          '[data-ground="missing-var"] { --ground-bg: var(--does-not-exist); --ground-text: var(--also-missing); }',
        ].join('\n'),
      );
      const parsedMedia = parseDeclaredGrounds(mediaCssDir);
      assert.deepEqual(parsedMedia[0], { name: 'paper', label: 'Paper', bg: '#f6f2e8', text: '#1b1917' });
      assert.deepEqual(parsedMedia[1], { name: 'missing-var', label: 'Missing var', bg: '', text: '' });

      // Anti-patterns without leading "No " still exclude banned archetypes, while positive Governing Idea mentions do not
      writeFileSync(
        path.join(mediaCssDir, 'AGENTS.md'),
        [
          '## Art Direction Record',
          '- **Aesthetic Lane:** Editorial Paper',
          '- **Narrative Metaphor:** Press proof',
          '- **Governing Idea:** Transparent pricing and real customer reviews with zero gimmicks',
          '- **Typography Pairing:** Display: Newsreader, Body: Inter',
          '- **Token Physics:**',
          '  - Canvas: Paper',
          '  - Action/Accent: Cobalt',
          '  - Borders: 1px hairline',
          '  - Spatial Density: Standard',
          '- **Site Anti-Patterns:** FAQ accordions; Comparison matrix; KPI stat bars; Generic CTA banners; 50/50 split hero',
        ].join('\n'),
      );
      const positiveCtx = readReviewContext(mediaCssDir);
      const posLabels = positiveCtx.sectionSuggestions.map((s) => s.label);
      assert.ok(posLabels.includes('Pricing'), 'Positive Governing Idea pricing mention must not ban Pricing');
      assert.ok(posLabels.includes('Reviews / Proof'), 'Positive Governing Idea reviews mention must not ban Reviews / Proof');
      for (const banned of ['FAQ', 'Comparison', 'Metrics / Facts', 'Call to action', 'Feature split']) {
        assert.ok(!posLabels.includes(banned), `Anti-pattern without leading "No " should exclude "${banned}"`);
      }
    } finally {
      rmSync(mediaCssDir, { recursive: true, force: true });
    }

    // /__review/context serves grounds and platformProfile over HTTP
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    const server = createReviewServer({ dir: path.join(dir, 'concepts'), port: 0, store: storePath, noCapture: true, projectRoot: dir });
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      const res = await fetch(`${base}/__review/context`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.platformProfile, 'emdash');
      assert.equal(body.grounds.length, 2);
      assert.equal(body.grounds[0].name, 'kraft');
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(staticDir, { recursive: true, force: true });
    rmSync(sveltiaDir, { recursive: true, force: true });
    rmSync(brokenCssDir, { recursive: true, force: true });
  }
});

test('findNearestToken snaps accurately with deterministic tie-breaking and ignores invalid inputs', () => {
  assert.ok(SCALE_TOKEN_NAMES.spacing.includes('--spacing-s'));
  assert.ok(SCALE_TOKEN_NAMES.text.includes('--text-step-2'));
  assert.ok(SCALE_TOKEN_NAMES.radius.includes('--radius-card'));

  const spacing = [
    { name: '--spacing-xs', px: 18 },
    { name: '--spacing-s', px: 24 },
    { name: '--spacing-m', px: 36 },
    { name: '--spacing-content', px: 24 },
  ];
  assert.deepEqual(findNearestToken(22, spacing), { name: '--spacing-s', px: 24, delta: -2, exact: false });
  assert.deepEqual(findNearestToken(24, spacing), { name: '--spacing-s', px: 24, delta: 0, exact: true });
  assert.deepEqual(findNearestToken(38, spacing), { name: '--spacing-m', px: 36, delta: 2, exact: false });

  const radii = [
    { name: '--radius-control', px: 6 },
    { name: '--radius-card', px: 12 },
    { name: '--radius-pill', px: 9999 },
  ];
  assert.deepEqual(findNearestToken(18, radii), { name: '--radius-card', px: 12, delta: 6, exact: false });
  assert.deepEqual(findNearestToken(8, radii), { name: '--radius-control', px: 6, delta: 2, exact: false });

  // Boundary & invalid cases
  assert.equal(findNearestToken(NaN, spacing), null);
  assert.equal(findNearestToken(-4, spacing), null);
  assert.equal(findNearestToken(16, []), null);
  assert.equal(findNearestToken(16, [{ name: 'not-a-var', px: 16 }]), null);
});

test('review-store and review-variants persist targetGround, promoteToBlock, and snapped token in tunerChanges', async () => {
  const cleanInsert = sanitizeCommentInput({
    kind: 'insert',
    page: '/',
    selector: '#hero',
    targetGround: 'Kraft',
    promoteToBlock: true,
    insertSpec: {
      position: 'after',
      anchorSelector: '#hero',
      anchorLabel: 'Hero',
      sectionType: 'Pricing',
      targetGround: 'Kraft',
    },
    text: 'Add Pricing band on kraft ground',
  });
  assert.equal(cleanInsert.targetGround, 'kraft');
  assert.equal(cleanInsert.insertSpec.targetGround, 'kraft');
  assert.equal(cleanInsert.promoteToBlock, true);

  // Default or unsafe targetGround is stripped; non-boolean promoteToBlock is stripped
  const stripped = sanitizeCommentInput({
    kind: 'insert',
    page: '/',
    selector: '#hero',
    targetGround: 'default',
    promoteToBlock: 'yes',
    insertSpec: { position: 'after', anchorSelector: '#hero', sectionType: 'FAQ', targetGround: '../evil' },
    text: 'Add FAQ',
  });
  assert.equal(stripped.targetGround, undefined);
  assert.equal(stripped.insertSpec.targetGround, undefined);
  assert.equal(stripped.promoteToBlock, undefined);

  // tunerChanges preserves valid CSS custom property token and strips malformed token names
  const cleanTune = sanitizeCommentInput({
    kind: 'tune',
    page: '/',
    selector: '.hero',
    tunerChanges: [
      { target: '.hero', property: 'padding', before: '20px', after: 'var(--spacing-s)', token: '--spacing-s' },
      { target: '.hero', property: 'gap', before: '10px', after: '16px', token: 'invalid;token' },
    ],
    text: 'Snapped hero padding',
  });
  assert.equal(cleanTune.tunerChanges[0].token, '--spacing-s');
  assert.equal(cleanTune.tunerChanges[1].token, undefined);

  const formatted = formatText([
    { id: 'c-1', status: 'open', ...cleanInsert },
    { id: 'c-2', status: 'open', ...cleanTune },
  ]);
  assert.match(formatted, /ground:\s+kraft/);
  assert.match(formatted, /cms:\s+Editable as CMS block/);
  assert.match(formatted, /\[token: --spacing-s\]/);

  // Variant Keep decision with promoteToBlock persists on manifest, store comment, and CLI list --json
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-promote-'));
  const siteDir = path.join(dir, 'site');
  const storePath = path.join(dir, 'audit', 'review-comments.json');
  mkdirSync(siteDir, { recursive: true });
  writeFileSync(path.join(siteDir, 'index.html'), '<!doctype html><html><body><main><section id="hero"><h1>Hero</h1></section></main></body></html>');
  publishVariant({
    storeDir: path.dirname(storePath),
    id: 'r-cms',
    key: 'a',
    label: 'Editorial A',
    summary: 'Wide split',
    route: '/',
    sectionSelector: '#hero',
    sectionLabel: 'Hero',
    html: '<section class="r-cms-a"><h1>Editorial A</h1></section>',
    css: '.r-cms-a { padding: 2rem; }',
  });

  const server = createReviewServer({ dir: siteDir, port: 0, store: storePath, noCapture: true, projectRoot: dir });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const decRes = await fetch(`${base}/__review/variants/r-cms/decision`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'keep', key: 'a', promoteToBlock: true }),
    });
    assert.equal(decRes.status, 200);
    const decData = await decRes.json();
    assert.equal(decData.manifest.promoteToBlock, true);
    assert.equal(decData.store.comments[0].promoteToBlock, true);

    const cliJson = JSON.parse(execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath, '--json'], { encoding: 'utf8' }));
    assert.equal(cliJson.comments[0].promoteToBlock, true);
    const cliText = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
    assert.match(cliText, /cms:\s+Editable as CMS block/);

    // Discarding clears promoteToBlock on manifest
    const discarded = recordVariantDecision({ storeDir: path.dirname(storePath), id: 'r-cms', action: 'discard', promoteToBlock: true });
    assert.equal(discarded.promoteToBlock, undefined);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('browser: review shell splitters and overlay IME/drag interactions behave reliably', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-browser-'));
    const storePath = path.join(dir, 'review-comments.json');
    writeFileSync(
      path.join(dir, 'index.html'),
      `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;height:2400px;font-family:sans-serif}h1{margin:40px}</style></head><body><h1>Editable title</h1><div style="height:2200px"></div></body></html>`,
    );
    const server = createReviewServer({ dir, port: 0, store: storePath, compareUrl: 'http://127.0.0.1:4399' });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;
      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));

      // 1. Shell: #compare-divider & #resize-handle
      await page.goto(`${base}/__review/shell?path=%2F&w=768`, { waitUntil: 'domcontentloaded' });
      await page.click('#compare-btn');
      const divider = page.locator('#compare-divider');
      assert.equal(await divider.getAttribute('aria-valuemin'), '0');
      assert.equal(await divider.getAttribute('aria-valuemax'), '100');
      assert.equal(await divider.getAttribute('aria-valuenow'), '50');
      await divider.focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await divider.getAttribute('aria-valuenow'), '52');
      await page.keyboard.press('Shift+ArrowRight');
      assert.equal(await divider.getAttribute('aria-valuenow'), '62');
      await page.keyboard.press('ArrowLeft');
      assert.equal(await divider.getAttribute('aria-valuenow'), '60');
      await page.keyboard.press('Home');
      assert.equal(await divider.getAttribute('aria-valuenow'), '0');
      await page.keyboard.press('End');
      assert.equal(await divider.getAttribute('aria-valuenow'), '100');
      await divider.dblclick();
      assert.equal(await divider.getAttribute('aria-valuenow'), '50');

      const cmpState = await page.evaluate(async () => {
        const div = document.getElementById('compare-divider');
        const stage = document.getElementById('compare-stage');
        const left = document.getElementById('compare-frame-left');
        const right = document.getElementById('compare-frame-right');
        const r = stage.getBoundingClientRect();
        div.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0, pointerType: 'mouse', clientX: r.left + r.width * 0.5, clientY: r.top + 40, bubbles: true }));
        const during = {
          leftPe: left.style.pointerEvents,
          rightPe: right.style.pointerEvents,
          userSelect: document.documentElement.style.userSelect,
        };
        div.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: r.left + r.width * 0.8, clientY: r.top + 40, bubbles: true }));
        await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
        const moved = div.getAttribute('aria-valuenow');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        const afterEsc = {
          val: div.getAttribute('aria-valuenow'),
          leftPe: left.style.pointerEvents,
          rightPe: right.style.pointerEvents,
          userSelect: document.documentElement.style.userSelect,
          dragging: div.dataset.dragging || '',
        };
        // Verify lostpointercapture cleanup
        div.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, button: 0, pointerType: 'mouse', clientX: r.left + r.width * 0.5, clientY: r.top + 40, bubbles: true }));
        div.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 2, bubbles: true }));
        const afterLost = {
          leftPe: left.style.pointerEvents,
          userSelect: document.documentElement.style.userSelect,
          dragging: div.dataset.dragging || '',
        };
        return { during, moved, afterEsc, afterLost };
      });
      assert.equal(cmpState.during.leftPe, 'none');
      assert.equal(cmpState.during.rightPe, 'none');
      assert.equal(cmpState.during.userSelect, 'none');
      assert.equal(cmpState.moved, '80');
      assert.equal(cmpState.afterEsc.val, '50');
      assert.equal(cmpState.afterEsc.leftPe, '');
      assert.equal(cmpState.afterEsc.userSelect, '');
      assert.equal(cmpState.afterLost.leftPe, '');
      assert.equal(cmpState.afterLost.userSelect, '');
      assert.equal(cmpState.afterLost.dragging, '');

      // Return to single width mode and test #resize-handle
      await page.click('[data-w="768"]');
      const handle = page.locator('#resize-handle');
      assert.equal(await handle.getAttribute('aria-valuenow'), '768');
      await handle.focus();
      await page.keyboard.press('Home');
      assert.equal(await handle.getAttribute('aria-valuenow'), '320');
      await page.keyboard.press('End');
      assert.equal(await handle.getAttribute('aria-valuenow'), '1600');
      await handle.dblclick();
      assert.equal(await handle.getAttribute('aria-valuenow'), '768');

      const resizeState = await page.evaluate(async () => {
        const h = document.getElementById('resize-handle');
        const f = document.getElementById('review-frame');
        const origReplace = history.replaceState.bind(history);
        let replaceCount = 0;
        history.replaceState = (...args) => { replaceCount += 1; return origReplace(...args); };
        h.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, button: 0, pointerType: 'mouse', clientX: 500, clientY: 200, bubbles: true }));
        const duringSelect = document.documentElement.style.userSelect;
        const duringFramePe = f.style.pointerEvents;
        h.dispatchEvent(new PointerEvent('pointermove', { pointerId: 3, clientX: 550, clientY: 200, bubbles: true }));
        await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
        const replaceDuringMove = replaceCount;
        const widthDuringMove = h.getAttribute('aria-valuenow');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        const afterEsc = {
          width: h.getAttribute('aria-valuenow'),
          userSelect: document.documentElement.style.userSelect,
          framePe: f.style.pointerEvents,
          dragging: h.dataset.dragging || '',
        };
        h.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 4, button: 0, pointerType: 'mouse', clientX: 500, clientY: 200, bubbles: true }));
        h.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 4, bubbles: true }));
        const afterLost = {
          userSelect: document.documentElement.style.userSelect,
          framePe: f.style.pointerEvents,
          dragging: h.dataset.dragging || '',
        };
        history.replaceState = origReplace;
        return { duringSelect, duringFramePe, replaceDuringMove, widthDuringMove, afterEsc, afterLost };
      });
      assert.equal(resizeState.duringSelect, 'none');
      assert.equal(resizeState.duringFramePe, 'none');
      assert.equal(resizeState.replaceDuringMove, 0);
      assert.notEqual(resizeState.widthDuringMove, '768');
      assert.equal(resizeState.afterEsc.width, '768');
      assert.equal(resizeState.afterEsc.userSelect, '');
      assert.equal(resizeState.afterEsc.framePe, '');
      assert.equal(resizeState.afterLost.userSelect, '');
      assert.equal(resizeState.afterLost.framePe, '');

      // 2. Overlay: IME guard on Escape & Enter, drag Escape/lostpointercapture cancel, scroll-adjusted coords
      await page.goto(`${base}/`, { waitUntil: 'load' });
      const overlayResult = await page.evaluate(async () => {
        const host = document.querySelector('baseline-review-overlay');
        const h1 = document.querySelector('h1');
        // IME guards during inline copy edit
        host._startCopyEdit(h1);
        h1.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true }));
        const stillEditingAfterEscComposing = Boolean(host._activeCopyEdit);
        h1.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true }));
        const stillEditingAfterEnter229 = Boolean(host._activeCopyEdit);
        h1.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        const closedAfterNormalEsc = !host._activeCopyEdit;

        // Region drag cancel via Escape and lostpointercapture
        host._setPickMode(true);
        window.scrollTo(0, 100);
        window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 10, button: 0, clientX: 40, clientY: 50, bubbles: true, cancelable: true }));
        window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 10, clientX: 140, clientY: 160, bubbles: true }));
        const dragActive = Boolean(host._drag && host._drag.active);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        const cancelledByEsc = host._drag === null && host.els.regionDragBox.hidden === true;

        window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 11, button: 0, clientX: 40, clientY: 50, bubbles: true, cancelable: true }));
        window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 11, clientX: 120, clientY: 150, bubbles: true }));
        window.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 11, bubbles: true }));
        const cancelledByLost = host._drag === null && host.els.regionDragBox.hidden === true;

        // Scroll mid-drag keeps page-coordinate origin exact
        window.scrollTo(0, 100);
        window.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 12, button: 0, clientX: 50, clientY: 60, bubbles: true, cancelable: true }));
        window.scrollTo(0, 300);
        window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 12, clientX: 150, clientY: 80, bubbles: true }));
        window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 12, clientX: 150, clientY: 80, bubbles: true, cancelable: true }));
        const draftBox = host.state.draft?.region || null;
        return { stillEditingAfterEscComposing, stillEditingAfterEnter229, closedAfterNormalEsc, dragActive, cancelledByEsc, cancelledByLost, draftBox };
      });
      assert.equal(overlayResult.stillEditingAfterEscComposing, true);
      assert.equal(overlayResult.stillEditingAfterEnter229, true);
      assert.equal(overlayResult.closedAfterNormalEsc, true);
      assert.equal(overlayResult.dragActive, true);
      assert.equal(overlayResult.cancelledByEsc, true);
      assert.equal(overlayResult.cancelledByLost, true);
      // Start: (50, 60 + 100 = 160), End: (150, 80 + 300 = 380) => box { x: 50, y: 160, width: 100, height: 220 }
      assert.deepEqual(overlayResult.draftBox, { x: 50, y: 160, width: 100, height: 220 });
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: context-first Studio Shell opens on Notes, renders Harness context, toggles Tune, and seeds World section chips', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-ctx-browser-'));
    const siteDir = path.join(dir, 'concepts');
    const settledDir = path.join(dir, 'audit', 'settled');
    const worldDir = path.join(dir, 'audit', 'world');
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(siteDir, { recursive: true });
    mkdirSync(settledDir, { recursive: true });
    mkdirSync(worldDir, { recursive: true });
    const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=', 'base64');
    writeFileSync(path.join(siteDir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><style>:root{--color-page:#f7f5f0;--color-text:#111111;--color-action:#1d4ed8;--color-on-action:#ffffff;}body{margin:0;background:var(--color-page);color:var(--color-text);}</style></head><body><main><section id="hero"><h1>Kiln Ledger</h1></section><section id="work"><h2>Recent Firings</h2></section></main></body></html>');
    mkdirSync(path.join(siteDir, 'commands'), { recursive: true });
    writeFileSync(path.join(siteDir, 'commands', 'index.html'), '<!doctype html><html><head><meta charset="utf-8"></head><body><main><section id="cmd"><h1>Commands</h1></section></main></body></html>');
    writeFileSync(path.join(settledDir, 'hero-1440.png'), TINY_PNG);
    writeFileSync(path.join(settledDir, 'hero.md'), '# Settled: Opening Ledger\n- **Source:** `src/components/Hero.astro`\n- **Why:** Shows firing numbers first.\n- **Do:** `audit/settled/hero-1440.png`\n');
    writeFileSync(path.join(worldDir, 'faces.md'), '- Bricolage Grotesque (`bricolage-grotesque`): workshop display\n');
    writeFileSync(path.join(dir, 'PRODUCT.md'), '# Brief\n## Assumptions\n- [guess] Compact header navigation\n');
    writeFileSync(path.join(dir, 'AGENTS.md'), [
      '## Art Direction Record',
      '- **Aesthetic Lane:** Atelier & Craft',
      '- **Narrative Metaphor:** Kiln firing log',
      '- **Governing Idea:** Every piece indexed by firing date',
      '- **Typography Pairing:** Display: Newsreader, Body: Inter',
      '- **Token Physics:**',
      '  - Canvas: Warm paper',
      '  - Action/Accent: Cobalt',
      '  - Borders: 1px hairline',
      '  - Spatial Density: Standard',
      '- **Site Anti-Patterns:** No 50/50 split hero; No FAQ accordion',
      '- **Decisions:**',
      '  - Look. Easy: Card grid. Ours: Ruled ledger.',
      '- **World:**',
      '  - Source object: Test tile',
      '  - Inventory: Firing log; Glaze wall; Bench notes',
      '  - Objects: Opening ledger',
      '  - Surfaces: Warm paper',
      '  - Motion: Ink settle',
      '- **Settled Treatments:**',
      '  - Hero: ruled ledger (owner, 2026-12-20) -> `audit/settled/hero.md`',
    ].join('\n'));

    const server = createReviewServer({ dir: siteDir, port: 0, store: storePath, noCapture: true, projectRoot: dir });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;
      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });

      // Default tab is Notes; top bar fits single row (<= 48px)
      assert.equal(await page.locator('#tab-notes').getAttribute('aria-selected'), 'true');
      assert.equal(await page.locator('#pane-notes').isVisible(), true);
      assert.equal(await page.locator('#pane-design').isVisible(), false);
      const barHeight = await page.locator('header.bar').evaluate((el) => el.getBoundingClientRect().height);
      assert.ok(barHeight <= 48, `Expected header.bar <= 48px, got ${barHeight}`);

      // Harness tab renders Art Direction Record, settled thumbnail, and [guess]
      await page.click('#tab-harness');
      await page.waitForSelector('.harness-card');
      const harnessText = await page.locator('#harness-content').innerText();
      assert.match(harnessText, /Every piece indexed by firing date/);
      assert.match(harnessText, /Visitors|Kiln firing log/);
      assert.match(harnessText, /Compact header navigation/);
      assert.match(harnessText, /Shows firing numbers first/);
      const imgOk = await page.locator('.harness-thumb img').first().evaluate((img) => img.complete && img.naturalWidth > 0);
      assert.equal(imgOk, true);

      // Proposed learning appears live in Harness tab; Promote + Retire update unsent manifest cleanly
      const stageRes = await page.evaluate(async () => {
        const res = await fetch('/__review/learnings', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            rule: 'Keep headlines under 8 words',
            why: 'Long headlines stacked into 4 lines on 390px phone panes',
            scope: 'site-antipattern',
            evidence: ['c-1'],
          }),
        });
        return res.status;
      });
      assert.equal(stageRes, 201);
      await page.waitForSelector('.learning-card[data-learning-id="l-1"]');
      await page.click('.learning-card[data-learning-id="l-1"] button:has-text("Promote")');
      await page.waitForSelector('.learning-card[data-learning-id="l-1"][data-status="approved"]');
      await page.click('.harness-settled .harness-retire-btn');
      await page.waitForSelector('.harness-settled .harness-retire-btn[data-queued="true"]');
      const unsentBadge = await page.locator('#dock-unsent').innerText();
      assert.ok(Number(unsentBadge) >= 2, `Expected >=2 unsent harness changes, got ${unsentBadge}`);

      // Top-bar Tune toggles #pane-design with site-derived font candidates (zero startup defaults)
      await page.click('#tune-toggle');
      assert.equal(await page.locator('#pane-design').isVisible(), true);
      assert.equal(await page.locator('#tune-toggle').getAttribute('aria-pressed'), 'true');
      const fontOpts = await page.locator('#mood-font option').allTextContents();
      assert.equal(fontOpts[0], 'Keep site fonts');
      assert.ok(fontOpts.some((o) => /Newsreader/.test(o)));
      assert.ok(fontOpts.some((o) => /Bricolage Grotesque/.test(o)));
      assert.ok(!fontOpts.some((o) => /Space Grotesk|Syne|Fraunces/.test(o)));
      // Tune sliders keep stable aria-label and update aria-valuetext
      await page.locator('#mood-display').evaluate((el) => {
        el.value = '1.12';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.equal(await page.locator('#mood-display').getAttribute('aria-label'), 'Display scale');
      assert.equal(await page.locator('#mood-display').getAttribute('aria-valuetext'), '1.12×');
      await page.click('#mood-reset');
      await page.click('#tune-close');
      assert.equal(await page.locator('#pane-harness').isVisible(), true);

      // Layers -> + Add section renders site World chips first and omits banned Feature split
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item');
      await page.click('#add-section-btn');
      const chipTexts = await page.locator('#insert-types .chip').allTextContents();
      assert.equal(chipTexts[0], 'Firing log');
      assert.ok(!chipTexts.includes('Feature split'));

      // Narrow 1024px viewport keeps single-row header <= 48px, 0px overflow, and keeps #mode-badge visible
      await page.setViewportSize({ width: 1024, height: 800 });
      const narrowBar = await page.locator('header.bar').evaluate((el) => ({
        height: el.getBoundingClientRect().height,
        overflow: Math.max(0, el.scrollWidth - el.clientWidth),
      }));
      assert.ok(narrowBar.height <= 48, `Expected narrow header.bar <= 48px, got ${narrowBar.height}`);
      assert.equal(narrowBar.overflow, 0, `Expected 0px header.bar overflow at 1024px, got ${narrowBar.overflow}px`);
      assert.equal(await page.locator('#mode-badge').isVisible(), true);

      // Switching from Full on /commands/ back to Dual preserves /commands/ route (BRL-10)
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.click('[data-full="1"]');
      await page.click('#route-label');
      await page.fill('#route-input', '/commands/');
      await page.click('#route-form button[type="submit"]');
      await page.waitForFunction(() => document.getElementById('route-label')?.textContent?.trim() === '/commands/');
      await page.click('#dual-btn');
      await page.waitForFunction(() => !document.getElementById('dual-stage')?.hidden && /\/commands\/$/.test(document.getElementById('dual-frame-desktop')?.getAttribute('src') || ''));
      assert.equal(await page.locator('#route-label').innerText(), '/commands/');
      assert.match(await page.locator('#dual-frame-desktop').getAttribute('src') || '', /\/commands\/$/);
      await page.click('#route-label');
      await page.fill('#route-input', '/');
      await page.click('#route-form button[type="submit"]');
      await page.waitForFunction(() => document.getElementById('route-label')?.textContent?.trim() === '/');
      await page.click('#tab-notes');
      writeDiagnostics(path.dirname(storePath), normalizeImportedFindings([
        { severity: 'error', rule: 'covered-action', route: '/', message: 'Sticky header covers primary action' },
      ], 'audit:ui'));
      const doubtRes = await page.evaluate(async () => {
        const res = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'doubt',
            author: 'reviewer',
            page: '/',
            selector: '#hero',
            label: 'Hero',
            question: 'Keep headline centered or flush-left?',
            options: ['Centered', 'Flush-left'],
            ruleRef: 'Opening format',
          }),
        });
        return res.status;
      });
      assert.equal(doubtRes, 201);
      await page.waitForSelector('.doubt-card button.doubt-opt');
      await page.click('.doubt-card button.doubt-opt:has-text("Flush-left")');
      await page.waitForSelector('.doubt-card[data-answered="true"]');
      await page.click('#mode-badge');
      assert.equal(await page.locator('#mode-badge').getAttribute('data-mode'), 'explore');

      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Motion Tier impression hardening — Pause Motion freezes all 4 engines without scroll jump, picking/copy-edit/jump work under SplitText + pin-spacer + z-sandwich + curtain-stack, and Remix refreshes shaders and ScrollTriggers cleanly', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const ts = (await import('typescript')).default;
    const shaderRuntimeJs = ts
      .transpileModule(readFileSync(new URL('../src/lib/shader-surface.ts', import.meta.url), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText
      .replace(/export\s*\{[^}]*\};?/g, '')
      .replace(/export\s+/g, '');

    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-impression-'));
    const storePath = path.join(dir, 'review-comments.json');
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    :root { --motion-scrub: 1; --motion-parallax: 1; --lenis-lerp: 0.095; --color-page: #141418; --color-surface: #22222c; --color-action: #f59e0b; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; background: #141418; color: #f4f4f5; }
    @keyframes pulse { from { opacity: 0.4; } to { opacity: 1; } }
    .css-anim { animation: pulse 1s linear infinite; }
    #hero { position: relative; min-height: 540px; padding: 48px; }
    .shader-surface { position: relative; width: 420px; height: 220px; }
    .shader-surface canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    .pin-spacer { position: relative; padding-bottom: 600px; }
    #sandwich-stage { position: sticky; top: 0; height: 480px; display: grid; align-items: center; overflow: clip; background: #1b1b22; }
    #sandwich-stage > [data-z-plane] { grid-area: 1 / 1; }
    #sandwich-stage > [data-z-plane="back"] { z-index: 1; padding: 40px; }
    #sandwich-stage > [data-z-plane="subject"] { z-index: 2; pointer-events: none; height: 100%; }
    #sandwich-stage > [data-z-plane="front"] { z-index: 3; height: 100%; background: transparent; display: flex; align-items: flex-end; padding: 16px; }
    #curtain-band { position: relative; z-index: 2; margin-top: -48px; border-radius: 40px 40px 0 0; min-height: 600px; padding: 64px 40px; background: #f4f1ea; color: #18181b; }
    #tail-band { min-height: 700px; padding: 48px 40px; }
  </style>
</head>
<body>
  <main>
    <section id="hero">
      <h1 id="hero-title" class="css-anim" data-motion-opening data-split-heading aria-label="Monumental Atelier Opening"><div class="split-line-mask" aria-hidden="true"><div class="split-line">Monumental</div></div><div class="split-line-mask" aria-hidden="true"><div class="split-line">Atelier Opening</div></div></h1>
      <div id="hero-shader" class="shader-surface" data-shader-surface data-shader-preset="caustics">
        <canvas class="shader-surface__canvas"></canvas>
      </div>
      <div id="ambient-wrap" data-ambient-video>
        <video id="ambient-vid" class="ambient-video__media" muted loop playsinline></video>
      </div>
    </section>
    <div class="pin-spacer">
      <section id="sandwich-stage" data-z-sandwich>
        <div data-z-plane="back"><h2 id="sandwich-heading">Counter Glide Title</h2></div>
        <div data-z-plane="subject"></div>
        <div data-z-plane="front"><span class="hud-chip">Beat 1</span></div>
      </section>
    </div>
    <section id="curtain-band" class="curtain-stack" data-curtain-stack>
      <h2 id="curtain-title">Rising Curtain</h2>
      <p>Negative margin overlap join.</p>
    </section>
    <section id="tail-band"><h2>Closing</h2></section>
  </main>
  <script>
    ${shaderRuntimeJs}
    window.__impressionDiag = {
      gsapPaused: false,
      scrollTriggerUpdates: 0,
      scrollTriggerRefreshes: 0,
      teardowns: 0,
      reinits: 0,
      activeTriggers: 2,
      behaviourRefreshes: 0,
      lenisScrollTos: [],
      shaderDraws: 0,
      shaderHostMounts: 0,
      videoPlaying: true,
    };
    const fakeVideo = document.getElementById('ambient-vid');
    let vidPaused = false;
    Object.defineProperty(fakeVideo, 'paused', { get: () => vidPaused, configurable: true });
    Object.defineProperty(fakeVideo, 'ended', { get: () => false, configurable: true });
    fakeVideo.pause = () => { vidPaused = true; window.__impressionDiag.videoPlaying = false; };
    fakeVideo.play = () => {
      if (document.documentElement.dataset.baselineMotionPaused === 'true') return Promise.resolve();
      vidPaused = false;
      window.__impressionDiag.videoPlaying = true;
      return Promise.resolve();
    };
    window.addEventListener('baseline:motion-pause', () => {
      if (document.documentElement.dataset.baselineMotionPaused === 'true') fakeVideo.pause();
      else fakeVideo.play();
    });

    // Mock Lenis with live inertia target different from current scrollY
    const fakeLenis = {
      isStopped: false,
      options: { lerp: 0.095 },
      targetScroll: 1200,
      animatedScroll: 480,
      stop() { this.isStopped = true; },
      start() {
        this.isStopped = false;
        // If caller forgot to sync scrollTo before start(), Lenis would snap to targetScroll!
        if (Math.abs(this.targetScroll - window.scrollY) > 2) {
          window.scrollTo({ top: this.targetScroll, behavior: 'instant' });
        }
      },
      scrollTo(y, opts) {
        window.__impressionDiag.lenisScrollTos.push({ y, opts });
        this.targetScroll = y;
        this.animatedScroll = y;
        if (opts && opts.immediate) window.scrollTo({ top: y, behavior: 'instant' });
      },
    };
    window.smoothScroll = fakeLenis;

    const fakeGlobalTl = {
      paused(val) {
        if (arguments.length) window.__impressionDiag.gsapPaused = Boolean(val);
        return window.__impressionDiag.gsapPaused;
      },
      timeScale() { return 1; },
    };
    const fakeScrollTrigger = {
      progress: 0.42,
      update() { window.__impressionDiag.scrollTriggerUpdates += 1; },
      refresh() { window.__impressionDiag.scrollTriggerRefreshes += 1; },
      getAll() { return Array.from({ length: window.__impressionDiag.activeTriggers }, () => ({ progress: 0.42 })); },
    };
    window.__baselineMotion = {
      gsap: { globalTimeline: fakeGlobalTl },
      ScrollTrigger: fakeScrollTrigger,
      teardown() {
        window.__impressionDiag.teardowns += 1;
        window.__impressionDiag.activeTriggers = 0;
        const spacer = document.querySelector('.pin-spacer');
        if (spacer && spacer.firstElementChild) spacer.replaceWith(spacer.firstElementChild);
      },
      reinit() {
        window.__impressionDiag.reinits += 1;
        window.__impressionDiag.activeTriggers = 2;
      },
      refresh() { fakeScrollTrigger.refresh(); fakeScrollTrigger.update(); },
    };

    const mountAllShaders = () => {
      for (const host of document.querySelectorAll('[data-shader-surface]')) {
        if (host.dataset.testMounted === 'true') continue;
        host.dataset.testMounted = 'true';
        window.__impressionDiag.shaderHostMounts += 1;
        const canvas = host.querySelector('canvas');
        const origGetCtx = canvas.getContext.bind(canvas);
        canvas.getContext = (kind, attrs) => {
          const gl = origGetCtx(kind, attrs);
          if (gl && !gl.__wrappedDraw) {
            gl.__wrappedDraw = true;
            const origDraw = gl.drawArrays.bind(gl);
            gl.drawArrays = (...args) => {
              window.__impressionDiag.shaderDraws += 1;
              return origDraw(...args);
            };
          }
          return gl;
        };
        mountShaderSurface(host, { preset: host.dataset.shaderPreset || 'caustics', reducedMotion: false });
      }
    };
    mountAllShaders();
    document.addEventListener('baseline:behaviours-refresh', () => {
      window.__impressionDiag.behaviourRefreshes += 1;
      mountAllShaders();
    });
  </script>
</body>
</html>`;
    writeFileSync(path.join(dir, 'index.html'), html);

    // Publish a Remix variant for #sandwich-stage containing [data-motion-opening] (initially hidden via inline style) and a <ShaderSurface>
    publishVariant({
      storeDir: dir,
      id: 'remix-stage',
      key: 'a',
      label: 'Variant A',
      summary: 'Alternative kinetic stage with WebGL surface',
      route: '/',
      sectionSelector: '#sandwich-stage',
      sectionLabel: 'Counter Glide Title',
      html: '<section id="sandwich-stage-a"><h2 data-motion-opening style="opacity:0">Variant A Heading</h2><div class="shader-surface" data-shader-surface data-shader-preset="wash"><canvas class="shader-surface__canvas"></canvas></div></section>',
      css: '.shader-surface { position: relative; width: 320px; height: 180px; } .shader-surface canvas { position: absolute; inset: 0; width: 100%; height: 100%; }',
    });

    const server = createReviewServer({ dir, port: 0, store: storePath, noCapture: true });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;
      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));

      await page.goto(`${base}/`, { waitUntil: 'load' });
      await page.waitForFunction(() => Boolean(
        document.querySelector('baseline-review-overlay')
        && document.getElementById('hero-shader')?.dataset.shaderReady === 'true'
      ));

      // 1. Pause Motion freezes CSS, GSAP, Lenis, WebGL ShaderSurface, and AmbientVideo with zero scrollY jump
      const pauseCheck = await page.evaluate(async () => {
        const host = document.querySelector('baseline-review-overlay');
        window.scrollTo({ top: 480, behavior: 'instant' });
        const scrollBefore = window.scrollY;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const drawsBeforePause = window.__impressionDiag.shaderDraws;

        host._setMotionPaused(true);
        const scrollWhilePaused = window.scrollY;
        const pausedState = {
          attr: document.documentElement.dataset.baselineMotionPaused,
          gsapPaused: window.__impressionDiag.gsapPaused,
          lenisStopped: window.smoothScroll.isStopped,
          videoPlaying: window.__impressionDiag.videoPlaying,
          scrollDeltaOnPause: Math.abs(scrollWhilePaused - scrollBefore),
        };
        const drawsRightAfterPause = window.__impressionDiag.shaderDraws;
        await new Promise((r) => setTimeout(r, 120));
        const drawsAfterWaitWhilePaused = window.__impressionDiag.shaderDraws;

        // Resume: scrollY must NOT snap to stale Lenis targetScroll (1200)
        host._setMotionPaused(false);
        const scrollAfterResume = window.scrollY;
        await new Promise((r) => setTimeout(r, 120));
        const drawsAfterResume = window.__impressionDiag.shaderDraws;

        return {
          pausedState,
          drawsBeforePause,
          shaderFrozenWhilePaused: drawsAfterWaitWhilePaused === drawsRightAfterPause,
          shaderResumed: drawsAfterResume > drawsAfterWaitWhilePaused,
          scrollDeltaOnResume: Math.abs(scrollAfterResume - scrollBefore),
          gsapResumed: window.__impressionDiag.gsapPaused === false,
          lenisResumed: window.smoothScroll.isStopped === false,
          videoResumed: window.__impressionDiag.videoPlaying === true,
          scrollTriggerUpdatedOnResume: window.__impressionDiag.scrollTriggerUpdates > 0,
        };
      });
      assert.equal(pauseCheck.pausedState.attr, 'true');
      assert.equal(pauseCheck.pausedState.gsapPaused, true);
      assert.equal(pauseCheck.pausedState.lenisStopped, true);
      assert.equal(pauseCheck.pausedState.videoPlaying, false);
      assert.equal(pauseCheck.pausedState.scrollDeltaOnPause, 0);
      assert.equal(pauseCheck.shaderFrozenWhilePaused, true, 'WebGL ShaderSurface rAF freezes while paused');
      assert.equal(pauseCheck.shaderResumed, true, 'WebGL ShaderSurface rAF resumes cleanly');
      assert.equal(pauseCheck.scrollDeltaOnResume, 0, 'Resume keeps exact scrollY without Lenis inertia jump');
      assert.equal(pauseCheck.gsapResumed, true);
      assert.equal(pauseCheck.lenisResumed, true);
      assert.equal(pauseCheck.videoResumed, true);
      assert.equal(pauseCheck.scrollTriggerUpdatedOnResume, true);

      // 2. Picking, selector stability, inline copy edit, and Jump scrollY restoration under SplitText, pin-spacer, z-sandwich, curtain-stack
      const geometryCheck = await page.evaluate(async () => {
        const host = document.querySelector('baseline-review-overlay');
        window.scrollTo({ top: 0, behavior: 'instant' });

        // SplitText word click lifts to semantic #hero-title (never .split-line-mask)
        const splitLine = document.querySelector('#hero-title .split-line');
        const sr = splitLine.getBoundingClientRect();
        const pickedSplit = host._pickTargetAt(sr.left + 10, sr.top + 8, splitLine);
        const pickedCopy = host._pickCopyTargetAt(sr.left + 10, sr.top + 8, splitLine);

        // Start & cancel inline copy edit on SplitText heading preserves split HTML
        host._startCopyEdit(pickedCopy);
        const editableTextDuringSplit = pickedCopy.textContent.trim();
        pickedCopy.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        const splitRestoredAfterEsc = pickedCopy.querySelectorAll('.split-line-mask').length === 2;

        // Scroll to sticky [data-z-sandwich] inside .pin-spacer: clicking heading passes through transparent [data-z-plane="front"] + pointer-events:none [data-z-plane="subject"]
        window.scrollTo({ top: 680, behavior: 'instant' });
        const sh = document.getElementById('sandwich-heading');
        const shr = sh.getBoundingClientRect();
        const pickedSandwich = host._pickTargetAt(shr.left + 16, shr.top + 10, null);
        // Remove id temporarily to prove selectorFor never emits .pin-spacer
        const origId = sh.id;
        sh.removeAttribute('id');
        const stageSec = document.getElementById('sandwich-stage');
        const origStageId = stageSec.id;
        stageSec.removeAttribute('id');
        host._openComposer(sh, shr.left + 16, shr.top + 10);
        const generatedSelector = host.state.draft?.selector || '';
        const generatedScrollY = host.state.draft?.scrollY;
        host._closeComposer();
        sh.id = origId;
        stageSec.id = origStageId;

        // Verify _pageSectionNodes includes the pinned section inside .pin-spacer
        const sectionIds = host._pageSectionNodes().map((el) => el.id);

        // Verify _jumpTo restores pinned comment scrollY via Lenis
        host.state.comments = [{
          id: 'c-pin-1',
          status: 'open',
          kind: 'element',
          page: '/',
          selector: '#sandwich-heading',
          scrollY: 740,
          text: 'Check z-sandwich overlap at beat 2',
        }];
        window.scrollTo({ top: 0, behavior: 'instant' });
        host._jumpTo('c-pin-1');
        const restoredScrollY = Math.round(window.scrollY);

        return {
          pickedSplitId: pickedSplit?.id,
          pickedCopyId: pickedCopy?.id,
          editableTextDuringSplit,
          splitRestoredAfterEsc,
          pickedSandwichId: pickedSandwich?.id,
          generatedSelector,
          generatedScrollY,
          sectionIds,
          restoredScrollY,
        };
      });
      assert.equal(geometryCheck.pickedSplitId, 'hero-title');
      assert.equal(geometryCheck.pickedCopyId, 'hero-title');
      assert.equal(geometryCheck.editableTextDuringSplit, 'Monumental Atelier Opening');
      assert.equal(geometryCheck.splitRestoredAfterEsc, true);
      assert.equal(geometryCheck.pickedSandwichId, 'sandwich-heading');
      assert.doesNotMatch(geometryCheck.generatedSelector, /pin-spacer|split-line/);
      assert.ok(geometryCheck.sectionIds.includes('sandwich-stage'), 'Layers section list unwraps .pin-spacer');
      assert.equal(geometryCheck.restoredScrollY, 740, '_jumpTo restores exact pinned stage scrollY');

      // 3. Remix Current -> A -> Current cleanly tears down .pin-spacer, refreshes behaviours/shaders, reinits GSAP, and leaves zero blank [data-motion-opening]
      const remixCheck = await page.evaluate(async () => {
        const host = document.querySelector('baseline-review-overlay');
        const mountsBefore = window.__impressionDiag.shaderHostMounts;
        const refreshesBefore = window.__impressionDiag.behaviourRefreshes;
        const teardownsBefore = window.__impressionDiag.teardowns;
        const reinitsBefore = window.__impressionDiag.reinits;

        await host._applyVariant('remix-stage', 'a');
        const variantHeading = document.querySelector('#sandwich-stage-a [data-motion-opening]');
        const variantHeadingOpacity = variantHeading ? getComputedStyle(variantHeading).opacity : null;
        const orphanedSpacers = document.querySelectorAll('.pin-spacer').length;
        const mountsAfterA = window.__impressionDiag.shaderHostMounts;
        const refreshesAfterA = window.__impressionDiag.behaviourRefreshes;

        await host._applyVariant('remix-stage', null);
        const restoredStage = Boolean(document.getElementById('sandwich-stage'));

        return {
          variantHeadingOpacity,
          orphanedSpacers,
          shaderMountedInVariant: mountsAfterA > mountsBefore,
          behaviourRefreshed: refreshesAfterA > refreshesBefore,
          teardownCalled: window.__impressionDiag.teardowns > teardownsBefore,
          reinitCalled: window.__impressionDiag.reinits > reinitsBefore,
          restoredStage,
        };
      });
      assert.equal(remixCheck.variantHeadingOpacity, '1', 'Swapped Remix variant [data-motion-opening] never stuck at opacity 0');
      assert.equal(remixCheck.orphanedSpacers, 0, 'Remix swap leaves zero orphaned .pin-spacer wrappers');
      assert.equal(remixCheck.shaderMountedInVariant, true, 'Remix variant <ShaderSurface> mounts cleanly');
      assert.equal(remixCheck.behaviourRefreshed, true);
      assert.equal(remixCheck.teardownCalled, true);
      assert.equal(remixCheck.reinitCalled, true);
      assert.equal(remixCheck.restoredStage, true);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Harness Brief & Assumptions card supports Confirm/Reject/Undo, persists across reloads, and falls back gracefully when PRODUCT.md is missing or template-only', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-brief-browser-'));
    const siteDir = path.join(dir, 'concepts');
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(siteDir, { recursive: true });
    mkdirSync(path.dirname(storePath), { recursive: true });
    writeFileSync(path.join(siteDir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"></head><body><main><section id="hero"><h1>Timber Studio</h1></section></main></body></html>');
    writeFileSync(path.join(dir, 'PRODUCT.md'), [
      '# Product',
      '## Positioning',
      '- Recommended lead message: Hand-built studio benches in three weeks (assumed)',
      '## Capabilities and Constraints',
      '- Deferred or excluded: Online checkout; Account portal',
      '## Evidence on Hand',
      '| Claim or material | Source | Permitted use / verification status | Owner | Intended placement or gap action |',
      '| --- | --- | --- | --- | --- |',
      '| 18 studio benches delivered in 2025 | Workshop log | approved use | Owner | Proof band |',
      '| Three-week turnaround | Draft estimate | draft | Agent | Services lead |',
      '| Client house interior photo | Private archive | restricted | Owner | Pending consent |',
      '## Placeholders',
      '- Home: [[placeholder: bench detail photo]]',
      '## Assumptions',
      '- [guess] Keep header navigation to four links',
      '- [guess] Lead with workshop photography before pricing',
      '- Confirmed metric dimensions in millimetres',
    ].join('\n'));

    const server = createReviewServer({ dir: siteDir, port: 0, store: storePath, noCapture: true, projectRoot: dir });
    const emptyDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-brief-missing-'));
    const emptySiteDir = path.join(emptyDir, 'concepts');
    const emptyStorePath = path.join(emptyDir, 'audit', 'review-comments.json');
    mkdirSync(emptySiteDir, { recursive: true });
    writeFileSync(path.join(emptySiteDir, 'index.html'), '<!doctype html><html><body><main><h1>Empty Brief</h1></main></body></html>');
    const emptyServer = createReviewServer({ dir: emptySiteDir, port: 0, store: emptyStorePath, noCapture: true, projectRoot: emptyDir });

    let browser;
    try {
      await Promise.all([
        new Promise((resolve) => server.on('listening', resolve)),
        new Promise((resolve) => emptyServer.on('listening', resolve)),
      ]);
      const base = `http://127.0.0.1:${server.address().port}`;
      const emptyBase = `http://127.0.0.1:${emptyServer.address().port}`;

      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

      // 1. Populated PRODUCT.md without AGENTS.md Art Direction Record still renders Brief & Assumptions
      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });
      await page.click('#tab-harness');
      await page.waitForSelector('#harness-brief-card');

      const briefText = await page.locator('#harness-brief-section').innerText();
      assert.match(briefText, /Brief & Assumptions/i);
      assert.match(briefText, /Keep header navigation to four links/);
      assert.match(briefText, /Lead with workshop photography before pricing/);
      assert.match(briefText, /Online checkout/);
      assert.match(briefText, /Account portal/);
      assert.match(briefText, /1 backed/i);
      assert.match(briefText, /1 unverified/i);
      assert.match(briefText, /1 restricted/i);
      assert.equal(await page.locator('#harness-tab-dot').isHidden(), false);

      // Confirm first [guess] and Reject second [guess]
      const guess1 = page.locator('.brief-guess-card[data-assumption-text="Keep header navigation to four links"]');
      const guess2 = page.locator('.brief-guess-card[data-assumption-text="Lead with workshop photography before pricing"]');
      await guess1.locator('button:has-text("Confirm")').click();
      await page.waitForSelector('.brief-guess-card[data-assumption-text="Keep header navigation to four links"][data-status="confirmed"]');
      await guess2.locator('button:has-text("Reject")').click();
      await page.waitForSelector('.brief-guess-card[data-assumption-text="Lead with workshop photography before pricing"][data-status="rejected"]');

      // Harness tab amber dot clears once all guesses are resolved; unsent badge reflects both decisions
      assert.equal(await page.locator('#harness-tab-dot').isHidden(), true);
      assert.equal(await page.locator('#dock-unsent').innerText(), '2');

      // Notes tab Send manifest shows Brief assumptions count
      await page.click('#tab-notes');
      const manifestText = await page.locator('#send-manifest').innerText();
      assert.match(manifestText, /Brief assumptions/);
      assert.match(manifestText, /2 decided/);

      // Reload persists Confirmed / Rejected state cleanly
      await page.reload({ waitUntil: 'networkidle' });
      await page.click('#tab-harness');
      await page.waitForSelector('.brief-guess-card[data-assumption-text="Keep header navigation to four links"][data-status="confirmed"]');
      await page.waitForSelector('.brief-guess-card[data-assumption-text="Lead with workshop photography before pricing"][data-status="rejected"]');
      assert.equal(await page.locator('#harness-tab-dot').isHidden(), true);

      // Undo returns second guess to pending and restores Harness tab dot
      await page.locator('.brief-guess-card[data-assumption-text="Lead with workshop photography before pricing"] button:has-text("Undo")').click();
      await page.waitForSelector('.brief-guess-card[data-assumption-text="Lead with workshop photography before pricing"][data-status="pending"]');
      assert.equal(await page.locator('#harness-tab-dot').isHidden(), false);
      assert.equal(await page.locator('#dock-unsent').innerText(), '1');

      // Zero horizontal overflow inside inspector rail at both 1440px and narrow 900px (--rail-w: 280px)
      const railOverflow = await page.locator('#harness-body').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(railOverflow, 0, `Expected 0px horizontal overflow in #harness-body, got ${railOverflow}px`);
      await page.setViewportSize({ width: 900, height: 800 });
      const narrowOverflow = await page.locator('#harness-body').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(narrowOverflow, 0, `Expected 0px horizontal overflow at 900px viewport, got ${narrowOverflow}px`);
      await page.setViewportSize({ width: 1440, height: 900 });

      // Live SSE transition: running apply-assumption while Studio Shell is open marks the card applied,
      // and clicking Refresh moves the confirmed item into Confirmed assumptions
      execFileSync(process.execPath, [SCRIPT, 'apply-assumption', '--all', '--store', storePath], {
        cwd: dir,
        encoding: 'utf8',
      });
      await page.waitForSelector('.brief-guess-card[data-assumption-text="Keep header navigation to four links"][data-status="applied"]');
      await page.click('#harness-refresh');
      await page.waitForFunction(() => {
        const txt = document.getElementById('harness-brief-card')?.textContent || '';
        return /Confirmed assumptions \(2\)/.test(txt) && txt.includes('Keep header navigation to four links');
      });

      // 2. Missing PRODUCT.md graceful fallback
      await page.goto(`${emptyBase}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });
      await page.click('#tab-harness');
      await page.waitForSelector('#harness-brief-empty');
      assert.match(await page.locator('#harness-brief-empty').innerText(), /No PRODUCT\.md found/);

      // 3. Unmodified template-only PRODUCT.md graceful fallback (Refresh reloads context cleanly)
      const exampleMd = readFileSync(new URL('../PRODUCT.example.md', import.meta.url), 'utf8');
      writeFileSync(path.join(emptyDir, 'PRODUCT.md'), exampleMd);
      await page.click('#harness-refresh');
      await page.waitForFunction(() => /PRODUCT\.md has no \[guess\]/.test(document.getElementById('harness-brief-empty')?.textContent || ''));
      assert.doesNotMatch(await page.locator('#harness-brief-section').innerText(), /\[deliberate boundaries/);

      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      emptyServer.closeAllConnections?.();
      server.close();
      emptyServer.close();
      rmSync(dir, { recursive: true, force: true });
      rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  test('browser: Studio Shell ground-aware Add section, Harden nearest-token snap vs Explore freeform, and EmDash CMS block toggle work with zero rail overflow', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const emdashDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-handover-em-'));
    const staticDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-handover-st-'));
    const emSiteDir = path.join(emdashDir, 'concepts');
    const stSiteDir = path.join(staticDir, 'concepts');
    const emStore = path.join(emdashDir, 'audit', 'review-comments.json');
    const stStore = path.join(staticDir, 'audit', 'review-comments.json');
    mkdirSync(emSiteDir, { recursive: true });
    mkdirSync(path.join(emdashDir, 'src', 'styles'), { recursive: true });
    mkdirSync(stSiteDir, { recursive: true });

    const pageHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
      :root {
        --color-page: #f8f6f2;
        --color-surface: #ffffff;
        --color-text: #18181b;
        --color-muted: #52525b;
        --color-action: #1d4ed8;
        --color-on-action: #ffffff;
        --spacing-3xs: 4px;
        --spacing-2xs: 8px;
        --spacing-xs: 12px;
        --spacing-s: 24px;
        --spacing-m: 36px;
        --spacing-l: 48px;
        --spacing-xl: 72px;
        --spacing-2xl: 96px;
        --spacing-3xl: 144px;
        --spacing-content: 24px;
        --spacing-grid: 32px;
        --spacing-section: 96px;
        --text-step--1: 14px;
        --text-step-0: 16px;
        --text-step-1: 24px;
        --text-step-2: 36px;
        --text-step-3: 48px;
        --text-step-4: 64px;
        --text-step-5: 80px;
        --radius-control: 6px;
        --radius-card: 12px;
        --radius-pill: 9999px;
      }
      body { margin: 0; font-family: system-ui, sans-serif; background: var(--color-page); color: var(--color-text); }
      main > section { padding: 80px 24px; }
      #hero { padding: 20px; display: grid; gap: 18px; border-radius: 10px; }
      h1 { font-size: 46px; margin: 0; }
    </style></head><body><main><section id="hero"><h1>Atelier Ledger</h1><p>Workshop notes.</p></section><section id="work"><h2>Work</h2></section></main></body></html>`;

    writeFileSync(path.join(emSiteDir, 'index.html'), pageHtml);
    writeFileSync(path.join(stSiteDir, 'index.html'), pageHtml);
    writeFileSync(path.join(emdashDir, 'package.json'), JSON.stringify({ name: 'emdash-site', dependencies: { emdash: '1.8.0' } }));
    writeFileSync(path.join(staticDir, 'baseline.config.json'), JSON.stringify({ schemaVersion: 1, platformProfile: 'static' }));
    writeFileSync(
      path.join(emdashDir, 'src', 'styles', 'global.css'),
      [
        '@theme static { --color-kraft: oklch(91% 0.03 75); --color-slate: oklch(25% 0.02 250); }',
        '[data-ground="kraft"] { --ground-bg: var(--color-kraft); --ground-text: #18181b; --ground-scheme: light; }',
        '[data-ground="slate"] { --ground-bg: var(--color-slate); --ground-text: #f4f4f5; --ground-scheme: dark; }',
      ].join('\n'),
    );
    writeFileSync(
      path.join(emdashDir, 'AGENTS.md'),
      [
        '## Art Direction Record',
        '- **Aesthetic Lane:** Atelier & Craft',
        '- **Narrative Metaphor:** Workshop ledger',
        '- **Typography Pairing:** Display: Newsreader, Body: Inter',
        '- **Token Physics:**',
        '  - Canvas: Warm stock',
        '  - Action/Accent: Cobalt',
        '  - Borders: 1px hairline',
        '  - Spatial Density: Standard',
        '- **Site Anti-Patterns:** No FAQ accordion; No 50/50 split hero',
        '- **World:**',
        '  - Source object: Press sheet',
        '  - Inventory: Firing log; Bench index',
      ].join('\n'),
    );

    const emServer = createReviewServer({ dir: emSiteDir, port: 0, store: emStore, noCapture: true, projectRoot: emdashDir, reviewMode: 'harden' });
    const stServer = createReviewServer({ dir: stSiteDir, port: 0, store: stStore, noCapture: true, projectRoot: staticDir, reviewMode: 'harden' });
    let browser;
    try {
      await Promise.all([
        new Promise((resolve) => emServer.on('listening', resolve)),
        new Promise((resolve) => stServer.on('listening', resolve)),
      ]);
      const emBase = `http://127.0.0.1:${emServer.address().port}`;
      const stBase = `http://127.0.0.1:${stServer.address().port}`;

      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
      page.on('response', (res) => { if (res.status() >= 400 && !res.url().includes('favicon')) badResponses.push(`${res.status()} ${res.url()}`); });

      await page.goto(`${emBase}/__review/shell?path=%2F&w=1440&mode=harden`, { waitUntil: 'networkidle' });

      // 1. Layers -> + Add section: World first, expanded chips, banned FAQ omitted, Target ground picker, EmDash CMS toggle
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item');
      await page.click('#add-section-btn');
      await page.waitForSelector('#insert-grounds .chip--ground');
      const chips = await page.locator('#insert-types .chip').allTextContents();
      assert.equal(chips[0], 'Firing log');
      assert.ok(chips.includes('Pricing'));
      assert.ok(chips.includes('Reviews / Proof'));
      assert.ok(chips.includes('Call to action'));
      assert.ok(chips.includes('Comparison'));
      assert.ok(chips.includes('Metrics / Facts'));
      assert.ok(!chips.includes('FAQ'));

      const groundLabels = await page.locator('#insert-grounds .ground-label').allTextContents();
      assert.deepEqual(groundLabels, ['Default', 'Dark surface', 'Kraft', 'Slate']);
      assert.equal(await page.locator('#insert-cms-toggle').isVisible(), true);

      // Zero horizontal clipping inside the 320px inspector rail on Layers composer
      const layersOverflow = await page.locator('#pane-layers .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(layersOverflow, 0, `Expected 0px overflow in Layers rail, got ${layersOverflow}px`);

      await page.click('#insert-types .chip:has-text("Pricing")');
      await page.click('#insert-grounds .chip--ground[data-ground="kraft"]');
      await page.check('#insert-promote-block');
      await page.click('#insert-submit');

      await page.click('#tab-notes');
      await page.waitForSelector('.note-pill--cms');
      await page.waitForSelector('.note-pill--ground');
      const noteText = await page.locator('#notes-list').innerText();
      assert.match(noteText, /CMS block/);
      assert.match(noteText, /Ground: Kraft/);
      const notesOverflow = await page.locator('#pane-notes .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(notesOverflow, 0, `Expected 0px overflow in Notes rail, got ${notesOverflow}px`);

      const savedAfterInsert = readStore(emStore);
      assert.equal(savedAfterInsert.comments[0].targetGround, 'kraft');
      assert.equal(savedAfterInsert.comments[0].promoteToBlock, true);

      // 2. Harden mode Tune: Macro dials & Element tune show nearest-token snap hints + Snap buttons with zero overflow
      await page.click('#tune-toggle');
      await page.waitForSelector('#mood-radius-snap:not([hidden])');
      await page.waitForSelector('#mood-display-snap:not([hidden])');
      await page.waitForSelector('#mood-rhythm-snap:not([hidden])');

      const radiusHint = await page.locator('#mood-radius-snap .dial-snap__label').innerText();
      assert.match(radiusHint, /var\(--radius-card\)/);
      await page.click('#mood-radius-snap .dial-snap__btn');
      await page.waitForSelector('#mood-radius-snap[data-snapped="true"]');

      // Pick #hero element inside iframe and verify Element tune snap hints + Snap action
      await page.click('#tune-pick-btn');
      const heroBox = await page.frameLocator('#review-frame').locator('#hero').boundingBox();
      assert.ok(heroBox, 'Expected #hero bounding box inside review iframe');
      await page.mouse.click(heroBox.x + heroBox.width / 2, heroBox.y + 10);
      await page.waitForSelector('#tune-element-wrap .dial-snap[data-snap-property="padding"]:not([hidden])');
      assert.equal(await page.locator('#tune-element-wrap .dial-snap[data-snap-property="line-height"]').count(), 0);

      const padHint = await page.locator('#tune-element-wrap .dial-snap[data-snap-property="padding"] .dial-snap__label').innerText();
      assert.match(padHint, /var\(--spacing-s\)/);
      const tuneOverflow = await page.locator('#pane-design .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(tuneOverflow, 0, `Expected 0px overflow in Tune rail, got ${tuneOverflow}px`);

      await page.click('#tune-element-wrap .dial-snap[data-snap-property="padding"] .dial-snap__btn');
      await page.waitForSelector('#tune-element-wrap .dial-snap[data-snap-property="padding"][data-snapped="true"]');
      const reviewFrame = page.frame({ url: `${emBase}/` });
      assert.ok(reviewFrame, 'Expected review iframe');
      await reviewFrame.waitForFunction(() => document.getElementById('hero')?.style.padding === 'var(--spacing-s)');
      const inlinePad = await reviewFrame.evaluate(() => document.getElementById('hero')?.style.padding);
      assert.equal(inlinePad, 'var(--spacing-s)');

      // Send Tune changes and confirm token is recorded cleanly
      await page.click('#mood-send');
      await page.waitForFunction(() => document.getElementById('mood-send')?.textContent === 'Sent!');
      const storeAfterTune = readStore(emStore);
      const tuneComment = storeAfterTune.comments.find((c) => c.kind === 'tune');
      assert.ok(tuneComment, 'Expected tune comment in store');
      assert.ok(tuneComment.tunerChanges.some((ch) => ch.property === 'padding' && ch.token === '--spacing-s'));
      assert.ok(tuneComment.tunerChanges.some((ch) => ch.property === '--radius-card' && ch.token === '--radius-card'));

      // Reset clears snap state cleanly; switching to Explore hides ALL snap hints
      await page.click('#mood-reset');
      await page.waitForSelector('#mood-radius-snap[data-snapped="false"]');
      await page.click('#mode-badge');
      assert.equal(await page.locator('#mode-badge').getAttribute('data-mode'), 'explore');
      assert.equal(await page.locator('#mood-radius-snap').isVisible(), false);
      assert.equal(await page.locator('#mood-display-snap').isVisible(), false);
      assert.equal(await page.locator('#mood-rhythm-snap').isVisible(), false);
      assert.equal(await page.locator('#tune-element-wrap .dial-snap[data-snap-property="padding"]').isVisible(), false);
      await page.click('#tune-close');

      // 3. Remix variant Keep with "Editable as CMS block" on EmDash site
      publishVariant({
        storeDir: path.dirname(emStore),
        id: 'r-browser',
        key: 'a',
        label: 'Split A',
        summary: 'Editorial split',
        route: '/',
        sectionSelector: '#hero',
        sectionLabel: 'Hero',
        html: '<section class="r-browser-a"><h1>Split A</h1></section>',
        css: '.r-browser-a { padding: 2rem; }',
      });
      await page.click('#tab-remix');
      await page.waitForSelector('#variant-bar:not([hidden])');
      assert.equal(await page.locator('#variant-cms-toggle').isVisible(), true);
      await page.click('#variant-pills button:has-text("Split A")');
      await page.check('#variant-promote-block');
      await page.click('#variant-keep');
      await page.waitForFunction(() => document.getElementById('variant-bar')?.hidden === true);
      const storeAfterKeep = readStore(emStore);
      const keepComment = storeAfterKeep.comments.find((c) => c.kind === 'remix');
      assert.equal(keepComment?.promoteToBlock, true);

      // 4. Static profile hides all EmDash "Editable as CMS block" toggles cleanly
      await page.goto(`${stBase}/__review/shell?path=%2F&w=1440&mode=harden`, { waitUntil: 'networkidle' });
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item');
      await page.click('#add-section-btn');
      assert.equal(await page.locator('#insert-cms-toggle').isVisible(), false);
      assert.equal(await page.locator('#variant-cms-toggle').isVisible(), false);
      assert.equal(await page.locator('#comment-cms-toggle').isVisible(), false);

      assert.deepEqual(badResponses, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      emServer.closeAllConnections?.();
      stServer.closeAllConnections?.();
      emServer.close();
      stServer.close();
      rmSync(emdashDir, { recursive: true, force: true });
      rmSync(staticDir, { recursive: true, force: true });
    }
  });

  test('browser: Harden fluid clamp() viewport refresh, mood-isolation, Display/Rhythm snap, Done/keyboard focus, Notes CMS toggle, multi-remix isolation, static-sveltia, and 280px narrow rail', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const emDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-edge-em-'));
    const svDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-edge-sv-'));
    const emSite = path.join(emDir, 'concepts');
    const svSite = path.join(svDir, 'concepts');
    const emStore = path.join(emDir, 'audit', 'review-comments.json');
    const svStore = path.join(svDir, 'audit', 'review-comments.json');
    mkdirSync(emSite, { recursive: true });
    mkdirSync(path.join(emDir, 'src', 'styles'), { recursive: true });
    mkdirSync(svSite, { recursive: true });

    const fluidHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
      :root {
        --color-page: #faf8f5;
        --color-surface: #ffffff;
        --color-text: #18181b;
        --color-muted: #52525b;
        --color-action: #1d4ed8;
        --color-on-action: #ffffff;
        --spacing-s: clamp(1rem, calc(0.8333rem + 0.8333vi), 1.5rem);
        --spacing-l: clamp(2rem, calc(1.6667rem + 1.6667vi), 3rem);
        --spacing-xl: clamp(3rem, calc(2.5rem + 2.5vi), 4.5rem);
        --spacing-section: clamp(3rem, calc(1rem + 10vi), 9rem);
        --text-step-2: clamp(1.75rem, calc(1.25rem + 2.5vi), 3.25rem);
        --text-step-3: clamp(2.125rem, calc(1.4167rem + 3.5417vi), 4.25rem);
        --text-step-4: clamp(2.5rem, calc(1.5rem + 5vi), 5.5rem);
        --radius-control: 5px;
        --radius-card: 12px;
        --radius-pill: 9999px;
      }
      body { margin: 0; font-family: system-ui, sans-serif; background: var(--color-page); color: var(--color-text); }
      main > section { padding-block: clamp(3rem, calc(1.2rem + 8vi), 8rem); padding-inline: 24px; }
      #hero { border-radius: 10px; display: grid; gap: 18px; }
      h1 { font-size: clamp(2.25rem, calc(1.5rem + 3.8vi), 4.5rem); margin: 0; }
    </style></head><body><main><section id="hero"><h1>Fluid Atelier</h1><p id="lead">Handcrafted press sheets.</p></section><section id="work"><h2>Archive</h2></section></main></body></html>`;

    writeFileSync(path.join(emSite, 'index.html'), fluidHtml);
    writeFileSync(path.join(svSite, 'index.html'), fluidHtml);
    writeFileSync(path.join(emDir, 'package.json'), JSON.stringify({ name: 'emdash-fluid', dependencies: { emdash: '1.8.0' } }));
    writeFileSync(path.join(svDir, 'baseline.config.json'), JSON.stringify({ schemaVersion: 1, platformProfile: 'static-sveltia' }));
    writeFileSync(
      path.join(emDir, 'src', 'styles', 'global.css'),
      '[data-ground="heritage-kiln-parchment-band"] { --ground-bg: #ebe2d3; --ground-text: #1c1917; }\n',
    );

    const emServer = createReviewServer({ dir: emSite, port: 0, store: emStore, noCapture: true, projectRoot: emDir, reviewMode: 'harden' });
    const svServer = createReviewServer({ dir: svSite, port: 0, store: svStore, noCapture: true, projectRoot: svDir, reviewMode: 'harden' });
    let browser;
    try {
      await Promise.all([
        new Promise((resolve) => emServer.on('listening', resolve)),
        new Promise((resolve) => svServer.on('listening', resolve)),
      ]);
      const emBase = `http://127.0.0.1:${emServer.address().port}`;
      const svBase = `http://127.0.0.1:${svServer.address().port}`;

      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
      page.on('response', (res) => { if (res.status() >= 400 && !res.url().includes('favicon')) badResponses.push(`${res.status()} ${res.url()}`); });

      await page.goto(`${emBase}/__review/shell?path=%2F&w=1440&mode=harden`, { waitUntil: 'networkidle' });
      await page.click('#tune-toggle');
      await page.waitForSelector('#mood-rhythm-snap:not([hidden])');
      await page.waitForSelector('#mood-display-snap:not([hidden])');

      // 1. Fluid clamp() token px readout refreshes when switching 1440 -> 390 while Tune is open
      const rhythmAt1440 = await page.locator('#mood-rhythm-snap .dial-snap__label').innerText();
      assert.match(rhythmAt1440, /144px/, `Expected 144px --spacing-section at 1440px, got ${rhythmAt1440}`);
      await page.click('button[data-w="390"]');
      await page.waitForFunction(() => !/144px/.test(document.querySelector('#mood-rhythm-snap .dial-snap__label')?.textContent || ''));
      const rhythmAt390 = await page.locator('#mood-rhythm-snap .dial-snap__label').innerText();
      assert.match(rhythmAt390, /49\.8px|50px|55px/, `Expected fluid 390px spacing token readout, got ${rhythmAt390}`);

      // Switch back to 1440px for macro Snap + mood isolation checks
      await page.click('button[data-w="1440"]');
      await page.waitForFunction(() => /144px/.test(document.querySelector('#mood-rhythm-snap .dial-snap__label')?.textContent || ''));

      // 2. Dragging Card radius to 22px does NOT pollute measureScaleTokens() when Pick element runs
      await page.locator('#mood-radius').evaluate((el) => {
        el.value = '22';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.click('#tune-pick-btn');
      const heroBox = await page.frameLocator('#review-frame').locator('#hero').boundingBox();
      assert.ok(heroBox);
      await page.mouse.click(heroBox.x + heroBox.width / 2, heroBox.y + 10);
      await page.waitForSelector('#tune-element-wrap .dial-snap[data-snap-property="padding"]:not([hidden])');
      const radLabelAfterMood = await page.locator('#mood-radius-snap .dial-snap__label').innerText();
      assert.match(radLabelAfterMood, /var\(--radius-card\) 12px/, `Expected real 12px --radius-card (not 22px preview override), got ${radLabelAfterMood}`);

      // Odd px token (--radius-control: 5px) snaps without HTML range step rounding drift
      await page.locator('#mood-radius').evaluate((el) => {
        el.value = '4';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.click('#mood-radius-snap .dial-snap__btn');
      await page.waitForSelector('#mood-radius-snap[data-snapped="true"]');
      assert.equal(await page.locator('#mood-radius').inputValue(), '5');

      // 3. Macro Display scale & Vertical airiness Snap clicks record tokens accurately
      await page.click('#mood-display-snap .dial-snap__btn');
      await page.waitForSelector('#mood-display-snap[data-snapped="true"]');
      await page.click('#mood-rhythm-snap .dial-snap__btn');
      await page.waitForSelector('#mood-rhythm-snap[data-snapped="true"]');

      // 4. Keyboard arrows on Element tune slider preserve focus across repeated presses
      const padSlider = page.locator('#tune-element-wrap input[type="range"][aria-label="padding"]');
      await padSlider.focus();
      await page.keyboard.press('ArrowRight');
      await settleLayoutFrames(page);
      await page.keyboard.press('ArrowRight');
      const focusKept = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'padding');
      assert.equal(focusKept, true, 'Element tune slider must keep keyboard focus across ArrowRight presses');

      // 5. Snap Element padding, send changes -> Element tune clears cleanly after send; Done disarms tune-pick
      await page.click('#tune-element-wrap .dial-snap[data-snap-property="padding"] .dial-snap__btn');
      await page.waitForSelector('#tune-element-wrap .dial-snap[data-snap-property="padding"][data-snapped="true"]');
      await page.click('#mood-send');
      await page.waitForFunction(() => document.getElementById('mood-send')?.textContent === 'Sent!');
      await page.waitForFunction(() => !document.querySelector('#tune-element-wrap .dial-snap'));
      assert.match(await page.locator('#tune-element-wrap').innerText(), /Click Pick element/);

      const tuneChanges = readStore(emStore).comments.find((c) => c.kind === 'tune')?.tunerChanges || [];
      assert.ok(tuneChanges.some((c) => c.property === 'display-scale' && c.token === '--text-step-3'));
      assert.ok(tuneChanges.some((c) => c.property === 'vertical-rhythm' && c.token === '--spacing-section'));
      assert.ok(tuneChanges.some((c) => c.property === '--radius-card' && c.token === '--radius-control'));

      // Leaving Tune via Done disarms Pick element cleanly (button, bottom-bar hint, and iframe overlay)
      await page.click('#tune-pick-btn');
      assert.equal(await page.locator('#tune-pick-btn').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#mode-hint').isVisible(), true);
      await page.click('#tune-close');
      assert.equal(await page.locator('#tune-pick-btn').getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#mode-hint').isHidden(), true);
      const emFrameAfterDone = page.frame({ url: `${emBase}/` });
      assert.ok(emFrameAfterDone);
      await emFrameAfterDone.waitForFunction(() => {
        const ov = document.querySelector('baseline-review-overlay');
        return Boolean(ov && ov.state.tunePickMode === false && ov.els.hoverBox.hidden === true);
      });

      // 6. Notes composer #comment-promote-block works on element pin and hides on Site note
      await page.click('button[data-cmd="pick"]');
      const emFrame = page.frame({ url: `${emBase}/` });
      assert.ok(emFrame);
      await emFrame.waitForFunction(() => document.querySelector('baseline-review-overlay')?.state.pickMode === true);
      await page.frameLocator('#review-frame').locator('#lead').click();
      await page.waitForSelector('#comment-composer:not([hidden])');
      assert.equal(await page.locator('#comment-cms-toggle').isVisible(), true);
      await page.check('#comment-promote-block');
      await page.click('#comment-keep');
      await page.waitForSelector('#comment-composer', { state: 'hidden' });
      const keptElNote = readStore(emStore).comments.find((c) => Array.isArray(c.tags) && c.tags.includes('keep'));
      assert.equal(keptElNote?.promoteToBlock, true);

      await page.click('#view-site-btn');
      await page.click('#site-note-btn');
      await page.waitForSelector('#comment-composer:not([hidden])');
      assert.equal(await page.locator('#comment-cms-toggle').isVisible(), false, 'Shared site note must hide CMS block toggle');
      await page.click('#comment-cancel');
      await page.click('#view-page-btn');

      // 7. Multi-remix CMS toggle isolation + floating staging strip Keep
      publishVariant({
        storeDir: path.dirname(emStore),
        id: 'r-first',
        key: 'a',
        label: 'First A',
        route: '/',
        sectionSelector: '#hero',
        sectionLabel: 'Hero',
        html: '<section class="r-first-a"><h1>First A</h1></section>',
        css: '.r-first-a { padding: 2rem; }',
      });
      publishVariant({
        storeDir: path.dirname(emStore),
        id: 'r-second',
        key: 'a',
        label: 'Second A',
        route: '/',
        sectionSelector: '#work',
        sectionLabel: 'Archive',
        html: '<section class="r-second-a"><h2>Second A</h2></section>',
        css: '.r-second-a { padding: 2rem; }',
      });
      await page.click('#tab-remix');
      await page.waitForSelector('#variant-select:not([hidden])');
      await page.selectOption('#variant-select', 'r-first');
      await page.click('#variant-pills button:has-text("First A")');
      await page.check('#variant-promote-block');

      // Switching to r-second must NOT leak r-first's checked CMS toggle
      await page.selectOption('#variant-select', 'r-second');
      assert.equal(await page.locator('#variant-promote-block').isChecked(), false);
      await page.click('#variant-pills button:has-text("Second A")');
      await page.click('#variant-keep');
      await page.waitForFunction(() => document.getElementById('variant-select')?.hidden === true);

      // Now keep r-first via floating staging strip Keep button and verify its checked CMS toggle is honored
      await page.waitForSelector('.remix-strip[data-remix-id="r-first"] .remix-strip__btn--keep:not([disabled])');
      await page.click('.remix-strip[data-remix-id="r-first"] .remix-strip__btn--keep');
      await page.waitForFunction(() => document.getElementById('variant-bar')?.hidden === true);
      const remixNotes = readStore(emStore).comments.filter((c) => c.kind === 'remix');
      const secondNote = remixNotes.find((c) => /r-second/.test(c.text));
      const firstNote = remixNotes.find((c) => /r-first/.test(c.text));
      assert.equal(secondNote?.promoteToBlock, undefined);
      assert.equal(firstNote?.promoteToBlock, true);

      // 8. Narrow 900px viewport (--rail-w: 280px) has 0px horizontal overflow with long ground & token labels
      await page.setViewportSize({ width: 900, height: 820 });
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item');
      await page.click('#add-section-btn');
      await page.waitForSelector('#insert-grounds .chip--ground[data-ground="heritage-kiln-parchment-band"]');
      assert.equal(await page.locator('#pane-layers .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth)), 0);
      await page.click('#insert-grounds .chip--ground[data-ground="heritage-kiln-parchment-band"]');
      await page.click('#insert-submit');
      await page.click('#tab-notes');
      await page.waitForSelector('.note-pill--ground');
      assert.equal(await page.locator('#pane-notes .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth)), 0);
      await page.click('#tune-toggle');
      await page.waitForSelector('#mood-rhythm-snap:not([hidden])');
      assert.equal(await page.locator('#pane-design .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth)), 0);

      // 9. static-sveltia profile hides all EmDash CMS toggles cleanly in headless Chromium
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${svBase}/__review/shell?path=%2F&w=1440&mode=harden`, { waitUntil: 'networkidle' });
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item');
      await page.click('#add-section-btn');
      assert.equal(await page.locator('#insert-cms-toggle').isVisible(), false);
      assert.equal(await page.locator('#variant-cms-toggle').isVisible(), false);
      assert.equal(await page.locator('#comment-cms-toggle').isVisible(), false);

      assert.deepEqual(badResponses, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      emServer.closeAllConnections?.();
      svServer.closeAllConnections?.();
      emServer.close();
      svServer.close();
      rmSync(emDir, { recursive: true, force: true });
      rmSync(svDir, { recursive: true, force: true });
    }
  });

  test('browser: Tune Done disarms Pick element in Dual mode without Esc, Send changes reconciles Element tune, and Generate now vs Queue with review drives 3-state status pill', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-dual-pill-'));
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(path.join(dir, 'public'), { recursive: true });
    mkdirSync(path.join(dir, 'src', 'styles'), { recursive: true });
    writeFileSync(path.join(dir, 'src', 'styles', 'global.css'), ':root { --spacing-2xs: 12px; --spacing-s: 24px; --spacing-grid: 24px; --spacing-section: clamp(3rem, 7vw, 6rem); --text-step-3: 32px; --radius-card: 12px; --radius-pill: 9999px; }\n[data-ground="kraft"] { background: #dfd5c4; color: #1b1917; }\n');
    writeFileSync(path.join(dir, 'public', 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><style>
      :root { --color-page: #f5f2eb; --color-surface: #fff; --color-text: #18181b; --color-muted: #52525b; --color-action: #1d4ed8; --color-on-action: #fff; --spacing-2xs: 12px; --spacing-s: 24px; --spacing-grid: 24px; --spacing-section: clamp(3rem, 7vw, 6rem); --text-step-3: 32px; --radius-card: 12px; --radius-pill: 9999px; }
      body { margin: 0; font-family: system-ui, sans-serif; background: var(--color-page); color: var(--color-text); }
      section { padding: var(--spacing-section) 24px; }
      h1 { font-size: var(--text-step-3); padding: 14px; margin: 0 0 12px; }
    </style></head><body><main><section id="hero" aria-label="Hero"><h1 id="hero-heading">Studio Hero</h1><p id="lead">Short intro copy.</p></section><section id="work" aria-label="Selected Work"><h2>Selected Work</h2><p>Case studies.</p></section></main></body></html>`);
    writeFileSync(path.join(dir, 'public', 'about.html'), '<!doctype html><html><body><main><section id="about" aria-label="About"><h1>About</h1></section></main></body></html>');

    const server = createReviewServer({ dir: path.join(dir, 'public'), root: dir, port: 0, store: storePath, reviewMode: 'harden' });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;
      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('response', (res) => { if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`); });

      await page.goto(`${base}/__review/shell?path=%2F&dual=1&mode=harden`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => {
        const d = document.getElementById('dual-frame-desktop');
        const p = document.getElementById('dual-frame-phone');
        return Boolean(d?.contentDocument?.querySelector('baseline-review-overlay') && p?.contentDocument?.querySelector('baseline-review-overlay'));
      });

      const getDualOverlayStates = () => page.evaluate(() => {
        const read = (id) => {
          const ov = document.getElementById(id)?.contentDocument?.querySelector('baseline-review-overlay');
          return ov ? { tunePickMode: Boolean(ov.state.tunePickMode), hoverHidden: Boolean(ov.els.hoverBox.hidden) } : null;
        };
        return { desktop: read('dual-frame-desktop'), phone: read('dual-frame-phone') };
      });

      // A1. Tune -> Pick element -> hover -> Done (WITHOUT pressing Escape) clears hint, aria-pressed, and BOTH Dual iframes
      await page.click('#tune-toggle');
      await page.waitForSelector('#pane-design:not([hidden])');
      await page.click('#tune-pick-btn');
      assert.equal(await page.locator('#tune-pick-btn').getAttribute('aria-pressed'), 'true');
      assert.match(await page.locator('#mode-hint').innerText(), /Click any element to tune/);
      await page.waitForFunction(() => {
        const d = document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay');
        const p = document.getElementById('dual-frame-phone')?.contentDocument?.querySelector('baseline-review-overlay');
        return Boolean(d?.state.tunePickMode && p?.state.tunePickMode);
      });
      const h1Box = await page.frameLocator('#dual-frame-desktop').locator('#hero-heading').boundingBox();
      assert.ok(h1Box);
      await page.mouse.move(h1Box.x + h1Box.width / 2, h1Box.y + h1Box.height / 2);
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.els.hoverBox.hidden === false);

      await page.click('#tune-close');
      await page.waitForSelector('#pane-design', { state: 'hidden' });
      assert.equal(await page.locator('#tune-pick-btn').getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#mode-hint').isHidden(), true, 'Done must clear the bottom-bar tune-pick hint without pressing Esc');
      await page.waitForFunction(() => {
        const d = document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay');
        const p = document.getElementById('dual-frame-phone')?.contentDocument?.querySelector('baseline-review-overlay');
        return Boolean(d && p && !d.state.tunePickMode && !p.state.tunePickMode && d.els.hoverBox.hidden && p.els.hoverBox.hidden);
      });

      // A2. Tune -> Pick element -> click h1#hero-heading in Desktop -> peer Phone frame + mode-hint disarm immediately!
      await page.click('#tune-toggle');
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.tunePickMode === true);
      const h1Box2 = await page.frameLocator('#dual-frame-desktop').locator('#hero-heading').boundingBox();
      assert.ok(h1Box2);
      await page.mouse.click(h1Box2.x + h1Box2.width / 2, h1Box2.y + h1Box2.height / 2);
      await page.waitForSelector('#tune-element-wrap .dial-snap[data-snap-property="padding"]:not([hidden])');
      assert.equal(await page.locator('#mode-hint').isHidden(), true, 'Picking an element must clear the tune-pick hint immediately');
      await page.waitForFunction(() => {
        const d = document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay');
        const p = document.getElementById('dual-frame-phone')?.contentDocument?.querySelector('baseline-review-overlay');
        return Boolean(d && p && !d.state.tunePickMode && !p.state.tunePickMode && d.els.hoverBox.hidden && p.els.hoverBox.hidden);
      });

      // B. Snap padding -> Send changes -> Element tune clears cleanly (no stale unsnapped Snap button), and re-picking reflects var(--spacing-2xs)
      await page.click('#tune-element-wrap .dial-snap[data-snap-property="padding"] .dial-snap__btn');
      await page.waitForSelector('#tune-element-wrap .dial-snap[data-snap-property="padding"][data-snapped="true"]');
      await page.click('#mood-send');
      await page.waitForFunction(() => document.getElementById('mood-send')?.textContent === 'Sent!');
      await page.waitForFunction(() => !document.querySelector('#tune-element-wrap .dial-snap'));
      assert.match(await page.locator('#tune-element-wrap').innerText(), /Click Pick element/);
      assert.equal(await page.locator('#dock-unsent').isHidden(), true);

      // Re-picking the same element reflects its already-snapped inline token rather than a stale unsnapped button
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.tunePickMode === true);
      await page.mouse.click(h1Box2.x + h1Box2.width / 2, h1Box2.y + h1Box2.height / 2);
      await page.waitForSelector('#tune-element-wrap .dial-snap[data-snap-property="padding"][data-snapped="true"]');
      assert.match(await page.locator('#tune-element-wrap .dial-snap[data-snap-property="padding"] .dial-snap__label').innerText(), /= var\(--spacing-2xs\)/);

      // Tying inline token (--spacing-grid tying --spacing-s at 24px) and clamped radius token (--radius-pill at 9999px) still report snapped accurately
      await page.evaluate(() => {
        const h1 = document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('hero-heading');
        if (h1) {
          h1.style.setProperty('padding', 'var(--spacing-grid)');
          h1.style.setProperty('border-radius', 'var(--radius-pill)');
        }
      });
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.tunePickMode === true);
      await page.mouse.click(h1Box2.x + h1Box2.width / 2, h1Box2.y + h1Box2.height / 2);
      await page.waitForSelector('#tune-element-wrap .dial-snap[data-snap-property="padding"][data-snapped="true"][data-nearest-token="--spacing-grid"]');
      assert.match(await page.locator('#tune-element-wrap .dial-snap[data-snap-property="padding"] .dial-snap__label').innerText(), /= var\(--spacing-grid\)/);
      assert.equal(await page.locator('#tune-element-wrap .dial-snap[data-snap-property="border-radius"]').getAttribute('data-snapped'), 'true');
      assert.match(await page.locator('#tune-element-wrap .dial-snap[data-snap-property="border-radius"] .dial-snap__label').innerText(), /= var\(--radius-pill\)/);

      // Inspect -> Replay while Pick element is armed disarms both Dual iframes, aria-pressed, and mode-hint
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-phone')?.contentDocument?.querySelector('baseline-review-overlay')?.state.tunePickMode === true);
      await page.click('#inspect-btn');
      await page.click('#replay-btn');
      await page.waitForFunction(() => document.getElementById('tune-pick-btn')?.getAttribute('aria-pressed') === 'false');
      assert.equal(await page.locator('#mode-hint').isHidden(), true);
      await page.waitForFunction(() => {
        const d = document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay');
        const p = document.getElementById('dual-frame-phone')?.contentDocument?.querySelector('baseline-review-overlay');
        return Boolean(d && p && !d.state.tunePickMode && !p.state.tunePickMode);
      });

      // Route navigation while Pick element is armed disarms Pick element cleanly
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.tunePickMode === true);
      await page.click('#route-label');
      await page.fill('#route-input', '/about.html');
      await page.press('#route-input', 'Enter');
      assert.equal(await page.locator('#tune-pick-btn').getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#mode-hint').isHidden(), true);
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('about'));
      await page.click('#route-label');
      await page.fill('#route-input', '/');
      await page.press('#route-input', 'Enter');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('hero-heading'));

      // Switching viewport Dual -> 1440 while Pick element is armed also disarms Pick element cleanly
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.tunePickMode === true);
      await page.click('button[data-w="1440"]');
      assert.equal(await page.locator('#tune-pick-btn').getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#mode-hint').isHidden(), true);
      await page.waitForFunction(() => {
        const d = document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay');
        const p = document.getElementById('dual-frame-phone')?.contentDocument?.querySelector('baseline-review-overlay');
        return Boolean(d && p && !d.state.tunePickMode && !p.state.tunePickMode);
      });
      await page.click('#dual-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay'));

      await page.click('#tune-close');
      const statesAfterClose = await getDualOverlayStates();
      assert.equal(statesAfterClose.desktop?.tunePickMode, false);
      assert.equal(statesAfterClose.phone?.tunePickMode, false);

      // C. Draft comment + Layers -> + Add section -> Queue with review vs Send vs ack (3-state pill)
      await page.click('button[data-cmd="pick"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.pickMode === true);
      const leadBox = await page.frameLocator('#dual-frame-desktop').locator('#lead').boundingBox();
      assert.ok(leadBox);
      await page.mouse.click(leadBox.x + 20, leadBox.y + 5);
      await page.waitForSelector('#comment-composer:not([hidden])');
      await page.fill('#comment-text', 'Keep this draft unsent');
      await page.click('#comment-save');
      await page.waitForFunction(() => document.getElementById('dock-unsent')?.textContent === '1');

      await page.click('#tab-layers');
      await page.waitForSelector('.order-item');
      await page.click('#add-section-btn');
      await page.waitForSelector('#insert-composer:not([hidden])');
      await page.click('#insert-types button:has-text("Pricing")');
      const layersOverflow = await page.locator('#pane-layers .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(layersOverflow, 0, `Expected 0px rail overflow in #pane-layers with two composer buttons, got ${layersOverflow}px`);
      await page.click('#insert-queue');
      await page.waitForSelector('#insert-composer', { state: 'hidden' });

      // State 1 (Queued before Send): unsent count is 2, static amber dot, text "Queued: Pricing (Send)"
      await page.waitForFunction(() => document.getElementById('dock-unsent')?.textContent === '2');
      await page.waitForSelector('#remix-pending[data-state="queued"]:not([hidden])');
      assert.equal(await page.locator('#remix-pending-text').innerText(), 'Queued: Pricing (Send)');
      const queuedAnim = await page.locator('#remix-pending .remix-pulse').evaluate((el) => getComputedStyle(el).animationName);
      assert.equal(queuedAnim, 'none', 'Queued pill dot must be static (non-pulsing)');

      // Clicking queued pill opens Notes tab and focuses Send
      await page.click('#remix-pending');
      await page.waitForSelector('#pane-notes:not([hidden])');

      // State 2 (After Send, before agent ack): "Waiting: Pricing", static dot
      await page.click('#send-submit');
      await page.waitForFunction(() => document.getElementById('send-submit')?.textContent === 'Sent!');
      await page.waitForSelector('#remix-pending[data-state="waiting"]:not([hidden])');
      assert.equal(await page.locator('#remix-pending-text').innerText(), 'Waiting: Pricing');
      const waitingAnim = await page.locator('#remix-pending .remix-pulse').evaluate((el) => getComputedStyle(el).animationName);
      assert.equal(waitingAnim, 'none', 'Waiting pill dot must be static before agent ack');

      // State 3 (After agent ack): "Adding Pricing...", active pulsing dot
      const pricingInsert = readStore(storePath).comments.find((c) => c.kind === 'insert' && c.insertSpec?.sectionType === 'Pricing');
      assert.ok(pricingInsert);
      execFileSync(process.execPath, [SCRIPT, 'ack', pricingInsert.id, '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#remix-pending[data-state="active"]:not([hidden])');
      assert.equal(await page.locator('#remix-pending-text').innerText(), 'Adding Pricing...');
      const activeAnim = await page.locator('#remix-pending .remix-pulse').evaluate((el) => getComputedStyle(el).animationName);
      assert.notEqual(activeAnim, 'none', 'Active pill dot must pulse once agent acks');

      // Resolving clears the pill
      execFileSync(process.execPath, [SCRIPT, 'resolve', pricingInsert.id, '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#remix-pending', { state: 'hidden' });

      // D. Remix: Generate now preserves earlier draft unsent count & drives Waiting -> Remixing; Queue with review shows Queued
      const lastSentBeforeRemix = readStore(storePath).lastSentAt;
      await page.click('button[data-cmd="pick"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.pickMode === true);
      await page.mouse.click(leadBox.x + 20, leadBox.y + 5);
      await page.waitForSelector('#comment-composer:not([hidden])');
      await page.fill('#comment-text', 'Second draft note stays unsent');
      await page.click('#comment-save');
      await page.waitForFunction(() => document.getElementById('dock-unsent')?.textContent === '1');

      await page.click('button[data-cmd="remix"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._remixMode === true);
      const workBox = await page.frameLocator('#dual-frame-desktop').locator('#work').boundingBox();
      assert.ok(workBox);
      await page.mouse.click(workBox.x + 40, workBox.y + 20);
      await page.waitForSelector('#remix-composer:not([hidden])');
      const remixOverflow = await page.locator('#pane-remix .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(remixOverflow, 0, `Expected 0px rail overflow in #pane-remix with two composer buttons, got ${remixOverflow}px`);

      await page.click('#remix-submit');
      await page.waitForSelector('#remix-composer', { state: 'hidden' });
      await page.waitForSelector('#remix-pending[data-state="waiting"]:not([hidden])');
      assert.match(await page.locator('#remix-pending-text').innerText(), /^Waiting: Remix/);
      assert.equal(await page.locator('#dock-unsent').innerText(), '1', 'Generate now must NOT flush the unsent draft note or count itself as unsent');
      assert.equal(readStore(storePath).lastSentAt, lastSentBeforeRemix, 'Generate now must leave lastSentAt untouched');

      const remixReq = readStore(storePath).comments.find((c) => c.kind === 'remix');
      assert.ok(remixReq && remixReq.sentAt);
      execFileSync(process.execPath, [SCRIPT, 'ack', remixReq.id, '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#remix-pending[data-state="active"]:not([hidden])');
      assert.match(await page.locator('#remix-pending-text').innerText(), /^Remixing .*\.\.\.$/);
      execFileSync(process.execPath, [SCRIPT, 'resolve', remixReq.id, '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#remix-pending', { state: 'hidden' });

      // Remix -> Queue with review shows Queued: Remix ... (Send) and increments unsent badge to 2
      await page.click('button[data-cmd="remix"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._remixMode === true);
      await page.mouse.click(workBox.x + 40, workBox.y + 20);
      await page.waitForSelector('#remix-composer:not([hidden])');
      await page.click('#remix-queue');
      await page.waitForSelector('#remix-composer', { state: 'hidden' });
      await page.waitForSelector('#remix-pending[data-state="queued"]:not([hidden])');
      assert.match(await page.locator('#remix-pending-text').innerText(), /^Queued: Remix .* \(Send\)$/);
      await page.waitForFunction(() => document.getElementById('dock-unsent')?.textContent === '2');

      // Labels already starting with "Remix" must never duplicate "Remix Remix ..."
      const dupLabelRes = await fetch(`${base}/__review/comments`, {
        method: 'POST',
        headers: { Origin: base, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'remix',
          sendNow: false,
          page: '/',
          selector: '#work',
          label: 'Remix Hero',
          sectionLabel: 'Remix Hero',
          text: 'Check deduplicated prefix',
        }),
      });
      assert.equal(dupLabelRes.status, 201);
      await page.waitForFunction(() => document.getElementById('remix-pending-text')?.textContent === 'Queued: Remix Hero (Send)');
      const dupId = (await dupLabelRes.json()).comment.id;
      execFileSync(process.execPath, [SCRIPT, 'ack', dupId, '--store', storePath], { encoding: 'utf8' });
      await page.waitForFunction(() => document.getElementById('remix-pending-text')?.textContent === 'Remixing Hero...');

      assert.deepEqual(badResponses, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Studio Shell v3 Session 1 polish — persistent Send status, replies, lifecycle badges, Resolved changelog, Keep pill, Dual responsive scaling, anchor selector, strip collision avoidance, Tune cleanup, Mark Keep text, Edit text Full+Dual, and Long copy brand guard', { timeout: 90000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-session1-'));
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(path.join(dir, 'public'), { recursive: true });
    writeFileSync(path.join(dir, 'public', 'index.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    :root {
      --color-page: #f7f5f0;
      --color-surface: #ffffff;
      --color-text: #18181b;
      --color-muted: #52525b;
      --color-action: #1d4ed8;
      --color-on-action: #ffffff;
      --radius-card: 12px;
      --spacing-section: 72px;
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; background: var(--color-page); color: var(--color-text); }
    header { position: sticky; top: 0; z-index: 10; background: #fff; border-bottom: 1px solid #e4e4e7; padding: 12px 20px; }
    header nav { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
    header nav ul { display: flex; list-style: none; margin: 0; padding: 0; gap: 14px; }
    header a { color: inherit; text-decoration: none; font-weight: 600; }
    main > section { padding: 72px 24px; min-height: 260px; border-bottom: 1px solid #e4e4e7; }
    h1 { margin: 0 0 12px; font-size: 40px; }
    h2 { margin: 0 0 10px; font-size: 28px; }
  </style>
</head>
<body>
  <header>
    <nav aria-label="Primary">
      <a href="/">Atelier Nord</a>
      <ul>
        <li><a href="/work">Work</a></li>
        <li><a href="/contact">Contact</a></li>
      </ul>
    </nav>
  </header>
  <main>
    <section id="hero" aria-label="Hero">
      <h1 id="hero-heading">Quiet Workshop Tools</h1>
      <p id="lead">Crafted layouts for independent teams.</p>
    </section>
    <section id="work" aria-label="Selected Work">
      <h2 id="work-heading">Selected Work</h2>
      <p>Recent projects across print and web.</p>
    </section>
    <section id="notes-band" aria-label="Studio Notes">
      <h2>Studio Notes</h2>
      <p>Weekly essays on typography and pacing.</p>
    </section>
  </main>
</body>
</html>`);

    const server = createReviewServer({ dir: path.join(dir, 'public'), projectRoot: dir, port: 0, store: storePath, noCapture: true, reviewMode: 'harden' });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1024, height: 860 } });
      const page = await context.newPage();
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('response', (res) => { if (res.status() >= 400 && !res.url().includes('favicon')) badResponses.push(`${res.status()} ${res.url()}`); });

      // 1. Item 5: Dual responsive scaling at 1024px, 960px, 820px, 1440px + Dual -> 1440 -> Dual recalculation
      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(
        document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('hero-heading')
        && document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('hero-heading')
      ));
      const readDualMetrics = () => page.evaluate(() => ({
        barHeight: Math.round(document.querySelector('header.bar').getBoundingClientRect().height),
        deskScale: parseInt(document.getElementById('dual-desk-scale')?.textContent || '0', 10),
        phoneScale: document.getElementById('dual-phone-scale')?.textContent || '100%',
        stageOverflow: Math.max(0, document.getElementById('stage').scrollWidth - document.getElementById('stage').clientWidth),
        layout: document.getElementById('dual-stage')?.dataset.layout || 'side-by-side',
      }));

      const at1024 = await readDualMetrics();
      assert.ok(at1024.barHeight <= 48, `Top bar must stay <= 48px at 1024px, got ${at1024.barHeight}px`);
      assert.ok(at1024.deskScale >= 28, `Desktop scale at 1024px must stay readable (>= 28%), got ${at1024.deskScale}%`);
      assert.equal(at1024.stageOverflow, 0, 'Dual stage at 1024px must have 0px horizontal overflow');

      // Dual -> 1440 -> Dual must recalculate cleanly and NEVER get stuck at 17%
      await page.click('button[data-w="1440"]');
      await page.waitForFunction(() => document.getElementById('dual-stage')?.hidden === true);
      await page.click('#dual-btn');
      await page.waitForFunction(() => !document.getElementById('dual-stage')?.hidden && parseInt(document.getElementById('dual-desk-scale')?.textContent || '0', 10) >= 28);
      await settleLayoutFrames(page);
      const afterToggle1024 = await readDualMetrics();
      assert.equal(afterToggle1024.deskScale, at1024.deskScale, 'Dual -> 1440 -> Dual must restore identical Desktop scale');
      assert.ok(afterToggle1024.deskScale >= 28);

      await page.setViewportSize({ width: 960, height: 860 });
      await page.waitForFunction(() => window.innerWidth === 960);
      await settleLayoutFrames(page);
      const at960 = await readDualMetrics();
      assert.ok(at960.deskScale >= 28, `Desktop scale at 960px must avoid 17% trap (>= 28%), got ${at960.deskScale}%`);

      await page.setViewportSize({ width: 820, height: 860 });
      await page.waitForFunction(() => window.innerWidth === 820 && document.getElementById('dual-stage')?.dataset.layout === 'stacked');
      await settleLayoutFrames(page);
      const at820 = await readDualMetrics();
      assert.equal(at820.layout, 'stacked', 'Ultra-narrow Dual stage should stack cleanly');
      assert.ok(at820.deskScale >= 30, `Stacked Desktop scale at 820px should stay readable (>= 30%), got ${at820.deskScale}%`);

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForFunction(() => window.innerWidth === 1440 && document.getElementById('dual-stage')?.dataset.layout !== 'stacked' && parseInt(document.getElementById('dual-desk-scale')?.textContent || '0', 10) >= 45);
      await settleLayoutFrames(page);
      const at1440 = await readDualMetrics();
      assert.ok(at1440.barHeight <= 48);
      assert.ok(at1440.deskScale >= 45, `Desktop scale at 1440px should be >= 45%, got ${at1440.deskScale}%`);
      assert.equal(at1440.layout, 'side-by-side');

      // 2. Item 9a: Mark Keep preserves typed text in New note
      await page.click('button[data-cmd="pick"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.pickMode === true);
      const leadBox = await page.frameLocator('#dual-frame-desktop').locator('#lead').boundingBox();
      assert.ok(leadBox);
      await page.mouse.click(leadBox.x + 20, leadBox.y + 6);
      await page.waitForSelector('#comment-composer:not([hidden])');
      await page.fill('#comment-text', 'Preserve this warm stone pacing');
      await page.click('#comment-keep');
      await page.waitForSelector('#comment-composer', { state: 'hidden' });
      const keepNote = readStore(storePath).comments.find((c) => Array.isArray(c.tags) && c.tags.includes('keep'));
      assert.equal(keepNote?.text, 'Preserve this warm stone pacing', 'Mark Keep must preserve typed text');

      // 3. Item 9b: Edit text inline copy editing works in BOTH Full and Dual modes
      await page.click('button[data-full="1"]');
      await page.waitForFunction(() => Boolean(document.getElementById('review-frame')?.contentDocument?.getElementById('hero-heading')));
      await page.click('button[data-cmd="copy-edit"]');
      await page.waitForFunction(() => document.getElementById('review-frame')?.contentDocument?.querySelector('baseline-review-overlay')?.state.copyMode === true);
      const fullH1 = page.frameLocator('#review-frame').locator('#hero-heading');
      await fullH1.click();
      await page.waitForFunction(() => document.getElementById('review-frame')?.contentDocument?.getElementById('hero-heading')?.isContentEditable === true);
      await page.keyboard.press('Control+A');
      await page.keyboard.type('Refined Workshop Tools');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card[data-kind="copy"]').length === 1);

      // Switch to Dual while Edit text is active -> must sync copyMode into Dual frames cleanly!
      await page.click('#dual-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.copyMode === true);
      const dualWorkH2 = page.frameLocator('#dual-frame-desktop').locator('#work-heading');
      await dualWorkH2.click();
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('work-heading')?.isContentEditable === true);
      await page.keyboard.press('Control+A');
      await page.keyboard.type('Featured Projects');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card[data-kind="copy"]').length === 2);
      await page.waitForFunction(() => document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('work-heading')?.textContent === 'Featured Projects');
      // Disarm Edit text before next checks
      await page.click('button[data-cmd="copy-edit"]');

      // 4. Items 1, 2, 3: Explicit kind + Draft/Sent/Working badges, persistent Send status, agent replies, and Resolved last round changelog
      const copyCard = page.locator('#notes-list .note-card[data-kind="copy"]').first();
      assert.equal(await copyCard.locator('.note-kind').innerText(), 'copy');
      assert.equal(await copyCard.locator('.note-status').innerText(), 'Draft');

      await page.click('#send-submit');
      await page.waitForFunction(() => document.getElementById('send-submit')?.textContent === 'Sent!');
      // Wait past the button flash to prove persistent post-send status remains visible!
      await page.waitForFunction(() => document.getElementById('send-submit')?.textContent?.trim() === 'Send review', undefined, { timeout: 5000 });
      assert.equal(await page.locator('#send-submit').innerText(), 'Send review');
      assert.equal(await page.locator('#send-status').isVisible(), true);
      assert.equal(await page.locator('#send-status').getAttribute('data-state'), 'waiting');
      assert.match(await page.locator('#send-status-text').innerText(), /Sent · waiting for agent \(3 notes\)/);
      assert.equal(await page.locator('#round-status').isVisible(), true);
      assert.equal(await page.locator('#round-status-text').innerText(), 'Sent · waiting for agent');
      assert.equal(await copyCard.locator('.note-status').innerText(), 'Sent');

      // Agent acks with a progress note -> Working badge + replies visible + Agent working (0/3)
      const allIds = readStore(storePath).comments.map((c) => c.id);
      assert.equal(allIds.length, 3);
      execFileSync(process.execPath, [SCRIPT, 'ack', allIds[0], '--note', 'Checking stone spacing tokens', '--store', storePath], { encoding: 'utf8' });
      await page.waitForFunction(() => document.getElementById('send-status')?.getAttribute('data-state') === 'working');
      assert.equal(await page.locator('#send-status-text').innerText(), 'Agent working (0/3)');
      assert.equal(await page.locator('#round-status-text').innerText(), 'Agent working (0/3)');
      const ackedCard = page.locator(`#notes-list .note-card[data-comment-id="${allIds[0]}"]`);
      assert.equal(await ackedCard.locator('.note-status').innerText(), 'Working');
      assert.match(await ackedCard.locator('.note-replies').innerText(), /Checking stone spacing tokens/);

      // Agent replies and resolves all 3 notes -> Agent working (1/3) -> Round complete + auto-opened Resolved last round changelog
      execFileSync(process.execPath, [SCRIPT, 'resolve', allIds[0], '--note', 'Kept warm stone spacing untouched', '--store', storePath], { encoding: 'utf8' });
      await page.waitForFunction(() => document.getElementById('send-status-text')?.textContent === 'Agent working (1/3)');
      execFileSync(process.execPath, [SCRIPT, 'resolve', allIds[1], '--note', 'Updated hero heading copy', '--store', storePath], { encoding: 'utf8' });
      execFileSync(process.execPath, [SCRIPT, 'resolve', allIds[2], '--note', 'Updated work heading copy', '--store', storePath], { encoding: 'utf8' });
      await page.waitForFunction(() => document.getElementById('send-status')?.getAttribute('data-state') === 'done');
      assert.equal(await page.locator('#send-status-text').innerText(), 'Round complete · 3 resolved');
      await page.waitForSelector('#resolved-round-section[open]:not([hidden])');
      assert.equal(await page.locator('#resolved-round-count').innerText(), '3');
      const changelogText = await page.locator('#resolved-round-list').innerText();
      assert.match(changelogText, /Kept warm stone spacing untouched/);
      assert.match(changelogText, /Updated hero heading copy/);
      assert.match(changelogText, /Updated work heading copy/);
      assert.equal(await page.locator('#pane-notes .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth)), 0);

      // 5. Item 6: + Add section explicit anchor selector
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item');
      await page.click('#add-section-btn');
      await page.waitForSelector('#insert-anchor-select');
      const anchorOpts = await page.locator('#insert-anchor-select option').allTextContents();
      assert.equal(anchorOpts.length, 3);
      assert.match(anchorOpts[1], /2\. Selected Work/);
      await page.selectOption('#insert-anchor-select', '#work');
      assert.equal(await page.locator('#insert-slot-label').innerText(), 'After: Selected Work');
      await page.click('#insert-types button:has-text("Pricing")');
      await page.click('#insert-queue');
      await page.waitForSelector('#insert-composer', { state: 'hidden' });
      const addedInsert = readStore(storePath).comments.find((c) => c.kind === 'insert');
      assert.equal(addedInsert?.insertSpec?.anchorSelector, '#work');
      assert.equal(addedInsert?.insertSpec?.anchorLabel, 'Selected Work');
      // Resolve the queued insert so remix-pending clears cleanly before step 6
      execFileSync(process.execPath, [SCRIPT, 'resolve', addedInsert.id, '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#remix-pending', { state: 'hidden' });

      // 6. Items 4, 6b, 7: Distinct insert labels in #variant-select, non-overlapping staging strips, and Keep pill for insert
      publishVariant({
        storeDir: path.dirname(storePath),
        id: 'r-hero',
        key: 'a',
        label: 'Hero A',
        route: '/',
        sectionSelector: '#hero',
        sectionLabel: 'Hero',
        mode: 'replace',
        html: '<section class="r-hero-a"><h1>Hero A</h1></section>',
        css: '.r-hero-a { padding: 48px 24px; }',
      });
      publishVariant({
        storeDir: path.dirname(storePath),
        id: 'r-ins',
        key: 'a',
        label: 'Proof A',
        route: '/',
        sectionSelector: '#hero',
        sectionLabel: 'Hero',
        mode: 'insert',
        insertPosition: 'after',
        html: '<section class="r-ins-a"><h2>Proof A</h2></section>',
        css: '.r-ins-a { padding: 48px 24px; }',
      });
      publishVariant({
        storeDir: path.dirname(storePath),
        id: 'r-ins',
        key: 'b',
        label: 'Proof B',
        route: '/',
        sectionSelector: '#hero',
        sectionLabel: 'Hero',
        mode: 'insert',
        insertPosition: 'after',
        html: '<section class="r-ins-b"><h2>Proof B</h2></section>',
        css: '.r-ins-b { padding: 48px 24px; }',
      });
      await page.click('#tab-remix');
      await page.waitForSelector('#variant-select:not([hidden])');
      const varOpts = await page.locator('#variant-select option').allTextContents();
      assert.ok(varOpts.some((t) => /^Hero \(1\)$/.test(t)), `Expected replace label, got ${JSON.stringify(varOpts)}`);
      assert.ok(varOpts.some((t) => /^Add after Hero/.test(t)), `Expected distinct insert label, got ${JSON.stringify(varOpts)}`);

      // Verify rendered staging strips have zero pairwise overlap and stay inside Desktop iframe bounds
      await page.waitForSelector('.remix-strip');
      const stripCheck = await page.evaluate(() => {
        const ifrRect = document.getElementById('dual-frame-desktop').getBoundingClientRect();
        const strips = Array.from(document.querySelectorAll('.remix-strip')).map((el) => {
          const r = el.getBoundingClientRect();
          return { id: el.dataset.remixId, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        });
        let overlaps = 0;
        for (let i = 0; i < strips.length; i++) {
          for (let j = i + 1; j < strips.length; j++) {
            const a = strips[i]; const b = strips[j];
            if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) overlaps += 1;
          }
        }
        const outsideDesktop = strips.some((s) => s.right > ifrRect.right + 2 || s.left < ifrRect.left - 2);
        return { count: strips.length, overlaps, outsideDesktop };
      });
      assert.ok(stripCheck.count >= 1);
      assert.equal(stripCheck.overlaps, 0, 'Multiple active staging strips must never overlap each other');
      assert.equal(stripCheck.outsideDesktop, false, 'Staging strips must stay within Desktop iframe bounds');

      // Keep variant B on the insert preview -> top pill reflects Keep insert B, NOT Waiting: Remix Hero
      await page.selectOption('#variant-select', 'r-ins');
      await page.click('#variant-pills button:has-text("Proof B")');
      await page.click('#variant-keep');
      await page.waitForSelector('#remix-pending[data-state="waiting"]:not([hidden])');
      assert.equal(await page.locator('#remix-pending-text').innerText(), 'Waiting: Keep insert B (Hero)');
      const keepInsId = readStore(storePath).comments.at(-1).id;
      execFileSync(process.execPath, [SCRIPT, 'ack', keepInsId, '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#remix-pending[data-state="active"]:not([hidden])');
      assert.equal(await page.locator('#remix-pending-text').innerText(), 'Promoting insert B...');
      execFileSync(process.execPath, [SCRIPT, 'resolve', keepInsId, '--store', storePath], { encoding: 'utf8' });

      // 7. Item 8: Tune -> Pick element -> Done / Reset clears hoverBox AND any text selection in all iframes
      await page.click('#tune-toggle');
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.tunePickMode === true);
      await page.evaluate(() => {
        const doc = document.getElementById('dual-frame-desktop').contentDocument;
        const h1 = doc.getElementById('hero-heading');
        const range = doc.createRange();
        range.selectNodeContents(h1);
        const sel = doc.defaultView.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      });
      await page.click('#tune-close');
      await page.waitForFunction(() => {
        const dDoc = document.getElementById('dual-frame-desktop')?.contentDocument;
        const pDoc = document.getElementById('dual-frame-phone')?.contentDocument;
        const dOv = dDoc?.querySelector('baseline-review-overlay');
        const pOv = pDoc?.querySelector('baseline-review-overlay');
        return Boolean(
          dOv && pOv
          && !dOv.state.tunePickMode && !pOv.state.tunePickMode
          && dOv.els.hoverBox.hidden && pOv.els.hoverBox.hidden
          && dOv.els.hoverBox.style.cssText === ''
          && String(dDoc.defaultView.getSelection()?.toString() || '') === ''
        );
      });

      await page.click('#tune-toggle');
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state.tunePickMode === true);
      await page.click('#mood-reset');
      await page.waitForFunction(() => {
        const dOv = document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay');
        return Boolean(dOv && !dOv.state.tunePickMode && dOv.els.hoverBox.hidden);
      });
      await page.click('#tune-close');

      // 8. Item 9c: Long copy stress test keeps header brand wordmark inside <header><nav><a href="/"> intact at 390px
      await page.click('#inspect-btn');
      await page.click('button[data-stress="long-copy"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-phone')?.contentDocument?.documentElement?.getAttribute('data-br-stress') === 'long-copy');
      const stressCheck = await page.evaluate(() => {
        const pDoc = document.getElementById('dual-frame-phone').contentDocument;
        const dDoc = document.getElementById('dual-frame-desktop').contentDocument;
        return {
          phoneBrand: pDoc.querySelector('header nav > a')?.textContent?.trim(),
          desktopBrand: dDoc.querySelector('header nav > a')?.textContent?.trim(),
          phoneNavWork: pDoc.querySelector('header nav ul a')?.textContent?.trim(),
        };
      });
      assert.equal(stressCheck.phoneBrand, 'Atelier Nord', 'Header brand wordmark inside <nav> must stay intact at 390px under Long copy');
      assert.equal(stressCheck.desktopBrand, 'Atelier Nord', 'Header brand wordmark inside <nav> must stay intact at 1440px under Long copy');
      assert.notEqual(stressCheck.phoneNavWork, 'Work', 'Regular nav list items should still expand under Long copy');
      await page.click('button[data-stress="real"]');
      await page.waitForFunction(() => !document.getElementById('dual-frame-phone')?.contentDocument?.documentElement?.hasAttribute('data-br-stress'));

      assert.deepEqual(badResponses, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Studio Shell v3 polish edge cases — scaled Phone Edit text, data-section-split leaf guard, strip heading avoidance, coexisting replace+insert on same anchor, Reopen->Draft, Discard draft isolation, doubt-only Send, and /#top brand guard', { timeout: 90000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-polish-edge-'));
    const storePath = path.join(dir, 'review-comments.json');
    writeFileSync(
      path.join(dir, 'index.html'),
      `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><style>
  body { margin: 0; font-family: system-ui, sans-serif; }
  header { position: sticky; top: 0; height: 64px; background: #fff; border-bottom: 1px solid #ddd; display: flex; align-items: center; padding: 0 24px; z-index: 20; }
  header nav { display: flex; align-items: center; justify-content: space-between; width: 100%; }
  header nav ul { display: flex; gap: 16px; list-style: none; margin: 0; padding: 0; }
  main section { padding: 48px 40px; min-height: 260px; border-bottom: 1px solid #eee; }
  h1, h2 { margin: 0 0 12px; font-size: 36px; line-height: 1.15; }
  p { margin: 0; font-size: 16px; line-height: 1.5; }
</style></head>
<body>
  <header>
    <nav>
      <a href="/#top"><span>Atelier</span> <span>Nord</span></a>
      <ul><li><a href="/">Home</a></li><li><a href="/work">Work</a></li></ul>
    </nav>
  </header>
  <main>
    <section id="hero" aria-label="Hero">
      <h1 id="hero-h1">Crafted alpine timber</h1>
      <p id="hero-p">Lead intro paragraph.</p>
    </section>
    <section id="split-sec" data-section-split aria-label="Split Section">
      <h2 id="split-h2">Split container heading</h2>
      <p id="split-p">Split container body text that must survive heading edits.</p>
    </section>
    <section id="services" aria-label="Services">
      <h2 id="svc-h2">Our services</h2>
      <p id="svc-p">Workshop details.</p>
    </section>
  </main>
</body></html>`,
    );

    publishVariant({
      storeDir: dir, id: 'r-hero', key: 'a', label: 'Hero A', summary: 'Alt hero',
      route: '/', sectionSelector: '#hero', sectionLabel: 'Hero', mode: 'replace',
      html: '<section class="rmx-hero-a" style="padding:48px 40px;min-height:260px"><h1>Hero Variant A</h1><p>Replaced hero</p></section>',
      css: '',
    });
    publishVariant({
      storeDir: dir, id: 'r-ins', key: 'a', label: 'Proof A', summary: 'Inserted proof',
      route: '/', sectionSelector: '#hero', sectionLabel: 'Hero', mode: 'insert', insertPosition: 'after',
      html: '<section class="ins-proof-a" style="padding:48px 40px;min-height:180px"><h2>Inserted Proof A</h2><p>Trust metrics</p></section>',
      css: '',
    });
    publishVariant({
      storeDir: dir, id: 'r-svc', key: 'a', label: 'Services A', summary: 'Alt services',
      route: '/', sectionSelector: '#services', sectionLabel: 'Services', mode: 'replace',
      html: '<section class="rmx-svc-a" style="padding:48px 40px;min-height:260px"><h2>Services Variant A</h2></section>',
      css: '',
    });

    const server = createReviewServer({ dir, port: 0, store: storePath, noCapture: true });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
      page.on('response', (res) => { if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`); });

      await page.goto(`${base}/__review/shell?path=/&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay') && document.getElementById('dual-frame-phone')?.contentDocument?.querySelector('baseline-review-overlay'));

      // 1. Scaled Dual Phone inline Edit text saves and syncs to Desktop
      await page.click('[data-cmd="copy-edit"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-phone')?.contentDocument?.querySelector('baseline-review-overlay')?.state.copyMode === true);
      const phoneBox = await page.frameLocator('#dual-frame-phone').locator('#hero-h1').boundingBox();
      await page.mouse.click(phoneBox.x + phoneBox.width / 2, phoneBox.y + phoneBox.height / 2);
      await page.waitForFunction(() => document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('hero-h1')?.isContentEditable === true);
      await page.keyboard.press('Control+A');
      await page.keyboard.type('Phone edited headline');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('hero-h1')?.textContent?.includes('Phone edited headline'));

      // 2. Edit text inside <section data-section-split> edits only <h2> without clobbering sibling <p>
      const splitBox = await page.frameLocator('#dual-frame-desktop').locator('#split-h2').boundingBox();
      await page.mouse.click(splitBox.x + splitBox.width / 2, splitBox.y + splitBox.height / 2);
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('split-h2')?.isContentEditable === true);
      const splitGuard = await page.evaluate(() => {
        const dDoc = document.getElementById('dual-frame-desktop').contentDocument;
        return {
          sectionEditable: dDoc.getElementById('split-sec')?.isContentEditable,
          h2Exists: Boolean(dDoc.getElementById('split-h2')),
          pExists: Boolean(dDoc.getElementById('split-p')),
        };
      });
      assert.deepEqual(splitGuard, { sectionEditable: false, h2Exists: true, pExists: true });
      await page.keyboard.press('Escape');
      await page.click('[data-cmd="copy-edit"]');

      // 3. Floating staging strips avoid both pairwise collisions and section headings on 1024px Dual
      await page.click('#tab-remix');
      await page.waitForSelector('.remix-strip');
      const stripGeom = await page.evaluate(() => {
        const ifrRect = document.getElementById('dual-frame-desktop').getBoundingClientRect();
        const dDoc = document.getElementById('dual-frame-desktop').contentDocument;
        const sx = ifrRect.width / dDoc.defaultView.innerWidth;
        const sy = ifrRect.height / dDoc.defaultView.innerHeight;
        const h1 = dDoc.getElementById('hero-h1').getBoundingClientRect();
        const h1Screen = { left: ifrRect.left + h1.left * sx, right: ifrRect.left + h1.right * sx, top: ifrRect.top + h1.top * sy, bottom: ifrRect.top + h1.bottom * sy };
        const strips = Array.from(document.querySelectorAll('.remix-strip')).map((el) => {
          const r = el.getBoundingClientRect();
          return { id: el.dataset.remixId, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        });
        let pairOverlaps = 0;
        for (let i = 0; i < strips.length; i++) {
          for (let j = i + 1; j < strips.length; j++) {
            const a = strips[i]; const b = strips[j];
            if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) pairOverlaps += 1;
          }
        }
        const h1Overlaps = strips.some((s) => s.left < h1Screen.right && s.right > h1Screen.left && s.top < h1Screen.bottom && s.bottom > h1Screen.top);
        return { count: strips.length, pairOverlaps, h1Overlaps };
      });
      assert.ok(stripGeom.count >= 2);
      assert.equal(stripGeom.pairOverlaps, 0);
      assert.equal(stripGeom.h1Overlaps, false, 'Staging strip must not overlap Hero H1 heading');

      // 4. Coexisting replace remix + insert preview anchored to same #hero both mount cleanly
      await page.selectOption('#variant-select', 'r-hero');
      await page.click('#variant-pills button:has-text("Hero A")');
      await page.waitForFunction(() => Boolean(document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('[data-br-variant="r-hero:a"]')));
      await page.selectOption('#variant-select', 'r-ins');
      await page.click('#variant-pills button:has-text("Proof A")');
      await page.waitForFunction(() => Boolean(document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('[data-br-variant="r-ins:a"]')));
      assert.equal(await page.locator('#variant-warn').isHidden(), true);

      // 5. Reopen from Resolved last round returns note as Draft (1 unsent), not Sent
      await page.click('#tab-notes');
      await page.click('#send-submit');
      await page.waitForSelector('#send-status[data-state="waiting"]:not([hidden])');
      const copyId = readStore(storePath).comments[0].id;
      execFileSync(process.execPath, [SCRIPT, 'resolve', copyId, '--note', 'Updated copy', '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#resolved-round-section[open]');
      await page.click('#resolved-round-list button:has-text("Reopen")');
      await page.waitForSelector('#notes-list .note-card[data-lifecycle="draft"]');
      assert.equal(await page.locator('#notes-list .note-card .note-status').first().innerText(), 'Draft');
      assert.equal(await page.locator('#send-meta').innerText(), '1 unsent');
      assert.equal(await page.locator('#send-status').isHidden(), true);

      // 6. Discard variant keeps unrelated Draft note unsent and does not fake Agent working
      await page.click('#tab-remix');
      await page.selectOption('#variant-select', 'r-svc');
      await page.click('#variant-discard');
      await page.click('#tab-notes');
      await page.waitForSelector('#notes-list .note-card[data-lifecycle="draft"]');
      assert.equal(await page.locator('#notes-list .note-card .note-status').first().innerText(), 'Draft');
      assert.equal(await page.locator('#send-meta').innerText(), '1 unsent');
      assert.equal(await page.locator('#send-status').isHidden(), true);

      // 7. Send review with only an answered reviewer doubt shows persistent Sent status
      execFileSync(process.execPath, [SCRIPT, 'resolve', copyId, '--store', storePath], { encoding: 'utf8' });
      execFileSync(process.execPath, [SCRIPT, 'raise-doubt', '--route', '/', '--section', '#hero', '--question', 'Keep serif?', '--options', 'Yes,No', '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#doubts-list .doubt-card');
      await page.click('#doubts-list .doubt-opt:has-text("Yes")');
      await page.waitForSelector('#doubts-list .doubt-card[data-answered="true"]');
      await page.click('#send-submit');
      await page.waitForSelector('#send-status[data-state="waiting"]:not([hidden])');
      assert.match(await page.locator('#send-status-text').innerText(), /Sent · waiting for agent \(1 decision\)/);
      assert.equal(await page.locator('#round-status').isVisible(), true);

      // 8. Long copy preserves /#top multi-span header brand wordmark at 390px
      await page.click('#inspect-btn');
      await page.click('button[data-stress="long-copy"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-phone')?.contentDocument?.documentElement?.getAttribute('data-br-stress') === 'long-copy');
      const phoneBrand = await page.evaluate(() => document.getElementById('dual-frame-phone').contentDocument.querySelector('header nav > a')?.textContent?.trim());
      assert.equal(phoneBrand, 'Atelier Nord');

      assert.deepEqual(badResponses, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: polish nits (Reopen/Tune hides Round complete, compact header Menu toggle stays intact under Long copy at 390px) + Settle & Carry Across + Round Wipe Curtain & Single-Section Revert', { timeout: 90000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-boost-browser-'));
    const siteDir = path.join(dir, 'public');
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(siteDir, { recursive: true });
    mkdirSync(path.dirname(storePath), { recursive: true });

    const homeHtmlV1 = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    :root { --color-page: #f8f6f2; --color-surface: #ffffff; --color-text: #18181b; --color-action: #1d4ed8; --color-on-action: #ffffff; --radius-card: 12px; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Georgia, serif; background: var(--color-page); color: var(--color-text); }
    header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; background: #fff; border-bottom: 1px solid #e4e4e7; }
    header .brand-link { font-weight: 700; text-decoration: none; color: #18181b; white-space: nowrap; }
    header .menu-btn { padding: 6px 10px; border: 1px solid #d4d4d8; background: #fff; border-radius: 6px; font: 600 13px/1 system-ui, sans-serif; }
    header .cta-btn { padding: 6px 10px; background: #1d4ed8; color: #fff; border: 0; border-radius: 6px; font: 600 13px/1 system-ui, sans-serif; }
    header nav ul { display: none; list-style: none; margin: 0; padding: 0; gap: 12px; }
    @media (min-width: 768px) { header .menu-btn { display: none; } header nav ul { display: flex; } }
    main > section { padding: 64px 24px; border-bottom: 1px solid #e4e4e7; }
    #hero { background: #ebe2d3; color: #1c1917; border: 1px solid #d6cbb8; border-radius: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
    #hero h1 { font-size: 48px; line-height: 1.1; margin: 0 0 12px; }
    #hero p { font-family: system-ui, sans-serif; font-size: 16px; line-height: 1.5; margin: 0; }
    #work { background: #ffffff; }
    #work h2 { font-size: 32px; margin: 0 0 12px; }
  </style>
</head>
<body>
  <header>
    <a class="brand-link" href="/">North Timber</a>
    <button type="button" class="menu-btn">Menu</button>
    <button type="button" class="cta-btn">Book a call</button>
    <nav aria-label="Primary"><ul><li><a href="/">Home</a></li><li><a href="/about">About</a></li></ul></nav>
  </header>
  <main>
    <section id="hero" data-ground="kraft" aria-label="Hero">
      <div>
        <h1 id="hero-h1">Quiet Workshop Tools</h1>
        <p id="hero-lead">Handcrafted joinery and architectural benches.</p>
      </div>
      <div>
        <img alt="Timber bench" width="400" height="300" style="width:240px;height:180px;object-fit:cover;border-radius:8px;" src="data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300'%3E%3Crect width='400' height='300' fill='%238c6d46'/%3E%3C/svg%3E">
      </div>
    </section>
    <section id="work" aria-label="Selected Work">
      <h2 id="work-h2">Selected Work</h2>
      <p>Recent commissions across residential and studio spaces.</p>
    </section>
  </main>
</body>
</html>`;

    const aboutHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body><main><section id="story" aria-label="Studio Story"><h1>Our Workshop</h1><p>Founded in 2018.</p></section></main></body></html>`;
    writeFileSync(path.join(siteDir, 'index.html'), homeHtmlV1);
    mkdirSync(path.join(siteDir, 'about'), { recursive: true });
    writeFileSync(path.join(siteDir, 'about', 'index.html'), aboutHtml);

    const server = createReviewServer({ dir: siteDir, projectRoot: dir, port: 0, store: storePath, noCapture: true, reviewMode: 'harden', routes: ['/', '/about'] });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
      page.on('response', (res) => { if (res.status() >= 400 && !res.url().includes('favicon')) badResponses.push(`${res.status()} ${res.url()}`); });

      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(
        document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('hero-h1')
        && document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('hero-h1')
      ));

      // --- NIT 1B: Compact mobile header Menu toggle stays intact under Long copy at 390px ---
      await page.click('#inspect-btn');
      await page.click('button[data-stress="long-copy"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-phone')?.contentDocument?.documentElement?.getAttribute('data-br-stress') === 'long-copy');
      const phoneHeaderMetrics = await page.evaluate(() => {
        const doc = document.getElementById('dual-frame-phone').contentDocument;
        const brand = doc.querySelector('header .brand-link');
        const menuBtn = doc.querySelector('header .menu-btn');
        const ctaBtn = doc.querySelector('header .cta-btn');
        return {
          brandText: brand?.textContent?.trim(),
          brandWidth: Math.round(brand?.getBoundingClientRect().width || 0),
          menuText: menuBtn?.textContent?.trim(),
          ctaText: ctaBtn?.textContent?.trim(),
        };
      });
      assert.equal(phoneHeaderMetrics.menuText, 'Menu', 'Compact mobile header Menu toggle must stay intact under Long copy');
      assert.equal(phoneHeaderMetrics.brandText, 'North Timber', 'Brand wordmark must stay intact');
      assert.ok(phoneHeaderMetrics.brandWidth >= 80, `Brand wordmark must not be crushed at 390px, got ${phoneHeaderMetrics.brandWidth}px`);
      assert.notEqual(phoneHeaderMetrics.ctaText, 'Book a call', 'Regular CTA buttons should still expand under Long copy');
      await page.click('button[data-stress="real"]');
      await page.click('#inspect-btn');

      // --- NIT 1A: Reopen (or Tune draft) suppresses "Round complete" while other notes stay resolved ---
      const addViaApi = async (selector, text) => {
        await page.evaluate(async ({ sel, txt }) => {
          await fetch('/__review/comments', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ page: '/', selector: sel, sectionSelector: sel, sectionLabel: sel === '#hero' ? 'Hero' : 'Selected Work', text: txt }),
          });
        }, { sel: selector, txt: text });
      };
      await addViaApi('#hero', 'Tighten hero headline rhythm');
      await addViaApi('#work', 'Balance selected work spacing');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card').length === 2);

      // Send Round 1 -> captures Round 1 snapshot checkpoint!
      await page.click('#send-submit');
      await page.waitForSelector('#send-status[data-state="waiting"]:not([hidden])');
      await page.waitForSelector('#rounds-btn:not([hidden])');
      assert.equal(await page.locator('#rounds-count').innerText(), '1');

      const [c1, c2] = readStore(storePath).comments.map((c) => c.id);
      execFileSync(process.execPath, [SCRIPT, 'resolve', c1, '--note', 'Tightened hero rhythm', '--store', storePath], { encoding: 'utf8' });
      execFileSync(process.execPath, [SCRIPT, 'resolve', c2, '--note', 'Balanced work spacing', '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#send-status[data-state="done"]:not([hidden])');
      assert.equal(await page.locator('#send-status-text').innerText(), 'Round complete · 2 resolved');
      assert.equal(await page.locator('#round-status').isVisible(), true);

      // Reopen 1 of the 2 resolved notes while 1 remains resolved -> "Round complete" MUST hide immediately!
      await page.locator('#resolved-round-list button:has-text("Reopen")').first().click();
      await page.waitForSelector('#notes-list .note-card[data-lifecycle="draft"]');
      assert.equal(await page.locator('#send-manifest').isVisible(), true);
      assert.equal(await page.locator('#send-status').isHidden(), true, 'Round complete banner must stay hidden when unsent draft/reopen exists');
      assert.equal(await page.locator('#round-status').isHidden(), true, 'Top-bar Round complete pill must stay hidden when unsent draft/reopen exists');

      // Re-resolve reopened note -> Round complete returns; tweak Tune slider -> Round complete hides again!
      const reopenedId = readStore(storePath).comments.find((c) => c.status === 'open').id;
      execFileSync(process.execPath, [SCRIPT, 'resolve', reopenedId, '--note', 'Re-checked spacing', '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#send-status[data-state="done"]:not([hidden])');
      await page.click('#tune-toggle');
      await page.locator('#mood-radius').evaluate((el) => {
        el.value = '20';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForFunction(() => document.getElementById('send-status')?.hidden === true);
      await page.click('#mood-reset');
      await page.click('#tune-close');
      await page.waitForSelector('#send-status[data-state="done"]:not([hidden])');

      // --- FEATURE #2: First-Class "Settle & Carry Across" Workflow ---
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item[data-selector="#hero"] button[data-settle-selector="#hero"]');
      await page.click('.order-item[data-selector="#hero"] button[data-settle-selector="#hero"]');
      await page.waitForSelector('#settled-dna-section:not([hidden]) .dna-card[data-active="true"]');

      const dnaText = await page.locator('#settled-dna-list .dna-card').first().innerText();
      assert.match(dnaText, /Hero/);
      assert.match(dnaText, /kraft/i);
      assert.match(dnaText, /#ebe2d3/i);
      assert.match(dnaText, /48px/);
      assert.match(dnaText, /3\.0×/);
      assert.match(dnaText, /r 12px/);
      assert.match(dnaText, /4:3/);
      assert.equal(await page.locator('.order-item[data-selector="#hero"] button[data-settle-selector="#hero"]').innerText(), 'Settled ✓');
      assert.equal(await page.locator('.order-item[data-selector="#hero"] button[data-carry-selector]').count(), 0, 'Settled source section should not show Carry onto itself');
      assert.equal(await page.locator('.order-item[data-selector="#work"] button[data-carry-selector="#work"]').innerText(), 'Carry from Hero');

      // Zero horizontal overflow in Layers rail at both 1440px (320px rail) and 900px (280px rail)
      const layersOvf1440 = await page.locator('#pane-layers .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(layersOvf1440, 0, `Expected 0px rail overflow in Layers at 1440px, got ${layersOvf1440}px`);
      await page.setViewportSize({ width: 900, height: 800 });
      const layersOvf900 = await page.locator('#pane-layers .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(layersOvf900, 0, `Expected 0px rail overflow in Layers at 900px, got ${layersOvf900}px`);
      await page.setViewportSize({ width: 1440, height: 900 });

      // 1-click Carry treatment onto sibling section #work
      await page.click('.order-item[data-selector="#work"] button[data-carry-selector="#work"]');
      await page.click('#tab-notes');
      await page.waitForSelector('#notes-list .note-card[data-kind="carry"]');
      assert.equal(await page.locator('#notes-list .note-card[data-kind="carry"] .note-kind').innerText(), 'carry');
      const carryNote = readStore(storePath).comments.find((c) => c.kind === 'carry');
      assert.equal(carryNote?.carrySpec?.fromSelector, '#hero');
      assert.equal(carryNote?.carrySpec?.targetSelector, '#work');
      assert.equal(carryNote?.carrySpec?.divergeLayout, true);
      assert.equal(carryNote?.carrySpec?.dna?.ground?.attr, 'kraft');

      // 1-click Carry treatment across routes in Site view (/about card)
      await page.click('#view-site-btn');
      await page.waitForSelector('.site-card[data-route="/about"] .site-card__carry');
      assert.equal(await page.locator('.site-card[data-route="/"] .site-card__carry').count(), 0);
      await page.click('.site-card[data-route="/about"] .site-card__carry');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card[data-kind="carry"]').length === 2);
      const crossRouteCarry = readStore(storePath).comments.filter((c) => c.kind === 'carry').find((c) => c.page === '/about');
      assert.ok(crossRouteCarry, 'Cross-route Carry from Site view must queue a carry note for /about');
      assert.equal(crossRouteCarry.carrySpec?.targetRoute, '/about');
      await page.click('#view-page-btn');

      // --- FEATURE #3: Round-by-Round Visual Time Machine (Split Curtain + One-Click Section Revert) ---
      // Agent updates index.html after Round 1 (simulating a Round 2 edit that changed Hero ground and headline)
      writeFileSync(
        path.join(siteDir, 'index.html'),
        homeHtmlV1
          .replace('#ebe2d3', '#1e293b')
          .replace('#1c1917', '#f8fafc')
          .replace('Quiet Workshop Tools', 'Updated Round 2 Headline'),
      );

      // Keep a Remix variant -> creates Round 2 checkpoint automatically
      publishVariant({
        storeDir: path.dirname(storePath),
        id: 'r-tm',
        key: 'a',
        label: 'Work A',
        route: '/',
        sectionSelector: '#work',
        sectionLabel: 'Selected Work',
        mode: 'replace',
        html: '<section class="rmx-work-a"><h2>Work Variant A</h2></section>',
        css: '',
      });
      await page.click('#tab-remix');
      await page.waitForSelector('#variant-bar:not([hidden])');
      await page.click('#variant-pills button:has-text("Work A")');
      await page.click('#variant-keep');
      await page.waitForFunction(() => document.getElementById('rounds-count')?.textContent === '2');

      // Top bar stays <= 48px at 1024px even with Rounds badge visible
      await page.setViewportSize({ width: 1024, height: 860 });
      const barH1024 = await page.locator('header.bar').evaluate((el) => Math.round(el.getBoundingClientRect().height));
      assert.ok(barH1024 <= 48, `Top bar with Rounds pill must stay <= 48px at 1024px, got ${barH1024}px`);
      await page.setViewportSize({ width: 1440, height: 900 });

      // Open Round Time Machine wipe curtain and select Round 1 vs Current
      await page.click('#rounds-btn');
      await page.waitForSelector('#round-stage:not([hidden])');
      await page.selectOption('#round-select', 'round-1');
      await waitForRoundSnapshotFrames(page, 'round-1', 'hero-h1');

      const curtainCheck = await page.evaluate(() => {
        const beforeDoc = document.getElementById('round-frame-before').contentDocument;
        const afterDoc = document.getElementById('round-frame-after').contentDocument;
        const beforeHero = beforeDoc.getElementById('hero');
        const afterHero = afterDoc.getElementById('hero');
        const afterToolbar = afterDoc.querySelector('baseline-review-overlay')?.shadowRoot?.querySelector('.toolbar');
        return {
          beforeHeading: beforeDoc.getElementById('hero-h1')?.textContent?.trim(),
          afterHeading: afterDoc.getElementById('hero-h1')?.textContent?.trim(),
          beforeBg: beforeDoc.defaultView.getComputedStyle(beforeHero).backgroundColor,
          afterBg: afterDoc.defaultView.getComputedStyle(afterHero).backgroundColor,
          beforeHasOverlay: Boolean(beforeDoc.querySelector('baseline-review-overlay')),
          afterToolbarHidden: !afterToolbar || afterToolbar.hidden === true,
          badgeBefore: document.getElementById('round-badge-before')?.textContent?.trim(),
        };
      });
      assert.equal(curtainCheck.badgeBefore, 'Round 1');
      assert.equal(curtainCheck.beforeHeading, 'Quiet Workshop Tools', 'Round 1 frozen snapshot must preserve Round 1 DOM');
      assert.equal(curtainCheck.afterHeading, 'Updated Round 2 Headline', 'Current side must render live updated DOM');
      assert.notEqual(curtainCheck.beforeBg, curtainCheck.afterBg, 'Round 1 snapshot must preserve original CSS styles independently of live CSS edits');
      assert.equal(curtainCheck.beforeHasOverlay, false, 'Frozen Round snapshot must strip overlay markup');
      assert.equal(curtainCheck.afterToolbarHidden, true, 'Current curtain iframe must suppress standalone overlay toolbar');

      // Wipe divider keyboard + dblclick controls work smoothly
      await page.locator('#round-divider').focus();
      await page.keyboard.press('Shift+ArrowRight');
      assert.equal(await page.locator('#round-divider').getAttribute('aria-valuenow'), '60');
      await page.keyboard.press('Home');
      assert.equal(await page.locator('#round-divider').getAttribute('aria-valuenow'), '0');
      await page.locator('#round-divider').dblclick();
      assert.equal(await page.locator('#round-divider').getAttribute('aria-valuenow'), '50');

      // Resolved notes between Round 1 and Current appear in tray with agent reply
      const diffTrayText = await page.locator('#round-diff-notes').innerText();
      assert.match(diffTrayText, /Tighten hero headline rhythm/);
      assert.match(diffTrayText, /Tightened hero rhythm/);

      // One-click single-section Revert from the Time Machine tray queues kind: 'revert' note
      await page.click('#round-revert-sections button[data-round-revert-selector="#hero"]');
      await page.click('#tab-notes');
      await page.waitForSelector('#notes-list .note-card[data-kind="revert"]');
      assert.equal(await page.locator('#notes-list .note-card[data-kind="revert"] .note-kind').innerText(), 'revert');
      const revertNote = readStore(storePath).comments.find((c) => c.kind === 'revert');
      assert.equal(revertNote?.revertSpec?.roundId, 'round-1');
      assert.equal(revertNote?.revertSpec?.sectionSelector, '#hero');
      assert.equal(revertNote?.revertSpec?.snapshotFile, 'review-rounds/round-1.html');

      // Escape exits wipe curtain cleanly back to canvas
      await page.keyboard.press('Escape');
      await page.waitForSelector('#round-stage', { state: 'hidden' });

      // Unpinning settled DNA card removes it cleanly
      await page.click('#tab-layers');
      await page.click('.dna-card__unpin');
      await page.waitForSelector('#settled-dna-section', { state: 'hidden' });
      assert.equal(readStore(storePath).settledSections.length, 0);

      assert.deepEqual(badResponses, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Settle & Carry + Round Time Machine edge cases — real noCapture:false below-fold crop, @import CSS freeze, ?view=site Send, cross-route diff isolation, Site Carry iframe survival, multi-route DNA switch, pointer drag + Esc + scroll sync, and BEM/short-copy menu toggle guard', { timeout: 90000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-boost-edge-'));
    const siteDir = path.join(dir, 'public');
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(siteDir, { recursive: true });
    mkdirSync(path.dirname(storePath), { recursive: true });

    writeFileSync(path.join(siteDir, 'tokens.css'), ':root { --hero-bg: #cc2222; --pricing-bg: #1144bb; }');
    writeFileSync(
      path.join(siteDir, 'styles.css'),
      [
        '@import "./tokens.css";',
        'body { margin: 0; font-family: system-ui, sans-serif; }',
        'header { display: flex; align-items: center; gap: 8px; padding: 10px 16px; background: #fff; }',
        '#hero { background: var(--hero-bg); color: #fff; height: 950px; padding: 48px; }',
        '#pricing { background: var(--pricing-bg); color: #fff; height: 700px; padding: 48px; }',
      ].join('\n'),
    );
    writeFileSync(
      path.join(siteDir, 'index.html'),
      `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>header a.brand { font-weight: 700; text-decoration: none; color: #111; }</style>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <header>
    <a class="brand" href="/">Nord</a>
    <button type="button" class="site-header__nav-btn">Open</button>
    <button type="button" aria-expanded="false">Open navigation menu</button>
    <a href="#mobile-nav">Nav</a>
  </header>
  <main>
    <section id="hero" aria-label="Hero"><h1>Hero Top</h1><p>Red hero band.</p></section>
    <section id="pricing" aria-label="Pricing"><h2>Pricing Below Fold</h2><p>Blue pricing band.</p></section>
  </main>
</body>
</html>`,
    );
    mkdirSync(path.join(siteDir, 'about'), { recursive: true });
    writeFileSync(
      path.join(siteDir, 'about', 'index.html'),
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><style>body{margin:0;font-family:system-ui}#story{background:#225533;color:#fff;padding:64px;height:600px}</style></head><body><main><section id="story" aria-label="Story"><h1>Studio Story</h1><p>Founded in 2018.</p></section></main></body></html>',
    );

    const server = createReviewServer({ dir: siteDir, projectRoot: dir, port: 0, store: storePath, noCapture: false, reviewMode: 'harden', routes: ['/', '/about'] });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
      page.on('response', (res) => { if (res.status() >= 400 && !res.url().includes('favicon')) badResponses.push(`${res.status()} ${res.url()}`); });

      // 1. Send from ?view=site (when #review-frame is about:blank) must NOT save an empty blank page
      await page.goto(`${base}/__review/shell?view=site`, { waitUntil: 'networkidle' });
      await page.click('#send-submit');
      await page.waitForFunction(() => document.getElementById('rounds-count')?.textContent === '1');
      const r1File = path.join(dir, 'audit', 'review-rounds', 'round-1.html');
      const r1Text = readFileSync(r1File, 'utf8');
      assert.match(r1Text, /Hero Top/, 'Send from ?view=site must fall back to real route HTML instead of empty about:blank');

      // 2. Real noCapture:false Playwright crop on a BELOW-THE-FOLD settled section (#pricing) captures #pricing (blue), NOT #hero (red)
      await page.goto(`${base}/__review/shell?path=%2F`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(document.getElementById('review-frame')?.contentDocument?.getElementById('pricing')));
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item[data-selector="#pricing"] button[data-settle-selector="#pricing"]');
      await page.click('.order-item[data-selector="#pricing"] button[data-settle-selector="#pricing"]');
      await page.waitForFunction(() => {
        const img = document.querySelector('.dna-card__thumb');
        return Boolean(img && img.complete && img.naturalWidth > 0);
      }, { timeout: 25000 });
      const cropInfo = await page.evaluate(() => {
        const img = document.querySelector('.dna-card__thumb');
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const px = ctx.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
        return { rgba: Array.from(px), src: img.src };
      });
      assert.ok(cropInfo.rgba[2] > 140 && cropInfo.rgba[0] < 60, `Expected blue #pricing crop, got rgba(${cropInfo.rgba.join(',')})`);
      assert.match(cropInfo.src, /\?v=/, 'DNA thumbnail URL must include cache-buster query for re-captures');

      // 3. Cross-route resolved note isolation + @import external CSS freezing + CSP https: allowance
      await page.evaluate(async () => {
        await fetch('/__review/comments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ page: '/', selector: '#hero', sectionSelector: '#hero', sectionLabel: 'Hero', text: 'Home hero note' }) });
        await fetch('/__review/comments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ page: '/about', selector: '#story', sectionSelector: '#story', sectionLabel: 'Story', text: 'About story note' }) });
      });
      await page.click('#tab-notes');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card').length === 2);
      await page.click('#send-submit');
      await page.waitForFunction(() => document.getElementById('rounds-count')?.textContent === '2');

      // Edit imported tokens.css AFTER Round 2 snapshot!
      writeFileSync(path.join(siteDir, 'tokens.css'), ':root { --hero-bg: #118833; --pricing-bg: #118833; }');

      // Resolve both / and /about notes
      for (const c of readStore(storePath).comments) {
        execFileSync(process.execPath, [SCRIPT, 'resolve', c.id, '--note', 'Fixed', '--store', storePath], { encoding: 'utf8' });
      }

      // Verify CSP allows https: styles/fonts/images while blocking scripts
      const roundResp = await fetch(`${base}/__review/rounds/round-2/page`);
      const csp = roundResp.headers.get('content-security-policy') || '';
      assert.match(csp, /script-src 'none'/);
      assert.match(csp, /style-src[^;]*https:/);
      assert.match(csp, /font-src[^;]*https:/);
      assert.match(csp, /img-src[^;]*https:/);

      // Open Rounds curtain on Round 2 (/)
      await page.click('#rounds-btn');
      await page.waitForSelector('#round-stage:not([hidden])');
      await page.selectOption('#round-select', 'round-2');
      await waitForRoundSnapshotFrames(page, 'round-2', 'hero');
      const importFreeze = await page.evaluate(() => {
        const b = document.getElementById('round-frame-before').contentDocument;
        const a = document.getElementById('round-frame-after').contentDocument;
        return {
          beforeBg: b.defaultView.getComputedStyle(b.getElementById('hero')).backgroundColor,
          afterBg: a.defaultView.getComputedStyle(a.getElementById('hero')).backgroundColor,
          diffTexts: Array.from(document.querySelectorAll('#round-diff-notes .round-diff-item')).map((el) => el.innerText),
        };
      });
      assert.equal(importFreeze.beforeBg, 'rgb(204, 34, 34)', 'Round 2 must recursively freeze @import tokens.css (red)');
      assert.equal(importFreeze.afterBg, 'rgb(17, 136, 51)', 'Current side must reflect updated tokens.css (green)');
      assert.equal(importFreeze.diffTexts.length, 1, 'Cross-route /about resolved note must not leak into / Round 2 diff tray');
      assert.match(importFreeze.diffTexts[0], /Home hero note/);

      // 4. Pointer-dragging #round-divider + mid-drag Escape cancel + committed drag + scroll sync
      const divBox = await page.locator('#round-divider').boundingBox();
      const curBox = await page.locator('#round-curtain').boundingBox();
      await page.mouse.move(divBox.x + divBox.width / 2, divBox.y + divBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(curBox.x + curBox.width * 0.78, divBox.y + divBox.height / 2, { steps: 4 });
      assert.ok(Number(await page.locator('#round-divider').getAttribute('aria-valuenow')) >= 70);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#round-divider').getAttribute('aria-valuenow'), '50', 'Escape mid-drag must restore starting split');
      assert.equal(await page.locator('#round-stage').isVisible(), true, 'Escape mid-drag must NOT exit Round curtain');
      await page.mouse.up();

      const divBox2 = await page.locator('#round-divider').boundingBox();
      await page.mouse.move(divBox2.x + divBox2.width / 2, divBox2.y + divBox2.height / 2);
      await page.mouse.down();
      await page.mouse.move(curBox.x + curBox.width * 0.25, divBox2.y + divBox2.height / 2, { steps: 4 });
      await page.mouse.up();
      assert.ok(Number(await page.locator('#round-divider').getAttribute('aria-valuenow')) <= 30);

      await page.evaluate(() => { document.getElementById('round-frame-after').contentWindow.scrollTo(0, 620); });
      await page.waitForFunction(() => Math.abs((document.getElementById('round-frame-before')?.contentWindow?.scrollY || 0) - 620) <= 5);
      await page.click('#round-exit-btn');

      // 5. Multi-route settled DNA switching + Site view live iframe survival on Carry
      await page.click('#route-label');
      await page.click('#route-list button:has-text("/about")');
      await page.waitForFunction(() => Boolean(document.getElementById('review-frame')?.contentDocument?.getElementById('story')));
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item[data-selector="#story"] button[data-settle-selector="#story"]');
      await page.click('.order-item[data-selector="#story"] button[data-settle-selector="#story"]');
      await page.waitForFunction(() => document.querySelectorAll('#settled-dna-list .dna-card').length === 2);

      // Switch to Site view: active settled is Story (/about), so / card has Carry from Story, /about card has none
      await page.click('#view-site-btn');
      await page.waitForSelector('.site-card[data-route="/"] iframe');
      await page.waitForSelector('.site-card[data-route="/"] .site-card__carry');
      assert.equal(await page.locator('.site-card[data-route="/about"] .site-card__carry').count(), 0);
      assert.match(await page.locator('.site-card[data-route="/"] .site-card__carry').innerText(), /Carry from Story/);

      // Mark live iframe with sentinel; switch active DNA card to Pricing (/) and click Carry on /about -> iframe MUST survive!
      await page.evaluate(() => { document.querySelector('.site-card[data-route="/about"] iframe').dataset.sentinel = 'alive'; });
      await page.locator('#settled-dna-list .dna-card', { hasText: 'Pricing' }).click();
      await page.waitForSelector('.site-card[data-route="/about"] .site-card__carry');
      assert.equal(await page.locator('.site-card[data-route="/"] .site-card__carry').count(), 0);
      await page.click('.site-card[data-route="/about"] .site-card__carry');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card[data-kind="carry"]').length === 1);
      const sentinel = await page.evaluate(() => document.querySelector('.site-card[data-route="/about"] iframe')?.dataset?.sentinel);
      assert.equal(sentinel, 'alive', 'Site view live iframes must NOT be destroyed/reloaded on Carry or DNA switch');

      // 6. BEM header menu toggle (site-header__nav-btn) & anchor #mobile-nav intact under Long copy, and aria-expanded intact under Short copy
      await page.click('#view-page-btn');
      await page.click('#route-label');
      await page.click('#route-list button:has-text("/")');
      await page.waitForFunction(() => Boolean(document.getElementById('review-frame')?.contentDocument?.querySelector('.site-header__nav-btn')));
      await page.click('#inspect-btn');
      await page.click('button[data-stress="long-copy"]');
      await page.waitForFunction(() => document.getElementById('review-frame')?.contentDocument?.documentElement?.getAttribute('data-br-stress') === 'long-copy');
      const longStress = await page.evaluate(() => {
        const d = document.getElementById('review-frame').contentDocument;
        return {
          bemBtn: d.querySelector('.site-header__nav-btn')?.textContent?.trim(),
          anchorToggle: d.querySelector('a[href="#mobile-nav"]')?.textContent?.trim(),
        };
      });
      assert.equal(longStress.bemBtn, 'Open', 'BEM site-header__nav-btn must stay intact under Long copy');
      assert.equal(longStress.anchorToggle, 'Nav', 'Hash anchor #mobile-nav menu toggle must stay intact under Long copy');

      await page.click('button[data-stress="short-copy"]');
      await page.waitForFunction(() => document.getElementById('review-frame')?.contentDocument?.documentElement?.getAttribute('data-br-stress') === 'short-copy');
      const shortToggle = await page.evaluate(() => document.getElementById('review-frame').contentDocument.querySelector('[aria-expanded]')?.textContent?.trim());
      assert.equal(shortToggle, 'Open navigation menu', 'Compact aria-expanded menu toggle must stay intact under Short copy');
      await page.click('button[data-stress="real"]');
      await page.click('#inspect-btn');

      // Unpinning st-1 removes its captured PNG file from disk too
      const capBefore = readStore(storePath).settledSections.find((s) => s.selector === '#pricing')?.capture;
      assert.ok(capBefore && existsSync(path.join(dir, 'audit', capBefore)));
      await page.locator('#settled-dna-list .dna-card', { hasText: 'Pricing' }).locator('.dna-card__unpin').click();
      await page.waitForFunction(() => document.querySelectorAll('#settled-dna-list .dna-card').length === 1);
      assert.equal(existsSync(path.join(dir, 'audit', capBefore)), false, 'Unpinning settled section should clean up its capture PNG');

      assert.deepEqual(badResponses, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

}

test('R4 shell integration: normalizeImportedFindings handles P0 payloads and shell/overlay emit Spine, Shader Tune, Pin route note, and Blind warning hooks', () => {
  const qualityFindings = normalizeImportedFindings({
    issues: [{ severity: 'error', rule: 'blank-screen', route: '/', message: 'Hero opacity 0' }],
    advisories: [{ severity: 'warn', rule: 'unverified-claim', route: '/about', message: 'Check 99% stat' }],
  }, 'check:quality').findings;
  assert.equal(qualityFindings.length, 2);
  assert.equal(qualityFindings[0].rule, 'blank-screen');
  assert.equal(qualityFindings[0].route, '/');
  assert.equal(qualityFindings[1].rule, 'unverified-claim');
  assert.equal(qualityFindings[1].route, '/about');

  const uiFindings = normalizeImportedFindings({
    entries: [{ severity: 'error', kind: 'text-clipped', where: ['390 /pricing'], sig: '#plan', detail: 'Clipped CTA' }],
  }, 'audit:ui').findings;
  assert.equal(uiFindings.length, 1);
  assert.equal(uiFindings[0].viewport, 390);
  assert.equal(uiFindings[0].route, '/pricing');
  assert.equal(uiFindings[0].selector, '#plan');

  const motionFindings = normalizeImportedFindings({
    glitches: [{ severity: 'error', kind: 'blank-screen', route: '/work', width: 1440, detail: 'Pinned stage hole' }],
  }, 'audit:motion').findings;
  assert.equal(motionFindings.length, 1);
  assert.equal(motionFindings[0].viewport, 1440);
  assert.equal(motionFindings[0].route, '/work');
  assert.match(motionFindings[0].message, /Pinned stage hole/);

  const shellHtml = renderReviewShell({ path: '/', width: 1440 });
  const overlaySrc = loadOverlayBundle();

  // Diagnostics & Site integration
  assert.match(shellHtml, /Pin route note/);
  assert.match(shellHtml, /pin-route/);
  assert.match(shellHtml, /normDiagRoute/);
  // Harness Heading & Claim Spine
  assert.match(shellHtml, /Heading & Claim Spine/);
  assert.match(shellHtml, /harness-outline-card/);
  assert.match(shellHtml, /action: 'read-outline'/);
  assert.match(shellHtml, /baseline-review:outline/);
  assert.match(overlaySrc, /_postOutline\(\)/);
  assert.match(overlaySrc, /baseline-review:outline/);
  // Remix quality warning badge & neutral Blind title
  assert.match(shellHtml, /remix-compare-warn/);
  assert.match(shellHtml, /warning\(s\)/);
  // Shader Tune + preset switcher + scrubber time sync + pathSpec
  assert.match(shellHtml, /tune-shader-preset/);
  assert.match(shellHtml, /set-shader-preset/);
  assert.match(shellHtml, /pathSpec:/);
  assert.match(shellHtml, /action: 'scroll-ratio', ratio, time/);
  assert.match(overlaySrc, /SHADER_TUNER_SPECS/);
  assert.match(overlaySrc, /discoverShaderSurfaces/);
  assert.match(overlaySrc, /baseline:shader-redraw/);
  assert.match(overlaySrc, /baseline:tune/);

  // Regression: makePill returns created button so warning badges append, and loadImportedDiagnostics refreshes Harness context
  assert.match(shellHtml, /variantPills\.appendChild\(b\);\s*return b;/);
  assert.match(shellHtml, /loadImportedDiagnostics[\s\S]*?renderHarnessContext\(reviewContext\)/);

  // Regression: normalizeImportedFindings skips empty {} objects without emitting phantom findings
  assert.deepEqual(normalizeImportedFindings([{}, null], 'audit:ui').findings, []);
  assert.deepEqual(normalizeImportedFindings({
    findings: [{}],
    issues: [{}],
    advisories: [{}],
    entries: [{}, { sig: 'viewport' }],
    glitches: [{}],
  }, 'check:quality').findings, []);
});
