import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditHTMLIntegrity, auditBuildIntegrity } from '../scripts/audit-html-integrity.mjs';
import { snapshotSSR } from '../scripts/snapshot-ssr.mjs';
import devTools from '../scripts/dev-tools-integration.mjs';

function fixture(files, check) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'html-integrity-'));
  try {
    for (const [file, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), content);
    }
    return check(root);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test('HTML auditor resolves directory/file routes, queries, entities and cross-page encoded anchors', () => fixture({
  'index.html': '<link rel="canonical" href="https://example.com/"><a href="/about/?x=1&amp;y=2#caf%C3%A9">About</a><a href="file.pdf">File</a><a href="https://elsewhere.invalid/missing">External</a><a href="mailto:a@example.com">Mail</a>',
  'about/index.html': '<h1 id="café">About</h1><a href="../#top">Home</a>',
  'file.pdf': '',
}, root => {
  fs.appendFileSync(path.join(root, 'index.html'), '<h1 id="top">Home</h1>');
  const report = auditHTMLIntegrity(root);
  assert.deepEqual(report.errors, []); assert.equal(report.htmlFiles, 2);
  assert.ok(report.durationMs < 1000);
}));

test('HTML auditor catches 404s, same-origin absolute links and broken anchors', () => fixture({
  'index.html': '<link rel=canonical href="https://example.com/"><a href="/missing">Bad</a><a href="#absent">Bad</a><a href="https://example.com/missing">Bad</a><a href="/%xx">Invalid</a>',
}, root => {
  const errors = auditHTMLIntegrity(root).errors;
  assert.equal(errors.filter(e => e.rule === 'link').length, 3);
  assert.equal(errors.filter(e => e.rule === 'anchor').length, 1);
}));

test('HTML auditor flags a directory page linked without its trailing slash', () => fixture({
  'index.html': '<link rel=canonical href="https://example.com/"><a href="/about">No slash</a><a href="/about/">Slash</a><a href="/about/#team">Slash and fragment</a><a href="/notes">File page</a><a href="/file.pdf">File</a>',
  'about/index.html': '<h1 id="team">About</h1>',
  'notes.html': '<h1>Notes</h1>',
  'file.pdf': '',
}, root => {
  const errors = auditHTMLIntegrity(root).errors;
  assert.deepEqual(errors.map(e => [e.rule, e.message]), [['link-slash', 'Link without its trailing slash: /about (the page is about/index.html; static hosts redirect it)']]);
}));

test('HTML auditor checks delivered image metadata and ignores fake tags in raw text/comments', () => fixture({
  'index.html': `<!-- <img> --><script>const fake = '<img>';</script><style>/* <img> */</style><textarea><img></textarea>
    <img width=320 height=200 alt="Photo > sunrise"><img style="aspect-ratio: 4 / 3" alt=Photo><img width=20 height=10 alt="">
    <img alt=Missing><img width=20 height=10><img width=0 height=20 alt=Zero><img width=20 height=30 alt=" "><img style="aspect-ratio: 0" alt=Zero>`,
}, root => {
  const errors = auditHTMLIntegrity(root).errors;
  assert.equal(errors.filter(e => e.rule === 'image-dimensions').length, 3);
  assert.equal(errors.filter(e => e.rule === 'image-alt').length, 2);
  assert.ok(errors.some(e => e.rule === 'image-alt' && e.message.includes('alt=""')));
}));

test('HTML auditor validates JSON-LD syntax/context/types and canonical/OpenGraph URLs', () => fixture({
  'index.html': `<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"A & B"}</script>
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization"}]}</script>
    <script type="application/ld+json">{broken</script><script type="application/ld+json">{"name":"No schema"}</script>
    <link rel=canonical href="/relative"><meta property=og:url content="javascript:bad"><meta property=og:title content="">`,
}, root => {
  const errors = auditHTMLIntegrity(root).errors;
  assert.equal(errors.filter(e => e.rule === 'json-ld').length, 2);
  assert.equal(errors.filter(e => e.rule === 'canonical').length, 1);
  assert.equal(errors.filter(e => e.rule === 'opengraph').length, 2);
}));

