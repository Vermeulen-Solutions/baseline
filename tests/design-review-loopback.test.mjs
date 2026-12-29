import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { connect as netConnect } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { availableLoopbackPort, listenLoopback } from '../scripts/loopback-port.mjs';
import {
  createReviewServer,
  formatUpstreamProbeMessage,
  isLoopbackProxyUrl,
  loopbackProxyCandidates,
  probeLoopbackProxy,
  renderReviewShell,
} from '../scripts/design-review.mjs';
import { SCRIPT, stopChildProcess } from './lib/design-review-helpers.mjs';

async function tryListenIpv6Only(server, port = 0) {
  return new Promise((resolve) => {
    const onError = (err) => {
      if (err && (err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT')) {
        resolve(false);
        return;
      }
      resolve(false);
    };
    server.once('error', onError);
    server.listen({ port, host: '::1', ipv6Only: true }, () => {
      server.off('error', onError);
      resolve(true);
    });
  });
}

test('loopbackProxyCandidates and renderReviewShell enforce strict loopback security and initial Connecting badge state', () => {
  assert.deepEqual(loopbackProxyCandidates('http://127.0.0.1:4321'), [
    'http://127.0.0.1:4321',
    'http://[::1]:4321',
    'http://localhost:4321',
  ]);
  assert.deepEqual(loopbackProxyCandidates('http://[::1]:4321/some/path'), [
    'http://[::1]:4321',
    'http://127.0.0.1:4321',
    'http://localhost:4321',
  ]);
  assert.deepEqual(loopbackProxyCandidates('http://localhost:4321'), [
    'http://localhost:4321',
    'http://127.0.0.1:4321',
    'http://[::1]:4321',
  ]);
  for (const candidate of loopbackProxyCandidates('http://127.0.0.1:4321')) {
    assert.equal(isLoopbackProxyUrl(candidate), true);
  }
  assert.throws(() => loopbackProxyCandidates('http://192.168.1.50:4321'), /loopback/i);
  assert.throws(() => loopbackProxyCandidates('https://evil.example:4321'), /loopback/i);

  // Initial SSR shell HTML must start in Connecting (never green Checks OK before preview loads).
  const initialHtml = renderReviewShell({ path: '/', width: 1440 });
  assert.match(initialHtml, /id="diag-btn"[^>]*data-level="connecting"[^>]*>Connecting<\/button>/);
  assert.doesNotMatch(initialHtml, /id="diag-btn"[^>]*>Checks OK<\/button>/);
  assert.match(initialHtml, /id="stage-recovery"/);
});

test('HTTP, POST body, WebSocket, /__review/pages, /__review/overview, and probeLoopbackProxy fail over from 127.0.0.1 to IPv6-only [::1] upstream', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-ipv6-failover-'));
  const storePath = path.join(dir, 'review-comments.json');
  const wsSockets = new Set();
  const seenHosts = [];

  const ipv6Upstream = createServer((req, res) => {
    seenHosts.push(req.headers.host);
    if (req.method === 'POST' && req.url === '/echo') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ received: Buffer.concat(chunks).toString('utf8'), host: req.headers.host }));
      });
      return;
    }
    if (req.url === '/about') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><head><title>About IPv6</title></head><body><h1>About IPv6</h1></body></html>');
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><head><title>Home IPv6</title></head><body><nav><a href="/about">About</a></nav><h1>IPv6 Only Upstream</h1></body></html>');
  });

  ipv6Upstream.on('upgrade', (req, socket) => {
    wsSockets.add(socket);
    socket.on('close', () => wsSockets.delete(socket));
    socket.on('error', () => wsSockets.delete(socket));
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n'
      + 'Upgrade: websocket\r\n'
      + 'Connection: Upgrade\r\n'
      + `X-Upstream-Host: ${req.headers.host}\r\n\r\n`,
    );
    socket.on('data', (chunk) => socket.write(`ipv6-ws:${chunk.toString()}`));
  });

  const ipv6Bound = await tryListenIpv6Only(ipv6Upstream, 0);
  if (!ipv6Bound) {
    rmSync(dir, { recursive: true, force: true });
    t.skip('IPv6 loopback ::1 is not enabled on this host');
    return;
  }

  const upstreamPort = ipv6Upstream.address().port;
  const ipv4ProxyArg = `http://127.0.0.1:${upstreamPort}`;

  // Upfront reachability probe fails over from 127.0.0.1 to [::1] and formats clear message.
  const probe = await probeLoopbackProxy(ipv4ProxyArg);
  assert.equal(probe.reachable, true);
  assert.equal(probe.configuredOrigin, `http://127.0.0.1:${upstreamPort}`);
  assert.equal(probe.resolvedOrigin, `http://[::1]:${upstreamPort}`);
  assert.equal(probe.failedOver, true);
  assert.match(formatUpstreamProbeMessage(ipv4ProxyArg, probe), /forwarding to http:\/\/\[::1\]:/);

  const proxyServer = createReviewServer({ proxy: ipv4ProxyArg, port: 0, store: storePath, noCapture: true });
  try {
    await new Promise((resolve) => proxyServer.on('listening', resolve));
    const proxyPort = proxyServer.address().port;
    const base = `http://127.0.0.1:${proxyPort}`;

    // 1. HTML GET fails over cleanly to [::1], injects overlay, and sends exact [::1]:<port> Host header.
    const homeRes = await fetch(`${base}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /IPv6 Only Upstream/);
    assert.match(homeHtml, /\/__review\/overlay\.js/);
    assert.ok(seenHosts.includes(`[::1]:${upstreamPort}`), `Expected Host [::1]:${upstreamPort}, got ${JSON.stringify(seenHosts)}`);

    // 2. POST with request body preserves payload across failover.
    const postRes = await fetch(`${base}/echo`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain; charset=utf-8' },
      body: 'payload-intact-across-failover',
    });
    assert.equal(postRes.status, 200);
    assert.deepEqual(await postRes.json(), {
      received: 'payload-intact-across-failover',
      host: `[::1]:${upstreamPort}`,
    });

    // 3. /__review/pages and /__review/overview discover and probe routes across IPv6 failover.
    const pagesRes = await fetch(`${base}/__review/pages`);
    const pagesJson = await pagesRes.json();
    assert.ok(pagesJson.pages.includes('/about'), `Expected /about in discovered pages: ${JSON.stringify(pagesJson)}`);

    const overviewRes = await fetch(`${base}/__review/overview`);
    const overviewJson = await overviewRes.json();
    const aboutCard = overviewJson.routes.find((r) => r.path === '/about');
    assert.equal(aboutCard?.status, 200);
    assert.equal(aboutCard?.title, 'About IPv6');

    // 4. WebSocket upgrade tunnels cleanly to IPv6-only upstream when proxied via 127.0.0.1.
    const wsReply = await new Promise((resolve, reject) => {
      const sock = netConnect(proxyPort, '127.0.0.1', () => {
        sock.write(
          `GET /_hmr HTTP/1.1\r\n`
          + `Host: 127.0.0.1:${proxyPort}\r\n`
          + `Connection: Upgrade\r\n`
          + `Upgrade: websocket\r\n\r\n`,
        );
      });
      let buf = '';
      sock.on('data', (chunk) => {
        buf += chunk.toString();
        if (buf.includes('\r\n\r\n') && !buf.includes('ipv6-ws:hello')) {
          sock.write('hello');
        }
        if (buf.includes('ipv6-ws:hello')) {
          sock.destroy();
          resolve(buf);
        }
      });
      sock.on('error', reject);
    });
    assert.match(wsReply, /101 Switching Protocols/);
    assert.match(wsReply, new RegExp(`X-Upstream-Host: \\[::1\\]:${upstreamPort}`));
    assert.match(wsReply, /ipv6-ws:hello/);
  } finally {
    for (const s of wsSockets) s.destroy();
    proxyServer.closeAllConnections?.();
    ipv6Upstream.closeAllConnections?.();
    proxyServer.close();
    ipv6Upstream.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('reverse IPv6 -> IPv4 failover and serve CLI upfront reachability warning when neither family listens', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-ipv4-failover-'));
  const storePath = path.join(dir, 'review-comments.json');

  // 1. Upstream bound ONLY to 127.0.0.1, proxied via http://[::1]:<port> -> fails over to 127.0.0.1!
  const ipv4Upstream = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><body><h1>IPv4 Only Upstream</h1></body></html>');
  });
  await listenLoopback(ipv4Upstream);
  const ipv4Port = ipv4Upstream.address().port;
  const proxyServer = createReviewServer({ proxy: `http://[::1]:${ipv4Port}`, port: 0, store: storePath, noCapture: true });

  try {
    await new Promise((resolve) => proxyServer.on('listening', resolve));
    const base = `http://127.0.0.1:${proxyServer.address().port}`;
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /IPv4 Only Upstream/);
  } finally {
    proxyServer.closeAllConnections?.();
    ipv4Upstream.closeAllConnections?.();
    proxyServer.close();
    ipv4Upstream.close();
  }

  // 2. When neither IPv4 nor IPv6 is listening, probeLoopbackProxy reports reachable: false and CLI logs actionable hint.
  const deadPort = await availableLoopbackPort();
  const deadProbe = await probeLoopbackProxy(`http://127.0.0.1:${deadPort}`, { timeoutMs: 300 });
  assert.equal(deadProbe.reachable, false);
  const deadMsg = formatUpstreamProbeMessage(`http://127.0.0.1:${deadPort}`, deadProbe);
  assert.match(deadMsg, new RegExp(`http://127\\.0\\.0\\.1:${deadPort}`));
  assert.match(deadMsg, /npm run dev/);

  const reviewPort = await availableLoopbackPort();
  const child = spawn(process.execPath, [
    SCRIPT,
    'serve',
    '--proxy',
    `http://127.0.0.1:${deadPort}`,
    '--port',
    String(reviewPort),
    '--store',
    storePath,
    '--no-capture',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  try {
    const output = await new Promise((resolve, reject) => {
      let combined = '';
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for serve output; got: ${combined}`)), 10000);
      const onChunk = (chunk) => {
        combined += chunk.toString('utf8');
        if (combined.includes('Serving review for') && combined.includes('Upstream not reachable')) {
          clearTimeout(timer);
          resolve(combined);
        }
      };
      child.stdout.on('data', onChunk);
      child.stderr.on('data', onChunk);
      child.on('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`serve exited early (${code}): ${combined}`));
      });
    });
    assert.match(output, /Upstream not reachable/);
    assert.match(output, /npm run dev/);
  } finally {
    await stopChildProcess(child);
    rmSync(dir, { recursive: true, force: true });
  }
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('browser E2E: IPv6-only upstream failover + 502 Proxy error & HTTP >= 400 Unavailable badge (never Checks OK) + live recovery to Checks OK', { timeout: 90000 }, async (t) => {
    const { chromium } = await import('@playwright/test');
    const dir = mkdtempSync(path.join(os.tmpdir(), 'design-review-badge-recovery-'));
    const storePath = path.join(dir, 'review-comments.json');

    const cleanPageHtml = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Live Upstream</title></head>
<body style="margin:0;font-family:system-ui,sans-serif;background:#fafaf9;color:#18181b;">
  <main style="padding:32px;max-width:720px;"><h1>Clean Loopback Route</h1><p>No layout defects.</p></main>
</body>
</html>`;

    const makeUpstream = () => createServer((req, res) => {
      if (req.url === '/missing') {
        res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>404</title></head><body><main><h1>Not Found</h1></main></body></html>');
        return;
      }
      if (req.url === '/boom') {
        res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Internal Server Error');
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(cleanPageHtml);
    });

    // Bind upstream ONLY on IPv6 ::1 while Studio Shell proxies http://127.0.0.1:<port>!
    let upstream = makeUpstream();
    const ipv6Bound = await tryListenIpv6Only(upstream, 0);
    if (!ipv6Bound) {
      await listenLoopback(upstream);
    }
    const upstreamPort = upstream.address().port;
    const proxyUrl = `http://127.0.0.1:${upstreamPort}`;
    const reviewServer = createReviewServer({ proxy: proxyUrl, port: 0, store: storePath, noCapture: true });

    let browser;
    try {
      await new Promise((resolve) => reviewServer.on('listening', resolve));
      const reviewBase = `http://127.0.0.1:${reviewServer.address().port}`;
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(String(err)));

      // 1. IPv6-only upstream loads through --proxy http://127.0.0.1:<port> and transitions Connecting -> Checks OK.
      await page.goto(`${reviewBase}/__review/shell?path=/&w=1440`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('diag-btn')?.textContent?.trim() === 'Checks OK', { timeout: 10000 });
      assert.equal(await page.locator('#diag-btn').getAttribute('data-level'), 'ok');
      assert.equal(await page.locator('#stage-recovery').isHidden(), true);

      // 2. HTTP >= 400 HTML 404 route and non-HTML 500 route must show Unavailable (NEVER Checks OK).
      await page.goto(`${reviewBase}/__review/shell?path=/missing&w=1440`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('diag-btn')?.textContent?.trim() === 'Unavailable', { timeout: 10000 });
      assert.equal(await page.locator('#diag-btn').getAttribute('data-level'), 'error');
      assert.equal(await page.locator('#stage-recovery').isHidden(), false);
      assert.match(await page.locator('#stage-recovery').textContent(), /404/);

      await page.goto(`${reviewBase}/__review/shell?path=/boom&w=1440`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('diag-btn')?.textContent?.trim() === 'Unavailable', { timeout: 10000 });
      assert.equal(await page.locator('#diag-btn').getAttribute('data-level'), 'error');
      assert.match(await page.locator('#stage-recovery').textContent(), /500/);

      // Return to / in Dual mode -> both panes report and reach Checks OK.
      await page.goto(`${reviewBase}/__review/shell?path=/&dual=1`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('diag-btn')?.textContent?.trim() === 'Checks OK', { timeout: 10000 });

      // 3. Stop upstream server while Studio Shell is open -> badge flips from Checks OK to Proxy error with inline recovery hint!
      upstream.closeAllConnections?.();
      await new Promise((resolve) => upstream.close(resolve));
      upstream = null;

      await page.waitForFunction(() => document.getElementById('diag-btn')?.textContent?.trim() === 'Proxy error', { timeout: 10000 });
      assert.equal(await page.locator('#diag-btn').getAttribute('data-level'), 'error');
      assert.equal(await page.locator('#stage-recovery').isHidden(), false);
      const recoveryCopy = await page.locator('#stage-recovery').textContent();
      assert.match(recoveryCopy, new RegExp(`http://127\\.0\\.0\\.1:${upstreamPort}`));

      // Reloading while upstream is still down (502) must NEVER briefly or permanently show Checks OK!
      await page.goto(`${reviewBase}/__review/shell?path=/&w=1440`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('diag-btn')?.textContent?.trim() === 'Proxy error', { timeout: 10000 });
      assert.notEqual(await page.locator('#diag-btn').textContent(), 'Checks OK');
      assert.equal(await page.locator('#diag-btn').getAttribute('data-level'), 'error');

      // 4. Restart upstream on the same port -> Studio Shell automatically detects recovery, reloads preview, hides banner, and returns to Checks OK!
      upstream = makeUpstream();
      if (ipv6Bound) {
        const rebound = await tryListenIpv6Only(upstream, upstreamPort);
        assert.equal(rebound, true, 'Expected IPv6 upstream to rebind on same port');
      } else {
        await new Promise((resolve, reject) => {
          upstream.once('error', reject);
          upstream.listen(upstreamPort, '127.0.0.1', resolve);
        });
      }

      await page.waitForFunction(() => document.getElementById('diag-btn')?.textContent?.trim() === 'Checks OK', { timeout: 12000 });
      assert.equal(await page.locator('#diag-btn').getAttribute('data-level'), 'ok');
      assert.equal(await page.locator('#stage-recovery').isHidden(), true);
      assert.deepEqual(pageErrors, []);
    } finally {
      await browser?.close();
      reviewServer.closeAllConnections?.();
      reviewServer.close();
      if (upstream) {
        upstream.closeAllConnections?.();
        upstream.close();
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
