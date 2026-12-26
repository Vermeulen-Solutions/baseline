import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { apply, candidates, missingImports, plan } from '../scripts/site-files.mjs';

const headCache = new Map();
const head = file => {
  if (!headCache.has(file)) headCache.set(file, execFileSync('git', ['show', `HEAD:${file}`]));
  return headCache.get(file);
};
const inventory = JSON.parse(head('profiles/file-inventory.json').toString('utf8'));

test('candidates are the shipped code files the site does not own', () => {
  const emdash = candidates(inventory, 'emdash').map(entry => entry.target);
  const staticEntries = candidates(inventory, 'static'), statics = staticEntries.map(entry => entry.target);
  assert.ok(emdash.includes('src/components/Form.astro'));
  assert.ok(statics.includes('src/components/Form.astro'));
  for (const list of [emdash, statics]) {
    assert.ok(!list.includes('src/layouts/Base.astro'), 'the site wrapper stays with the site');
    assert.ok(!list.some(file => /^src\/(?:pages|content|config|styles)\/|^\.agents\//.test(file)));
  }
  assert.ok(!staticEntries.some(entry => inventory.files[entry.source].disposition === 'emdash-only'), 'no EmDash-only sources on a static site');
});

test('imports the site lacks block an adoption', () => {
  const has = file => file === 'src/lib/present.ts';
  assert.deepEqual(missingImports('src/components/X.astro', Buffer.from("import a from '../lib/present.ts';\nimport b from '../lib/absent';\nimport c from 'astro:assets';\nimport d from '@scope/pkg/sub';\n"), has, new Set()), ['local ../lib/absent', 'package @scope/pkg']);
  assert.deepEqual(missingImports('README.md', Buffer.from("import x from 'y'"), has, new Set()), []);
  // Comments and test strings are not imports; dynamic and side-effect imports are.
  const source = "/** @param {import('../lib/typed.js').T} t */\n// import gone from './gone';\nconst pattern = /from '\\.\\.\\/lib'/;\nassert.match(text, /import x from 'fixture'/);\nimport './side-effect.css';\nconst lazy = await import('./lazy.ts');\n";
  assert.deepEqual(missingImports('src/lib/X.ts', Buffer.from(source), () => false, new Set()), ['local ./side-effect.css', 'local ./lazy.ts']);
});

test('a site file is current, behind, edited or missing, and only untouched files are replaced', () => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'site-files-'));
  try {
    const pkg = JSON.parse(head('package.json').toString('utf8'));
    fs.writeFileSync(path.join(site, 'package.json'), JSON.stringify({ dependencies: { emdash: pkg.dependencies.emdash, ...pkg.dependencies }, devDependencies: pkg.devDependencies }));
    const write = (file, bytes) => { fs.mkdirSync(path.dirname(path.join(site, file)), { recursive: true }); fs.writeFileSync(path.join(site, file), bytes); };
    // current (with CRLF line endings), edited, and behind (a version Baseline once committed).
    write('src/lib/opening-hours.ts', head('src/lib/opening-hours.ts').toString('utf8').replaceAll('\n', '\r\n'));
    write('src/lib/consent.ts', '// my own consent\n');
    write('src/lib/form-transport.ts', head('src/lib/form-transport.ts'));
    const older = execFileSync('git', ['log', '--format=%H', '-2', '--', 'src/components/Form.astro']).toString().trim().split('\n')[1];
    write('src/components/Form.astro', execFileSync('git', ['show', `${older}:src/components/Form.astro`]));
    // A static site's sync:baseline record of a managed file it is about to receive, and of one it keeps.
    write('.baseline/managed-files.json', JSON.stringify({ files: { 'src/components/Form.astro': { source: 'src/components/Form.astro', sha256: 'old', ownership: 'shared' }, 'src/lib/consent.ts': { source: 'src/lib/consent.ts', sha256: 'mine', ownership: 'shared' } } }));
    const result = plan(site, { files: ['src/components/Form.astro', 'src/components/Hours.astro', 'src/lib/consent.ts'] });
    const status = Object.fromEntries(result.entries.map(entry => [entry.target, entry.status]));
    assert.equal(status['src/lib/opening-hours.ts'], 'current');
    assert.equal(status['src/lib/consent.ts'], 'edited');
    assert.equal(status['src/components/Form.astro'], 'behind');
    assert.equal(status['src/components/Hours.astro'], 'missing');
    assert.deepEqual(result.adopting, ['src/components/Form.astro', 'src/components/Hours.astro']);
    const written = apply(result);
    assert.deepEqual(written, ['src/components/Form.astro', 'src/components/Hours.astro']);
    assert.ok(fs.readFileSync(path.join(site, 'src/components/Form.astro')).equals(head('src/components/Form.astro')));
    assert.equal(fs.readFileSync(path.join(site, 'src/lib/consent.ts'), 'utf8'), '// my own consent\n', 'an edited file is never replaced');
    const short = result.commit.slice(0, 12);
    assert.ok(fs.existsSync(path.join(site, '.baseline/incoming', short, 'src/lib/consent.ts')), 'Baseline\'s version is written beside it');
    assert.ok(fs.existsSync(path.join(site, '.baseline/backups', short, 'src/components/Form.astro')), 'the replaced original is kept');
    const receipt = JSON.parse(fs.readFileSync(path.join(site, '.baseline/owned-files.json'), 'utf8'));
    assert.deepEqual(Object.keys(receipt.files).sort(), ['src/components/Form.astro', 'src/components/Hours.astro', 'src/lib/form-transport.ts', 'src/lib/opening-hours.ts']);
    assert.equal(receipt.baseline.commit, result.commit);
    const managed = JSON.parse(fs.readFileSync(path.join(site, '.baseline/managed-files.json'), 'utf8')).files;
    assert.equal(managed['src/components/Form.astro'].sha256, receipt.files['src/components/Form.astro'].sha256, 'sync:baseline sees the update as current, not as a local edit');
    assert.equal(managed['src/components/Form.astro'].lastUpdateCommit, result.commit);
    assert.equal(managed['src/lib/consent.ts'].sha256, 'mine', 'a file site:files did not write keeps its record');
    // A recorded file the site never touched is behind even when Baseline never committed those bytes.
    receipt.files['src/lib/consent.ts'] = { source: 'src/lib/consent.ts', sha256: createHash('sha256').update('// my own consent\n').digest('hex'), commit: result.commit };
    fs.writeFileSync(path.join(site, '.baseline/owned-files.json'), JSON.stringify(receipt));
    assert.equal(plan(site).entries.find(entry => entry.target === 'src/lib/consent.ts').status, 'behind');
    assert.throws(() => plan(site, { files: ['src/pages/index.astro'] }), /Not a Baseline-owned code file/);
  } finally { fs.rmSync(site, { recursive: true, force: true }); }
});

