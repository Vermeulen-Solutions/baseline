import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { connect as netConnect } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { isLoopbackHost, parseArgs, resolveRequest, serve } from '../scripts/serve-static.mjs';

test('arguments: a folder is required and the port is checked', () => {
  assert.deepEqual(parseArgs(['--dir', 'dist', '--port', '4401']), { dir: 'dist', port: 4401 });
  assert.throws(() => parseArgs([]), /--dir <folder> is required/);
  assert.throws(() => parseArgs(['--dir', 'dist', '--port', '80']), /--port must be/);
});

test('requests never leave the served folder', () => {
  const root = path.resolve('fixture-root');
  assert.equal(resolveRequest(root, '/concept-a.html'), path.join(root, 'concept-a.html'));
  assert.equal(resolveRequest(root, '/'), root);
  assert.equal(resolveRequest(root, '/../secret.txt'), path.join(root, 'secret.txt'));
  assert.equal(resolveRequest(root, '/%2e%2e/%2e%2e/secret.txt'), path.join(root, 'secret.txt'));
  assert.equal(resolveRequest(root, '/a%00b'), null);
});

test('serves files and folder indexes on 127.0.0.1, 404 otherwise', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'serve-static-'));
  mkdirSync(path.join(dir, 'la-carte'));
  writeFileSync(path.join(dir, 'index.html'), '<h1>home</h1>');
  writeFileSync(path.join(dir, 'la-carte', 'index.html'), '<h1>carte</h1>');
  const server = serve({ dir, port: 0 });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const get = (p) => fetch(`http://127.0.0.1:${port}${p}`);
    const home = await get('/');
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type'), /text\/html/);
    assert.equal(await home.text(), '<h1>home</h1>');
    assert.equal(await (await get('/la-carte/')).text(), '<h1>carte</h1>');
    assert.equal((await get('/missing.html')).status, 404);
  } finally {
    server.close();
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

test('hardens Host, sec-fetch-site, nosniff, and survives malformed HTTP requests', async () => {
  assert.equal(isLoopbackHost('127.0.0.1:4400', 4400), true);
  assert.equal(isLoopbackHost('localhost:4400', 4400), true);
  assert.equal(isLoopbackHost('[::1]:4400', 4400), true);
  assert.equal(isLoopbackHost('evil.example:4400', 4400), false);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'serve-static-sec-'));
  writeFileSync(path.join(dir, 'index.html'), '<h1>ok</h1>');
  const server = serve({ dir, port: 0 });
  try {
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const ok = await fetch(`${base}/`);
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');

    const crossSite = await fetch(`${base}/`, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
    assert.equal(crossSite.status, 403);
    assert.equal(crossSite.headers.get('x-content-type-options'), 'nosniff');
    for (const allowed of ['same-origin', 'same-site', 'none']) {
      assert.equal((await fetch(`${base}/`, { headers: { 'Sec-Fetch-Site': allowed } })).status, 200);
    }

    const badHost = await sendRawHttp(port, `GET / HTTP/1.1\r\nHost: evil.example:${port}\r\nConnection: close\r\n\r\n`);
    assert.match(badHost, /^HTTP\/1\.1 403 /);

    const payloads = [
      `GET // HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`,
      `GET ///x HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`,
      `GET /\\evil.example/x HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`,
      `GET http://evil.example/x HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`,
      `GET http://[::1 HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`,
      `GET /%zz HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`,
      `OPTIONS * HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`,
      `CONNECT example.com:443 HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`,
    ];
    for (const raw of payloads) {
      const resp = await sendRawHttp(port, raw);
      assert.match(resp, /^HTTP\/1\.1 (?:400|404|405) /, `unexpected response for ${JSON.stringify(raw)}: ${resp.slice(0, 60)}`);
    }

    // Still healthy after malformed traffic.
    assert.equal((await fetch(`${base}/`)).status, 200);
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
