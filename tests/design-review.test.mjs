import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { createServer, request as httpRequest } from 'node:http';
import { connect as netConnect } from 'node:net';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { availableLoopbackPort, listenLoopback } from '../scripts/loopback-port.mjs';
import {
  parseArgs,
  resolveRequest,
  isLoopbackProxyUrl,
  isLoopbackHost,
  isLoopbackOrigin,
  injectOverlay,
  stripAstroDevToolbar,
  normalizeSourcePath,
  relaxLoopbackCsp,
  emptyStore,
  readStore,
  writeStore,
  formatText,
  listHtmlPages,
  openBrowserCommand,
  safeShellPath,
  renderReviewShell,
  sanitizeStyles,
  sanitizeCommentInput,
  sanitizeSendInput,
  sanitizeDna,
  sanitizeSettledInput,
  sanitizeLayoutGrammars,
  sanitizeFocalSpec,
  sanitizeCompassSpec,
  computeMotionFilmstripStops,
  sanitizeMotionSpec,
  COMPASS_NUDGES,
  dealVariantGrammars,
  formatDnaLine,
  sanitizeRoundHtml,
  writeRoundSnapshot,
  resolveRoundSnapshotPath,
  extractSitemapPaths,
  extractNavPaths,
  normalizeRoutesList,
  routeToUrlPath,
  filterOverviewCards,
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
  sanitizeTurnaround,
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
  CLIENT_TOKEN_COOKIE,
  CLIENT_ALLOWED_COMMENT_KINDS,
  CLIENT_ALLOWED_DIRECTIONS,
  generateClientToken,
  verifyClientToken,
  parseCookies,
  normalizeClientHost,
  isAllowedHost,
  isAllowedOrigin,
  stripClientTokenCookie,
  isClientBlockedSitePath,
  normalizeClientLang,
  renderClientAccessDeniedPage,
  redactCommentForClient,
  redactStoreForClient,
} from '../scripts/design-review.mjs';
import { validateRecord } from '../scripts/check-art-direction.mjs';
import { buildNoCaptureUrl, computeCropRect, normalizeStressPreset, sanitizeCapturePath, thumbKeyFor } from '../scripts/lib/review-capture.mjs';
import {
  checkVariantQuality,
  checkVariantResponsiveness,
  cleanVariants,
  listVariantManifests,
  publishVariant,
  readVariantBundle,
  recordVariantDecision,
  sanitizeVariantHtml,
  scopeVariantCss,
} from '../scripts/lib/review-variants.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/design-review.mjs', import.meta.url));

test('parseArgs validates serve modes, loopback proxy, ports and CLI subcommands', () => {
  const dirArgs = parseArgs(['serve', '--dir', 'audit/visual-concepts/r1']);
  assert.equal(dirArgs.command, 'serve');
  assert.equal(dirArgs.port, 4410);
  assert.equal(dirArgs.store, path.join('audit/visual-concepts/r1', 'review-comments.json'));

  const proxyArgs = parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--port', '4420', '--open']);
  assert.equal(proxyArgs.proxy, 'http://127.0.0.1:4321');
  assert.equal(proxyArgs.port, 4420);
  assert.equal(proxyArgs.open, true);
  assert.equal(proxyArgs.store, path.join('audit', 'review-comments.json'));

  assert.throws(() => parseArgs(['list', '--open']), /--open is only supported/);
  assert.deepEqual(openBrowserCommand('http://127.0.0.1:4410/', 'win32'), { command: 'cmd.exe', args: ['/c', 'start', '', 'http://127.0.0.1:4410/'] });
  assert.deepEqual(openBrowserCommand('http://127.0.0.1:4410/', 'darwin'), { command: 'open', args: ['http://127.0.0.1:4410/'] });
  assert.deepEqual(openBrowserCommand('http://127.0.0.1:4410/', 'linux'), { command: 'xdg-open', args: ['http://127.0.0.1:4410/'] });

  assert.throws(() => parseArgs(['serve']), /exactly one of --dir/);
  assert.throws(() => parseArgs(['serve', '--dir', 'a', '--proxy', 'http://127.0.0.1:4321']), /exactly one of --dir/);
  assert.throws(() => parseArgs(['serve', '--proxy', 'https://example.com']), /loopback/);
  assert.throws(() => parseArgs(['serve', '--proxy', 'http://192.168.1.10:4321']), /loopback/);
  assert.throws(() => parseArgs(['serve', '--dir', 'a', '--port', '80']), /--port must be/);
  assert.throws(() => parseArgs(['resolve']), /requires one or more/);
  assert.throws(() => parseArgs(['reply', 'c-1']), /requires <id> and <text>/);
  assert.throws(() => parseArgs(['unknown']), /Unknown subcommand/);

  assert.equal(isLoopbackProxyUrl('http://localhost:4321'), true);
  assert.equal(isLoopbackProxyUrl('http://[::1]:4321'), true);
  assert.equal(isLoopbackHost('127.0.0.1:4410', 4410), true);
  assert.equal(isLoopbackHost('evil.example:4410', 4410), false);
  assert.equal(isLoopbackOrigin('http://localhost:4410', 4410), true);
  assert.equal(isLoopbackOrigin('http://localhost:9999', 4410), false);
});