test('--files adopts exactly the named files and leaves other behind files alone', () => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'site-files-'));
  try {
    const pkg = JSON.parse(head('package.json').toString('utf8'));
    fs.writeFileSync(path.join(site, 'package.json'), JSON.stringify({ dependencies: { emdash: pkg.dependencies.emdash, ...pkg.dependencies }, devDependencies: pkg.devDependencies }));
    const write = (file, bytes) => { fs.mkdirSync(path.dirname(path.join(site, file)), { recursive: true }); fs.writeFileSync(path.join(site, file), bytes); };
    const older = file => execFileSync('git', ['show', `${execFileSync('git', ['log', '--format=%H', '-2', '--', file]).toString().trim().split('\n')[1]}:${file}`]);
    // Two behind files and an edited one, as on a full Baseline fork.
    write('src/lib/form-transport.ts', older('src/lib/form-transport.ts'));
    write('src/lib/reading-time.ts', older('src/lib/reading-time.ts'));
    write('src/lib/consent.ts', '// my own consent\n');
    const status = result => Object.fromEntries(result.entries.map(entry => [entry.target, entry.status]));
    assert.deepEqual(plan(site).adopting, ['src/lib/form-transport.ts', 'src/lib/reading-time.ts'], 'without --files every behind file is adopted');
    const result = plan(site, { files: ['src/lib/form-transport.ts'] });
    assert.equal(status(result)['src/lib/reading-time.ts'], 'behind');
    assert.deepEqual(result.adopting, ['src/lib/form-transport.ts']);
    assert.deepEqual(apply(result), ['src/lib/form-transport.ts']);
    assert.ok(fs.readFileSync(path.join(site, 'src/lib/form-transport.ts')).equals(head('src/lib/form-transport.ts')), 'the named behind file is replaced');
    assert.ok(fs.readFileSync(path.join(site, 'src/lib/reading-time.ts')).equals(older('src/lib/reading-time.ts')), 'a behind file that is not named stays untouched');
    const short = result.commit.slice(0, 12);
    assert.ok(!fs.existsSync(path.join(site, '.baseline/backups', short, 'src/lib/reading-time.ts')));
    assert.ok(!fs.existsSync(path.join(site, '.baseline/incoming', short, 'src/lib/consent.ts')), 'an edited file that is not named gets no incoming copy');
    const receipt = JSON.parse(fs.readFileSync(path.join(site, '.baseline/owned-files.json'), 'utf8'));
    assert.ok(!('src/lib/reading-time.ts' in receipt.files));
    // A named file whose new dependency is missing stays blocked until the dependency is named too.
    const blocked = plan(site, { files: ['src/components/Hours.astro'] });
    assert.equal(status(blocked)['src/components/Hours.astro'], 'blocked');
    assert.deepEqual(blocked.entries.find(entry => entry.target === 'src/components/Hours.astro').needs, ['local ../lib/opening-hours']);
    assert.deepEqual(blocked.adopting, []);
    assert.deepEqual(plan(site, { files: ['src/components/Hours.astro', 'src/lib/opening-hours.ts'] }).adopting, ['src/components/Hours.astro', 'src/lib/opening-hours.ts']);
  } finally { fs.rmSync(site, { recursive: true, force: true }); }
});

