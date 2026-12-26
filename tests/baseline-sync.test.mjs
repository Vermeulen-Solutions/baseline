import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { initProfile } from '../scripts/init-profile.mjs';
import { stageBaseline, applyBaseline } from '../scripts/sync-baseline.mjs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { profileSource } from './helpers/profile-source.mjs';

const fixtureSource = await profileSource();
const templateCache = new Map();
after(async () => {
  for (const dir of templateCache.values()) await fs.rm(dir, { recursive: true, force: true });
  await fixtureSource.dispose();
});
const source = pathToFileURL(fixtureSource.root + path.sep);
async function templateFor(profile) {
  if (!templateCache.has(profile)) {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), `baseline-sync-tpl-${profile}-`));
    await initProfile({ profile, out: path.join(temp, 'site'), sourceRoot: fixtureSource.root });
    templateCache.set(profile, temp);
  }
  return path.join(templateCache.get(profile), 'site');
}
async function fixture(run, profile = 'static') {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'baseline-sync-test-'));
  try {
    const root = path.join(temp, 'site');
    await fs.cp(await templateFor(profile), root, { recursive: true });
    await run(root);
  }
  finally { assert.equal(path.dirname(temp), path.resolve(os.tmpdir())); assert.ok(path.basename(temp).startsWith('baseline-sync-test-')); await fs.rm(temp, { recursive: true, force: true }); }
}
const readSource = transform => async relative => transform(relative, await fs.readFile(new URL(relative, source)));

test('bounded updates preserve adopted context, design and handoff even if misclassified as managed', () => fixture(async root => {
  const names = ['PRODUCT.md', 'PROJECT.md', 'DESIGN.md', 'HANDOFF.md'];
  const managedPath = path.join(root, '.baseline/managed-files.json'), managed = JSON.parse(await fs.readFile(managedPath, 'utf8'));
  for (const name of names) {
    const body = '# Site-owned ' + name + '\nExisting client decision evidence.\n';
    await fs.writeFile(path.join(root, name), body);
    managed.files[name] = { source: name, ownership: 'shared', sha256: createHash('sha256').update(body).digest('hex') };
  }
  await fs.writeFile(managedPath, JSON.stringify(managed));
  const originals = await Promise.all(names.map(name => fs.readFile(path.join(root, name))));
  const commit = 'f'.repeat(40), stage = await stageBaseline({ root, commit, readSource: async relative => {
    assert.ok(!names.includes(relative), 'Client context must never be fetched from upstream');
    const bytes = await fs.readFile(new URL(relative, source));
    return relative === 'scripts/inspect-project.mjs' ? Buffer.concat([bytes, Buffer.from('\n// shared update\n')]) : bytes;
  } });
  assert.ok(stage.entries.some(entry => entry.target === 'scripts/inspect-project.mjs'));
  assert.ok(!stage.entries.some(entry => names.includes(entry.target)));
  await applyBaseline({ root, commit });
  for (let i = 0; i < names.length; i++) assert.deepEqual(await fs.readFile(path.join(root, names[i])), originals[i]);
}));