test('resolveRequest keeps static requests inside root and listHtmlPages puts index.html first', () => {
  const root = path.resolve('fixture-root');
  assert.equal(resolveRequest(root, '/direction-a.html'), path.join(root, 'direction-a.html'));
  assert.equal(resolveRequest(root, '/../secret.txt'), path.join(root, 'secret.txt'));
  assert.equal(resolveRequest(root, '/%00bad'), null);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-pages-'));
  try {
    writeFileSync(path.join(dir, 'z-last.html'), '<h1>z</h1>');
    writeFileSync(path.join(dir, 'index.html'), '<h1>index</h1>');
    writeFileSync(path.join(dir, 'a-first.html'), '<h1>a</h1>');
    writeFileSync(path.join(dir, 'notes.txt'), 'not html');
    assert.deepEqual(listHtmlPages(dir), ['index.html', 'a-first.html', 'z-last.html']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('injectOverlay appends overlay script once and relaxLoopbackCsp keeps self allowed', () => {
  const withBody = injectOverlay('<html><body><h1>Hi</h1></body></html>');
  assert.match(withBody, /<script src="\/__review\/overlay\.js" defer><\/script><\/body>/);
  assert.equal(injectOverlay(withBody), withBody);

  const csp = relaxLoopbackCsp("default-src 'none'; script-src 'sha256-abc'; style-src 'self'");
  assert.match(csp, /script-src 'self' 'sha256-abc'/);
  assert.match(csp, /connect-src 'self'/);

  // Upstream CSP without script-src/default-src must not gain a restricting script-src 'self'.
  const frameOnly = relaxLoopbackCsp("frame-ancestors 'self'");
  assert.equal(frameOnly, "frame-ancestors 'self'");
});

test('static review server injects overlay, blocks Host/Origin forgery, and supports full comment CRUD + CLI', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-static-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><h1>Concept A</h1></body></html>');
  writeFileSync(path.join(dir, 'direction-b.html'), '<!doctype html><html><body><h1>Concept B</h1></body></html>');
  writeFileSync(path.join(dir, 'styles.css'), 'body { color: black; }');

  const server = createReviewServer({ dir, port: 0, store: storePath });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(await htmlRes.text(), /\/__review\/overlay\.js/);

    const cssRes = await fetch(`${base}/styles.css`);
    assert.equal(await cssRes.text(), 'body { color: black; }');

    const overlayRes = await fetch(`${base}/__review/overlay.js`);
    assert.equal(overlayRes.status, 200);
    assert.match(overlayRes.headers.get('content-type'), /text\/javascript/);
    assert.match(await overlayRes.text(), /baseline-review-overlay/);

    const pagesRes = await fetch(`${base}/__review/pages`);
    assert.deepEqual(await pagesRes.json(), { pages: ['index.html', 'direction-b.html'], source: 'dir' });

    // Security gates: wrong Host, missing Origin, wrong Content-Type, oversized body
    const badHostStatus = await new Promise((resolve, reject) => {
      const req = httpRequest(`${base}/__review/comments`, { method: 'GET', headers: { Host: `evil.example:${port}` } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(badHostStatus, 403);

    const badOrigin = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: 'http://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'forged' }),
    });
    assert.equal(badOrigin.status, 403);

    const badType = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'text/plain' },
      body: JSON.stringify({ text: 'bad type' }),
    });
    assert.equal(badType.status, 403);

    const tooBig = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'x'.repeat(270 * 1024) }),
    });
    assert.equal(tooBig.status, 413);

    // Create comment (verifying /index.html normalizes to /)
    const createRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        page: '/index.html',
        selector: 'h1',
        label: 'h1',
        elementText: 'Concept A',
        viewport: { width: 1440, height: 900 },
        box: { x: 24, y: 20, width: 320, height: 48 },
        text: 'Make the display headline larger',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.comment.id, 'c-1');
    assert.equal(created.comment.page, '/');
    assert.equal(created.comment.status, 'open');

    // Send trigger stamps lastSentAt
    const sendRes = await fetch(`${base}/__review/send`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: '/' }),
    });
    assert.equal(sendRes.status, 200);
    assert.ok((await sendRes.json()).store.lastSentAt);

    // CLI list, reply, resolve, reopen
    const listed = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
    assert.match(listed, /c-1 \[open\] \/ @ 1440×900/);
    assert.match(listed, /Make the display headline larger/);

    execFileSync(process.execPath, [SCRIPT, 'reply', 'c-1', 'Increased to step-5', '--store', storePath], { encoding: 'utf8' });
    execFileSync(process.execPath, [SCRIPT, 'resolve', 'c-1', '--note', 'Verified at 390 and 1440', '--store', storePath], { encoding: 'utf8' });
    assert.equal(readStore(storePath).comments[0].status, 'resolved');
    assert.equal(readStore(storePath).comments[0].replies.length, 2);

    const openList = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
    assert.match(openList, /No comments to act on/);

    execFileSync(process.execPath, [SCRIPT, 'reopen', 'c-1', '--store', storePath], { encoding: 'utf8' });
    assert.equal(readStore(storePath).comments[0].status, 'open');

    const badResolve = spawnSync(process.execPath, [SCRIPT, 'resolve', 'c-999', '--store', storePath], { encoding: 'utf8' });
    assert.equal(badResolve.status, 1);

    // Delete via HTTP
    const delRes = await fetch(`${base}/__review/comments/c-1`, {
      method: 'DELETE',
      headers: { Origin: base, 'Content-Type': 'application/json' },
    });
    assert.equal(delRes.status, 200);
    assert.equal(readStore(storePath).comments.length, 0);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('proxy review server injects overlay into upstream HTML, relaxes CSP, and passes assets through', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-proxy-'));
  const storePath = path.join(dir, 'review-comments.json');
  const upstream = createServer((req, res) => {
    if (req.url === '/app.css') {
      res.writeHead(200, { 'content-type': 'text/css; charset=utf-8' });
      res.end('main { display: grid; }');
      return;
    }
    const html = '<!doctype html><html><body><main><h1>Live Astro Route</h1></main></body></html>';
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': String(Buffer.byteLength(html)),
      'content-security-policy': "default-src 'self'; script-src 'sha256-test'; connect-src 'none'",
    });
    res.end(html);
  });

  await listenLoopback(upstream);
  const upstreamOrigin = `http://127.0.0.1:${upstream.address().port}`;
  const proxyServer = createReviewServer({ proxy: upstreamOrigin, port: 0, store: storePath });

  try {
    await new Promise((resolve) => proxyServer.on('listening', resolve));
    const proxyOrigin = `http://127.0.0.1:${proxyServer.address().port}`;

    const pageRes = await fetch(`${proxyOrigin}/`);
    assert.equal(pageRes.status, 200);
    const body = await pageRes.text();
    assert.match(body, /Live Astro Route/);
    assert.match(body, /\/__review\/overlay\.js/);
    assert.match(pageRes.headers.get('content-security-policy'), /script-src 'self' 'sha256-test'/);
    assert.match(pageRes.headers.get('content-security-policy'), /connect-src 'self' ws:\/\/127\.0\.0\.1:\* ws:\/\/localhost:\*/);

    const cssRes = await fetch(`${proxyOrigin}/app.css`);
    assert.equal(await cssRes.text(), 'main { display: grid; }');

    const pagesRes = await fetch(`${proxyOrigin}/__review/pages`);
    const pagesBody = await pagesRes.json();
    assert.equal(pagesBody.source, 'proxy');
    assert.ok(Array.isArray(pagesBody.pages) && pagesBody.pages.includes('/'));
  } finally {
    proxyServer.closeAllConnections?.();
    upstream.closeAllConnections?.();
    proxyServer.close();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('formatText prints readable agent blocks with element metadata, groups and replies', () => {
  const out = formatText([{
    id: 'c-4',
    status: 'open',
    page: '/about',
    selector: 'section.hero > h1',
    label: 'h1',
    elementText: 'Workshop since 1984',
    viewport: { width: 390, height: 844 },
    box: { x: 16, y: 80, width: 358, height: 64 },
    group: [{ selector: 'section.hero > h1' }, { selector: 'section.hero > p' }],
    text: 'Keep on two lines at 390px',
    replies: [{ author: 'agent', text: 'Tightened step-4 clamp' }],
  }]);
  assert.match(out, /#1 c-4 \[open\] \/about @ 390×844/);
  assert.match(out, /element: section\.hero > h1 \(h1\)/);
  assert.match(out, /box:\s+358×64 at 16,80/);
  assert.match(out, /group:\s+section\.hero > h1, section\.hero > p/);
  assert.match(out, /reply:\s+\[agent\] Tightened step-4 clamp/);
});

test('safeShellPath and /__review/shell render responsive viewport wrapper and accept group comments', async () => {
  assert.equal(safeShellPath('/direction-b.html'), '/direction-b.html');
  assert.equal(safeShellPath('/index.html'), '/');
  assert.equal(safeShellPath('//evil.example/x'), '/');
  assert.equal(safeShellPath('https://evil.example/x'), '/');

  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-shell-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><h1>Home</h1></body></html>');
  const server = createReviewServer({ dir, port: 0, store: storePath });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const shellRes = await fetch(`${base}/__review/shell?path=%2Fdirection-b.html&w=390`);
    assert.equal(shellRes.status, 200);
    const shellHtml = await shellRes.text();
    assert.match(shellHtml, /width: 390px;/);
    assert.match(shellHtml, /box-sizing: content-box;/);
    assert.match(shellHtml, /flex: 0 0 auto;/);
    assert.match(shellHtml, /margin-inline: auto;/);
    assert.doesNotMatch(shellHtml, /\.stage\s*\{[^}]*justify-content:\s*center;/);
    assert.match(shellHtml, /src="\/direction-b\.html"/);
    assert.doesNotMatch(shellHtml, /\/__review\/overlay\.js/);

    const badHostStatus = await new Promise((resolve, reject) => {
      const req = httpRequest(`${base}/__review/shell`, { method: 'GET', headers: { Host: `evil.example:${port}` } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(badHostStatus, 403);

    const groupRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        page: '/',
        selector: 'h1',
        group: [
          { selector: 'h1', label: 'h1', box: { x: 10, y: 10, width: 100, height: 30 } },
          { selector: '#cta', label: 'button#cta', box: { x: 10, y: 50, width: 120, height: 40 } },
        ],
        text: 'Tighten gap between heading and button',
      }),
    });
    assert.equal(groupRes.status, 201);
    const saved = await groupRes.json();
    assert.equal(saved.comment.group.length, 2);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('proxy review server tunnels WebSocket upgrades to loopback upstream and rejects forged Host', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-ws-'));
  const storePath = path.join(dir, 'review-comments.json');
  const upstreamSockets = new Set();
  const upstream = createServer((_req, res) => {
    res.writeHead(404).end();
  });
  upstream.on('upgrade', (req, socket) => {
    upstreamSockets.add(socket);
    socket.on('close', () => upstreamSockets.delete(socket));
    socket.on('error', () => upstreamSockets.delete(socket));
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n'
      + 'Upgrade: websocket\r\n'
      + 'Connection: Upgrade\r\n'
      + `X-Forwarded-Url: ${req.url}\r\n`
      + `X-Upstream-Host: ${req.headers.host}\r\n\r\n`,
    );
    socket.on('data', (chunk) => socket.write(`echo:${chunk.toString()}`));
  });

  await listenLoopback(upstream);
  const upstreamPort = upstream.address().port;
  const proxyServer = createReviewServer({ proxy: `http://127.0.0.1:${upstreamPort}`, port: 0, store: storePath });

  try {
    await new Promise((resolve) => proxyServer.on('listening', resolve));
    const proxyPort = proxyServer.address().port;

    const okReply = await new Promise((resolve, reject) => {
      const sock = netConnect(proxyPort, '127.0.0.1', () => {
        sock.write(
          `GET /?token=hmr123 HTTP/1.1\r\n`
          + `Host: 127.0.0.1:${proxyPort}\r\n`
          + `Connection: Upgrade\r\n`
          + `Upgrade: websocket\r\n\r\n`,
        );
      });
      let buf = '';
      sock.on('data', (chunk) => {
        buf += chunk.toString();
        if (buf.includes('\r\n\r\n') && !buf.includes('echo:ping')) {
          sock.write('ping');
        }
        if (buf.includes('echo:ping')) {
          sock.destroy();
          resolve(buf);
        }
      });
      sock.on('error', reject);
    });
    assert.match(okReply, /HTTP\/1\.1 101 Switching Protocols/);
    assert.match(okReply, /X-Forwarded-Url: \/\?token=hmr123/);
    assert.match(okReply, new RegExp(`X-Upstream-Host: 127\\.0\\.0\\.1:${upstreamPort}`));
    assert.match(okReply, /echo:ping/);

    const forgedReply = await new Promise((resolve, reject) => {
      const sock = netConnect(proxyPort, '127.0.0.1', () => {
        sock.write(
          `GET / HTTP/1.1\r\n`
          + `Host: evil.example:${proxyPort}\r\n`
          + `Connection: Upgrade\r\n`
          + `Upgrade: websocket\r\n\r\n`,
        );
      });
      let buf = '';
      sock.on('data', (chunk) => { buf += chunk.toString(); });
      sock.on('end', () => resolve(buf));
      sock.on('close', () => resolve(buf));
      sock.on('error', reject);
    });
    assert.match(forgedReply, /HTTP\/1\.1 403 Forbidden/);
  } finally {
    for (const s of upstreamSockets) s.destroy();
    proxyServer.closeAllConnections?.();
    upstream.closeAllConnections?.();
    proxyServer.close();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sanitizeStyles and sanitizeCommentInput enforce allowlists, bounds, and round-trip styles, region, and tune comments', async () => {
  assert.equal(sanitizeStyles(null), undefined);
  assert.equal(sanitizeStyles(['16px']), undefined);
  assert.deepEqual(sanitizeStyles({
    fontSize: ' 16px ',
    lineHeight: '24px',
    fontWeight: '600',
    color: 'rgb(24, 24, 27)',
    backgroundColor: 'rgb(255, 255, 255)',
    padding: '12px 16px',
    gap: '8px',
    borderRadius: '10px',
    position: 'absolute',
    overflow: 'x'.repeat(120),
  }), {
    fontSize: '16px',
    lineHeight: '24px',
    fontWeight: '600',
    color: 'rgb(24, 24, 27)',
    backgroundColor: 'rgb(255, 255, 255)',
    padding: '12px 16px',
    gap: '8px',
    borderRadius: '10px',
  });
  const longStyle = sanitizeStyles({ color: '  ' + 'a'.repeat(120) });
  assert.equal(longStyle.color.length, 80);

  const sanitizedInvalidKind = sanitizeCommentInput({ kind: 'arbitrary', text: 'Check fallback' });
  assert.equal(sanitizedInvalidKind.kind, 'element');

  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-ext-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><h1>Home</h1></body></html>');
  const server = createReviewServer({ dir, port: 0, store: storePath });

  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    // 1. Element comment with computed styles snapshot
    const styleRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'element',
        page: '/',
        selector: 'h1',
        label: 'h1',
        styles: {
          fontSize: '40px',
          lineHeight: '44px',
          color: 'rgb(24, 24, 27)',
          zIndex: '99',
        },
        text: 'Tighten display tracking',
      }),
    });
    assert.equal(styleRes.status, 201);
    const styleSaved = (await styleRes.json()).comment;
    assert.equal(styleSaved.kind, 'element');
    assert.deepEqual(styleSaved.styles, { fontSize: '40px', lineHeight: '44px', color: 'rgb(24, 24, 27)' });

    // 2. Region drag comment with region + nearby (capped at 6)
    const manyNearby = Array.from({ length: 8 }, (_, i) => ({
      selector: `.card-${i + 1}`,
      label: `div.card-${i + 1}`,
      elementText: `Card ${i + 1}`,
    }));
    const regionRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'region',
        page: '/',
        selector: 'region',
        label: 'region',
        box: { x: 120.4, y: 340.6, width: 280.2, height: 96.8 },
        region: { x: 120.4, y: 340.6, width: 280.2, height: 96.8 },
        nearby: manyNearby,
        text: 'Seam between cards feels uneven',
      }),
    });
    assert.equal(regionRes.status, 201);
    const regionSaved = (await regionRes.json()).comment;
    assert.equal(regionSaved.kind, 'region');
    assert.deepEqual(regionSaved.region, { x: 120, y: 341, width: 280, height: 97 });
    assert.equal(regionSaved.nearby.length, 6);

    // 3. Live tune comment with tunerChanges
    const tuneRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'tune',
        page: '/',
        selector: ':root',
        label: 'live tuner',
        tunerChanges: [
          { target: ':root', property: '--spacing-md', before: '16px', after: '24px' },
          { target: 'h1', property: 'line-height', before: '1.2', after: '1.08' },
        ],
        text: 'More breathing room (:root --spacing-md: 16px -> 24px)',
      }),
    });
    assert.equal(tuneRes.status, 201);
    const tuneSaved = (await tuneRes.json()).comment;
    assert.equal(tuneSaved.kind, 'tune');
    assert.equal(tuneSaved.tunerChanges.length, 2);

    const formatted = formatText(readStore(storePath).comments);
    assert.match(formatted, /styles:\s+fontSize=40px, lineHeight=44px, color=rgb\(24, 24, 27\)/);
    assert.match(formatted, /region:\s+280×97 at 120,341/);
    assert.match(formatted, /nearby:\s+\.card-1, \.card-2/);
    assert.match(formatted, /change:\s+:root \{ --spacing-md: 16px -> 24px \}/);
    assert.match(formatted, /change:\s+h1 \{ line-height: 1\.2 -> 1\.08 \}/);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('renderReviewShell supports arbitrary clamped widths and renders resize handle without justify-content center', () => {
  const custom = renderReviewShell({ path: '/concept', width: 912 });
  assert.match(custom, /width: 912px;/);
  assert.match(custom, /aria-valuenow="912"/);
  assert.match(custom, /id="resize-handle"/);
  assert.match(custom, /role="separator"/);
  assert.match(custom, /aria-orientation="vertical"/);
  assert.match(custom, /class="frame-wrap"/);
  assert.match(custom, /box-sizing: content-box;/);
  assert.match(custom, /flex: 0 0 auto;/);
  assert.match(custom, /margin-inline: auto;/);
  assert.doesNotMatch(custom, /\.stage\s*\{[^}]*justify-content:\s*center;/);
  assert.doesNotMatch(custom, /data-w="\d+" aria-pressed="true"/);
  assert.match(custom, /data-w="1440" aria-pressed="false"/);
  assert.match(custom, /data-w="768" aria-pressed="false"/);
  assert.match(custom, /data-w="390" aria-pressed="false"/);

  const clampedLow = renderReviewShell({ path: '/', width: 120 });
  assert.match(clampedLow, /width: 320px;/);
  assert.match(clampedLow, /aria-valuenow="320"/);

  const clampedHigh = renderReviewShell({ path: '/', width: 2400 });
  assert.match(clampedHigh, /width: 1600px;/);
  assert.match(clampedHigh, /aria-valuenow="1600"/);

  const defaultWidth = renderReviewShell({ path: '/' });
  assert.match(defaultWidth, /width: 390px;/);
  assert.match(defaultWidth, /data-w="390" aria-pressed="true"/);
  assert.match(custom, /id="replay-btn"/);
  assert.match(custom, /Replay motion/);
});

