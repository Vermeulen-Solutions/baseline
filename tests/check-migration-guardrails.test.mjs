import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  parseArgs,
  validateInventory,
  validateCaptureSidecar,
  captureFileName,
  readCaptures,
  fetchObservations,
  evaluateGuardrails,
  createHttpLinkResolver,
  createCaptureLinkResolver,
  formatGuardrailsReport,
  findWholeWord,
  stripAnchorOpenTags,
  extractEditableText,
  buildObservation,
  UsageError,
  GuardrailError,
} from '../scripts/check-migration-guardrails.mjs';

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'baseline-guardrails-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function withHttpServer(handler, fn) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function writeCapture(dir, route, html, sidecar) {
  const name = captureFileName(route);
  const htmlPath = join(dir, name);
  mkdirSync(join(htmlPath, '..'), { recursive: true });
  writeFileSync(htmlPath, html, 'utf8');
  if (sidecar !== undefined) {
    writeFileSync(`${htmlPath}.json`, typeof sidecar === 'string' ? sidecar : JSON.stringify(sidecar), 'utf8');
  }
}

test('validateInventory enforces version, profile, non-empty routes/rules, bounds, and source citations', () => {
  assert.throws(
    () => validateInventory({ version: 1, profile: 'emdash', routes: [], rules: [{ type: 'links-resolve', source: 'nav' }] }),
    (err) => err instanceof GuardrailError && /0 routes/i.test(err.message)
  );
  assert.throws(
    () => validateInventory({ version: 1, profile: 'emdash', routes: ['/'], rules: [] }),
    (err) => err instanceof GuardrailError && /0 rules/i.test(err.message)
  );
  assert.throws(
    () => validateInventory({ version: 1, profile: 'emdash', routes: ['/'], rules: [{ type: 'required-text', route: '/', text: 'Acme' }] }),
    (err) => err instanceof GuardrailError && /source/i.test(err.message)
  );
  assert.throws(
    () => validateInventory({ version: 1, profile: 'emdash', routes: ['/'], rules: [{ type: 'required-text', route: '/', text: 'Acme', source: '   ' }] }),
    (err) => err instanceof GuardrailError && /source/i.test(err.message)
  );
  assert.throws(
    () => validateInventory({ version: 2, profile: 'emdash', routes: ['/'], rules: [{ type: 'links-resolve', source: 'nav' }] }),
    (err) => err instanceof GuardrailError && /version/i.test(err.message)
  );
  assert.throws(
    () => validateInventory({ version: 1, profile: 'unknown', routes: ['/'], rules: [{ type: 'links-resolve', source: 'nav' }] }),
    (err) => err instanceof GuardrailError && /profile/i.test(err.message)
  );
  assert.throws(
    () => validateInventory({
      version: 1,
      profile: 'static',
      routes: ['/'],
      rules: [{ type: 'required-text', route: '/missing', text: 'Hi', source: 'brief' }],
    }),
    (err) => err instanceof GuardrailError && /not listed/i.test(err.message)
  );
  const tooManyRoutes = Array.from({ length: 501 }, (_, i) => `/p-${i}`);
  assert.throws(
    () => validateInventory({ version: 1, profile: 'static', routes: tooManyRoutes, rules: [{ type: 'links-resolve', source: 'nav' }] }),
    (err) => err instanceof GuardrailError && /500/i.test(err.message)
  );
});

test('whole-word Unicode matching prevents substring false positives like NaN in financial', () => {
  assert.equal(findWholeWord('Strong financial performance in 2026', 'NaN'), -1);
  assert.equal(findWholeWord('banana split', 'NaN'), -1);
  assert.ok(findWholeWord('Revenue: NaN.', 'NaN') >= 0);
  assert.equal(findWholeWord('Les cafés parisiens', 'café'), -1);
  assert.ok(findWholeWord('Le café central', 'café') >= 0);
  assert.equal(findWholeWord('Under_score_value', 'score'), -1);
});