test('older installed inventory preserves legacy primitives, calibrated tokens and Base until additive spacing migration', () => fixture(async root => {
  const commit = '1'.repeat(40), hash = value => createHash('sha256').update(value).digest('hex');
  const managedPath = path.join(root,'.baseline/managed-files.json');
  const managed = JSON.parse(await fs.readFile(managedPath,'utf8'));
  for (const target of ['src/lib/layout-style.ts','scripts/css-contracts.mjs','scripts/check-css-contracts.mjs','tests/css-contracts.test.mjs','tests/spacing-tokens.test.mjs']) {
    delete managed.files[target];await fs.unlink(path.join(root,target));
  }
  const packagePath=path.join(root,'package.json'), pkg=JSON.parse(await fs.readFile(packagePath,'utf8'));
  for(const name of ['postcss','postcss-selector-parser','astro-eslint-parser'])delete pkg.devDependencies[name];
  await fs.writeFile(packagePath,JSON.stringify(pkg));const originalPackage=await fs.readFile(packagePath);
  const originals={};
  for(const target of ['src/components/Section.astro','src/components/Container.astro','src/components/Grid.astro','scripts/design-system.mjs']) {
    // A historical-shape installation: no imports of the additive helper or parsers.
    const legacy=target.endsWith('.astro')?'---\nconst {class:className}=Astro.props;\n---\n<div class={className}><slot /></div>\n':'export const legacy = true;\n';
    await fs.writeFile(path.join(root,target),legacy);managed.files[target].sha256=hash(legacy);originals[target]=legacy;
  }
  const cssPath=path.join(root,'src/styles/global.css');let css=await fs.readFile(cssPath,'utf8');
  css=css.replace(/^\s*--layout-(?:section-padding|container-gap|content-gap|grid-gap):[^;]+;\s*$/gm,'');
  managed.files['src/styles/global.css'].sha256=hash(css);
  css+='\n/* Retain client density and palette */\n@layer base { :root { --client-calibration: 1; } }\n';await fs.writeFile(cssPath,css);
  const basePath=path.join(root,'src/layouts/Base.astro');const base=(await fs.readFile(basePath,'utf8')).replace(' spacingPolicy="automatic-v2"','');await fs.writeFile(basePath,base);
  await fs.writeFile(managedPath,JSON.stringify(managed));
  const beforeMembership=Object.keys(managed.files).sort();
  const stage=await stageBaseline({root,commit,readSource:readSource((file,bytes)=>file==='scripts/design-system.mjs'?Buffer.concat([bytes,Buffer.from("\nimport 'constructor';\n")]):bytes)});
  for(const target of Object.keys(originals))assert.ok(stage.entries.find(e=>e.target===target)?.migrationReasons.length,target);
  // Editable stage flags are not a bypass: apply recomputes from incoming bytes.
  const stagePath=path.join(root,`.baseline/updates/${commit}/stage.json`);for(const entry of stage.entries){entry.migrationReasons=[];entry.conflict=false;}await fs.writeFile(stagePath,JSON.stringify(stage));
  const result=await applyBaseline({root,commit});
  for(const [target,legacy]of Object.entries(originals)){assert.ok(result.conflicts.includes(target));assert.equal(await fs.readFile(path.join(root,target),'utf8'),legacy);}
  assert.match(result.migrations['scripts/design-system.mjs'].join('\n'),/Undeclared direct package: postcss/);
  assert.match(result.migrations['scripts/design-system.mjs'].join('\n'),/Undeclared direct package: constructor/,'Inherited object keys are not declared packages');
  assert.match(result.migrations['src/components/Section.astro'].join('\n'),/Missing local import/);
  assert.equal(await fs.readFile(cssPath,'utf8'),css);assert.equal(await fs.readFile(basePath,'utf8'),base);assert.deepEqual(await fs.readFile(packagePath),originalPackage);
  assert.deepEqual(Object.keys(JSON.parse(await fs.readFile(managedPath,'utf8')).files).sort(),beforeMembership);
}));
test('historical core-skill sites remain valid and cannot acquire uninstalled skills through bounded sync', () => fixture(async root => {
  const configPath = path.join(root, 'baseline.config.json');
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  config.skills = config.skills.filter(skill => !['site-migration', 'site-copy'].includes(skill));
  assert.equal(config.skills.length, 3);
  await fs.writeFile(configPath, JSON.stringify(config));
  const originalConfig = await fs.readFile(configPath);
  const managedPath = path.join(root, '.baseline/managed-files.json');
  const managed = JSON.parse(await fs.readFile(managedPath, 'utf8'));
  // Even a mistakenly retained managed record (synthetic historical canvas or excluded skill) must not widen installed skills.
  const syntheticTarget = '.agents/skills/penpot-site-design/SKILL.md';
  const migrationTarget = '.agents/skills/site-migration/SKILL.md';
  const copyTarget = '.agents/skills/site-copy/SKILL.md';
  await fs.mkdir(path.dirname(path.join(root, syntheticTarget)), { recursive: true });
  await fs.writeFile(path.join(root, syntheticTarget), '# historical canvas skill\n');
  managed.files[syntheticTarget] = { source: syntheticTarget, ownership: 'shared', sha256: createHash('sha256').update('# historical canvas skill\n').digest('hex') };
  await fs.writeFile(managedPath, JSON.stringify(managed));
  const originalManaged = await fs.readFile(managedPath);
  const originalSynthetic = await fs.readFile(path.join(root, syntheticTarget));
  const originalMigration = await fs.readFile(path.join(root, migrationTarget));
  const originalCopy = await fs.readFile(path.join(root, copyTarget));
  const commit = '2'.repeat(40);
  const stage = await stageBaseline({ root, commit, readSource: async relative => {
    assert.ok(!relative.startsWith('.agents/skills/penpot-site-design/'));
    assert.ok(!relative.startsWith('.agents/skills/site-migration/'), 'uninstalled skill must never be fetched');
    assert.ok(!relative.startsWith('.agents/skills/site-copy/'), 'uninstalled skill must never be fetched');
    return fs.readFile(new URL(relative, source));
  } });
  assert.equal(stage.entries.length, 0);
  assert.deepEqual(await fs.readFile(managedPath), originalManaged);
  for (const extraTarget of [syntheticTarget, migrationTarget, copyTarget]) {
    stage.entries.push({ target: extraTarget });
    await fs.writeFile(path.join(root, `.baseline/updates/${commit}/stage.json`), JSON.stringify(stage));
    await assert.rejects(applyBaseline({ root, commit }), /membership/);
    stage.entries.pop();
  }
  await fs.writeFile(path.join(root, `.baseline/updates/${commit}/stage.json`), JSON.stringify(stage));
  await applyBaseline({ root, commit });
  assert.deepEqual(await fs.readFile(configPath), originalConfig);
  assert.deepEqual(JSON.parse(await fs.readFile(managedPath, 'utf8')).files, JSON.parse(originalManaged).files);
  assert.deepEqual(await fs.readFile(path.join(root, syntheticTarget)), originalSynthetic);
  assert.deepEqual(await fs.readFile(path.join(root, migrationTarget)), originalMigration);
  assert.deepEqual(await fs.readFile(path.join(root, copyTarget)), originalCopy);
}));