test('HTML auditor rejects fixture/test output and runtime fixture routes without executing server code', () => fixture({
  'client/index.html': '', 'client/_styleguide/index.html': '', 'server/example.test.mjs': '', 'server/chunks/_styleguide_hash.mjs': '',
  '.starter-routes.json': JSON.stringify([{ route: '/_form-recovery', prerender: false }]),
}, root => {
  const report = auditHTMLIntegrity(root);
  assert.equal(report.valid, false); assert.equal(report.runtimeRoutes, 1);
  assert.ok(report.errors.some(e => e.file === 'server/example.test.mjs'));
  assert.ok(report.errors.some(e => e.file === 'server/chunks/_styleguide_hash.mjs'));
  assert.ok(report.errors.some(e => e.file === '/_form-recovery'));
}));

test('HTML audit CLI fails on missing builds, broken HTML and failed SSR instead of passing zero HTML', () => fixture({
  'server/entry.mjs': 'throw Error("Do not execute");',
}, root => {
  const cli = fileURLToPath(new URL('../scripts/audit-html-integrity.mjs', import.meta.url));
  const run = directory => spawnSync(process.execPath, [cli, directory], { encoding: 'utf8' });
  const empty = run(root); assert.equal(empty.status, 1); assert.doesNotMatch(empty.stdout, /HTML integrity: PASS/);
  fs.writeFileSync(path.join(root, 'index.html'), '<img>');
  assert.equal(run(root).status, 1);
  assert.equal(run(path.join(root, 'missing')).status, 1);
}));