test('required-text, forbidden-text, and required-link pass and fail accurately', async () => {
  const inventory = validateInventory({
    version: 1,
    profile: 'static',
    routes: ['/', '/about'],
    rules: [
      { id: 'brand', type: 'required-text', route: '/', text: 'Northwind Studio', source: 'home brief' },
      { id: 'no-nan', type: 'forbidden-text', text: ['NaN', 'café'], source: 'QA policy' },
      { id: 'privacy', type: 'required-link', route: '/about', href: '/legal/privacy', source: 'footer nav' },
    ],
  });

  const passingObs = [
    buildObservation('/', 'test', '<main><h1>Northwind Studio</h1><p>Solid financial results.</p><a href="/about">About</a></main><script>const x = "NaN café";</script>', 'http://localhost/'),
    buildObservation('/about', 'test', '<main><p>Les cafés du quartier</p><a href="/legal/privacy?src=footer#top">Privacy</a></main>', 'http://localhost/about'),
  ];
  const passResults = await evaluateGuardrails(inventory, passingObs);
  assert.equal(passResults.every((r) => r.passed), true);

  const failingObs = [
    buildObservation('/', 'test', '<main><h1>Other Studio</h1><p>Revenue: NaN.</p></main>', 'http://localhost/'),
    buildObservation('/about', 'test', '<main><p>Mon café favori</p><a href="/contact">Contact</a></main>', 'http://localhost/about'),
  ];
  const failResults = await evaluateGuardrails(inventory, failingObs);
  assert.equal(failResults[0].passed, false);
  assert.match(failResults[0].detail, /Northwind Studio/);
  assert.equal(failResults[1].passed, false);
  assert.match(failResults[1].detail, /NaN/);
  assert.match(failResults[1].detail, /café/);
  assert.equal(failResults[2].passed, false);
  assert.match(failResults[2].detail, /\/legal\/privacy/);
});

test('forbidden-host strips plain <a ...> tags, detects nested/resource hosts, and scans/fails closed on stylesheets', async () => {
  const htmlWithPlainOutbound = '<main><p>See <a href="https://legacy-cdn.example/post">original post</a>.</p></main>';
  assert.equal(stripAnchorOpenTags(htmlWithPlainOutbound).includes('legacy-cdn.example'), false);

  const htmlWithNestedImg = '<main><a href="https://ok.example"><img src="https://media.legacy-cdn.example/a.jpg"></a></main>';
  assert.equal(stripAnchorOpenTags(htmlWithNestedImg).includes('media.legacy-cdn.example'), true);

  const inventory = validateInventory({
    version: 1,
    profile: 'static',
    routes: ['/'],
    rules: [
      { id: 'hosts', type: 'forbidden-host', hosts: ['legacy-cdn.example'], source: 'decommission plan' },
    ],
  });

  // Pass with clean HTML + clean readable stylesheet
  const cleanRes = await evaluateGuardrails(inventory, [
    buildObservation('/', 'test', htmlWithPlainOutbound, 'http://localhost/', [
      { url: 'http://localhost/app.css', css: 'body { background: url("/img/bg.webp"); }', error: null },
    ]),
  ]);
  assert.equal(cleanRes[0].passed, true);

  // Fail when stylesheet contains forbidden host
  const badCssRes = await evaluateGuardrails(inventory, [
    buildObservation('/', 'test', htmlWithPlainOutbound, 'http://localhost/', [
      { url: 'http://localhost/app.css', css: '@font-face { src: url("https://fonts.legacy-cdn.example/f.woff2"); }', error: null },
    ]),
  ]);
  assert.equal(badCssRes[0].passed, false);
  assert.match(badCssRes[0].detail, /legacy-cdn\.example/);

  // Fail closed when stylesheet is unreadable
  const unreadCssRes = await evaluateGuardrails(inventory, [
    buildObservation('/', 'test', htmlWithPlainOutbound, 'http://localhost/', [
      { url: 'http://localhost/missing.css', css: null, error: 'HTTP 404' },
    ]),
  ]);
  assert.equal(unreadCssRes[0].passed, false);
  assert.match(unreadCssRes[0].detail, /unreadable/i);
});