test('profile sync stages shared changes and skills, preserves calibrated tokens and excludes client files and packages', () => fixture(async root => {
  const commit = 'a'.repeat(40);
  const local = '/* local calibration */\n';
  await fs.appendFile(path.join(root, 'src/styles/global.css'), local);
  const pkg = await fs.readFile(path.join(root, 'package.json'));
  const stage = await stageBaseline({ root, commit, readSource: readSource((file, bytes) => ['src/layouts/SiteShell.astro', 'src/styles/global.css', '.agents/skills/new-site-workflow/SKILL.md'].includes(file) ? Buffer.concat([bytes, Buffer.from('\n<!-- upstream revision -->\n')]) : bytes) });
  assert.equal(stage.entries.length, 3);
  assert.equal(stage.entries.filter(e => e.conflict).length, 1);
  const result = await applyBaseline({ root, commit });
  assert.deepEqual(result.conflicts, ['src/styles/global.css']);
  assert.equal(result.applied.length, 2);
  assert.ok((await fs.readFile(path.join(root, 'src/styles/global.css'), 'utf8')).endsWith(local));
  assert.deepEqual(await fs.readFile(path.join(root, 'package.json')), pkg);
  assert.ok(!stage.entries.some(e => /public\/admin|src\/pages|src\/content|src\/config|layouts\/Base|building-emdash/.test(e.target)));
}));
test('a managed file Git checked out with the other line endings is not a local change', () => fixture(async root => {
  const commit = 'c'.repeat(40);
  const file = '.agents/skills/new-site-workflow/SKILL.md';
  // The receipt records the generated bytes: LF from an LF checkout, CRLF from a core.autocrlf one.
  // Flip them either way, as Git does when it next touches the file.
  const generated = await fs.readFile(path.join(root, file), 'utf8');
  const lf = generated.replaceAll('\r\n', '\n');
  await fs.writeFile(path.join(root, file), generated.includes('\r\n') ? lf : lf.replaceAll('\n', '\r\n'));
  const stage = await stageBaseline({ root, commit, readSource: readSource((relative, bytes) => relative === file ? Buffer.concat([bytes, Buffer.from('\n<!-- upstream revision -->\n')]) : bytes) });
  assert.deepEqual(stage.entries.map(entry => [entry.target, entry.conflict]), [[file, false]]);
  const result = await applyBaseline({ root, commit });
  assert.deepEqual([result.applied, result.conflicts], [[file], []]);
  assert.match(await fs.readFile(path.join(root, file), 'utf8'), /upstream revision/);
}));
test('a managed file Baseline has since retired is reported, never deleted, and forgotten once the site removes it', () => fixture(async root => {
  const managedPath = path.join(root, '.baseline/managed-files.json');
  const managed = JSON.parse(await fs.readFile(managedPath, 'utf8'));
  const retiredTarget = Object.keys(managed.files).find(target => target.startsWith('scripts/') && managed.files[target].ownership === 'shared' && managed.files[target].source === target && !/emdash|sqlite|schema-budget/i.test(target));
  assert.ok(retiredTarget, 'a shared managed script');
  const updated = 'src/layouts/SiteShell.astro';
  const gone = async () => { throw Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' }); };
  const read = readSource((file, bytes) => file === updated ? Buffer.concat([bytes, Buffer.from('\n<!-- update -->\n')]) : bytes);
  const upstream = async relative => relative === retiredTarget ? gone() : read(relative);
  const kept = await fs.readFile(path.join(root, retiredTarget));

  const first = 'a1'.repeat(20);
  const stage = await stageBaseline({ root, commit: first, readSource: upstream });
  assert.deepEqual(stage.retired, [{ target: retiredTarget, source: retiredTarget, baseHash: managed.files[retiredTarget].sha256, present: true }]);
  assert.deepEqual(stage.entries.map(entry => entry.target), [updated], 'the rest of the update still stages');
  const result = await applyBaseline({ root, commit: first });
  assert.deepEqual(result.applied, [updated]);
  assert.deepEqual(result.retired, [{ target: retiredTarget, source: retiredTarget, present: true, record: 'kept' }]);
  assert.deepEqual(await fs.readFile(path.join(root, retiredTarget)), kept, 'bounded sync never deletes a site file');
  assert.ok(JSON.parse(await fs.readFile(managedPath, 'utf8')).files[retiredTarget], 'the record stays while the file does');

  // The owner removes the file as update:plan describes; the next update forgets the record.
  await fs.rm(path.join(root, retiredTarget));
  const second = 'b2'.repeat(20);
  assert.deepEqual((await stageBaseline({ root, commit: second, readSource: upstream })).retired.map(item => item.present), [false]);
  assert.deepEqual((await applyBaseline({ root, commit: second })).retired, [{ target: retiredTarget, source: retiredTarget, present: false, record: 'removed' }]);
  assert.equal(JSON.parse(await fs.readFile(managedPath, 'utf8')).files[retiredTarget], undefined);
  const third = 'c3'.repeat(20);
  assert.deepEqual((await stageBaseline({ root, commit: third, readSource: upstream })).retired, []);
  assert.equal((await applyBaseline({ root, commit: third })).retired, undefined);

  // A forged retired item cannot reach past installed membership.
  const fourth = 'd4'.repeat(20);
  await stageBaseline({ root, commit: fourth, readSource: upstream });
  const stagePath = path.join(root, `.baseline/updates/${fourth}/stage.json`);
  const forged = JSON.parse(await fs.readFile(stagePath, 'utf8'));
  forged.retired = [{ target: 'src/pages/index.astro', source: 'src/pages/index.astro', baseHash: 'f'.repeat(64) }];
  await fs.writeFile(stagePath, JSON.stringify(forged));
  await assert.rejects(applyBaseline({ root, commit: fourth }), /membership/);
}));
test('GitHub 404 marks a retired source; other upstream failures still stop staging', () => fixture(async root => {
  const managed = JSON.parse(await fs.readFile(path.join(root, '.baseline/managed-files.json'), 'utf8'));
  const retiredTarget = Object.keys(managed.files).find(target => target.startsWith('scripts/') && managed.files[target].ownership === 'shared' && managed.files[target].source === target && !/emdash|sqlite|schema-budget/i.test(target));
  const fetch = globalThis.fetch;
  const respond = status => async url => {
    const file = url.slice(url.indexOf('/', 'https://raw.githubusercontent.com/Vermeulen-Solutions/baseline/'.length) + 1);
    if (file === retiredTarget) return new Response('', { status });
    return new Response(await fs.readFile(new URL(file, source)));
  };
  try {
    globalThis.fetch = respond(404);
    assert.deepEqual((await stageBaseline({ root, commit: 'e5'.repeat(20) })).retired.map(item => item.target), [retiredTarget]);
    globalThis.fetch = respond(500);
    await assert.rejects(stageBaseline({ root, commit: 'f6'.repeat(20) }), /HTTP 500/);
  } finally { globalThis.fetch = fetch; }
}));
test('sync refuses changed local files and altered staged payloads before any writes', () => fixture(async root => {
  const commit = 'b'.repeat(40), target = 'src/layouts/SiteShell.astro';
  await stageBaseline({ root, commit, readSource: readSource((file, bytes) => file === target ? Buffer.concat([bytes, Buffer.from('\n<!-- update -->')]) : bytes) });
  const initial = await fs.readFile(path.join(root, target));
  await fs.appendFile(path.join(root, target), 'local');
  await assert.rejects(applyBaseline({ root, commit }), /changed after staging/);
  await fs.writeFile(path.join(root, target), initial);
  await fs.appendFile(path.join(root, `.baseline/updates/${commit}/files/${target}`), 'tamper');
  await assert.rejects(applyBaseline({ root, commit }), /Staged bytes changed/);
  assert.deepEqual(await fs.readFile(path.join(root, target)), initial);
}));
test('sync rejects mutable refs, traversal and attempts to exceed installed membership', () => fixture(async root => {
  await assert.rejects(stageBaseline({ root, commit: 'main' }), /immutable/);
  const commit = 'c'.repeat(40);
  await stageBaseline({ root, commit, readSource: readSource((file, bytes) => bytes) });
  const stagePath = path.join(root, `.baseline/updates/${commit}/stage.json`);
  const stage = JSON.parse(await fs.readFile(stagePath, 'utf8'));
  stage.entries.push({ target: '.agents/skills/building-emdash-site/SKILL.md' });
  await fs.writeFile(stagePath, JSON.stringify(stage));
  await assert.rejects(applyBaseline({ root, commit }), /membership/);
  stage.entries[0].target = '../outside'; await fs.writeFile(stagePath, JSON.stringify(stage));
  await assert.rejects(applyBaseline({ root, commit }), /Unsafe/);
}));
for (const profile of ['static', 'static-sveltia']) for (const repository of ['https://github.com/Vermeulen-Solutions/baseline', 'https://github.com/Vermeulen-Solutions/emdash-baseline']) {
test(`${profile} sync accepts ${repository.split('/').at(-1)} provenance and fetches only canonical immutable URLs`, () => fixture(async root => {
  const configPath = path.join(root, 'baseline.config.json');
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  config.source.repository = repository;
  await fs.writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
  const originalConfig = await fs.readFile(configPath);
  const fetch = globalThis.fetch;
  const commit = 'd'.repeat(40);
  const prefix = `https://raw.githubusercontent.com/Vermeulen-Solutions/baseline/${commit}/`;
  const target = 'src/layouts/SiteShell.astro';
  const initial = await fs.readFile(path.join(root, target));
  const incoming = Buffer.concat([initial, Buffer.from('\n<!-- shared update -->\n')]);
  let calls = 0;
  try {
    globalThis.fetch = async url => {
      assert.ok(url.startsWith(prefix)); calls++;
      const file = url.slice(prefix.length);
      return new Response(file === target ? incoming : await fs.readFile(new URL(file, source)));
    };
    const stage = await stageBaseline({ root, commit });
    assert.ok(calls > 50); assert.equal(stage.entries.length, 1);
  } finally { globalThis.fetch = fetch; }
  assert.deepEqual((await applyBaseline({ root, commit })).applied, [target]);
  assert.deepEqual(await fs.readFile(path.join(root, target)), incoming);
  assert.deepEqual(await fs.readFile(configPath), originalConfig, 'historical provenance is preserved');
  const linked = path.join(root, '.baseline/updates', 'e'.repeat(40));
  await fs.symlink(path.join(root, 'src'), linked, process.platform === 'win32' ? 'junction' : 'dir');
  try { await assert.rejects(stageBaseline({ root, commit: 'e'.repeat(40) }), /Symlinked/); }
  finally { await fs.unlink(linked); }
}, profile));
}

test('sync rejects lookalike upstream identities before fetching or staging', () => fixture(async root => {
  const configPath = path.join(root, 'baseline.config.json');
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  const fetch = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async () => { calls++; throw new Error('must not fetch'); };
    for (const repository of ['https://github.com/other/baseline', 'https://example.invalid/Vermeulen-Solutions/baseline', ...['baseline', 'emdash-baseline'].flatMap(name => ['.git', '/', '?ref=main', '#main', '-fork'].map(suffix => `https://github.com/Vermeulen-Solutions/${name}${suffix}`))]) {
      config.source.repository = repository;
      await fs.writeFile(configPath, JSON.stringify(config));
      await assert.rejects(stageBaseline({ root, commit: 'f'.repeat(40) }), /requires a generated static Platform Profile/);
    }
    assert.equal(calls, 0);
    await assert.rejects(fs.stat(path.join(root, '.baseline/updates')), { code: 'ENOENT' });
  } finally { globalThis.fetch = fetch; }
}));