test('without --files, behind scripts transitively adopt missing Baseline-owned scripts/lib siblings', () => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'site-files-'));
  try {
    const pkg = JSON.parse(head('package.json').toString('utf8'));
    fs.writeFileSync(path.join(site, 'package.json'), JSON.stringify({ dependencies: pkg.dependencies, devDependencies: pkg.devDependencies }));
    const write = (file, bytes) => { fs.mkdirSync(path.dirname(path.join(site, file)), { recursive: true }); fs.writeFileSync(path.join(site, file), bytes); };
    const older = file => execFileSync('git', ['show', `${execFileSync('git', ['log', '--format=%H', '-2', '--', file]).toString().trim().split('\n')[1]}:${file}`]);
    write('scripts/audit-ui.mjs', older('scripts/audit-ui.mjs'));
    write('scripts/capture-routes.mjs', head('scripts/capture-routes.mjs'));
    const result = plan(site);
    assert.ok(result.adopting.includes('scripts/audit-ui.mjs'));
    assert.ok(result.adopting.includes('scripts/lib/audit-ui-rules.mjs'));
    assert.equal(result.entries.find(entry => entry.target === 'scripts/audit-ui.mjs').status, 'behind');
    const written = apply(result);
    assert.ok(written.includes('scripts/audit-ui.mjs'));
    assert.ok(written.includes('scripts/lib/audit-ui-rules.mjs'));
    assert.ok(fs.readFileSync(path.join(site, 'scripts/lib/audit-ui-rules.mjs')).equals(head('scripts/lib/audit-ui-rules.mjs')));
  } finally { fs.rmSync(site, { recursive: true, force: true }); }
});