test('editable-text checks data-emdash-ref on emdash profile and reports skipped on static profiles', async () => {
  const rule = { id: 'editable', type: 'editable-text', route: '/', text: 'Hero Heading', source: 'CMS contract' };

  const emdashInv = validateInventory({ version: 1, profile: 'emdash', routes: ['/'], rules: [rule] });
  const goodHtml = `<main><h1 data-emdash-ref='{"collection":"pages","id":"home","field":"title"}'>Hero <span>Heading</span></h1></main>`;
  const passRes = await evaluateGuardrails(emdashInv, [buildObservation('/', 'test', goodHtml, 'http://localhost/')]);
  assert.equal(passRes[0].status, 'passed');
  assert.equal(passRes[0].passed, true);

  const outsideHtml = `<main><div data-emdash-ref='{"id":"1"}'>Other copy</div><h1>Hero Heading</h1></main>`;
  const outsideRes = await evaluateGuardrails(emdashInv, [buildObservation('/', 'test', outsideHtml, 'http://localhost/')]);
  assert.equal(outsideRes[0].status, 'failed');
  assert.match(outsideRes[0].detail, /outside any data-emdash-ref/i);

  const unmarkedHtml = '<main><h1>Hero Heading</h1></main>';
  const unmarkedRes = await evaluateGuardrails(emdashInv, [buildObservation('/', 'test', unmarkedHtml, 'http://localhost/')]);
  assert.equal(unmarkedRes[0].status, 'failed');
  assert.match(unmarkedRes[0].detail, /no data-emdash-ref/i);

  // Attribute value containing "data-emdash-ref" as string text does not count as the attribute itself
  const fakeAttr = extractEditableText('<main><p data-note="data-emdash-ref">Plain text</p></main>');
  assert.equal(fakeAttr.marked, false);

  for (const profile of ['static', 'static-sveltia']) {
    const staticInv = validateInventory({ version: 1, profile, routes: ['/'], rules: [rule] });
    const skippedRes = await evaluateGuardrails(staticInv, [buildObservation('/', 'test', unmarkedHtml, 'http://localhost/')]);
    assert.equal(skippedRes[0].status, 'skipped');
    assert.equal(skippedRes[0].passed, true);
    assert.match(skippedRes[0].detail, /skipped/i);
  }
});

test('vacuous checks fail closed for 0 observed routes and 0 internal links', async () => {
  const inv = validateInventory({
    version: 1,
    profile: 'static',
    routes: ['/'],
    rules: [
      { id: 'req', type: 'required-text', text: 'Hello', source: 'brief' },
      { id: 'links', type: 'links-resolve', source: 'nav' },
    ],
  });

  // All routes failed observation => vacuous 0 observed routes failure
  const failedObs = [buildObservation('/', 'HTTP 500', null, 'http://localhost/')];
  const zeroObsRes = await evaluateGuardrails(inv, failedObs);
  assert.equal(zeroObsRes[0].passed, false);
  assert.match(zeroObsRes[0].detail, /vacuous.*0 rendered routes/i);
  assert.equal(zeroObsRes[1].passed, false);
  assert.match(zeroObsRes[1].detail, /vacuous.*0 rendered routes/i);

  // Route rendered without any internal links => links-resolve fails closed
  const noInternalLinksObs = [
    buildObservation('/', 'test', '<main><p>Hello world</p><a href="https://external.example/">Out</a></main>', 'http://localhost/'),
  ];
  const zeroLinksRes = await evaluateGuardrails(inv, noInternalLinksObs);
  assert.equal(zeroLinksRes[0].passed, true);
  assert.equal(zeroLinksRes[1].passed, false);
  assert.match(zeroLinksRes[1].detail, /vacuous.*0 internal/i);
});