test('sync discovers newly linked reference files inside installed skills, ignores uninstalled skills and preserves local conflicts', () => fixture(async root => {
  const commit = '7'.repeat(40);
  const skillFile = '.agents/skills/new-site-workflow/SKILL.md';
  const addedRef = '.agents/skills/new-site-workflow/references/added-guide.md';
  const addedExample = '.agents/skills/new-site-workflow/examples/added-contrast.md';
  const chainedRef = '.agents/skills/new-site-workflow/references/chained-template.md';
  const conflictRef = '.agents/skills/new-site-workflow/references/existing-local.md';
  const uninstalledRef = '.agents/skills/building-emdash-site/references/should-skip.md';
  const addedBytes = Buffer.from('# Added guide\nSee [template](chained-template.md) and [conflict](existing-local.md).\n');
  const addedExampleBytes = Buffer.from('# Added contrast\nGood vs Bad pair.\n');
  const chainedBytes = Buffer.from('# Chained template\n');
  const upstreamConflict = Buffer.from('# Upstream version\n');
  const localConflict = Buffer.from('# Local site note\n');
  await fs.writeFile(path.join(root, conflictRef), localConflict);

  const stage = await stageBaseline({
    root,
    commit,
    readSource: async relative => {
      if (relative === uninstalledRef) throw new Error('uninstalled skill must never be fetched');
      if (relative === addedRef) return addedBytes;
      if (relative === addedExample) return addedExampleBytes;
      if (relative === chainedRef) return chainedBytes;
      if (relative === conflictRef) return upstreamConflict;
      const bytes = await fs.readFile(new URL(relative, source));
      if (relative === skillFile) {
        return Buffer.concat([bytes, Buffer.from('\nSee [added](references/added-guide.md), `examples/added-contrast.md`, and [skip](../building-emdash-site/references/should-skip.md).\n')]);
      }
      return bytes;
    },
  });

  const byTarget = Object.fromEntries(stage.entries.map(e => [e.target, e]));
  assert.equal(byTarget[addedRef]?.added, true);
  assert.equal(byTarget[addedRef]?.conflict, false);
  assert.equal(byTarget[addedExample]?.added, true);
  assert.equal(byTarget[addedExample]?.conflict, false);
  assert.equal(byTarget[chainedRef]?.added, true);
  assert.equal(byTarget[chainedRef]?.conflict, false);
  assert.equal(byTarget[conflictRef]?.added, true);
  assert.equal(byTarget[conflictRef]?.conflict, true);
  assert.equal(byTarget[uninstalledRef], undefined);

  const result = await applyBaseline({ root, commit });
  assert.ok(result.applied.includes(skillFile));
  assert.ok(result.applied.includes(addedRef));
  assert.ok(result.applied.includes(addedExample));
  assert.ok(result.applied.includes(chainedRef));
  assert.deepEqual(result.conflicts, [conflictRef]);
  assert.deepEqual(await fs.readFile(path.join(root, addedRef)), addedBytes);
  assert.deepEqual(await fs.readFile(path.join(root, addedExample)), addedExampleBytes);
  assert.deepEqual(await fs.readFile(path.join(root, chainedRef)), chainedBytes);
  assert.deepEqual(await fs.readFile(path.join(root, conflictRef)), localConflict);
  const managed = JSON.parse(await fs.readFile(path.join(root, '.baseline/managed-files.json'), 'utf8')).files;
  assert.equal(managed[addedRef]?.ownership, 'shared');
  assert.equal(managed[addedRef]?.lastUpdateCommit, commit);
  assert.equal(managed[addedExample]?.ownership, 'shared');
  assert.equal(managed[chainedRef]?.ownership, 'shared');
  assert.equal(managed[conflictRef], undefined);

  // A forged added entry targeting a non-skill or uninstalled path is rejected before any write.
  const badCommit = '8'.repeat(40);
  await stageBaseline({ root, commit: badCommit, readSource: readSource((_, bytes) => bytes) });
  const stagePath = path.join(root, `.baseline/updates/${badCommit}/stage.json`);
  const forged = JSON.parse(await fs.readFile(stagePath, 'utf8'));
  forged.entries.push({ target: uninstalledRef, source: uninstalledRef, baseHash: null, currentHash: null, incomingHash: 'a'.repeat(64), added: true });
  await fs.writeFile(stagePath, JSON.stringify(forged));
  await assert.rejects(applyBaseline({ root, commit: badCommit }), /membership/);
}));

