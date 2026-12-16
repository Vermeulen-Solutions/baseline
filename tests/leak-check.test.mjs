import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanDirectoryForLeaks } from '../scripts/leak-check.mjs';

test('scanDirectoryForLeaks detects sk_test_ keys, baked 3-segment JWTs, and ignores clean output', () => {
  const root = mkdtempSync(join(tmpdir(), 'leak-check-'));
  try {
    mkdirSync(join(root, 'assets'), { recursive: true });
    writeFileSync(join(root, 'index.html'), '<html><body><p>Hello world</p></body></html>');
    assert.deepEqual(scanDirectoryForLeaks(root), []);

    const fakeTestKey = ['sk', 'test', '51AbCdEfGhIjKlMnOpQrStUvWxYz'].join('_');
    const fakeJwt = ['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIiwicm9sZSI6ImFkbWluIn0', 'SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'].join('.');
    writeFileSync(join(root, 'assets/app.js'), `window.__CFG = { k: "${fakeTestKey}", t: "${fakeJwt}" };`);

    const findings = scanDirectoryForLeaks(root);
    assert.deepEqual(
      findings.map((f) => [f.file, f.rule, f.message]),
      [
        ['assets/app.js', 'secret-leak', 'Possible Stripe test key leaked in assets/app.js'],
        ['assets/app.js', 'secret-leak', 'Possible JWT token leaked in assets/app.js'],
      ],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('scanDirectoryForLeaks ignores incomplete JWT-like strings missing a signature segment', () => {
  const root = mkdtempSync(join(tmpdir(), 'leak-check-partial-'));
  try {
    writeFileSync(join(root, 'notes.txt'), 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0');
    assert.deepEqual(scanDirectoryForLeaks(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