test('--base-url mode detects unexpected redirects via redirect:manual, checks links-resolve, and scans CSS over HTTP', async () => {
  await withHttpServer((req, res) => {
    if (req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html><head><link rel="stylesheet" href="/site.css"></head><body><h1>Home</h1><a href="/about">About</a><a href="/moved">Moved</a></body></html>');
    } else if (req.url === '/about') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html><body><h1>About</h1><a href="/">Home</a></body></html>');
    } else if (req.url === '/moved') {
      res.writeHead(302, { location: '/about' });
      res.end();
    } else if (req.url === '/broken-link') {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('Not found');
    } else if (req.url === '/bad-page') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html><head><link rel="stylesheet" href="/missing.css"></head><body><a href="/broken-link">Broken</a></body></html>');
    } else if (req.url === '/site.css') {
      res.writeHead(200, { 'content-type': 'text/css' });
      res.end('body { color: #111; }');
    } else if (req.url === '/css-leak.css') {
      res.writeHead(200, { 'content-type': 'text/css' });
      res.end('body { background: url("https://old-platform.example/bg.png"); }');
    } else if (req.url === '/css-leak-page') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html><head><link rel="stylesheet" href="/css-leak.css"></head><body><p>Hello</p><a href="/">Home</a></body></html>');
    } else {
      res.writeHead(404);
      res.end();
    }
  }, async (baseUrl) => {
    // 1. Passing route + clean stylesheet + resolving internal links (including 302 -> 200 internal link)
    const okInv = validateInventory({
      version: 1,
      profile: 'static',
      routes: ['/', '/about'],
      rules: [
        { id: 'links', type: 'links-resolve', source: 'nav' },
        { id: 'hosts', type: 'forbidden-host', hosts: ['old-platform.example'], source: 'cutover' },
      ],
    });
    const okObs = await fetchObservations(okInv.routes, baseUrl);
    assert.equal(okObs.every((o) => o.passed), true);
    const okRes = await evaluateGuardrails(okInv, okObs, { resolveLink: createHttpLinkResolver(okObs) });
    assert.equal(okRes.every((r) => r.passed), true);

    // 2. Inventoried route returning 302 fails as unexpected redirect
    const redirectObs = await fetchObservations(['/moved'], baseUrl);
    assert.equal(redirectObs[0].passed, false);
    assert.match(redirectObs[0].reason, /unexpected redirect.*302.*\/about/i);

    // 3. Broken internal link (404) + unreadable stylesheet (404) fail closed
    const badInv = validateInventory({
      version: 1,
      profile: 'static',
      routes: ['/bad-page'],
      rules: [
        { id: 'links', type: 'links-resolve', source: 'nav' },
        { id: 'hosts', type: 'forbidden-host', hosts: ['old-platform.example'], source: 'cutover' },
      ],
    });
    const badObs = await fetchObservations(badInv.routes, baseUrl);
    const badRes = await evaluateGuardrails(badInv, badObs, { resolveLink: createHttpLinkResolver(badObs) });
    assert.equal(badRes[0].passed, false);
    assert.match(badRes[0].detail, /HTTP 404/);
    assert.equal(badRes[1].passed, false);
    assert.match(badRes[1].detail, /unreadable/i);

    // 4. CSS with forbidden host over HTTP fails
    const leakInv = validateInventory({
      version: 1,
      profile: 'static',
      routes: ['/css-leak-page'],
      rules: [{ id: 'hosts', type: 'forbidden-host', hosts: ['old-platform.example'], source: 'cutover' }],
    });
    const leakObs = await fetchObservations(leakInv.routes, baseUrl);
    const leakRes = await evaluateGuardrails(leakInv, leakObs);
    assert.equal(leakRes[0].passed, false);
    assert.match(leakRes[0].detail, /old-platform\.example/);
  });
});