test('existing static site reports moved workflow copy files as retired until site-copy is adopted in baseline.config.json', () => fixture(async root => {
  const configPath = path.join(root, 'baseline.config.json');
  const managedPath = path.join(root, '.baseline/managed-files.json');
  const hash = value => createHash('sha256').update(value).digest('hex');

  // Simulate a pre-site-copy generated site: no site-copy installed, legacy workflow copy refs present.
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  config.skills = config.skills.filter(skill => skill !== 'site-copy');
  await fs.writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
  await fs.rm(path.join(root, '.agents/skills/site-copy'), { recursive: true, force: true });

  const managed = JSON.parse(await fs.readFile(managedPath, 'utf8'));
  for (const key of Object.keys(managed.files)) {
    if (key.startsWith('.agents/skills/site-copy/')) delete managed.files[key];
  }
  const legacyFiles = {
    '.agents/skills/new-site-workflow/references/copywriting.md': '# Legacy copywriting\n',
    '.agents/skills/new-site-workflow/references/copy-voice.md': '# Legacy copy voice\n',
  };
  for (const [rel, text] of Object.entries(legacyFiles)) {
    await fs.writeFile(path.join(root, rel), text);
    managed.files[rel] = { source: rel, ownership: 'shared', sha256: hash(text) };
  }
  const workflowSkill = '.agents/skills/new-site-workflow/SKILL.md';
  const oldWorkflow = '# Old workflow\nSee [copywriting](references/copywriting.md).\n';
  await fs.writeFile(path.join(root, workflowSkill), oldWorkflow);
  managed.files[workflowSkill].sha256 = hash(oldWorkflow);
  await fs.writeFile(managedPath, JSON.stringify(managed, null, 2) + '\n');

  // Step 1: Before adopting site-copy, moved files are reported retired (kept on disk) and site-copy is never fetched.
  const beforeCommit = '9a'.repeat(20);
  const beforeStage = await stageBaseline({
    root,
    commit: beforeCommit,
    readSource: async relative => {
      assert.ok(!relative.startsWith('.agents/skills/site-copy/'), 'unadopted site-copy must not be fetched');
      return fs.readFile(new URL(relative, source));
    },
  });
  assert.deepEqual(beforeStage.retired.map(item => item.target).sort(), Object.keys(legacyFiles).sort());
  const beforeApply = await applyBaseline({ root, commit: beforeCommit });
  assert.deepEqual(beforeApply.retired.map(item => [item.target, item.present, item.record]).sort(), [
    ['.agents/skills/new-site-workflow/references/copy-voice.md', true, 'kept'],
    ['.agents/skills/new-site-workflow/references/copywriting.md', true, 'kept'],
  ]);
  for (const [rel, text] of Object.entries(legacyFiles)) {
    assert.equal(await fs.readFile(path.join(root, rel), 'utf8'), text);
  }
  await assert.rejects(fs.stat(path.join(root, '.agents/skills/site-copy/SKILL.md')), { code: 'ENOENT' });

  // Step 2: Owner opts into site-copy in baseline.config.json and removes retired legacy files.
  config.skills.push('site-copy');
  await fs.writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
  for (const rel of Object.keys(legacyFiles)) await fs.rm(path.join(root, rel));

  const adoptCommit = '9b'.repeat(20);
  const adoptStage = await stageBaseline({
    root,
    commit: adoptCommit,
    readSource: async relative => fs.readFile(new URL(relative, source)),
  });
  assert.ok(adoptStage.entries.some(e => e.target === '.agents/skills/site-copy/SKILL.md' && e.added === true));
  assert.ok(adoptStage.entries.some(e => e.target === '.agents/skills/site-copy/references/copy-voice.md' && e.added === true));
  assert.ok(adoptStage.entries.some(e => e.target === '.agents/skills/site-copy/agents/openai.yaml' && e.added === true && e.conflict === false));
  const adoptApply = await applyBaseline({ root, commit: adoptCommit });
  assert.ok(adoptApply.applied.includes('.agents/skills/site-copy/SKILL.md'));
  assert.ok(adoptApply.applied.includes('.agents/skills/site-copy/references/copy-voice.md'));
  assert.ok(adoptApply.applied.includes('.agents/skills/site-copy/agents/openai.yaml'));
  assert.deepEqual(
    await fs.readFile(path.join(root, '.agents/skills/site-copy/agents/openai.yaml')),
    await fs.readFile(new URL('.agents/skills/site-copy/agents/openai.yaml', source)),
  );
  assert.deepEqual(adoptApply.retired.map(item => [item.target, item.present, item.record]).sort(), [
    ['.agents/skills/new-site-workflow/references/copy-voice.md', false, 'removed'],
    ['.agents/skills/new-site-workflow/references/copywriting.md', false, 'removed'],
  ]);
  const finalManaged = JSON.parse(await fs.readFile(managedPath, 'utf8')).files;
  assert.equal(finalManaged['.agents/skills/site-copy/SKILL.md']?.ownership, 'shared');
  assert.equal(finalManaged['.agents/skills/site-copy/references/copy-voice.md']?.ownership, 'shared');
  assert.equal(finalManaged['.agents/skills/site-copy/agents/openai.yaml']?.ownership, 'shared');
  assert.equal(finalManaged['.agents/skills/new-site-workflow/references/copywriting.md'], undefined);
  assert.equal(finalManaged['.agents/skills/new-site-workflow/references/copy-voice.md'], undefined);
}));

