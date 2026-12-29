import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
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
import { fileURLToPath } from 'node:url';
import { listenLoopback } from '../scripts/loopback-port.mjs';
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
  sanitizeDna,
  sanitizeFocalSpec,
  sanitizeCompassSpec,
  computeMotionFilmstripStops,
  sanitizeMotionSpec,
  COMPASS_NUDGES,
  dealVariantGrammars,
  formatDnaLine,
  sanitizeRoundHtml,
  applyTokenToCssFile,
  applyCopyFromComment,
  applyFocalFromComment,
  WAIT_HEARTBEAT_FILE,
  waitHeartbeatPathFor,
  readWaitHeartbeat,
  writeWaitHeartbeat,
  clearWaitHeartbeat,
  isProcessAlive,
  TOKEN_SCOPES,
  loadOverlayBundle,
  createReviewServer,
} from '../scripts/design-review.mjs';
import { checkVariantQuality, publishVariant } from '../scripts/lib/review-variants.mjs';
import { SCRIPT, settleLayoutFrames, stopChildProcess, waitForWaitListening } from './lib/design-review-helpers.mjs';

test('scoped realtime Generate now wakes wait without flushing draft comments; Queue with review stays unsent until Send', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-scoped-wait-'));
  const storePath = path.join(dir, 'review-comments.json');
  const htmlDir = path.join(dir, 'public');
  mkdirSync(htmlDir, { recursive: true });
  writeFileSync(path.join(htmlDir, 'index.html'), '<!doctype html><html><body><section id="hero"><h1>Hero</h1></section></body></html>');

  const shellHtml = renderReviewShell({ path: '/', width: 1440 });
  assert.match(shellHtml, /id="insert-queue"[^>]*>Queue with review</);
  assert.match(shellHtml, /id="insert-submit"[^>]*>Generate now</);
  assert.match(shellHtml, /id="remix-queue"[^>]*>Queue with review</);
  assert.match(shellHtml, /id="remix-submit"[^>]*>Generate now</);
  assert.match(shellHtml, /<button[^>]*id="remix-pending"/);

  const server = createReviewServer({ dir: htmlDir, port: 0, store: storePath });
  const { spawn } = await import('node:child_process');
  const spawnedChildren = [];
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    // 1. Save an ordinary draft comment first (unsent)
    const draftRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: '/', selector: 'h1', text: 'Draft note stays unsent' }),
    });
    assert.equal(draftRes.status, 201);
    const { comment: draftComment } = await draftRes.json();
    assert.equal(draftComment.sentAt, undefined);

    // 2. Spawn `design:review wait --json` and verify Queue with review (sendNow: false) does NOT wake wait
    let waiterExited = false;
    let waiterOut = '';
    const waiter = spawn(process.execPath, [SCRIPT, 'wait', '--json', '--store', storePath, '--timeout', '8'], { stdio: ['ignore', 'pipe', 'pipe'] });
    spawnedChildren.push(waiter);
    waiter.stdout.on('data', (chunk) => { waiterOut += chunk; });
    waiter.on('exit', () => { waiterExited = true; });

    await waitForWaitListening(storePath);
    const queuedRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'insert',
        sendNow: false,
        page: '/',
        selector: '#hero',
        label: 'New Pricing section',
        insertSpec: { position: 'after', anchorSelector: '#hero', anchorLabel: 'Hero', sectionType: 'Pricing' },
        text: 'Queued pricing section',
      }),
    });
    assert.equal(queuedRes.status, 201);
    const { comment: queuedComment } = await queuedRes.json();
    assert.equal(queuedComment.sentAt, undefined);

    await new Promise((resolve) => setTimeout(resolve, 750));
    assert.equal(waiterExited, false, 'wait must not wake on Queue with review (sendNow: false)');
    assert.equal(readStore(storePath).lastSentAt, null);
    assert.equal(readStore(storePath).lastVariantRequestAt, null);

    // 3. Dispatch Generate now (sendNow: true) -> wakes wait immediately without touching lastSentAt
    const nowRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'insert',
        sendNow: true,
        page: '/',
        selector: '#hero',
        label: 'New FAQ section',
        insertSpec: { position: 'after', anchorSelector: '#hero', anchorLabel: 'Hero', sectionType: 'FAQ' },
        text: 'Immediate FAQ section',
      }),
    });
    assert.equal(nowRes.status, 201);
    const { comment: sentNowComment } = await nowRes.json();
    assert.equal(typeof sentNowComment.sentAt, 'string');

    const exitCode = await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('wait did not wake on Generate now (sendNow: true)')), 4000);
      waiter.on('exit', (code) => { clearTimeout(t); resolve(code); });
    });
    assert.equal(exitCode, 0);
    const wakeJson = JSON.parse(waiterOut);
    assert.equal(wakeJson.reason, 'variant-request');
    assert.deepEqual(wakeJson.ids, [sentNowComment.id]);
    assert.equal(wakeJson.comments.length, 1);
    assert.equal(wakeJson.comments[0].id, sentNowComment.id);

    const afterGenStore = readStore(storePath);
    assert.equal(afterGenStore.lastSentAt, null, 'Generate now must NOT advance lastSentAt or flush draft notes');
    assert.equal(afterGenStore.lastVariantRequestAt, sentNowComment.sentAt);
    assert.equal(afterGenStore.comments.find((c) => c.id === draftComment.id)?.sentAt, undefined);

    // 4. Text-mode wait wakes on remix Generate now and names only the dispatched remix comment
    let textOut = '';
    const textWaiter = spawn(process.execPath, [SCRIPT, 'wait', '--store', storePath, '--timeout', '8'], { stdio: ['ignore', 'pipe', 'pipe'] });
    spawnedChildren.push(textWaiter);
    textWaiter.stdout.on('data', (chunk) => { textOut += chunk; });
    await waitForWaitListening(storePath);

    const remixNowRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'remix',
        sendNow: true,
        page: '/',
        selector: '#hero',
        label: 'Hero',
        sectionSelector: '#hero',
        sectionLabel: 'Hero',
        intentTags: ['Bolder'],
        variantCount: 3,
        text: 'Remix Hero now',
      }),
    });
    assert.equal(remixNowRes.status, 201);
    const { comment: remixComment } = await remixNowRes.json();
    const textExit = await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('wait did not wake on remix Generate now')), 4000);
      textWaiter.on('exit', (code) => { clearTimeout(t); resolve(code); });
    });
    assert.equal(textExit, 0);
    assert.match(textOut, new RegExp(`Scoped realtime variant request \\(${remixComment.id}\\)`));
    assert.match(textOut, /Remix Hero now/);
    assert.doesNotMatch(textOut, /Draft note stays unsent/);

    // 5. Monotonic timestamps: rapid Send -> Queue with review ALWAYS keeps createdAt > lastSentAt,
    // and rapid back-to-back Generate now strictly advances lastVariantRequestAt.
    const rapidSendRes = await fetch(`${base}/__review/send`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(rapidSendRes.status, 200);
    const afterRapidSend = (await rapidSendRes.json()).store;
    const rapidQueueRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'insert',
        sendNow: false,
        page: '/',
        selector: '#hero',
        label: 'New Comparison section',
        insertSpec: { position: 'after', anchorSelector: '#hero', anchorLabel: 'Hero', sectionType: 'Comparison' },
        text: 'Queued right after send',
      }),
    });
    assert.equal(rapidQueueRes.status, 201);
    const { comment: rapidQueued } = await rapidQueueRes.json();
    assert.ok(Date.parse(rapidQueued.createdAt) > Date.parse(afterRapidSend.lastSentAt), 'Queue with review created immediately after Send must have createdAt > lastSentAt');

    const prevVarTs = readStore(storePath).lastVariantRequestAt;
    const rapidGenRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'insert',
        sendNow: true,
        page: '/',
        selector: '#hero',
        label: 'New CTA section',
        insertSpec: { position: 'after', anchorSelector: '#hero', anchorLabel: 'Hero', sectionType: 'Call to action' },
        text: 'Immediate CTA',
      }),
    });
    assert.equal(rapidGenRes.status, 201);
    const { comment: rapidGen } = await rapidGenRes.json();
    assert.ok(Date.parse(rapidGen.sentAt) > Date.parse(prevVarTs), 'Back-to-back Generate now must strictly advance lastVariantRequestAt');

    // 6. If a newly dispatched Generate now is dismissed before wait polls, wait must NOT re-dispatch older pre-wait variant requests.
    let transientWaitExited = false;
    const transientWaiter = spawn(process.execPath, [SCRIPT, 'wait', '--json', '--store', storePath, '--timeout', '3'], { stdio: ['ignore', 'pipe', 'pipe'] });
    spawnedChildren.push(transientWaiter);
    transientWaiter.on('exit', () => { transientWaitExited = true; });
    await waitForWaitListening(storePath);
    const transientRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'insert',
        sendNow: true,
        page: '/',
        selector: '#hero',
        label: 'Transient section',
        insertSpec: { position: 'after', anchorSelector: '#hero', anchorLabel: 'Hero', sectionType: 'FAQ' },
        text: 'Dismissed immediately',
      }),
    });
    const { comment: transientComment } = await transientRes.json();
    await fetch(`${base}/__review/comments/${encodeURIComponent(transientComment.id)}`, {
      method: 'PATCH',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'dismissed' }),
    });
    await new Promise((resolve) => setTimeout(resolve, 750));
    assert.equal(transientWaitExited, false, 'wait must not wake with stale pre-wait variant requests when a transient Generate now was already dismissed');
    await stopChildProcess(transientWaiter);
  } finally {
    await Promise.all(spawnedChildren.map((child) => stopChildProcess(child)));
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Studio Shell v3 polish: insert vs remix Keep decisions, variantDecision formatting, and baseline-review-loop full scripts/lib sync docs', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-polish-unit-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><main><section id="hero"><h1>Hero</h1></section></main></body></html>');

  publishVariant({
    storeDir: dir,
    id: 'c-1',
    key: 'a',
    label: 'Pricing A',
    summary: 'Clean 3-tier pricing',
    route: '/',
    sectionSelector: '#hero',
    sectionLabel: 'Hero',
    mode: 'insert',
    insertPosition: 'after',
    html: '<section class="ins-pricing-a"><h2>Pricing A</h2></section>',
    css: '.ins-pricing-a { padding: 2rem; }',
  });
  publishVariant({
    storeDir: dir,
    id: 'c-1',
    key: 'b',
    label: 'Pricing B',
    summary: 'Compact comparison table',
    route: '/',
    sectionSelector: '#hero',
    sectionLabel: 'Hero',
    mode: 'insert',
    insertPosition: 'after',
    html: '<section class="ins-pricing-b"><h2>Pricing B</h2></section>',
    css: '.ins-pricing-b { padding: 2rem; }',
  });
  publishVariant({
    storeDir: dir,
    id: 'r-2',
    key: 'b',
    label: 'Editorial B',
    summary: 'Asymmetric hero split',
    route: '/',
    sectionSelector: '#hero',
    sectionLabel: 'Hero',
    mode: 'replace',
    html: '<section class="rmx-hero-b"><h1>Hero B</h1></section>',
    css: '.rmx-hero-b { padding: 2rem; }',
  });

  const srv = createReviewServer({ dir, port: 0, store: storePath, noCapture: true });
  try {
    await new Promise((resolve) => srv.on('listening', resolve));
    const base = `http://127.0.0.1:${srv.address().port}`;

    // Keep on mode:'insert' writes kind:'insert', variantDecision.mode:'insert', sentAt, and distinct insert label.
    const insDecRes = await fetch(`${base}/__review/variants/c-1/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ action: 'keep', key: 'b' }),
    });
    assert.equal(insDecRes.status, 200);
    const insDec = await insDecRes.json();
    const insComment = insDec.store.comments.at(-1);
    assert.equal(insComment.kind, 'insert');
    assert.equal(insComment.variantDecision?.action, 'keep');
    assert.equal(insComment.variantDecision?.mode, 'insert');
    assert.equal(insComment.variantDecision?.key, 'b');
    assert.equal(insComment.variantDecision?.insertPosition, 'after');
    assert.ok(insComment.sentAt);
    assert.match(insComment.text, /Keep variant B for inserted section c-1 \(after Hero\)/);
    assert.doesNotMatch(insComment.text, /for remix c-1/);
    const insFormatted = formatText([insComment]);
    assert.match(insFormatted, /decision: keep variant B \(Pricing B\) \[insert after Hero\]/);
    assert.doesNotMatch(insFormatted, /3 variants/);

    // Keep on mode:'replace' preserves kind:'remix' and records variantDecision.mode:'replace'.
    const rmxDecRes = await fetch(`${base}/__review/variants/r-2/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ action: 'keep', key: 'b' }),
    });
    assert.equal(rmxDecRes.status, 200);
    const rmxDec = await rmxDecRes.json();
    const rmxComment = rmxDec.store.comments.at(-1);
    assert.equal(rmxComment.kind, 'remix');
    assert.equal(rmxComment.variantDecision?.action, 'keep');
    assert.equal(rmxComment.variantDecision?.mode, 'replace');
    assert.equal(rmxComment.variantDecision?.key, 'b');
    assert.ok(rmxComment.sentAt);
    const rmxFormatted = formatText([rmxComment]);
    assert.match(rmxFormatted, /decision: keep variant B \(Editorial B\) \[remix\]/);
    assert.doesNotMatch(rmxFormatted, /3 variants/);

    // sanitizeCommentInput preserves valid variantDecision and ignores malformed ones.
    const cleanDecision = sanitizeCommentInput({
      kind: 'insert',
      page: '/',
      selector: '#hero',
      variantDecision: { action: 'keep', remixId: 'c-1', mode: 'insert', key: 'B', insertPosition: 'before', variantLabel: 'Pricing B' },
      text: 'Keep B',
    });
    assert.deepEqual(cleanDecision.variantDecision, {
      action: 'keep',
      remixId: 'c-1',
      mode: 'insert',
      key: 'b',
      variantLabel: 'Pricing B',
      insertPosition: 'before',
    });
    const badDecision = sanitizeCommentInput({
      kind: 'remix',
      page: '/',
      selector: '#hero',
      variantDecision: { action: 'bogus', remixId: '../evil' },
      text: 'Still valid text',
    });
    assert.equal(badDecision.variantDecision, undefined);

    // Discard variant decision must NOT bump lastSentAt (must not flush Draft notes).
    publishVariant({
      storeDir: dir,
      id: 'r-discard',
      key: 'a',
      label: 'Discard A',
      route: '/',
      sectionSelector: '#hero',
      sectionLabel: 'Hero',
      mode: 'replace',
      html: '<section class="rmx-dis-a"><h1>Discard A</h1></section>',
      css: '',
    });
    const sentBeforeDiscard = readStore(storePath).lastSentAt;
    const disRes = await fetch(`${base}/__review/variants/r-discard/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ action: 'discard' }),
    });
    assert.equal(disRes.status, 200);
    const disJson = await disRes.json();
    assert.equal(disJson.store.lastSentAt, sentBeforeDiscard, 'Discard decision must not advance lastSentAt');

    // Reopening a resolved comment via PATCH clears sentAt and records reopenedAt > lastVariantRequestAt.
    execFileSync(process.execPath, [SCRIPT, 'resolve', rmxComment.id, '--store', storePath], { encoding: 'utf8' });
    const afterResolve = readStore(storePath);
    const resolvedItem = afterResolve.comments.find((c) => c.id === rmxComment.id);
    assert.ok(afterResolve.lastVariantRequestAt, 'Keep decisions must stamp lastVariantRequestAt');
    assert.equal(afterResolve.lastSentAt, null, 'Keep decisions must leave global lastSentAt untouched');
    assert.ok(Date.parse(resolvedItem.updatedAt) >= Date.parse(afterResolve.lastVariantRequestAt), 'CLI resolve must keep updatedAt >= lastVariantRequestAt');
    const reopenRes = await fetch(`${base}/__review/comments/${rmxComment.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ status: 'open' }),
    });
    assert.equal(reopenRes.status, 200);
    const reopened = (await reopenRes.json()).comment;
    assert.equal(reopened.status, 'open');
    assert.equal(reopened.sentAt, undefined);
    assert.ok(Date.parse(reopened.reopenedAt) > Date.parse(afterResolve.lastVariantRequestAt));

    // Verify baseline-review-loop sync guidance covers the full scripts/lib/ dependency tree.
    const skillMd = readFileSync(fileURLToPath(new URL('../.agents/skills/baseline-review-loop/SKILL.md', import.meta.url)), 'utf8');
    const phaseAMd = readFileSync(fileURLToPath(new URL('../.agents/skills/baseline-review-loop/references/phase-a-workflow-script.md', import.meta.url)), 'utf8');
    for (const doc of [skillMd, phaseAMd]) {
      assert.match(doc, /scripts\/lib\//);
      assert.match(doc, /review-context\.mjs/);
      assert.match(doc, /scripts\/lib\/shell\//);
      assert.match(doc, /scripts\/lib\/overlay\//);
      assert.match(doc, /review-http\.mjs/);
      assert.match(doc, /review-cli\.mjs/);
      assert.match(doc, /design-system-color\.mjs/);
      assert.match(doc, /design-system-fluid\.mjs/);
    }
  } finally {
    srv.closeAllConnections?.();
    srv.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Settle & Carry Across and Round Time Machine: DNA store CRUD, carry/revert formatting, round snapshots, and XSS sanitization', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-boost-unit-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(
    path.join(dir, 'index.html'),
    '<!doctype html><html><head><style>body{background:#f8f6f2;}</style></head><body><main><section id="hero"><h1>Timber</h1></section></main></body></html>',
  );

  // 1. sanitizeRoundHtml strips active content, rejects oversized HTML, preserves body text, & injects <base>
  const dirtyHtml = '<!doctype html><html><head><meta http-equiv="refresh" content="0;url=https://evil.example"><script>alert(1)</script></head><body onclick="evil()"><iframe src="https://evil.example"></iframe><a href="javascript:alert(2)">Link</a><a href=javascript:alert(3)>Unquoted</a><baseline-review-overlay></baseline-review-overlay><section id="hero"><h1>Clean only=1</h1></section></body></html>';
  const cleanHtml = sanitizeRoundHtml(dirtyHtml, '/work');
  assert.doesNotMatch(cleanHtml, /<script/i);
  assert.doesNotMatch(cleanHtml, /<iframe/i);
  assert.doesNotMatch(cleanHtml, /onclick=/i);
  assert.doesNotMatch(cleanHtml, /javascript:/i);
  assert.doesNotMatch(cleanHtml, /http-equiv="refresh"/i);
  assert.doesNotMatch(cleanHtml, /<baseline-review-overlay/i);
  assert.match(cleanHtml, /<base href="\/work">/i);
  assert.match(cleanHtml, /<h1>Clean only=1<\/h1>/);
  assert.equal(sanitizeRoundHtml('<html><body>' + 'x'.repeat(1_600_000) + '</body></html>', '/'), '', 'Oversized HTML must fail closed instead of slicing mid-tag');

  // 2. DNA + carrySpec + revertSpec sanitization and formatText output
  const dna = sanitizeDna({
    ground: { attr: 'kraft', bg: '#ebe2d3', text: '#1c1917' },
    rhythm: { paddingTop: '72px', paddingBottom: '72px', gap: '24px' },
    typeScale: { displayFamily: 'Newsreader', displaySize: '48px', bodyFamily: 'Inter', bodySize: '16px', ratio: '3.0×' },
    surface: { border: '1px solid #d6cbb8', radius: '12px', shadow: 'none' },
    media: { count: 1, aspect: '4:3', radius: '8px', fit: 'cover', treatment: '1 visual · 4:3 · cover · r 8px' },
    layoutHint: 'split 2-col',
  });
  assert.match(formatDnaLine(dna), /ground=\[kraft\] #ebe2d3/);
  assert.match(formatDnaLine(dna), /rhythm=pad-y 72px, gap 24px/);
  assert.match(formatDnaLine(dna), /type=Newsreader 48px \/ Inter 16px \(3\.0×\)/);
  assert.match(formatDnaLine(dna), /surface=border 1px solid #d6cbb8, radius 12px/);

  const carryClean = sanitizeCommentInput({
    page: '/about',
    selector: '#story',
    carrySpec: {
      fromSettledId: 'st-1',
      fromRoute: '/',
      fromSelector: '#hero',
      fromLabel: 'Hero',
      dna,
      targetRoute: '/about',
      targetSelector: '#story',
      targetLabel: 'Story',
    },
    text: 'Carry Hero physics onto Story while diverging layout',
  });
  assert.equal(carryClean.kind, 'carry');
  assert.equal(carryClean.carrySpec.divergeLayout, true);

  const revertClean = sanitizeCommentInput({
    page: '/',
    selector: '#hero',
    revertSpec: {
      roundId: 'round-1',
      roundNumber: 1,
      roundLabel: 'Round 1',
      snapshotFile: 'review-rounds/round-1.html',
      sectionSelector: '#hero',
      sectionLabel: 'Hero',
      resolvedNoteIds: ['c-1', 'bad-id'],
    },
    text: 'Revert Hero back to Round 1',
  });
  assert.equal(revertClean.kind, 'revert');
  assert.deepEqual(revertClean.revertSpec.resolvedNoteIds, ['c-1']);

  const formatted = formatText([
    { id: 'c-10', status: 'open', ...carryClean },
    { id: 'c-11', status: 'open', ...revertClean },
  ]);
  assert.match(formatted, /carry:\s+from Hero \(\/ #hero\) -> Story \(\/about #story\)/);
  assert.match(formatted, /dna:\s+ground=\[kraft\] #ebe2d3/);
  assert.match(formatted, /diverging layout geometry \(do not repeat split 2-col\)/);
  assert.match(formatted, /revert:\s+section Hero \(#hero\) -> Round 1 \(round-1, snapshot: review-rounds\/round-1\.html\)/);
  assert.match(formatted, /reverses:\s+c-1/);
  assert.match(formatted, /inspect review-rounds\/round-1\.html/);

  // 3. Server endpoints: /__review/settled, /__review/send -> Round 1, Keep -> Round 2, Discard -> no round, /__review/rounds/:id/page CSP & traversal guard
  publishVariant({
    storeDir: dir,
    id: 'r-hero',
    key: 'a',
    label: 'Hero A',
    route: '/',
    sectionSelector: '#hero',
    sectionLabel: 'Hero',
    mode: 'replace',
    html: '<section class="rmx-hero-a"><h1>Hero Variant A</h1></section>',
    css: '',
  });
  publishVariant({
    storeDir: dir,
    id: 'r-dis',
    key: 'a',
    label: 'Discard A',
    route: '/',
    sectionSelector: '#hero',
    sectionLabel: 'Hero',
    mode: 'replace',
    html: '<section class="rmx-dis-a"><h1>Discard</h1></section>',
    css: '',
  });

  const srv = createReviewServer({ dir, port: 0, store: storePath, noCapture: true });
  try {
    await new Promise((resolve) => srv.on('listening', resolve));
    const base = `http://127.0.0.1:${srv.address().port}`;

    // Settled CRUD + deduplication on same route+selector
    const s1Res = await fetch(`${base}/__review/settled`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ route: '/', selector: '#hero', label: 'Hero', dna }),
    });
    assert.equal(s1Res.status, 201);
    const s1 = (await s1Res.json()).settled;
    assert.equal(s1.id, 'st-1');

    const s1UpdateRes = await fetch(`${base}/__review/settled`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ route: '/', selector: '#hero', label: 'Hero Refined', dna }),
    });
    assert.equal(s1UpdateRes.status, 200);
    const sListRes = await fetch(`${base}/__review/settled`);
    const sList = (await sListRes.json()).settledSections;
    assert.equal(sList.length, 1, 'Re-settling same route+selector must update in place without duplicates');
    assert.equal(sList[0].label, 'Hero Refined');

    const sDelRes = await fetch(`${base}/__review/settled/st-1`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({}),
    });
    assert.equal(sDelRes.status, 200);
    assert.equal(readStore(storePath).settledSections.length, 0);

    // Send creates Round 1 checkpoint with sanitized HTML snapshot
    const sendRes = await fetch(`${base}/__review/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({
        route: '/',
        sections: [{ selector: '#hero', label: 'Hero' }],
        snapshotHtml: '<!doctype html><html><head><style>#hero{background:#ebe2d3;}</style><script>window.pwn=1</script></head><body><section id="hero"><h1>Round 1 Frozen</h1></section></body></html>',
      }),
    });
    assert.equal(sendRes.status, 200);
    const sendData = await sendRes.json();
    assert.equal(sendData.round?.id, 'round-1');
    assert.equal(sendData.round?.trigger, 'send');
    assert.equal(sendData.round?.snapshotFile, 'review-rounds/round-1.html');

    // Serving Round 1 snapshot enforces script-src 'none' CSP and strips <script>
    const snapRes = await fetch(`${base}/__review/rounds/round-1/page`);
    assert.equal(snapRes.status, 200);
    assert.match(snapRes.headers.get('content-security-policy') || '', /script-src 'none'/);
    const snapBody = await snapRes.text();
    assert.match(snapBody, /Round 1 Frozen/);
    assert.doesNotMatch(snapBody, /<script/i);

    // Invalid / traversal round id rejected cleanly
    const badSnap = await fetch(`${base}/__review/rounds/..%2Freview-comments/page`);
    assert.equal(badSnap.status, 400);
    const missingSnap = await fetch(`${base}/__review/rounds/round-99/page`);
    assert.equal(missingSnap.status, 404);

    // Variant Keep creates Round 2 checkpoint; Discard does NOT create a round
    const keepRes = await fetch(`${base}/__review/variants/r-hero/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({
        action: 'keep',
        key: 'a',
        route: '/',
        sections: [{ selector: '#hero', label: 'Hero' }],
        snapshotHtml: '<!doctype html><html><body><section id="hero"><h1>Round 2 Kept A</h1></section></body></html>',
      }),
    });
    assert.equal(keepRes.status, 200);
    const keepData = await keepRes.json();
    assert.equal(keepData.round?.id, 'round-2');
    assert.equal(keepData.round?.trigger, 'keep');

    const disRes = await fetch(`${base}/__review/variants/r-dis/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ action: 'discard' }),
    });
    assert.equal(disRes.status, 200);
    const roundsRes = await fetch(`${base}/__review/rounds`);
    const roundsList = (await roundsRes.json()).rounds;
    assert.equal(roundsList.length, 2, 'Discard must not add a Round checkpoint');
  } finally {
    srv.closeAllConnections?.();
    srv.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Feature #5: dealVariantGrammars deals divergent blueprints, server auto-deals onto remix/insert requests, formatText prints grammars, and variant-publish stores grammar/blind', async () => {
  // Hero/opening remix gets 3 distinct opening grammars (distinct IDs and families).
  const heroGrammars = dealVariantGrammars({
    count: 3,
    kind: 'remix',
    sectionSelector: '#hero',
    sectionLabel: 'Hero',
    seed: 42,
  });
  assert.equal(heroGrammars.length, 3);
  assert.deepEqual(heroGrammars.map((g) => g.key), ['a', 'b', 'c']);
  assert.equal(new Set(heroGrammars.map((g) => g.id)).size, 3);
  assert.equal(new Set(heroGrammars.map((g) => g.part)).size, 3, 'Opening grammars should span 3 distinct families');
  assert.ok(heroGrammars.every((g) => g.source === 'opening' && g.desktopAreas && g.phoneAreas));

  // Middle/insert section gets 3 distinct structural section parts (never two from the same part).
  const pricingGrammars = dealVariantGrammars({
    count: 3,
    kind: 'insert',
    sectionType: 'Pricing',
    sectionSelector: '#services',
    sectionLabel: 'Services',
    seed: 7,
  });
  assert.equal(pricingGrammars.length, 3);
  assert.equal(new Set(pricingGrammars.map((g) => g.id)).size, 3);
  assert.equal(new Set(pricingGrammars.map((g) => g.part)).size, 3, 'Section grammars must come from 3 distinct structural parts');
  assert.ok(pricingGrammars.every((g) => g.source === 'section' && g.desktopAreas && g.phoneAreas));

  // Respects count: 2 and avoid rotation.
  const twoGrammars = dealVariantGrammars({
    count: 2,
    kind: 'insert',
    sectionType: 'Pricing',
    avoid: pricingGrammars.map((g) => g.id),
    seed: 7,
  });
  assert.equal(twoGrammars.length, 2);
  assert.deepEqual(twoGrammars.map((g) => g.key), ['a', 'b']);
  assert.ok(twoGrammars.every((g) => !pricingGrammars.some((p) => p.id === g.id)), 'Avoid list should rotate away from prior grammar IDs');

  // Server auto-deals grammars onto BOTH Generate now (sendNow: true) and queued (sendNow: false) remix/insert requests.
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-f5-unit-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><section id="hero"><h1>Hero</h1></section><section id="work"><h2>Work</h2></section></body></html>');
  const server = createReviewServer({ dir, projectRoot: dir, port: 0, store: storePath, noCapture: true });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const post = async (body) => fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

    const r1 = await post({
      kind: 'remix',
      sendNow: true,
      page: '/',
      selector: '#work',
      sectionSelector: '#work',
      sectionLabel: 'Work',
      variantCount: 3,
      intentTags: ['Asymmetric'],
      text: 'Remix Work',
    });
    assert.equal(r1.status, 201);
    const { comment: c1 } = await r1.json();
    assert.equal(c1.layoutGrammars?.length, 3);
    assert.equal(new Set(c1.layoutGrammars.map((g) => g.part)).size, 3);

    const r2 = await post({
      kind: 'insert',
      sendNow: false,
      page: '/',
      selector: '#work',
      sectionSelector: '#work',
      sectionLabel: 'Work',
      variantCount: 2,
      insertSpec: { position: 'after', anchorSelector: '#work', anchorLabel: 'Work', sectionType: 'FAQ' },
      text: 'Add FAQ after Work',
    });
    assert.equal(r2.status, 201);
    const { comment: c2 } = await r2.json();
    assert.equal(c2.layoutGrammars?.length, 2);

    const listOut = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
    assert.match(listOut, /grammars: build each variant from its dealt design:layout blueprint \(3 structurally divergent grammars\):/);
    assert.match(listOut, /A: \[[^\]]+\] [a-z0-9-]+ .*\| desktop: .*\| phone:/i);
    assert.match(listOut, /B: \[[^\]]+\] [a-z0-9-]+/i);
    assert.match(listOut, /C: \[[^\]]+\] [a-z0-9-]+/i);

    // CLI variant-publish supports --grammar and --blind
    const htmlFile = path.join(dir, 'a.html');
    writeFileSync(htmlFile, '<section class="rmx-a"><h2>Alt A</h2></section>');
    execFileSync(process.execPath, [
      SCRIPT, 'variant-publish', '--id', 'r-work', '--key', 'a', '--html', htmlFile,
      '--label', 'Split ledger', '--grammar', c1.layoutGrammars[0].id, '--blind',
      '--route', '/', '--section', '#work', '--store', storePath,
    ], { encoding: 'utf8' });
    const varsJson = JSON.parse(execFileSync(process.execPath, [SCRIPT, 'variants', '--store', storePath, '--json'], { encoding: 'utf8' }));
    assert.equal(varsJson.variants[0].blind, true);
    assert.equal(varsJson.variants[0].variants[0].grammar, c1.layoutGrammars[0].id);

    // Keep decision carries the winning grammar onto variantDecision and prints it in list
    const decRes = await fetch(`${base}/__review/variants/r-work/decision`, {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'keep', key: 'a' }),
    });
    assert.equal(decRes.status, 200);
    const listAfterKeep = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
    assert.match(listAfterKeep, new RegExp(`decision: keep variant A \\(Split ledger\\) \\[grammar: ${c1.layoutGrammars[0].id}\\]`));
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Feature #7: kind:focal sanitization, bounds clamping, contrast states, and formatText output', () => {
  const clean = sanitizeCommentInput({
    kind: 'focal',
    page: '/',
    selector: '#hero img',
    label: 'MediaStage hero',
    focalSpec: {
      x: 38.4,
      y: 23.7,
      beforeFocus: '50% 50%',
      component: 'MediaStage',
      src: '/images/hero.jpg',
      hostSelector: '#hero .media-stage',
      contrast: {
        status: 'warn',
        needsScrim: true,
        worstRatio: 2.14,
        items: [
          { label: 'h1', text: 'Bright Alpine Sky', minRatio: 2.14, avgRatio: 2.45, threshold: 3, level: 'FAIL', needsScrim: true, textHex: '#ffffff', sampleHex: '#cbd5e1', pane: 'desktop' },
        ],
      },
    },
    text: 'Reframe peak and add scrim',
  });
  assert.equal(clean.kind, 'focal');
  assert.equal(clean.focalSpec.focus, '38% 24%');
  assert.equal(clean.focalSpec.x, 38);
  assert.equal(clean.focalSpec.y, 24);
  assert.equal(clean.focalSpec.component, 'MediaStage');
  assert.equal(clean.focalSpec.contrast.needsScrim, true);

  const formatted = formatText([{ id: 'c-9', status: 'open', ...clean }]);
  assert.match(formatted, /focal:\s+focus="38% 24%" \(was 50% 50%\) \[MediaStage\]/);
  assert.match(formatted, /image:\s+\/images\/hero\.jpg/);
  assert.match(formatted, /contrast:\s+FAIL \(2\.14:1 min, scrim needed\)/);
  assert.match(formatted, /set focus="38% 24%" on this MediaStage; add or darken scrim/);

  // Tainted canvas and out-of-bounds clamping
  const clamped = sanitizeFocalSpec({
    x: 150,
    y: -12,
    component: 'PhotoSet',
    src: 'javascript:alert(1)',
    contrast: { status: 'tainted', tainted: true, items: [] },
  });
  assert.equal(clamped.focus, '100% 0%');
  assert.equal(clamped.src, undefined, 'Non-http/relative image src must be rejected');
  assert.equal(clamped.contrast.tainted, true);
  assert.equal(sanitizeFocalSpec({ x: 50, y: 50, src: '//evil.example/a.png' }).src, undefined, 'Protocol-relative URLs must be rejected');
  assert.equal(sanitizeFocalSpec({ x: 50, y: 50, src: 'images/hero.jpg' }).src, 'images/hero.jpg', 'Safe relative image paths should be allowed');
  assert.equal(sanitizeFocalSpec({ x: 50, y: 50, src: '../secret.png' }).src, undefined, 'Parent traversal paths must be rejected');
  const taintedText = formatText([{ id: 'c-10', status: 'open', kind: 'focal', page: '/', selector: 'img', focalSpec: clamped, text: '' }]);
  assert.match(taintedText, /contrast:\s+unavailable \(cross-origin image blocked canvas pixel sampling\)/);
  assert.match(taintedText, /set focus: "100% 0%" on this PhotoSet item/);
});

test('Feature #1: kind:compass sanitization, CSS/XSS guardrails, bounds clamping, and formatText output', () => {
  const clean = sanitizeCommentInput({
    kind: 'compass',
    page: '/',
    selector: ':root',
    label: 'Taste Compass',
    compassSpec: {
      x: 78.6,
      y: 72.2,
      quadrant: 'Expressive Architectural',
      label: 'Expressive Architectural',
      step: 3,
      nudges: ['warmer', 'bolder-type', 'invalid-nudge', 'warmer'],
      tokens: {
        '--color-page': '#16181d',
        '--color-text': '#f4f1ea',
        '--color-action': '#e07a3f',
        'bad-prop': 'red',
        '--evil': 'red; background:url(javascript:alert(1))',
      },
      displayScale: 1.18,
      rhythmScale: 0.92,
      radiusPx: 2,
      displayWeight: 800,
      displayTracking: '-0.035em',
      fontSpec: { display: 'Instrument Serif, serif', body: 'Inter, sans-serif' },
      contrast: 15.2,
    },
    text: '',
  });
  assert.equal(clean.kind, 'compass');
  assert.equal(clean.compassSpec.x, 79);
  assert.equal(clean.compassSpec.y, 72);
  assert.equal(clean.compassSpec.step, 3);
  assert.deepEqual(clean.compassSpec.nudges, ['warmer', 'bolder-type']);
  assert.equal(clean.compassSpec.tokens['--color-page'], '#16181d');
  assert.equal(clean.compassSpec.tokens['bad-prop'], undefined, 'Non-custom-property keys must be dropped');
  assert.doesNotMatch(clean.compassSpec.tokens['--evil'] || '', /[;{}<>]/, 'CSS injection punctuation must be stripped');
  assert.equal(clean.compassSpec.radiusPx, 2);
  assert.equal(clean.compassSpec.displayWeight, 800);
  assert.equal(clean.compassSpec.displayTracking, '-0.035em');
  assert.equal(clean.compassSpec.contrast, 15.2);

  const formatted = formatText([{ id: 'c-11', status: 'open', ...clean }]);
  assert.match(formatted, /compass:\s+Expressive Architectural \(Quiet↔Expressive 79%, Editorial↔Architectural 72%\) · step 3 · nudges: warmer, bolder-type/);
  assert.match(formatted, /tokens:\s+.*--color-page=#16181d.*displayScale=1\.18×.*rhythmScale=0\.92×.*--radius-card=2px/);
  assert.match(formatted, /fonts:\s+display=Instrument Serif, serif \| body=Inter, sans-serif/);
  assert.match(formatted, /update src\/styles\/global\.css tokens and the Art Direction Record in AGENTS\.md/);

  // Bounds clamping and invalid tracking rejection
  const clamped = sanitizeCompassSpec({
    x: -10,
    y: 140,
    step: 99,
    displayScale: 4,
    rhythmScale: 0.1,
    radiusPx: -5,
    displayTracking: '1em; color:red',
  });
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, 100);
  assert.equal(clamped.step, 1);
  assert.equal(clamped.displayScale, 1.5);
  assert.equal(clamped.rhythmScale, 0.6);
  assert.equal(clamped.radiusPx, 0);
  assert.equal(clamped.displayTracking, undefined);
  assert.equal(sanitizeCompassSpec({ x: 'NaN', y: 50 }), undefined);
  assert.ok(COMPASS_NUDGES.includes('warmer') && COMPASS_NUDGES.includes('tighter') && COMPASS_NUDGES.includes('bolder-type'));
});

test('Feature #4: computeMotionFilmstripStops boundaries, kind:motion sanitization, path traversal guard, and formatText output', () => {
  // Mid-scroll 48% -> 5 monotonic stops centered on 48%
  const mid = computeMotionFilmstripStops(48, 5, 3);
  assert.equal(mid.length, 5);
  assert.deepEqual(mid.map((f) => f.progressPct), [42, 45, 48, 51, 54]);
  assert.equal(mid[2].pinned, true);
  assert.equal(mid.filter((f) => f.pinned).length, 1);

  // Near-top boundary 0% and 2%
  const atZero = computeMotionFilmstripStops(0, 5, 3);
  assert.deepEqual(atZero.map((f) => f.progressPct), [0, 3, 6, 9, 12]);
  assert.equal(atZero[0].pinned, true);
  const atTwo = computeMotionFilmstripStops(2, 5, 3);
  assert.equal(atTwo.length, 5);
  assert.ok(atTwo.some((f) => f.pinned && f.progressPct === 2));
  for (let i = 1; i < atTwo.length; i++) assert.ok(atTwo[i].progressPct >= atTwo[i - 1].progressPct);

  // Near-bottom boundary 100% and 98%
  const atEnd = computeMotionFilmstripStops(100, 5, 3);
  assert.deepEqual(atEnd.map((f) => f.progressPct), [88, 91, 94, 97, 100]);
  assert.equal(atEnd[4].pinned, true);
  const atNinetyEight = computeMotionFilmstripStops(98, 5, 3);
  assert.ok(atNinetyEight.some((f) => f.pinned && f.progressPct === 98));

  // kind:motion sanitization + capture path traversal guard
  const clean = sanitizeCommentInput({
    kind: 'motion',
    page: '/',
    selector: '#sandwich-stage',
    sectionSelector: '#sandwich-stage',
    sectionLabel: 'Counter Glide Title',
    motionSpec: {
      progressPct: 48,
      speed: 0.5,
      paused: false,
      motionTier: 'impression',
      frames: [
        { progressPct: 42, capture: 'review-captures/c-4-f1.png' },
        { progressPct: 45, capture: '../etc/passwd' },
        { progressPct: 48, pinned: true, capture: 'review-captures/c-4-f3.png' },
        { progressPct: 51, capture: 'review-captures/c-4-f4.png' },
        { progressPct: 54, capture: 'review-captures/c-4-f5.png' },
      ],
    },
    text: 'Headline overlaps curtain mid-scrub',
  });
  assert.equal(clean.kind, 'motion');
  assert.equal(clean.motionSpec.progressPct, 48);
  assert.equal(clean.motionSpec.speed, 0.5);
  assert.equal(clean.motionSpec.frames[1].capture, undefined, 'Traversal capture path must be stripped');
  assert.equal(clean.motionSpec.frames[2].capture, 'review-captures/c-4-f3.png');

  const formatted = formatText([{ id: 'c-12', status: 'open', capture: 'review-captures/c-4-f3.png', ...clean }]);
  assert.match(formatted, /motion:\s+48% scroll \(0\.5x slow-mo\) \[tier: impression\] \[5-frame filmstrip\]/);
  assert.match(formatted, /frames:\s+42% -> review-captures\/c-4-f1\.png \| 45% \| \*48% -> review-captures\/c-4-f3\.png/);
  assert.match(formatted, /inspect the 5-frame motion filmstrip around 48% scroll/);

  // Auto-generates 5 stops when frames array omitted
  const autoSpec = sanitizeMotionSpec({ progressPct: 25, speed: 0.25 });
  assert.equal(autoSpec.frames.length, 5);
  assert.equal(autoSpec.frames[2].progressPct, 25);
  assert.equal(autoSpec.frames[2].pinned, true);
});

test('Master Polish: parseArgs --var/--progress, UTF-8 mojibake guard, motionTier keyword, focal Card/ResponsiveImage, carry source-capture, Keep isolation, and upgraded baseline-review-loop skill', async () => {
  // 1. parseArgs accepts --var --color-page, --var=--color-page, and progress CLI
  const tokSpace = parseArgs(['apply-token', '--var', '--color-page', '--value', '#18181b', '--file', 'src/styles/global.css', '--write']);
  assert.equal(tokSpace.varName, '--color-page');
  assert.equal(tokSpace.value, '#18181b');
  assert.equal(tokSpace.write, true);
  const tokEq = parseArgs(['apply-token', '--var=--color-link', '--value=#93c5fd', '--file=src/styles/global.css']);
  assert.equal(tokEq.varName, '--color-link');
  assert.equal(tokEq.value, '#93c5fd');
  assert.equal(tokEq.file, 'src/styles/global.css');
  assert.throws(() => parseArgs(['apply-token', '--var', '--value', '#fff', '--file', 'a.css']), /Missing value for --var/);
  assert.throws(() => parseArgs(['apply-token', '--var', '--file=src/styles/global.css', '--value', '#fff']), /Missing value for --var/);

  const cssDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-apply-token-'));
  try {
    const cssFile = path.join(cssDir, 'global.css');
    writeFileSync(cssFile, ':root { --color-page: #f6f2ea; --color-link: #1f5c4a; }\n', 'utf8');
    const outSpace = execFileSync(process.execPath, [SCRIPT, 'apply-token', '--var', '--color-page', '--value', '#18181b', '--file', cssFile, '--write'], { encoding: 'utf8' });
    assert.match(outSpace, /\[UPDATED\].*--color-page: #f6f2ea -> #18181b/);
    const outEq = execFileSync(process.execPath, [SCRIPT, 'apply-token', '--var=--color-link', '--value=#93c5fd', `--file=${cssFile}`, '--write'], { encoding: 'utf8' });
    assert.match(outEq, /\[UPDATED\].*--color-link: #1f5c4a -> #93c5fd/);
    const updatedCss = readFileSync(cssFile, 'utf8');
    assert.match(updatedCss, /--color-page: #18181b;/);
    assert.match(updatedCss, /--color-link: #93c5fd;/);
  } finally {
    rmSync(cssDir, { recursive: true, force: true });
  }

  const prog = parseArgs(['progress', 'Editing Hero.astro', '--store', 'audit/review-comments.json']);
  assert.equal(prog.command, 'progress');
  assert.equal(prog.text, 'Editing Hero.astro');
  const progClear = parseArgs(['progress', '--clear']);
  assert.equal(progClear.clear, true);
  assert.throws(() => parseArgs(['progress']), /requires a step message/);

  // 2. variant-publish rejects U+FFFD replacement characters loudly & warns on double-encoded mojibake
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-master-polish-'));
  const storePath = path.join(dir, 'review-comments.json');
  try {
    assert.throws(() => publishVariant({
      storeDir: dir,
      id: 'r-moji',
      key: 'a',
      label: 'Bad',
      html: '<section><h2>Caf\uFFFD &mdash; Craft</h2></section>',
      css: '',
    }), /U\+FFFD/);
    assert.throws(() => publishVariant({
      storeDir: dir,
      id: 'r-moji',
      key: 'a',
      label: 'Bad CSS',
      html: '<section><h2>Valid</h2></section>',
      css: '/* broken \uFFFD comment */ .x { padding: 1rem; }',
    }), /U\+FFFD/);
    assert.throws(() => publishVariant({
      storeDir: dir,
      id: 'r-moji',
      key: 'a',
      label: 'Bad Section Label',
      sectionLabel: 'Work \uFFFD Showcase',
      html: '<section><h2>Valid</h2></section>',
      css: '',
    }), /U\+FFFD/);
    const mojiWarnings = checkVariantQuality('', '<section><p>CafÃ© â€” craft</p></section>');
    assert.ok(mojiWarnings.some((w) => /mojibake/i.test(w)), 'checkVariantQuality must warn on double-encoded mojibake');

    // 3. motionTier keyword extraction (never truncates prose mid-quote)
    const mClean = sanitizeMotionSpec({ progressPct: 44, speed: 0.5, motionTier: 'impression — "choreographed hero and scroll reveals with GSAP"' });
    assert.equal(mClean.motionTier, 'impression');
    assert.equal(sanitizeMotionSpec({ progressPct: 10, motionTier: '`custom` bespoke WebGL stage' }).motionTier, 'custom');
    assert.equal(sanitizeMotionSpec({ progressPct: 10, motionTier: '**editorial** — subtle transitions' }).motionTier, 'editorial');
    assert.equal(sanitizeMotionSpec({ progressPct: 10, motionTier: 'unknown-prose' }).motionTier, undefined);

    // 4. focal Card & ResponsiveImage component guides + compass CLI guide with valid lanes & Base.astro surface
    const cardFocal = sanitizeCommentInput({
      kind: 'focal',
      page: '/',
      selector: '.card-media img',
      focalSpec: { x: 40, y: 20, beforeFocus: '50% 50%', component: 'Card', src: '/img/a.jpg' },
    });
    assert.equal(cardFocal.focalSpec.component, 'Card');
    assert.match(formatText([{ id: 'c-1', status: 'open', ...cardFocal }]), /set imageFocus="40% 20%" on this Card/);
    const riFocal = sanitizeCommentInput({
      kind: 'focal',
      page: '/',
      selector: 'img[data-original-src]',
      focalSpec: { x: 60, y: 30, beforeFocus: '50% 50%', component: 'ResponsiveImage', src: '/img/b.jpg' },
    });
    assert.match(formatText([{ id: 'c-2', status: 'open', ...riFocal }]), /set focus="60% 30%" on this ResponsiveImage/);

    const compassFormatted = formatText([{
      id: 'c-3',
      status: 'open',
      kind: 'compass',
      page: '/',
      selector: ':root',
      compassSpec: {
        x: 75,
        y: 72,
        quadrant: 'Expressive Architectural',
        tokens: { '--color-page': '#14171d', '--color-text': '#f8f6f1', '--color-link': '#93c5fd' },
      },
    }]);
    assert.match(compassFormatted, /--color-link >= 4\.5:1/);
    assert.match(compassFormatted, /Atelier & Craft/);
    assert.match(compassFormatted, /Base\.astro default surface prop/);

    // 5. carry note ALWAYS includes source-capture (even when comment.capture exists or resolved via storeMeta.settledSections) with clear store-relative path
    const carryFormatted = formatText([{
      id: 'c-4',
      status: 'open',
      kind: 'carry',
      page: '/about',
      selector: '#story',
      capture: 'review-captures/c-4.png',
      carrySpec: {
        fromSettledId: 'st-1',
        fromRoute: '/',
        fromSelector: '#hero',
        fromLabel: 'Hero',
        targetRoute: '/about',
        targetSelector: '#story',
        targetLabel: 'Story',
      },
    }], 'audit/review-comments.json', {
      settledSections: [{ id: 'st-1', route: '/', selector: '#hero', capture: 'review-captures/st-1.png' }],
    });
    assert.match(carryFormatted, /source-capture:\s+review-captures\/st-1\.png \(path: audit\/review-captures\/st-1\.png\)/);

    // 6. progress CLI updates agentActivity and Keep wakes wait strictly for Keep without flushing unrelated Draft notes
    writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><main><section id="hero"><h1>Hero</h1></section></main></body></html>');
    publishVariant({
      storeDir: dir,
      id: 'r-keep-iso',
      key: 'a',
      label: 'Alt A',
      route: '/',
      sectionSelector: '#hero',
      sectionLabel: 'Hero',
      html: '<section class="alt-a"><h1>Alt A</h1></section>',
      css: '.alt-a { padding: 2rem; }',
    });
    const srv = createReviewServer({ dir, port: 0, store: storePath, noCapture: true });
    try {
      await new Promise((resolve) => srv.on('listening', resolve));
      const base = `http://127.0.0.1:${srv.address().port}`;
      // Create an unrelated Draft note first
      const draftRes = await fetch(`${base}/__review/comments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: base },
        body: JSON.stringify({ page: '/', selector: 'h1', text: 'Unrelated draft note' }),
      });
      assert.equal(draftRes.status, 201);
      const draftId = (await draftRes.json()).comment.id;

      // Run progress CLI and verify store.agentActivity
      execFileSync(process.execPath, [SCRIPT, 'progress', 'Verifying Hero contrast', '--store', storePath], { encoding: 'utf8' });
      assert.equal(readStore(storePath).agentActivity?.message, 'Verifying Hero contrast');

      // Start wait in background, then POST Keep decision (give child Node process room to boot under heavy parallel test load)
      const { spawn } = await import('node:child_process');
      const waitProc = spawn(process.execPath, [SCRIPT, 'wait', '--store', storePath, '--timeout', '12', '--json'], { stdio: ['ignore', 'pipe', 'pipe'] });
      let waitOut = '';
      let waitErr = '';
      waitProc.stdout.on('data', (d) => { waitOut += String(d); });
      waitProc.stderr.on('data', (d) => { waitErr += String(d); });
      await waitForWaitListening(storePath);
      const keepRes = await fetch(`${base}/__review/variants/r-keep-iso/decision`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: base },
        body: JSON.stringify({ action: 'keep', key: 'a' }),
      });
      assert.equal(keepRes.status, 200);
      const keepExit = await new Promise((resolve) => waitProc.on('close', resolve));
      assert.equal(keepExit, 0, `wait must exit 0 on Keep decision (stderr: ${waitErr})`);
      const waitJson = JSON.parse(waitOut);
      assert.equal(waitJson.reason, 'variant-request');
      assert.equal(waitJson.comments.length, 1, 'wait must wake ONLY with the Keep decision, not unrelated Draft notes');
      assert.equal(waitJson.comments[0].variantDecision?.action, 'keep');
      const afterKeep = readStore(storePath);
      assert.equal(afterKeep.lastSentAt, null, 'Keep must not advance lastSentAt');
      assert.equal(afterKeep.comments.find((c) => c.id === draftId)?.sentAt, undefined, 'Unrelated draft note must stay unsent');
    } finally {
      srv.closeAllConnections?.();
      srv.close();
    }

    // 7. baseline-review-loop skill includes design-layout.mjs, layout-grammars/, UX rubric, cross-feature journey, chrome screenshots, handoff audit, and footprint telemetry
    const skillMd = readFileSync(fileURLToPath(new URL('../.agents/skills/baseline-review-loop/SKILL.md', import.meta.url)), 'utf8');
    const phaseAMd = readFileSync(fileURLToPath(new URL('../.agents/skills/baseline-review-loop/references/phase-a-workflow-script.md', import.meta.url)), 'utf8');
    const reportMd = readFileSync(fileURLToPath(new URL('../.agents/skills/baseline-review-loop/references/report-template.md', import.meta.url)), 'utf8');
    for (const doc of [skillMd, phaseAMd]) {
      assert.match(doc, /scripts\/design-layout\.mjs/);
      assert.match(doc, /scripts\/lib\/layout-grammars\//);
      assert.match(doc, /Studio UX & Ergonomics Rubric/);
      assert.match(doc, /Cross-Feature Real Designer Journey/);
      assert.match(doc, /Shell Chrome Screenshots/);
      assert.match(doc, /Agent Handoff Clarity Audit/);
      assert.match(doc, /Footprint Telemetry/);
    }
    assert.match(reportMd, /Studio UX & Ergonomics Rubric/);
    assert.match(reportMd, /Footprint Telemetry/);
    assert.match(reportMd, /Shell Chrome Screenshots/);
    assert.match(reportMd, /Agent Handoff Clarity Audit/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Cycle 3 polish: dynamic --br-scrubber-h pill clearance, 1180px header flex bar, Round curtain footer gutter + live Current sync, and focal disconnect cleanup', () => {
  const html = renderReviewShell({ path: '/', dual: true });
  const overlayJs = loadOverlayBundle();

  // 1. Dynamic --br-scrubber-h tracking replaces fixed 72px/104px offsets
  assert.match(html, /\.stage-col\[data-scrubber="open"\] \.mode-pill\s*\{[\s\S]*?bottom:\s*calc\(var\(--br-scrubber-h/);
  assert.doesNotMatch(html, /\.stage-col\[data-scrubber="open"\] \.mode-pill\s*\{\s*bottom:\s*104px;/);
  assert.match(html, /const syncMotionScrubberHeight =/);

  // 2. 1024px header hides brand-title by <= 1180px and switches to non-clipping flex layout <= 1240px AFTER base .round-status/.remix-pending rules
  assert.match(html, /@media \(max-width: 1180px\)\s*\{\s*\.brand-title\s*\{\s*display:\s*none;\s*\}\s*\}/);
  assert.match(html, /@media \(max-width: 1240px\)\s*\{[\s\S]*?\.bar\s*\{[\s\S]*?display:\s*flex;/);
  assert.ok(html.indexOf('.round-status {') < html.indexOf('@media (max-width: 1240px)'), 'Responsive header media queries must follow base .round-status/.remix-pending rules in cascade order');

  // 3. Round Wipe Curtain reserves a dedicated 28px footer gutter below iframes and syncs live Current state without __br_nocap=1
  assert.match(html, /\.round-curtain::after\s*\{[\s\S]*?height:\s*28px;/);
  assert.match(html, /\.round-curtain > iframe\s*\{[\s\S]*?height:\s*calc\(100% - 28px\)/);
  assert.match(html, /const syncRoundAfterLiveState =/);
  assert.match(html, /const applyRoundAfterPostVariantState =/);
  assert.match(html, /roundAfterLoadedRoute/);
  assert.doesNotMatch(html, /__br_nocap=1&__br_cur=/);

  // 4. Focal overlay cleans up on disconnect / variant replacement and passes imgIndex + resolvedSrc for Dual preset sync
  assert.match(overlayJs, /_reconcileFocalTarget\(\)/);
  assert.match(overlayJs, /_observeFocalDisconnection\(\)/);
  assert.match(overlayJs, /reason:\s*'disconnected'/);
  assert.match(html, /data\.reason === 'disconnected'/);
  assert.match(html, /clearAllSelections\(\)/);
});

test('silent defect diagnostics and interactive #diag-pop Jump/Pin wiring are shipped in overlay and shell', () => {
  const overlaySrc = loadOverlayBundle();
  const shellJs = loadShellClientBundle();
  const shellCss = loadShellCssBundle();

  for (const code of ['clipped-text', 'stuck-invisible', 'squeezed-column', 'upscaled-image', 'unready-canvas']) {
    assert.ok(overlaySrc.includes(`'${code}'`), `Expected ${code} in review-overlay.js`);
  }
  assert.match(overlaySrc, /act === 'pin-diagnostic'/);
  assert.match(overlaySrc, /_pinDiagnosticTarget\(/);
  assert.match(overlaySrc, /_jumpToSelector\(/);
  assert.match(shellJs, /dataset\.diagAct/);
  assert.match(shellJs, /action: 'pin-diagnostic'/);
  assert.match(shellJs, /frameForDiagPane/);
  assert.match(shellCss, /#diag-pop\s*\{/);
  assert.match(shellCss, /\.diag-item__actions/);
});

test('Pass B responsiveness: wait heartbeat, server agentListening SSE/API, and round turnaround telemetry', async () => {
  const { spawn } = await import('node:child_process');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-pass-b-hb-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><h1>Hello</h1></body></html>');

  // 1. Unit checks for readWaitHeartbeat / writeWaitHeartbeat / clearWaitHeartbeat
  assert.equal(readWaitHeartbeat(storePath).listening, false);
  const written = writeWaitHeartbeat(storePath, { pid: process.pid });
  assert.equal(existsSync(waitHeartbeatPathFor(storePath)), true);
  assert.equal(path.basename(waitHeartbeatPathFor(storePath)), WAIT_HEARTBEAT_FILE);
  assert.equal(readWaitHeartbeat(storePath).listening, true);
  assert.equal(readWaitHeartbeat(storePath).heartbeat.pid, process.pid);
  // Stale heartbeat rejected
  const staleNow = Date.parse(written.heartbeatAt) + 30_000;
  assert.equal(readWaitHeartbeat(storePath, { nowMs: staleNow, maxAgeMs: 15_000 }).listening, false);
  // Dead PID rejected
  assert.equal(readWaitHeartbeat(storePath, { checkPid: () => false }).listening, false);
  // clearWaitHeartbeat refuses to remove heartbeat owned by another alive PID
  assert.equal(clearWaitHeartbeat(storePath, process.pid + 999999), false);
  assert.equal(existsSync(waitHeartbeatPathFor(storePath)), true);
  assert.equal(clearWaitHeartbeat(storePath, process.pid), true);
  assert.equal(existsSync(waitHeartbeatPathFor(storePath)), false);
  assert.equal(isProcessAlive(process.pid), true);
  assert.equal(isProcessAlive(-1), false);

  // 2. Live server + real wait subprocess + SSE agentListening + turnaround telemetry
  const server = createReviewServer({ dir, port: 0, store: storePath, noCapture: true });
  let waitProc = null;
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    // Initially no agent listening
    const initComments = await (await fetch(`${base}/__review/comments`)).json();
    assert.equal(initComments.agentListening, false);
    const initStatus = await (await fetch(`${base}/__review/status`)).json();
    assert.equal(initStatus.agentListening, false);

    // Send with no listener active records lastSendHadListener: false
    const c1Res = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: '/', selector: 'h1', text: 'Check heading' }),
    });
    const { comment: c1 } = await c1Res.json();
    const noListenerSend = await (await fetch(`${base}/__review/send`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ direction: 'refine' }),
    })).json();
    assert.equal(noListenerSend.store.lastSendHadListener, false);
    assert.equal(noListenerSend.store.turnaround.agentListeningAtSend, false);
    assert.equal(noListenerSend.store.agentListening, false);

    // Spawn real `design:review -- wait` subprocess and verify agentListening flips to true
    waitProc = spawn(process.execPath, [SCRIPT, 'wait', '--json', '--store', storePath, '--timeout', '15'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let waitStdout = '';
    waitProc.stdout.on('data', (chunk) => { waitStdout += chunk.toString('utf8'); });

    const waitUntil = async (fn, timeoutMs = 5000) => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (await fn()) return true;
        await new Promise((r) => setTimeout(r, 40));
      }
      return false;
    };

    const sawListening = await waitUntil(async () => {
      const data = await (await fetch(`${base}/__review/comments`)).json();
      return data.agentListening === true;
    });
    assert.equal(sawListening, true, 'Server must report agentListening: true while wait subprocess is running');
    assert.equal(existsSync(waitHeartbeatPathFor(storePath)), true);

    // Send while listener is active -> wait wakes immediately, stamps wakeAt/sendToWakeMs, and removes heartbeat on exit
    const waitExit = new Promise((resolve) => waitProc.on('exit', (code) => resolve(code)));
    const withListenerSend = await (await fetch(`${base}/__review/send`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ direction: 'refine', note: 'Live round' }),
    })).json();
    assert.equal(withListenerSend.store.lastSendHadListener, true);
    assert.equal(withListenerSend.store.turnaround.agentListeningAtSend, true);

    const exitCode = await waitExit;
    waitProc = null;
    assert.equal(exitCode, 0, 'wait subprocess should exit 0 after Send');
    const parsedWait = JSON.parse(waitStdout);
    assert.equal(parsedWait.reason, 'send');
    assert.ok(parsedWait.store.turnaround?.wakeAt, 'wait must stamp turnaround.wakeAt');
    assert.ok(Number.isFinite(parsedWait.store.turnaround?.sendToWakeMs), 'wait must compute sendToWakeMs');
    assert.equal(existsSync(waitHeartbeatPathFor(storePath)), false, 'wait must remove heartbeat file cleanly on exit');

    const sawStopped = await waitUntil(async () => {
      const data = await (await fetch(`${base}/__review/comments`)).json();
      return data.agentListening === false;
    });
    assert.equal(sawStopped, true, 'Server must report agentListening: false once wait exits');

    // Run ack -> progress -> resolve CLI and verify turnaround timestamps & durations
    execFileSync(process.execPath, [SCRIPT, 'ack', c1.id, '--store', storePath], { encoding: 'utf8' });
    execFileSync(process.execPath, [SCRIPT, 'progress', 'Editing heading', '--store', storePath], { encoding: 'utf8' });
    execFileSync(process.execPath, [SCRIPT, 'resolve', c1.id, '--note', 'Done', '--store', storePath], { encoding: 'utf8' });

    const finalStore = readStore(storePath);
    assert.ok(finalStore.lastAckAt);
    assert.ok(finalStore.lastProgressAt);
    assert.ok(finalStore.lastResolvedAt);
    assert.ok(finalStore.turnaround?.firstAckAt);
    assert.ok(finalStore.turnaround?.firstProgressAt);
    assert.ok(finalStore.turnaround?.resolvedAt);
    assert.ok(finalStore.turnaround.sendToAckMs >= 0);
    assert.ok(finalStore.turnaround.sendToProgressMs >= 0);
    assert.ok(finalStore.turnaround.sendToResolveMs >= 0);
    assert.equal(finalStore.agentActivity, null);
  } finally {
    await stopChildProcess(waitProc);
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Pass B fast-path CLI helpers: apply-copy, apply-focal, multi-scope apply-token, and list fast-path guides', () => {
  // 1. parseArgs contracts for apply-copy, apply-focal, and apply-token --scope
  const pc = parseArgs(['apply-copy', 'c-5', '--write', '--resolve', '--line', '12']);
  assert.equal(pc.command, 'apply-copy');
  assert.equal(pc.id, 'c-5');
  assert.equal(pc.write, true);
  assert.equal(pc.resolve, true);
  assert.equal(pc.line, 12);
  assert.throws(() => parseArgs(['apply-copy', 'c-5', '--resolve']), /--resolve requires --write/);
  assert.throws(() => parseArgs(['apply-copy']), /requires <comment-id>/);

  const pf = parseArgs(['apply-focal', 'c-8', '--file', 'src/pages/index.astro', '--line', '20', '--write', '--resolve']);
  assert.equal(pf.command, 'apply-focal');
  assert.equal(pf.id, 'c-8');
  assert.equal(pf.file, 'src/pages/index.astro');
  assert.equal(pf.line, 20);
  assert.throws(() => parseArgs(['apply-focal', 'c-8', '--resolve']), /--resolve requires --write/);

  assert.deepEqual([...TOKEN_SCOPES], ['theme', 'dark', 'light', 'root']);
  const pt = parseArgs(['apply-token', '--var', '--color-page', '--value', '#101014', '--file', 'src/styles/global.css', '--scope', 'dark', '--write']);
  assert.equal(pt.scope, 'dark');
  assert.throws(() => parseArgs(['apply-token', '--var', '--color-page', '--value', '#111', '--file', 'a.css', '--scope', 'bogus']), /--scope must be one of/);

  const projectRoot = mkdtempSync(path.join(os.tmpdir(), 'design-review-fastpath-'));
  const outsideDir = mkdtempSync(path.join(os.tmpdir(), 'design-review-outside-'));
  try {
    mkdirSync(path.join(projectRoot, 'src', 'pages'), { recursive: true });
    mkdirSync(path.join(projectRoot, 'src', 'styles'), { recursive: true });
    mkdirSync(path.join(projectRoot, 'audit'), { recursive: true });
    const storePath = path.join(projectRoot, 'audit', 'review-comments.json');
    const pageRel = 'src/pages/index.astro';
    const pageAbs = path.join(projectRoot, pageRel);
    const outsideFile = path.join(outsideDir, 'secret.astro');
    writeFileSync(outsideFile, '<h1>Outside</h1>\n', 'utf8');

    writeFileSync(pageAbs, [
      '---',
      'import MediaStage from "../components/MediaStage.astro";',
      'import ResponsiveImage from "../components/ResponsiveImage.astro";',
      'import Card from "../components/Card.astro";',
      'const wide = true;',
      '---',
      '<main>',
      '  <section id="hero">',
      '    <h1>Old headline</h1>',
      '    <p>Shared CTA</p>',
      '    <MediaStage',
      '      image="/hero.jpg"',
      '      alt="Workshop"',
      '      sizes={wide > 0 ? "100vw" : "50vw"}',
      '    />',
      '  </section>',
      '  <section id="gallery">',
      '    <ResponsiveImage src="/a.jpg" alt="One" focus="50% 50%" />',
      '    <Card title="First" image="/b.jpg" imageFocus="50% 50%" />',
      '    <Card title="Second" image="/c.jpg" />',
      '    <Card title="Dynamic" image="/d.jpg" imageFocus={item.focus} />',
      '  </section>',
      '  <footer>',
      '    <p>Shared CTA</p>',
      '    <span>Dup</span><span>Dup</span>',
      '  </footer>',
      '</main>',
      '',
    ].join('\n'), 'utf8');

    // 2. apply-copy: dry-run, --write, line disambiguation, safety refusals
    const copyComment = {
      id: 'c-1',
      kind: 'copy',
      status: 'open',
      page: '/',
      selector: 'h1',
      source: { file: pageRel, line: 9 },
      copyChanges: [{ selector: 'h1', label: 'h1', before: 'Old headline', after: 'Sharper headline' }],
    };
    const copyDry = applyCopyFromComment({ comment: copyComment, write: false, projectRoot });
    assert.equal(copyDry.wrote, false);
    assert.equal(copyDry.changed, true);
    assert.match(copyDry.diff, /Old headline/);
    assert.match(readFileSync(pageAbs, 'utf8'), /Old headline/);

    const copyWrite = applyCopyFromComment({ comment: copyComment, write: true, projectRoot });
    assert.equal(copyWrite.wrote, true);
    assert.match(readFileSync(pageAbs, 'utf8'), /<h1>Sharper headline<\/h1>/);

    // Multi-occurrence disambiguated by source.line
    const multiCopy = {
      id: 'c-2',
      kind: 'copy',
      status: 'open',
      source: { file: pageRel, line: 24 },
      copyChanges: [{ selector: 'footer p', before: 'Shared CTA', after: 'Footer CTA' }],
    };
    const multiRes = applyCopyFromComment({ comment: multiCopy, write: true, projectRoot });
    assert.equal(multiRes.changes[0].line, 24);
    const afterMulti = readFileSync(pageAbs, 'utf8');
    assert.match(afterMulti, /<p>Shared CTA<\/p>/);
    assert.match(afterMulti, /<p>Footer CTA<\/p>/);

    // Refusals: ambiguous same-line dup, missing text, unsafe JSX chars, out-of-root
    assert.throws(() => applyCopyFromComment({
      comment: { id: 'c-dup', kind: 'copy', source: { file: pageRel, line: 25 }, copyChanges: [{ selector: 'span', before: 'Dup', after: 'Unique' }] },
      projectRoot,
    }), /equidistant/);
    assert.throws(() => applyCopyFromComment({
      comment: { id: 'c-miss', kind: 'copy', source: { file: pageRel, line: 9 }, copyChanges: [{ selector: 'h1', before: 'Does not exist', after: 'X' }] },
      projectRoot,
    }), /not found/);
    assert.throws(() => applyCopyFromComment({
      comment: { id: 'c-jsx', kind: 'copy', source: { file: pageRel, line: 9 }, copyChanges: [{ selector: 'h1', before: 'Sharper headline', after: 'Bad {expr}' }] },
      projectRoot,
    }), /markup\/expression/);
    assert.throws(() => applyCopyFromComment({
      comment: { id: 'c-esc', kind: 'copy', source: { file: '../' + path.basename(outsideDir) + '/secret.astro', line: 1 }, copyChanges: [{ selector: 'h1', before: 'Outside', after: 'Hacked' }] },
      projectRoot,
    }), /outside project root/);
    assert.throws(() => applyCopyFromComment({
      comment: { id: 'c-abs', kind: 'copy', source: { file: outsideFile, line: 1 }, copyChanges: [{ selector: 'h1', before: 'Outside', after: 'Hacked' }] },
      projectRoot,
    }), /outside project root/);

    // 3. apply-focal: MediaStage insert + update, ResponsiveImage update, Card update + insert, refusals
    const mediaStageFocal = {
      id: 'c-3',
      kind: 'focal',
      status: 'open',
      page: '/',
      selector: '.media-stage img',
      source: { file: pageRel, line: 11 },
      focalSpec: { focus: '32% 24%', x: 32, y: 24, component: 'MediaStage' },
    };
    const msDry = applyFocalFromComment({ comment: mediaStageFocal, write: false, projectRoot });
    assert.equal(msDry.wrote, false);
    assert.equal(msDry.prop, 'focus');
    assert.equal(msDry.before, '(none)');
    assert.equal(msDry.after, 'focus="32% 24%"');
    const msWet = applyFocalFromComment({ comment: mediaStageFocal, write: true, projectRoot });
    assert.equal(msWet.wrote, true);
    assert.match(readFileSync(pageAbs, 'utf8'), /<MediaStage[\s\S]*?focus="32% 24%"[\s\S]*?\/>/);

    // Updating existing focus on MediaStage
    const msUpdate = applyFocalFromComment({
      comment: { ...mediaStageFocal, focalSpec: { focus: '40% 20%', x: 40, y: 20, component: 'MediaStage' } },
      write: true,
      projectRoot,
    });
    assert.equal(msUpdate.before, 'focus="32% 24%"');
    assert.equal(msUpdate.after, 'focus="40% 20%"');
    assert.match(readFileSync(pageAbs, 'utf8'), /focus="40% 20%"/);

    // ResponsiveImage update
    const riRes = applyFocalFromComment({
      comment: { id: 'c-4', kind: 'focal', source: { file: pageRel, line: 19 }, focalSpec: { focus: '65% 30%', x: 65, y: 30, component: 'ResponsiveImage' } },
      write: true,
      projectRoot,
    });
    assert.equal(riRes.prop, 'focus');
    assert.match(readFileSync(pageAbs, 'utf8'), /<ResponsiveImage src="\/a\.jpg" alt="One" focus="65% 30%" \/>/);

    // Card update (existing imageFocus) & Card insert (no imageFocus yet)
    const cardUpdate = applyFocalFromComment({
      comment: { id: 'c-5', kind: 'focal', source: { file: pageRel, line: 20 }, focalSpec: { focus: '25% 40%', x: 25, y: 40, component: 'Card' } },
      write: true,
      projectRoot,
    });
    assert.equal(cardUpdate.prop, 'imageFocus');
    assert.match(readFileSync(pageAbs, 'utf8'), /<Card title="First" image="\/b\.jpg" imageFocus="25% 40%" \/>/);

    const cardInsert = applyFocalFromComment({
      comment: { id: 'c-6', kind: 'focal', source: { file: pageRel, line: 21 }, focalSpec: { focus: '70% 15%', x: 70, y: 15, component: 'Card' } },
      write: true,
      projectRoot,
    });
    assert.equal(cardInsert.before, '(none)');
    assert.match(readFileSync(pageAbs, 'utf8'), /<Card title="Second" image="\/c\.jpg" imageFocus="70% 15%" \/>/);

    // Focal refusals: dynamic expression, unsupported component, ambiguous without line, out-of-root
    assert.throws(() => applyFocalFromComment({
      comment: { id: 'c-dyn', kind: 'focal', source: { file: pageRel, line: 22 }, focalSpec: { focus: '50% 25%', x: 50, y: 25, component: 'Card' } },
      projectRoot,
    }), /dynamic expression/);
    assert.throws(() => applyFocalFromComment({
      comment: { id: 'c-unsup', kind: 'focal', source: { file: pageRel, line: 11 }, focalSpec: { focus: '50% 25%', x: 50, y: 25, component: 'PhotoSet' } },
      projectRoot,
    }), /not supported/);
    assert.throws(() => applyFocalFromComment({
      comment: { id: 'c-amb', kind: 'focal', source: { file: pageRel }, focalSpec: { focus: '50% 25%', x: 50, y: 25, component: 'Card' } },
      projectRoot,
    }), /pass --line/);
    assert.throws(() => applyFocalFromComment({
      comment: { id: 'c-oob', kind: 'focal', source: { file: outsideFile, line: 1 }, focalSpec: { focus: '50% 25%', x: 50, y: 25, component: 'MediaStage' } },
      projectRoot,
    }), /outside project root/);

    // 4. End-to-end CLI `apply-copy --write --resolve` and `apply-focal --write --resolve`
    const cliStore = emptyStore();
    cliStore.nextId = 3;
    cliStore.comments = [
      {
        id: 'c-1',
        kind: 'copy',
        status: 'open',
        page: '/',
        selector: 'h1',
        createdAt: '2026-12-28T00:00:00.000Z',
        updatedAt: '2026-12-28T00:00:00.000Z',
        replies: [],
        source: { file: pageRel, line: 9 },
        copyChanges: [{ selector: 'h1', before: 'Sharper headline', after: 'Final headline' }],
      },
      {
        id: 'c-2',
        kind: 'focal',
        status: 'open',
        page: '/',
        selector: '.card img',
        createdAt: '2026-12-28T00:00:00.000Z',
        updatedAt: '2026-12-28T00:00:00.000Z',
        replies: [],
        source: { file: pageRel, line: 20 },
        focalSpec: { focus: '15% 35%', x: 15, y: 35, component: 'Card' },
      },
    ];
    writeStore(storePath, cliStore);

    const outCopy = execFileSync(process.execPath, [SCRIPT, 'apply-copy', 'c-1', '--store', storePath, '--write', '--resolve'], { cwd: projectRoot, encoding: 'utf8' });
    assert.match(outCopy, /\[UPDATED\]/);
    assert.match(outCopy, /c-1: open -> resolved/);
    const outFocal = execFileSync(process.execPath, [SCRIPT, 'apply-focal', 'c-2', '--store', storePath, '--write', '--resolve'], { cwd: projectRoot, encoding: 'utf8' });
    assert.match(outFocal, /\[UPDATED\]/);
    assert.match(outFocal, /c-2: open -> resolved/);
    const postCliStore = readStore(storePath);
    assert.equal(postCliStore.comments[0].status, 'resolved');
    assert.equal(postCliStore.comments[1].status, 'resolved');
    assert.ok(postCliStore.lastResolvedAt);
    assert.match(readFileSync(pageAbs, 'utf8'), /<h1>Final headline<\/h1>/);
    assert.match(readFileSync(pageAbs, 'utf8'), /imageFocus="15% 35%"/);

    // 5. Multi-scope apply-token --scope <theme|dark|light|root>
    const globalCss = path.join(projectRoot, 'src', 'styles', 'global.css');
    writeFileSync(globalCss, [
      '/* Commented token ignored: --color-page: #000000; */',
      '@theme static {',
      '  --color-page: oklch(99% 0.004 250);',
      '  --color-surface: oklch(100% 0 0);',
      '  --color-text: oklch(24% 0.02 260);',
      '}',
      '@layer base {',
      '  :root {',
      '    --color-link: var(--color-action);',
      '  }',
      '  [data-surface="dark"] {',
      '    --color-surface: oklch(18% 0.02 260);',
      '    --color-text: oklch(96% 0.005 250);',
      '    --color-link: var(--color-focus-on-dark);',
      '  }',
      '  [data-surface="light"] {',
      '    --color-surface: oklch(100% 0 0);',
      '    --color-text: oklch(24% 0.02 260);',
      '    --color-link: var(--color-action);',
      '  }',
      '  [data-ground] {',
      '    --color-surface: var(--ground-bg);',
      '    --color-text: var(--ground-text);',
      '    --color-link: var(--ground-link);',
      '  }',
      '  :where(html, [data-surface="dark"], [data-surface="light"], [data-ground]) {',
      '    --color-elevated: color-mix(in oklch, var(--color-surface) 93%, var(--color-text) 7%);',
      '  }',
      '  :where(html[data-surface="dark"]) {',
      '    --color-page: color-mix(in oklch, var(--color-surface) 82%, black 18%);',
      '  }',
      '  :where(html[data-surface="light"]) {',
      '    --color-page: color-mix(in oklch, var(--color-surface) 98%, var(--color-text) 2%);',
      '  }',
      '}',
      '',
    ].join('\n'), 'utf8');

    // Unscoped multi-occurrence token refuses with available scopes hint
    assert.throws(
      () => applyTokenToCssFile({ filePath: globalCss, varName: '--color-page', value: '#111' }),
      /appears 3 times.*theme.*dark.*light/,
    );
    // Scoped updates target each exact block deterministically
    const tTheme = applyTokenToCssFile({ filePath: globalCss, varName: '--color-page', value: '#faf8f5', scope: 'theme', write: true });
    assert.equal(tTheme.scope, 'theme');
    assert.equal(tTheme.before, 'oklch(99% 0.004 250)');
    const tDarkPage = applyTokenToCssFile({ filePath: globalCss, varName: '--color-page', value: '#0c0d10', scope: 'dark', write: true });
    assert.equal(tDarkPage.scope, 'dark');
    const tDarkSurf = applyTokenToCssFile({ filePath: globalCss, varName: '--color-surface', value: '#16181e', scope: 'dark', write: true });
    assert.equal(tDarkSurf.scope, 'dark');
    const tLightText = applyTokenToCssFile({ filePath: globalCss, varName: '--color-text', value: '#18181b', scope: 'light', write: true });
    assert.equal(tLightText.scope, 'light');
    const tRootLink = applyTokenToCssFile({ filePath: globalCss, varName: '--color-link', value: '#0f766e', scope: 'root', write: true });
    assert.equal(tRootLink.scope, 'root');
    const updatedCss = readFileSync(globalCss, 'utf8');
    assert.match(updatedCss, /@theme static \{[\s\S]*?--color-page: #faf8f5;/);
    assert.match(updatedCss, /:where\(html\[data-surface="dark"\]\) \{[\s\S]*?--color-page: #0c0d10;/);
    assert.match(updatedCss, /\[data-surface="dark"\] \{[\s\S]*?--color-surface: #16181e;/);
    assert.match(updatedCss, /\[data-surface="light"\] \{[\s\S]*?--color-text: #18181b;/);
    assert.match(updatedCss, /:root \{[\s\S]*?--color-link: #0f766e;/);
    // [data-ground] and comments untouched
    assert.match(updatedCss, /\[data-ground\] \{[\s\S]*?--color-surface: var\(--ground-bg\);/);
    assert.match(updatedCss, /\/\* Commented token ignored: --color-page: #000000; \*\//);

    // Missing scope error lists available scopes
    assert.throws(
      () => applyTokenToCssFile({ filePath: globalCss, varName: '--color-page', value: '#fff', scope: 'root' }),
      /not found in scope "root".*available scopes:/,
    );

    // 6. formatText fast-path guide hints for copy, focal, and tune
    const formatted = formatText([
      {
        id: 'c-10',
        kind: 'copy',
        status: 'open',
        page: '/',
        selector: 'h1',
        source: { file: 'src/pages/index.astro', line: 9 },
        copyChanges: [{ selector: 'h1', before: 'A', after: 'B' }],
      },
      {
        id: 'c-11',
        kind: 'focal',
        status: 'open',
        page: '/',
        selector: '.card img',
        source: { file: 'src/pages/index.astro', line: 20 },
        focalSpec: { focus: '30% 20%', x: 30, y: 20, component: 'Card' },
      },
      {
        id: 'c-12',
        kind: 'tune',
        status: 'open',
        page: '/',
        selector: ':root',
        tunerChanges: [
          { target: ':root', property: '--color-page', before: '#fff', after: '#f5f2eb' },
          { target: '[data-surface="dark"]', property: '--color-surface', before: '#111', after: '#18181b' },
        ],
      },
      {
        id: 'c-13',
        kind: 'focal',
        status: 'open',
        page: '/',
        selector: '.photo-set img',
        focalSpec: { focus: '40% 40%', x: 40, y: 40, component: 'PhotoSet' },
      },
    ]);
    assert.match(formatted, /apply-copy c-10 --write --resolve/);
    assert.match(formatted, /set imageFocus="30% 20%" on this Card — fast-path: npm run design:review -- apply-focal c-11 --write --resolve/);
    assert.match(formatted, /apply-token --var --color-page --value "#f5f2eb" --file src\/styles\/global\.css --scope theme --write/);
    assert.match(formatted, /apply-token --var --color-surface --value "#18181b" --file src\/styles\/global\.css --scope dark --write/);
    assert.doesNotMatch(formatted, /apply-focal c-13/);

    // 7. Regression guards: apply-copy skips frontmatter/attributes/script/expressions/substrings, checks distance, preserves CRLF
    const guardPageRel = 'src/pages/guards.astro';
    const guardPageAbs = path.join(projectRoot, guardPageRel);
    const spacerLines = Array.from({ length: 45 }, () => '  <div class="spacer"></div>');
    writeFileSync(guardPageAbs, [
      '---',
      'import WorkCard from "../components/Card.astro";',
      'const heading = getHeading();',
      '---',
      '<section id="Pricing">',
      '  <p>Static top note</p>',
      '  <p>Starting soon</p>',
      '  <!-- Commented Work -->',
      '  <script>const label = "ScriptWord";</script>',
      '  <style>/* StyleWord */</style>',
      '  <h2>{heading}</h2>',
      ...spacerLines,
      '  <h3>{dynamicHeading}</h3>',
      '</section>',
      '',
    ].join('\n'), 'utf8');
    // Refuses frontmatter import collision
    assert.throws(
      () => applyCopyFromComment({
        comment: { id: 'cg-1', kind: 'copy', source: { file: guardPageRel, line: 11 }, copyChanges: [{ selector: 'h2', before: 'Work', after: 'Projects' }] },
        write: true, projectRoot,
      }),
      /not found/,
    );
    // Refuses substring inside word ("Start" inside "Starting")
    assert.throws(
      () => applyCopyFromComment({
        comment: { id: 'cg-2', kind: 'copy', source: { file: guardPageRel, line: 11 }, copyChanges: [{ selector: 'h2', before: 'Start', after: 'Begin' }] },
        write: true, projectRoot,
      }),
      /not found/,
    );
    // Refuses HTML attribute interior (id="Pricing")
    assert.throws(
      () => applyCopyFromComment({
        comment: { id: 'cg-3', kind: 'copy', source: { file: guardPageRel, line: 11 }, copyChanges: [{ selector: 'h2', before: 'Pricing', after: 'Plans' }] },
        write: true, projectRoot,
      }),
      /not found/,
    );
    // Refuses script/style/JSX expression/HTML comment interiors
    for (const needle of ['ScriptWord', 'StyleWord', 'heading']) {
      assert.throws(
        () => applyCopyFromComment({
          comment: { id: 'cg-4', kind: 'copy', source: { file: guardPageRel, line: 11 }, copyChanges: [{ selector: 'h2', before: needle, after: 'Replaced' }] },
          write: true, projectRoot,
        }),
        /not found/,
      );
    }
    // Refuses single occurrence far from source.line (>40 lines away)
    assert.throws(
      () => applyCopyFromComment({
        comment: { id: 'cg-5', kind: 'copy', source: { file: guardPageRel, line: 58 }, copyChanges: [{ selector: 'h3', before: 'Static top note', after: 'New note' }] },
        write: true, projectRoot,
      }),
      /far from line 58/,
    );

    // Windows CRLF multi-line copy and focal preserve \r\n with zero bare \n
    const crlfRel = 'src/pages/crlf.astro';
    const crlfAbs = path.join(projectRoot, crlfRel);
    writeFileSync(crlfAbs, [
      '<section>',
      '  <p>Line one',
      'Line two</p>',
      '  <MediaStage',
      '    src={hero}',
      '    alt="Hero"',
      '  />',
      '  <Card title="Tight"',
      '  />',
      '</section>',
      '',
    ].join('\r\n'), 'utf8');
    applyCopyFromComment({
      comment: { id: 'cg-6', kind: 'copy', source: { file: crlfRel, line: 2 }, copyChanges: [{ selector: 'p', before: 'Line one\nLine two', after: 'First\nSecond' }] },
      write: true, projectRoot,
    });
    applyFocalFromComment({
      comment: { id: 'cg-7', kind: 'focal', source: { file: crlfRel, line: 4 }, focalSpec: { focus: '20% 30%', x: 20, y: 30, component: 'MediaStage' } },
      write: true, projectRoot,
    });
    applyFocalFromComment({
      comment: { id: 'cg-8', kind: 'focal', source: { file: crlfRel, line: 9 }, focalSpec: { focus: '35% 45%', x: 35, y: 45, component: 'Card' } },
      write: true, projectRoot,
    });
    const crlfResult = readFileSync(crlfAbs, 'utf8');
    assert.equal(/[^\r]\n/.test(crlfResult), false, 'CRLF file must keep CRLF line endings with zero bare LF');
    assert.match(crlfResult, /First\r\nSecond/);
    assert.match(crlfResult, /\r\n    focus="20% 30%"\r\n  \/>/);
    assert.match(crlfResult, /\r\n    imageFocus="35% 45%"\r\n  \/>/);

    // 8. Component-definition focal guard & formatText caller hint
    mkdirSync(path.join(projectRoot, 'src', 'components'), { recursive: true });
    writeFileSync(path.join(projectRoot, 'src', 'components', 'MediaStage.astro'), '<div class="media-stage"><slot /></div>\n', 'utf8');
    const selfFocalComment = {
      id: 'c-14',
      kind: 'focal',
      status: 'open',
      page: '/',
      selector: '.media-stage img',
      source: { file: 'src/components/MediaStage.astro', line: 1 },
      focalSpec: { focus: '25% 35%', x: 25, y: 35, component: 'MediaStage' },
    };
    const selfFocalText = formatText([selfFocalComment]);
    assert.match(selfFocalText, /apply-focal c-14 --file <caller\.astro> --line <n> --write --resolve/);
    assert.throws(
      () => applyFocalFromComment({ comment: selfFocalComment, write: false, projectRoot }),
      /Refusing to edit component definition/,
    );

    // 9. CLI --write on already-matching value reports [UNCHANGED] instead of [DRY-RUN]
    const outUnchangedFocal = execFileSync(process.execPath, [SCRIPT, 'apply-focal', 'c-2', '--store', storePath, '--write'], { cwd: projectRoot, encoding: 'utf8' });
    assert.match(outUnchangedFocal, /\[UNCHANGED\]/);
    const outUnchangedToken = execFileSync(process.execPath, [SCRIPT, 'apply-token', '--var', '--color-link', '--value', '#0f766e', '--file', globalCss, '--scope', 'root', '--write'], { cwd: projectRoot, encoding: 'utf8' });
    assert.match(outUnchangedToken, /\[UNCHANGED\]/);

    // 10. CSS scanner handles @supports (--token: ...) prelude and ignores descendant dark selectors + real repo global.css
    const edgeCss = path.join(projectRoot, 'src', 'styles', 'edge.css');
    writeFileSync(edgeCss, [
      '@layer base {',
      '  @supports (--color-page: oklch(99% 0 0)) {',
      '    :root { --color-page: #ffffff; }',
      '  }',
      '  [data-surface="dark"] {',
      '    --color-surface: #111114;',
      '  }',
      '  [data-surface="dark"] .card {',
      '    --color-surface: #222228;',
      '  }',
      '}',
      '',
    ].join('\n'), 'utf8');
    const supRes = applyTokenToCssFile({ filePath: edgeCss, varName: '--color-page', value: '#faf8f5', scope: 'root', write: true });
    assert.equal(supRes.before, '#ffffff');
    assert.match(readFileSync(edgeCss, 'utf8'), /@supports \(--color-page: oklch\(99% 0 0\)\)/);
    const descRes = applyTokenToCssFile({ filePath: edgeCss, varName: '--color-surface', value: '#18181b', scope: 'dark', write: true });
    assert.equal(descRes.before, '#111114');
    assert.match(readFileSync(edgeCss, 'utf8'), /\[data-surface="dark"\] \.card \{\n    --color-surface: #222228;/);

    // Real repository src/styles/global.css multi-scope tokens resolve uniquely in dry-run
    const repoGlobalCss = path.resolve(path.dirname(SCRIPT), '..', 'src', 'styles', 'global.css');
    for (const [varName, scopes] of [
      ['--color-page', ['theme', 'dark', 'light']],
      ['--color-surface', ['theme', 'dark', 'light']],
      ['--color-text', ['theme', 'dark', 'light']],
      ['--color-link', ['root', 'dark', 'light']],
    ]) {
      for (const scope of scopes) {
        const dryRes = applyTokenToCssFile({ filePath: repoGlobalCss, varName, value: '#112233', scope, write: false });
        assert.equal(dryRes.scope, scope);
        assert.equal(dryRes.wrote, false);
        assert.ok(dryRes.before.length > 0);
      }
    }
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
    rmSync(outsideDir, { recursive: true, force: true });
  }
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('browser: Feature #5 — Blind Multi-Grammar A/B/C Remixing (auto-dealt grammars, unlabeled Blind pills/strips, 3-up live section comparison at 1440/390, Reveal labels, and Keep from 3-up)', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-f5-browser-'));
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(path.dirname(storePath), { recursive: true });
    writeFileSync(
      path.join(dir, 'index.html'),
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
        body{margin:0;font-family:system-ui,sans-serif;background:#fafaf9;color:#18181b}
        section{padding:64px 32px}
        #hero{background:#18181b;color:#f4f4f5;min-height:300px}
        #services{background:#f5f5f4;min-height:320px}
      </style></head><body><main>
        <section id="hero" aria-label="Hero"><h1>Atelier North</h1><p>Architectural woodwork.</p></section>
        <section id="services" aria-label="Services"><h2>Services</h2><p>Custom staircases and joinery.</p></section>
      </main></body></html>`,
    );

    const server = createReviewServer({ dir, projectRoot: dir, port: 0, store: storePath, noCapture: true });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const context = await browser.newContext({ viewport: { width: 1360, height: 840 } });
      const page = await context.newPage();
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
      page.on('response', (res) => { if (res.status() >= 400 && !res.url().includes('favicon')) badResponses.push(`${res.status()} ${res.url()}`); });

      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('services')));

      // 1. Trigger + Add section -> Generate now and verify 3 divergent design:layout grammars are auto-dealt
      await page.click('#tab-layers');
      await page.waitForSelector('#add-section-btn');
      await page.click('#add-section-btn');
      await page.waitForSelector('#insert-composer:not([hidden])');
      await page.click('#insert-submit');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card[data-kind="insert"]').length === 1);
      const afterInsertStore = readStore(storePath);
      const insComment = afterInsertStore.comments.find((c) => c.kind === 'insert');
      assert.equal(insComment.layoutGrammars?.length, 3, 'Generate now in + Add section must deal 3 divergent grammars');
      assert.equal(new Set(insComment.layoutGrammars.map((g) => g.part)).size, 3);

      // 2. Publish 3 variants (A/B/C) with grammar tags for #services
      publishVariant({
        storeDir: path.dirname(storePath),
        id: 'r-services',
        key: 'a',
        label: 'Secret Split A',
        summary: 'Editorial split ledger rationale',
        grammar: 'offset',
        route: '/',
        sectionSelector: '#services',
        sectionLabel: 'Services',
        html: '<section class="rmx-svc-a" style="background:#0f172a;color:#f8fafc;padding:48px"><h2>Services Option Alpha</h2></section>',
        css: '.rmx-svc-a { min-height: 220px; }',
      });
      publishVariant({
        storeDir: path.dirname(storePath),
        id: 'r-services',
        key: 'b',
        label: 'Secret Asymmetric B',
        summary: 'Cantilevered proof rationale',
        grammar: 'inlay',
        route: '/',
        sectionSelector: '#services',
        sectionLabel: 'Services',
        html: '<section class="rmx-svc-b" style="background:#14532d;color:#f0fdf4;padding:48px"><h2>Services Option Beta</h2></section>',
        css: '.rmx-svc-b { min-height: 220px; }',
      });
      publishVariant({
        storeDir: path.dirname(storePath),
        id: 'r-services',
        key: 'c',
        label: 'Secret Cardless C',
        summary: 'Ruled typographic rows rationale',
        grammar: 'ledger',
        route: '/',
        sectionSelector: '#services',
        sectionLabel: 'Services',
        html: '<section class="rmx-svc-c" style="background:#4c1d95;color:#f5f3ff;padding:48px"><h2>Services Option Gamma</h2></section>',
        css: '.rmx-svc-c { min-height: 220px; }',
      });

      // Open Remix tab -> Blind mode must default ON for 3-variant remix, hiding all secret labels & summaries
      await page.click('#tab-remix');
      await page.waitForSelector('#variant-bar:not([hidden])');
      await page.waitForSelector('#variant-tools:not([hidden])');
      assert.equal(await page.locator('#variant-blind-toggle').getAttribute('aria-pressed'), 'true');
      const blindPills = await page.locator('#variant-pills button').allTextContents();
      assert.deepEqual(blindPills, ['Current', 'A', 'B', 'C'], 'Blind mode must show only Current | A | B | C');
      const blindPillTitles = await page.locator('#variant-pills button[data-variant-key]').evaluateAll((els) => els.map((e) => e.title));
      assert.deepEqual(blindPillTitles, ['Candidate A', 'Candidate B', 'Candidate C'], 'Blind mode tooltips must not leak variant labels');
      const blindSummary = await page.locator('#variant-summary').innerText();
      assert.doesNotMatch(blindSummary, /Secret|ledger|Cantilevered|Cardless/i);

      // Click A in Blind mode -> swaps live DOM across Dual panes without leaking label
      await page.click('#variant-pills button[data-variant-key="a"]');
      await page.waitForFunction(() => Boolean(document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('[data-br-variant="r-services:a"]')));
      assert.doesNotMatch(await page.locator('#variant-summary').innerText(), /Secret|Editorial split/i);

      // 3. Open 3-up Live Section Comparison Stage
      await page.click('#variant-compare-btn');
      await page.waitForSelector('#remix-compare-stage:not([hidden])');
      await page.waitForFunction(() => document.querySelectorAll('#remix-compare-grid .remix-compare-col').length === 3);

      // Verify all 3 live iframes mount their distinct A/B/C variants side by side
      await page.waitForFunction(() => {
        const cols = Array.from(document.querySelectorAll('#remix-compare-grid .remix-compare-col'));
        if (cols.length !== 3) return false;
        return cols.every((col) => {
          const k = col.dataset.variantKey;
          return Boolean(col.querySelector('iframe')?.contentDocument?.querySelector(`[data-br-variant="r-services:${k}"]`));
        });
      });

      // Confirm Blind mode hides labels, grammar badges, and footers in 3-up view
      const blind3UpText = await page.locator('#remix-compare-grid').innerText();
      assert.doesNotMatch(blind3UpText, /Secret Split|Secret Asymmetric|Secret Cardless|offset|inlay|ledger|rationale/i);

      // Switch 3-up width toggle to 390px and back to 1440px cleanly
      await page.click('#remix-compare-w390');
      assert.equal(await page.locator('#remix-compare-w390').getAttribute('aria-pressed'), 'true');
      const w390 = await page.locator('#remix-compare-grid iframe').first().evaluate((el) => el.style.width);
      assert.equal(w390, '390px');
      await page.click('#remix-compare-w1440');
      const w1440 = await page.locator('#remix-compare-grid iframe').first().evaluate((el) => el.style.width);
      assert.equal(w1440, '1440px');

      // Verify 3-up Include Current adds Current column alongside A/B/C, then toggle back off
      await page.click('#remix-compare-current');
      await page.waitForFunction(() => document.querySelectorAll('#remix-compare-grid .remix-compare-col').length === 4);
      assert.equal(await page.locator('.remix-compare-col[data-variant-key="current"]').count(), 1);
      await page.click('#remix-compare-current');
      await page.waitForFunction(() => document.querySelectorAll('#remix-compare-grid .remix-compare-col').length === 3);

      // Reveal labels in 3-up view -> labels, summaries, and grammar tags appear without reloading iframes
      await page.evaluate(() => { document.querySelector('#remix-compare-grid iframe').dataset.alive = 'yes'; });
      await page.click('#remix-compare-blind');
      assert.equal(await page.locator('#remix-compare-blind').getAttribute('aria-pressed'), 'false');
      const revealedText = await page.locator('#remix-compare-grid').innerText();
      assert.match(revealedText, /Secret Split A/);
      assert.match(revealedText, /Secret Asymmetric B/);
      assert.match(revealedText, /Secret Cardless C/);
      assert.match(revealedText, /inlay/);
      assert.match(revealedText, /Cantilevered proof rationale/);
      const aliveAfterReveal = await page.evaluate(() => document.querySelector('#remix-compare-grid iframe')?.dataset?.alive);
      assert.equal(aliveAfterReveal, 'yes', 'Toggling Blind/Reveal must not destroy or reload live 3-up iframes');

      // Test "On page" exits 3-up and activates candidate C on live Dual panes, then re-enter 3-up from canvas staging strip
      await page.click('.remix-compare-col[data-variant-key="c"] [data-compare-preview="c"]');
      await page.waitForSelector('#remix-compare-stage', { state: 'hidden' });
      await page.waitForFunction(() => Boolean(document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('[data-br-variant="r-services:c"]')));
      await page.waitForSelector('.remix-strip[data-remix-id="r-services"] button:has-text("3-up")');
      await page.click('.remix-strip[data-remix-id="r-services"] button:has-text("3-up")');
      await page.waitForSelector('#remix-compare-stage:not([hidden])');

      // Zero horizontal overflow in Remix rail with Blind + Compare tools visible
      const remixOverflow = await page.locator('#pane-remix .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(remixOverflow, 0, `Expected 0px horizontal overflow in #pane-remix, got ${remixOverflow}px`);

      // Click Keep B directly from 3-up comparison -> records Keep B, creates Round checkpoint, exits 3-up
      await page.click('.remix-compare-col[data-variant-key="b"] [data-compare-keep="b"]');
      await page.waitForSelector('#remix-compare-stage', { state: 'hidden' });
      const finalStore = readStore(storePath);
      const keepComment = finalStore.comments.find((c) => c.variantDecision?.action === 'keep' && c.variantDecision?.remixId === 'r-services');
      assert.ok(keepComment, 'Keep B from 3-up must record a structured keep decision');
      assert.equal(keepComment.variantDecision.key, 'b');
      assert.equal(finalStore.rounds.length, 1, 'Keep from 3-up must also save a Round checkpoint');

      assert.deepEqual(badResponses, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Feature #7 — Live Photography Focal-Point & Real-Pixel Contrast Inspector (Dual 1440+390 sync, real-pixel FAIL->AAA contrast flip, scrim compositing, CORS taint safety, and Save focal note)', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const { deflateSync } = await import('node:zlib');

    // Build a genuine 200x100 PNG in pure Node: left half bright white (#ffffff), right half dark charcoal (#111111).
    const makeSplitPng = (w, h, leftRgb, rightRgb) => {
      const crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        crcTable[n] = c >>> 0;
      }
      const crc32 = (buf) => {
        let c = 0xffffffff;
        for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
      };
      const chunk = (type, data) => {
        const typeBuf = Buffer.from(type, 'ascii');
        const lenBuf = Buffer.alloc(4);
        lenBuf.writeUInt32BE(data.length, 0);
        const crcBuf = Buffer.alloc(4);
        crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
        return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
      };
      const ihdr = Buffer.alloc(13);
      ihdr.writeUInt32BE(w, 0);
      ihdr.writeUInt32BE(h, 4);
      ihdr[8] = 8; // 8-bit
      ihdr[9] = 2; // RGB
      const raw = Buffer.alloc((w * 3 + 1) * h);
      for (let y = 0; y < h; y++) {
        const rowOff = y * (w * 3 + 1);
        raw[rowOff] = 0;
        for (let x = 0; x < w; x++) {
          const rgb = x < w / 2 ? leftRgb : rightRgb;
          const off = rowOff + 1 + x * 3;
          raw[off] = rgb[0];
          raw[off + 1] = rgb[1];
          raw[off + 2] = rgb[2];
        }
      }
      const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
      return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
    };

    const splitPng = makeSplitPng(240, 100, [250, 250, 250], [16, 18, 22]);
    const corsPng = makeSplitPng(40, 40, [220, 220, 220], [220, 220, 220]);

    // Second loopback server on a distinct port (distinct browser origin, NO CORS headers) to test real tainted canvas!
    const corsServer = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
      res.end(corsPng);
    });
    const corsPort = await listenLoopback(corsServer);

    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-f7-browser-'));
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(path.dirname(storePath), { recursive: true });
    writeFileSync(path.join(dir, 'split-hero.png'), splitPng);
    writeFileSync(
      path.join(dir, 'index.html'),
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
        body { margin: 0; font-family: system-ui, sans-serif; background: #111; color: #fff; }
        .media-stage { position: relative; --stage-focus: 0% 50%; margin-bottom: 32px; }
        .media-stage__picture { width: 320px; height: 260px; overflow: hidden; }
        .media-stage__picture img { width: 100%; height: 100%; object-fit: cover; object-position: var(--stage-focus, 50% 50%); display: block; }
        .media-stage__words { position: absolute; left: 16px; bottom: 16px; z-index: 2; }
        .media-stage__words h1 { margin: 0; font-size: 32px; color: #ffffff; }
        #scrim-stage .media-stage__words { inset: 0; left: 0; bottom: 0; display: flex; align-items: flex-end; padding: 16px; background-image: linear-gradient(to top, rgba(10, 12, 16, 0.88) 0%, rgba(10, 12, 16, 0.72) 100%); }
        #cors-box { position: relative; width: 220px; height: 160px; margin-top: 24px; }
        #cors-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
        #cors-box p { position: absolute; left: 12px; bottom: 12px; margin: 0; color: #ffffff; font-size: 18px; }
        .photo-set__frame { display: block; width: 220px; height: 160px; margin-top: 24px; overflow: hidden; }
        .photo-set__frame img { width: 100%; height: 100%; object-fit: cover; object-position: var(--photo-focus, 50% 50%); display: block; }
      </style></head><body><main>
        <section id="hero" aria-label="Hero">
          <div class="media-stage" id="bright-stage" data-scrim="none">
            <div class="media-stage__picture"><img id="hero-img" src="/split-hero.png" data-original-src="/split-hero.png" alt="Split sky and shadow"></div>
            <div class="media-stage__words"><h1>Alpine Ridge</h1></div>
          </div>
        </section>
        <section id="scrimmed" aria-label="Scrimmed">
          <div class="media-stage" id="scrim-stage" data-scrim="bottom">
            <div class="media-stage__picture"><img id="scrim-img" src="/split-hero.png" alt="Scrimmed photo"></div>
            <div class="media-stage__words"><h1>Readable Scrim</h1></div>
          </div>
        </section>
        <section id="external" aria-label="External">
          <div id="cors-box">
            <img id="cors-img" src="http://127.0.0.1:${corsPort}/remote.png" alt="Cross origin photo">
            <p>Remote overlay</p>
          </div>
          <span class="photo-set__frame" id="pset-frame"><img id="pset-img" src="/split-hero.png" alt="PhotoSet sample"></span>
        </section>
      </main></body></html>`,
    );

    const server = createReviewServer({ dir, projectRoot: dir, port: 0, store: storePath, noCapture: true });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const context = await browser.newContext({ viewport: { width: 1360, height: 840 } });
      const page = await context.newPage();
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
      page.on('response', (res) => { if (res.status() >= 400 && !res.url().includes('favicon')) badResponses.push(`${res.status()} ${res.url()}`); });

      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => {
        const dImg = document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('hero-img');
        const pImg = document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('hero-img');
        return Boolean(dImg?.complete && dImg.naturalWidth > 0 && pImg?.complete && pImg.naturalWidth > 0);
      });

      // Contextual check: focal card stays hidden before picking a photo and no extra permanent top-bar button was added
      assert.equal(await page.locator('#focal-card').isHidden(), true);

      // 1. Trigger via Inspect -> Focal point & contrast and click the bright MediaStage hero photo in 1440px pane
      await page.click('#inspect-btn');
      await page.click('#inspect-focal-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
      const deskImgBox = await page.frameLocator('#dual-frame-desktop').locator('#hero-img').boundingBox();
      await page.mouse.click(deskImgBox.x + deskImgBox.width / 2, deskImgBox.y + deskImgBox.height / 2);

      // Contextual focal card opens in Tune with MediaStage badge and real-pixel FAIL + scrim warning (white text over #fafafa left half!)
      await page.waitForSelector('#focal-card:not([hidden])');
      assert.equal(await page.locator('#focal-comp-badge').innerText(), 'MediaStage');
      await page.waitForSelector('#focal-scrim-warn:not([hidden])');
      assert.equal(await page.locator('#focal-contrast-status').getAttribute('data-level'), 'warn');
      assert.match(await page.locator('#focal-scrim-warn').innerText(), /Scrim needed/i);

      // 2. Slide focal point X to 100% (dark charcoal right half) and Y to 24% -> BOTH 1440px and 390px update LIVE and contrast flips to PASS!
      await page.evaluate(() => {
        const fx = document.getElementById('focal-x');
        const fy = document.getElementById('focal-y');
        fx.value = '100';
        fx.dispatchEvent(new Event('input', { bubbles: true }));
        fy.value = '24';
        fy.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForFunction(() => document.getElementById('focal-contrast-status')?.dataset?.level === 'ok');
      assert.equal(await page.locator('#focal-coord').innerText(), 'focus="100% 24%"');
      assert.equal(await page.locator('#focal-scrim-warn').isHidden(), true, 'Moving dark pixels behind white text must clear the scrim warning');

      const bothPositions = await page.evaluate(() => {
        const dImg = document.getElementById('dual-frame-desktop').contentDocument.getElementById('hero-img');
        const pImg = document.getElementById('dual-frame-phone').contentDocument.getElementById('hero-img');
        const dHost = document.getElementById('dual-frame-desktop').contentDocument.getElementById('bright-stage');
        const pHost = document.getElementById('dual-frame-phone').contentDocument.getElementById('bright-stage');
        return {
          deskPos: dImg.style.objectPosition,
          phonePos: pImg.style.objectPosition,
          deskVar: dHost.style.getPropertyValue('--stage-focus').trim(),
          phoneVar: pHost.style.getPropertyValue('--stage-focus').trim(),
        };
      });
      assert.equal(bothPositions.deskPos, '100% 24%');
      assert.equal(bothPositions.phonePos, '100% 24%', 'Phone 390px pane must update object-position simultaneously');
      assert.equal(bothPositions.deskVar, '100% 24%');
      assert.equal(bothPositions.phoneVar, '100% 24%');

      // 3. Set exact 38% 24% and click Save focal note -> structured kind:"focal" note persisted and formatted for agent
      await page.evaluate(() => {
        const fx = document.getElementById('focal-x');
        fx.value = '38';
        fx.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.equal(await page.locator('#focal-coord').innerText(), 'focus="38% 24%"');
      await page.click('#focal-save');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card[data-kind="focal"]').length === 1);
      const listOut = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
      assert.match(listOut, /focal:\s+focus="38% 24%" \(was 0% 50%\) \[MediaStage\]/);

      // 4. Test Tune -> Pick element on scrimmed MediaStage (left white half, but WITH dark linear-gradient scrim!) -> PASS (no false scrim alarm!)
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state?.tunePickMode === true);
      const scrimBox = await page.frameLocator('#dual-frame-desktop').locator('#scrim-img').boundingBox();
      await page.mouse.click(scrimBox.x + scrimBox.width / 2, scrimBox.y + scrimBox.height / 2);
      await page.waitForFunction(() => document.getElementById('focal-card-title')?.textContent?.includes('scrim-stage'));
      await page.waitForFunction(() => document.getElementById('focal-contrast-status')?.dataset?.level === 'ok');
      assert.equal(await page.locator('#focal-scrim-warn').isHidden(), true, 'CSS linear-gradient scrim must be composited so dark scrim does not trigger false warning');

      // 5. Test real cross-origin tainted image -> graceful CORS message, zero pageerror/console.error, focal positioning still works!
      await page.click('#inspect-btn');
      await page.click('#inspect-focal-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
      const corsBox = await page.frameLocator('#dual-frame-desktop').locator('#cors-img').boundingBox();
      await page.mouse.click(corsBox.x + corsBox.width / 2, corsBox.y + corsBox.height / 2);
      await page.waitForFunction(() => document.getElementById('focal-contrast-status')?.dataset?.level === 'tainted');
      assert.match(await page.locator('#focal-contrast-list').innerText(), /Cross-origin/i);
      await page.evaluate(() => {
        const fx = document.getElementById('focal-x');
        fx.value = '65';
        fx.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const corsPos = await page.evaluate(() => document.getElementById('dual-frame-desktop').contentDocument.getElementById('cors-img').style.objectPosition);
      assert.equal(corsPos, '65% 50%', 'Focal point positioning must still work live on cross-origin images');

      // 6. Test PhotoSet (--photo-focus) + rail focal pad drag + Reset + Escape cleanup + zero rail overflow
      await page.click('#inspect-btn');
      await page.click('#inspect-focal-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
      const psetBox = await page.frameLocator('#dual-frame-desktop').locator('#pset-img').boundingBox();
      await page.mouse.click(psetBox.x + psetBox.width / 2, psetBox.y + psetBox.height / 2);
      await page.waitForFunction(() => document.getElementById('focal-comp-badge')?.textContent === 'PhotoSet');
      const padBox = await page.locator('#focal-pad').boundingBox();
      await page.mouse.move(padBox.x + padBox.width * 0.25, padBox.y + padBox.height * 0.75);
      await page.mouse.down();
      await page.mouse.move(padBox.x + padBox.width * 0.2, padBox.y + padBox.height * 0.8, { steps: 2 });
      await page.mouse.up();
      const psetVars = await page.evaluate(() => ({
        desk: document.getElementById('dual-frame-desktop').contentDocument.getElementById('pset-frame').style.getPropertyValue('--photo-focus').trim(),
        phone: document.getElementById('dual-frame-phone').contentDocument.getElementById('pset-frame').style.getPropertyValue('--photo-focus').trim(),
      }));
      assert.equal(psetVars.desk, psetVars.phone, 'PhotoSet --photo-focus must sync across 1440px and 390px on pad drag');
      assert.notEqual(psetVars.desk, '50% 50%');

      await page.click('#focal-reset');
      assert.equal(await page.locator('#focal-coord').innerText(), 'focus="50% 50%"');
      const tuneOverflow = await page.locator('#pane-design .rail-scroll').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
      assert.equal(tuneOverflow, 0, `Expected 0px horizontal overflow in #pane-design with focal card open, got ${tuneOverflow}px`);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#focal-card', { state: 'hidden' });

      assert.deepEqual(badResponses, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      corsServer.closeAllConnections?.();
      corsServer.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Feature #5 & #7 edge cases — 3-up Keep snapshot captures kept variant HTML, multi-remix #variant-select switch & 390 refocus, scaled in-iframe focal drag + iframe Escape, and pointer-events:none / ::after / horizontal / opacity scrims', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const { deflateSync } = await import('node:zlib');
    const makeSolidPng = (width, height, r, g, b) => {
      const crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        crcTable[n] = c >>> 0;
      }
      const crc32 = (buf) => {
        let c = 0xffffffff;
        for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
      };
      const chunk = (type, data) => {
        const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
        const tb = Buffer.from(type, 'ascii');
        const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([tb, data])), 0);
        return Buffer.concat([len, tb, data, crc]);
      };
      const ihdr = Buffer.alloc(13);
      ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
      const raw = Buffer.alloc(height * (1 + width * 4));
      for (let y = 0; y < height; y++) {
        const row = y * (1 + width * 4);
        raw[row] = 0;
        for (let x = 0; x < width; x++) {
          const p = row + 1 + x * 4;
          raw[p] = r; raw[p + 1] = g; raw[p + 2] = b; raw[p + 3] = 255;
        }
      }
      return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', ihdr),
        chunk('IDAT', deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0)),
      ]);
    };

    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-f57-edge-'));
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(path.dirname(storePath), { recursive: true });
    writeFileSync(path.join(dir, 'white.png'), makeSolidPng(400, 240, 250, 250, 250));
    writeFileSync(
      path.join(dir, 'index.html'),
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
        body { margin: 0; font-family: system-ui, sans-serif; background: #111; color: #fff; }
        .grid-top { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; padding: 24px; }
        @media (max-width: 600px) { .grid-top { grid-template-columns: 1fr; } }
        .tall-card { height: 280px; background: #1e293b; border-radius: 8px; padding: 16px; }
        section { padding: 24px; }
        .photo-wrap { position: relative; width: 320px; height: 220px; overflow: hidden; margin-bottom: 20px; }
        .photo-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .photo-wrap h2, .photo-wrap h1 { position: relative; z-index: 3; margin: 0; color: #ffffff; font-size: 28px; }
        .photo-wrap .words { position: absolute; inset: 0; z-index: 3; display: flex; align-items: flex-end; padding: 16px; }
        .pe-scrim { position: absolute; inset: 0; z-index: 2; pointer-events: none; background: rgba(10, 12, 16, 0.8); }
        .weak-op-scrim { position: absolute; inset: 0; z-index: 2; pointer-events: none; background: #000000; opacity: 0.12; }
        .pseudo-wrap::after { content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none; background: linear-gradient(to top, rgba(8, 10, 14, 0.85) 0%, rgba(8, 10, 14, 0.65) 100%); }
        .horiz-wrap .words { background-image: linear-gradient(to right, rgba(8, 10, 14, 0.88) 0%, rgba(8, 10, 14, 0.82) 48%, transparent 55%); justify-content: flex-start; }
        .horiz-wrap .words h2 { max-width: 40%; }
        .media-stage { position: relative; width: 320px; height: 220px; --stage-focus: 50% 50%; }
        .media-stage__picture { position: absolute; inset: 0; }
        .media-stage__picture img { width: 100%; height: 100%; object-fit: cover; object-position: var(--stage-focus, 50% 50%); }
        .media-stage__words { position: absolute; inset: 0; z-index: 2; display: flex; align-items: flex-end; padding: 16px; }
      </style></head><body><main>
        <section id="hero" aria-label="Hero">
          <div class="grid-top">
            <div class="tall-card"><h2>Original Hero A</h2></div>
            <div class="tall-card"><p>Column 2</p></div>
            <div class="tall-card"><p>Column 3</p></div>
          </div>
          <div class="media-stage" id="ms-stage">
            <div class="media-stage__picture"><img id="ms-img" src="/white.png" alt="Hero photo"></div>
            <div class="media-stage__words"><h1 id="ms-h1">Stage Title</h1></div>
          </div>
        </section>
        <section id="scrim-tests" aria-label="Scrim tests">
          <h2 id="plain-heading">Plain Heading</h2>
          <div class="photo-wrap" id="pe-wrap">
            <img id="pe-img" src="/white.png" alt="Pointer events none scrim">
            <div class="pe-scrim" aria-hidden="true"></div>
            <div class="words"><h2>PE Scrim Text</h2></div>
          </div>
          <div class="photo-wrap pseudo-wrap" id="pseudo-wrap">
            <img id="pseudo-img" src="/white.png" alt="Pseudo scrim">
            <div class="words"><h2>Pseudo Scrim Text</h2></div>
          </div>
          <div class="photo-wrap horiz-wrap" id="horiz-wrap">
            <img id="horiz-img" src="/white.png" alt="Horizontal scrim">
            <div class="words"><h2>Left Scrim</h2></div>
          </div>
          <div class="photo-wrap" id="weak-wrap">
            <img id="weak-img" src="/white.png" alt="Weak opacity scrim">
            <div class="weak-op-scrim" aria-hidden="true"></div>
            <div class="words"><h2>Too Weak Opacity</h2></div>
          </div>
        </section>
        <section id="lower" aria-label="Lower"><h2>Original Lower Section</h2><p>Lower body copy</p></section>
      </main></body></html>`,
    );

    const server = createReviewServer({ dir, projectRoot: dir, port: 0, store: storePath, noCapture: true });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      const storeDir = path.dirname(storePath);

      // Publish TWO remixes on '/': replace on #lower (below tall hero) + insert after #lower
      for (const [k, lbl, stamp] of [['a', 'Lower A', 'LOWER-STAMP-A'], ['b', 'Lower B', 'LOWER-STAMP-B'], ['c', 'Lower C', 'LOWER-STAMP-C']]) {
        publishVariant({
          storeDir,
          id: 'r-lower',
          key: k,
          label: lbl,
          summary: `Summary ${k}`,
          grammar: k === 'a' ? 'wide' : (k === 'b' ? 'spread' : 'rows'),
          blind: true,
          html: `<section id="lower-var-${k}" data-stamp="${stamp}" style="padding:32px;background:#1e1b4b;"><h2>${stamp}</h2></section>`,
          route: '/',
          sectionSelector: '#lower',
          sectionLabel: 'Lower',
        });
      }
      for (const [k, lbl, stamp] of [['a', 'Insert A', 'INSERT-STAMP-A'], ['b', 'Insert B', 'INSERT-STAMP-B']]) {
        publishVariant({
          storeDir,
          id: 'ins-lower',
          key: k,
          label: lbl,
          summary: `Insert ${k}`,
          blind: true,
          mode: 'insert',
          insertPosition: 'after',
          html: `<section id="ins-var-${k}" data-stamp="${stamp}" style="padding:24px;background:#0f172a;"><h2>${stamp}</h2></section>`,
          route: '/',
          sectionSelector: '#lower',
          sectionLabel: 'Lower',
        });
      }

      browser = await chromium.launch({ headless: true });
      const context = await browser.newContext({ viewport: { width: 1360, height: 840 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });

      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('pe-img')?.complete === true);

      // --- Part A: Feature #5 3-up edge cases ---
      await page.click('[data-tab="remix"]');
      await page.waitForSelector('#variant-bar:not([hidden])');
      await page.selectOption('#variant-select', 'r-lower');
      await page.click('#variant-compare-btn');
      await page.waitForSelector('#remix-compare-stage:not([hidden])');
      await page.waitForFunction(() => {
        const f = document.querySelector('#remix-compare-grid .remix-compare-col[data-variant-key="b"] iframe');
        return Boolean(f?.contentDocument?.querySelector('[data-stamp="LOWER-STAMP-B"]'));
      });

      // 1. Toggle 3-up width 1440 -> 390 on below-fold #lower and verify #lower stays scrolled inside iframe viewport!
      await page.click('#remix-compare-w390');
      await page.waitForFunction(() => {
        const f = document.querySelector('#remix-compare-grid .remix-compare-col[data-variant-key="b"] iframe');
        const el = f?.contentDocument?.querySelector('[data-stamp="LOWER-STAMP-B"]');
        if (!el || !f?.contentWindow) return false;
        const r = el.getBoundingClientRect();
        return r.top >= -40 && r.top < f.contentWindow.innerHeight;
      });

      // 2. Switch #variant-select while in 3-up mode from r-lower (replace) -> ins-lower (insert): grid refreshes & Include Current hides!
      await page.selectOption('#variant-select', 'ins-lower');
      await page.waitForFunction(() => {
        const f = document.querySelector('#remix-compare-grid .remix-compare-col[data-variant-key="a"] iframe');
        return Boolean(f?.contentDocument?.querySelector('[data-stamp="INSERT-STAMP-A"]'));
      });
      assert.equal(await page.locator('#remix-compare-current').isHidden(), true, 'Include Current must hide for insert remixes in 3-up');

      // 3. Switch back to r-lower (still while main Dual pane shows Original Lower!) and click Keep B directly from 3-up!
      await page.selectOption('#variant-select', 'r-lower');
      await page.waitForFunction(() => {
        const f = document.querySelector('#remix-compare-grid .remix-compare-col[data-variant-key="b"] iframe');
        return Boolean(f?.contentDocument?.querySelector('[data-stamp="LOWER-STAMP-B"]'));
      });
      await page.click('#remix-compare-grid [data-compare-keep="b"]');
      await page.waitForSelector('#remix-compare-stage', { state: 'hidden' });
      // Verify Round checkpoint captured LOWER-STAMP-B (NOT Original Lower Section!) AND main Dual pane now shows LOWER-STAMP-B!
      const savedStore = JSON.parse(readFileSync(storePath, 'utf8'));
      const keepRound = (savedStore.rounds || []).find((r) => r.trigger === 'keep');
      assert.ok(keepRound?.snapshotFile, 'Keep from 3-up must save a Round checkpoint snapshot');
      const snapHtml = readFileSync(path.join(storeDir, keepRound.snapshotFile), 'utf8');
      assert.match(snapHtml, /LOWER-STAMP-B/, 'Round checkpoint from 3-up Keep B must capture variant B HTML, not hidden Current iframe');
      await page.waitForFunction(() => Boolean(document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('[data-stamp="LOWER-STAMP-B"]')));

      // --- Part B: Feature #7 real-pixel scrim & interaction edge cases ---
      // 4. Sibling pointer-events:none dark scrim over white photo -> PASS (ok, no false scrim warning)
      const pickPhotoAndAssertContrast = async (imgId, expectedLevel) => {
        await page.click('#inspect-btn');
        await page.click('#inspect-focal-btn');
        await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
        await page.evaluate((id) => {
          const el = document.getElementById('dual-frame-desktop').contentDocument.getElementById(id);
          el.scrollIntoView({ block: 'center', behavior: 'instant' });
        }, imgId);
        const box = await page.frameLocator('#dual-frame-desktop').locator(`#${imgId}`).boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForFunction((lvl) => document.getElementById('focal-contrast-status')?.dataset?.level === lvl, expectedLevel);
      };

      await pickPhotoAndAssertContrast('pe-img', 'ok');
      assert.equal(await page.locator('#focal-scrim-warn').isHidden(), true, 'pointer-events:none sibling scrim must be composited');

      await pickPhotoAndAssertContrast('pseudo-img', 'ok');
      assert.equal(await page.locator('#focal-scrim-warn').isHidden(), true, '::after pseudo-element scrim must be composited');

      await pickPhotoAndAssertContrast('horiz-img', 'ok');
      assert.equal(await page.locator('#focal-scrim-warn').isHidden(), true, 'linear-gradient(to right, ...) horizontal scrim must be composited on X axis');

      // 5. Weak opacity: 0.12 black scrim over white photo -> MUST WARN (not falsely treated as 100% opaque black!)
      await pickPhotoAndAssertContrast('weak-img', 'warn');
      assert.equal(await page.locator('#focal-scrim-warn').isHidden(), false, 'Weak opacity:0.12 scrim must warn Scrim needed');

      // 6. Direct pointer-drag on in-iframe .focal-overlay inside the scaled 1440px Dual pane + simultaneous 390px sync + iframe Escape cleanup!
      const ovBox = await page.frameLocator('#dual-frame-desktop').locator('[data-br-focal-overlay]').boundingBox();
      assert.ok(ovBox && ovBox.width > 20, '.focal-overlay must be rendered inside scaled desktop iframe');
      await page.mouse.move(ovBox.x + ovBox.width * 0.2, ovBox.y + ovBox.height * 0.3);
      await page.mouse.down();
      await page.mouse.move(ovBox.x + ovBox.width * 0.8, ovBox.y + ovBox.height * 0.7, { steps: 3 });
      await page.mouse.up();
      await page.waitForFunction(() => {
        const txt = document.getElementById('focal-coord')?.textContent || '';
        const m = /focus="(\d+)% (\d+)%"/.exec(txt);
        if (!(m && Number(m[1]) >= 70 && Number(m[2]) >= 60)) return false;
        const deskPos = document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('weak-img')?.style?.objectPosition || '';
        const phonePos = document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('weak-img')?.style?.objectPosition || '';
        return Boolean(deskPos && deskPos === phonePos);
      });
      const syncedPos = await page.evaluate(() => ({
        desk: document.getElementById('dual-frame-desktop').contentDocument.getElementById('weak-img').style.objectPosition,
        phone: document.getElementById('dual-frame-phone').contentDocument.getElementById('weak-img').style.objectPosition,
      }));
      assert.equal(syncedPos.desk, syncedPos.phone, 'Direct drag on scaled in-iframe .focal-overlay must sync to 390px pane');

      // Press Escape while focus is inside the iframe -> closes shell #focal-card AND clears both panes!
      await page.evaluate(() => {
        const w = document.getElementById('dual-frame-desktop').contentWindow;
        w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      });
      await page.waitForSelector('#focal-card', { state: 'hidden' });
      const overlaysAfterEsc = await page.evaluate(() => ({
        desk: Boolean(document.getElementById('dual-frame-desktop').contentDocument.querySelector('baseline-review-overlay')?.shadowRoot?.querySelector('[data-br-focal-overlay]')),
        phone: Boolean(document.getElementById('dual-frame-phone').contentDocument.querySelector('baseline-review-overlay')?.shadowRoot?.querySelector('[data-br-focal-overlay]')),
      }));
      assert.equal(overlaysAfterEsc.desk, false);
      assert.equal(overlaysAfterEsc.phone, false, 'Iframe Escape must clear focal overlay in sibling Dual pane too');

      // 7. Tune -> Pick element on <h1> inside MediaStage tunes text without hijacking focal card; picking non-image closes open focal card!
      await page.evaluate(() => document.getElementById('dual-frame-desktop').contentDocument.getElementById('ms-stage').scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state?.tunePickMode === true);
      const h1Box = await page.frameLocator('#dual-frame-desktop').locator('#ms-h1').boundingBox();
      await page.mouse.click(h1Box.x + h1Box.width / 2, h1Box.y + h1Box.height / 2);
      await page.waitForFunction(() => document.getElementById('tune-element-wrap')?.textContent?.includes('ms-h1'));
      assert.equal(await page.locator('#focal-card').isHidden(), true, 'Picking <h1> text inside MediaStage in Tune must not hijack focal card');

      // Open focal card on pe-img, then Pick non-image #plain-heading -> focal card closes contextually!
      await pickPhotoAndAssertContrast('pe-img', 'ok');
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state?.tunePickMode === true);
      const plainBox = await page.frameLocator('#dual-frame-desktop').locator('#plain-heading').boundingBox();
      await page.mouse.click(plainBox.x + plainBox.width / 2, plainBox.y + plainBox.height / 2);
      await page.waitForSelector('#focal-card', { state: 'hidden' });

      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Feature #1 — Visual Taste Compass (4-up live matrix, 2D taste pad, Closer to that one, plain nudges, Promote direction, Escape, zero top-bar clutter)', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-compass-'));
    const siteDir = path.join(dir, 'site');
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(siteDir, { recursive: true });
    writeFileSync(path.join(dir, 'AGENTS.md'), [
      '## Art Direction Record',
      '- **Aesthetic Lane:** Editorial & Publication',
      '- **Narrative Metaphor:** Print broadsheet',
      '- **Typography Pairing:** Display: Newsreader, Body: Inter',
      '- **Motion Tier:** editorial',
    ].join('\n'));
    writeFileSync(path.join(siteDir, 'index.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    :root {
      --color-page: #f7f5f0;
      --color-surface: #ece8df;
      --color-border: #d6d0c4;
      --color-text: #18181b;
      --color-muted: #52525b;
      --color-action: #1d4ed8;
      --color-on-action: #ffffff;
      --radius-card: 12px;
    }
    body { margin: 0; background: var(--color-page); color: var(--color-text); font-family: system-ui, sans-serif; }
    section { padding: 64px 48px; }
    h1 { font-size: 56px; margin: 0 0 16px; line-height: 1.05; }
    .card { padding: 24px; border-radius: var(--radius-card); background: var(--color-surface); border: 1px solid var(--color-border); }
    .btn { display: inline-block; padding: 12px 20px; border-radius: var(--radius-card); background: var(--color-action); color: var(--color-on-action); text-decoration: none; }
  </style>
</head>
<body>
  <main>
    <section id="hero">
      <h1 id="hero-h1">North Sea Press</h1>
      <div class="card"><p>Independent monograph house.</p><a class="btn" href="#catalog">Browse issues</a></div>
    </section>
  </main>
</body>
</html>`);

    const server = createReviewServer({ dir: siteDir, port: 0, store: storePath, noCapture: true, projectRoot: dir, reviewMode: 'explore' });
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

      // 1. No permanent top-bar clutter (single row <= 48px, 0px overflow even at 1024px)
      await page.setViewportSize({ width: 1024, height: 800 });
      const barMetrics = await page.locator('header.bar').evaluate((el) => ({
        h: el.getBoundingClientRect().height,
        overflow: Math.max(0, el.scrollWidth - el.clientWidth),
      }));
      assert.ok(barMetrics.h <= 48, `Expected top bar <= 48px, got ${barMetrics.h}`);
      assert.equal(barMetrics.overflow, 0);
      await page.setViewportSize({ width: 1440, height: 900 });

      // 2. Open Taste Compass cleanly from Tune drawer (#compass-open-btn)
      await page.click('#tune-toggle');
      await page.waitForSelector('#compass-open-btn', { state: 'visible' });
      await page.click('#compass-open-btn');
      await page.waitForSelector('#compass-stage', { state: 'visible' });
      assert.equal(await page.locator('#compass-grid .compass-card').count(), 4, 'Must render 4 live preview cards');

      // Wait for all 4 live iframes to apply distinct compass moods
      await page.waitForFunction(() => {
        const cards = Array.from(document.querySelectorAll('#compass-grid .compass-card iframe'));
        if (cards.length !== 4) return false;
        const bgs = cards.map((f) => {
          try { return f.contentWindow.getComputedStyle(f.contentDocument.body).backgroundColor; } catch { return ''; }
        });
        return bgs.every(Boolean) && new Set(bgs).size >= 3;
      }, { timeout: 10000 });

      const initialStyles = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('#compass-grid .compass-card iframe')).map((f) => {
          const cs = f.contentWindow.getComputedStyle(f.contentDocument.body);
          const h1 = f.contentWindow.getComputedStyle(f.contentDocument.getElementById('hero-h1'));
          const rad = f.contentWindow.getComputedStyle(f.contentDocument.documentElement).getPropertyValue('--radius-card').trim();
          return { bg: cs.backgroundColor, color: cs.color, h1Size: h1.fontSize, h1Font: h1.fontFamily, radius: rad };
        });
      });
      assert.ok(new Set(initialStyles.map((s) => s.bg)).size >= 3, `Expected distinct live grounds across 4-up cards: ${JSON.stringify(initialStyles)}`);
      assert.ok(new Set(initialStyles.map((s) => s.h1Size)).size >= 2, 'Expected distinct live type scales across 4-up cards');
      assert.ok(new Set(initialStyles.map((s) => s.radius)).size >= 2, 'Expected distinct corner radii across 4-up cards');

      // 3. Keyboard-steer 2D Taste Pad & click "Closer to that one" on card #4 (Expressive Architectural)
      await page.locator('#compass-pad').focus();
      await page.keyboard.press('Shift+ArrowRight');
      const coordAfterKey = await page.locator('#compass-coord-readout').innerText();
      assert.match(coordAfterKey, /65%/, 'Shift+ArrowRight must move 2D taste pad X from 50% to 65%');

      await page.click('[data-compass-closer="3"]');
      const stepAfterCloser = await page.locator('#compass-step-label').innerText();
      assert.match(stepAfterCloser, /Step 2/, 'Clicking Closer to that one must advance to Step 2');
      const lineageText = await page.locator('#compass-lineage').innerText();
      assert.match(lineageText, /Expressive Architectural/);

      // 4. Plain-language nudges (Warmer + Bolder type + Tighter) and 390px width toggle
      await page.click('[data-compass-nudge="warmer"]');
      await page.click('[data-compass-nudge="bolder-type"]');
      await page.click('[data-compass-nudge="tighter"]');
      assert.equal(await page.locator('[data-compass-nudge="warmer"]').getAttribute('aria-pressed'), 'true');
      await page.click('#compass-w390');
      assert.equal(await page.locator('#compass-w390').getAttribute('aria-pressed'), 'true');
      await page.click('#compass-w1440');

      // 5. Promote direction -> queues structured kind:"compass" note without creating duplicate kind:"tune" diffs on Send!
      await page.click('#compass-promote-btn');
      await page.waitForSelector('#compass-stage', { state: 'hidden' });
      await page.waitForSelector('.note-card[data-kind="compass"]');

      const storeAfterPromote = readStore(storePath);
      const compassNote = storeAfterPromote.comments.find((c) => c.kind === 'compass');
      assert.ok(compassNote, 'Promote direction must persist kind:compass note');
      assert.deepEqual(compassNote.compassSpec.nudges, ['warmer', 'bolder-type', 'tighter']);
      assert.equal(compassNote.compassSpec.step, 2);
      assert.ok(compassNote.compassSpec.tokens['--color-page'], 'Promoted compassSpec must carry concrete CSS tokens');
      const cliText = formatText([compassNote]);
      assert.match(cliText, /update src\/styles\/global\.css tokens and the Art Direction Record in AGENTS\.md/);

      // Unsent badge should reflect exactly 1 compass note (not duplicated mood overrides)
      assert.equal(await page.locator('#dock-unsent').innerText(), '1');

      // 6. Reopen from Harness button and close cleanly with Escape
      await page.click('#tab-harness');
      await page.click('#harness-compass-btn');
      await page.waitForSelector('#compass-stage', { state: 'visible' });
      await page.keyboard.press('Escape');
      await page.waitForSelector('#compass-stage', { state: 'hidden' });
      assert.equal(await page.locator('#dual-stage').isVisible(), true);

      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Feature #4 — Motion & Scroll-Choreography Scrubber (auto-gating on impression vs quiet editorial, Inspect toggle, Dual 1440+390 synced scrub + seam markers, 0.25x/0.5x slow-mo, Pin this frame + real 5-frame Playwright filmstrip)', { timeout: 90000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-scrubber-'));
    const quietDir = path.join(dir, 'quiet');
    const motionDir = path.join(dir, 'motion');
    const quietRoot = path.join(dir, 'quiet-root');
    const motionRoot = path.join(dir, 'motion-root');
    mkdirSync(quietDir, { recursive: true });
    mkdirSync(motionDir, { recursive: true });
    mkdirSync(quietRoot, { recursive: true });
    mkdirSync(motionRoot, { recursive: true });

    // Quiet editorial site (no MotionHead, no motion tokens, Motion Tier: editorial)
    writeFileSync(path.join(quietRoot, 'AGENTS.md'), '## Art Direction Record\n- **Aesthetic Lane:** Editorial & Publication\n- **Motion Tier:** editorial\n');
    writeFileSync(path.join(quietDir, 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}section{min-height:900px;padding:48px}</style></head><body><main><section id="intro"><h1>Quiet Editorial</h1></section><section id="body"><h2>Second Band</h2></section></main></body></html>`);

    // Impression site with MotionHead runtime, --motion-scrub, GSAP globalTimeline + ScrollTrigger, WAAPI animation, and 4 tall sections
    writeFileSync(path.join(motionRoot, 'AGENTS.md'), '## Art Direction Record\n- **Aesthetic Lane:** Studio Showcase\n- **Motion Tier:** impression\n');
    writeFileSync(path.join(motionDir, 'index.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    :root { --motion-scrub: 1; --motion-parallax: 1; --lenis-lerp: 0.095; --duration-normal: 300ms; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; background: #101014; color: #f4f4f5; }
    @keyframes drift { from { transform: translateX(0px); } to { transform: translateX(60px); } }
    .moving-badge { display: inline-block; padding: 6px 12px; background: #f59e0b; color: #111; border-radius: 999px; animation: drift 2s linear infinite; }
    .trans-box { display: inline-block; padding: 6px 12px; background: #38bdf8; color: #111; transform: translateX(0px); transition: transform var(--duration-normal) linear; }
    .trans-box.shifted { transform: translateX(40px); }
    section { min-height: 920px; padding: 56px 40px; border-bottom: 1px solid rgba(255,255,255,0.12); }
    #hero { background: #111118; }
    #stage-two { background: #1e1b2e; }
    #curtain { background: #f4f1ea; color: #141418; }
    #closing { background: #141821; }
  </style>
</head>
<body>
  <main>
    <section id="hero"><h1 data-motion-opening>Opening Stage</h1><span class="moving-badge" id="waapi-badge">Live</span><span class="trans-box" id="css-trans-box">Transition</span></section>
    <section id="stage-two"><h2>Kinetic Middle</h2></section>
    <section id="curtain"><h2>Rising Curtain</h2></section>
    <section id="closing"><h2>Closing Act</h2></section>
  </main>
  <script>
    window.__scrubberDiag = { timeScale: 1, scrollTriggerUpdates: 0, speedEvents: [] };
    window.addEventListener('baseline:motion-speed', (e) => window.__scrubberDiag.speedEvents.push(e.detail?.speed));
    window.__baselineMotion = {
      gsap: {
        globalTimeline: {
          timeScale(v) {
            if (arguments.length) window.__scrubberDiag.timeScale = v;
            return window.__scrubberDiag.timeScale;
          },
          paused() { return false; },
        },
      },
      ScrollTrigger: {
        update() { window.__scrubberDiag.scrollTriggerUpdates += 1; },
        refresh() {},
      },
    };
  </script>
</body>
</html>`);

    const quietStore = path.join(quietRoot, 'audit', 'review-comments.json');
    const motionStore = path.join(motionRoot, 'audit', 'review-comments.json');
    const quietServer = createReviewServer({ dir: quietDir, port: 0, store: quietStore, noCapture: true, projectRoot: quietRoot });
    const motionServer = createReviewServer({ dir: motionDir, port: 0, store: motionStore, noCapture: false, projectRoot: motionRoot });
    let browser;
    try {
      await Promise.all([
        new Promise((resolve) => quietServer.on('listening', resolve)),
        new Promise((resolve) => motionServer.on('listening', resolve)),
      ]);
      const quietBase = `http://127.0.0.1:${quietServer.address().port}`;
      const motionBase = `http://127.0.0.1:${motionServer.address().port}`;
      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

      // 1. Ordinary editorial site: scrubber stays hidden by default, can be toggled via Inspect
      await page.goto(`${quietBase}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(document.getElementById('dual-frame-desktop')?.contentDocument?.body));
      await settleLayoutFrames(page);
      assert.equal(await page.locator('#motion-scrubber').isHidden(), true, 'Scrubber must stay hidden by default on ordinary editorial site');
      await page.click('#inspect-btn');
      await page.click('#inspect-scrubber-btn');
      await page.waitForSelector('#motion-scrubber', { state: 'visible' });
      await page.click('#inspect-btn');
      await page.click('#inspect-scrubber-btn');
      await page.waitForSelector('#motion-scrubber', { state: 'hidden' });

      // 2. Motion Tier: impression site: scrubber surfaces automatically!
      await page.goto(`${motionBase}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#motion-scrubber', { state: 'visible' });
      assert.equal(await page.locator('#stage-col').getAttribute('data-scrubber'), 'open');

      // Markers include load, 25%, 50%, 95% AND real section seams
      const markerTexts = await page.locator('#scrubber-markers .scrubber-mark').allTextContents();
      assert.ok(markerTexts.includes('load'), 'Missing load marker');
      assert.ok(markerTexts.includes('25%'), 'Missing 25% marker');
      assert.ok(markerTexts.includes('50%'), 'Missing 50% marker');
      assert.ok(markerTexts.includes('95%'), 'Missing 95% marker');
      assert.ok(markerTexts.some((t) => /Kinetic Middle|Rising Curtain/.test(t)), `Expected section seam markers, got ${JSON.stringify(markerTexts)}`);

      // 3. Scrubbing to 50% syncs BOTH Desktop (1440px) and Phone (390px) panes & fires ScrollTrigger.update()
      await page.click('#scrubber-markers .scrubber-mark:has-text("50%")');
      await page.waitForFunction(() => {
        const d = document.getElementById('dual-frame-desktop')?.contentWindow;
        const p = document.getElementById('dual-frame-phone')?.contentWindow;
        if (!d || !p) return false;
        const dMax = Math.max(1, d.document.documentElement.scrollHeight - d.innerHeight);
        const pMax = Math.max(1, p.document.documentElement.scrollHeight - p.innerHeight);
        return Math.abs(d.scrollY / dMax - 0.5) < 0.05 && Math.abs(p.scrollY / pMax - 0.5) < 0.05;
      }, { timeout: 5000 });
      const stUpdates = await page.evaluate(() => ({
        desk: document.getElementById('dual-frame-desktop').contentWindow.__scrubberDiag.scrollTriggerUpdates,
        phone: document.getElementById('dual-frame-phone').contentWindow.__scrubberDiag.scrollTriggerUpdates,
      }));
      assert.ok(stUpdates.desk > 0 && stUpdates.phone > 0, 'Both Dual panes must update ScrollTrigger on scrub');

      // 4. 0.25x & 0.5x slow-motion toggle slows GSAP, WAAPI, and newly-triggered CSS transitions cleanly (no 16x double-slowing!)
      await page.click('[data-motion-speed="0.25"]');
      await page.waitForFunction(() => (
        document.getElementById('dual-frame-desktop')?.contentWindow?.__scrubberDiag?.timeScale === 0.25
        && document.getElementById('dual-frame-phone')?.contentWindow?.__scrubberDiag?.timeScale === 0.25
      ));
      const slowCheck = await page.evaluate(async () => {
        const dw = document.getElementById('dual-frame-desktop').contentWindow;
        const dd = dw.document;
        const box = dd.getElementById('css-trans-box');
        box.getBoundingClientRect();
        box.classList.add('shifted');
        await new Promise((r) => dw.requestAnimationFrame(() => dw.requestAnimationFrame(r)));
        const boxAnims = box.getAnimations().map((a) => ({
          rate: a.playbackRate,
          duration: a.effect?.getComputedTiming?.().duration,
        }));
        const animRates = dd.getAnimations().map((a) => a.playbackRate);
        const durToken = dw.getComputedStyle(dd.documentElement).getPropertyValue('--duration-normal').trim();
        return {
          attr: dd.documentElement.dataset.baselineMotionSpeed,
          animRates,
          boxAnims,
          durToken,
        };
      });
      assert.equal(slowCheck.attr, '0.25');
      assert.ok(slowCheck.animRates.some((r) => Math.abs(r - 0.25) < 0.01), `Expected WAAPI playbackRate 0.25, got ${JSON.stringify(slowCheck.animRates)}`);
      assert.ok(
        slowCheck.boxAnims.some((a) => Math.abs(a.rate - 0.25) < 0.01 && a.duration === 300),
        `Expected CSS transition slowed cleanly once (rate 0.25, duration 300ms, not 1200ms double-slowed), got ${JSON.stringify(slowCheck.boxAnims)}`,
      );
      assert.equal(slowCheck.durToken, '300ms', 'Slow-mo must not mutate :root --duration-* custom properties');

      // Switch to 0.5x before pinning frame
      await page.click('[data-motion-speed="0.5"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentWindow?.__scrubberDiag?.timeScale === 0.5);

      // 5. Pin this frame -> saves kind:"motion" note -> real Playwright 5-frame filmstrip captured & streamed via SSE!
      await page.click('#scrubber-pin-btn');
      await page.waitForSelector('#comment-composer', { state: 'visible' });
      assert.match(await page.locator('#comment-target').innerText(), /Motion frame · 50% · 0\.5× · 5-frame filmstrip/);
      await page.fill('#comment-text', 'Curtain edge clips title mid-transition');
      await page.click('#comment-save');
      await page.waitForSelector('.note-card[data-kind="motion"] .motion-filmstrip');

      // Wait for real Playwright 5-frame filmstrip captures to land via SSE and render 5 loaded <img> frames!
      await page.waitForFunction(() => {
        const imgs = Array.from(document.querySelectorAll('.note-card[data-kind="motion"] .motion-filmstrip img'));
        return imgs.length === 5 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      }, { timeout: 25000 });

      const finalStore = readStore(motionStore);
      const motionNote = finalStore.comments.find((c) => c.kind === 'motion');
      assert.ok(motionNote, 'Expected persisted kind:motion comment');
      assert.equal(motionNote.motionSpec.progressPct, 50);
      assert.equal(motionNote.motionSpec.speed, 0.5);
      assert.equal(motionNote.motionSpec.frames.length, 5);
      for (const fr of motionNote.motionSpec.frames) {
        assert.match(fr.capture || '', /^review-captures\/c-\d+-f[1-5]\.png$/);
        assert.equal(existsSync(path.join(path.dirname(motionStore), fr.capture)), true, `Missing captured filmstrip file ${fr.capture}`);
      }

      // Clicking the first filmstrip frame (44%) jumps the live scrubber directly to 44%
      await page.click('.note-card[data-kind="motion"] .motion-frame-btn[data-frame-pct="44"]');
      assert.equal(await page.locator('#scrubber-pct').innerText(), '44%');

      // Return slow-mo to 1x cleanly
      await page.click('[data-motion-speed="1"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentWindow?.__scrubberDiag?.timeScale === 1);

      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      quietServer.closeAllConnections?.();
      quietServer.close();
      motionServer.closeAllConnections?.();
      motionServer.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Feature #1 & #4 edge cases — Compass pointer drag + Esc restore, opposite nudge flip, bare HTML divergence, Send zero duplicate tune, token-only scrubber auto-gate, Site/Compass hide, Play stop, zero-text Pin, and Clear state reset', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-14-edge-'));
    const siteDir = path.join(dir, 'site');
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(siteDir, { recursive: true });
    // Intentionally NO AGENTS.md Motion Tier (tests token-only scrubber auto-gating!) and bare body styles without --color-* vars (tests Compass ground override!)
    writeFileSync(path.join(siteDir, 'index.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    :root { --motion-scrub: 1.2; }
    body { margin: 0; background: #ffffff; color: #111111; font-family: sans-serif; }
    section { min-height: 850px; padding: 48px; }
    h1 { font-size: 48px; margin: 0; }
  </style>
</head>
<body>
  <main>
    <section id="hero"><h1>Bare Concept Hero</h1></section>
    <section id="details"><h2>Details Band</h2></section>
  </main>
</body>
</html>`);

    const server = createReviewServer({ dir: siteDir, port: 0, store: storePath, noCapture: true, projectRoot: dir });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });

      // 1. Token-only (--motion-scrub) auto-surfaces Motion Scrubber even without AGENTS.md!
      await page.waitForSelector('#motion-scrubber', { state: 'visible' });

      // 2. Scrubber hides cleanly in Site view and reappears on Page view
      await page.click('#view-site-btn');
      await page.waitForSelector('#motion-scrubber', { state: 'hidden' });
      await page.click('#view-page-btn');
      await page.waitForSelector('#motion-scrubber', { state: 'visible' });

      // 3. Play sweep starts and stops cleanly on manual scrub; zero-text Pin this frame saves cleanly
      await page.click('#scrubber-play-btn');
      assert.equal(await page.locator('#scrubber-play-btn').getAttribute('aria-pressed'), 'true');
      await page.click('#scrubber-markers .scrubber-mark:has-text("25%")');
      assert.equal(await page.locator('#scrubber-play-btn').getAttribute('aria-pressed'), 'false', 'Clicking marker must stop Play sweep');
      await page.click('[data-motion-speed="0.25"]');
      await page.click('#scrubber-pin-btn');
      await page.waitForSelector('#comment-composer', { state: 'visible' });
      // Save with zero typed text!
      await page.click('#comment-save');
      await page.waitForSelector('.note-card[data-kind="motion"]');
      assert.equal(await page.locator('#comment-text').getAttribute('placeholder'), 'What should change here?', 'Composer placeholder must restore after closing motion draft');

      // Clear state overrides resets slow-mo back to 1x
      await page.click('#inspect-btn');
      await page.click('#state-clear');
      assert.equal(await page.locator('[data-motion-speed="1"]').getAttribute('aria-pressed'), 'true');

      // 4. Open Taste Compass (hides scrubber), verify bare HTML still diverges live grounds
      await page.click('#tune-toggle');
      await page.click('#compass-open-btn');
      await page.waitForSelector('#compass-stage', { state: 'visible' });
      assert.equal(await page.locator('#motion-scrubber').isHidden(), true, 'Motion scrubber must hide while Compass stage is open');
      await page.waitForFunction(() => {
        const cards = Array.from(document.querySelectorAll('#compass-grid .compass-card iframe'));
        if (cards.length !== 4) return false;
        const bgs = cards.map((f) => {
          try { return f.contentWindow.getComputedStyle(f.contentDocument.body).backgroundColor; } catch { return ''; }
        });
        return bgs.every(Boolean) && new Set(bgs).size >= 3;
      }, { timeout: 10000 });

      // 5. Pointer drag on 2D Taste Pad + mid-drag Escape restores coordinates and cleans userSelect
      const dragRes = await page.evaluate(() => {
        const pad = document.getElementById('compass-pad');
        const r = pad.getBoundingClientRect();
        pad.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 21, button: 0, pointerType: 'mouse', clientX: r.left + r.width * 0.5, clientY: r.top + r.height * 0.5, bubbles: true }));
        pad.dispatchEvent(new PointerEvent('pointermove', { pointerId: 21, clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.8, bubbles: true }));
        const movedCoord = document.getElementById('compass-coord-readout').textContent;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        return {
          movedCoord,
          afterEscCoord: document.getElementById('compass-coord-readout').textContent,
          afterEscUserSelect: document.documentElement.style.userSelect,
          compassStillOpen: !document.getElementById('compass-stage').hidden,
        };
      });
      assert.match(dragRes.movedCoord, /85%/);
      assert.match(dragRes.afterEscCoord, /50%/, 'Mid-drag Escape must restore prior pad coordinates');
      assert.equal(dragRes.afterEscUserSelect, '');
      assert.equal(dragRes.compassStillOpen, true, 'Mid-drag Escape must only cancel drag, not close Compass');

      // 6. Opposite nudges swap cleanly + multi-step Closer + Reset
      await page.click('[data-compass-nudge="warmer"]');
      assert.equal(await page.locator('[data-compass-nudge="warmer"]').getAttribute('aria-pressed'), 'true');
      await page.click('[data-compass-nudge="cooler"]');
      assert.equal(await page.locator('[data-compass-nudge="cooler"]').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('[data-compass-nudge="warmer"]').getAttribute('aria-pressed'), 'false', 'Opposite nudge must unpress Warmer');

      await page.click('[data-compass-closer="0"]');
      await page.click('[data-compass-closer="0"]');
      assert.match(await page.locator('#compass-step-label').innerText(), /Step 3/);
      await page.click('#compass-reset-btn');
      assert.match(await page.locator('#compass-step-label').innerText(), /Step 1/);
      assert.equal(await page.locator('[data-compass-nudge="cooler"]').getAttribute('aria-pressed'), 'false');

      // 7. Promote direction -> Send review produces zero duplicate kind:"tune" comments!
      await page.click('#compass-promote-btn');
      await page.waitForSelector('#compass-stage', { state: 'hidden' });
      await page.waitForSelector('#motion-scrubber', { state: 'visible' });
      await page.click('#send-submit');
      await page.waitForFunction(() => document.getElementById('send-submit')?.textContent === 'Sent!');

      const finalStore = readStore(storePath);
      const compassNotes = finalStore.comments.filter((c) => c.kind === 'compass');
      const tuneNotes = finalStore.comments.filter((c) => c.kind === 'tune');
      const motionNotes = finalStore.comments.filter((c) => c.kind === 'motion');
      assert.equal(compassNotes.length, 1, 'Expected 1 kind:compass note');
      assert.equal(tuneNotes.length, 0, 'Send review after Promote direction must not create duplicate kind:tune note');
      assert.equal(motionNotes.length, 1, 'Expected 1 zero-text kind:motion note');

      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Feature #1 & #4 hardening — [data-ground] hero divergence, Step 3 non-collapse, iframe teardown, CSS injection guard, Promote+Tune composition+Reset, deferred motion-ready auto-gate, 390px Pin viewport + paused state, focused slider sync, smoothed scrub capture snap, and non-scrollable static guard', { timeout: 90000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-14-harden-'));
    const siteDir = path.join(dir, 'site');
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(siteDir, { recursive: true });
    // Page with named [data-ground] hero, NO AGENTS.md, and deferred async MotionHead / GSAP init (fires 220ms after load)
    writeFileSync(path.join(siteDir, 'index.html'), `<!doctype html>
<html lang="en" data-surface="light">
<head>
  <meta charset="utf-8">
  <style>
    :root { --color-page: #f7f5f0; --color-surface: #ece8df; --color-text: #18181b; --color-action: #1d4ed8; --color-on-action: #ffffff; --radius-card: 12px; }
    [data-ground="kraft"] { --ground-bg: #e7dcc8; --ground-text: #1c1917; background-color: var(--ground-bg); color: var(--ground-text); }
    [data-ground="slate"] { --ground-bg: #1e293b; --ground-text: #f8fafc; background-color: var(--ground-bg); color: var(--ground-text); }
    body { margin: 0; background: var(--color-page); color: var(--color-text); font-family: system-ui, sans-serif; }
    section { min-height: 820px; padding: 48px; }
  </style>
</head>
<body>
  <main>
    <section id="hero" data-ground="kraft"><h1>Grounded Hero</h1><p>Named ground test.</p></section>
    <section id="band2" data-ground="slate"><h2>Second Band</h2></section>
    <section id="band3"><h2>Third Band</h2></section>
  </main>
  <script>
    window.__hardenDiag = { timeScale: 1, scrubSnaps: 0, stUpdates: 0 };
    // Simulate deferred ES module src/lib/motion.ts initializing AFTER overlay shell-ready!
    setTimeout(() => {
      document.documentElement.dataset.motionReady = 'true';
      const fakeTween = {
        progress(v) {
          if (v === 1) window.__hardenDiag.scrubSnaps += 1;
          return 1;
        },
      };
      const fakeTrigger = {
        update() { window.__hardenDiag.stUpdates += 1; },
        getTween() { return fakeTween; },
      };
      window.__baselineMotion = {
        gsap: {
          globalTimeline: {
            timeScale(v) {
              if (arguments.length) window.__hardenDiag.timeScale = v;
              return window.__hardenDiag.timeScale;
            },
            paused() { return false; },
          },
        },
        ScrollTrigger: {
          update() { window.__hardenDiag.stUpdates += 1; },
          getAll() { return [fakeTrigger]; },
        },
      };
      window.dispatchEvent(new CustomEvent('baseline:motion-ready'));
    }, 220);
  </script>
</body>
</html>`);
    mkdirSync(path.join(siteDir, 'short'), { recursive: true });
    writeFileSync(path.join(siteDir, 'short', 'index.html'), `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><style>:root{--motion-scrub:1;}body{margin:0;height:360px;overflow:hidden;font-family:sans-serif;}</style></head>
<body><main><section id="only"><h1>Single Screen</h1></section></main></body>
</html>`);

    const server = createReviewServer({ dir: siteDir, port: 0, store: storePath, noCapture: false, projectRoot: dir });
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });

      // 1. Deferred baseline:motion-ready auto-surfaces scrubber even without AGENTS.md or static motion tokens!
      await page.waitForSelector('#motion-scrubber', { state: 'visible', timeout: 6000 });

      // 2. CSS injection guard in _applyMood(compass: true)
      const injCheck = await page.evaluate(async () => {
        const ifr = document.getElementById('dual-frame-desktop');
        ifr.contentWindow.postMessage({
          type: 'baseline-review:cmd',
          action: 'apply-mood',
          mood: { compass: true, colors: { '--color-page': 'red; } body { content: "pwned"' } },
        }, window.location.origin);
        await new Promise((r) => setTimeout(r, 80));
        const st = ifr.contentDocument.getElementById('__br-mood')?.textContent || '';
        ifr.contentWindow.postMessage({ type: 'baseline-review:cmd', action: 'reset-mood' }, window.location.origin);
        return st;
      });
      assert.doesNotMatch(injCheck, /pwned/, 'Non-hex color values must never be interpolated into compass CSS');

      // 3. Taste Compass shifts named [data-ground="kraft"] Hero across all 4 cards + Step 3 stays 4 distinct cards + teardown destroys iframes!
      await page.click('#tune-toggle');
      // Dirty a Tune slider BEFORE opening Compass to prove Promote supersedes stale moodState cleanly
      await page.locator('#mood-display').evaluate((el) => {
        el.value = '1.2';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.click('#compass-open-btn');
      await page.waitForSelector('#compass-stage', { state: 'visible' });
      await page.waitForFunction(() => {
        const cards = Array.from(document.querySelectorAll('#compass-grid .compass-card iframe'));
        if (cards.length !== 4) return false;
        const heroBgs = cards.map((f) => {
          try { return f.contentWindow.getComputedStyle(f.contentDocument.getElementById('hero')).backgroundColor; } catch { return ''; }
        });
        return heroBgs.every(Boolean) && new Set(heroBgs).size === 4;
      }, { timeout: 10000 });

      // Click "Closer to that one" twice on Card 4 (Step 3 inside Expressive Architectural) -> must still show 4 distinct grounds & distinct labels!
      await page.click('[data-compass-closer="3"]');
      await page.click('[data-compass-closer="3"]');
      assert.match(await page.locator('#compass-step-label').innerText(), /Step 3/);
      await page.waitForFunction(() => {
        const cards = Array.from(document.querySelectorAll('#compass-grid .compass-card iframe'));
        const heroBgs = cards.map((f) => {
          try { return f.contentWindow.getComputedStyle(f.contentDocument.getElementById('hero')).backgroundColor; } catch { return ''; }
        });
        return new Set(heroBgs).size >= 3;
      }, { timeout: 8000 });
      const step3Titles = await page.locator('#compass-grid .compass-card__title').allTextContents();
      assert.ok(new Set(step3Titles.map((t) => t.replace(/^\d+\s*·\s*/, ''))).size >= 2, `Step 3 cards must carry distinct tone qualifiers, got ${JSON.stringify(step3Titles)}`);

      // Promote direction -> destroys all 4 Compass iframes AND supersedes stale prior Tune displayScale (zero kind:"tune" on Send!)
      await page.click('#compass-promote-btn');
      await page.waitForSelector('#compass-stage', { state: 'hidden' });
      assert.equal(await page.locator('#compass-grid iframe').count(), 0, 'Exiting Compass must destroy all 4 preview iframes');

      const heroBgAfterPromote = await page.evaluate(() => {
        const f = document.getElementById('dual-frame-desktop');
        return f.contentWindow.getComputedStyle(f.contentDocument.getElementById('hero')).backgroundColor;
      });
      assert.notEqual(heroBgAfterPromote, 'rgb(231, 220, 200)', 'Promoted Compass direction must remain applied on hero');

      // Tweak one Tune slider AFTER Promote -> must keep promoted Compass hero ground intact (not wipe it!)
      await page.click('#tune-toggle');
      await page.locator('#mood-display').evaluate((el) => {
        el.value = '1.08';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await settleLayoutFrames(page);
      const heroBgAfterTune = await page.evaluate(() => {
        const f = document.getElementById('dual-frame-desktop');
        return f.contentWindow.getComputedStyle(f.contentDocument.getElementById('hero')).backgroundColor;
      });
      assert.equal(heroBgAfterTune, heroBgAfterPromote, 'Tweaking one Tune dial after Promote must compose on top of promoted Compass ground');

      // Reset clears both Tune and promoted Compass cleanly back to original [data-ground="kraft"]
      await page.click('#mood-reset');
      await page.waitForFunction(() => {
        const f = document.getElementById('dual-frame-desktop');
        return f.contentWindow.getComputedStyle(f.contentDocument.getElementById('hero')).backgroundColor === 'rgb(231, 220, 200)';
      });
      await page.click('#tune-close');

      // 4. Slow-mo persists across Dual -> 390px single switch; Pause motion (P) records paused:true; Pin records viewport.width=390!
      await page.click('[data-motion-speed="0.25"]');
      await page.click('[data-w="390"]');
      await page.waitForFunction(() => document.getElementById('review-frame')?.contentWindow?.__hardenDiag?.timeScale === 0.25, { timeout: 6000 });
      await settleLayoutFrames(page);
      // Focus scrubber range, then scroll the iframe programmatically -> range value must still track scroll live!
      await page.locator('#scrubber-range').focus();
      await page.evaluate(() => {
        const w = document.getElementById('review-frame').contentWindow;
        const max = Math.max(1, w.document.documentElement.scrollHeight - w.innerHeight);
        w.scrollTo({ top: Math.round(max * 0.45), behavior: 'instant' });
      });
      await page.waitForFunction(() => Number(document.getElementById('scrubber-range')?.value) >= 35, { timeout: 4000 });

      // Press P to pause motion, then Pin this frame -> motionSpec.paused === true AND viewport.width === 390!
      await page.click('#inspect-btn');
      await page.click('[data-cmd="pause-motion"]');
      await page.click('#scrubber-pin-btn');
      await page.waitForSelector('#comment-composer', { state: 'visible' });
      await page.click('#comment-save');
      await page.waitForSelector('.note-card[data-kind="motion"] .motion-filmstrip');
      // Wait for real 5-frame filmstrip capture
      await page.waitForFunction(() => {
        const imgs = Array.from(document.querySelectorAll('.note-card[data-kind="motion"] .motion-filmstrip img'));
        return imgs.length === 5 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      }, { timeout: 25000 });
      const pinnedStore = readStore(storePath);
      const pinnedMotion = pinnedStore.comments.find((c) => c.kind === 'motion');
      assert.equal(pinnedMotion.viewport.width, 390, 'Pin in 390px single mode must capture 390px viewport, not stale 1440px');
      assert.equal(pinnedMotion.motionSpec.paused, true, 'Pin while paused must persist motionSpec.paused: true');

      // 5. Clicking a filmstrip frame from Site view returns to Page view and scrubs cleanly!
      await page.click('#view-site-btn');
      await page.waitForSelector('#motion-scrubber', { state: 'hidden' });
      await page.click('.note-card[data-kind="motion"] .motion-frame-btn >> nth=0');
      await page.waitForSelector('#motion-scrubber', { state: 'visible' });

      // 6. Non-scrollable short page (/short/) displays "static" and Play does not run a fake sweep
      await page.click('#route-label');
      await page.fill('#route-input', '/short/');
      await page.click('#route-form button[type="submit"]');
      await page.waitForFunction(() => document.getElementById('scrubber-sec-label')?.textContent === 'static', { timeout: 6000 });
      await page.click('#scrubber-play-btn');
      assert.equal(await page.locator('#scrubber-play-btn').getAttribute('aria-pressed'), 'false', 'Play must not run fake sweep on non-scrollable 0px page');

      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Master Polish (dark scrollbars, live activity timer + progress SSE + >60s hint, Compass dark-link & secondary btn & serif & Tune sync, Round curtain full-width clip + bottom badges, 3-up teardown + Draft isolation, Focal clickable-parent + auto-scroll, Settled shimmer + Compass capture, 1024px scrubber + Remix scroll outline + zero ResizeObserver errors)', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-master-browser-'));
    const storePath = path.join(dir, 'review-comments.json');
    writeFileSync(path.join(dir, 'AGENTS.md'), [
      '# Test Site',
      '',
      '## Art Direction Record',
      '- **Aesthetic Lane:** Editorial Paper',
      '- **Narrative Metaphor:** Printed field journal',
      '- **Typography Pairing:** Display: Georgia; Body: system-ui',
      '- **Motion Tier:** impression — "choreographed hero and scroll reveals with GSAP"',
      '- **Token Physics:**',
      '  - Canvas: warm cream #f6f2ea',
      '  - Action/Accent: deep pine #1f5c4a',
      '  - Borders: warm stone #d8d0c3',
      '  - Spatial Density: balanced',
      '- **Site Anti-Patterns:** Generic SaaS gradients; Neon glow cards',
    ].join('\n'));
    mkdirSync(path.join(dir, 'audit', 'world'), { recursive: true });
    writeFileSync(path.join(dir, 'audit', 'world', 'faces.md'), [
      '# Display face shortlist',
      '',
      '## Fraunces',
      '- Slug: `fraunces`',
      '- Source: serif field journal candidate',
    ].join('\n'));
    const svgPhoto = 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#1e293b"/><circle cx="300" cy="180" r="90" fill="#f59e0b"/></svg>',
    );
    writeFileSync(path.join(dir, 'index.html'), `<!doctype html>
<html lang="en" data-surface="light">
<head><meta charset="utf-8"><title>Master Polish Fixture</title>
<style>
  :root {
    --color-page: #f6f2ea;
    --color-surface: #ece6da;
    --color-border: #d8d0c3;
    --color-text: #1c1917;
    --color-muted: #57534e;
    --color-action: #1f5c4a;
    --color-on-action: #ffffff;
    --color-link: #1f5c4a;
    --radius-card: 12px;
    --font-display: Georgia, serif;
    --font-body: system-ui, sans-serif;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--color-page); color: var(--color-text); font-family: var(--font-body); }
  header.site-header { display: flex; justify-content: space-between; align-items: center; padding: 16px 32px; background: var(--color-page); border-bottom: 1px solid var(--color-border); }
  header.site-header a { color: var(--color-link); text-decoration: none; font-weight: 600; }
  main > section { padding: 56px 32px; min-height: 460px; }
  h1, h2 { font-family: var(--font-display); font-weight: 500; margin: 0 0 16px; }
  .actions { display: flex; gap: 12px; margin-top: 20px; }
  .btn { display: inline-flex; padding: 10px 18px; border-radius: 8px; background: var(--color-action); color: var(--color-on-action); border: 1px solid var(--color-action); text-decoration: none; }
  .btn--secondary { background: transparent; color: var(--color-text); border: 1px solid var(--color-border); }
  .card { position: relative; border: 1px solid var(--color-border); border-radius: var(--radius-card); background: var(--color-surface); overflow: hidden; max-width: 420px; }
  .card-media { aspect-ratio: 3 / 2; overflow: hidden; }
  .card-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .card-body { padding: 16px; }
  .card-link { color: inherit; text-decoration: none; }
  .clickable-parent::after { content: ""; position: absolute; inset: 0; z-index: 1; }
</style>
</head>
<body>
  <header class="site-header" data-ground="paper">
    <a class="site-brand" href="/">Journal</a>
    <nav><a id="nav-work" href="#work">Work</a></nav>
  </header>
  <main>
    <section id="hero" data-ground="paper">
      <h1 id="hero-title">Printed Field Journal</h1>
      <p>Editorial typography and tactile photography.</p>
      <div class="actions">
        <a id="cta-primary" class="btn" href="#work">Read Journal</a>
        <a id="cta-secondary" class="btn btn--secondary" href="#cards">Archive</a>
      </div>
    </section>
    <section id="cards" data-ground="stone">
      <h2>Featured Dispatch</h2>
      <article class="card card--clickable">
        <div class="card-media"><img id="card-photo" src="${svgPhoto}" alt="Amber disc"></div>
        <div class="card-body">
          <h3><a id="card-stretched-link" class="card-link clickable-parent" href="#detail">Field Note 01</a></h3>
          <p>Stretched card link covers the image via ::after.</p>
        </div>
      </article>
    </section>
    <section id="work" data-ground="paper">
      <h2>Selected Work</h2>
      <p>Lower section for Remix scroll alignment and Motion Scrubber checkpoints.</p>
    </section>
    <section id="closing" data-ground="stone">
      <h2>Closing Notes</h2>
      <p>Scroll runway to verify 0%..100% scrubber range cleanly.</p>
    </section>
  </main>
</body>
</html>`);

    publishVariant({
      storeDir: dir,
      id: 'r-work',
      key: 'a',
      label: 'Split A',
      route: '/',
      sectionSelector: '#work',
      sectionLabel: 'Selected Work',
      blind: true,
      html: '<section class="rmx-a"><h2>Selected Work A</h2><p>Candidate A</p></section>',
      css: '.rmx-a { padding: 40px 32px; }',
    });
    publishVariant({
      storeDir: dir,
      id: 'r-work',
      key: 'b',
      label: 'Split B',
      route: '/',
      sectionSelector: '#work',
      sectionLabel: 'Selected Work',
      blind: true,
      html: '<section class="rmx-b"><h2>Selected Work B</h2><p>Candidate B</p></section>',
      css: '.rmx-b { padding: 40px 32px; }',
    });

    const server = createReviewServer({ dir, port: 0, store: storePath, projectRoot: dir });
    const { chromium } = await import('@playwright/test');
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const pageErrors = [];
      const consoleErrors = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      await page.goto(`${base}/__review/shell?path=/&dual=1`, { waitUntil: 'load' });
      await page.waitForFunction(() => Boolean(document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('hero')));

      // 1. Dark custom scrollbar styling is active on shell
      const scrollbarStyle = await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth);
      assert.equal(scrollbarStyle, 'thin');

      // 2. Motion Scrubber auto-opened from prose Motion Tier ("impression — \"...\""), zero marker clipping at 1024px, clean keyword motionTier on Pin
      await page.waitForSelector('#motion-scrubber:not([hidden])');
      await page.setViewportSize({ width: 1024, height: 860 });
      await page.waitForFunction(() => window.innerWidth === 1024 && document.querySelectorAll('#scrubber-markers .scrubber-mark').length >= 4);
      await settleLayoutFrames(page);
      const scrub1024 = await page.evaluate(() => {
        const scrubber = document.getElementById('motion-scrubber');
        const markers = Array.from(document.querySelectorAll('#scrubber-markers .scrubber-mark'));
        const sr = scrubber.getBoundingClientRect();
        const clipped = markers.filter((m) => {
          const mr = m.getBoundingClientRect();
          return mr.right > sr.right + 1 || mr.left < sr.left - 1;
        }).length;
        const pillRect = document.getElementById('mode-pill').getBoundingClientRect();
        return { count: markers.length, clipped, pillOverlapsScrubber: pillRect.bottom > sr.top + 2 };
      });
      assert.ok(scrub1024.count >= 4);
      assert.equal(scrub1024.clipped, 0, 'Motion Scrubber markers must not clip horizontally at 1024px');
      assert.equal(scrub1024.pillOverlapsScrubber, false, 'Mode pill must sit clear above Motion Scrubber at 1024px');
      await page.setViewportSize({ width: 1440, height: 900 });

      // 3. Taste Compass: Tune auto-collapses, dark card has WCAG >= 4.5:1 --color-link, .btn--secondary != .btn, displayWeight <= 700, editorial serif kept, Promote syncs Tune swatches
      await page.click('#tune-toggle');
      await page.waitForSelector('#pane-design:not([hidden])');
      await page.click('#compass-open-btn');
      await page.waitForSelector('#compass-stage:not([hidden])');
      assert.equal(await page.locator('#pane-design').isHidden(), true, 'Opening Taste Compass must auto-collapse Tune drawer');
      assert.equal(await page.locator('#tune-toggle').getAttribute('aria-pressed'), 'false');

      // Wait for all 4 compass iframes to apply mood and inspect slot 3 (dark Expressive Architectural card)
      await page.waitForFunction(() => {
        const frames = Array.from(document.querySelectorAll('#compass-grid .compass-card iframe'));
        return frames.length === 4 && frames.every((f) => Boolean(f.contentDocument?.getElementById('__br-mood')));
      }, { timeout: 8000 });

      const compassQuality = await page.evaluate(() => {
        const parseRgb = (str) => {
          const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(str || '');
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
        };
        const lum = ([r, g, b]) => {
          const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
        const f3 = document.querySelectorAll('#compass-grid .compass-card iframe')[3];
        const doc = f3.contentDocument;
        const win = f3.contentWindow;
        const headerBg = parseRgb(win.getComputedStyle(doc.querySelector('header')).backgroundColor);
        const linkCol = parseRgb(win.getComputedStyle(doc.getElementById('nav-work')).color);
        const priBg = win.getComputedStyle(doc.getElementById('cta-primary')).backgroundColor;
        const secBg = win.getComputedStyle(doc.getElementById('cta-secondary')).backgroundColor;
        const h1Style = win.getComputedStyle(doc.getElementById('hero-title'));
        return {
          linkContrast: headerBg && linkCol ? ratio(linkCol, headerBg) : 0,
          priBg,
          secBg,
          h1Font: h1Style.fontFamily,
          h1Weight: Number(h1Style.fontWeight),
        };
      });
      assert.ok(compassQuality.linkContrast >= 4.5, `Dark Compass card header link contrast must be >= 4.5:1, got ${compassQuality.linkContrast.toFixed(2)}`);
      assert.notEqual(compassQuality.secBg, compassQuality.priBg, '.btn--secondary must keep distinct transparent/outlined hierarchy separate from primary CTA');
      assert.ok(compassQuality.h1Weight <= 700, `Compass display weight must stay refined (<= 700), got ${compassQuality.h1Weight}`);
      assert.match(compassQuality.h1Font, /Georgia/i, 'Compass must not replace site editorial serif display face with generic system sans even when faces.md lists serif candidates');
      const card3Meta = await page.locator('.compass-card[data-compass-idx="3"]').innerText();
      assert.doesNotMatch(card3Meta, /crisp sans/i, 'Serif-only faces.md must not falsely trigger sans-face classification');

      // Select dark card (index 3) and Promote -> Tune swatches sync to promoted dark palette
      await page.click('.compass-card[data-compass-idx="3"] [data-compass-select="3"]');
      await page.click('#compass-promote-btn');
      await page.waitForSelector('#compass-stage', { state: 'hidden' });
      const promotedComment = readStore(storePath).comments.find((c) => c.kind === 'compass');
      assert.ok(promotedComment?.compassSpec?.tokens?.['--color-link'], 'Promoted compass spec must include --color-link');
      // Verify all design:tokens contrast pairs pass on the promoted Compass palette
      const promotedContrast = await page.evaluate((tok) => {
        const hexToRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
        const lum = ([r, g, b]) => {
          const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const cr = (a, b) => { const l1 = lum(hexToRgb(a)); const l2 = lum(hexToRgb(b)); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
        return {
          textPage: cr(tok['--color-text'], tok['--color-page']),
          mutedSurface: cr(tok['--color-muted'], tok['--color-surface']),
          onActionAction: cr(tok['--color-on-action'], tok['--color-action']),
          actionPage: cr(tok['--color-action'], tok['--color-page']),
          linkPage: cr(tok['--color-link'], tok['--color-page']),
          linkSurface: cr(tok['--color-link'], tok['--color-surface']),
        };
      }, promotedComment.compassSpec.tokens);
      assert.ok(promotedContrast.textPage >= 4.5 && promotedContrast.mutedSurface >= 4.5 && promotedContrast.onActionAction >= 4.5 && promotedContrast.actionPage >= 3.0 && promotedContrast.linkPage >= 4.5 && promotedContrast.linkSurface >= 4.5, `All promoted Compass token pairs must satisfy design:tokens contrast: ${JSON.stringify(promotedContrast)}`);

      await page.click('#tune-toggle');
      const tunePageHex = await page.locator('#mood-colors input[aria-label="--color-page"]').inputValue();
      assert.equal(tunePageHex.toLowerCase(), promotedComment.compassSpec.tokens['--color-page'].toLowerCase(), 'Tune swatches must sync to promoted Compass palette');
      await page.click('#tune-close');

      // 4. Settled DNA async capture preserves promoted dark Compass mood + refreshes over SSE with shimmer
      await page.click('#tab-layers');
      await page.waitForSelector('.order-item[data-selector="#hero"] button[data-settle-selector="#hero"]');
      await page.click('.order-item[data-selector="#hero"] button[data-settle-selector="#hero"]');
      await page.waitForFunction(() => {
        const img = document.querySelector('#settled-dna-list .dna-card__thumb');
        return Boolean(img && img.complete && img.naturalWidth > 0);
      }, { timeout: 15000 });
      const settledCardStore = readStore(storePath).settledSections.find((s) => s.selector === '#hero');
      assert.ok(settledCardStore?.capture, 'Settled DNA capture must complete and broadcast via SSE');
      assert.equal(settledCardStore?.captureStatus, 'ready');
      // Verify shimmer ::after paints above .dna-card__thumb when data-loading="true"
      const shimmerLayering = await page.evaluate(() => {
        const wrap = document.querySelector('#settled-dna-list .dna-card__thumb-wrap');
        const img = wrap?.querySelector('.dna-card__thumb');
        wrap.dataset.loading = 'true';
        const afterZ = Number(getComputedStyle(wrap, '::after').zIndex);
        const imgZ = Number(getComputedStyle(img).zIndex);
        wrap.dataset.loading = 'false';
        return { afterZ, imgZ };
      });
      assert.ok(shimmerLayering.afterZ > shimmerLayering.imgZ, `Settled DNA loading shimmer ::after z-index (${shimmerLayering.afterZ}) must be above .dna-card__thumb (${shimmerLayering.imgZ})`);
      // Verify st-1.png actually preserved the promoted dark Taste Compass mood (dark background pixels, not original light #f6f2ea!)
      const stDarkAvg = await page.evaluate(() => {
        const img = document.querySelector('#settled-dna-list .dna-card__thumb');
        const c = document.createElement('canvas');
        c.width = 40;
        c.height = 20;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 40, 20);
        const px = ctx.getImageData(2, 2, 1, 1).data;
        return Math.round((px[0] + px[1] + px[2]) / 3);
      });
      assert.ok(stDarkAvg < 90, `Settled DNA thumbnail must preserve active dark Taste Compass mood (avg rgb < 90), got ${stDarkAvg}`);

      // Pin a motion frame while promoted dark Compass mood is active -> clean keyword motionTier ("impression") + dark filmstrip capture
      await page.click('#scrubber-pin-btn');
      await page.waitForSelector('#comment-composer:not([hidden])');
      await page.click('#comment-save');
      await page.waitForFunction(() => {
        const imgs = Array.from(document.querySelectorAll('.note-card[data-kind="motion"] .motion-filmstrip img'));
        return imgs.length === 5 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      }, { timeout: 25000 });
      const motionNote = readStore(storePath).comments.find((c) => c.kind === 'motion');
      assert.equal(motionNote?.motionSpec?.motionTier, 'impression', 'Motion pin must save clean keyword motionTier, not truncated prose');
      const filmstripDarkAvg = await page.evaluate(() => {
        const img = document.querySelector('.note-card[data-kind="motion"] .motion-filmstrip img');
        const c = document.createElement('canvas');
        c.width = 40;
        c.height = 20;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 40, 20);
        const px = ctx.getImageData(2, 2, 1, 1).data;
        return Math.round((px[0] + px[1] + px[2]) / 3);
      });
      assert.ok(filmstripDarkAvg < 90, `Motion filmstrip capture must preserve active dark Taste Compass mood (avg rgb < 90), got ${filmstripDarkAvg}`);

      // 5. Focal Inspector clicks behind .clickable-parent::after on Card photo & auto-scrolls #focal-card into view
      await page.click('#inspect-btn');
      await page.click('#inspect-focal-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
      await page.evaluate(() => {
        document.getElementById('dual-frame-desktop').contentDocument.getElementById('card-photo').scrollIntoView({ block: 'center' });
      });
      await settleLayoutFrames(page);
      const cardPhotoBox = await page.frameLocator('#dual-frame-desktop').locator('#card-photo').boundingBox();
      await page.mouse.click(cardPhotoBox.x + cardPhotoBox.width / 2, cardPhotoBox.y + cardPhotoBox.height / 2);
      await page.waitForSelector('#focal-card:not([hidden])');
      assert.equal(await page.locator('#focal-comp-badge').innerText(), 'Card', 'Clicking card photo behind .clickable-parent::after must resolve Card');
      const focalVisibleInRail = await page.evaluate(() => {
        const rail = document.querySelector('#pane-design .rail-scroll');
        const card = document.getElementById('focal-card');
        const rr = rail.getBoundingClientRect();
        const cr = card.getBoundingClientRect();
        return cr.top >= rr.top - 4 && cr.top < rr.bottom;
      });
      assert.equal(focalVisibleInRail, true, '#focal-card must auto-scroll into view inside Tune rail');
      await page.click('#focal-close');

      // Also verify Tune -> Pick element (strictClick: true) clicks right through .clickable-parent::after onto the Card photo!
      await page.click('#tune-pick-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?.state?.tunePickMode === true);
      const cardPhotoBox2 = await page.frameLocator('#dual-frame-desktop').locator('#card-photo').boundingBox();
      await page.mouse.click(cardPhotoBox2.x + cardPhotoBox2.width / 2, cardPhotoBox2.y + cardPhotoBox2.height / 2);
      await page.waitForSelector('#focal-card:not([hidden])');
      assert.equal(await page.locator('#focal-comp-badge').innerText(), 'Card', 'Tune Pick element over card photo behind .clickable-parent::after must open Card focal inspector');
      await page.click('#focal-close');
      await page.click('#tune-close');

      // 6. Remix outline stays aligned when scrolled, 3-up Compare Keep tears down all iframes AND keeps unrelated Draft unsent
      await page.click('[data-cmd="remix"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._remixMode === true);
      await page.evaluate(() => {
        document.getElementById('dual-frame-desktop').contentDocument.getElementById('work').scrollIntoView({ block: 'center' });
      });
      await settleLayoutFrames(page);
      const workBox = await page.frameLocator('#dual-frame-desktop').locator('#work').boundingBox();
      await page.mouse.click(workBox.x + 60, workBox.y + 40);
      await page.waitForSelector('#remix-composer:not([hidden])');
      // Scroll the iframe by 180px and confirm hoverBox tracks the section top within 4px
      const remixAligned = await page.evaluate(async () => {
        const ifr = document.getElementById('dual-frame-desktop');
        const win = ifr.contentWindow;
        const sec = ifr.contentDocument.getElementById('work');
        win.scrollBy(0, 180);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const sr = sec.getBoundingClientRect();
        const hb = ifr.contentDocument.querySelector('baseline-review-overlay').shadowRoot.querySelector('.hover-box');
        const hr = hb.getBoundingClientRect();
        return Math.abs(hr.top - sr.top) <= 4;
      });
      assert.equal(remixAligned, true, 'Remix purple outline must track section alignment when scrolled');

      // Keep variant A from 3-up Compare while earlier Compass comment is still an unsent Draft
      await page.click('#variant-compare-btn');
      await page.waitForSelector('#remix-compare-stage:not([hidden])');
      assert.equal(await page.locator('#remix-compare-grid iframe').count(), 2);
      await page.click('#remix-compare-exit');
      await page.waitForSelector('#remix-compare-stage', { state: 'hidden' });
      assert.equal(await page.locator('#remix-compare-grid iframe').count(), 0, 'Exit 3-up must tear down all compare iframes');

      await page.click('#variant-compare-btn');
      await page.waitForSelector('#remix-compare-grid iframe');
      await page.click('#remix-compare-grid [data-compare-keep="a"]');
      await page.waitForSelector('#remix-compare-stage', { state: 'hidden' });
      assert.equal(await page.locator('#remix-compare-grid iframe').count(), 0, 'Keep from 3-up must tear down all compare iframes');
      await page.click('#tab-notes');
      const compassDraftBadge = await page.locator('#notes-list .note-card[data-kind="compass"] .note-status').innerText();
      assert.equal(compassDraftBadge, 'Draft', 'Keep must NOT flush unrelated Draft notes into Sent');

      // 7. Round Wipe Curtain: #round-frame-before has full curtain width identical to #round-frame-after, and badges sit at bottom corners clear of header
      await page.click('#rounds-btn');
      await page.waitForSelector('#round-stage:not([hidden])');
      const curtainGeom = await page.evaluate(() => {
        const cur = document.getElementById('round-curtain').getBoundingClientRect();
        const before = document.getElementById('round-frame-before').getBoundingClientRect();
        const after = document.getElementById('round-frame-after').getBoundingClientRect();
        const b1 = document.getElementById('round-badge-before').getBoundingClientRect();
        const b2 = document.querySelector('#round-curtain .compare-badge--right').getBoundingClientRect();
        const clip = getComputedStyle(document.getElementById('round-top')).clipPath;
        return {
          beforeWidth: Math.round(before.width),
          afterWidth: Math.round(after.width),
          badgesAtBottom: b1.top > cur.top + cur.height / 2 && b2.top > cur.top + cur.height / 2,
          clip,
        };
      });
      assert.equal(curtainGeom.beforeWidth, curtainGeom.afterWidth, '#round-frame-before must match full curtain width of #round-frame-after');
      assert.equal(curtainGeom.badgesAtBottom, true, 'Round N and Current badges must sit at bottom corners clear of site header');
      assert.match(curtainGeom.clip, /inset\(/);
      await page.click('#round-exit-btn');

      // 8. Live activity feedback: Send -> ack -> elapsed timer + progress SSE ticker + pulsing Working card + >60s quiet hint
      await page.click('#send-submit');
      await page.waitForSelector('#send-status[data-state="waiting"]:not([hidden])');
      const openCompassId = readStore(storePath).comments.find((c) => c.kind === 'compass').id;
      execFileSync(process.execPath, [SCRIPT, 'ack', openCompassId, '--store', storePath], { encoding: 'utf8' });
      await page.waitForSelector('#send-status[data-state="working"]:not([hidden])');
      assert.match(await page.locator('#send-status-elapsed').innerText(), /· \d+:\d{2}/);
      assert.equal(await page.locator(`#notes-list .note-card[data-comment-id="${openCompassId}"]`).getAttribute('data-lifecycle'), 'working');

      execFileSync(process.execPath, [SCRIPT, 'progress', 'Updating global.css dark-ground tokens', '--store', storePath], { encoding: 'utf8' });
      await page.waitForFunction(() => document.getElementById('send-status-step')?.textContent?.includes('Updating global.css dark-ground tokens'));

      // Simulate quiet > 60s by backdating store timestamps and pushing revision -> honest heartbeat hint appears
      const quietStore = readStore(storePath);
      const oldTs = new Date(Date.now() - 95_000).toISOString();
      quietStore.lastSentAt = oldTs;
      quietStore.agentActivity = { message: 'Updating global.css dark-ground tokens', updatedAt: oldTs };
      for (const c of quietStore.comments) {
        c.createdAt = oldTs;
        c.updatedAt = oldTs;
        if (c.sentAt) c.sentAt = oldTs;
      }
      quietStore.revision += 1;
      writeStore(storePath, quietStore);
      await page.waitForSelector('#send-status-hint:not([hidden])', { timeout: 6000 });
      assert.match(await page.locator('#send-status-hint').innerText(), /Quiet for 1m\+/);

      // Verify a newer scoped Keep / Generate now after an older completed Send round resets the elapsed timer to 0:0x,
      // stays in "waiting" (not falsely "working" from the prior round's resolved notes), and clears stale agentActivity!
      const allOpenIds = readStore(storePath).comments.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed').map((c) => c.id);
      if (allOpenIds.length) {
        execFileSync(process.execPath, [SCRIPT, 'resolve', ...allOpenIds, '--store', storePath], { encoding: 'utf8' });
      }
      const postRoundStore = readStore(storePath);
      const twentyMinsAgo = new Date(Date.now() - 20 * 60_000).toISOString();
      postRoundStore.lastSentAt = twentyMinsAgo;
      postRoundStore.agentActivity = { message: 'Stale prior step', updatedAt: twentyMinsAgo };
      for (const c of postRoundStore.comments) {
        c.createdAt = twentyMinsAgo;
        c.updatedAt = twentyMinsAgo;
        if (c.sentAt) c.sentAt = twentyMinsAgo;
      }
      postRoundStore.revision += 1;
      writeStore(storePath, postRoundStore);
      await page.waitForSelector('#send-status[data-state="done"]:not([hidden])', { timeout: 6000 });

      const scopedRes = await page.evaluate(async () => {
        const res = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'remix',
            sendNow: true,
            page: '/',
            selector: '#work',
            sectionSelector: '#work',
            sectionLabel: 'Selected Work',
            label: 'Selected Work',
            variantCount: 3,
            text: 'Fresh scoped remix',
          }),
        });
        return res.ok;
      });
      assert.equal(scopedRes, true);
      await page.waitForSelector('#send-status[data-state="waiting"]:not([hidden])', { timeout: 6000 });
      const scopedElapsed = await page.locator('#send-status-elapsed').innerText();
      assert.match(scopedElapsed, /^· 0:0\d$/, `Scoped Generate now after an old Send round must start elapsed timer at 0:0x, got "${scopedElapsed}"`);
      assert.equal(await page.locator('#send-status-step').isHidden(), true, 'Scoped Generate now must clear stale agentActivity step text');
      assert.equal(await page.locator('#send-status-hint').isHidden(), true, 'Scoped Generate now must clear stale >60s quiet hint');

      // Zero page errors and zero ResizeObserver loop console errors!
      assert.deepEqual(pageErrors, [], `Unexpected pageerror: ${pageErrors.join('; ')}`);
      const roErrors = consoleErrors.filter((msg) => /ResizeObserver loop/i.test(msg));
      assert.deepEqual(roErrors, [], `Unexpected ResizeObserver console error: ${roErrors.join('; ')}`);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Cycle 3 polish — focal disconnect cleanup on Keep B & DOM removal + Dual preset sync + selection clear, multi-row Motion Scrubber >= 10px pill gap, 1024px header zero clip with Rounds+Checks+Mode, and Round Wipe Curtain unobstructed footer badges + live Current sync', { timeout: 90000 }, async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-c3-browser-'));
    const storePath = path.join(dir, 'review-comments.json');
    writeFileSync(path.join(dir, 'AGENTS.md'), [
      '# Cycle 3 Showcase Fixture',
      '',
      '## Art Direction Record',
      '- **Aesthetic Lane:** Editorial Paper',
      '- **Narrative Metaphor:** Kinetic showcase monograph',
      '- **Typography Pairing:** Display: Georgia; Body: system-ui',
      '- **Motion Tier:** impression — "multi-section scroll choreography with GSAP"',
      '- **Token Physics:**',
      '  - Canvas: warm cream #f6f2ea',
      '  - Action/Accent: deep pine #1f5c4a',
      '  - Borders: warm stone #d8d0c3',
      '  - Spatial Density: balanced',
      '- **Site Anti-Patterns:** Generic gradients; Stock cards',
    ].join('\n'));

    // > 400-char SVG data URI to also verify long-src fallback matching across Dual panes
    const padComment = 'x'.repeat(300);
    const svgPhotoA = 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><!--${padComment}--><rect width="600" height="400" fill="#0f172a"/><circle cx="180" cy="180" r="90" fill="#38bdf8"/></svg>`,
    );
    const svgPhotoB = 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><!--${padComment}--><rect width="600" height="400" fill="#1c1917"/><circle cx="300" cy="120" r="95" fill="#f59e0b"/></svg>`,
    );
    const svgHero = 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#1e293b"/><rect x="0" y="0" width="800" height="160" fill="#334155"/></svg>`,
    );
    const svgMobileBadge = 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24"><rect width="48" height="24" fill="#64748b"/></svg>`,
    );

    const buildIndexHtml = (heroHeading = 'Kinetic Showcase Opening') => `<!doctype html>
<html lang="en" data-surface="light">
<head><meta charset="utf-8"><title>Cycle 3 Polish Fixture</title>
<style>
  :root {
    --color-page: #f6f2ea;
    --color-surface: #ece6da;
    --color-border: #d8d0c3;
    --color-text: #1c1917;
    --color-muted: #57534e;
    --color-action: #1f5c4a;
    --color-on-action: #ffffff;
    --color-link: #1f5c4a;
    --radius-card: 12px;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--color-page); color: var(--color-text); font-family: system-ui, sans-serif; }
  header.site-header { display: flex; justify-content: space-between; padding: 14px 28px; border-bottom: 1px solid var(--color-border); background: var(--color-page); }
  main > section { padding: 48px 28px; min-height: 360px; border-bottom: 1px solid var(--color-border); background: var(--color-page); }
  .hero-photo { width: 100%; max-width: 560px; height: 220px; object-fit: cover; display: block; border-radius: 8px; }
  .card-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .card { border: 1px solid var(--color-border); border-radius: var(--radius-card); background: var(--color-surface); overflow: hidden; }
  .card-media { aspect-ratio: 3 / 2; overflow: hidden; }
  .card-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .card-body { padding: 14px; }
</style>
</head>
<body>
  <header class="site-header"><a href="/">Showcase</a><nav><a href="#cards">Cards</a></nav></header>
  <main>
    <section id="hero">
      <h1 id="hero-h1">${heroHeading}</h1>
      <p id="hero-copy">Full-height opening narrative copy that sits near the bottom of the curtain viewport when diff tray is open.</p>
      <img id="hero-photo" class="hero-photo" src="${svgHero}" alt="Hero architectural frame">
    </section>
    <section id="cards">
      <h2>Deeply Nested Photo Cards</h2>
      <div class="l1"><div class="l2"><div class="l3"><div class="l4"><div class="l5"><div class="card-grid">
        <article class="card">
          <div class="l6"><div class="l7"><div class="card-media"><picture><img src="${svgPhotoA}" alt="First nested card"></picture></div></div></div>
          <div class="card-body"><h3>First Card</h3><p>Sibling card with identical deep structure.</p></div>
        </article>
        <article class="card">
          <div class="l6"><div class="l7"><div class="card-media"><picture><img src="${svgPhotoB}" alt="Second nested card"></picture></div></div></div>
          <div class="card-body"><h3>Second Card</h3><p>Target photo for Dual preset sync and Keep B swap.</p></div>
        </article>
      </div></div></div></div></div></div>
    </section>
    <section id="chapter-3"><h2>Chapter 03: Material Grain</h2><p>Scroll marker section 3.</p></section>
    <section id="chapter-4"><h2>Chapter 04: Tactile Ledger</h2><p>Scroll marker section 4.</p></section>
    <section id="chapter-5"><h2>Chapter 05: Spatial Rhythm</h2><p>Scroll marker section 5.</p></section>
    <section id="chapter-6"><h2>Chapter 06: Typographic Scale</h2><p>Scroll marker section 6.</p></section>
    <section id="chapter-7"><h2>Chapter 07: Kinetic Runway</h2><p>Scroll marker section 7.</p></section>
    <section id="chapter-8"><h2>Chapter 08: Archival Index</h2><p>Scroll marker section 8.</p></section>
    <section id="chapter-9"><h2>Chapter 09: Colophon</h2><p>Scroll marker section 9.</p></section>
    <section id="chapter-10"><h2>Chapter 10: Closing Credits</h2><p>Scroll marker section 10.</p></section>
  </main>
  <script>
    if (window.innerWidth <= 600) {
      const mobileBadge = document.createElement('img');
      mobileBadge.src = '${svgMobileBadge}';
      mobileBadge.alt = 'Mobile header badge';
      mobileBadge.style.cssText = 'width:32px;height:16px;';
      document.querySelector('header.site-header')?.prepend(mobileBadge);
    }
  </script>
</body>
</html>`;
    writeFileSync(path.join(dir, 'index.html'), buildIndexHtml());

    publishVariant({
      storeDir: dir,
      id: 'r-cards',
      key: 'a',
      label: 'Editorial Grid A',
      route: '/',
      sectionSelector: '#cards',
      sectionLabel: 'Deeply Nested Photo Cards',
      blind: true,
      html: '<section class="rmx-cards-a"><h2>Replaced Cards A</h2><p>Variant A copy without original photo.</p></section>',
      css: '.rmx-cards-a { padding: 48px 28px; }',
    });
    publishVariant({
      storeDir: dir,
      id: 'r-cards',
      key: 'b',
      label: 'Editorial Grid B',
      route: '/',
      sectionSelector: '#cards',
      sectionLabel: 'Deeply Nested Photo Cards',
      blind: true,
      html: `<section class="rmx-cards-b" id="kept-variant-b"><h2 id="kept-b-heading">Kept Variant B Showcase</h2><p>Replaced section after Keep B.</p><img id="kept-b-photo" src="${svgPhotoB}" alt="Variant B photo" style="width:280px;height:180px;object-fit:cover;display:block;"></section>`,
      css: '.rmx-cards-b { padding: 48px 28px; }',
    });

    const server = createReviewServer({ dir, port: 0, store: storePath, projectRoot: dir, noCapture: true, compareUrl: 'https://example.com' });
    const { chromium } = await import('@playwright/test');
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const base = `http://127.0.0.1:${server.address().port}`;
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const pageErrors = [];
      const consoleErrors = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      await page.goto(`${base}/__review/shell?path=/&dual=1`, { waitUntil: 'load' });
      await page.waitForFunction(() => Boolean(
        document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('cards')
        && document.getElementById('dual-frame-phone')?.contentDocument?.getElementById('cards')
      ));

      // 1. Multi-row Motion Scrubber (>= 10 markers) maintains >= 10px gap below .mode-pill at 1440x900 AND 1024x768
      await page.waitForSelector('#motion-scrubber:not([hidden])');
      await page.waitForFunction(() => document.querySelectorAll('#scrubber-markers .scrubber-mark').length >= 10);
      for (const vp of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
        await page.setViewportSize(vp);
        await page.waitForFunction((w) => window.innerWidth === w, vp.width);
        await settleLayoutFrames(page);
        const spacing = await page.evaluate(() => {
          const scrubber = document.getElementById('motion-scrubber');
          const pill = document.getElementById('mode-pill');
          const stageCol = document.getElementById('stage-col');
          const sr = scrubber.getBoundingClientRect();
          const pr = pill.getBoundingClientRect();
          const cssVarH = parseFloat(getComputedStyle(stageCol).getPropertyValue('--br-scrubber-h')) || 0;
          const clipped = Array.from(document.querySelectorAll('#scrubber-markers .scrubber-mark')).filter((m) => {
            const mr = m.getBoundingClientRect();
            return mr.right > sr.right + 1 || mr.left < sr.left - 1;
          }).length;
          return {
            scrubberH: Math.round(sr.height),
            cssVarH: Math.round(cssVarH),
            gap: Math.round((sr.top - pr.bottom) * 10) / 10,
            clipped,
          };
        });
        assert.ok(Math.abs(spacing.scrubberH - spacing.cssVarH) <= 2, `--br-scrubber-h (${spacing.cssVarH}) must track live #motion-scrubber height (${spacing.scrubberH}) at ${vp.width}x${vp.height}`);
        assert.ok(spacing.gap >= 10, `.mode-pill must stay >= 10px above multi-row #motion-scrubber at ${vp.width}x${vp.height}, got ${spacing.gap}px (scrubberH=${spacing.scrubberH})`);
        assert.equal(spacing.clipped, 0, `Scrubber markers must not clip horizontally at ${vp.width}x${vp.height}`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForFunction(() => window.innerWidth === 1440);
      await settleLayoutFrames(page);

      // 2. Focal presets reliably update inline object-position in BOTH 1440px and 390px panes on deeply-nested 2nd card photo,
      //    Save focal note clears stray text selection, and Keep B / DOM replacement removes .focal-overlay & closes #focal-card!
      await page.click('#inspect-btn');
      await page.click('#inspect-focal-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
      await page.evaluate(() => {
        const imgs = document.getElementById('dual-frame-desktop').contentDocument.querySelectorAll('#cards img');
        imgs[1]?.scrollIntoView({ block: 'center' });
      });
      await settleLayoutFrames(page);
      const secondCardImgBox = await page.frameLocator('#dual-frame-desktop').locator('#cards img').nth(1).boundingBox();
      await page.mouse.click(secondCardImgBox.x + secondCardImgBox.width / 2, secondCardImgBox.y + secondCardImgBox.height / 2);
      await page.waitForSelector('#focal-card:not([hidden])');

      for (const [preset, expected] of [
        ['50,25', '50% 25%'],
        ['25,50', '25% 50%'],
        ['75,50', '75% 50%'],
        ['50,50', '50% 50%'],
        ['50,25', '50% 25%'],
      ]) {
        await page.click(`#focal-presets button[data-focal-preset="${preset}"]`);
        await page.waitForFunction((exp) => {
          const dImgs = document.getElementById('dual-frame-desktop')?.contentDocument?.querySelectorAll('#cards img');
          const pImgs = document.getElementById('dual-frame-phone')?.contentDocument?.querySelectorAll('#cards img');
          return dImgs?.[1]?.style?.objectPosition === exp && pImgs?.[1]?.style?.objectPosition === exp;
        }, expected, { timeout: 5000 });
        const positions = await page.evaluate(() => {
          const dImgs = document.getElementById('dual-frame-desktop').contentDocument.querySelectorAll('#cards img');
          const pImgs = document.getElementById('dual-frame-phone').contentDocument.querySelectorAll('#cards img');
          return {
            coord: document.getElementById('focal-coord')?.textContent?.trim(),
            desk0: dImgs[0]?.style?.objectPosition || '',
            desk1: dImgs[1]?.style?.objectPosition || '',
            phone0: pImgs[0]?.style?.objectPosition || '',
            phone1: pImgs[1]?.style?.objectPosition || '',
          };
        });
        assert.equal(positions.coord, `focus="${expected}"`);
        assert.equal(positions.desk1, expected, `1440px pane 2nd card photo must update to ${expected}`);
        assert.equal(positions.phone1, expected, `390px pane 2nd card photo must update to ${expected}`);
        assert.equal(positions.desk0, '', '1st card sibling photo must not be overwritten when selector is deeply nested');
        assert.equal(positions.phone0, '', '390px 1st card sibling photo must not be overwritten');
      }

      // Create stray text selection in both shell and iframe, then click Save focal note -> both selections must clear!
      await page.evaluate(() => {
        const shellTarget = document.getElementById('focal-coord');
        const r1 = document.createRange();
        r1.selectNodeContents(shellTarget);
        const s1 = window.getSelection();
        s1.removeAllRanges();
        s1.addRange(r1);
        const ifrDoc = document.getElementById('dual-frame-desktop').contentDocument;
        const ifrWin = document.getElementById('dual-frame-desktop').contentWindow;
        const h1 = ifrDoc.getElementById('hero-h1');
        const r2 = ifrDoc.createRange();
        r2.selectNodeContents(h1);
        const s2 = ifrWin.getSelection();
        s2.removeAllRanges();
        s2.addRange(r2);
      });
      await page.click('#focal-save');
      await page.waitForFunction(() => document.getElementById('focal-save')?.textContent?.includes('Saved'));
      const selAfterSave = await page.evaluate(() => ({
        shellCollapsed: Boolean(window.getSelection()?.isCollapsed ?? true),
        frameCollapsed: Boolean(document.getElementById('dual-frame-desktop').contentWindow.getSelection()?.isCollapsed ?? true),
      }));
      assert.equal(selAfterSave.shellCollapsed, true, 'Save focal note must clear stray shell text selection');
      assert.equal(selAfterSave.frameCollapsed, true, 'Save focal note must clear stray iframe text selection');

      // Confirm .focal-overlay is currently active in both Dual panes before Keep B
      const overlaysBeforeKeep = await page.evaluate(() => ({
        desk: Boolean(document.getElementById('dual-frame-desktop').contentDocument.querySelector('baseline-review-overlay')?.shadowRoot?.querySelector('.focal-overlay')),
        phone: Boolean(document.getElementById('dual-frame-phone').contentDocument.querySelector('baseline-review-overlay')?.shadowRoot?.querySelector('.focal-overlay')),
      }));
      assert.deepEqual(overlaysBeforeKeep, { desk: true, phone: true });

      // Keep B from Remix 3-up Compare replaces #cards -> .focal-overlay must vanish in BOTH panes and #focal-card must close!
      await page.click('#tab-remix');
      await page.click('#variant-compare-btn');
      await page.waitForSelector('#remix-compare-grid [data-compare-keep="b"]');
      await page.click('#remix-compare-grid [data-compare-keep="b"]');
      await page.waitForSelector('#remix-compare-stage', { state: 'hidden' });
      await page.waitForFunction(() => Boolean(document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('kept-variant-b')));
      await page.waitForSelector('#focal-card', { state: 'hidden' });
      const overlaysAfterKeep = await page.evaluate(() => ({
        desk: document.getElementById('dual-frame-desktop').contentDocument.querySelector('baseline-review-overlay')?.shadowRoot?.querySelectorAll('.focal-overlay').length || 0,
        phone: document.getElementById('dual-frame-phone').contentDocument.querySelector('baseline-review-overlay')?.shadowRoot?.querySelectorAll('.focal-overlay').length || 0,
      }));
      assert.deepEqual(overlaysAfterKeep, { desk: 0, phone: 0 }, 'Replacing section via Keep B must remove stale .focal-overlay in both panes');

      // Also verify arbitrary DOM removal of an active focal image triggers MutationObserver cleanup
      await page.click('#inspect-btn');
      await page.click('#inspect-focal-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
      await page.evaluate(() => {
        document.getElementById('dual-frame-desktop').contentDocument.getElementById('hero-photo').scrollIntoView({ block: 'center' });
      });
      await settleLayoutFrames(page);
      const heroImgBox = await page.frameLocator('#dual-frame-desktop').locator('#hero-photo').boundingBox();
      await page.mouse.click(heroImgBox.x + heroImgBox.width / 2, heroImgBox.y + heroImgBox.height / 2);
      await page.waitForSelector('#focal-card:not([hidden])');
      await page.evaluate(() => {
        document.getElementById('dual-frame-desktop').contentDocument.getElementById('hero-photo')?.remove();
      });
      await page.waitForSelector('#focal-card', { state: 'hidden' });
      const heroOverlaysAfterRemove = await page.evaluate(() => ({
        desk: document.getElementById('dual-frame-desktop').contentDocument.querySelector('baseline-review-overlay')?.shadowRoot?.querySelectorAll('.focal-overlay').length || 0,
        phone: document.getElementById('dual-frame-phone').contentDocument.querySelector('baseline-review-overlay')?.shadowRoot?.querySelectorAll('.focal-overlay').length || 0,
      }));
      assert.deepEqual(heroOverlaysAfterRemove, { desk: 0, phone: 0 }, 'DOM removal of active focal image must clean up .focal-overlay and close #focal-card');

      // 3. 1024x768 header check under worst-case crowding (Compare + Rounds + Checks + Mode + status + remix-pending + stress label): zero clip, zero pairwise overlap!
      await page.click('#tab-notes');
      await page.click('#send-submit');
      await page.waitForSelector('#round-status:not([hidden]), #remix-pending:not([hidden])');
      await page.waitForSelector('#rounds-btn:not([hidden])');
      await page.evaluate(() => {
        const rs = document.getElementById('round-status');
        rs.hidden = false;
        document.getElementById('round-status-text').textContent = 'Sent · waiting for agent to finish round';
        const rp = document.getElementById('remix-pending');
        rp.hidden = false;
        document.getElementById('remix-pending-text').textContent = 'Generating 3 variants';
        document.getElementById('inspect-btn-label').textContent = 'Inspect · Long copy';
      });
      for (const vp of [{ width: 1180, height: 768 }, { width: 1024, height: 768 }]) {
        await page.setViewportSize(vp);
        await page.waitForFunction((w) => window.innerWidth === w, vp.width);
        await settleLayoutFrames(page);
        const headerGeom = await page.evaluate(() => {
          const bar = document.querySelector('header.bar');
          const barRect = bar.getBoundingClientRect();
          const leftRect = bar.querySelector('.bar-left').getBoundingClientRect();
          const centerRect = bar.querySelector('.bar-center').getBoundingClientRect();
          const rightRect = bar.querySelector('.bar-right').getBoundingClientRect();
          const brandDisplay = getComputedStyle(bar.querySelector('.brand-title')).display;
          const rsMaxW = getComputedStyle(document.getElementById('round-status')).maxWidth;
          const items = Array.from(bar.querySelectorAll('.bar-left > *, .bar-center > *, .bar-right > *')).filter((el) => {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return !el.hidden && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
          });
          const overlaps = [];
          for (let i = 0; i < items.length; i++) {
            const a = items[i].getBoundingClientRect();
            for (let j = i + 1; j < items.length; j++) {
              const b = items[j].getBoundingClientRect();
              if (a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5) {
                overlaps.push(`${items[i].id || items[i].className}<->${items[j].id || items[j].className}`);
              }
            }
          }
          const clipped = items.filter((el) => {
            const r = el.getBoundingClientRect();
            return r.left < -0.5 || r.right > window.innerWidth + 0.5 || r.bottom > barRect.bottom + 1;
          }).map((el) => ({ id: el.id || el.className, left: Math.round(el.getBoundingClientRect().left), right: Math.round(el.getBoundingClientRect().right) }));
          return {
            barH: Math.round(barRect.height),
            brandDisplay,
            rsMaxW,
            overlaps,
            clipped,
            leftOverlapsCenter: leftRect.right > centerRect.left + 1,
            centerOverlapsRight: centerRect.right > rightRect.left + 1,
          };
        });
        assert.equal(headerGeom.brandDisplay, 'none', `.brand-title must hide at <= 1180px (checked ${vp.width}px)`);
        assert.ok(headerGeom.barH <= 48, `header.bar must stay <= 48px at ${vp.width}px, got ${headerGeom.barH}px`);
        assert.deepEqual(headerGeom.clipped, [], `All header controls must remain 100% inside ${vp.width}px viewport`);
        assert.deepEqual(headerGeom.overlaps, [], `No header child controls may overlap at ${vp.width}px`);
        assert.equal(headerGeom.leftOverlapsCenter, false, `.bar-left must not overlap .bar-center at ${vp.width}px`);
        assert.equal(headerGeom.centerOverlapsRight, false, `.bar-center must not overlap .bar-right at ${vp.width}px`);
        if (vp.width === 1024) {
          assert.equal(headerGeom.rsMaxW, '84px', '.round-status max-width must cascade cleanly to 84px at 1024px');
        }
      }
      await page.evaluate(() => {
        document.getElementById('remix-pending').hidden = true;
        document.getElementById('inspect-btn-label').textContent = 'Inspect';
      });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForFunction(() => window.innerWidth === 1440);
      await settleLayoutFrames(page);

      // 4. Round Wipe Curtain: unobstructed footer badges below iframes (zero hero copy overlap with diff tray open)
      //    AND #round-frame-after (Current) reflects live page state (mounted Keep B variant + post-variant copy & focal edits + live Tune dark --color-page + fresh disk edit)!
      await page.click('#tune-toggle');
      await page.waitForSelector('#mood-colors input[aria-label="--color-page"]');
      await page.evaluate(() => {
        const inp = document.querySelector('#mood-colors input[aria-label="--color-page"]');
        inp.value = '#18181b';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForFunction(() => {
        const f = document.getElementById('dual-frame-desktop');
        const doc = f?.contentDocument;
        const win = f?.contentWindow;
        return Boolean(doc && win && win.getComputedStyle(doc.documentElement).getPropertyValue('--color-page').trim().toLowerCase() === '#18181b');
      });
      await page.click('#tune-close');

      // Also pick focal on #kept-b-photo inside Variant B and add an open copy edit on #kept-b-heading inside Variant B
      await page.click('#inspect-btn');
      await page.click('#inspect-focal-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
      await page.evaluate(() => {
        document.getElementById('dual-frame-desktop').contentDocument.getElementById('kept-b-photo')?.scrollIntoView({ block: 'center' });
      });
      await settleLayoutFrames(page);
      const keptBPhotoBox = await page.frameLocator('#dual-frame-desktop').locator('#kept-b-photo').boundingBox();
      await page.mouse.click(keptBPhotoBox.x + keptBPhotoBox.width / 2, keptBPhotoBox.y + keptBPhotoBox.height / 2);
      await page.waitForSelector('#focal-card:not([hidden])');
      await page.click('#focal-presets button[data-focal-preset="25,50"]');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.getElementById('kept-b-photo')?.style?.objectPosition === '25% 50%');
      await page.evaluate(async () => {
        await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            page: '/',
            kind: 'copy',
            selector: '#kept-b-heading',
            text: 'Update Variant B heading copy',
            copyChanges: [{ selector: '#kept-b-heading', before: 'Kept Variant B Showcase', after: 'Synced Variant B Live Headline' }],
          }),
        });
      });
      await page.click('#tab-notes');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card').length >= 2);

      await page.click('#rounds-btn');
      await page.waitForSelector('#round-stage:not([hidden])');
      await page.selectOption('#round-select', 'round-1');
      await page.waitForFunction(() => {
        const aDoc = document.getElementById('round-frame-after')?.contentDocument;
        return Boolean(
          aDoc?.getElementById('kept-variant-b')
          && aDoc?.getElementById('__br-mood')
          && aDoc?.getElementById('kept-b-heading')?.textContent?.trim() === 'Synced Variant B Live Headline'
          && aDoc?.getElementById('kept-b-photo')?.style?.objectPosition === '25% 50%'
        );
      }, { timeout: 10000 });

      const roundCheck = await page.evaluate(() => {
        const cur = document.getElementById('round-curtain').getBoundingClientRect();
        const beforeF = document.getElementById('round-frame-before').getBoundingClientRect();
        const afterF = document.getElementById('round-frame-after').getBoundingClientRect();
        const b1 = document.getElementById('round-badge-before').getBoundingClientRect();
        const b2 = document.querySelector('#round-curtain .compare-badge--right').getBoundingClientRect();
        const trayVisible = !document.getElementById('round-diff-tray').hidden;
        const aDoc = document.getElementById('round-frame-after').contentDocument;
        const aWin = document.getElementById('round-frame-after').contentWindow;
        const aOv = aDoc.querySelector('baseline-review-overlay');
        return {
          trayVisible,
          sameWidth: Math.round(beforeF.width) === Math.round(afterF.width),
          sameHeight: Math.round(beforeF.height) === Math.round(afterF.height),
          badgesBelowIframes: b1.top >= afterF.bottom - 1 && b2.top >= afterF.bottom - 1,
          badgesInsideCurtain: b1.bottom <= cur.bottom + 1 && b2.bottom <= cur.bottom + 1 && b1.top > cur.top + cur.height / 2,
          afterHasKeptB: Boolean(aDoc.getElementById('kept-variant-b')),
          afterVariantCopy: aDoc.getElementById('kept-b-heading')?.textContent?.trim() || '',
          afterVariantFocal: aDoc.getElementById('kept-b-photo')?.style?.objectPosition || '',
          afterBg: aWin.getComputedStyle(aDoc.body).backgroundColor,
          afterToolbarHidden: !aOv || aOv.shadowRoot?.querySelector('.toolbar')?.hidden === true,
          afterPinsHidden: !aOv || aOv.shadowRoot?.querySelector('.pins')?.hidden === true,
        };
      });
      assert.equal(roundCheck.trayVisible, true, '#round-diff-tray should be open');
      assert.equal(roundCheck.sameWidth, true, '#round-frame-before and #round-frame-after must match width');
      assert.equal(roundCheck.sameHeight, true, '#round-frame-before and #round-frame-after must match height');
      assert.equal(roundCheck.badgesBelowIframes, true, 'Round N and Current badges must sit strictly below iframes with zero overlap on hero copy');
      assert.equal(roundCheck.badgesInsideCurtain, true, 'Round N and Current badges must stay cleanly tucked inside #round-curtain bottom gutter');
      assert.equal(roundCheck.afterHasKeptB, true, 'Current curtain iframe must reflect mounted Keep B variant');
      assert.equal(roundCheck.afterVariantCopy, 'Synced Variant B Live Headline', 'Current curtain iframe must preserve open copy edits inside async-mounted variants');
      assert.equal(roundCheck.afterVariantFocal, '25% 50%', 'Current curtain iframe must preserve live focal edits inside async-mounted variants');
      assert.equal(roundCheck.afterBg, 'rgb(24, 24, 27)', 'Current curtain iframe must reflect live tuned dark --color-page (#18181b)');
      assert.equal(roundCheck.afterToolbarHidden, true, 'Current curtain iframe must keep overlay toolbar hidden');
      assert.equal(roundCheck.afterPinsHidden, true, 'Current curtain iframe must keep overlay pins hidden');

      // Exit curtain -> unloads frames cleanly; edit disk HTML without bumping store revision -> reopen curtain -> Current shows fresh disk HTML!
      await page.click('#round-exit-btn');
      await page.waitForSelector('#round-stage', { state: 'hidden' });
      const unloadedSrcs = await page.evaluate(() => ({
        before: document.getElementById('round-frame-before').getAttribute('src'),
        after: document.getElementById('round-frame-after').getAttribute('src'),
      }));
      assert.deepEqual(unloadedSrcs, { before: 'about:blank', after: 'about:blank' }, 'Exiting Round curtain must unload both curtain iframes');

      writeFileSync(path.join(dir, 'index.html'), buildIndexHtml('Live Disk Headline After Edit'));
      await page.click('#rounds-btn');
      await page.waitForSelector('#round-stage:not([hidden])');
      await page.waitForFunction(() => document.getElementById('round-frame-after')?.contentDocument?.getElementById('hero-h1')?.textContent?.trim() === 'Live Disk Headline After Edit', { timeout: 10000 });
      await page.click('#round-exit-btn');

      assert.deepEqual(pageErrors, [], `Unexpected pageerror: ${pageErrors.join('; ')}`);
      assert.deepEqual(consoleErrors, [], `Unexpected console.error: ${consoleErrors.join('; ')}`);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: Studio Shell live diagnostics detect clipped-text (overflow: hidden/clip & vertical), stuck-invisible, squeezed-column, upscaled-image, unready-canvas with interactive Jump/Pin AND zero false positives on clean pages', { timeout: 90000 }, async () => {
    const sharp = (await import('sharp')).default;
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-diag-boost-'));
    const storePath = path.join(dir, 'review-comments.json');

    // Create a tiny 60x40 raster PNG (for 4x upscaled-image detection), a 400x40 banner (for stretched/vertical upscale), and a 480x320 crisp PNG (clean)
    const smallPng = await sharp({ create: { width: 60, height: 40, channels: 3, background: { r: 40, g: 120, b: 180 } } }).png().toBuffer();
    const bannerPng = await sharp({ create: { width: 400, height: 40, channels: 3, background: { r: 160, g: 90, b: 30 } } }).png().toBuffer();
    const crispPng = await sharp({ create: { width: 480, height: 320, channels: 3, background: { r: 24, g: 92, b: 78 } } }).png().toBuffer();
    writeFileSync(path.join(dir, 'small-photo.png'), smallPng);
    writeFileSync(path.join(dir, 'banner-photo.png'), bannerPng);
    writeFileSync(path.join(dir, 'crisp-photo.png'), crispPng);

    const svgScaled = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#0f766e"/></svg>');

    // 1. Page with ALL silent defects (and ZERO documentElement horizontal overflow!)
    const defectiveHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Silent Defects Fixture</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; overflow-x: clip; font-family: system-ui, sans-serif; color: #18181b; background: #fafaf9; }
    main > section { padding: 20px 16px; border-bottom: 1px solid #e4e4e7; }
    .track-shell { overflow-x: clip; width: 100%; }
    .track-stage { width: 620px; }
    .track-stage h2 { white-space: nowrap; font-size: 26px; margin: 0 0 8px; }
    .track-stage p { white-space: nowrap; margin: 0; }
    .vert-clip-box { height: 40px; overflow-y: hidden; line-height: 22px; width: 260px; }
    .stuck-opening { opacity: 0; padding: 12px; min-height: 70px; background: #e4e4e7; }
    .squeezed-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .squeezed-col { display: block; padding: 6px; border: 1px solid #d4d4d8; text-decoration: none; color: inherit; }
    .upscaled-img { width: 240px; height: 160px; display: block; }
    .stretched-img { width: 320px; height: 180px; display: block; }
    .unready-shader { width: 240px; height: 120px; position: relative; background: #18181b; }
    .unready-shader canvas { width: 100%; height: 100%; display: block; }
    .spacer-tall { height: 1100px; }
    footer { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 16px; }
  </style>
</head>
<body>
  <main>
    <section id="opening-section">
      <h1>Silent Defect Harness</h1>
      <div id="stuck-opening-card" class="stuck-opening" data-motion-opening>
        <h3>Stuck Opening Element</h3>
        <p>This card stays invisible at opacity zero inside the viewport.</p>
      </div>
    </section>
    <section id="track-section">
      <div class="track-shell">
        <div class="track-stage">
          <h2 id="clipped-track-heading">Horizontal Track Heading Sliced Off Right Edge At 390px</h2>
          <p id="clipped-track-copy">Paragraph copy also extending well past the 390px phone edge inside overflow-x clip.</p>
        </div>
      </div>
      <div id="vert-clipped-box" class="vert-clip-box">
        <p>Line one of fixed height text box. Line two continues down cleanly. Line three gets vertically clipped past forty pixels. Line four is completely invisible.</p>
      </div>
    </section>
    <section id="squeezed-section">
      <div class="squeezed-grid">
        <a id="squeezed-col-1" class="squeezed-col" href="#1"><h3>First</h3><p>Multi-column prose squeezed under 150px wide on mobile screens.</p></a>
        <a id="squeezed-col-2" class="squeezed-col" href="#2"><h3>Second</h3><p>Sibling prose column also squeezed far too narrow at 390px.</p></a>
        <a id="squeezed-col-3" class="squeezed-col" href="#3"><h3>Third</h3><p>Third column forcing narrow phone wrapping across lines.</p></a>
      </div>
    </section>
    <section id="media-section">
      <img id="upscaled-photo" class="upscaled-img" src="/small-photo.png" alt="Upscaled raster photo">
      <img id="stretched-banner" class="stretched-img" src="/banner-photo.png" alt="Vertically stretched banner">
      <div id="unready-shader-box" class="unready-shader" data-shader-surface>
        <canvas width="0" height="0"></canvas>
      </div>
    </section>
    <section class="spacer-tall"><p>Tall spacer pushing footer far below fold for deep-pin scroll verification.</p></section>
  </main>
  <footer id="squeezed-footer">
    <div id="footer-col-1"><p>Footer column one prose squeezed narrow at phone width.</p></div>
    <div id="footer-col-2"><p>Footer column two prose squeezed narrow at phone width.</p></div>
    <div id="footer-col-3"><p>Footer column three prose squeezed narrow at phone width.</p></div>
  </footer>
</body>
</html>`;

    // 2. Clean page exercising every exclusion guard (zero false positives)
    const cleanHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Clean Exclusions Fixture</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; font-family: system-ui, sans-serif; color: #18181b; background: #fafaf9; }
    main > section { padding: 20px 16px; border-bottom: 1px solid #e4e4e7; }
    .ellipsis-btn { display: block; max-width: 150px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .btn-sheen { display: inline-flex; position: relative; overflow: hidden; padding: 10px 18px; background: #18181b; color: #fff; text-decoration: none; }
    .btn-sheen .sheen { position: absolute; left: 120%; top: 0; width: 60px; height: 100%; background: rgba(255,255,255,0.2); }
    .line-clamp-card { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; max-width: 240px; }
    .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
    .carousel-shell { position: relative; overflow: hidden; width: 100%; height: 64px; }
    .carousel-slide-off { position: absolute; top: 0; left: 105%; width: 320px; }
    .v-carousel { position: relative; overflow: hidden; width: 100%; height: 56px; }
    .v-slide-1 { height: 56px; }
    .v-slide-2 { position: absolute; top: 96px; left: 0; width: 100%; height: 56px; }
    .logo-ticker { overflow: hidden; width: 100%; }
    .logo-ticker__track { display: flex; gap: 24px; width: max-content; }
    .code-scroll { overflow-x: auto; max-width: 100%; }
    .code-scroll pre { width: 720px; margin: 0; }
    .clean-two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .pill-row { display: flex; gap: 8px; }
    .pill-item { padding: 4px 10px; border: 1px solid #d4d4d8; border-radius: 999px; }
    .crisp-img { width: 320px; height: 213px; display: block; }
    .cover-img { width: 240px; height: 260px; object-fit: cover; display: block; }
    .scaled-svg { width: 200px; height: 100px; display: block; }
    .ready-shader { width: 240px; height: 120px; background: #18181b; }
    .ready-shader canvas { width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>
  <main>
    <section id="clean-hero">
      <h1>Clean Accessible Page</h1>
      <p>Readable copy that stays neatly inside both 1440px desktop and 390px phone viewports.</p>
      <a href="#details" class="ellipsis-btn">Intentional single-line truncated navigation label with ellipsis</a>
      <a href="#work" class="btn-sheen">View projects<span class="sheen" aria-hidden="true"></span></a>
      <p class="line-clamp-card">Multi-line card excerpt intentionally clamped to two lines with webkit-line-clamp so longer editorial copy stays neat and scannable.</p>
      <span class="sr-only">Screen-reader-only announcement that extends wide off-screen</span>
      <div aria-hidden="true" style="opacity: 0; height: 60px; overflow: hidden;"><p style="white-space: nowrap; width: 900px;">Aria hidden decorative layer</p></div>
      <div hidden><p style="white-space: nowrap; width: 900px;">Hidden attribute element</p></div>
      <details>
        <summary>Closed disclosure summary</summary>
        <p style="white-space: nowrap; width: 900px; opacity: 0;">Hidden inside closed details panel</p>
      </details>
    </section>
    <section id="clean-sliders">
      <div class="carousel-shell">
        <div class="carousel-slide-active"><p>Active slide visible cleanly</p></div>
        <div class="carousel-slide-off"><h3>Off-screen slide two far past clip edge</h3></div>
      </div>
      <div class="v-carousel">
        <div class="v-slide-1"><p>Active vertical slide visible cleanly</p></div>
        <div class="v-slide-2"><p>Off-screen vertical slide below carousel</p></div>
      </div>
      <div class="logo-ticker" data-logo-ticker>
        <div class="logo-ticker__track"><p>Partner Alpha Studio</p><p>Partner Beta Foundry</p><p>Partner Gamma Press</p><p>Partner Delta Works</p></div>
      </div>
      <div class="code-scroll"><pre><p>Horizontal scrollable code strip that users can pan intentionally</p></pre></div>
    </section>
    <section id="clean-grid-media">
      <div class="clean-two-col">
        <article><h3>Column A</h3><p>At 390px this 2-col card is ~173px wide, well above 150px.</p></article>
        <article><h3>Column B</h3><p>Sibling card also stays above 150px at phone width.</p></article>
      </div>
      <div class="pill-row">
        <div class="pill-item">Design</div>
        <div class="pill-item">Astro</div>
        <div class="pill-item">CMS</div>
      </div>
      <img class="crisp-img" src="/crisp-photo.png" alt="Crisp raster photo">
      <img class="cover-img" src="/crisp-photo.png" alt="Object-fit cover cropped photo">
      <img class="scaled-svg" src="${svgScaled}" alt="Scalable vector graphic">
      <div class="ready-shader" data-shader-surface data-shader-ready="true">
        <canvas width="240" height="120"></canvas>
      </div>
      <div class="ready-shader" data-shader-surface style="margin-top: 2200px;">
        <canvas width="300" height="150"></canvas>
      </div>
    </section>
  </main>
</body>
</html>`;

    writeFileSync(path.join(dir, 'index.html'), defectiveHtml);
    writeFileSync(path.join(dir, 'clean.html'), cleanHtml);

    const server = createReviewServer({ dir, port: 0, store: storePath, projectRoot: dir, noCapture: true, mode: 'harden' });
    const { chromium } = await import('@playwright/test');
    let browser;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const pageErrors = [];
      const consoleErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

      // Part 1: Defective page in Dual mode (1440px + 390px)
      await page.goto(`${base}/__review/shell?path=/&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.getElementById('diag-btn')?.dataset.level === 'error', { timeout: 10000 });

      // Confirm page-level scrollWidth on phone pane is STILL <= 390 (the exact silent blind spot!)
      const phoneDocOverflow = await page.evaluate(() => {
        const win = document.getElementById('dual-frame-phone')?.contentWindow;
        return win ? win.document.documentElement.scrollWidth - win.innerWidth : -1;
      });
      assert.ok(phoneDocOverflow <= 1, `Fixture must reproduce silent overflow-x: clip (doc overflow <= 1, got ${phoneDocOverflow})`);

      await page.click('#diag-btn');
      await page.waitForSelector('#diag-pop:not([hidden])');
      await page.waitForFunction(() => document.querySelectorAll('#diag-list .diag-item').length >= 5, { timeout: 8000 });

      const diagItems = await page.evaluate(() => Array.from(document.querySelectorAll('#diag-list .diag-item')).map((li) => ({
        code: li.dataset.code || '',
        pane: li.dataset.pane || '',
        selector: li.dataset.selector || '',
        text: li.textContent || '',
        hasJump: Boolean(li.querySelector('[data-diag-act="jump"]')),
        hasPin: Boolean(li.querySelector('[data-diag-act="pin"]')),
      })));

      const phoneClippedHeading = diagItems.find((i) => i.code === 'clipped-text' && i.pane === 'phone' && i.selector.includes('clipped-track-heading'));
      const vertClipped = diagItems.find((i) => i.code === 'clipped-text' && /Vertically clipped/i.test(i.text) && i.selector.includes('vert-clipped-box'));
      const stuckItem = diagItems.find((i) => i.code === 'stuck-invisible' && i.selector.includes('stuck-opening-card'));
      const squeezedPhone = diagItems.find((i) => i.code === 'squeezed-column' && i.pane === 'phone' && i.selector.includes('squeezed-col-1'));
      const squeezedFooterPhone = diagItems.find((i) => i.code === 'squeezed-column' && i.pane === 'phone' && i.selector.includes('footer-col-1'));
      const squeezedDesktop = diagItems.find((i) => i.code === 'squeezed-column' && i.pane === 'desktop');
      const upscaledItem = diagItems.find((i) => i.code === 'upscaled-image' && i.selector.includes('upscaled-photo'));
      const stretchedItem = diagItems.find((i) => i.code === 'upscaled-image' && i.selector.includes('stretched-banner'));
      const unreadyCanvasItem = diagItems.find((i) => i.code === 'unready-canvas' && i.selector.includes('unready-shader-box'));

      assert.ok(phoneClippedHeading, `Expected phone clipped-text for #clipped-track-heading, got ${JSON.stringify(diagItems)}`);
      assert.ok(vertClipped, `Expected vertical clipped-text for #vert-clipped-box, got ${JSON.stringify(diagItems)}`);
      assert.ok(stuckItem, `Expected stuck-invisible for #stuck-opening-card, got ${JSON.stringify(diagItems)}`);
      assert.ok(squeezedPhone, `Expected phone squeezed-column on anchor card #squeezed-col-1, got ${JSON.stringify(diagItems)}`);
      assert.ok(squeezedFooterPhone, `Expected phone squeezed-column on direct footer grid #footer-col-1, got ${JSON.stringify(diagItems)}`);
      assert.equal(squeezedDesktop, undefined, 'Desktop 1440px 3-col grid must NOT trigger squeezed-column');
      assert.ok(upscaledItem, `Expected upscaled-image for #upscaled-photo, got ${JSON.stringify(diagItems)}`);
      assert.ok(stretchedItem, `Expected upscaled-image for vertically stretched #stretched-banner, got ${JSON.stringify(diagItems)}`);
      assert.ok(unreadyCanvasItem, `Expected unready-canvas for #unready-shader-box, got ${JSON.stringify(diagItems)}`);

      for (const item of [phoneClippedHeading, vertClipped, stuckItem, squeezedPhone, squeezedFooterPhone, upscaledItem, stretchedItem, unreadyCanvasItem]) {
        assert.equal(item.hasJump, true, `${item.code} must have Jump button`);
        assert.equal(item.hasPin, true, `${item.code} must have Pin button`);
      }

      // Verify #diag-pop fits cleanly inside a narrow 1024px shell viewport without clipping Jump/Pin buttons
      await page.setViewportSize({ width: 1024, height: 760 });
      await page.waitForFunction(() => window.innerWidth === 1024);
      await settleLayoutFrames(page);
      const popNarrow = await page.evaluate(() => {
        const pop = document.getElementById('diag-pop');
        const r = pop?.getBoundingClientRect();
        const btns = Array.from(pop?.querySelectorAll('[data-diag-act]') || []);
        const clippedBtn = btns.some((b) => b.getBoundingClientRect().right > r.right + 1);
        return { ok: Boolean(r && r.left >= 0 && r.right <= window.innerWidth && !clippedBtn) };
      });
      assert.equal(popNarrow.ok, true, '#diag-pop must stay inside 1024px viewport without clipping Jump/Pin buttons');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForFunction(() => window.innerWidth === 1440);
      await settleLayoutFrames(page);

      // Verify toggling Dual -> 1440 -> Dual refreshes BOTH panes instead of leaving diagByFrame stale/empty
      await page.click('#diag-btn'); // close pop
      await page.click('.wbtn[data-w="1440"]');
      await page.waitForFunction(() => /Checked 1 pane\(s\)/.test(document.getElementById('diag-meta')?.textContent || ''), undefined, { timeout: 6000 });
      await page.click('#dual-btn');
      await page.waitForFunction(() => /Checked 2 pane\(s\)/.test(document.getElementById('diag-meta')?.textContent || ''), undefined, { timeout: 6000 });
      await page.click('#diag-btn');
      await page.waitForSelector('#diag-pop:not([hidden])');

      // Click Jump on the phone clipped-text item -> activates Phone pane and highlights exact element in Phone iframe
      await page.click('#diag-list .diag-item[data-code="clipped-text"][data-pane="phone"][data-selector*="clipped-track-heading"] [data-diag-act="jump"]');
      await page.waitForFunction(() => {
        const phoneActive = document.getElementById('pane-phone')?.dataset.active === 'true';
        const pDoc = document.getElementById('dual-frame-phone')?.contentDocument;
        const ov = pDoc?.querySelector('baseline-review-overlay');
        const hb = ov?.shadowRoot?.querySelector('.hover-box');
        return Boolean(phoneActive && hb && !hb.hidden);
      }, { timeout: 6000 });

      // Click Pin on a below-the-fold phone footer diagnostic -> immediately scrolls phone pane to target and records accurate scrollY
      await page.click('#diag-list .diag-item[data-code="squeezed-column"][data-pane="phone"][data-selector*="footer-col-1"] [data-diag-act="pin"]');
      await page.waitForSelector('#diag-pop', { state: 'hidden' });
      await page.waitForSelector('#comment-composer:not([hidden])');
      const composerState = await page.evaluate(() => ({
        target: document.getElementById('comment-target')?.textContent || '',
        text: document.getElementById('comment-text')?.value || '',
        phoneScrollY: document.getElementById('dual-frame-phone')?.contentWindow?.scrollY || 0,
      }));
      assert.match(composerState.target, /#footer-col-1/);
      assert.match(composerState.text, /\[phone · squeezed-column\]/);
      assert.ok(composerState.phoneScrollY > 500, `Expected immediate scroll to deep footer target before opening composer, got scrollY=${composerState.phoneScrollY}`);

      await page.click('#comment-save');
      await page.waitForSelector('#comment-composer', { state: 'hidden' });
      const savedStore = JSON.parse(readFileSync(storePath, 'utf8'));
      const pinnedDiag = savedStore.comments.find((c) => c.selector === '#footer-col-1');
      assert.ok(pinnedDiag, 'Pinned diagnostic comment must be persisted to review-comments.json');
      assert.equal(pinnedDiag.pane, 'phone');
      assert.ok((pinnedDiag.scrollY || 0) > 500, `Pinned below-fold diagnostic must record jumped scrollY > 500, got ${pinnedDiag.scrollY}`);
      assert.match(pinnedDiag.text, /squeezed-column/);

      // Part 2: Clean page with every exclusion pattern -> ZERO false positives (Checks OK in both Dual panes!)
      await page.goto(`${base}/__review/shell?path=/clean.html&dual=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => {
        const meta = document.getElementById('diag-meta')?.textContent || '';
        return /Checked 2 pane\(s\)/.test(meta);
      }, undefined, { timeout: 10000 });
      await page.click('#diag-btn');
      await page.waitForSelector('#diag-pop:not([hidden])');
      await settleLayoutFrames(page);
      await page.evaluate(async () => {
        const frames = [document.getElementById('dual-frame-desktop'), document.getElementById('dual-frame-phone')];
        await Promise.all(frames.map((f) => new Promise((resolve) => {
          const onMsg = (ev) => {
            if (ev.source === f.contentWindow && ev.data?.type === 'baseline-review:diagnostics') {
              window.removeEventListener('message', onMsg);
              resolve();
            }
          };
          window.addEventListener('message', onMsg);
          f.contentWindow.postMessage({ type: 'baseline-review:cmd', action: 'run-diagnostics' }, window.location.origin);
        })));
      });
      const cleanDiag = await page.evaluate(() => ({
        level: document.getElementById('diag-btn')?.dataset.level || '',
        btnText: document.getElementById('diag-btn')?.textContent?.trim() || '',
        items: Array.from(document.querySelectorAll('#diag-list .diag-item')).map((li) => ({
          code: li.dataset.code,
          pane: li.dataset.pane,
          text: li.textContent,
        })),
        meta: document.getElementById('diag-meta')?.textContent || '',
      }));
      assert.equal(cleanDiag.level, 'ok', `Clean page must stay Checks OK, got ${JSON.stringify(cleanDiag)}`);
      assert.equal(cleanDiag.btnText, 'Checks OK');
      assert.deepEqual(cleanDiag.items, [], `Clean page must have zero diagnostic items, got ${JSON.stringify(cleanDiag.items)}`);
      assert.match(cleanDiag.meta, /Checked 2 pane\(s\)/);

      assert.deepEqual(pageErrors, [], `Unexpected pageerror: ${pageErrors.join('; ')}`);
      assert.deepEqual(consoleErrors, [], `Unexpected console.error: ${consoleErrors.join('; ')}`);
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('browser: live Agent ready / No agent waiting SSE heartbeat, immediate no-listener Send hint, and turnaround status', { timeout: 60000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const { spawn } = await import('node:child_process');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-pass-b-browser-'));
    const storePath = path.join(dir, 'review-comments.json');
    writeFileSync(
      path.join(dir, 'index.html'),
      '<!doctype html><html><head><meta charset="utf-8"></head><body><main><section id="hero"><h1>Live loop test</h1></section></main></body></html>',
      'utf8',
    );
    const server = createReviewServer({ dir, port: 0, store: storePath, noCapture: true });
    let browser;
    let waitProc = null;
    try {
      await new Promise((resolve) => server.on('listening', resolve));
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;
      browser = await chromium.launch();
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(`${base}/__review/shell?path=%2F&dual=1`, { waitUntil: 'networkidle' });

      // 1. Initial state with no wait listener: "No agent waiting"
      await page.waitForSelector('#agent-listener');
      const initListener = await page.evaluate(() => ({
        listening: document.getElementById('agent-listener')?.dataset.listening,
        text: document.getElementById('agent-listener-text')?.textContent?.trim(),
        dockListening: document.getElementById('dock-send')?.dataset.agentListening,
      }));
      assert.equal(initListener.listening, 'false');
      assert.equal(initListener.text, 'No agent waiting');
      assert.equal(initListener.dockListening, 'false');

      // 2. Pin a comment and click Send with NO listener active -> immediate hint shown at 0:00 (no 60s wait!)
      const c1Res = await fetch(`${base}/__review/comments`, {
        method: 'POST',
        headers: { Origin: base, 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: '/', selector: 'h1', text: 'Tighten headline' }),
      });
      const { comment: c1 } = await c1Res.json();
      await page.click('#send-submit');
      await page.waitForFunction(() => {
        const hint = document.getElementById('send-status-hint');
        return Boolean(hint && !hint.hidden && /No agent waiting when you sent/i.test(hint.textContent || ''));
      }, undefined, { timeout: 5000 });

      // 2b. If agent streams progress before ack after a no-listener Send, stale no-listener hint clears immediately
      execFileSync(process.execPath, [SCRIPT, 'progress', 'Picked up manually via list', '--store', storePath], { encoding: 'utf8' });
      await page.waitForFunction(() => {
        const step = document.getElementById('send-status-step');
        const hint = document.getElementById('send-status-hint');
        return Boolean(step && !step.hidden && /Picked up manually/.test(step.textContent || '') && hint && hint.hidden);
      }, undefined, { timeout: 5000 });

      // 3. Start real `design:review -- wait` subprocess -> Studio Shell flips live over SSE to "Agent ready"
      waitProc = spawn(process.execPath, [SCRIPT, 'wait', '--json', '--store', storePath, '--timeout', '20'], { stdio: ['ignore', 'pipe', 'pipe'] });
      await page.waitForFunction(() => (
        document.getElementById('agent-listener')?.dataset.listening === 'true'
        && document.getElementById('agent-listener-text')?.textContent?.trim() === 'Agent ready'
        && document.getElementById('dock-send')?.dataset.agentListening === 'true'
      ), undefined, { timeout: 6000 });

      // 3b. Abruptly SIGKILL wait subprocess (leaving .review-wait.json with dead PID on disk) -> 1s server poll flips back to "No agent waiting"
      const killExit = new Promise((resolve) => waitProc.on('exit', resolve));
      waitProc.kill('SIGKILL');
      await killExit;
      waitProc = null;
      await page.waitForFunction(() => (
        document.getElementById('agent-listener')?.dataset.listening === 'false'
        && document.getElementById('agent-listener-text')?.textContent?.trim() === 'No agent waiting'
        && document.getElementById('dock-send')?.dataset.agentListening === 'false'
      ), undefined, { timeout: 6000 });

      // 3c. Restart wait subprocess for clean ready Send round
      waitProc = spawn(process.execPath, [SCRIPT, 'wait', '--json', '--store', storePath, '--timeout', '20'], { stdio: ['ignore', 'pipe', 'pipe'] });
      await page.waitForFunction(() => (
        document.getElementById('agent-listener')?.dataset.listening === 'true'
        && document.getElementById('agent-listener-text')?.textContent?.trim() === 'Agent ready'
      ), undefined, { timeout: 6000 });

      // 4. Send again while Agent ready -> wait wakes, exits, flips back to "No agent waiting", and NO false no-listener alarm!
      const waitExit = new Promise((resolve) => waitProc.on('exit', (code) => resolve(code)));
      await page.click('#send-submit');
      assert.equal(await waitExit, 0);
      waitProc = null;

      await page.waitForFunction(() => (
        document.getElementById('agent-listener')?.dataset.listening === 'false'
        && document.getElementById('agent-listener-text')?.textContent?.trim() === 'No agent waiting'
      ), undefined, { timeout: 6000 });
      const hintAfterReadySend = await page.evaluate(() => ({
        hidden: document.getElementById('send-status-hint')?.hidden,
        text: document.getElementById('send-status-hint')?.textContent,
      }));
      assert.equal(hintAfterReadySend.hidden, true, `No false no-listener alarm should show when wait was active at Send, got: ${hintAfterReadySend.text}`);

      // 5. ack + progress + resolve stream live into #send-status and complete with turnaround timing
      execFileSync(process.execPath, [SCRIPT, 'ack', c1.id, '--store', storePath], { encoding: 'utf8' });
      execFileSync(process.execPath, [SCRIPT, 'progress', 'Applying fast-path copy edit', '--store', storePath], { encoding: 'utf8' });
      await page.waitForFunction(() => (
        document.getElementById('send-status')?.dataset.state === 'working'
        && /Applying fast-path copy edit/.test(document.getElementById('send-status-step')?.textContent || '')
      ), undefined, { timeout: 5000 });

      execFileSync(process.execPath, [SCRIPT, 'resolve', c1.id, '--note', 'Applied via apply-copy', '--store', storePath], { encoding: 'utf8' });
      await page.waitForFunction(() => (
        document.getElementById('send-status')?.dataset.state === 'done'
        && document.getElementById('send-status-text')?.textContent?.trim() === 'Round complete · 1 resolved'
        && !document.getElementById('send-status-elapsed')?.hidden
        && /· \d+s/.test(document.getElementById('send-status-elapsed')?.textContent || '')
      ), undefined, { timeout: 5000 });

      // 6. Zero-comment Approve + Send with no listener active also surfaces immediate no-listener hint
      await page.click('#send-directions button[data-dir="approve"]');
      await page.click('#send-submit');
      await page.waitForFunction(() => {
        const hint = document.getElementById('send-status-hint');
        return Boolean(hint && !hint.hidden && /No agent waiting when you sent/i.test(hint.textContent || ''));
      }, undefined, { timeout: 5000 });

      assert.deepEqual(pageErrors, [], `Unexpected pageerror: ${pageErrors.join('; ')}`);
    } finally {
      await stopChildProcess(waitProc);
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

}

test('R4 motionSpec preserves valid pathSpec and rejects invalid characters', () => {
  const valid = sanitizeMotionSpec({
    progressPct: 35,
    speed: 0.5,
    paused: true,
    pathSpec: '0,35,85',
    frames: ['review-captures/c-1-f1.png'],
  });
  assert.equal(valid.pathSpec, '0,35,85');

  const invalid = sanitizeMotionSpec({
    progressPct: 35,
    pathSpec: '0;rm -rf /',
  });
  assert.equal(invalid.pathSpec, undefined);

  const motionText = formatText([{
    id: 'c-mot',
    kind: 'motion',
    page: '/work',
    selector: '#stage',
    text: 'Check wipe curve',
    motionSpec: valid,
    status: 'open',
    createdAt: '2026-01-01T00:00:00.000Z',
  }]);
  assert.match(motionText, /frames:/);

  // Regression: checkVariantQuality warns on <script> without scanning CTA/heading text inside <script>...</script>
  const scriptCleanWarnings = checkVariantQuality(
    '.cta { color: var(--color-action); }',
    '<section><script>const s = "<h2>Ignored Title Case Heading</h2><a href=\\"#\\">Learn more</a>";</script><h2>How we cast bronze plates</h2><a href="/work">Inspect recent castings</a></section>',
  );
  assert.equal(scriptCleanWarnings.length, 1);
  assert.match(scriptCleanWarnings[0], /Inline <script> tags/);
});