test('--captures mode validates route mapping, sidecars, empty text, and local CSS files', () => {
  assert.equal(captureFileName('/'), 'index.html');
  assert.equal(captureFileName('/about/'), 'about.html');
  assert.equal(captureFileName('/legal/privacy'), 'legal/privacy.html');

  assert.equal(validateCaptureSidecar({ status: 200, url: 'http://localhost:3000/', error: null }, '/', 'index.html.json').ok, true);
  assert.equal(validateCaptureSidecar({ status: 200, url: 'http://localhost:3000/', error: 'timeout' }, '/', 'index.html.json').ok, false);
  assert.equal(validateCaptureSidecar({ status: 404, url: 'http://localhost:3000/', error: null }, '/', 'index.html.json').ok, false);
  assert.equal(validateCaptureSidecar({ status: 200, url: 'http://localhost:3000/other', error: null }, '/', 'index.html.json').ok, false);
  assert.equal(validateCaptureSidecar({ status: 200, url: 'http://localhost:3000/' }, '/', 'index.html.json').ok, false);

  withTempDir((dir) => {
    writeFileSync(join(dir, 'app.css'), 'body { color: #222; }', 'utf8');
    writeCapture(
      dir,
      '/',
      '<html><head><link rel="stylesheet" href="/app.css"></head><body><main>Home</main><a href="/legal/privacy">Privacy</a></body></html>',
      { status: 200, url: 'http://localhost:4321/', error: null }
    );
    writeCapture(
      dir,
      '/legal/privacy',
      '<html><body><main>Privacy Policy</main></body></html>',
      { status: 200, url: 'http://localhost:4321/legal/privacy', error: null }
    );
    writeCapture(
      dir,
      '/no-sidecar',
      '<html><body><main>Missing sidecar</main></body></html>',
      undefined
    );
    writeCapture(
      dir,
      '/bad-json',
      '<html><body><main>Bad JSON</main></body></html>',
      '{not json'
    );
    writeCapture(
      dir,
      '/error-sidecar',
      '<html><body><main>Error sidecar</main></body></html>',
      { status: 200, url: 'http://localhost:4321/error-sidecar', error: 'navigation aborted' }
    );
    writeCapture(
      dir,
      '/empty',
      '<html><body><div id="root"></div></body></html>',
      { status: 200, url: 'http://localhost:4321/empty', error: null }
    );

    const obs = readCaptures(['/', '/legal/privacy', '/no-sidecar', '/bad-json', '/error-sidecar', '/empty'], dir);
    assert.equal(obs[0].passed, true);
    assert.equal(obs[0].styleSheets?.[0]?.css, 'body { color: #222; }');
    assert.equal(obs[1].passed, true);
    assert.equal(obs[2].passed, false);
    assert.match(obs[2].reason, /missing sidecar/i);
    assert.equal(obs[3].passed, false);
    assert.match(obs[3].reason, /invalid sidecar/i);
    assert.equal(obs[4].passed, false);
    assert.match(obs[4].reason, /navigation aborted/);
    assert.equal(obs[5].passed, false);
    assert.match(obs[5].reason, /no visible text/i);

    const resolveLink = createCaptureLinkResolver(obs.slice(0, 2), dir);
    assert.equal(resolveLink('/legal/privacy').ok, true);
    assert.equal(resolveLink('/uncaptured').ok, false);
  });
});

test('parseArgs enforces flags and rejects invalid usage with UsageError', () => {
  assert.throws(() => parseArgs([]), (e) => e instanceof UsageError);
  assert.throws(() => parseArgs(['--base-url', 'http://localhost:3000', '--captures', 'tmp']), (e) => e instanceof UsageError);
  assert.throws(() => parseArgs(['--base-url', 'http://user:pass@localhost:3000']), (e) => e instanceof UsageError);
  assert.throws(() => parseArgs(['--base-url', 'ftp://localhost:3000']), (e) => e instanceof UsageError);
  assert.throws(() => parseArgs(['--unknown', '--captures', 'tmp']), (e) => e instanceof UsageError);
  assert.throws(() => parseArgs(['--json=yes', '--captures', 'tmp']), (e) => e instanceof UsageError);
});

