import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer, request as httpRequest } from 'node:http';
import { connect as netConnect } from 'node:net';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  parseArgs,
  emptyStore,
  readStore,
  writeStore,
  formatText,
  renderReviewShell,
  sanitizeCommentInput,
  createReviewServer,
  CLIENT_TOKEN_COOKIE,
  generateClientToken,
  verifyClientToken,
  parseCookies,
  isAllowedHost,
  isAllowedOrigin,
  stripClientTokenCookie,
  isClientBlockedSitePath,
  normalizeClientLang,
  renderClientAccessDeniedPage,
  redactCommentForClient,
  redactStoreForClient,
  extractNavPaths,
  injectOverlay,
  loadOverlayBundle,
  relaxLoopbackCsp,
} from '../scripts/design-review.mjs';
import { SCRIPT, settleLayoutFrames } from './lib/design-review-helpers.mjs';

test('Pass C unit: parseArgs client mode/share flags, authorName formatting, redaction, and token/host/origin guards', () => {
  // CLI args
  const clientModeArgs = parseArgs(['serve', '--dir', 'audit/visual-concepts/r1', '--mode', 'client']);
  assert.equal(clientModeArgs.reviewMode, 'client');
  assert.equal(clientModeArgs.clientShare, false);

  const shareArgs = parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--client-share']);
  assert.equal(shareArgs.clientShare, true);
  assert.equal(shareArgs.reviewMode, 'client');

  const fullShareArgs = parseArgs([
    'serve', '--proxy', 'http://127.0.0.1:4321', '--client-share',
    '--client-token', 'client-secret-token-2026', '--client-host', 'Preview.Agency.Test',
  ]);
  assert.equal(fullShareArgs.clientShare, true);
  assert.equal(fullShareArgs.clientToken, 'client-secret-token-2026');
  assert.equal(fullShareArgs.clientHost, 'preview.agency.test');

  assert.throws(() => parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--client-token', 'secret-token-123']), /require --client-share/);
  assert.throws(() => parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--client-host', 'preview.agency.test']), /require --client-share/);
  assert.throws(() => parseArgs(['list', '--client-share']), /only supported with serve/);
  assert.throws(() => parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--client-share', '--mode', 'harden']), /enforces --mode client/);
  assert.throws(() => parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--client-share', '--client-token', 'short']), /8-256/);
  assert.throws(() => parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--client-share', '--client-host', 'bad host/path']), /valid hostname/);

  // Token & host/origin verification
  const autoTok = generateClientToken();
  assert.match(autoTok, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(verifyClientToken(autoTok, autoTok), true);
  assert.equal(verifyClientToken(autoTok.slice(0, -1), autoTok), false);
  assert.equal(verifyClientToken('x'.repeat(autoTok.length), autoTok), false);
  assert.equal(verifyClientToken('', autoTok), false);

  assert.equal(isAllowedHost('preview.agency.test', 4410, { clientShare: false }), false);
  assert.equal(isAllowedHost('127.0.0.1:4410', 4410, { clientShare: false }), true);
  assert.equal(isAllowedHost('preview.agency.test', 4410, { clientShare: true, clientHost: 'preview.agency.test' }), true);
  assert.equal(isAllowedHost('preview.agency.test:443', 4410, { clientShare: true, clientHost: 'preview.agency.test' }), true);
  assert.equal(isAllowedHost('evil.example', 4410, { clientShare: true, clientHost: 'preview.agency.test' }), false);
  assert.equal(isAllowedHost('bright-fox.trycloudflare.com', 4410, { clientShare: true, clientHost: '' }), true);
  assert.equal(isAllowedHost('127.0.0.1:9999', 4410, { clientShare: true, clientHost: '' }), false);
  assert.equal(isAllowedHost('localhost:9999', 4410, { clientShare: true, clientHost: '' }), false);
  assert.equal(isAllowedHost('bad host!', 4410, { clientShare: true, clientHost: '' }), false);
  assert.equal(stripClientTokenCookie('foo=1; br_client_token=secret123; bar=2'), 'foo=1; bar=2');
  assert.equal(stripClientTokenCookie('br_client_token=secret123'), '');
  assert.equal(isClientBlockedSitePath('/_emdash/admin'), true);
  assert.equal(isClientBlockedSitePath('/_emdash/api/auth/dev-bypass'), true);
  assert.equal(isClientBlockedSitePath('/_emdash/api/setup/dev-reset'), true);
  assert.equal(isClientBlockedSitePath('/_emdash/api/media/file/hero.webp'), false);
  assert.equal(isClientBlockedSitePath('/about'), false);

  assert.equal(isAllowedOrigin('https://preview.agency.test', 'preview.agency.test', 4410, { clientShare: true, clientHost: 'preview.agency.test' }), true);
  assert.equal(isAllowedOrigin('https://evil.example', 'preview.agency.test', 4410, { clientShare: true, clientHost: 'preview.agency.test' }), false);
  assert.equal(isAllowedOrigin('https://preview.agency.test', 'preview.agency.test', 4410, { clientShare: false }), false);
  assert.equal(isAllowedOrigin('http://127.0.0.1:4410', '127.0.0.1:4410', 4410, { clientShare: false }), true);

  // Store author + authorName + formatText
  const cleanClient = sanitizeCommentInput({
    kind: 'element',
    author: 'client',
    authorName: '  Alice\tDupont  ',
    page: '/',
    selector: 'h1',
    source: { file: 'src/pages/index.astro', line: 12, column: 4 },
    text: 'Tighten hero headline',
  });
  assert.equal(cleanClient.author, 'client');
  assert.equal(cleanClient.authorName, 'Alice Dupont');
  const formattedNamed = formatText([{ id: 'c-1', status: 'open', ...cleanClient }], 'audit/review-comments.json');
  assert.match(formattedNamed, /\[client: Alice Dupont\]/);
  assert.match(formattedNamed, /source:\s+src\/pages\/index\.astro:12:4/);
  const formattedAnon = formatText([{ id: 'c-2', status: 'open', kind: 'element', author: 'client', page: '/', selector: 'p', text: 'Update intro' }]);
  assert.match(formattedAnon, /\[client\](?!:)/);

  // Redaction strips source & internal store fields
  const rawStore = {
    ...emptyStore(),
    revision: 7,
    direction: 'rethink',
    mark: 6.5,
    sendNote: 'Internal note',
    agentListening: true,
    agentActivity: { message: 'Editing Hero.astro', updatedAt: new Date().toISOString() },
    learnings: [{ id: 'l-1', status: 'proposed', rule: 'Secret internal rule', why: 'reason', scope: 'site-settled' }],
    retirements: [{ id: 'ret-1', status: 'open', target: 'settled', match: 'old rule' }],
    assumptionDecisions: [{ id: 'a-1', status: 'confirmed', text: 'guess' }],
    settledSections: [{ id: 'st-1', route: '/', selector: '#hero', label: 'Hero' }],
    rounds: [{ id: 'round-1', number: 1, label: 'Round 1', route: '/' }],
    comments: [
      { id: 'c-1', status: 'open', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...cleanClient, promoteToBlock: true, capture: 'review-captures/c-1.png', replies: [{ author: 'agent', text: 'Done' }] },
      { id: 'c-2', status: 'open', kind: 'doubt', page: '/', selector: 'main', question: 'Internal doubt?' },
      { id: 'c-3', status: 'open', kind: 'remix', page: '/', selector: '#hero', text: 'Internal remix' },
    ],
  };
  const redacted = redactStoreForClient(rawStore);
  assert.equal('learnings' in redacted, false);
  assert.equal('retirements' in redacted, false);
  assert.equal('assumptionDecisions' in redacted, false);
  assert.equal('settledSections' in redacted, false);
  assert.equal('rounds' in redacted, false);
  assert.equal('agentActivity' in redacted, false);
  assert.equal('agentListening' in redacted, false);
  assert.equal(redacted.direction, null);
  assert.equal(redacted.comments.length, 1);
  assert.equal(redacted.comments[0].id, 'c-1');
  assert.equal('source' in redacted.comments[0], false);
  assert.equal('promoteToBlock' in redacted.comments[0], false);
  assert.equal('capture' in redacted.comments[0], false);
  assert.equal(redacted.comments[0].replies[0].author, 'studio');
  assert.equal(redactCommentForClient({ id: 'c-9', kind: 'tune', page: '/', selector: ':root', text: 'x' }), null);

  // Client shell HTML strips all designer chrome and renders clean EN & FR without em-dashes
  const enHtml = renderReviewShell({ reviewMode: 'client', lang: 'en', path: '/' });
  const frHtml = renderReviewShell({ reviewMode: 'client', lang: 'fr', path: '/' });
  for (const html of [enHtml, frHtml]) {
    assert.match(html, /data-client-mode="true"/);
    for (const forbidden of ['Harness', 'CMS stress test', 'Motion scrubber', 'Taste Compass', 'Agent ready', 'design:review -- wait', 'Editable as CMS block', '⌘K', 'pane-design', 'pane-layers', 'pane-remix']) {
      assert.equal(html.includes(forbidden), false, `Client HTML must not contain "${forbidden}"`);
    }
    assert.equal(html.includes('\u2014'), false, 'Client shell HTML must not contain em-dashes');
  }
  assert.match(enHtml, /Suggest copy edit/);
  assert.match(enHtml, /Feedback sent\. Thank you!/);
  assert.match(frHtml, /Suggérer un texte/);
  assert.match(frHtml, /Retours envoyés\. Merci !/);
  assert.equal(normalizeClientLang('fr-CH,fr;q=0.9'), 'fr');
  assert.equal(normalizeClientLang('en-US'), 'en');
  assert.match(renderClientAccessDeniedPage({ lang: 'fr' }), /Accès requis/);
  assert.match(renderClientAccessDeniedPage({ lang: 'en' }), /Access required/);
  assert.equal(parseCookies('foo=1; br_client_token=abc_123').get(CLIENT_TOKEN_COOKIE), 'abc_123');
});

test('Pass C security: --client-share enforces token-to-HttpOnly-cookie redirect, forced client mode, 403 allowlist, redaction, Host/Origin, and 429 rate limit', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-client-share-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><head><title>Home</title></head><body><h1>Welcome</h1></body></html>');
  writeFileSync(path.join(dir, 'about.html'), '<!doctype html><html><head><title>About</title></head><body><h1>About us</h1></body></html>');

  // Seed store with internal designer/agent data to verify redaction
  const seeded = emptyStore();
  seeded.nextId = 3;
  seeded.revision = 2;
  seeded.agentActivity = { message: 'Editing Hero.astro', updatedAt: new Date().toISOString() };
  seeded.learnings.push({ id: 'l-1', status: 'proposed', rule: 'Internal rule', why: 'why', scope: 'site-settled' });
  seeded.retirements.push({ id: 'ret-1', status: 'open', target: 'settled', match: 'old' });
  seeded.assumptionDecisions.push({ id: 'a-1', status: 'confirmed', text: 'guess' });
  seeded.settledSections.push({ id: 'st-1', route: '/', selector: '#hero', label: 'Hero' });
  seeded.rounds.push({ id: 'round-1', number: 1, label: 'Round 1', route: '/' });
  seeded.comments.push(
    { id: 'c-1', kind: 'element', status: 'open', page: '/', selector: 'h1', source: { file: 'src/pages/index.astro', line: 5 }, text: 'Owner note', replies: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    { id: 'c-2', kind: 'doubt', status: 'open', page: '/', selector: 'main', question: 'Internal question?', text: '', replies: [], createdAt: '2026-01-01T00:00:01.000Z', updatedAt: '2026-01-01T00:00:01.000Z' },
  );
  writeStore(storePath, seeded);

  const server = createReviewServer({
    dir,
    port: 0,
    store: storePath,
    noCapture: true,
    clientShare: true,
    clientHost: 'preview.agency.test',
    clientRateLimit: { max: 5, windowMs: 60_000 },
  });
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const token = server.clientToken;
  assert.match(token, /^[A-Za-z0-9_-]{32}$/);

  const rawReq = (method, reqPath, headers = {}, body = null) => new Promise((resolve, reject) => {
    const payload = body === null ? null : (typeof body === 'string' ? body : JSON.stringify(body));
    const reqHeaders = { ...headers };
    if (payload !== null && !Object.keys(reqHeaders).some((k) => k.toLowerCase() === 'content-length')) {
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = httpRequest({ hostname: '127.0.0.1', port, method, path: reqPath, headers: reqHeaders }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });

  try {
    const hostHdr = `127.0.0.1:${port}`;
    const originHdr = `http://127.0.0.1:${port}`;

    // 1. Disallowed Host rejected with 403
    const badHost = await rawReq('GET', '/__review/comments', { Host: 'evil.example' });
    assert.equal(badHost.status, 403);

    // 2. Missing / bad token returns 401 (never leaks token)
    const noTokApi = await rawReq('GET', '/__review/comments', { Host: hostHdr });
    assert.equal(noTokApi.status, 401);
    assert.equal(noTokApi.body.includes(token), false);

    const noTokHtmlEn = await rawReq('GET', '/__review/shell', { Host: hostHdr, Accept: 'text/html' });
    assert.equal(noTokHtmlEn.status, 401);
    assert.match(noTokHtmlEn.body, /Access required/);
    assert.equal(noTokHtmlEn.body.includes(token), false);

    const noTokHtmlFr = await rawReq('GET', '/__review/shell?lang=fr', { Host: hostHdr, Accept: 'text/html' });
    assert.equal(noTokHtmlFr.status, 401);
    assert.match(noTokHtmlFr.body, /Accès requis/);

    const badTok = await rawReq('GET', '/__review/shell?mode=client&token=not-the-real-token', { Host: hostHdr, Accept: 'text/html' });
    assert.equal(badTok.status, 401);
    assert.equal(badTok.headers['set-cookie'], undefined);

    // 3. Valid ?token= returns 302 stripping token and setting HttpOnly SameSite=Lax cookie (+ Secure under x-forwarded-proto: https)
    const authHttp = await rawReq('GET', `/__review/shell?mode=client&lang=fr&token=${encodeURIComponent(token)}`, { Host: hostHdr });
    assert.equal(authHttp.status, 302);
    assert.equal(authHttp.headers.location, '/__review/shell?mode=client&lang=fr');
    assert.equal(authHttp.headers.location.includes('token='), false);
    const cookieStr = Array.isArray(authHttp.headers['set-cookie']) ? authHttp.headers['set-cookie'][0] : String(authHttp.headers['set-cookie'] || '');
    assert.match(cookieStr, /br_client_token=/);
    assert.match(cookieStr, /HttpOnly/i);
    assert.match(cookieStr, /SameSite=Lax/i);
    assert.match(cookieStr, /Path=\//i);
    assert.doesNotMatch(cookieStr, /;\s*Secure\b/i);

    const authHttps = await rawReq('GET', `/__review/shell?token=${encodeURIComponent(token)}`, {
      Host: 'preview.agency.test',
      'X-Forwarded-Proto': 'https',
    });
    assert.equal(authHttps.status, 302);
    assert.equal(authHttps.headers.location, '/__review/shell?mode=client');
    const httpsCookie = Array.isArray(authHttps.headers['set-cookie']) ? authHttps.headers['set-cookie'][0] : String(authHttps.headers['set-cookie'] || '');
    assert.match(httpsCookie, /;\s*Secure\b/i);

    const cookieHdr = `${CLIENT_TOKEN_COOKIE}=${token}`;

    // 4. Cannot escape Client Mode even if ?mode=client removed or ?mode=harden passed
    const escapeShell = await rawReq('GET', '/__review/shell?mode=harden&stress=long-copy', { Host: hostHdr, Cookie: cookieHdr });
    assert.equal(escapeShell.status, 200);
    assert.match(escapeShell.body, /data-client-mode="true"/);
    assert.match(escapeShell.body, /data-review-mode="client"/);
    assert.equal(escapeShell.body.includes('Harness'), false);
    assert.equal(escapeShell.body.includes(token), false);

    // Top-level document navigation to / redirects into /__review/shell?mode=client
    const topDoc = await rawReq('GET', '/', { Host: hostHdr, Cookie: cookieHdr, 'Sec-Fetch-Dest': 'document' });
    assert.equal(topDoc.status, 302);
    assert.equal(topDoc.headers.location, '/__review/shell?mode=client&path=%2F');

    // Overlay bundle forces client mode flag
    const overlayRes = await rawReq('GET', '/__review/overlay.js', { Host: hostHdr, Cookie: cookieHdr });
    assert.equal(overlayRes.status, 200);
    assert.ok(overlayRes.body.startsWith('window.__BR_CLIENT_MODE__ = true;'));

    // 5. Hard 403 allowlist on all internal designer/agent endpoints
    for (const internalGet of [
      '/__review/context',
      '/__review/context-asset/ref.png',
      '/__review/variants',
      '/__review/variants/r-1/a',
      '/__review/learnings',
      '/__review/retirements',
      '/__review/assumptions',
      '/__review/settled',
      '/__review/rounds',
      '/__review/rounds/round-1/page',
      '/__review/thumb?path=/',
      '/__review/captures/c-1.png',
      '/__review/progress',
      '/__review/diagnostics',
      '/__review/status',
    ]) {
      const r = await rawReq('GET', internalGet, { Host: hostHdr, Cookie: cookieHdr });
      assert.equal(r.status, 403, `Expected 403 for GET ${internalGet}, got ${r.status}`);
    }
    for (const internalPost of [
      '/__review/settled',
      '/__review/learnings',
      '/__review/retirements',
      '/__review/assumptions/decision',
      '/__review/variants/r-1/decision',
      '/__review/comments/c-2/answer',
      '/__review/progress',
    ]) {
      const r = await rawReq('POST', internalPost, { Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json' }, {});
      assert.equal(r.status, 403, `Expected 403 for POST ${internalPost}, got ${r.status}`);
    }

    // 6. Disallowed comment kinds, fields, and verdict directions return 403
    const badKinds = ['remix', 'insert', 'tune', 'reorder', 'carry', 'revert', 'focal', 'compass', 'motion', 'doubt', 'group'];
    for (let idx = 0; idx < badKinds.length; idx++) {
      const badKind = badKinds[idx];
      const r = await rawReq('POST', '/__review/comments', {
        Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
        'CF-Connecting-IP': `198.51.100.${20 + idx}`,
      }, { kind: badKind, page: '/', selector: 'h1', text: 'Attempt' });
      assert.equal(r.status, 403, `Expected 403 for kind=${badKind}, got ${r.status}`);
    }
    const sneakyField = await rawReq('POST', '/__review/comments', {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '198.51.100.11',
    }, { kind: 'element', page: '/', selector: 'h1', text: 'Sneaky', promoteToBlock: true });
    assert.equal(sneakyField.status, 403);

    for (const [idx, sneakyPayload] of [
      { page: '/', selector: 'h1', text: 'Omitted kind group', group: [{ selector: 'h1' }, { selector: 'p' }] },
      { kind: 'element', page: '/', selector: 'h1', text: 'Fake capture', capture: 'review-captures/evil.png' },
      { kind: 'element', page: '/', selector: 'h1', text: 'Internal tags', tags: ['keep'] },
      { kind: 'element', page: '/', selector: 'h1', text: 'Spoof runtime', runtime: { recentErrors: ['err'] } },
    ].entries()) {
      const r = await rawReq('POST', '/__review/comments', {
        Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
        'CF-Connecting-IP': `198.51.100.${50 + idx}`,
      }, sneakyPayload);
      assert.equal(r.status, 403, `Expected 403 for sneaky payload #${idx}, got ${r.status}`);
    }

    // Valid region and site comments succeed and stay redacted
    const regionRes = await rawReq('POST', '/__review/comments', {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '198.51.100.60',
    }, { kind: 'region', page: '/', selector: 'region', region: { x: 10, y: 20, width: 120, height: 80 }, text: 'Tighten spacing here' });
    assert.equal(regionRes.status, 201);
    assert.equal(JSON.parse(regionRes.body).comment.author, 'client');

    const siteRes = await rawReq('POST', '/__review/comments', {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '198.51.100.61',
    }, { kind: 'site', scope: 'shared', page: '*', selector: 'site', text: 'General site note' });
    assert.equal(siteRes.status, 201);
    assert.equal(JSON.parse(siteRes.body).comment.kind, 'site');

    // Non-shell ?token= redirects in one hop directly to Client Review Shell
    const nonShellTok = await rawReq('GET', `/about?lang=fr&token=${encodeURIComponent(token)}`, { Host: hostHdr });
    assert.equal(nonShellTok.status, 302);
    assert.equal(nonShellTok.headers.location, '/__review/shell?mode=client&path=%2Fabout&lang=fr');

    const badDir = await rawReq('POST', '/__review/send', {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '198.51.100.12',
    }, { direction: 'rethink', note: 'nope' });
    assert.equal(badDir.status, 403);

    // 7. Same-origin Origin mismatch on tunnel host rejected with 403
    const badTunnelOrigin = await rawReq('POST', '/__review/comments', {
      Host: 'preview.agency.test', Origin: 'https://evil.example', Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '198.51.100.13',
    }, { kind: 'element', page: '/', selector: 'h1', text: 'Cross-origin attempt' });
    assert.equal(badTunnelOrigin.status, 403);

    // 8. Valid tunnel Origin succeeds, forces author:"client", redacts response/GET/SSE while keeping full source on disk
    const createRes = await rawReq('POST', '/__review/comments', {
      Host: 'preview.agency.test',
      Origin: 'https://preview.agency.test',
      Cookie: cookieHdr,
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.5',
    }, {
      kind: 'element',
      author: 'owner',
      authorName: 'Claire',
      page: '/',
      selector: 'h1',
      source: { file: 'src/pages/index.astro', line: 22, column: 7 },
      text: 'Prefer warmer tone here',
    });
    assert.equal(createRes.status, 201);
    const createdJson = JSON.parse(createRes.body);
    assert.equal(createdJson.comment.author, 'client');
    assert.equal(createdJson.comment.authorName, 'Claire');
    assert.equal('source' in createdJson.comment, false, 'Client POST response must redact source');
    assert.equal('learnings' in createdJson.store, false);
    assert.equal('agentListening' in createdJson.store, false);

    // Verify full .astro source persists on disk and token is never written to store
    const onDiskRaw = readFileSync(storePath, 'utf8');
    assert.equal(onDiskRaw.includes(token), false, 'Client token must never be written to review-comments.json');
    const onDisk = JSON.parse(onDiskRaw);
    const diskComment = onDisk.comments.find((c) => c.id === createdJson.comment.id);
    assert.equal(diskComment.author, 'client');
    assert.equal(diskComment.authorName, 'Claire');
    assert.deepEqual(diskComment.source, { file: 'src/pages/index.astro', line: 22, column: 7 });

    // GET /__review/comments is redacted
    const getComments = await rawReq('GET', '/__review/comments', { Host: hostHdr, Cookie: cookieHdr });
    assert.equal(getComments.status, 200);
    const clientStore = JSON.parse(getComments.body);
    assert.equal('learnings' in clientStore, false);
    assert.equal('retirements' in clientStore, false);
    assert.equal('assumptionDecisions' in clientStore, false);
    assert.equal('settledSections' in clientStore, false);
    assert.equal('rounds' in clientStore, false);
    assert.equal('agentActivity' in clientStore, false);
    assert.equal('agentListening' in clientStore, false);
    assert.equal(clientStore.comments.some((c) => c.kind === 'doubt'), false);
    assert.equal(clientStore.comments.every((c) => !('source' in c)), true);

    // GET /__review/overview strips HTTP status and source
    const overviewRes = await rawReq('GET', '/__review/overview', { Host: hostHdr, Cookie: cookieHdr });
    assert.equal(overviewRes.status, 200);
    const overview = JSON.parse(overviewRes.body);
    assert.equal('source' in overview, false);
    assert.ok(overview.routes.length >= 2);
    assert.equal('status' in overview.routes[0], false);

    // SSE /__review/events sends ONLY redacted store event (no progress, no variants, no source)
    const sseChunk = await new Promise((resolve, reject) => {
      const req = httpRequest({ hostname: '127.0.0.1', port, method: 'GET', path: '/__review/events', headers: { Host: hostHdr, Cookie: cookieHdr } }, (res) => {
        let buf = '';
        res.on('data', (d) => {
          buf += d.toString('utf8');
          if (buf.includes('event: store') && buf.includes('\n\n')) {
            req.destroy();
            resolve(buf);
          }
        });
      });
      req.on('error', (err) => { if (err.code !== 'ECONNRESET') reject(err); });
      req.end();
    });
    assert.match(sseChunk, /event: store/);
    assert.doesNotMatch(sseChunk, /event: progress/);
    assert.doesNotMatch(sseChunk, /event: variants/);
    assert.equal(sseChunk.includes('src/pages/index.astro'), false);
    assert.equal(sseChunk.includes('agentListening'), false);

    // Client PATCH rules: cannot edit owner comment (c-1 -> 403), cannot resolve/reply own comment (-> 403), CAN edit own text & dismiss
    const patchOwner = await rawReq('PATCH', '/__review/comments/c-1', {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.10',
    }, { text: 'Hijacked' });
    assert.equal(patchOwner.status, 403);
    const patchResolve = await rawReq('PATCH', `/__review/comments/${encodeURIComponent(createdJson.comment.id)}`, {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.10',
    }, { status: 'resolved' });
    assert.equal(patchResolve.status, 403);
    const patchReply = await rawReq('PATCH', `/__review/comments/${encodeURIComponent(createdJson.comment.id)}`, {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.10',
    }, { reply: 'Spoofed studio reply' });
    assert.equal(patchReply.status, 403);
    const patchText = await rawReq('PATCH', `/__review/comments/${encodeURIComponent(createdJson.comment.id)}`, {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.11',
    }, { text: 'Refined wording preference' });
    assert.equal(patchText.status, 200);
    const patchedJson = JSON.parse(patchText.body);
    assert.equal(patchedJson.comment.text, 'Refined wording preference');
    assert.equal('source' in patchedJson.comment, false);
    assert.equal('learnings' in patchedJson.store, false);
    const patchDismiss = await rawReq('PATCH', `/__review/comments/${encodeURIComponent(createdJson.comment.id)}`, {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.11',
    }, { status: 'dismissed' });
    assert.equal(patchDismiss.status, 200);
    assert.equal(JSON.parse(patchDismiss.body).comment.status, 'dismissed');

    // Client cannot delete owner comment (c-1 -> 403), CAN delete own client comment
    const delOwner = await rawReq('DELETE', '/__review/comments/c-1', {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.6',
    }, {});
    assert.equal(delOwner.status, 403);
    const delOwn = await rawReq('DELETE', `/__review/comments/${encodeURIComponent(createdJson.comment.id)}`, {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.6',
    }, {});
    assert.equal(delOwn.status, 200);
    const delOwnJson = JSON.parse(delOwn.body);
    assert.equal('learnings' in delOwnJson.store, false);

    // 9. Per-IP write rate limiting returns 429 Too Many Requests
    const rlIp = '203.0.113.99';
    for (let i = 0; i < 5; i++) {
      const okWrite = await rawReq('POST', '/__review/send', {
        Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
        'CF-Connecting-IP': rlIp,
      }, { direction: 'approve', note: `Batch ${i}` });
      assert.equal(okWrite.status, 200, `Write ${i + 1}/5 should succeed`);
    }
    const limited = await rawReq('POST', '/__review/send', {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': rlIp,
    }, { direction: 'approve', note: 'Too fast' });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers['retry-after']) >= 1);

    // Different IP is unaffected
    const otherIpWrite = await rawReq('POST', '/__review/send', {
      Host: hostHdr, Origin: originHdr, Cookie: cookieHdr, 'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.100',
    }, { direction: 'refine', note: 'Other client IP works' });
    assert.equal(otherIpWrite.status, 200);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Pass C security (--proxy & WebSocket): blocks non-GET mutations, /_emdash/* admin/dev routes, strips br_client_token cookie upstream, and gates WS upgrades', async () => {
  const { createServer: createHttpServer } = await import('node:http');
  const { connect: netConnect } = await import('node:net');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-client-proxy-'));
  const receivedHttp = [];
  const receivedWs = [];

  const upstream = createHttpServer((req, res) => {
    receivedHttp.push({ method: req.method, url: req.url, cookie: req.headers.cookie || '' });
    if (req.url?.startsWith('/_emdash/api/media/file/')) {
      res.writeHead(200, { 'content-type': 'image/webp' });
      res.end('webp-bytes');
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><body><h1>Proxied Page</h1></body></html>');
  });
  upstream.on('upgrade', (req, socket) => {
    receivedWs.push({ url: req.url, cookie: req.headers.cookie || '', host: req.headers.host || '' });
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
    socket.end();
  });
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const upPort = upstream.address().port;

  const server = createReviewServer({
    proxy: `http://127.0.0.1:${upPort}`,
    port: 0,
    store: path.join(dir, 'review-comments.json'),
    noCapture: true,
    clientShare: true,
    clientHost: 'preview.agency.test',
  });
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const token = server.clientToken;
  const cookieHdr = `session=keepme; ${CLIENT_TOKEN_COOKIE}=${token}`;
  const hostHdr = `127.0.0.1:${port}`;

  const rawReq = (method, reqPath, headers = {}, body = null) => new Promise((resolve, reject) => {
    const req = httpRequest({ hostname: '127.0.0.1', port, method, path: reqPath, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (body !== null) req.write(body);
    req.end();
  });

  const rawUpgrade = (reqPath, headers = {}) => new Promise((resolve, reject) => {
    const sock = netConnect(port, '127.0.0.1', () => {
      let wire = `GET ${reqPath} HTTP/1.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n`;
      for (const [k, v] of Object.entries(headers)) wire += `${k}: ${v}\r\n`;
      wire += '\r\n';
      sock.write(wire);
    });
    let buf = '';
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      if (buf.includes('\r\n\r\n')) {
        sock.destroy();
        resolve(buf.split('\r\n')[0]);
      }
    });
    sock.on('end', () => resolve(buf.split('\r\n')[0] || ''));
    sock.on('error', reject);
  });

  try {
    // Blocked mutating site methods & /_emdash/* admin/dev routes
    for (const [method, p] of [
      ['POST', '/_emdash/api/auth/dev-bypass'],
      ['POST', '/_emdash/api/setup/dev-reset'],
      ['GET', '/_emdash/admin'],
      ['GET', '/_emdash/api/dev/emails'],
      ['GET', '/_emdash/api/mcp'],
      ['POST', '/contact'],
      ['DELETE', '/api/item'],
    ]) {
      const r = await rawReq(method, p, { Host: hostHdr, Cookie: cookieHdr });
      assert.equal(r.status, 403, `Expected 403 for ${method} ${p}, got ${r.status}`);
    }
    assert.equal(receivedHttp.length, 0, 'Blocked proxy paths/methods must never reach upstream');

    // Public media under /_emdash/api/media/file/* and normal GET routes succeed AND strip br_client_token
    const mediaRes = await rawReq('GET', '/_emdash/api/media/file/hero.webp', { Host: hostHdr, Cookie: cookieHdr });
    assert.equal(mediaRes.status, 200);
    const pageRes = await rawReq('GET', '/about', { Host: hostHdr, Cookie: cookieHdr });
    assert.equal(pageRes.status, 200);
    assert.equal(receivedHttp.length, 2);
    for (const call of receivedHttp) {
      assert.equal(call.cookie.includes(token), false, 'Upstream HTTP request must never receive br_client_token');
      assert.equal(call.cookie, 'session=keepme');
    }

    // WebSocket upgrade boundary checks
    const wsNoCookie = await rawUpgrade('/', { Host: 'preview.agency.test', Origin: 'https://preview.agency.test' });
    assert.match(wsNoCookie, /^HTTP\/1\.1 401\b/);
    const wsBadCookie = await rawUpgrade('/', { Host: 'preview.agency.test', Origin: 'https://preview.agency.test', Cookie: `${CLIENT_TOKEN_COOKIE}=wrong-secret` });
    assert.match(wsBadCookie, /^HTTP\/1\.1 401\b/);
    const wsBadOrigin = await rawUpgrade('/', { Host: 'preview.agency.test', Origin: 'https://evil.example', Cookie: cookieHdr });
    assert.match(wsBadOrigin, /^HTTP\/1\.1 403\b/);
    const wsBlockedAdmin = await rawUpgrade('/_emdash/admin', { Host: 'preview.agency.test', Origin: 'https://preview.agency.test', Cookie: cookieHdr });
    assert.match(wsBlockedAdmin, /^HTTP\/1\.1 403\b/);
    const wsOk = await rawUpgrade('/', { Host: 'preview.agency.test', Origin: 'https://preview.agency.test', Cookie: cookieHdr });
    assert.match(wsOk, /^HTTP\/1\.1 101\b/);
    assert.equal(receivedWs.length, 1);
    assert.equal(receivedWs[0].cookie.includes(token), false, 'Upstream WS upgrade must never receive br_client_token');
    assert.equal(receivedWs[0].cookie, 'session=keepme');
  } finally {
    server.closeAllConnections?.();
    server.close();
    upstream.closeAllConnections?.();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('browser: Pass C Client Review Mode (?mode=client EN/FR UI, Comment/Copy/Approve, and --client-share token cookie & forced mode)', { timeout: 90000 }, async () => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-client-browser-'));
    const storePath = path.join(dir, 'review-comments.json');
    const shareStorePath = path.join(dir, 'share-comments.json');
    writeFileSync(
      path.join(dir, 'index.html'),
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Demo Home</title><style>body{margin:0;padding:32px;font-family:system-ui,sans-serif;background:#fff;color:#111}section{padding:24px 0}</style></head><body><main><section aria-label="Hero"><h1 id="hero-title" data-astro-source-file="src/pages/index.astro" data-astro-source-loc="18:5">Welcome to our studio</h1><p id="hero-lead" data-astro-source-file="src/pages/index.astro" data-astro-source-loc="19:5">Original opening paragraph.</p></section></main></body></html>`,
    );
    writeFileSync(
      path.join(dir, 'about.html'),
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>About</title><style>body{margin:0;padding:32px;font-family:system-ui,sans-serif}</style></head><body><main><h1 id="about-title">About page</h1></main></body></html>`,
    );

    // Pre-seed internal doubt + cross-route comment + owner reply to verify loopback ?mode=client isolation
    const preSeed = emptyStore();
    preSeed.nextId = 4;
    preSeed.revision = 2;
    preSeed.comments.push(
      { id: 'c-1', kind: 'doubt', status: 'open', page: '/', selector: '#hero-title', question: 'Internal doubt?', text: '', replies: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'c-2', kind: 'element', status: 'open', page: '/about.html', selector: '#about-title', label: 'About heading', text: 'Check about spacing', replies: [{ author: 'agent', text: 'Adjusted padding' }], createdAt: '2026-01-01T00:00:01.000Z', updatedAt: '2026-01-01T00:00:01.000Z' },
    );
    writeStore(storePath, preSeed);

    const server = createReviewServer({ dir, port: 0, store: storePath, noCapture: true });
    const shareServer = createReviewServer({ dir, port: 0, store: shareStorePath, noCapture: true, clientShare: true });
    await Promise.all([
      new Promise((resolve) => server.once('listening', resolve)),
      new Promise((resolve) => shareServer.once('listening', resolve)),
    ]);
    const base = `http://127.0.0.1:${server.address().port}`;
    const shareBase = `http://127.0.0.1:${shareServer.address().port}`;
    const shareToken = shareServer.clientToken;
    const browser = await chromium.launch({ headless: true });

    try {
      // Part A: Loopback ?mode=client (via root /?mode=client redirect) EN/FR UI + isolation + Comment + Copy Edit + Cross-route Show + Site View + Approve
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const pageErrors = [];
      const badResponses = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('response', (res) => { if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`); });

      await page.goto(`${base}/?mode=client`, { waitUntil: 'networkidle' });
      assert.match(page.url(), /\/__review\/shell\?mode=client/);
      const shellCheck = await page.evaluate(() => ({
        clientMode: document.body.dataset.clientMode,
        modeButtons: Array.from(document.querySelectorAll('#mode-pill button')).map((b) => b.textContent.trim()),
        vpButtons: Array.from(document.querySelectorAll('#page-vp-seg button')).map((b) => b.textContent.trim()),
        forbiddenFound: [
          '#tab-harness', '#tab-remix', '#tab-layers', '#tune-toggle', '#inspect-btn',
          '#diag-btn', '#mode-badge', '#shortcut-btn', '#rounds-btn', '#agent-listener',
          '#comment-cms-toggle', '#motion-scrubber', '#cmd-backdrop',
        ].filter((sel) => Boolean(document.querySelector(sel))),
        hasEmDash: document.body.innerText.includes('\u2014'),
      }));
      assert.equal(shellCheck.clientMode, 'true');
      assert.deepEqual(shellCheck.modeButtons, ['Comment', 'Suggest copy edit']);
      assert.deepEqual(shellCheck.vpButtons, ['Both', 'Desktop', 'Phone']);
      assert.deepEqual(shellCheck.forbiddenFound, []);
      assert.equal(shellCheck.hasEmDash, false);

      // Hidden designer shortcuts (t, r, g, p, Ctrl+K) are no-ops
      for (const key of ['t', 'r', 'g', 'p', '?']) await page.keyboard.press(key);
      await page.keyboard.press('Control+k');
      assert.equal(await page.evaluate(() => document.querySelectorAll('#pane-design, #cmd-backdrop').length), 0);

      // Switch EN -> FR -> EN cleanly
      await page.click('#lang-fr-btn');
      const frState = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        url: window.location.search,
        modeButtons: Array.from(document.querySelectorAll('#mode-pill button')).map((b) => b.textContent.trim()),
        vpButtons: Array.from(document.querySelectorAll('#page-vp-seg button')).map((b) => b.textContent.trim()),
        approve: document.getElementById('client-approve-btn')?.textContent?.trim(),
        refine: document.getElementById('client-refine-btn')?.textContent?.trim(),
        send: document.getElementById('send-submit')?.textContent?.trim(),
        hasEmDash: document.body.innerText.includes('\u2014'),
      }));
      assert.equal(frState.lang, 'fr');
      assert.match(frState.url, /lang=fr/);
      assert.deepEqual(frState.modeButtons, ['Commenter', 'Suggérer un texte']);
      assert.deepEqual(frState.vpButtons, ['Les deux', 'Ordinateur', 'Téléphone']);
      assert.equal(frState.approve, 'Valider');
      assert.equal(frState.refine, 'À modifier');
      const measureVerdictPills = () => page.evaluate(() => {
        const measure = (id) => {
          const btn = document.getElementById(id);
          const r = btn.getBoundingClientRect();
          return { width: r.width, height: r.height, scrollHeight: btn.scrollHeight, clientHeight: btn.clientHeight, scrollWidth: btn.scrollWidth, clientWidth: btn.clientWidth };
        };
        return { approve: measure('client-approve-btn'), refine: measure('client-refine-btn') };
      });
      for (const [vpLabel, size] of [['1440px', { width: 1440, height: 900 }], ['390px', { width: 390, height: 844 }]]) {
        await page.setViewportSize(size);
        const pills = await measureVerdictPills();
        for (const [key, m] of Object.entries(pills)) {
          assert.ok(m.width > 0 && m.height >= 24, `FR ${key} pill must be visibly rendered at ${vpLabel}: ${JSON.stringify(m)}`);
          assert.ok(m.height <= 36, `FR ${key} pill must stay single-line at ${vpLabel}, got ${m.height}px`);
          assert.ok(m.scrollHeight <= m.clientHeight + 1, `FR ${key} pill must not clip vertically at ${vpLabel}: ${JSON.stringify(m)}`);
          assert.ok(m.scrollWidth <= m.clientWidth + 1, `FR ${key} pill must not clip horizontally at ${vpLabel}: ${JSON.stringify(m)}`);
        }
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      assert.equal(frState.send, 'Envoyer');
      assert.equal(frState.hasEmDash, false);
      await page.click('#lang-en-btn');

      // Client Site view shows clean route previews with zero diagnostic badges, zero Carry buttons, and filtered counts (doubt excluded)
      await page.click('#view-site-btn');
      await page.waitForFunction(() => document.querySelectorAll('#site-grid .site-card').length >= 2, undefined, { timeout: 5000 });
      const siteState = await page.evaluate(() => ({
        cards: document.querySelectorAll('#site-grid .site-card').length,
        hasCarry: document.querySelectorAll('.site-card__carry').length,
        hasDiagBadges: document.querySelectorAll('.sbadge--ok, .sbadge--warn, .sbadge--error').length,
        hasIssuesFilter: Boolean(document.querySelector('[data-site-filter="issues"]')),
        homeNotesText: document.querySelector('#site-grid .site-card[data-route="/"] .sbadge--note')?.textContent || '',
      }));
      assert.ok(siteState.cards >= 2);
      assert.equal(siteState.hasCarry, 0);
      assert.equal(siteState.hasDiagBadges, 0);
      assert.equal(siteState.hasIssuesFilter, false);
      assert.equal(siteState.homeNotesText, '', 'Internal doubt comment must not inflate client Site view counts');
      await page.click('#view-page-btn');

      // Enter optional reviewer name (persists to localStorage)
      await page.fill('#client-name', 'Alice');
      assert.equal(await page.evaluate(() => window.localStorage.getItem('br_client_author_name')), 'Alice');

      // Switch to Desktop single pane and verify zero doubt pins & zero .astro leak in hover tooltip
      await page.click('#desktop-btn');
      await page.waitForFunction(() => Boolean(document.getElementById('review-frame')?.contentDocument?.getElementById('hero-title')), undefined, { timeout: 5000 });
      const doubtPinsCount = await page.evaluate(() => {
        const ov = document.getElementById('review-frame')?.contentDocument?.querySelector('baseline-review-overlay');
        return ov?.shadowRoot?.querySelectorAll('.pin[data-kind="doubt"]').length || 0;
      });
      assert.equal(doubtPinsCount, 0, 'Loopback ?mode=client must not render internal doubt pins');

      // Pin a client comment on #hero-title inside Desktop iframe and verify hover-tip hides .astro paths
      await page.click('#client-pick-btn');
      const previewFrame = page.frameLocator('#review-frame');
      const heroBox = await previewFrame.locator('#hero-title').boundingBox();
      await page.mouse.move(heroBox.x + heroBox.width / 2, heroBox.y + heroBox.height / 2);
      await page.waitForFunction(() => {
        const ov = document.getElementById('review-frame')?.contentDocument?.querySelector('baseline-review-overlay');
        return Boolean(ov?.shadowRoot?.querySelector('.hover-tip')?.textContent?.trim());
      });
      const hoverTip = await page.evaluate(() => {
        const ov = document.getElementById('review-frame')?.contentDocument?.querySelector('baseline-review-overlay');
        return ov?.shadowRoot?.querySelector('.hover-tip')?.textContent || '';
      });
      assert.equal(hoverTip.includes('.astro'), false, `Client hover-tip must not leak .astro paths: ${hoverTip}`);

      await previewFrame.locator('#hero-title').click();
      await page.waitForFunction(() => !document.getElementById('comment-composer')?.hidden, undefined, { timeout: 5000 });
      await page.fill('#comment-text', 'Make the hero headline punchier');
      await page.click('#comment-save');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card').length === 2, undefined, { timeout: 5000 });

      // Suggest an inline copy edit on #hero-lead
      await page.click('#client-copy-btn');
      await previewFrame.locator('#hero-lead').click();
      await previewFrame.locator('#hero-lead').evaluate((el) => { el.textContent = 'Updated opening sentence.'; });
      await previewFrame.locator('#hero-lead').press('Enter');
      await page.waitForFunction(() => document.querySelectorAll('#notes-list .note-card').length === 3, undefined, { timeout: 5000 });

      // Cross-route Show button navigates to /about.html and thread popover shows "Studio:" (never "agent:")
      await page.locator('#notes-list .note-card[data-comment-id="c-2"] button', { hasText: 'Show' }).click();
      await page.waitForFunction(() => document.getElementById('review-frame')?.contentWindow?.location?.pathname === '/about.html', undefined, { timeout: 5000 });
      await page.waitForFunction(() => {
        const ov = document.getElementById('review-frame')?.contentDocument?.querySelector('baseline-review-overlay');
        if (!ov?.shadowRoot) return false;
        const thread = ov.shadowRoot.querySelector('.thread');
        if (thread && !thread.hidden && thread.innerText.trim()) return true;
        const pin = ov.shadowRoot.querySelector('.pin[data-id="c-2"]');
        if (pin && (!thread || thread.hidden)) pin.click();
        return Boolean(thread && !thread.hidden && thread.innerText.trim());
      }, undefined, { timeout: 5000 });
      const threadText = await page.evaluate(() => {
        const ov = document.getElementById('review-frame')?.contentDocument?.querySelector('baseline-review-overlay');
        return ov?.shadowRoot?.querySelector('.thread')?.innerText || '';
      });
      assert.match(threadText, /Studio:\s*Adjusted padding/);
      assert.equal(/\bagent:/i.test(threadText), false, `Client thread must not show agent label: ${threadText}`);

      // Approve + Send feedback -> warm persistent confirmation banner (EN + FR)
      await page.click('#client-approve-btn');
      await page.fill('#send-note', 'Looks great overall!');
      await page.click('#send-submit');
      await page.waitForFunction(() => {
        const b = document.getElementById('client-sent-banner');
        return Boolean(b && !b.hidden && b.textContent?.trim() === 'Feedback sent. Thank you!');
      }, undefined, { timeout: 5000 });
      await page.click('#lang-fr-btn');
      assert.equal(await page.textContent('#client-sent-banner'), 'Retours envoyés. Merci !');

      // Narrow outer viewports (768px and 390px) in FR stay free of horizontal overflow
      for (const vp of [{ width: 768, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(vp);
        await page.waitForFunction((w) => window.innerWidth === w, vp.width);
        await settleLayoutFrames(page);
        const layout = await page.evaluate(() => {
          const bar = document.querySelector('header.bar');
          const pill = document.getElementById('mode-pill');
          const pillRect = pill.getBoundingClientRect();
          return {
            docOverflow: document.documentElement.scrollWidth - window.innerWidth,
            barOverflow: bar.scrollWidth - bar.clientWidth,
            pillLeft: Math.round(pillRect.left),
            pillRight: Math.round(pillRect.right),
            vw: window.innerWidth,
          };
        });
        assert.equal(layout.docOverflow, 0, `Expected 0 horizontal overflow at ${vp.width}px FR`);
        assert.equal(layout.barOverflow, 0, `Expected 0 header overflow at ${vp.width}px FR`);
        assert.ok(layout.pillLeft >= 0 && layout.pillRight <= layout.vw, `Mode pill clipped at ${vp.width}px: ${JSON.stringify(layout)}`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });

      // Verify review-comments.json on disk & design:review -- list formatting
      const diskStore = readStore(storePath);
      assert.equal(diskStore.direction, 'approve');
      assert.equal(diskStore.sendNote, 'Looks great overall!');
      const clientComments = diskStore.comments.filter((c) => c.author === 'client');
      assert.equal(clientComments.length, 2);
      const pinNote = clientComments.find((c) => c.kind === 'element');
      const copyNote = clientComments.find((c) => c.kind === 'copy');
      assert.equal(pinNote.author, 'client');
      assert.equal(pinNote.authorName, 'Alice');
      assert.deepEqual(pinNote.source, { file: 'src/pages/index.astro', line: 18, column: 5 });
      assert.equal(copyNote.author, 'client');
      assert.equal(copyNote.authorName, 'Alice');
      assert.equal(copyNote.copyChanges[0].before, 'Original opening paragraph.');
      assert.equal(copyNote.copyChanges[0].after, 'Updated opening sentence.');
      assert.deepEqual(copyNote.source, { file: 'src/pages/index.astro', line: 19, column: 5 });

      // Deselecting verdict and clearing overall note updates the store cleanly
      await page.click('#client-approve-btn');
      await page.fill('#send-note', '');
      await page.click('#send-submit');
      await page.waitForFunction(() => !document.getElementById('client-sent-banner')?.hidden, undefined, { timeout: 5000 });
      const clearedStore = readStore(storePath);
      assert.equal(clearedStore.direction, null);
      assert.equal(clearedStore.sendNote, '');

      const listOut = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
      assert.match(listOut, /\[client: Alice\]/);
      assert.match(listOut, /src\/pages\/index\.astro:18:5/);
      assert.match(listOut, /src\/pages\/index\.astro:19:5/);
      assert.deepEqual(pageErrors, [], `Unexpected pageerror: ${pageErrors.join('; ')}`);
      assert.deepEqual(badResponses, [], `Unexpected HTTP >= 400 in client mode: ${badResponses.join('; ')}`);
      await context.close();

      // Part B: --client-share token-to-HttpOnly-cookie redirect + forced client mode + Comment & Copy Edit + redacted payload
      const shareCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
      const sharePage = await shareCtx.newPage();
      const shareErrors = [];
      sharePage.on('pageerror', (err) => shareErrors.push(err.message));

      // Without token -> 401 Access required
      const unauthRes = await sharePage.goto(`${shareBase}/__review/shell`, { waitUntil: 'domcontentloaded' });
      assert.equal(unauthRes.status(), 401);
      assert.match(await sharePage.textContent('h1'), /Review link required/);

      // With ?token= -> 302 strips token from URL bar and sets HttpOnly cookie
      await sharePage.goto(`${shareBase}/__review/shell?mode=client&token=${encodeURIComponent(shareToken)}`, { waitUntil: 'networkidle' });
      assert.equal(sharePage.url().includes('token='), false, 'URL bar must not retain token query param');
      assert.equal(await sharePage.evaluate(() => document.cookie.includes('br_client_token')), false, 'Cookie must be HttpOnly');
      assert.equal(await sharePage.evaluate(() => document.body.dataset.clientMode), 'true');

      // Removing ?mode=client or passing ?mode=harden still forces Client Mode
      await sharePage.goto(`${shareBase}/__review/shell?mode=harden`, { waitUntil: 'networkidle' });
      assert.equal(await sharePage.evaluate(() => document.body.dataset.clientMode), 'true');
      assert.equal(await sharePage.evaluate(() => document.querySelector('#tab-harness')), null);

      // Pin comment AND inline copy edit via --client-share UI -> redacted from client API while full .astro source lands on disk
      await sharePage.click('#desktop-btn');
      await sharePage.waitForFunction(() => Boolean(document.getElementById('review-frame')?.contentDocument?.getElementById('hero-title')), undefined, { timeout: 5000 });
      await sharePage.click('#client-pick-btn');
      await sharePage.frameLocator('#review-frame').locator('#hero-title').click();
      await sharePage.waitForFunction(() => !document.getElementById('comment-composer')?.hidden, undefined, { timeout: 5000 });
      await sharePage.fill('#comment-text', 'Shared tunnel feedback');
      await sharePage.click('#comment-save');
      await sharePage.waitForFunction(() => document.querySelectorAll('#notes-list .note-card').length === 1, undefined, { timeout: 5000 });

      await sharePage.click('#client-copy-btn');
      await sharePage.frameLocator('#review-frame').locator('#hero-lead').click();
      await sharePage.frameLocator('#review-frame').locator('#hero-lead').evaluate((el) => { el.textContent = 'Shared copy suggestion.'; });
      await sharePage.frameLocator('#review-frame').locator('#hero-lead').press('Enter');
      await sharePage.waitForFunction(() => document.querySelectorAll('#notes-list .note-card').length === 2, undefined, { timeout: 5000 });

      const apiFromBrowser = await sharePage.evaluate(async () => {
        const r = await fetch('/__review/comments');
        return r.json();
      });
      assert.equal(apiFromBrowser.comments.length, 2);
      assert.equal(apiFromBrowser.comments.every((c) => !('source' in c)), true);
      const shareDisk = readStore(shareStorePath);
      assert.equal(shareDisk.comments.length, 2);
      const sharePin = shareDisk.comments.find((c) => c.kind === 'element');
      const shareCopy = shareDisk.comments.find((c) => c.kind === 'copy');
      assert.equal(sharePin.author, 'client');
      assert.deepEqual(sharePin.source, { file: 'src/pages/index.astro', line: 18, column: 5 });
      assert.equal(shareCopy.author, 'client');
      assert.equal(shareCopy.copyChanges[0].after, 'Shared copy suggestion.');
      assert.deepEqual(shareCopy.source, { file: 'src/pages/index.astro', line: 19, column: 5 });
      assert.deepEqual(shareErrors, [], `Unexpected share pageerror: ${shareErrors.join('; ')}`);
      await shareCtx.close();
    } finally {
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      shareServer.closeAllConnections?.();
      shareServer.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

}

test('HTTPS tunnel hardening: empty hrefs, CSP-safe 4xx status attribute, style-src/wss relaxation, CF-Visitor Secure cookie, /_styleguide filtering, and loopback Origin rewrite', async () => {
  // 1. Empty href="" / href='' and <template> / <script> anchors never produce /%22%22 routes
  const navHtml = `
    <nav><a href="">Empty double</a><a href=''>Empty single</a><a href="/work">Work</a></nav>
    <template><a href="/template-only">Template</a></template>
    <script>const s = '<a href="/script-only">Script</a>';</script>
  `;
  assert.deepEqual(extractNavPaths(navHtml, 'http://127.0.0.1:4321'), ['/work']);

  // 2. injectOverlay passes 4xx/5xx status via data-br-http-status without injecting an unhashed inline <script>
  const errHtml = injectOverlay('<html><body><h1>Not found</h1></body></html>', { httpStatus: 404 });
  assert.doesNotMatch(errHtml, /<script>window\.__BR_HTTP_STATUS__/, 'must not inject inline <script> that violates strict script-src CSP');
  assert.match(errHtml, /<script src="\/__review\/overlay\.js" data-br-http-status="404" defer><\/script>/);
  assert.match(loadOverlayBundle(), /data-br-http-status/);

  // 3. relaxLoopbackCsp preserves script-src hashes while unblocking dynamic overlay/Vite <style> tags and wss: over HTTPS tunnels
  const strictCsp = "default-src 'self'; script-src 'self' 'sha256-scriptHash='; style-src 'self' 'sha256-styleHash='; connect-src 'self'";
  const relaxed = relaxLoopbackCsp(strictCsp);
  assert.match(relaxed, /script-src 'self' 'sha256-scriptHash='/);
  assert.doesNotMatch(relaxed, /'sha256-styleHash='/, 'style-src hashes must be stripped so browsers honor unsafe-inline for overlay/Vite styles');
  assert.match(relaxed, /style-src [^;]*'self'[^;]*'unsafe-inline'/);
  assert.match(relaxed, /connect-src [^;]*wss:/);

  // 4. CF-Visitor: {"scheme":"https"} sets Secure cookie, client pages/overview omit /_styleguide, and upstream sees loopback Origin
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-cf-tunnel-'));
  const storePath = path.join(dir, 'review-comments.json');
  const seenUpstream = [];
  let seenWsOrigin = '';
  const upstream = createServer((req, res) => {
    seenUpstream.push({ url: req.url, origin: req.headers.origin, xfh: req.headers['x-forwarded-host'] });
    if (req.url === '/_styleguide') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html><body><h1>Styleguide</h1><a href="">Specimen</a></body></html>');
      return;
    }
    if (req.url === '/about') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html><head><title>About</title></head><body><h1>About</h1></body></html>');
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<html><head><title>Home</title></head><body><nav><a href="/about">About</a><a href="">Blank</a></nav><h1>Home</h1></body></html>');
  });
  upstream.on('upgrade', (req, socket) => {
    seenWsOrigin = String(req.headers.origin || '');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
    socket.end();
  });
  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  const upPort = upstream.address().port;

  const shareServer = createReviewServer({
    proxy: `http://127.0.0.1:${upPort}`,
    port: 0,
    store: storePath,
    noCapture: true,
    clientShare: true,
    clientToken: 'tunnel-secret-token-1234',
    clientHost: 'preview-tunnel.agency.test',
  });
  await new Promise((r) => shareServer.once('listening', r));
  const { port } = shareServer.address();

  const rawReq = (method, reqPath, headers = {}) => new Promise((resolve, reject) => {
    const r = httpRequest({ hostname: '127.0.0.1', port, method, path: reqPath, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    r.on('error', reject);
    r.end();
  });

  try {
    // CF-Visitor without X-Forwarded-Proto still sets Secure flag
    const authCf = await rawReq('GET', '/__review/shell?token=tunnel-secret-token-1234', {
      Host: 'preview-tunnel.agency.test',
      'CF-Visitor': '{"scheme":"https"}',
    });
    assert.equal(authCf.status, 302);
    const setCookie = Array.isArray(authCf.headers['set-cookie']) ? authCf.headers['set-cookie'][0] : String(authCf.headers['set-cookie'] || '');
    assert.match(setCookie, /;\s*Secure\b/i);

    const cookieHdr = `${CLIENT_TOKEN_COOKIE}=tunnel-secret-token-1234`;
    const pagesRes = await rawReq('GET', '/__review/pages', { Host: 'preview-tunnel.agency.test', Cookie: cookieHdr });
    assert.equal(pagesRes.status, 200);
    const pagesJson = JSON.parse(pagesRes.body);
    assert.equal(pagesJson.pages.includes('/_styleguide'), false, 'client /__review/pages must omit dev-only /_styleguide');
    assert.equal(pagesJson.pages.includes('/%22%22'), false);
    assert.deepEqual(pagesJson.pages, ['/', '/about']);

    const ovRes = await rawReq('GET', '/__review/overview?mode=client', { Host: 'preview-tunnel.agency.test', Cookie: cookieHdr });
    assert.equal(ovRes.status, 200);
    const ovJson = JSON.parse(ovRes.body);
    assert.deepEqual(ovJson.routes.map((r) => r.path), ['/', '/about']);

    // Proxied module/page GET rewrites external tunnel Origin to loopback upstream origin and strips X-Forwarded-Host
    seenUpstream.length = 0;
    const modRes = await rawReq('GET', '/about', {
      Host: 'preview-tunnel.agency.test',
      Origin: 'https://preview-tunnel.agency.test',
      'X-Forwarded-Host': 'preview-tunnel.agency.test',
      Cookie: cookieHdr,
    });
    assert.equal(modRes.status, 200);
    assert.equal(seenUpstream[0]?.origin, `http://127.0.0.1:${upPort}`);
    assert.equal(seenUpstream[0]?.xfh, undefined);

    // WebSocket upgrade rewrites Origin to loopback upstream origin for Vite 6 HMR WebSocket guard
    await new Promise((resolve, reject) => {
      const sock = netConnect({ host: '127.0.0.1', port }, () => {
        sock.write([
          'GET / HTTP/1.1',
          'Host: preview-tunnel.agency.test',
          'Origin: https://preview-tunnel.agency.test',
          `Cookie: ${cookieHdr}`,
          'Connection: Upgrade',
          'Upgrade: websocket',
          'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
          'Sec-WebSocket-Version: 13',
          '',
          '',
        ].join('\r\n'));
      });
      let buf = '';
      sock.on('data', (d) => {
        buf += d.toString();
        if (buf.includes('\r\n\r\n')) {
          sock.destroy();
          resolve(buf);
        }
      });
      sock.on('error', reject);
    });
    assert.equal(seenWsOrigin, `http://127.0.0.1:${upPort}`);
  } finally {
    shareServer?.closeAllConnections?.();
    shareServer?.close?.();
    upstream.closeAllConnections?.();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Adversarial tunnel & security hardening: cross-site doc navigation, /_styleguide & encoded /_emdash blocks, auth 429, backslash safeShellPath, Location rewrite, multi-policy CSP, and Chromium+WebKit 0-CSP-violation check', { timeout: 90000 }, async () => {
  const { safeShellPath } = await import('../scripts/lib/review-shell.mjs');
  const { extractNavPaths } = await import('../scripts/lib/review-overview.mjs');
  const { sanitizeVariantHtml } = await import('../scripts/lib/review-variants.mjs');
  const { sanitizeRoundHtml } = await import('../scripts/lib/review-capture.mjs');

  // 1. Backslash open-redirect & internal /__review iframe framing guards
  assert.equal(safeShellPath('/\\evil.com'), '/');
  assert.equal(safeShellPath('\\evil.com'), '/');
  assert.equal(safeShellPath('/__review/events'), '/');

  // 2. HTML nav extraction & sanitizer hardening
  const navPaths = extractNavPaths(
    '<a data-href="/fake-data-attr" href="/real">ok</a><!-- <a href="/commented">x</a> --><template><div><template><a href="/nested-tpl">n</a></template></div><a href="/outer-tpl">o</a></template><textarea><a href="/ta">t</a></textarea><a href="">empty</a>',
    'http://127.0.0.1:4321',
  );
  assert.deepEqual(navPaths, ['/real']);
  assert.doesNotMatch(sanitizeVariantHtml('<a href="data:text/html,<script>alert(1)</script>">x</a><button formaction="javascript:alert(1)">b</button>'), /data:text\/html|javascript:/i);
  assert.doesNotMatch(sanitizeRoundHtml('<a href="data:text/html;base64,PHNjcmlwdD4=">x</a><button formaction="javascript:alert(1)">b</button>'), /data:text\/html|javascript:/i);

  // 3. Multi-policy CSP & strict-dynamic / frame-ancestors / style-src-attr / img-src / IPv6 ws relaxation
  const multiCsp = relaxLoopbackCsp(
    "default-src 'self'; script-src 'self' 'strict-dynamic' 'nonce-abc'; style-src 'self' 'sha256-xyz'; style-src-attr 'none'; img-src 'self'; frame-ancestors 'none'; connect-src 'self', script-src-elem 'none'",
  );
  assert.doesNotMatch(multiCsp, /'strict-dynamic'/);
  assert.match(multiCsp, /frame-ancestors 'self'/);
  assert.match(multiCsp, /style-src-attr 'self' 'unsafe-inline'/);
  assert.match(multiCsp, /img-src 'self' data:/);
  assert.match(multiCsp, /ws:\/\/\[::1\]:\*/);
  assert.match(multiCsp, /script-src-elem 'self'/);

  // 4. Port-443 --client-host matching & HTTPS origin scheme check
  assert.equal(isAllowedHost('review.example.test', 4410, { clientShare: true, clientHost: 'review.example.test:443' }), true);
  assert.equal(isAllowedOrigin('http://review.example.test', 'review.example.test', 4410, { clientShare: true, clientHost: 'review.example.test:443', https: true }), false);
  assert.equal(isAllowedOrigin('https://review.example.test', 'review.example.test', 4410, { clientShare: true, clientHost: 'review.example.test:443', https: true }), true);

  // 5. Encoded /_styleguide and /_emdash path blocking
  for (const blocked of ['/_styleguide', '/_styleguide/', '/_STYLEGUIDE', '/%5fstyleguide', '/%5femdash/admin', '/_emdash/api/media/file/%2e%2e/%2e%2e/admin', '/_emdash%00']) {
    assert.equal(isClientBlockedSitePath(blocked), true, `Expected ${blocked} to be blocked in client share`);
  }
  assert.equal(isClientBlockedSitePath('/_emdash/api/media/file/hero.webp'), false);

  // 6. Live --client-share server behind strict-CSP upstream + Cloudflare headers
  const dir = mkdtempSync(path.join(os.tmpdir(), 'br-tunnel-adv-'));
  const storePath = path.join(dir, 'comments.json');
  const strictCsp = "default-src 'self'; script-src 'self' 'strict-dynamic' 'sha256-deadbeef'; style-src 'self' 'sha256-cafebabe'; style-src-attr 'none'; img-src 'self'; frame-ancestors 'none'; connect-src 'self'";
  let upPort = 0;
  const seenHeaders = [];
  const upstream = createServer((req, res) => {
    seenHeaders.push({
      url: req.url,
      origin: req.headers.origin,
      referer: req.headers.referer,
      forwarded: req.headers.forwarded,
      cfVisitor: req.headers['cf-visitor'],
    });
    if (req.url === '/old-page') {
      res.writeHead(301, { Location: `http://127.0.0.1:${upPort}/about/` });
      res.end();
      return;
    }
    if (req.url === '/missing-404') {
      res.writeHead(404, {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': strictCsp,
        'x-frame-options': 'DENY',
      });
      res.end('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Missing</title></head><body><main><h1>404 Not Found</h1></main></body></html>');
      return;
    }
    if (req.url === '/boom-500') {
      res.writeHead(500, {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': strictCsp,
        'x-frame-options': 'DENY',
      });
      res.end('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Error</title></head><body><main><h1>500 Error</h1></main></body></html>');
      return;
    }
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': strictCsp,
      'x-frame-options': 'DENY',
    });
    res.end('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tunnel Home</title></head><body><main><h1>Tunnel Page</h1><p>Strict CSP enforced</p></main></body></html>');
  });
  let shareServer = null;
  try {
    await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
    upPort = upstream.address().port;

    const clientToken = 'tunnel-adv-token-9876';
    shareServer = createReviewServer({
      proxy: `http://127.0.0.1:${upPort}`,
      routes: ['/', '/about', '/_styleguide'],
      port: 0,
      store: storePath,
      noCapture: true,
      clientShare: true,
      clientToken,
      clientHost: 'review.example.test:443',
    });
    await new Promise((resolve) => shareServer.once('listening', resolve));
    const { port } = shareServer.address();
    const rawReq = (method, reqPath, headers = {}, body = null) => new Promise((resolve, reject) => {
      const req = httpRequest({ host: '127.0.0.1', port, method, path: reqPath, headers }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
      });
      req.on('error', reject);
      if (body !== null) req.write(typeof body === 'string' ? body : JSON.stringify(body));
      req.end();
    });
    // Cross-site top-level link click from email/Slack/Notion succeeds with 302 + Secure; HttpOnly cookie (RFC 7239 quoted proto="https")
    const crossNav = await rawReq('GET', `/__review/shell?token=${clientToken}`, {
      Host: 'review.example.test',
      'Sec-Fetch-Site': 'cross-site',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Dest': 'document',
      Forwarded: 'proto="https";host=review.example.test',
    });
    assert.equal(crossNav.status, 302, 'Clicking a shared review link from external app must not 403');
    const setCookie = String(crossNav.headers['set-cookie']?.[0] || '');
    assert.match(setCookie, /\bHttpOnly\b/);
    assert.match(setCookie, /\bSecure\b/);
    const cookieHdr = setCookie.split(';')[0];

    // Cross-site non-document fetch MUST still be 403
    const crossApi = await rawReq('GET', '/__review/pages', {
      Host: 'review.example.test',
      Cookie: cookieHdr,
      'Sec-Fetch-Site': 'cross-site',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Dest': 'empty',
    });
    assert.equal(crossApi.status, 403);

    // Direct /_styleguide, encoded /%5fstyleguide, and --routes /_styleguide are blocked/filtered
    for (const p of ['/_styleguide', '/_styleguide/', '/%5fstyleguide', '/%5femdash/admin']) {
      const r = await rawReq('GET', p, { Host: 'review.example.test', Cookie: cookieHdr });
      assert.equal(r.status, 403, `Expected 403 for direct ${p}, got ${r.status}`);
    }
    const pagesRes = await rawReq('GET', '/__review/pages', { Host: 'review.example.test', Cookie: cookieHdr });
    assert.deepEqual(JSON.parse(pagesRes.body).pages, ['/', '/about']);

    // Upstream loopback Location redirect rewrites to relative path, strips Forwarded/CF-Visitor, rewrites Referer
    const redir = await rawReq('GET', '/old-page', {
      Host: 'review.example.test',
      Cookie: cookieHdr,
      Referer: 'https://review.example.test/from',
      Forwarded: 'proto="https";host=review.example.test',
      'CF-Visitor': '{"scheme":"https"}',
    });
    assert.equal(redir.status, 301);
    assert.equal(redir.headers.location, '/about/');
    const lastUp = seenHeaders[seenHeaders.length - 1];
    assert.equal(lastUp.forwarded, undefined);
    assert.equal(lastUp.cfVisitor, undefined);
    assert.equal(lastUp.referer, `http://127.0.0.1:${upPort}/from`);

    // 404 and 500 HTML responses inject data-br-http-status, strip x-frame-options, and relax strict CSP
    for (const [errPath, code] of [['/missing-404', 404], ['/boom-500', 500]]) {
      const r = await rawReq('GET', errPath, { Host: 'review.example.test', Cookie: cookieHdr });
      assert.equal(r.status, code);
      assert.equal(r.headers['x-frame-options'], undefined);
      assert.match(r.body, new RegExp(`data-br-http-status="${code}"`));
    }

    // Brute-force token attempts trigger 429 Too Many Requests + Retry-After (both per-IP and rotated-IP session cap)
    let hit429 = false;
    for (let i = 0; i < 25; i++) {
      const r = await rawReq('GET', '/__review/shell?token=wrong-token-' + i, {
        Host: 'review.example.test',
        'CF-Connecting-IP': '203.0.113.77',
      });
      if (r.status === 429) {
        hit429 = true;
        assert.ok(Number(r.headers['retry-after']) >= 1);
        break;
      }
    }
    assert.equal(hit429, true, 'Repeated failed token auth attempts must trigger 429');

    // Query-string blocked paths and traversal paths in safeShellPath / isClientBlockedSitePath are rejected cleanly
    const { isClientBlockedSitePath } = await import('../scripts/lib/review-http.mjs');
    const { safeShellPath } = await import('../scripts/lib/review-shell.mjs');
    assert.equal(isClientBlockedSitePath('/_styleguide?x=1'), true);
    assert.equal(isClientBlockedSitePath('/_emdash?x=1'), true);
    assert.equal(isClientBlockedSitePath('/_styleguide#section'), true);
    assert.equal(safeShellPath('/a/../__review/shell'), '/');
    assert.equal(safeShellPath('/__review?x=1'), '/');
    assert.equal(safeShellPath('/about?tab=1#top'), '/about?tab=1');

    // Rotating CF-Connecting-IP across 130 bad token attempts hits the session-wide auth rate limit backstop
    let hitSessionAuth429 = false;
    for (let i = 0; i < 130; i++) {
      const r = await rawReq('GET', '/__review/shell?token=rotated-wrong-' + i, {
        Host: 'review.example.test',
        'CF-Connecting-IP': `198.51.100.${(i % 250) + 1}`,
      });
      if (r.status === 429) {
        hitSessionAuth429 = true;
        break;
      }
    }
    assert.equal(hitSessionAuth429, true, 'Rotating CF-Connecting-IP must still hit the session auth rate limiter');

    // Browser CSP zero-violation verification in Chromium AND WebKit on 200, 404, and 500 pages
    if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
      const pw = await import('@playwright/test');
      for (const engineName of ['chromium', 'webkit']) {
        if (!pw[engineName]) continue;
        let browser;
        try { browser = await pw[engineName].launch({ headless: true }); } catch { continue; }
        try {
          const context = await browser.newContext();
          const page = await context.newPage();
          const cspViolations = [];
          const pageErrors = [];
          page.on('pageerror', (err) => pageErrors.push(err.message));
          await page.addInitScript(() => {
            window.__cspViolations = [];
            document.addEventListener('securitypolicyviolation', (e) => {
              window.__cspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
            });
          });
          // Authenticate via loopback cookie exchange first (domcontentloaded because /__review/events keeps SSE open)
          await page.goto(`http://127.0.0.1:${port}/__review/shell?token=${clientToken}`, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(200);
          for (const testRoute of ['/', '/missing-404', '/boom-500']) {
            await page.goto(`http://127.0.0.1:${port}${testRoute}`, { waitUntil: 'domcontentloaded' });
            await page.waitForTimeout(180);
            const v = await page.evaluate(() => window.__cspViolations || []);
            cspViolations.push(...v);
          }
          assert.deepEqual(cspViolations, [], `${engineName}: zero CSP violations across 200/404/500 routes`);
          assert.deepEqual(pageErrors, [], `${engineName}: zero pageerrors across 200/404/500 routes`);
          await context.close();
        } finally {
          await browser.close();
        }
      }
    }
  } finally {
    shareServer?.closeAllConnections?.();
    shareServer?.close?.();
    upstream.closeAllConnections?.();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