test('parseArgs supports --strict-port only on serve and auto-port fallback binds next free port', async () => {
  const strictArgs = parseArgs(['serve', '--dir', 'audit/visual-concepts/r1', '--strict-port']);
  assert.equal(strictArgs.strictPort, true);
  assert.equal(parseArgs(['serve', '--dir', 'audit/visual-concepts/r1']).strictPort, false);
  assert.throws(() => parseArgs(['list', '--strict-port']), /--strict-port is only supported/);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-port-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><h1>Hi</h1></body></html>');
  // Verify port: 0 always binds within the Fetch-safe dynamic loopback range (49152–65535).
  const seedPort = await availableLoopbackPort({ nextPort: () => randomInt(49152, 65520) });
  const ephemeralProbe = createReviewServer({ dir, port: 0, store: storePath });
  const first = createReviewServer({ dir, port: seedPort, store: storePath, fallbackPort: true, maxPortOffset: 10 });
  let second = null;
  let strict = null;
  try {
    await Promise.all([
      ephemeralProbe.listening ? Promise.resolve() : new Promise((resolve) => ephemeralProbe.once('listening', resolve)),
      first.listening ? Promise.resolve() : new Promise((resolve) => first.once('listening', resolve)),
    ]);
    const ephemeralPort = ephemeralProbe.address().port;
    assert.ok(ephemeralPort >= 49152 && ephemeralPort <= 65535, `expected dynamic loopback port, got ${ephemeralPort}`);
    const busyPort = first.address().port;

    second = createReviewServer({ dir, port: busyPort, store: storePath, fallbackPort: true, maxPortOffset: 10 });
    await new Promise((resolve, reject) => {
      second.once('listening', resolve);
      second.once('error', reject);
    });
    assert.ok(second.address().port > busyPort);

    strict = createReviewServer({ dir, port: busyPort, store: storePath, fallbackPort: false });
    const err = await new Promise((resolve) => {
      strict.once('error', resolve);
      strict.once('listening', () => resolve(null));
    });
    assert.equal(err?.code, 'EADDRINUSE');

    // Ephemeral port: 0 retries past EADDRINUSE collisions and forwards errors after listening.
    const freePort = await availableLoopbackPort();
    const candidates = [busyPort, freePort];
    let pickIndex = 0;
    const retried = createReviewServer({
      dir,
      port: 0,
      store: storePath,
      nextPort: () => candidates[pickIndex++] ?? freePort,
    });
    try {
      await new Promise((resolve, reject) => {
        retried.once('listening', resolve);
        retried.once('error', reject);
      });
      assert.equal(retried.address().port, freePort);
      let forwarded = null;
      retried.once('error', (eventErr) => { forwarded = eventErr; });
      retried.emit('error', Object.assign(new Error('late error'), { code: 'EACCES' }));
      assert.equal(forwarded?.code, 'EACCES');
    } finally {
      retried.closeAllConnections?.();
      retried.close();
    }

    // Ephemeral port: 0 emits EADDRINUSE once all retry attempts collide, and rejects out-of-range ports.
    let exhaustedCalls = 0;
    const exhausted = createReviewServer({
      dir,
      port: 0,
      store: storePath,
      nextPort: () => { exhaustedCalls += 1; return busyPort; },
    });
    try {
      const exhaustedErr = await new Promise((resolve) => {
        exhausted.once('error', resolve);
        exhausted.once('listening', () => resolve(null));
      });
      assert.equal(exhaustedErr?.code, 'EADDRINUSE');
      assert.equal(exhaustedCalls, 32);
    } finally {
      exhausted.closeAllConnections?.();
      exhausted.close();
    }
    assert.throws(() => createReviewServer({ dir, port: 0, store: storePath, nextPort: () => 80 }), /49152/);
  } finally {
    ephemeralProbe.closeAllConnections?.();
    first.closeAllConnections?.();
    second?.closeAllConnections?.();
    strict?.closeAllConnections?.();
    ephemeralProbe.close();
    first.close();
    second?.close();
    strict?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sanitizeCommentInput, sanitizeSendInput, formatText, and SSE stream support quick tags, copy diffs, and verdict metadata', async () => {
  const tagsOnly = sanitizeCommentInput({
    selector: 'section.hero',
    tags: ['too-generic', 'too-busy', 'unknown-tag', 'too-busy'],
    text: '',
  });
  assert.equal(tagsOnly.error, undefined);
  assert.equal(tagsOnly.kind, 'element');
  assert.deepEqual(tagsOnly.tags, ['too-generic', 'too-busy']);

  const copyFiltered = sanitizeCommentInput({
    selector: 'h1',
    copyChanges: [
      { selector: 'h1', label: 'h1', before: 'Same', after: 'Same' },
      { selector: 'h1', label: 'h1', before: 'Old headline', after: 'Sharper headline' },
    ],
    text: '',
  });
  assert.equal(copyFiltered.kind, 'copy');
  assert.equal(copyFiltered.copyChanges.length, 1);
  assert.equal(copyFiltered.copyChanges[0].after, 'Sharper headline');

  assert.equal(sanitizeSendInput({ direction: 'rethink', mark: 6.5, note: 'Drop card grid' }).mark, 6.5);
  assert.match(sanitizeSendInput({ direction: 'bogus' }).error, /Invalid direction/);
  assert.match(sanitizeSendInput({ mark: 11 }).error, /between 0 and 10/);
  assert.match(sanitizeSendInput({ mark: -1 }).error, /between 0 and 10/);

  const zeroWithVerdict = formatText([], 'store', {
    mark: 6,
    direction: 'rethink',
    sendNote: 'Try editorial typography instead',
  });
  assert.match(zeroWithVerdict, /Verdict: mark 6\/10 \| direction rethink \(rethink from scratch/);
  assert.match(zeroWithVerdict, /Overall note: Try editorial typography instead/);
  assert.match(zeroWithVerdict, /\(No element comments\.\)/);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-sse-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><h1>Concept</h1></body></html>');
  const server = createReviewServer({ dir, port: 0, store: storePath });
  let sseReq = null;
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const badHost = await new Promise((resolve, reject) => {
      const req = httpRequest(`${base}/__review/events`, { method: 'GET', headers: { Host: `evil.example:${port}` } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(badHost, 403);

    const events = [];
    await new Promise((resolve, reject) => {
      sseReq = httpRequest(`${base}/__review/events`, (res) => {
        assert.equal(res.statusCode, 200);
        assert.match(res.headers['content-type'], /text\/event-stream/);
        let buf = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          buf += chunk;
          const parts = buf.split('\n\n');
          buf = parts.pop() || '';
          for (const frame of parts) {
            if (frame.includes('event: store')) {
              const dataLine = frame.split('\n').find((line) => line.startsWith('data: '));
              if (dataLine) events.push(JSON.parse(dataLine.slice(6)));
              if (events.length === 1) resolve();
            }
          }
        });
      });
      sseReq.on('error', reject);
      sseReq.end();
    });

    assert.equal(events.length, 1);
    assert.equal(events[0].revision, 0);
    assert.equal(server.getSseClientCount(), 1);

    const postRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'copy',
        page: '/',
        selector: 'h1',
        tags: ['too-wordy'],
        copyChanges: [{ selector: 'h1', label: 'h1', before: 'Concept', after: 'Better headline' }],
        text: '',
      }),
    });
    assert.equal(postRes.status, 201);

    const sendRes = await fetch(`${base}/__review/send`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: '/', direction: 'rethink', mark: 6.5, note: 'Use full-bleed photo' }),
    });
    assert.equal(sendRes.status, 200);

    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.ok(events.some((ev) => ev.comments?.length === 1 && ev.comments[0].kind === 'copy'));
    assert.ok(events.some((ev) => ev.direction === 'rethink' && ev.mark === 6.5));

    const cliOut = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
    assert.match(cliOut, /Verdict: mark 6\.5\/10 \| direction rethink/);
    assert.match(cliOut, /tags:\s+too-wordy/);
    assert.match(cliOut, /copy:\s+h1: "Concept" -> "Better headline"/);
  } finally {
    sseReq?.destroy();
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ack/dismiss CLI, fs.watch SSE push, /__review/status, stripAstroDevToolbar, source path normalization, and runtime context work end-to-end', async () => {
  assert.equal(normalizeSourcePath('C:\\Users\\owner\\repo\\src\\components\\Hero.astro'), 'src/components/Hero.astro');
  assert.equal(normalizeSourcePath('/home/dev/site/profiles/static/project/src/pages/index.astro'), 'profiles/static/project/src/pages/index.astro');
  assert.equal(normalizeSourcePath('C:\\Users\\owner\\secret\\custom\\Widget.astro'), 'secret/custom/Widget.astro');
  assert.doesNotMatch(normalizeSourcePath('C:\\Users\\owner\\repo\\src\\a.astro'), /Users|owner/);

  const rawAstroHtml = '<html><body><h1 data-astro-source-file="C:\\site\\src\\pages\\index.astro" data-astro-source-loc="4:5">Hi</h1><script type="module" src="/@id/astro/runtime/client/dev-toolbar/entrypoint.js"></script><astro-dev-toolbar></astro-dev-toolbar></body></html>';
  const stripped = stripAstroDevToolbar(rawAstroHtml);
  assert.doesNotMatch(stripped, /dev-toolbar\/entrypoint\.js/);
  assert.doesNotMatch(stripped, /<astro-dev-toolbar/);
  assert.match(stripped, /data-astro-source-file/);
  assert.match(stripped, /data-astro-source-loc="4:5"/);

  const sanitized = sanitizeCommentInput({
    selector: 'article.card > button',
    tags: ['keep'],
    source: { file: 'C:\\dev\\proj\\src\\components\\Card.astro', line: 18, column: 7, island: '/src/components/Counter.tsx', exportName: 'Counter' },
    runtime: {
      interactionState: [':hover', ':bogus', ':focus-visible'],
      mediaState: { colorScheme: 'dark', reducedMotion: true, dpr: 2 },
      a11y: { role: 'button', ariaLabel: 'Open menu', tabindex: '0' },
      brokenImages: ['hero-photo.jpg'],
      recentErrors: ['console.error: Missing config'],
    },
    text: '',
  });
  assert.equal(sanitized.error, undefined);
  assert.deepEqual(sanitized.tags, ['keep']);
  assert.deepEqual(sanitized.source, { file: 'src/components/Card.astro', line: 18, column: 7, island: 'src/components/Counter.tsx', exportName: 'Counter' });
  assert.deepEqual(sanitized.runtime.interactionState, [':hover', ':focus-visible']);

  const formatted = formatText([{ id: 'c-1', status: 'acknowledged', page: '/', selector: 'article.card > button', ...sanitized }]);
  assert.match(formatted, /source:\s+src\/components\/Card\.astro:18:7 \(island: Counter @ src\/components\/Counter\.tsx\)/);
  assert.match(formatted, /state:\s+:hover :focus-visible, dark, reduced-motion/);
  assert.match(formatted, /a11y:\s+role=button aria-label="Open menu" tabindex=0/);
  assert.match(formatted, /broken:\s+hero-photo\.jpg/);
  assert.match(formatted, /errors:\s+console\.error: Missing config/);
  assert.match(formatted, /tags:\s+keep/);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-tier1-'));
  const storePath = path.join(dir, 'review-comments.json');
  const upstream = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(rawAstroHtml);
  });
  await listenLoopback(upstream);
  const proxyServer = createReviewServer({ proxy: `http://127.0.0.1:${upstream.address().port}`, port: 0, store: storePath });
  let sseReq = null;
  try {
    await new Promise((resolve) => proxyServer.on('listening', resolve));
    const { port } = proxyServer.address();
    const base = `http://127.0.0.1:${port}`;

    const proxiedRes = await fetch(`${base}/`);
    const proxiedHtml = await proxiedRes.text();
    assert.doesNotMatch(proxiedHtml, /dev-toolbar\/entrypoint\.js/);
    assert.match(proxiedHtml, /data-astro-source-file/);
    assert.match(proxiedHtml, /\/__review\/overlay\.js/);

    const statusBadHost = await new Promise((resolve, reject) => {
      const req = httpRequest(`${base}/__review/status`, { headers: { Host: `evil.example:${port}` } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(statusBadHost, 403);

    const events = [];
    await new Promise((resolve, reject) => {
      sseReq = httpRequest(`${base}/__review/events`, (res) => {
        let buf = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          buf += chunk;
          const parts = buf.split('\n\n');
          buf = parts.pop() || '';
          for (const frame of parts) {
            if (frame.includes('event: store')) {
              const dataLine = frame.split('\n').find((line) => line.startsWith('data: '));
              if (dataLine) events.push(JSON.parse(dataLine.slice(6)));
              if (events.length === 1) resolve();
            }
          }
        });
      });
      sseReq.on('error', reject);
      sseReq.end();
    });

    const statusJson = await (await fetch(`${base}/__review/status`)).json();
    assert.equal(statusJson.sseClients, 1);

    const postRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: '/', selector: 'h1', text: 'Check heading spacing' }),
    });
    assert.equal(postRes.status, 201);

    // Mutate store via separate CLI process and confirm fs.watch pushes update over SSE
    execFileSync(process.execPath, [SCRIPT, 'ack', 'c-1', '--note', 'Working on it', '--store', storePath], { encoding: 'utf8' });
    await new Promise((resolve, reject) => {
      const deadline = Date.now() + 2000;
      const check = () => {
        if (events.some((ev) => ev.comments?.[0]?.status === 'acknowledged')) return resolve();
        if (Date.now() > deadline) return reject(new Error('Timed out waiting for CLI ack SSE broadcast'));
        setTimeout(check, 25);
      };
      check();
    });

    const activeList = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
    assert.match(activeList, /c-1 \[acknowledged\]/);

    execFileSync(process.execPath, [SCRIPT, 'dismiss', 'c-1', '--note', 'Intentional overlap', '--store', storePath], { encoding: 'utf8' });
    const afterDismiss = execFileSync(process.execPath, [SCRIPT, 'list', '--store', storePath], { encoding: 'utf8' });
    assert.match(afterDismiss, /No comments to act on/);
    const allList = execFileSync(process.execPath, [SCRIPT, 'list', '--all', '--store', storePath], { encoding: 'utf8' });
    assert.match(allList, /c-1 \[dismissed\]/);
  } finally {
    sseReq?.destroy();
    proxyServer.closeAllConnections?.();
    upstream.closeAllConnections?.();
    proxyServer.close();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('wait ignores unsent comments and wakes strictly on Send; approve direction, top bar, unsent badge and tuner warning work', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-wait-send-'));
  const storePath = path.join(dir, 'review-comments.json');
  const htmlDir = path.join(dir, 'public');
  mkdirSync(htmlDir, { recursive: true });
  writeFileSync(path.join(htmlDir, 'index.html'), '<!doctype html><html><body><h1>Concept</h1></body></html>');

  assert.equal(sanitizeSendInput({ direction: 'approve', mark: 8.5, note: 'Settled' }).direction, 'approve');
  const formattedApprove = formatText([], 'store', { direction: 'approve', mark: 8.5, sendNote: 'Settled' });
  assert.match(formattedApprove, /direction approve \(approved \/ settled: lock this direction and carry it forward\)/);

  const shellHtml = renderReviewShell({ path: '/', width: 1440 });
  assert.match(shellHtml, /\.bar\s*\{[\s\S]*position:\s*sticky;[\s\S]*top:\s*0;/);

  const server = createReviewServer({ dir: htmlDir, port: 0, store: storePath });
  const { spawn } = await import('node:child_process');
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const overlayText = await (await fetch(`${base}/__review/overlay.js`)).text();
    assert.match(overlayText, /class="top-vp-bar"/);
    assert.match(overlayText, /_syncTopBarOffset\s*\(/);
    assert.match(overlayText, /--br-drawer-top/);
    assert.match(overlayText, /data-act="vp-full"/);
    assert.match(overlayText, /data-unsent-count/);
    assert.match(overlayText, /#review-tuner control ignored: missing valid "var"/);
    assert.match(overlayText, /typeof item\.variable === 'string'/);
    assert.match(overlayText, /const rawDefault = item\.default;/);
    assert.match(overlayText, /if \(document\.getElementById\('review-tuner'\)\) readTunerManifest\(\);/);

    // Spawn `design:review wait` and confirm posting a comment alone does NOT wake it
    let waiterExited = false;
    let waiterOut = '';
    const waiter = spawn(process.execPath, [SCRIPT, 'wait', '--store', storePath, '--timeout', '8'], { stdio: ['ignore', 'pipe', 'pipe'] });
    waiter.stdout.on('data', (chunk) => { waiterOut += chunk; });
    waiter.on('exit', () => { waiterExited = true; });

    await new Promise((resolve) => setTimeout(resolve, 350));
    const cRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: '/', selector: 'h1', text: 'Draft note before send' }),
    });
    assert.equal(cRes.status, 201);

    await new Promise((resolve) => setTimeout(resolve, 750));
    assert.equal(waiterExited, false, 'wait must not exit on comment save alone before Send');

    const sRes = await fetch(`${base}/__review/send`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: '/', direction: 'approve', mark: 8 }),
    });
    assert.equal(sRes.status, 200);

    const exitCode = await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('wait did not exit after Send')), 4000);
      waiter.on('exit', (code) => { clearTimeout(t); resolve(code); });
    });
    assert.equal(exitCode, 0);
    assert.match(waiterOut, /direction approve/);
    assert.match(waiterOut, /Draft note before send/);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('writeStore and readStore handle rapid back-to-back writes cleanly without leftover temp files', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-store-io-'));
  const storePath = path.join(dir, 'review-comments.json');
  try {
    for (let i = 1; i <= 25; i++) {
      writeStore(storePath, {
        version: 1,
        nextId: i + 1,
        revision: i,
        lastSentAt: null,
        direction: null,
        mark: null,
        sendNote: '',
        comments: [],
      });
      const read = readStore(storePath);
      assert.equal(read.revision, i);
    }
    const leftovers = readdirSync(dir).filter((name) => name.endsWith('.tmp'));
    assert.deepEqual(leftovers, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('formatText prints resolved/dismissed count hint when no open comments remain and shell includes fit-to-stage wrappers', () => {
  const withHeader = formatText([], 'store', {
    mark: 9,
    direction: 'approve',
    comments: [
      { id: 'c-1', status: 'resolved' },
      { id: 'c-2', status: 'dismissed' },
    ],
  });
  assert.match(withHeader, /\(No open comments; 2 resolved\/dismissed; pass --all to view\.\)/);

  const withoutHeader = formatText([], 'store', {
    comments: [{ id: 'c-1', status: 'resolved' }],
  });
  assert.match(withoutHeader, /No comments to act on in store \(1 resolved\/dismissed; pass --all to view\)\./);

  const noCommentsWithHeader = formatText([], 'store', { mark: 6, direction: 'refine', comments: [] });
  assert.match(noCommentsWithHeader, /\(No element comments\.\)/);

  const noCommentsPlain = formatText([], 'store', { comments: [] });
  assert.match(noCommentsPlain, /^No comments to act on in store\.$/);

  const shellHtml = renderReviewShell({ path: '/', width: 1440 });
  assert.match(shellHtml, /id="stage-fit"/);
  assert.match(shellHtml, /id="frame-wrap"/);
  assert.match(shellHtml, /transform-origin: top left;/);
  assert.match(shellHtml, /const syncFit = \(\) =>/);
  assert.doesNotMatch(shellHtml, /\.stage\s*\{[^}]*justify-content:\s*center;/);
});

test('review overlay layers popovers above drawers and tuners so Send/Composer never hide behind open Notes', () => {
  const overlaySrc = loadOverlayBundle();
  const overlayCss = readFileSync(new URL('../scripts/lib/review-overlay.css', import.meta.url), 'utf8');
  const vpZ = Number(overlayCss.match(/(?:^|\n)\s*\.top-vp-bar\s*\{[^}]*\bz-index:\s*(\d+)/)?.[1]);
  const drawerZ = Number(overlayCss.match(/(?:^|\n)\s*\.drawer,\s*\.tuner\s*\{[^}]*\bz-index:\s*(\d+)/)?.[1]);
  const popoverZ = Number(overlayCss.match(/(?:^|\n)\s*\.popover\s*\{[^}]*\bz-index:\s*(\d+)/)?.[1]);
  assert.ok(Number.isFinite(vpZ) && Number.isFinite(drawerZ) && Number.isFinite(popoverZ));
  assert.ok(drawerZ > vpZ, `drawer z-index (${drawerZ}) should exceed top-vp-bar (${vpZ})`);
  assert.ok(popoverZ > drawerZ, `popover z-index (${popoverZ}) should exceed drawer/tuner (${drawerZ})`);
  assert.match(overlaySrc, /data-act="pick"\s+aria-label="Comment tool"/);
  assert.match(overlaySrc, /btn\.setAttribute\('aria-label', `Pin \$\{idx \+ 1\}:/);
  assert.match(overlaySrc, /this\.els\.topVpBar\.classList\.add\('is-yielding'\)/);
  assert.match(overlaySrc, /data-send-mark\s+min="0"\s+max="10"\s+step="0\.1"/);
});

test('review shell v2 hoists dock outside iframe, supports dual mode, diagnostics, reduced motion, and validates --compare-url', () => {
  const html = renderReviewShell({ path: '/', width: 390, dual: true, compareUrl: 'https://example.com' });
  assert.match(html, /id="inspector-rail"/);
  assert.match(html, /class="mode-pill"/);
  assert.match(html, /id="inspect-pop"/);
  assert.match(html, /id="dual-stage"/);
  assert.match(html, /id="diag-btn"/);
  assert.match(html, /data-cmd="reduced-motion"/);
  assert.match(html, /id="compare-btn"/);
  assert.match(html, /id="compare-stage"/);
  assert.match(html, /id="review-frame" title="Review viewport" src="about:blank"/);
  assert.match(html, /id="pane-chip" hidden>1440<\/span>/);
  assert.match(html, /id="sync-btn" aria-pressed="true"\s+><span>Sync scroll \(Dual\)<\/span>/);

  const single = renderReviewShell({ path: '/', width: 390, dual: false });
  assert.match(single, /id="review-frame" title="Review viewport" src="\/"/);
  assert.match(single, /id="pane-chip" hidden>/);
  assert.match(single, /id="sync-btn" aria-pressed="true" hidden>/);

  const parsed = parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--compare-url', 'https://example.com']);
  assert.equal(parsed.compareUrl, 'https://example.com');
  assert.throws(
    () => parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--compare-url', 'javascript:alert(1)']),
    /--compare-url/,
  );

  const overlaySrc = loadOverlayBundle();
  assert.match(overlaySrc, /baseline-review:shell-ready/);
  assert.match(overlaySrc, /baseline-review:diagnostics/);
  assert.match(overlaySrc, /baseline-review:scroll/);
  assert.match(overlaySrc, /_setReducedMotion/);
  assert.match(overlaySrc, /if \(vw < 100 \|\| vh < 100\) return;/);
});

test('phase 1 route discovery extracts same-origin sitemap and nav paths and skips internals/assets', async () => {
  const xml = `<?xml version="1.0"?><urlset>
    <url><loc>https://site.example/</loc></url>
    <url><loc>https://site.example/about</loc></url>
    <url><loc>https://site.example/media/hero.webp</loc></url>
    <url><loc>https://site.example/_emdash/admin</loc></url>
    <url><loc>https://site.example/index.html</loc></url>
    <url><loc>https://site.example/contact/</loc></url>
  </urlset>`;
  assert.deepEqual(extractSitemapPaths(xml, 'http://127.0.0.1:4321'), ['/', '/about', '/contact/']);

  const html = `<nav>
    <a href="/">Home</a>
    <a href="/work?ref=1#top">Work</a>
    <a href="https://other.example/evil">External</a>
    <a href="mailto:a@b.com">Mail</a>
    <a href="/_astro/app.js">Asset</a>
    <a href="/api/submit">API</a>
    <a href="/pricing">Pricing</a>
  </nav>`;
  assert.deepEqual(extractNavPaths(html, 'http://127.0.0.1:4321'), ['/', '/work', '/pricing']);

  const upstream = createServer((req, res) => {
    if (req.url === '/sitemap.xml') {
      res.writeHead(200, { 'content-type': 'application/xml' });
      res.end('<urlset><url><loc>http://127.0.0.1/services</loc></url></urlset>');
      return;
    }
    if (req.url === '/_styleguide') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<h1>Styleguide</h1>');
      return;
    }
    if (req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<nav><a href="/about">About</a><a href="/work">Work</a></nav>');
      return;
    }
    res.writeHead(404);
    res.end();
  });
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-p1-'));
  const storePath = path.join(dir, 'review-comments.json');
  let proxySrv = null;
  try {
    await listenLoopback(upstream);
    const uPort = upstream.address().port;
    proxySrv = createReviewServer({ proxy: `http://127.0.0.1:${uPort}`, port: 0, store: storePath, noCapture: true });
    await new Promise((resolve) => proxySrv.on('listening', resolve));
    const pPort = proxySrv.address().port;

    const pagesRes = await fetch(`http://127.0.0.1:${pPort}/__review/pages`);
    assert.equal(pagesRes.status, 200);
    const payload = await pagesRes.json();
    assert.equal(payload.source, 'proxy');
    assert.deepEqual(payload.pages, ['/', '/_styleguide', '/about', '/services', '/work']);

    const badCap = await fetch(`http://127.0.0.1:${pPort}/__review/captures/..secret.png`);
    assert.equal(badCap.status, 400);

    mkdirSync(path.join(dir, 'review-captures'), { recursive: true });
    writeFileSync(path.join(dir, 'review-captures', 'c-1.png'), Buffer.from([137, 80, 78, 71]));
    const goodCap = await fetch(`http://127.0.0.1:${pPort}/__review/captures/c-1.png`);
    assert.equal(goodCap.status, 200);
    assert.equal(goodCap.headers.get('content-type'), 'image/png');
    assert.equal(goodCap.headers.get('x-content-type-options'), 'nosniff');
  } finally {
    proxySrv?.closeAllConnections?.();
    proxySrv?.close();
    upstream.closeAllConnections?.();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('phase 1 shell adds route switcher, Guides toggle, pin context metadata, capture sanitization, and snapshot CLI', () => {
  const html = renderReviewShell({ path: '/', width: 390, dual: true });
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'shell should emit inline script');
  assert.doesNotThrow(() => new Function(scriptMatch[1]), 'inline shell script must parse cleanly');
  assert.match(html, /id="route-pop"/);
  assert.match(html, /id="route-list"/);
  assert.match(html, /id="route-form"/);
  assert.match(html, /data-cmd="guides"/);
  assert.match(html, /type: 'baseline-review:shell-ready', pane:/);

  const clean = sanitizeCommentInput({
    page: '/',
    selector: 'h2.title',
    text: 'Tighten gap',
    pane: 'phone',
    sectionSelector: 'main > section:nth-of-type(2)',
    sectionLabel: 'Services',
    scrollY: 420.6,
    capture: 'review-captures/c-1.png',
  });
  assert.equal(clean.pane, 'phone');
  assert.equal(clean.sectionSelector, 'main > section:nth-of-type(2)');
  assert.equal(clean.sectionLabel, 'Services');
  assert.equal(clean.scrollY, 421);
  assert.equal(clean.capture, 'review-captures/c-1.png');

  assert.equal(sanitizeCapturePath('review-captures/../secret.png'), undefined);
  assert.equal(sanitizeCapturePath('https://evil.example/a.png'), undefined);
  assert.equal(sanitizeCapturePath('review-captures/c-42.png'), 'review-captures/c-42.png');

  const formatted = formatText([{ id: 'c-1', status: 'open', viewport: { width: 390, height: 844 }, ...clean }]);
  assert.match(formatted, /\[phone\] scrollY=421/);
  assert.match(formatted, /section:\s+main > section:nth-of-type\(2\) \(Services\)/);
  assert.match(formatted, /capture:\s+review-captures\/c-1\.png/);

  assert.deepEqual(
    computeCropRect({ viewport: { width: 390, height: 800 }, scrollY: 100, region: { x: 10, y: 200, width: 100, height: 60 }, padding: 20 }),
    { x: 0, y: 80, width: 130, height: 100 },
  );

  const snapArgs = parseArgs(['snapshot', '--id', 'c-3', '--url', 'http://127.0.0.1:4410']);
  assert.equal(snapArgs.command, 'snapshot');
  assert.equal(snapArgs.id, 'c-3');
  assert.throws(() => parseArgs(['snapshot', '--id', 'c-3', '--url', 'https://example.com']), /loopback/);
  assert.equal(parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--no-capture']).noCapture, true);

  const overlaySrc = loadOverlayBundle();
  assert.match(overlaySrc, /function sectionContextFor\(/);
  assert.match(overlaySrc, /_setGuides\(/);
  assert.match(overlaySrc, /guidesOn:/);
  assert.match(overlaySrc, /this\._paneName/);
  assert.match(overlaySrc, /mkScopeBtn\('Block', 'block'\)/);
  assert.match(overlaySrc, /↑ Parent/);
});

test('phase 3 Mood and Token Studio renders outer drawer, live WCAG contrast, macro dials, and mediaAssets on remix', () => {
  const shellHtml = renderReviewShell({ path: '/', width: 390, dual: true });
  const scriptMatch = shellHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.doesNotThrow(() => new Function(scriptMatch[1]));
  assert.match(shellHtml, /id="tab-notes"[^>]*aria-selected="true"/);
  assert.match(shellHtml, /id="tab-harness"/);
  assert.match(shellHtml, /id="pane-harness"/);
  assert.match(shellHtml, /id="tune-toggle"/);
  assert.match(shellHtml, /id="pane-design"/);
  assert.doesNotMatch(shellHtml, /Space Grotesk \+ Inter|Instrument Serif \+ Inter|Syne \+ DM Sans|Fraunces \+ Plus Jakarta Sans/);
  assert.match(shellHtml, /id="mood-display"/);
  assert.match(shellHtml, /id="mood-rhythm"/);
  assert.match(shellHtml, /id="mood-radius"/);
  assert.match(shellHtml, /id="mood-font"/);
  assert.match(shellHtml, /id="mood-contrast"/);
  assert.match(shellHtml, /id="mood-reset"/);
  assert.match(shellHtml, /id="mood-send"/);
  assert.match(shellHtml, /contrastRatio/);

  const clean = sanitizeCommentInput({
    kind: 'remix',
    page: '/',
    selector: '#hero',
    intentTags: ['Bolder'],
    mediaAssets: ['/images/brand/orbital-logo.webp', 'https://example.com/a.png', 'javascript:alert(1)'],
    text: 'Remix hero',
  });
  assert.deepEqual(clean.mediaAssets, ['/images/brand/orbital-logo.webp', 'https://example.com/a.png']);
  assert.match(formatText([{ id: 'c-12', status: 'open', ...clean }]), /media:\s+\/images\/brand\/orbital-logo\.webp \| https:\/\/example\.com\/a\.png/);

  const overlaySrc = loadOverlayBundle();
  assert.match(overlaySrc, /_postMoodBaseline\(/);
  assert.match(overlaySrc, /_applyMood\(/);
  assert.match(overlaySrc, /_resetMood\(/);
  assert.match(overlaySrc, /_collectPageMedia\(/);
});

test('phase 2 review variants sanitize HTML, scope CSS with native @scope + @keyframes prefixing, and reject globals', () => {
  const dirty = '<section onclick="evil()"><script>alert(1)</script><h2>Hi</h2><a href="javascript:alert(2)">Go</a><iframe src="https://x"></iframe></section>';
  const clean = sanitizeVariantHtml(dirty);
  assert.doesNotMatch(clean, /<script|<iframe|onclick|javascript:/i);
  assert.match(clean, /<h2>Hi<\/h2>/);

  const css = `
    @keyframes floatUp { from { transform: translateY(8px); } to { transform: translateY(0); } }
    .card { animation: floatUp 0.4s ease both; color: var(--color-text); }
    .title { animation-name: floatUp; }
  `;
  const scoped = scopeVariantCss(css, 'r-1', 'b');
  assert.match(scoped, /@keyframes br-r-1-b-floatUp/);
  assert.match(scoped, /animation:\s*br-r-1-b-floatUp 0\.4s ease both/);
  assert.match(scoped, /animation-name:\s*br-r-1-b-floatUp/);
  assert.match(scoped, /@scope \(\[data-br-variant="r-1:b"\]\)/);

  assert.throws(() => scopeVariantCss(':root { --x: 1; }', 'r-1', 'a'), /global selector/);
  assert.throws(() => scopeVariantCss('body { background: red; }', 'r-1', 'a'), /global selector/);
  assert.throws(() => scopeVariantCss('html.dark { color: white; }', 'r-1', 'a'), /global selector/);
});

test('phase 2 remix CLI, HTTP endpoints, decision wake-up, and shell switcher bar work end to end', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-p2-'));
  const storePath = path.join(dir, 'review-comments.json');
  const htmlA = '<section><h2>Layout A</h2></section>';
  const cssA = '.card { display: grid; }';
  const htmlB = '<section><h2>Layout B</h2></section>';
  const cssB = '.card { display: flex; }';

  publishVariant({
    storeDir: dir,
    id: 'r-services',
    key: 'a',
    label: 'A · Editorial',
    summary: 'Hairline rows',
    route: '/',
    sectionSelector: '#services',
    sectionLabel: 'Services',
    html: htmlA,
    css: cssA,
  });
  publishVariant({
    storeDir: dir,
    id: 'r-services',
    key: 'b',
    label: 'B · Split',
    summary: 'Sticky intro left',
    route: '/',
    sectionSelector: '#services',
    sectionLabel: 'Services',
    html: htmlB,
    css: cssB,
  });

  const manifests = listVariantManifests(dir);
  assert.equal(manifests.length, 1);
  assert.deepEqual(manifests[0].variants.map((v) => v.key), ['a', 'b']);
  const bundleB = readVariantBundle(dir, 'r-services', 'b');
  assert.match(bundleB.scopedCss, /@scope \(\[data-br-variant="r-services:b"\]\)/);

  const shellHtml = renderReviewShell({ path: '/', width: 390, dual: true });
  const scriptMatch = shellHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.doesNotThrow(() => new Function(scriptMatch[1]));
  assert.match(shellHtml, /id="variant-bar"/);
  assert.match(shellHtml, /id="variant-select"/);
  assert.match(shellHtml, /id="remix-pending"/);
  assert.doesNotMatch(shellHtml, /appearance:\s*none\b/);
  assert.doesNotMatch(shellHtml, /background-image:\s*url\("data:image\/svg\+xml/);
  assert.match(shellHtml, /p && p !== 'blank' && p\.startsWith\('\/'\)/);
  assert.match(shellHtml, /data-cmd="remix"/);
  assert.match(shellHtml, /id="variant-keep"/);
  assert.match(shellHtml, /id="variant-iterate"/);
  assert.match(shellHtml, /id="variant-discard"/);
  assert.doesNotMatch(shellHtml, /window\.location\.assign\(currentPath\(\)\)/);
  assert.match(shellHtml, /\.stage\[data-full="true"\]/);

  const remixComment = sanitizeCommentInput({
    kind: 'remix',
    page: '/',
    selector: '#services',
    sectionSelector: '#services',
    sectionLabel: 'Services',
    intentTags: ['Bolder', 'Asymmetric', 'BogusTag'],
    variantCount: 3,
    text: '',
  });
  assert.equal(remixComment.kind, 'remix');
  assert.deepEqual(remixComment.intentTags, ['Bolder', 'Asymmetric']);
  assert.equal(remixComment.variantCount, 3);
  assert.match(formatText([{ id: 'c-9', status: 'open', ...remixComment }]), /remix:\s+3 variants \[Bolder, Asymmetric\]/);
  assert.match(formatText([{ id: 'c-9', status: 'open', ...remixComment }]), /guide:\s+read AGENTS\.md Art Direction Record.*section-remix\.md/);

  const pubArgs = parseArgs(['variant-publish', '--id', 'r-1', '--key', 'a', '--html', 'a.html', '--css', 'a.css', '--label', 'A']);
  assert.equal(pubArgs.command, 'variant-publish');
  assert.throws(() => parseArgs(['variant-publish', '--id', '../bad', '--key', 'a', '--html', 'a.html']), /--id/);
  assert.throws(() => parseArgs(['variant-publish', '--id', 'r-1', '--key', 'ab', '--html', 'a.html']), /--key/);
  assert.equal(parseArgs(['variant-clean', '--all']).all, true);

  const staticDir = path.join(dir, 'site');
  mkdirSync(staticDir, { recursive: true });
  writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><html><body><section id="services"><h2>Original</h2></section></body></html>');

  const srv = createReviewServer({ dir: staticDir, port: 0, store: storePath, noCapture: true });
  try {
    await new Promise((resolve) => srv.on('listening', resolve));
    const port = srv.address().port;
    const base = `http://127.0.0.1:${port}`;

    const listRes = await fetch(`${base}/__review/variants`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.variants[0].id, 'r-services');

    const badRes = await fetch(`${base}/__review/variants/..bad/a`);
    assert.equal(badRes.status, 400);

    const bRes = await fetch(`${base}/__review/variants/r-services/b`);
    assert.equal(bRes.status, 200);
    const bJson = await bRes.json();
    assert.match(bJson.html, /Layout B/);

    const decRes = await fetch(`${base}/__review/variants/r-services/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base },
      body: JSON.stringify({ action: 'keep', key: 'b', note: 'Love the split' }),
    });
    assert.equal(decRes.status, 200);
    const decJson = await decRes.json();
    assert.equal(decJson.manifest.status, 'accepted');
    assert.equal(decJson.manifest.chosen, 'b');
    assert.ok(decJson.store.lastVariantRequestAt, 'Keep must stamp scoped lastVariantRequestAt');
    assert.ok(decJson.store.comments.at(-1).sentAt, 'Keep decision comment must carry sentAt');
    assert.equal(decJson.store.lastSentAt, null, 'Keep must not advance global lastSentAt or flush unrelated drafts');
    assert.match(decJson.store.comments.at(-1).text, /Keep variant B/);

    assert.equal(recordVariantDecision({ storeDir: dir, id: 'r-services', action: 'discard' }).status, 'dismissed');
    cleanVariants({ storeDir: dir, id: 'r-services' });
    assert.equal(listVariantManifests(dir).length, 0);
  } finally {
    srv.closeAllConnections?.();
    srv.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('phase 4 fast-loop polish: hoisted Remix, Order, State, no-capture URL, and safe apply-token CLI', () => {
  const shellHtml = renderReviewShell({ path: '/', width: 390, dual: true });
  const scriptMatch = shellHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.doesNotThrow(() => new Function(scriptMatch[1]));
  assert.match(shellHtml, /id="remix-composer"/);
  assert.match(shellHtml, /id="pane-layers"/);
  assert.match(shellHtml, /id="order-list"/);
  assert.match(shellHtml, /id="inspect-pop"/);
  assert.match(shellHtml, /id="comment-composer"/);
  assert.match(shellHtml, /id="send-card"/);
  assert.match(shellHtml, /id="tune-element-wrap"/);
  assert.doesNotMatch(shellHtml, /refreshVariants\(/);

  const reorder = sanitizeCommentInput({
    kind: 'reorder',
    page: '/',
    selector: 'main',
    sectionOrder: [
      { selector: '#work', label: 'Work' },
      { selector: '#hero', label: 'Hero' },
    ],
    text: 'Reorder sections',
  });
  assert.equal(reorder.kind, 'reorder');
  assert.deepEqual(reorder.sectionOrder.map((s) => s.selector), ['#work', '#hero']);
  assert.match(formatText([{ id: 'c-10', status: 'open', ...reorder }]), /order:\s+1\. Work -> 2\. Hero/);

  assert.equal(buildNoCaptureUrl('http://127.0.0.1:4410', '/about'), 'http://127.0.0.1:4410/about?__br_nocap=1');
  assert.equal(buildNoCaptureUrl('http://127.0.0.1:4410', '/?dual=1'), 'http://127.0.0.1:4410/?dual=1&__br_nocap=1');

  const tmp = mkdtempSync(path.join(os.tmpdir(), 'br-token-'));
  const cssFile = path.join(tmp, 'tokens.css');
  writeFileSync(cssFile, ':root { --color-action: #b394ff; --color-page: #070612; }\n', 'utf8');
  const dry = applyTokenToCssFile({ filePath: cssFile, varName: '--color-action', value: '#14b8a6', write: false });
  assert.equal(dry.before, '#b394ff');
  assert.equal(dry.after, '#14b8a6');
  assert.equal(dry.wrote, false);
  assert.match(readFileSync(cssFile, 'utf8'), /#b394ff/);

  const wet = applyTokenToCssFile({ filePath: cssFile, varName: '--color-action', value: '#14b8a6', write: true });
  assert.equal(wet.wrote, true);
  assert.match(readFileSync(cssFile, 'utf8'), /--color-action: #14b8a6;/);

  assert.throws(() => applyTokenToCssFile({ filePath: cssFile, varName: '--missing', value: '#fff' }), /not found/);
  assert.throws(() => applyTokenToCssFile({ filePath: cssFile, varName: '--color-action', value: '#fff; color: red' }), /Invalid CSS value/);
  rmSync(tmp, { recursive: true, force: true });
});

test('insert section flow: kind:insert sanitization, formatText, CLI flags, and mode:insert manifest', () => {
  const shellHtml = renderReviewShell({ path: '/', width: 390, dual: true });
  const scriptMatch = shellHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.doesNotThrow(() => new Function(scriptMatch[1]));
  assert.match(shellHtml, /id="add-section-btn"/);
  assert.match(shellHtml, /id="insert-composer"/);
  assert.match(shellHtml, /id="insert-types"/);
  assert.match(shellHtml, /id="insert-submit"/);

  const ins = sanitizeCommentInput({
    kind: 'insert',
    page: '/',
    selector: '#hero',
    variantCount: 2,
    insertSpec: {
      position: 'after',
      anchorSelector: '#hero',
      anchorLabel: 'Hero',
      sectionType: 'Testimonials',
    },
    text: '',
  });
  assert.equal(ins.kind, 'insert');
  assert.equal(ins.insertSpec.position, 'after');
  assert.equal(ins.insertSpec.sectionType, 'Testimonials');
  const txt = formatText([{ id: 'c-11', status: 'open', ...ins }]);
  assert.match(txt, /insert:\s+Testimonials \(2 variants\) after #hero \(Hero\)/);
  assert.match(txt, /--mode insert --position after --section "#hero"/);

  const fallback = sanitizeCommentInput({
    kind: 'insert',
    page: '/',
    insertSpec: { position: 'sideways', anchorSelector: '#work', sectionType: '   ' },
  });
  assert.equal(fallback.insertSpec.position, 'after');
  assert.equal(fallback.insertSpec.sectionType, 'Custom');

  const pub = parseArgs(['variant-publish', '--id', 'ins-1', '--key', 'a', '--html', 'a.html', '--mode', 'insert', '--position', 'before']);
  assert.equal(pub.mode, 'insert');
  assert.equal(pub.position, 'before');
  assert.throws(() => parseArgs(['variant-publish', '--id', 'ins-1', '--key', 'a', '--html', 'a.html', '--mode', 'append']), /--mode/);
  assert.throws(() => parseArgs(['variant-publish', '--id', 'ins-1', '--key', 'a', '--html', 'a.html', '--position', 'inside']), /--position/);

  const tmp = mkdtempSync(path.join(os.tmpdir(), 'br-ins-'));
  const m = publishVariant({
    storeDir: tmp,
    id: 'ins-1',
    key: 'a',
    label: 'A',
    route: '/',
    mode: 'insert',
    insertPosition: 'before',
    sectionSelector: '#contact',
    html: '<section><p>New</p></section>',
    css: 'p { margin: 0; }',
  });
  assert.equal(m.mode, 'insert');
  assert.equal(m.insertPosition, 'before');
  rmSync(tmp, { recursive: true, force: true });
});

test('MVP polish fixes: unsent calculation, Dual tool broadcast, leaf copy guard, rich note cards, and ResizeObserver fit', () => {
  const shellHtml = renderReviewShell({ path: '/', width: 390, dual: true });
  const scriptMatch = shellHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.doesNotThrow(() => new Function(scriptMatch[1]));
  assert.match(shellHtml, /lastSentMs/);
  assert.match(shellHtml, /moodSending/);
  assert.match(shellHtml, /fitRo = new ResizeObserver/);
  assert.match(shellHtml, /isCanvasTool/);
  assert.match(shellHtml, /Deselect<\/button>/);
  assert.match(shellHtml, /Jump/);
  assert.match(shellHtml, /Dismiss/);
  assert.match(shellHtml, /id="mode-hint"/);

  const overlaySrc = loadOverlayBundle();
  assert.match(overlaySrc, /CONTAINER_TAGS = new Set/);
  assert.match(overlaySrc, /BLOCK_CHILD_SEL/);
  assert.match(overlaySrc, /action === 'pause-motion' \? .* :|act === 'pause-motion'\).*typeof data\.enabled/);
  assert.match(overlaySrc, /this\._scrollToY\(top, \{ immediate: false \}\)/);
});

test('whole-site overview: --routes flag, /__review/overview, status probing, card filtering, and shared site notes', async () => {
  const parsed = parseArgs(['serve', '--proxy', 'http://127.0.0.1:4321', '--routes', '/,/about,contact,//evil.example/x,https://bad.example/y']);
  assert.deepEqual(parsed.routes, ['/', '/about', '/contact']);
  assert.deepEqual(normalizeRoutesList(['/index.html', '/work/', '/work/']), ['/', '/work/']);
  assert.equal(routeToUrlPath('index.html', 'dir'), '/');
  assert.equal(routeToUrlPath('about.html', 'dir'), '/about.html');
  assert.equal(routeToUrlPath('/pricing/', 'proxy'), '/pricing/');

  const sampleCards = [
    { path: '/', status: 200, openNotes: 0, errorCount: 0, warnCount: 0 },
    { path: '/about', status: 200, openNotes: 2, errorCount: 0, warnCount: 0 },
    { path: '/broken', status: 404, openNotes: 0, errorCount: 0, warnCount: 0 },
    { path: '/warn', status: 200, openNotes: 1, errorCount: 0, warnCount: 1 },
  ];
  assert.equal(filterOverviewCards(sampleCards, 'all').length, 4);
  assert.deepEqual(filterOverviewCards(sampleCards, 'notes').map((c) => c.path), ['/about', '/warn']);
  assert.deepEqual(filterOverviewCards(sampleCards, 'issues').map((c) => c.path), ['/broken', '/warn']);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'br-overview-'));
  const storePath = path.join(dir, 'review-comments.json');
  const upstream = createServer((req, res) => {
    if (req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>Home · Demo</title></head><body><h1>Home</h1><a href="/about">About</a></body></html>');
      return;
    }
    if (req.url === '/about') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>About · Demo</title></head><body><h1>About</h1></body></html>');
      return;
    }
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<html><body>Not found</body></html>');
  });
  await listenLoopback(upstream);
  const upstreamOrigin = `http://127.0.0.1:${upstream.address().port}`;
  const server = createReviewServer({ proxy: upstreamOrigin, routes: ['/', '/about', '/missing'], port: 0, store: storePath, noCapture: true });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;

    const pagesBody = await (await fetch(`${base}/__review/pages`)).json();
    assert.equal(pagesBody.source, 'flag');
    assert.deepEqual(pagesBody.pages, ['/', '/about', '/missing']);

    // Save one route note on /about and one shared cross-site note.
    const routeNoteRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: '/about', selector: 'h1', text: 'Tighten heading measure' }),
    });
    assert.equal(routeNoteRes.status, 201);

    const siteNoteRes = await fetch(`${base}/__review/comments`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'site', text: 'Shared header button feels cramped across pages' }),
    });
    assert.equal(siteNoteRes.status, 201);
    const siteSaved = await siteNoteRes.json();
    assert.equal(siteSaved.comment.kind, 'site');
    assert.equal(siteSaved.comment.scope, 'shared');
    assert.equal(siteSaved.comment.page, '*');
    assert.equal(siteSaved.comment.selector, 'site');

    const overview = await (await fetch(`${base}/__review/overview`)).json();
    assert.equal(overview.source, 'flag');
    assert.equal(overview.totalRoutes, 3);
    assert.equal(overview.truncated, false);
    assert.equal(overview.sharedNotes, 1);
    const byPath = new Map(overview.routes.map((r) => [r.path, r]));
    assert.equal(byPath.get('/').status, 200);
    assert.equal(byPath.get('/').title, 'Home · Demo');
    assert.equal(byPath.get('/').openNotes, 0);
    assert.equal(byPath.get('/about').status, 200);
    assert.equal(byPath.get('/about').openNotes, 1);
    assert.equal(byPath.get('/missing').status, 404);

    // Thumbnail endpoint honors --no-capture and blocks forged Host.
    const thumbDisabled = await fetch(`${base}/__review/thumb?path=%2F&w=1440&stress=long-copy`);
    assert.equal(thumbDisabled.status, 503);

    const badHost = await new Promise((resolve, reject) => {
      const req = httpRequest(`${base}/__review/overview`, { method: 'GET', headers: { Host: `evil.example:${server.address().port}` } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(badHost, 403);
  } finally {
    server.closeAllConnections?.();
    upstream.closeAllConnections?.();
    server.close();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CMS stress-test metadata, no-capture stress URLs, shell controls, and overlay guards', () => {
  assert.equal(normalizeStressPreset('LONG-COPY'), 'long-copy');
  assert.equal(normalizeStressPreset('bogus'), 'real');
  assert.equal(buildNoCaptureUrl('http://127.0.0.1:4410', '/about', { stressPreset: 'real' }), 'http://127.0.0.1:4410/about?__br_nocap=1');
  assert.equal(buildNoCaptureUrl('http://127.0.0.1:4410', '/about', { stressPreset: 'long-copy' }), 'http://127.0.0.1:4410/about?__br_nocap=1&__br_stress=long-copy');
  assert.notEqual(thumbKeyFor('/', 1440, 'real'), thumbKeyFor('/', 1440, 'long-copy'));
  assert.notEqual(thumbKeyFor('/', 1440, 'real'), thumbKeyFor('/', 390, 'real'));

  const stressed = sanitizeCommentInput({
    page: '/services',
    selector: '.card > h3',
    stressPreset: 'long-copy',
    text: 'Card title overflows on 390px',
  });
  assert.equal(stressed.stressPreset, 'long-copy');

  const realCleaned = sanitizeCommentInput({ page: '/', selector: 'h1', stressPreset: 'real', text: 'Real note' });
  assert.equal(realCleaned.stressPreset, undefined);
  const badCleaned = sanitizeCommentInput({ page: '/', selector: 'h1', stressPreset: 'unknown', text: 'Bad preset' });
  assert.equal(badCleaned.stressPreset, undefined);

  const formatted = formatText([{ id: 'c-12', status: 'open', ...stressed }]);
  assert.match(formatted, /stress:\s+long-copy/);

  const siteFormatted = formatText([{ id: 'c-13', status: 'open', kind: 'site', scope: 'shared', page: '*', selector: 'site', text: 'Header spacing' }]);
  assert.match(siteFormatted, /\[shared\]/);

  const shellHtml = renderReviewShell({ path: '/', width: 390, dual: true, view: 'site', density: 'both', stress: 'long-copy' });
  const scriptMatch = shellHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.doesNotThrow(() => new Function(scriptMatch[1]));
  assert.match(shellHtml, /id="view-page-btn"/);
  assert.match(shellHtml, /id="view-site-btn"/);
  assert.match(shellHtml, /id="site-density-seg"/);
  assert.match(shellHtml, /data-density="both" aria-pressed="true"/);
  assert.match(shellHtml, /data-stress="long-copy" aria-pressed="true"/);
  assert.match(shellHtml, /data-stress-locked="true"/);
  assert.match(shellHtml, /id="site-note-btn"/);
  assert.match(shellHtml, /id="site-mode-seg"/);
  assert.match(shellHtml, /id="site-mode-live"/);
  assert.match(shellHtml, /id="site-mode-thumbs"/);
  assert.match(shellHtml, /data-site-filter="notes"/);
  assert.match(shellHtml, /data-site-filter="issues"/);
  // PR #333 audit fixes: note card truncation, shimmer, mood baseline guard, Jump hidden on shared notes, dual fit guard.
  assert.match(shellHtml, /\.note-list\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(shellHtml, /\.note-card\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/);
  assert.match(shellHtml, /\.note-status\s*\{[^}]*flex:\s*0 0 auto;/);
  assert.match(shellHtml, /overflow-wrap:\s*anywhere;/);
  assert.match(shellHtml, /data-loading="true"/);
  assert.match(shellHtml, /br-shimmer/);
  assert.match(shellHtml, /moodInitialBaseline/);
  assert.match(shellHtml, /moodBaselineFrozen/);
  assert.match(shellHtml, /!isSharedNote && c\.selector/);
  assert.match(shellHtml, /stage\.clientWidth < 100/);

  const overlaySrc = loadOverlayBundle();
  assert.doesNotThrow(() => new Function(overlaySrc));
  assert.match(overlaySrc, /const STRESS_COPY = \{/);
  assert.match(overlaySrc, /fr: \{/);
  assert.doesNotMatch(overlaySrc, /lorem ipsum/i);
  assert.match(overlaySrc, /__br_stress/);
  assert.match(overlaySrc, /Switch Stress back to Real before editing copy/);
  assert.match(overlaySrc, /restoreStressSnapshot/);
  assert.match(overlaySrc, /data-br-stress-nomedia/);
  assert.match(overlaySrc, /data-br-stress-clone/);
  assert.match(overlaySrc, /data-br-stress-empty/);
  // PR #333 audit fixes in overlay: word-boundary ellipsis, brand skip, CTA cluster skip, large SVG plate handling, CLS reset.
  assert.match(overlaySrc, /function truncateWordBoundary/);
  assert.match(overlaySrc, /allActionLinks/);
  assert.match(overlaySrc, /isSvgAsset && Math\.max\(estW, estH\) < 120/);
  assert.match(overlaySrc, /_clsIgnoreUntil/);
  assert.match(overlaySrc, /takeRecords\?\.\(\)/);
  assert.match(overlaySrc, /this\._clsValue = 0/);
  assert.match(overlaySrc, /Keep site brand wordmark links intact/);
  // PR #335 UX audit fixes: mutual exclusion, copy preview sync, command palette, pre-Send manifest, Dual math, Layers clipping.
  assert.match(shellHtml, /grid-template-columns:\s*minmax\(0,\s*1fr\) 390px;/);
  assert.match(shellHtml, /stage\.clientWidth - 28 - 16 - 390/);
  assert.match(shellHtml, /\.order-list\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(shellHtml, /\.order-item\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/);
  assert.match(shellHtml, /id="exit-stress-btn"/);
  assert.match(shellHtml, /id="send-manifest"/);
  assert.match(shellHtml, /id="cmd-backdrop"/);
  assert.match(shellHtml, /id="shortcut-btn"/);
  assert.match(shellHtml, /id="site-shared-banner"/);
  assert.match(shellHtml, /Scope: Site-wide tokens/);
  assert.match(shellHtml, /Advanced tokens/);
  assert.match(shellHtml, /function truncatePreview|const truncatePreview/);
  assert.match(shellHtml, /collectPendingDesignChanges/);
  assert.match(shellHtml, /baseline-review:copy-applied/);
  assert.match(shellHtml, /baseline-review:shortcut/);
  assert.match(overlaySrc, /filter\(\(t\) => t\.property !== '--radius-card'\)/);
  assert.match(overlaySrc, /act === 'apply-copy-preview'/);
  assert.match(overlaySrc, /this\.state\.pickMode && this\._remixMode/);
  assert.match(overlaySrc, /this\.state\.copyMode && this\._remixMode/);
  assert.match(overlaySrc, /this\._shellHosted \|\| !\(this\.state\.pickMode/);
  // In-place Remix A/B/C staging strip.
  assert.match(shellHtml, /id="remix-strip-layer"/);
  assert.match(shellHtml, /renderStagingStrips/);
  assert.match(shellHtml, /set-variant-targets/);
  assert.match(shellHtml, /baseline-review:variant-rects/);
  assert.match(overlaySrc, /_postVariantRects/);
  assert.match(overlaySrc, /act === 'set-variant-targets'/);
  // Round 3 audit fixes: execute emitted truncatePreview to guarantee \s survives template literals!
  const tpMatch = shellHtml.match(/const truncatePreview = \(raw, maxLen = 120\) => \{([\s\S]*?)\n\s*\};/);
  assert.ok(tpMatch, 'truncatePreview should exist in emitted shell script');
  const truncatePreviewFn = new Function('raw', 'maxLen = 120', tpMatch[1]);
  assert.equal(truncatePreviewFn('Workshop & Press Notes'), 'Workshop & Press Notes');
  assert.equal(truncatePreviewFn('  Workshop   & Press  Notes  '), 'Workshop & Press Notes');
  assert.match(shellHtml, /1 \? ' applies' : 's apply'/);
  assert.match(shellHtml, /const totalUnsent = unsent \+ designPending\.length/);
  assert.match(shellHtml, /stickyHeaderBottom/);
  assert.match(shellHtml, /max-width: 1180px/);
  assert.match(shellHtml, /availStripW = Math\.max\(120, visRight - visLeft - 4\)/);
  assert.match(overlaySrc, /if \(!entry\.nodes \|\| !entry\.nodes\.length\) continue;/);
  assert.match(overlaySrc, /isContainer = target && \/\^\(SECTION\|MAIN/);
  assert.match(overlaySrc, /stickyHeaderBottom/);
  // Remix quality & responsiveness checks.
  assert.equal(checkVariantResponsiveness('.grid { display: grid; grid-template-columns: repeat(3, 1fr); }').length, 1);
  assert.equal(checkVariantResponsiveness('.grid { display: grid; grid-template-columns: 1fr 1fr 1fr; }').length, 1);
  assert.equal(checkVariantResponsiveness('.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }').length, 0);
  assert.equal(checkVariantResponsiveness('.grid { display: grid; grid-template-columns: repeat(3, 1fr); } @media (max-width: 640px) { .grid { grid-template-columns: 1fr; } }').length, 0);
  assert.ok(checkVariantQuality('.row { display: flex; gap: 1rem; }', '<section><article>1</article><article>2</article></section>').some((w) => /Unwrapped flex/.test(w)));
  assert.ok(checkVariantQuality('.box { min-width: 600px; }').some((w) => /min-width: 600px/.test(w)));
  assert.ok(checkVariantQuality('.pulse { animation: fade 1s ease; } @keyframes fade { from { opacity: 0; } to { opacity: 1; } }').some((w) => /prefers-reduced-motion/.test(w)));
  assert.ok(checkVariantQuality('.box { background: #141418; color: #fff; }').some((w) => /var\(--color-\*\)/.test(w)));
  assert.ok(checkVariantQuality('.box { background: oklch(24% 0.01 300); color: rgb(255, 255, 255); }').some((w) => /var\(--color-\*\)/.test(w)));
  assert.ok(checkVariantQuality('.box { background: var(--color-surface); }', '<section class="hero"><h1>Hi</h1></section>').some((w) => /\.hero/.test(w)));
  assert.deepEqual(checkVariantQuality('.box { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); background: var(--color-surface); }', '<section class="rmx-plates"><article>One</article></section>'), []);
  const replyNoteArgs = parseArgs(['reply', 'c-1', '--note', 'Variants published']);
  assert.equal(replyNoteArgs.id, 'c-1');
  assert.equal(replyNoteArgs.text, 'Variants published');
  const verifyArgs = parseArgs(['variant-publish', '--id', 'r-test', '--key', 'a', '--html', 'a.html', '--verify', '--strict', '--url', 'http://127.0.0.1:4321/']);
  assert.equal(verifyArgs.verify, true);
  assert.equal(verifyArgs.strict, true);
  assert.throws(() => parseArgs(['variant-publish', '--id', 'r-test', '--key', 'a', '--html', 'a.html', '--url', 'https://evil.example/']), /loopback/);
  // Round 4 Studio Shell v3 regression checks (Phase B stacked evaluation).
  assert.match(shellHtml, /action: 'clear-tuner-changes'/);
  assert.match(overlaySrc, /act === 'clear-tuner-changes'/);
  assert.match(shellHtml, /lastVariantRects\.clear\(\);/);
  assert.match(shellHtml, /stage\.scrollLeft = 0;/);
  assert.match(shellHtml, /minmax\(min\(100%, 480px\), 1fr\)/);
  assert.match(shellHtml, /data\.route && data\.route\.startsWith\('\/'\) && data\.route !== lastPath/);
  assert.match(overlaySrc, /this\._postSections\(\);\s*window\.requestAnimationFrame\(\(\) => this\._runDiagnostics\(true\)\);/);
  assert.match(overlaySrc, /if \(this\._activeCopyEdit && event\.key !== 'Escape'\)/);
  assert.match(overlaySrc, /el\.addEventListener\('keydown', onKeyDown, true\)/);
  assert.match(overlaySrc, /suppressClsForSwap/);
  assert.match(overlaySrc, /img\.decoding = 'sync'/);
  // Phase A + B review-loop polish regression checks (BRL-01..08, BRL-10).
  assert.match(shellHtml, /body\[data-dragging-range="true"\] iframe \{\s*pointer-events: none;/);
  assert.match(shellHtml, /const remixSurfaceActive = activeTab === 'remix'/);
  assert.doesNotMatch(shellHtml, /@media \(max-width: 1120px\) \{ \.mode-badge \{ display: none; \} \}/);
  assert.match(shellHtml, /id="mood-display" aria-label="Display scale" aria-valuetext="1\.00×"/);
  assert.match(shellHtml, /inp\.setAttribute\('aria-valuetext', nextText\)/);
  assert.match(shellHtml, /baseline-review:copy-editing/);
  assert.match(shellHtml, /const frameMatchesPath = \(f, target\) =>/);
  assert.match(overlaySrc, /_positionHoverTip\(r\)/);
  assert.match(overlaySrc, /type: 'baseline-review:copy-editing'/);
});

test('applyApprovedLearning strips [guess] markers and import-findings reads UTF-8/UTF-16LE BOM JSON', async () => {
  const { applyApprovedLearning } = await import('../scripts/lib/review-learnings.mjs');
  const { execFileSync } = await import('node:child_process');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-polish-'));
  try {
    writeFileSync(path.join(dir, 'PRODUCT.md'), '# Brief\n## Assumptions\n- [guess] Keep nav to 4 links\n');
    writeFileSync(path.join(dir, 'AGENTS.md'), [
      '## Art Direction Record',
      '- **Aesthetic Lane:** Editorial Paper',
      '- **Narrative Metaphor:** Press proof sheet',
      '- **Typography Pairing:** Display: Instrument Serif, Body: DM Sans',
      '- **Token Physics:**',
      '  - Canvas: Warm paper',
      '  - Action/Accent: Vermilion',
      '  - Borders: 1px hairline',
      '  - Spatial Density: Standard',
      '- **Site Anti-Patterns:** No split hero; No generic cards',
    ].join('\n'));
    const res = applyApprovedLearning({
      learning: {
        id: 'l-1',
        status: 'approved',
        scope: 'section',
        rule: 'Keep nav to 4 links [guess]',
        why: 'Inferred [guess] recorded in PRODUCT.md; needs owner confirmation to become an active rule or be deleted.',
        sourceGuess: 'Keep nav to 4 links',
      },
      projectRoot: dir,
      date: '2026-12-26',
    });
    assert.equal(res.applied, true);
    const agentsAfter = readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    assert.match(agentsAfter, /Keep nav to 4 links/);
    assert.doesNotMatch(agentsAfter, /\[guess\]/i);
    const productAfter = readFileSync(path.join(dir, 'PRODUCT.md'), 'utf8');
    assert.doesNotMatch(productAfter, /\[guess\]/i);

    // UTF-16LE BOM (PowerShell `>` default) and UTF-8 BOM import-findings parsing.
    const storePath = path.join(dir, 'audit', 'review-comments.json');
    mkdirSync(path.dirname(storePath), { recursive: true });
    const payload = JSON.stringify({ findings: [{ severity: 'warn', rule: 'hero-fold-cut', route: '/', message: 'Check fold' }] });
    const utf16Path = path.join(dir, 'findings-utf16.json');
    writeFileSync(utf16Path, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(payload, 'utf16le')]));
    const out16 = execFileSync(process.execPath, [
      path.resolve('scripts/design-review.mjs'),
      'import-findings',
      '--file', utf16Path,
      '--store', storePath,
      '--source', 'audit:composition',
    ], { encoding: 'utf8' });
    assert.match(out16, /Imported 1 finding\(s\) from audit:composition/);

    const utf8BomPath = path.join(dir, 'findings-utf8bom.json');
    writeFileSync(utf8BomPath, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(payload, 'utf8')]));
    const out8 = execFileSync(process.execPath, [
      path.resolve('scripts/design-review.mjs'),
      'import-findings',
      '--file', utf8BomPath,
      '--store', storePath,
      '--source', 'audit:ui',
    ], { encoding: 'utf8' });
    assert.match(out8, /Imported 1 finding\(s\) from audit:ui/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

async function sendRawHttp(port, rawRequest) {
  return new Promise((resolve, reject) => {
    const socket = netConnect(port, '127.0.0.1', () => socket.write(rawRequest));
    let data = '';
    socket.setTimeout(2000, () => { socket.destroy(); reject(Error('Raw HTTP timeout')); });
    socket.on('data', (chunk) => { data += chunk.toString('utf8'); });
    socket.on('end', () => resolve(data));
    socket.on('error', reject);
  });
}

test('design-review hardens headers, sec-fetch-site, decodeURIComponent, Host on static/proxy, and malformed HTTP', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-hardening-'));
  const storePath = path.join(dir, 'review-comments.json');
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><h1>Hardened</h1></body></html>');
  const upstream = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><body><h1>Upstream</h1></body></html>');
  });
  await listenLoopback(upstream);
  const staticServer = createReviewServer({ dir, port: 0, store: storePath });
  const proxyServer = createReviewServer({ proxy: `http://127.0.0.1:${upstream.address().port}`, port: 0, store: storePath });
  try {
    await Promise.all([
      staticServer.listening ? Promise.resolve() : new Promise((resolve) => staticServer.once('listening', resolve)),
      proxyServer.listening ? Promise.resolve() : new Promise((resolve) => proxyServer.once('listening', resolve)),
    ]);
    const staticPort = staticServer.address().port;
    const proxyPort = proxyServer.address().port;
    const staticBase = `http://127.0.0.1:${staticPort}`;

    // Security headers on /__review/shell, /__review/overlay.js, and JSON endpoints.
    const shellRes = await fetch(`${staticBase}/__review/shell`);
    assert.equal(shellRes.status, 200);
    assert.equal(shellRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(shellRes.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(shellRes.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.match(shellRes.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);

    const overlayRes = await fetch(`${staticBase}/__review/overlay.js`);
    assert.equal(overlayRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(overlayRes.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(overlayRes.headers.get('cross-origin-resource-policy'), 'same-origin');

    const commentsRes = await fetch(`${staticBase}/__review/comments`);
    assert.equal(commentsRes.status, 200);
    assert.equal(commentsRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(commentsRes.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(commentsRes.headers.get('cross-origin-resource-policy'), 'same-origin');

    const staticHtmlRes = await fetch(`${staticBase}/`);
    assert.equal(staticHtmlRes.headers.get('x-content-type-options'), 'nosniff');

    // sec-fetch-site rejects cross-site across review, static, and proxy routes; allows same-origin / same-site / none / absent.
    const crossSite = await fetch(`${staticBase}/__review/comments`, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
    assert.equal(crossSite.status, 403);
    assert.equal((await fetch(`${staticBase}/`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    assert.equal((await fetch(`http://127.0.0.1:${proxyPort}/`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    for (const allowed of ['same-origin', 'same-site', 'none']) {
      const ok = await fetch(`${staticBase}/__review/comments`, { headers: { 'Sec-Fetch-Site': allowed } });
      assert.equal(ok.status, 200, `sec-fetch-site ${allowed} should be allowed`);
    }

    // WebSocket upgrade rejects forged Origin (CSWSH guard).
    const badWsOrigin = await sendRawHttp(
      proxyPort,
      `GET / HTTP/1.1\r\nHost: 127.0.0.1:${proxyPort}\r\nOrigin: https://evil.example\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`,
    );
    assert.match(badWsOrigin, /^HTTP\/1\.1 403 /);

    // Host check enforced on static and proxy paths, not only /__review/*.
    const staticBadHost = await sendRawHttp(staticPort, `GET / HTTP/1.1\r\nHost: evil.example:${staticPort}\r\nConnection: close\r\n\r\n`);
    assert.match(staticBadHost, /^HTTP\/1\.1 403 /);
    const proxyBadHost = await sendRawHttp(proxyPort, `GET / HTTP/1.1\r\nHost: evil.example:${proxyPort}\r\nConnection: close\r\n\r\n`);
    assert.match(proxyBadHost, /^HTTP\/1\.1 403 /);

    // Malformed percent-encoding in handleApi returns 400 instead of 500.
    const badVar = await fetch(`${staticBase}/__review/variants/%E0%A4%A/a`);
    assert.equal(badVar.status, 400);
    const badDecision = await fetch(`${staticBase}/__review/variants/%E0%A4%A/decision`, {
      method: 'POST',
      headers: { Origin: staticBase, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'discard' }),
    });
    assert.equal(badDecision.status, 400);
    const badComment = await fetch(`${staticBase}/__review/comments/%E0%A4%A`, {
      method: 'DELETE',
      headers: { Origin: staticBase, 'Content-Type': 'application/json' },
    });
    assert.equal(badComment.status, 400);

    // Raw malformed HTTP payloads must not crash the server or proxy to external origins.
    const payloads = [
      `GET // HTTP/1.1\r\nHost: 127.0.0.1:${staticPort}\r\nConnection: close\r\n\r\n`,
      `GET ///x HTTP/1.1\r\nHost: 127.0.0.1:${staticPort}\r\nConnection: close\r\n\r\n`,
      `GET /\\evil.example/x HTTP/1.1\r\nHost: 127.0.0.1:${staticPort}\r\nConnection: close\r\n\r\n`,
      `GET http://evil.example/x HTTP/1.1\r\nHost: 127.0.0.1:${staticPort}\r\nConnection: close\r\n\r\n`,
      `GET http://[::1 HTTP/1.1\r\nHost: 127.0.0.1:${staticPort}\r\nConnection: close\r\n\r\n`,
      `GET /%zz HTTP/1.1\r\nHost: 127.0.0.1:${staticPort}\r\nConnection: close\r\n\r\n`,
      `OPTIONS * HTTP/1.1\r\nHost: 127.0.0.1:${staticPort}\r\nConnection: close\r\n\r\n`,
      `CONNECT example.com:443 HTTP/1.1\r\nHost: 127.0.0.1:${staticPort}\r\nConnection: close\r\n\r\n`,
    ];
    for (const raw of payloads) {
      const resp = await sendRawHttp(staticPort, raw);
      assert.match(resp, /^HTTP\/1\.1 (?:400|404|405) /, `unexpected response for ${JSON.stringify(raw)}: ${resp.slice(0, 60)}`);
    }
    const proxyProtoRel = await sendRawHttp(proxyPort, `GET //evil.example/x HTTP/1.1\r\nHost: 127.0.0.1:${proxyPort}\r\nConnection: close\r\n\r\n`);
    assert.match(proxyProtoRel, /^HTTP\/1\.1 400 /);

    // Server remains healthy after malformed traffic.
    assert.equal((await fetch(`${staticBase}/`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${proxyPort}/`)).status, 200);
  } finally {
    staticServer.closeAllConnections?.();
    proxyServer.closeAllConnections?.();
    upstream.closeAllConnections?.();
    staticServer.close();
    proxyServer.close();
    upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('review shell splitters and overlay expose keyboard, IME, cancel and scroll-coord contracts', () => {
  const shellHtml = renderReviewShell({ path: '/', width: 768, compareUrl: 'http://127.0.0.1:4321' });
  const shellCss = readFileSync(new URL('../scripts/lib/review-shell.css', import.meta.url), 'utf8');
  const shellClient = readFileSync(new URL('../scripts/lib/review-shell-client.js', import.meta.url), 'utf8');
  const overlayJs = readFileSync(new URL('../scripts/lib/review-overlay.js', import.meta.url), 'utf8');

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
    waiter.stdout.on('data', (chunk) => { waiterOut += chunk; });
    waiter.on('exit', () => { waiterExited = true; });

    await new Promise((resolve) => setTimeout(resolve, 350));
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
    textWaiter.stdout.on('data', (chunk) => { textOut += chunk; });
    await new Promise((resolve) => setTimeout(resolve, 350));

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
    transientWaiter.on('exit', () => { transientWaitExited = true; });
    await new Promise((resolve) => setTimeout(resolve, 250));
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
    transientWaiter.kill();
  } finally {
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
      assert.match(doc, /review-shell-client\.js/);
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

// Opt-in real Chromium interaction check for review shell splitters and overlay drag/IME behavior.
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
      await new Promise((r) => setTimeout(r, 1200));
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
  const overlayJs = readFileSync(path.resolve('scripts/lib/review-overlay.js'), 'utf8');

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
  const overlaySrc = readFileSync(new URL('../scripts/lib/review-overlay.js', import.meta.url), 'utf8');
  const shellJs = readFileSync(new URL('../scripts/lib/review-shell-client.js', import.meta.url), 'utf8');
  const shellCss = readFileSync(new URL('../scripts/lib/review-shell.css', import.meta.url), 'utf8');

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
    try { waitProc?.kill(); } catch {}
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

// Run locally with BASELINE_UI_BROWSER_TESTS=1.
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
      await page.waitForTimeout(250);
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
      await page.waitForTimeout(120);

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
      await page.waitForFunction(() => /Confirmed assumptions \(1\)/.test(document.getElementById('harness-brief-card')?.textContent || ''));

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
      await page.waitForTimeout(80);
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
      await page.waitForTimeout(220);
      await page.click('#dual-btn');
      await page.waitForTimeout(250);
      const afterToggle1024 = await readDualMetrics();
      assert.equal(afterToggle1024.deskScale, at1024.deskScale, 'Dual -> 1440 -> Dual must restore identical Desktop scale');
      assert.ok(afterToggle1024.deskScale >= 28);

      await page.setViewportSize({ width: 960, height: 860 });
      await page.waitForTimeout(180);
      const at960 = await readDualMetrics();
      assert.ok(at960.deskScale >= 28, `Desktop scale at 960px must avoid 17% trap (>= 28%), got ${at960.deskScale}%`);

      await page.setViewportSize({ width: 820, height: 860 });
      await page.waitForTimeout(180);
      const at820 = await readDualMetrics();
      assert.equal(at820.layout, 'stacked', 'Ultra-narrow Dual stage should stack cleanly');
      assert.ok(at820.deskScale >= 30, `Stacked Desktop scale at 820px should stay readable (>= 30%), got ${at820.deskScale}%`);

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(200);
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
      // Wait past the 1.4s button flash to prove persistent post-send status remains visible!
      await page.waitForTimeout(1600);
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
      await page.waitForFunction(() => Boolean(
        document.getElementById('round-frame-before')?.contentDocument?.getElementById('hero-h1')
        && document.getElementById('round-frame-after')?.contentDocument?.getElementById('hero-h1')
      ));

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
      await page.waitForFunction(() => Boolean(
        document.getElementById('round-frame-before')?.contentDocument?.getElementById('hero')
        && document.getElementById('round-frame-after')?.contentDocument?.getElementById('hero')
      ));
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
        return Boolean(m && Number(m[1]) >= 70 && Number(m[2]) >= 60);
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
      await page.waitForTimeout(200);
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
      await page.waitForTimeout(100);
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
      await page.waitForTimeout(260);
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
      await page.waitForTimeout(160);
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
      await page.waitForTimeout(100);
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
      await page.waitForTimeout(100);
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
        await page.waitForTimeout(180);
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
      await page.waitForTimeout(120);

      // 2. Focal presets reliably update inline object-position in BOTH 1440px and 390px panes on deeply-nested 2nd card photo,
      //    Save focal note clears stray text selection, and Keep B / DOM replacement removes .focal-overlay & closes #focal-card!
      await page.click('#inspect-btn');
      await page.click('#inspect-focal-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
      await page.evaluate(() => {
        const imgs = document.getElementById('dual-frame-desktop').contentDocument.querySelectorAll('#cards img');
        imgs[1]?.scrollIntoView({ block: 'center' });
      });
      await page.waitForTimeout(100);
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
      await page.waitForTimeout(80);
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
        await page.waitForTimeout(120);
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
      await page.waitForTimeout(120);

      // 4. Round Wipe Curtain: unobstructed footer badges below iframes (zero hero copy overlap with diff tray open)
      //    AND #round-frame-after (Current) reflects live page state (mounted Keep B variant + post-variant copy & focal edits + live Tune dark --color-page + fresh disk edit)!
      await page.click('#tune-toggle');
      await page.waitForSelector('#mood-colors input[aria-label="--color-page"]');
      await page.evaluate(() => {
        const inp = document.querySelector('#mood-colors input[aria-label="--color-page"]');
        inp.value = '#18181b';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForTimeout(120);
      await page.click('#tune-close');

      // Also pick focal on #kept-b-photo inside Variant B and add an open copy edit on #kept-b-heading inside Variant B
      await page.click('#inspect-btn');
      await page.click('#inspect-focal-btn');
      await page.waitForFunction(() => document.getElementById('dual-frame-desktop')?.contentDocument?.querySelector('baseline-review-overlay')?._focalPickMode === true);
      await page.evaluate(() => {
        document.getElementById('dual-frame-desktop').contentDocument.getElementById('kept-b-photo')?.scrollIntoView({ block: 'center' });
      });
      await page.waitForTimeout(80);
      const keptBPhotoBox = await page.frameLocator('#dual-frame-desktop').locator('#kept-b-photo').boundingBox();
      await page.mouse.click(keptBPhotoBox.x + keptBPhotoBox.width / 2, keptBPhotoBox.y + keptBPhotoBox.height / 2);
      await page.waitForSelector('#focal-card:not([hidden])');
      await page.click('#focal-presets button[data-focal-preset="25,50"]');
      await page.waitForTimeout(100);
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
      await page.waitForTimeout(150);
      const popNarrow = await page.evaluate(() => {
        const pop = document.getElementById('diag-pop');
        const r = pop?.getBoundingClientRect();
        const btns = Array.from(pop?.querySelectorAll('[data-diag-act]') || []);
        const clippedBtn = btns.some((b) => b.getBoundingClientRect().right > r.right + 1);
        return { ok: Boolean(r && r.left >= 0 && r.right <= window.innerWidth && !clippedBtn) };
      });
      assert.equal(popNarrow.ok, true, '#diag-pop must stay inside 1024px viewport without clipping Jump/Pin buttons');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(150);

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
      // Wait past the post-mount settle diagnostics check so any delayed false positives would have fired
      await page.waitForTimeout(600);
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
      try { waitProc?.kill(); } catch {}
      await browser?.close();
      server.closeAllConnections?.();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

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
      assert.equal(frState.refine, 'Demander des ajustements');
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
      await page.waitForTimeout(100);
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
        return Boolean(ov?.shadowRoot?.querySelector('.pin[data-id="c-2"]'));
      }, undefined, { timeout: 5000 });
      await page.evaluate(() => {
        const ov = document.getElementById('review-frame')?.contentDocument?.querySelector('baseline-review-overlay');
        ov?.shadowRoot?.querySelector('.pin[data-id="c-2"]')?.click();
      });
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
        await page.waitForTimeout(100);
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
