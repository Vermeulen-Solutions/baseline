import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hasSensitiveFilename, scanDirectoryForLeaks } from '../scripts/leak-check.mjs';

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

test('scanDirectoryForLeaks detects expanded token prefixes, DB URIs, credentialed URLs, webhooks, and internal hosts without JS false positives', () => {
  const root = mkdtempSync(join(tmpdir(), 'leak-check-expanded-'));
  try {
    // Assemble fake secret-shaped values at runtime so no scanner flags the test fixture itself.
    const alpha = 'AbCdEfGhIjKlMnOpQrStUvWxYz012345';
    const tokens = [
      ['sk', 'ant', `api03-${alpha}`].join('-'),
      ['sk', 'proj', alpha].join('-'),
      ['rk', 'live', alpha].join('_'),
      ['rk', 'test', alpha].join('_'),
      ['glpat', alpha.slice(0, 24)].join('-'),
      ['glrt', alpha.slice(0, 24)].join('-'),
      ['hf', alpha].join('_'),
      ['SG', alpha.slice(0, 20), alpha.slice(0, 28)].join('.'),
      ['whsec', alpha].join('_'),
      ['AIza', 'SyAbCdEfGhIjKlMnOpQrStUvWxYz1234567'].join(''),
      ['ya29', `a0${alpha}`].join('.'),
      ['AGE-SECRET-KEY-', `1${'QPZRY9X8GF2TVDW0S3JN54KHCE6MUA7L'.slice(0, 30)}`].join(''),
      ['ASIA', '0123456789ABCDEF'].join(''),
      ['AIDA', '0123456789ABCDEF'].join(''),
      ['AROA', '0123456789ABCDEF'].join(''),
      ['https://hooks', 'slack.com/services/T00/B00/XXXXXXXXXXXX'].join('.'),
      ['https://discord', 'com/api/webhooks/1234567890/abcdefghijklm'].join('.'),
      ['https://org', 'webhook.office.com/webhookb2/abcdef123456'].join('.'),
      ['postgres://appuser', 'realPass99@db.example.com/prod'].join(':'),
      ['https://deploy', 'realSecret@api.example.com/hook'].join(':'),
      'https://svc.internal/api',
      'api.prod.internal',
      'db.corp',
      'wiki.intranet',
      'nas.home.arpa',
    ];
    writeFileSync(join(root, 'bundle.js'), tokens.join('\n'));
    const findings = scanDirectoryForLeaks(root).map((f) => f.message);
    for (const label of [
      'Anthropic API key',
      'OpenAI project API key',
      'Stripe restricted key',
      'GitLab token',
      'Hugging Face token',
      'SendGrid API key',
      'webhook signing secret',
      'Google API key',
      'Google OAuth token',
      'age secret key',
      'AWS key ID',
      'webhook URL',
      'database connection URI',
      'URL with embedded credentials',
      'Internal hostname',
    ]) {
      assert.ok(findings.some((msg) => msg.includes(label)), `expected finding for ${label}; got ${JSON.stringify(findings)}`);
    }

    // Benign placeholders, client-side Stripe publishable keys, and JS property access must not trigger false positives.
    const cleanRoot = mkdtempSync(join(tmpdir(), 'leak-check-clean-'));
    try {
      const placeholder = ['postgres://user', 'pass@example.com/db'].join(':');
      const publishable = ['pk', 'live', alpha].join('_');
      writeFileSync(join(cleanRoot, 'app.js'), `const dsn = "${placeholder}"; const pk = "${publishable}"; const x = this.internal; const y = obj.internal; const kw = "for.foreach.goto.if.implicit.in.interface.internal.is.lock.namespace";`);
      assert.deepEqual(scanDirectoryForLeaks(cleanRoot), []);
    } finally {
      rmSync(cleanRoot, { recursive: true, force: true });
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('hasSensitiveFilename flags credential and key files while allowing safe templates and public keys', () => {
  for (const bad of ['.env', '.env.local', 'sub/.env.production', 'cert.pem', 'server.key', 'id_rsa', '.ssh/config', 'credentials.json', 'secrets.yaml', 'prod.tfvars', 'terraform.tfstate', '.npmrc', 'C:\\Users\\alice\\.aws\\credentials']) {
    assert.equal(hasSensitiveFilename(bad), true, `expected sensitive: ${bad}`);
  }
  for (const ok of ['index.html', '.env.example', '.env.sample', '.env.template', 'id_rsa.pub', 'notes.md', 'src/env.ts', '']) {
    assert.equal(hasSensitiveFilename(ok), false, `expected safe: ${ok}`);
  }

  // scanDirectoryForLeaks enforces hasSensitiveFilename even for non-text extensions like .env and .key.
  const dir = mkdtempSync(join(tmpdir(), 'leak-check-files-'));
  try {
    mkdirSync(join(dir, '.ssh'), { recursive: true });
    writeFileSync(join(dir, '.env'), 'PORT=4321\n');
    writeFileSync(join(dir, 'server.key'), 'not-even-a-pem-header');
    writeFileSync(join(dir, '.ssh', 'config'), 'Host internal');
    writeFileSync(join(dir, '.env.example'), 'SITE_URL=https://example.com\n');
    writeFileSync(join(dir, 'id_rsa.pub'), 'ssh-rsa AAAA');
    const flagged = scanDirectoryForLeaks(dir).map((f) => f.file).sort();
    assert.deepEqual(flagged, ['.env', '.ssh/config', 'server.key']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('scanDirectoryForLeaks finishes quickly on large adversarial inputs (ReDoS guard)', () => {
  const root = mkdtempSync(join(tmpdir(), 'leak-check-redos-'));
  try {
    const junk = [
      ['sk', 'ant', 'a'.repeat(100_000)].join('-'),
      ['https://', 'a'.repeat(40_000), ':', 'b'.repeat(40_000), '!'].join(''),
      ['a.'.repeat(20_000), 'nope'].join(''),
      ['eyJ', 'a'.repeat(50_000), '.eyJ', 'b'.repeat(50_000)].join(''),
      ['https://hooks', 'slack.com/services/', 'x'.repeat(50_000), ' '].join('.'),
    ].join('\n');
    writeFileSync(join(root, 'big.txt'), junk);
    const start = performance.now();
    scanDirectoryForLeaks(root);
    const elapsed = performance.now() - start;
    assert.ok(elapsed < 1500, `leak-check took ${elapsed.toFixed(1)}ms on adversarial input`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