const serverSource = `
import http from 'node:http';
const page = content => '<!doctype html><html><head><link rel="canonical" href="https://snapshot.example/"><script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage"}</script></head><body><main id="main">'+content+'</main></body></html>';
const server = http.createServer((req,res) => {
 const url = new URL(req.url,'http://localhost');
 if(url.pathname==='/legacy'){res.writeHead(301,{location:'/sample/'});res.end();return;}
 if(url.pathname.startsWith('/baseline-audit-missing-')){res.writeHead(302,{location:'/404'});res.end();return;}
 res.setHeader('content-type','text/html');
 if(url.pathname==='/')res.end(page('<a href="/sample/?view=full#detail">Sample</a><a href="/legacy#detail">Old</a><img width="120" height="80" alt="Sample">'+(process.env.SNAPSHOT_BROKEN ? '<a href="/missing">Broken</a><a href="#absent">Anchor</a><img alt="No dimensions"><script type="application/ld+json">broken</script>' : '')));
 else if(url.pathname==='/sample/')res.end(page('<h1 id="detail">Sample</h1><a href="../#main">Home</a>'));
 else{res.statusCode=404;res.end(page('<h1>Not found</h1><a href="#main">Skip</a><a href="/">Home</a>'));}
});
server.listen(Number(process.env.PORT),process.env.HOST,()=>console.log('Server listening on http://127.0.0.1:'+server.address().port));
process.on('SIGTERM',()=>{server.closeAllConnections();server.close(()=>process.exit());});
`;
async function serverFixture(source, check) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-ssr-'));
  try {
    const artifact = path.join(root, 'dist'); fs.mkdirSync(path.join(artifact, 'server'), { recursive: true });
    fs.writeFileSync(path.join(artifact, '.starter-build.json'), JSON.stringify({ version: 1, profile: 'release', deployable: true }));
    fs.writeFileSync(path.join(artifact, 'server/entry.mjs'), source);
    await check(root, artifact);
  } finally {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    assert.ok(path.basename(root).startsWith('baseline-ssr-'));
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('SSR snapshots capture and audit real responses, redirects, queries and 404 anchors below three seconds', () => serverFixture(serverSource, async (root, artifact) => {
  let child;
  const started = performance.now();
  const report = await auditBuildIntegrity(artifact, { cwd: root, onSpawn: process => { child = process; } });
  assert.equal(report.valid, true, JSON.stringify(report.errors));
  assert.ok(report.htmlFiles >= 3);
  assert.ok(fs.existsSync(path.join(report.ssr.directory, '.ssr-snapshot.json')));
  assert.ok(performance.now() - started < 3000);
  assert.ok(child.exitCode !== null || child.signalCode !== null, 'Server must have exited before returning');
  const manifest = JSON.parse(fs.readFileSync(path.join(report.ssr.directory, '.ssr-snapshot.json'), 'utf8'));
  assert.ok(manifest.resources.some(r => r.url === '/sample/?view=full' && r.status === 200));
  assert.ok(manifest.resources.some(r => r.status === 404 && r.file));
}));

test('SSR query samples can be seeded explicitly and discovered query pages can be status-only', () => serverFixture(serverSource.replace("res.end(page('<h1 id=\"detail\">Sample</h1><a href=\"../#main\">Home</a>'));", "res.end(page('<h1 id=\"detail\">Sample</h1><a href=\"../#main\">Home</a><a href=\"/sample/?view=nested\">Nested query</a>'));"), async (root, artifact) => {
  const report = await auditBuildIntegrity(artifact, { cwd: root, routes: ['/', '/sample/?view=cards'], queryLinkMode: 'status-only' });
  assert.equal(report.valid, true, JSON.stringify(report.errors));
  const manifest = JSON.parse(fs.readFileSync(path.join(report.ssr.directory, '.ssr-snapshot.json'), 'utf8'));
  assert.ok(manifest.resources.some(resource => resource.url === '/sample/?view=full' && resource.status === 200));
  assert.ok(manifest.resources.some(resource => resource.url === '/sample/?view=cards' && resource.status === 200));
  assert.ok(manifest.resources.some(resource => resource.url === '/sample/?view=nested' && resource.status === 200 && !resource.file));
  const cli = fileURLToPath(new URL('../scripts/audit-html-integrity.mjs', import.meta.url));
  const command = spawnSync(process.execPath, [cli, artifact, '--route', '/', '--route', '/sample/?view=cards', '--query-link-mode', 'status-only', '--timeout-ms', '10000'], { cwd: root, encoding: 'utf8' });
  assert.equal(command.status, 0, command.stderr);
}));

test('SSR audit detects rendered broken links, anchors, image dimensions and malformed JSON-LD', () => serverFixture(serverSource.replace('process.env.SNAPSHOT_BROKEN', 'true'), async (root, artifact) => {
  let child;
  const report = await auditBuildIntegrity(artifact, { cwd: root, onSpawn: process => { child = process; } });
  for (const rule of ['link', 'anchor', 'image-dimensions', 'json-ld']) assert.ok(report.errors.some(error => error.rule === rule), rule);
  assert.equal(report.valid, false);
  assert.ok(child.exitCode !== null || child.signalCode !== null);
  const entry = path.join(artifact, 'server/entry.mjs');
  fs.writeFileSync(entry, serverSource.replace("location:'/sample/'", "location:'/sample/#absent'"));
  const redirected = await auditBuildIntegrity(artifact, { cwd: root });
  assert.ok(redirected.errors.some(error => error.rule === 'anchor' && error.message.includes('/legacy#detail')), 'Redirect fragments override the incoming fragment');
}));

test('SSR finally kills a hung server on deadline and cleans signal listeners', () => serverFixture("process.on('SIGTERM',()=>{});setInterval(()=>{},1000);", async (root, artifact) => {
  const before = process.listenerCount('SIGTERM'); let child;
  const started = performance.now();
  await assert.rejects(snapshotSSR({ directory: artifact, cwd: root, timeoutMs: 300, onSpawn: process => { child = process; } }), /deadline/);
  assert.ok(child.exitCode !== null || child.signalCode !== null);
  assert.equal(process.listenerCount('SIGTERM'), before);
  assert.ok(performance.now() - started < 3000);
}));

test('SSR resource budgets keep the 64 default and expose a bounded larger CLI crawl without extending deadlines', () => serverFixture(serverSource.replace("'<a href=\"/sample/?view=full#detail\">Sample</a>", "Array.from({length:70},(_,i)=>'<a href=\"/sample/?item='+i+'\">Item</a>').join('')+'<a href=\"/sample/?view=full#detail\">Sample</a>"), async (root, artifact) => {
  await assert.rejects(snapshotSSR({directory:artifact,cwd:root}), /exceeds 64/);
  const report = await auditBuildIntegrity(artifact,{cwd:root,maxResources:160,timeoutMs:10000});
  assert.equal(report.valid,true); assert.ok(report.ssr.resources > 64);
  const cli=fileURLToPath(new URL('../scripts/audit-html-integrity.mjs',import.meta.url));
  const passed=spawnSync(process.execPath,[cli,artifact,'--max-resources','160','--timeout-ms','10000'],{cwd:root,encoding:'utf8'});
  assert.equal(passed.status,0,passed.stderr);
  for(const budget of [0,1,513,Infinity,1.5]) await assert.rejects(snapshotSSR({directory:artifact,cwd:root,maxResources:budget}),/resource budget/);
  for(const args of [['--max-resources','513'],['--max-resources','2','--max-resources','3'],['--max-resources','not-a-number']]) {
    const result=spawnSync(process.execPath,[cli,artifact,...args],{cwd:root,encoding:'utf8'}); assert.equal(result.status,1);
  }
}));

test('SSR finally kills the server on caller failure and refuses external redirects', () => serverFixture(serverSource.replace("location:'/sample/'", "location:'https://external.invalid/'"), async (root, artifact) => {
  let child;
  await assert.rejects(snapshotSSR({ directory: artifact, cwd: root, onSpawn: process => { child = process; } }), /External redirect/);
  assert.ok(child.exitCode !== null || child.signalCode !== null);
  await assert.rejects(snapshotSSR({ directory: artifact, cwd: root, onSpawn: process => { child = process; throw Error('caller failure'); } }), /caller failure/);
  assert.ok(child.exitCode !== null || child.signalCode !== null);
}));

test('SSR rejects a soft 404 instead of declaring successful error-page coverage', () => serverFixture(serverSource.replace('res.statusCode=404', 'res.statusCode=200'), async (root, artifact) => {
  let child;
  await assert.rejects(snapshotSSR({ directory: artifact, cwd: root, onSpawn: process => { child = process; } }), /error page with status 404/);
  assert.ok(child.exitCode !== null || child.signalCode !== null);
}));

test('SSR cancellation and streaming-body deadlines both terminate the server', () => serverFixture(`
import http from 'node:http';
const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/html'});res.flushHeaders();res.write('<html>');});
server.listen(Number(process.env.PORT),'127.0.0.1',()=>console.log('Server listening on http://127.0.0.1:'+server.address().port));
`, async (root, artifact) => {
  let child; const controller = new AbortController();
  await assert.rejects(snapshotSSR({ directory: artifact, cwd: root, signal: controller.signal, onSpawn: process => { child = process; controller.abort(Error('caller cancelled')); } }), /caller cancelled/);
  assert.ok(child.exitCode !== null || child.signalCode !== null);
  await assert.rejects(snapshotSSR({ directory: artifact, cwd: root, timeoutMs: 300, onSpawn: process => { child = process; } }), /deadline/);
  assert.ok(child.exitCode !== null || child.signalCode !== null);
}));

test('Astro resolved route metadata reaches the offline runtime leak guard', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'html-routes-'));
  try {
    const { hooks } = devTools();
    hooks['astro:config:done']({ config: { outDir: pathToFileURL(root + path.sep) } });
    hooks['astro:routes:resolved']({ routes: [{ pattern: '/_styleguide', isPrerendered: false }] });
    await hooks['astro:build:done']();
    const report = auditHTMLIntegrity(root);
    assert.equal(report.valid, false); assert.equal(report.runtimeRoutes, 1);
    assert.ok(report.errors.some(error => error.file === '/_styleguide'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('HTML auditor stays below one second on a 250-page generated site', () => fixture(
  Object.fromEntries(Array.from({ length: 250 }, (_, index) => [`page${index}.html`, `<h1 id=top>Page</h1><a href="page${(index + 1) % 250}.html#top">Next</a><img width=32 height=24 alt=Photo>`])),
  root => {
    const report = auditHTMLIntegrity(root);
    assert.deepEqual(report.errors, []); assert.equal(report.htmlFiles, 250);
    assert.ok(report.durationMs < 1000, `Audit took ${report.durationMs}ms`);
  },
));

test('HTML auditor ignores fake tags inside template/noscript/code/pre, exempts #top/text/state fragments, and checks llms.txt', () => fixture({
  'index.html': `<!doctype html><html><head><link rel="canonical" href="https://example.com/"><title>Quiet</title></head><body>
    <pre id="code-sample"><code><img src="/fake.png"><a href="/not-a-link">x</a><code>nested</code></code></pre>
    <template><a href="/template-link">x</a><img></template>
    <noscript><img src="/noscript.png"></noscript>
    <a href="#top">Top</a><a href="#:~:text=Quiet">Text</a><a href="#tab=two">State</a><a href="#code-sample">Code</a>
    </body></html>`,
  'llms.txt': '# Site\n\n- [Home](https://example.com/)\n- [Gone](https://example.com/missing/)\n',
}, root => {
  const errors = auditHTMLIntegrity(root).errors;
  assert.deepEqual(errors.map(e => [e.file, e.rule]), [['llms.txt', 'llms-link']]);
  assert.match(errors[0].message, /\/missing\//);
}));

test('HTML auditor flags leaked secrets, developer home paths and loopback origins in static output while allowing SSR capture origins', () => fixture({
  'index.html': '<!doctype html><html><head><title>Leak</title></head><body><a href="http://127.0.0.1:4321/preview">Local</a><p>C:\\Users\\alice\\project</p><p>https://box.example.ts.net</p><pre>npm_1234567890abcdefghijklmnopqrstuvwxyz</pre></body></html>',
}, root => {
  const errors = auditHTMLIntegrity(root).errors;
  assert.ok(errors.some(e => e.rule === 'origin-leak'));
  assert.equal(errors.filter(e => e.rule === 'secret-leak').length, 3);
  const ssrDir = fs.mkdtempSync(path.join(os.tmpdir(), 'html-leak-ssr-'));
  try {
    fs.writeFileSync(path.join(ssrDir, 'page-0.html'), '<!doctype html><html><head><title>SSR</title></head><body><a href="http://127.0.0.1:49999/">Home</a></body></html>');
    fs.writeFileSync(path.join(ssrDir, '.ssr-snapshot.json'), JSON.stringify({ version: 1, origin: 'http://127.0.0.1:49999', resources: [{ url: '/', status: 200, file: 'page-0.html' }] }));
    assert.deepEqual(auditHTMLIntegrity(ssrDir).errors, []);
  } finally { fs.rmSync(ssrDir, { recursive: true, force: true }); }
}));

test('HTML auditor inspects linked public stylesheets for undefined var(), skips unlinked vendor CSS and --vt-name, and supports SSR assetRoot', () => fixture({
  'index.html': '<!doctype html><html><head><title>CSS</title><link rel="stylesheet" href="/_astro/public.css"></head><body><div style="view-transition-name: var(--vt-name)">Hero</div></body></html>',
  '_astro/public.css': '.vt{view-transition-name:var(--vt-name)}.bad{color:var(--missing-brand)}.good{color:var(--ok-color, red)}',
  '_astro/admin-vendor.css': '.admin{height:var(--vendor-runtime)}',
}, root => {
  const errors = auditHTMLIntegrity(root).errors;
  assert.deepEqual(errors.map(e => [e.file, e.rule]), [['_astro/public.css', 'undefined-css-var']]);
  assert.match(errors[0].message, /--missing-brand/);

  const ssrDir = fs.mkdtempSync(path.join(os.tmpdir(), 'html-css-ssr-'));
  try {
    fs.writeFileSync(path.join(ssrDir, 'page-0.html'), '<!doctype html><html><head><title>SSR</title><link rel="stylesheet" href="/_astro/public.css"></head><body><a href="/">Home</a></body></html>');
    fs.writeFileSync(path.join(ssrDir, '.ssr-snapshot.json'), JSON.stringify({ version: 1, origin: 'http://127.0.0.1:49999', resources: [{ url: '/', status: 200, file: 'page-0.html' }] }));
    const ssrErrors = auditHTMLIntegrity(ssrDir, { assetRoot: root }).errors;
    assert.deepEqual(ssrErrors.map(e => [e.file, e.rule]), [['_astro/public.css', 'undefined-css-var']]);
  } finally { fs.rmSync(ssrDir, { recursive: true, force: true }); }
}));

test('HTML auditor flags editorial-absolute-link on own origin and preview hosts while allowing head tags and external links', () => fixture({
  'astro.config.mjs': "export default { site: 'https://example.org' };\n",
  'dist/index.html': `<!doctype html><html><head>
    <title>Home</title>
    <link rel="canonical" href="https://example.org/">
    <link rel="alternate" hreflang="fr" href="https://example.org/fr/">
    <link rel="sitemap" href="https://example.org/sitemap-index.xml">
    <meta property="og:url" content="https://example.org/">
  </head><body>
    <a href="/about/">Relative</a>
    <a href="https://partner.example.net/guide">External</a>
    <a href="mailto:hello@example.org">Mail</a>
    <code><a href="https://example.org/code">Code sample</a></code>
    <a href="https://example.org/about/">Own HTTPS</a>
    <a href="http://example.org/about/">Own HTTP</a>
    <a href="http://localhost:4321/about/">Localhost</a>
    <a href="http://127.0.0.1:4321/about/">Loopback IPv4</a>
    <a href="https://preview.example.workers.dev/about/">Workers preview</a>
    <a href="https://branch.example.pages.dev/about/">Pages preview</a>
  </body></html>`,
  'dist/about/index.html': '<!doctype html><html><head><title>About</title><link rel="canonical" href="https://example.org/about/"></head><body><h1>About</h1></body></html>',
}, root => {
  const errors = auditHTMLIntegrity(path.join(root, 'dist'), { cwd: root }).errors;
  const absoluteErrors = errors.filter(e => e.rule === 'editorial-absolute-link');
  assert.equal(absoluteErrors.length, 6, JSON.stringify(errors));
  assert.ok(absoluteErrors.some(e => e.message.includes('https://example.org/about/')));
  assert.ok(absoluteErrors.some(e => e.message.includes('http://example.org/about/')));
  assert.ok(absoluteErrors.some(e => e.message.includes('localhost:4321')));
  assert.ok(absoluteErrors.some(e => e.message.includes('127.0.0.1:4321')));
  assert.ok(absoluteErrors.some(e => e.message.includes('workers.dev')));
  assert.ok(absoluteErrors.some(e => e.message.includes('pages.dev')));
  // Head tags, external links, mailto, code snippets, and root-relative links are never flagged.
  assert.equal(errors.some(e => e.message.includes('partner.example.net')), false);
  assert.equal(errors.some(e => e.message.includes('sitemap-index.xml')), false);
  assert.equal(errors.some(e => e.message.includes('/fr/')), false);
  assert.equal(errors.some(e => e.message.includes('/code')), false);

  // Explicit siteUrl option works even without canonical or astro.config.mjs.
  const noCanonical = fs.mkdtempSync(path.join(os.tmpdir(), 'html-siteurl-'));
  try {
    fs.writeFileSync(path.join(noCanonical, 'index.html'), '<a href="https://custom.example.com/contact/">Contact</a><a href="/contact/">Clean</a>');
    fs.mkdirSync(path.join(noCanonical, 'contact'));
    fs.writeFileSync(path.join(noCanonical, 'contact/index.html'), '<h1>Contact</h1>');
    const flagged = auditHTMLIntegrity(noCanonical, { siteUrl: 'https://custom.example.com' }).errors;
    assert.deepEqual(flagged.map(e => e.rule), ['editorial-absolute-link']);
  } finally { fs.rmSync(noCanonical, { recursive: true, force: true }); }
}));

test('HTML auditor flags duplicate head metadata while ignoring inline SVG titles', () => fixture({
  'index.html': `<!doctype html><html><head>
    <title>One</title><title>Two</title>
    <meta name="description" content="First"><meta name="description" content="Second">
    <link rel="canonical" href="https://example.com/"><link rel="canonical" href="https://example.com/alt/">
    <meta name="robots" content="index, follow"><meta name="robots" content="noindex">
  </head><body></body></html>`,
  'clean/index.html': `<!doctype html><html><head>
    <title>Clean</title>
    <meta name="description" content="How to write a <title> tag safely">
    <link rel="canonical" href="https://example.com/clean/">
    <meta name="robots" content="index, follow">
  </head><body>
    <div data-snippet="<title>Not a real title</title>"></div>
    <template><template></template><title>Nested template title</title></template>
    <noscript><title>Noscript title</title></noscript>
    <svg><title>Icon A</title></svg>
    <svg><title>Icon B</title></svg>
  </body></html>`,
}, root => {
  const errors = auditHTMLIntegrity(root).errors;
  assert.deepEqual(
    errors.filter(e => e.file === 'index.html').map(e => e.rule).sort(),
    ['duplicate-canonical', 'duplicate-description', 'duplicate-robots', 'duplicate-title'],
  );
  assert.deepEqual(errors.filter(e => e.file === 'clean/index.html'), []);
}));

test('HTML auditor validates twitter:image and twitter:image:src use absolute HTTP(S) URLs', () => fixture({
  'index.html': `<!doctype html><html><head>
    <title>Card</title>
    <meta name="twitter:image" content="/relative.png">
    <meta name="twitter:image" content="//cdn.example.com/proto-rel.png">
    <meta name="twitter:image" content="data:image/png;base64,AAAA">
    <meta name="twitter:image" content="https://user:pass@example.com/cred.png">
    <meta property="twitter:image:src" content="javascript:alert(1)">
    <meta name="twitter:image" content="">
  </head><body></body></html>`,
  'ok/index.html': `<!doctype html><html><head>
    <title>Card OK</title>
    <meta name="twitter:image" content="https://example.com/share.jpg">
    <meta property="twitter:image:src" content="https://example.com/share-src.jpg">
  </head><body></body></html>`,
}, root => {
  const errors = auditHTMLIntegrity(root).errors;
  assert.equal(errors.filter(e => e.file === 'index.html' && e.rule === 'twitter-card').length, 6);
  assert.deepEqual(errors.filter(e => e.file === 'ok/index.html'), []);
}));