test('sibling agents/openai.yaml discovery skips missing upstream metadata and preserves local conflicts', () => fixture(async root => {
  const managedPath = path.join(root, '.baseline/managed-files.json');
  const managed = JSON.parse(await fs.readFile(managedPath, 'utf8'));
  const yamlTarget = '.agents/skills/site-copy/agents/openai.yaml';
  delete managed.files[yamlTarget];
  await fs.rm(path.join(root, yamlTarget), { force: true });
  await fs.writeFile(managedPath, JSON.stringify(managed, null, 2) + '\n');

  // Case 1: Upstream has no agents/openai.yaml (returns null / 404); staging succeeds cleanly without adding it.
  const absentCommit = '9c'.repeat(20);
  const absentStage = await stageBaseline({
    root,
    commit: absentCommit,
    readSource: async relative => (relative === yamlTarget ? null : fs.readFile(new URL(relative, source))),
  });
  assert.equal(absentStage.entries.find(e => e.target === yamlTarget), undefined);

  // Case 2: Local unmanaged agents/openai.yaml differs from upstream; staging flags conflict and apply preserves local file.
  const localYaml = 'interface:\n  display_name: Custom Local Copy Skill\n';
  await fs.mkdir(path.dirname(path.join(root, yamlTarget)), { recursive: true });
  await fs.writeFile(path.join(root, yamlTarget), localYaml);
  const conflictCommit = '9d'.repeat(20);
  const conflictStage = await stageBaseline({
    root,
    commit: conflictCommit,
    readSource: async relative => fs.readFile(new URL(relative, source)),
  });
  const conflictEntry = conflictStage.entries.find(e => e.target === yamlTarget);
  assert.equal(conflictEntry?.added, true);
  assert.equal(conflictEntry?.conflict, true);
  const conflictApply = await applyBaseline({ root, commit: conflictCommit });
  assert.deepEqual(conflictApply.conflicts, [yamlTarget]);
  assert.equal(await fs.readFile(path.join(root, yamlTarget), 'utf8'), localYaml);
  assert.equal(JSON.parse(await fs.readFile(managedPath, 'utf8')).files[yamlTarget], undefined);

  // Case 3: Local unmanaged agents/openai.yaml already matches upstream (even with CRLF); adopted cleanly.
  const upstreamYaml = await fs.readFile(new URL(yamlTarget, source), 'utf8');
  await fs.writeFile(path.join(root, yamlTarget), upstreamYaml.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n'));
  const matchingCommit = '9e'.repeat(20);
  const matchingStage = await stageBaseline({
    root,
    commit: matchingCommit,
    readSource: async relative => fs.readFile(new URL(relative, source)),
  });
  const matchingEntry = matchingStage.entries.find(e => e.target === yamlTarget);
  assert.equal(matchingEntry?.added, true);
  assert.equal(matchingEntry?.conflict, false);
  const matchingApply = await applyBaseline({ root, commit: matchingCommit });
  assert.ok(matchingApply.applied.includes(yamlTarget));
  assert.equal(JSON.parse(await fs.readFile(managedPath, 'utf8')).files[yamlTarget]?.ownership, 'shared');
}));

test('opting into an unlinked skill in baseline.config.json discovers SKILL.md, agents/openai.yaml and linked references', () => fixture(async root => {
  const configPath = path.join(root, 'baseline.config.json');
  const managedPath = path.join(root, '.baseline/managed-files.json');

  // Simulate an older static site generated before site-migration existed.
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  config.skills = config.skills.filter(skill => skill !== 'site-migration');
  await fs.writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
  await fs.rm(path.join(root, '.agents/skills/site-migration'), { recursive: true, force: true });
  const managed = JSON.parse(await fs.readFile(managedPath, 'utf8'));
  for (const key of Object.keys(managed.files)) {
    if (key.startsWith('.agents/skills/site-migration/')) delete managed.files[key];
  }
  await fs.writeFile(managedPath, JSON.stringify(managed, null, 2) + '\n');

  // Before opt-in: site-migration is never fetched.
  const beforeCommit = '9f'.repeat(20);
  const beforeStage = await stageBaseline({
    root,
    commit: beforeCommit,
    readSource: async relative => {
      assert.ok(!relative.startsWith('.agents/skills/site-migration/'), 'unopted skill must not be fetched');
      return fs.readFile(new URL(relative, source));
    },
  });
  assert.equal(beforeStage.entries.filter(e => e.target.startsWith('.agents/skills/site-migration/')).length, 0);

  // After opt-in: SKILL.md, sibling agents/openai.yaml, and linked references are discovered even without inbound Markdown links.
  config.skills.push('site-migration');
  await fs.writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
  const afterCommit = 'a0'.repeat(20);
  const afterStage = await stageBaseline({
    root,
    commit: afterCommit,
    readSource: async relative => fs.readFile(new URL(relative, source)),
  });
  const stagedMigration = afterStage.entries.filter(e => e.target.startsWith('.agents/skills/site-migration/')).map(e => e.target).sort();
  assert.ok(stagedMigration.includes('.agents/skills/site-migration/SKILL.md'));
  assert.ok(stagedMigration.includes('.agents/skills/site-migration/agents/openai.yaml'));
  assert.ok(stagedMigration.includes('.agents/skills/site-migration/references/platforms.md'));
  assert.ok(stagedMigration.includes('.agents/skills/site-migration/references/rendered-guardrails.md'));
  const afterApply = await applyBaseline({ root, commit: afterCommit });
  for (const expectedTarget of [
    '.agents/skills/site-migration/SKILL.md',
    '.agents/skills/site-migration/agents/openai.yaml',
    '.agents/skills/site-migration/references/platforms.md',
  ]) {
    assert.ok(afterApply.applied.includes(expectedTarget), expectedTarget);
    assert.equal(JSON.parse(await fs.readFile(managedPath, 'utf8')).files[expectedTarget]?.ownership, 'shared');
  }
}));