test('CLI outputs ## Guardrails block (one line per rule), --json, --output, and exit codes 0/1/2', () => {
  withTempDir((dir) => {
    const capDir = join(dir, 'captures');
    const invPath = join(dir, 'guardrails.json');
    const outPath = join(dir, 'report.md');
    mkdirSync(capDir, { recursive: true });
    writeFileSync(join(capDir, 'theme.css'), 'body { color: black; }', 'utf8');
    writeCapture(
      capDir,
      '/',
      '<html><head><link rel="stylesheet" href="/theme.css"></head><body><h1>Acme Corp</h1><a href="/about">About</a></body></html>',
      { status: 200, url: 'http://localhost:4321/', error: null }
    );
    writeCapture(
      capDir,
      '/about',
      '<html><body><h1>About Acme Corp</h1><a href="/">Home</a></body></html>',
      { status: 200, url: 'http://localhost:4321/about', error: null }
    );
    writeFileSync(
      invPath,
      JSON.stringify({
        version: 1,
        profile: 'static',
        routes: ['/', '/about'],
        rules: [
          { id: 'brand', type: 'required-text', text: 'Acme Corp', source: 'home page' },
          { id: 'links', type: 'links-resolve', source: 'nav check' },
          { id: 'edit', type: 'editable-text', route: '/', text: 'Acme Corp', source: 'cms policy' },
        ],
      }),
      'utf8'
    );

    // Passing text run + --output
    const passRun = spawnSync(
      process.execPath,
      ['scripts/check-migration-guardrails.mjs', '--guardrails', invPath, '--captures', capDir, '--output', outPath],
      { encoding: 'utf8' }
    );
    assert.equal(passRun.status, 0);
    assert.match(passRun.stdout, /^## Guardrails/m);
    assert.match(passRun.stdout, /^Result: passed/m);
    const rulesSection = passRun.stdout.split('### Rules')[1].split('Result:')[0].trim().split(/\r?\n/).filter(Boolean);
    assert.equal(rulesSection.length, 3);
    assert.match(rulesSection[0], /^- passed \| required-text \| route: \* \| source: home page \|/);
    assert.match(rulesSection[2], /^- skipped \| editable-text \| route: \/ \| source: cms policy \|/);
    assert.equal(readFileSync(outPath, 'utf8'), passRun.stdout);

    // --json output
    const jsonRun = spawnSync(
      process.execPath,
      ['scripts/check-migration-guardrails.mjs', '--guardrails', invPath, '--captures', capDir, '--json'],
      { encoding: 'utf8' }
    );
    assert.equal(jsonRun.status, 0);
    const parsed = JSON.parse(jsonRun.stdout);
    assert.equal(parsed.passed, true);
    assert.equal(parsed.summary.skipped, 1);

    // Failing rule -> exit 1
    writeFileSync(
      invPath,
      JSON.stringify({
        version: 1,
        profile: 'static',
        routes: ['/'],
        rules: [{ id: 'missing-copy', type: 'required-text', route: '/', text: 'Nonexistent Phrase', source: 'brief' }],
      }),
      'utf8'
    );
    const failRun = spawnSync(
      process.execPath,
      ['scripts/check-migration-guardrails.mjs', '--guardrails', invPath, '--captures', capDir],
      { encoding: 'utf8' }
    );
    assert.equal(failRun.status, 1);
    assert.match(failRun.stdout, /^Result: failed/m);

    // Usage error -> exit 2
    const usageRun = spawnSync(
      process.execPath,
      ['scripts/check-migration-guardrails.mjs', '--guardrails', invPath],
      { encoding: 'utf8' }
    );
    assert.equal(usageRun.status, 2);
  });

  // Direct formatting sanity check
  const sampleInv = validateInventory({
    version: 1,
    profile: 'emdash',
    routes: ['/'],
    rules: [{ id: 'r1', type: 'required-text', route: '/', text: 'Hi', source: 'brief' }],
  });
  const report = formatGuardrailsReport({
    inventoryPath: 'audit/migration-guardrails.json',
    inventory: sampleInv,
    observationSource: 'http://localhost:4321',
    observations: [buildObservation('/', 'HTTP 200', '<p>Hi</p>', 'http://localhost:4321/')],
    results: [{ id: 'r1', type: 'required-text', route: '/', routes: ['/'], source: 'brief', status: 'passed', passed: true, observed: 1, failures: [], detail: 'ok' }],
    passed: true,
  });
  assert.match(report, /## Guardrails/);
});
