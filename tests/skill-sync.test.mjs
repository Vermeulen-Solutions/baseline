import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { sources, inventory, hash, review, stageSync, applySync, recoverSync } from '../scripts/skill-sync.mjs';
import { readLauncherVersion, syncImpeccable } from '../scripts/sync-impeccable-skill.mjs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('skill staging detects same-commit drift, extras and missing skills; failed apply restores originals', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-sync-test-'));
  try {
    const config = sources.emdash, files = {};
    for (const name of config.skills) {
      files[name + '/SKILL.md'] = { bytes: Buffer.from('# upstream\n'), mode: '100644' };
      await fs.mkdir(path.join(root, '.agents', 'skills', name), { recursive: true });
      await fs.writeFile(path.join(root, '.agents', 'skills', name, 'SKILL.md'), '# upstream\r\n');
    }
    const original = await inventory(path.join(root, '.agents', 'skills'), config.skills);
    await fs.mkdir(path.join(root, '.emdash'));
    const candidate = { commitSha: 'a'.repeat(40), files };
    await fs.writeFile(path.join(root, '.emdash', config.manifest), JSON.stringify({ commitSha: candidate.commitSha, files: original }));
    assert.equal((await review(root, config, candidate)).status, 'current');
    await fs.writeFile(path.join(root, '.agents', 'skills', config.skills[0], 'SKILL.md'), '# local policy\n');
    await fs.writeFile(path.join(root, '.agents', 'skills', config.skills[1], 'extra.md'), 'local addition');
    await fs.unlink(path.join(root, '.agents', 'skills', config.skills[2], 'SKILL.md'));
    const before = await inventory(path.join(root, '.agents', 'skills'), config.skills);
    const report = await review(root, config, candidate);
    assert.equal(report.status, 'local-drift'); assert.equal(report.conflicts.length, 3);
    const id = await stageSync(root, 'emdash', config, candidate, report);
    await assert.rejects(applySync(root, 'emdash', id), /reviewed exact-path/);
    assert.deepEqual(await inventory(path.join(root, '.agents', 'skills'), config.skills), before);
    const resolution = { reviewSha256: hash(await fs.readFile(path.join(root, '.emdash', 'skill-sync', id, 'review.json'))), replacePaths: report.conflicts };
    await assert.rejects(applySync(root, 'emdash', id, resolution, { afterBackup(skill) { if (skill === config.skills[1]) throw Error('simulated interruption'); } }), /simulated interruption/);
    assert.deepEqual(await inventory(path.join(root, '.agents', 'skills'), config.skills), before);
    const nextId = await stageSync(root, 'emdash', config, candidate, report);
    resolution.reviewSha256 = hash(await fs.readFile(path.join(root, '.emdash', 'skill-sync', nextId, 'review.json')));
    await applySync(root, 'emdash', nextId, resolution);
    assert.deepEqual(await inventory(path.join(root, '.agents', 'skills'), config.skills), original);
    assert.equal(await fs.readFile(path.join(root, '.emdash', 'skill-sync', nextId, 'backup', config.skills[1], 'extra.md'), 'utf8'), 'local addition');
    assert.equal((await review(root, config, candidate)).status, 'current');
  } finally { assert.equal(path.dirname(root), path.resolve(os.tmpdir())); assert.ok(path.basename(root).startsWith('emdash-sync-test-')); await fs.rm(root, { recursive: true, force: true }); }
});

test('a killed skill apply leaves a recoverable journal and binary corruption is detected', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-sync-test-'));
  try {
    const config = sources.emdash;
    for (const skill of config.skills) { await fs.mkdir(path.join(root, '.agents', 'skills', skill), { recursive: true }); await fs.writeFile(path.join(root, '.agents', 'skills', skill, 'SKILL.md'), 'old'); }
    await fs.writeFile(path.join(root, '.agents', 'skills', config.skills[0], 'binary'), Buffer.from([0xff]));
    const before = await inventory(path.join(root, '.agents', 'skills'), config.skills);
    await fs.writeFile(path.join(root, '.agents', 'skills', config.skills[0], 'binary'), Buffer.from([0xfe]));
    assert.notEqual((await inventory(path.join(root, '.agents', 'skills'), config.skills))[config.skills[0] + '/binary'], before[config.skills[0] + '/binary']);
    await fs.writeFile(path.join(root, '.agents', 'skills', config.skills[0], 'binary'), Buffer.from([0xff]));
    const candidate = { commitSha: 'c'.repeat(40), files: Object.fromEntries(config.skills.map(skill => [skill + '/SKILL.md', { bytes: Buffer.from('new'), mode: '100644' }])) };
    const report = await review(root, config, candidate), id = await stageSync(root, 'emdash', config, candidate, report);
    const resolution = { reviewSha256: hash(await fs.readFile(path.join(root, '.emdash', 'skill-sync', id, 'review.json'))), replacePaths: report.conflicts };
    const code = `import {applySync} from ${JSON.stringify(new URL('../scripts/skill-sync.mjs', import.meta.url).href)}; await applySync(process.argv[1], 'emdash', process.argv[2], JSON.parse(process.argv[3]), {afterBackup(skill){if(skill==='creating-plugins')process.exit(99)}});`;
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', code, root, id, JSON.stringify(resolution)], { encoding: 'utf8' });
    assert.equal(child.status, 99, child.stderr);
    // This test owns the exited child and its entire temporary workspace.
    await fs.unlink(path.join(root, '.emdash', 'skill-sync.lock'));
    await recoverSync(root, 'emdash', id);
    assert.deepEqual(await inventory(path.join(root, '.agents', 'skills'), config.skills), before);
  } finally { assert.equal(path.dirname(root), path.resolve(os.tmpdir())); assert.ok(path.basename(root).startsWith('emdash-sync-test-')); await fs.rm(root, { recursive: true, force: true }); }
});

test('site skill inventory stages references without replacing existing local site guidance', async () => {
  assert.ok(sources.site.skills.includes('site-migration'));
  assert.ok(sources.site.skills.includes('astro-site-design'));
  assert.ok(sources.site.skills.includes('site-art-direction'));
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-sync-test-'));
  try {
    const config = sources.site;
    const existing = '.agents/skills/site-art-direction/SKILL.md';
    await fs.mkdir(path.dirname(path.join(root, existing)), { recursive: true });
    await fs.writeFile(path.join(root, existing), '# Locally calibrated direction\n');
    const before = await inventory(path.join(root, '.agents', 'skills'), config.skills);
    const files = Object.fromEntries(config.skills.map(name => [name + '/SKILL.md', { bytes: Buffer.from('# Incoming\n'), mode: '100644' }]));
    files['site-art-direction/references/design-iteration.md'] = { bytes: Buffer.from('# Design iteration\n'), mode: '100644' };
    files['astro-site-design/references/native-platform.md'] = { bytes: Buffer.from('# Native platform\n'), mode: '100644' };
    const candidate = { commitSha: 'c'.repeat(40), files };
    const report = await review(root, config, candidate);
    assert.deepEqual(report.conflicts, ['site-art-direction/SKILL.md']);
    const id = await stageSync(root, 'site', config, candidate, report);
    assert.deepEqual(await inventory(path.join(root, '.agents', 'skills'), config.skills), before);
    assert.equal(await fs.readFile(path.join(root, '.emdash/skill-sync', id, 'incoming/site-art-direction/references/design-iteration.md'), 'utf8'), '# Design iteration\n');
    assert.equal(await fs.readFile(path.join(root, '.emdash/skill-sync', id, 'incoming/astro-site-design/references/native-platform.md'), 'utf8'), '# Native platform\n');
    await assert.rejects(applySync(root, 'site', id), /conflict|resolution/i);
    assert.deepEqual(await inventory(path.join(root, '.agents', 'skills'), config.skills), before);
  } finally { assert.equal(path.dirname(root), path.resolve(os.tmpdir())); assert.ok(path.basename(root).startsWith('emdash-sync-test-')); await fs.rm(root, { recursive: true, force: true }); }
});

test('skill apply refuses post-review edits and symlinks; managed distribution includes content modeling', async () => {
  assert.equal(sources.site.repository, 'Vermeulen-Solutions/baseline');
  assert.ok(sources.site.skills.includes('emdash-content-modeling'));
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-sync-test-'));
  try {
    const config = sources.emdash;
    await fs.mkdir(path.join(root, '.agents', 'skills'), { recursive: true });
    const candidate = { commitSha: 'b'.repeat(40), files: Object.fromEntries(config.skills.map(name => [name + '/SKILL.md', { bytes: Buffer.from('new'), mode: '100644' }])) };
    const report = await review(root, config, candidate), id = await stageSync(root, 'emdash', config, candidate, report);
    await fs.mkdir(path.join(root, '.agents', 'skills', config.skills[0]));
    await fs.writeFile(path.join(root, '.agents', 'skills', config.skills[0], 'SKILL.md'), 'new local work');
    await assert.rejects(applySync(root, 'emdash', id), /changed since review/);
    await fs.symlink(path.join(root, '.agents', 'skills'), path.join(root, '.agents', 'skills', 'link'), process.platform === 'win32' ? 'junction' : 'dir');
    await assert.rejects(inventory(path.join(root, '.agents', 'skills'), ['link']), /Symlinks/);
    await fs.unlink(path.join(root, '.agents', 'skills', 'link'));
  } finally { assert.equal(path.dirname(root), path.resolve(os.tmpdir())); assert.ok(path.basename(root).startsWith('emdash-sync-test-')); await fs.rm(root, { recursive: true, force: true }); }
});

test('a locked skill directory is retried, then rolled back with a clear cause, and the same stage applies afterwards', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-sync-test-'));
  try {
    const config = sources.emdash, files = {};
    for (const name of config.skills) {
      files[name + '/SKILL.md'] = { bytes: Buffer.from('# upstream v2\n'), mode: '100644' };
      await fs.mkdir(path.join(root, '.agents', 'skills', name), { recursive: true });
      await fs.writeFile(path.join(root, '.agents', 'skills', name, 'SKILL.md'), '# upstream v1\n');
    }
    await fs.mkdir(path.join(root, '.emdash'));
    const before = await inventory(path.join(root, '.agents', 'skills'), config.skills);
    await fs.writeFile(path.join(root, '.emdash', config.manifest), JSON.stringify({ commitSha: 'd'.repeat(40), files: before }));
    const candidate = { commitSha: 'e'.repeat(40), files };
    const report = await review(root, config, candidate);
    assert.deepEqual(report.conflicts, []);
    const id = await stageSync(root, 'emdash', config, candidate, report);
    const locked = () => Object.assign(Error('EPERM: operation not permitted, rename'), { code: 'EPERM' });

    // A lock that never clears (a running dev server watching the directory).
    let attempts = 0;
    const persistent = { rename: async (from, to) => { if (from.endsWith(config.skills[1]) && !from.includes('incoming')) { attempts++; throw locked(); } return fs.rename(from, to); } };
    await assert.rejects(applySync(root, 'emdash', id, null, persistent), error => error.code === 'EPERM' && /running dev server/.test(error.message) && error.message.includes(`--apply ${id}`));
    assert.equal(attempts, 5, 'retried before giving up');
    assert.deepEqual(await inventory(path.join(root, '.agents', 'skills'), config.skills), before, 'every change rolled back');
    assert.equal(JSON.parse(await fs.readFile(path.join(root, '.emdash', 'skill-sync', id, 'journal.json'), 'utf8')).state, 'rolled-back');

    // A transient lock clears after one retry; the same stage now applies without restaging.
    let failedOnce = false;
    const transient = { rename: async (from, to) => { if (!failedOnce && from.endsWith(config.skills[0]) && !from.includes('incoming')) { failedOnce = true; throw locked(); } return fs.rename(from, to); } };
    assert.equal((await applySync(root, 'emdash', id, null, transient)).status, 'applied');
    assert.equal(failedOnce, true);
    assert.equal((await review(root, config, candidate)).status, 'current');
    await assert.rejects(applySync(root, 'emdash', id), /already applied/);
  } finally { assert.equal(path.dirname(root), path.resolve(os.tmpdir())); assert.ok(path.basename(root).startsWith('emdash-sync-test-')); await fs.rm(root, { recursive: true, force: true }); }
});

test('optional bundled skills bootstrap fresh checkouts without widening an existing ownership receipt', async () => {
  const { memberSkills } = await import('../scripts/skill-sync.mjs');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-sync-test-'));
  sources.site.bundledOptionalSkills.push('optional-extra-skill');
  try {
    assert.ok(!(await memberSkills(root, 'site')).includes('optional-extra-skill'));
    const skill = path.join(root, '.agents/skills/optional-extra-skill');
    await fs.mkdir(skill, { recursive: true });
    await fs.writeFile(path.join(skill, 'SKILL.md'), '# Local bundled guidance\n');
    assert.ok((await memberSkills(root, 'site')).includes('optional-extra-skill'), 'fresh checkout discovers its bundled skill');
    await fs.mkdir(path.join(root, '.emdash'));
    const receipt = path.join(root, '.emdash/site-skills.json');
    await fs.writeFile(receipt, JSON.stringify({ skills: sources.site.skills }));
    assert.ok(!(await memberSkills(root, 'site')).includes('optional-extra-skill'), 'an old receipt wins over an unrecorded local folder');
    await fs.writeFile(receipt, JSON.stringify({ files: {} }));
    assert.ok(!(await memberSkills(root, 'site')).includes('optional-extra-skill'), 'a receipt without a skill array is not a fresh checkout');
    await fs.writeFile(receipt, JSON.stringify({ skills: [...sources.site.skills, 'optional-extra-skill'] }));
    assert.ok((await memberSkills(root, 'site')).includes('optional-extra-skill'), 'explicit recorded adoption remains managed');
  } finally {
    sources.site.bundledOptionalSkills.pop();
    assert.ok(path.basename(root).startsWith('emdash-sync-test-'));
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('stage offers uninstalled upstream skills, explicit adoption persists and helper drift is reported', async () => {
  const { runSync, memberSkills } = await import('../scripts/skill-sync.mjs');
  const { createHash } = await import('node:crypto');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-sync-test-'));
  try {
    const sha = 'd'.repeat(40), blob = bytes => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    const upstreamHelper = Buffer.from('// upstream helper\n');
    const files = Object.fromEntries([...sources.site.skills, 'optional-extra-skill'].map(name => [`.agents/skills/${name}/SKILL.md`, Buffer.from(`# ${name}\n`)]));
    files['scripts/skill-sync.mjs'] = upstreamHelper;
    const tree = [...[...sources.site.skills, 'optional-extra-skill', 'building-emdash-site', 'baseline-review-loop'].map(name => ({ path: `.agents/skills/${name}`, type: 'tree' })),
      ...Object.entries(files).map(([p, bytes]) => ({ path: p, type: 'blob', mode: '100644', sha: blob(bytes) }))];
    const request = async url => {
      if (url.includes('/commits/')) return new Response(JSON.stringify({ sha }));
      if (url.includes('/git/trees/')) return new Response(JSON.stringify({ tree, truncated: false }));
      const p = url.split(`/${sha}/`)[1];
      return files[p] ? new Response(files[p]) : new Response('missing', { status: 404 });
    };
    await fs.mkdir(path.join(root, 'scripts'), { recursive: true });
    await fs.mkdir(path.join(root, '.agents', 'skills'), { recursive: true });
    await fs.writeFile(path.join(root, 'scripts', 'skill-sync.mjs'), '// older local helper\r\n');
    const check = await runSync(root, 'site', ['--check', '--ref', sha], request);
    assert.deepEqual(check.notInstalled, ['optional-extra-skill'], 'mirrored EmDash and maintainer-only skills are not offered as site skills');
    assert.equal(check.helper.status, 'differs');
    await assert.rejects(runSync(root, 'site', ['--stage', '--stage'], request), /repeated option/);
    await assert.rejects(runSync(root, 'site', ['--apply', 'x', '--add-skill', 'optional-extra-skill'], request), /only valid with --stage/);
    await assert.rejects(runSync(root, 'site', ['--stage', '--add-skill', '../escape'], request), /Invalid skill name/);
    const staged = await runSync(root, 'site', ['--stage', '--ref', sha, '--add-skill', 'optional-extra-skill'], request);
    assert.deepEqual(staged.added, ['optional-extra-skill']);
    await applySync(root, 'site', staged.stageId);
    assert.equal(await fs.readFile(path.join(root, '.agents', 'skills', 'optional-extra-skill', 'SKILL.md'), 'utf8'), '# optional-extra-skill\n');
    assert.ok((await memberSkills(root, 'site')).includes('optional-extra-skill'), 'added skill stays managed for later syncs');
    await fs.writeFile(path.join(root, 'scripts', 'skill-sync.mjs'), upstreamHelper.toString().replace('\n', '\r\n'));
    const again = await runSync(root, 'site', ['--check', '--ref', sha], request);
    assert.equal(again.status, 'current'); assert.equal(again.helper.status, 'current', 'CRLF checkout of the same helper counts as current');
    assert.deepEqual(again.notInstalled, [], 'an empty list is reported, so an absent field means an older helper');
    const elsewhere = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-sync-test-'));
    try {
      const remote = await runSync(elsewhere, 'site', ['--check', '--ref', sha, '--root', root], request);
      assert.equal(remote.mutation, false); assert.equal(remote.helper.status, 'current', '--root checks the named site, not the checkout running the helper');
      await assert.rejects(runSync(elsewhere, 'site', ['--stage', '--root', root], request), /only valid with --check/);
    } finally { await fs.rm(elsewhere, { recursive: true, force: true }); }
  } finally { assert.ok(path.basename(root).startsWith('emdash-sync-test-')); await fs.rm(root, { recursive: true, force: true }); }
});

test('apply keeps CRLF line endings of installed text files and lists new skill files in a carried profile manifest', async () => {
  const { matchLineEndings, updateProfileManifest } = await import('../scripts/skill-sync.mjs');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-sync-test-'));
  try {
    const incoming = path.join(root, 'incoming', 'demo'), target = path.join(root, 'target', 'demo');
    await fs.mkdir(path.join(incoming, 'references'), { recursive: true }); await fs.mkdir(path.join(target, 'references'), { recursive: true });
    await fs.writeFile(path.join(target, 'SKILL.md'), 'old\r\nlines\r\n');
    await fs.writeFile(path.join(target, 'references', 'lf.md'), 'kept lf\n');
    await fs.writeFile(path.join(incoming, 'SKILL.md'), 'new\nlines\n');
    await fs.writeFile(path.join(incoming, 'references', 'lf.md'), 'still lf\n');
    await fs.writeFile(path.join(incoming, 'references', 'added.md'), 'added\n');
    await fs.writeFile(path.join(incoming, 'icon.bin'), Buffer.from([0, 13, 10, 1]));
    assert.equal(await matchLineEndings(incoming, target), 1);
    assert.equal(await fs.readFile(path.join(incoming, 'SKILL.md'), 'utf8'), 'new\r\nlines\r\n');
    assert.equal(await fs.readFile(path.join(incoming, 'references', 'lf.md'), 'utf8'), 'still lf\n', 'LF files stay LF');
    assert.equal(await fs.readFile(path.join(incoming, 'references', 'added.md'), 'utf8'), 'added\n', 'new files keep upstream bytes');
    assert.deepEqual([...await fs.readFile(path.join(incoming, 'icon.bin'))], [0, 13, 10, 1], 'binary files are untouched');
    assert.equal(hash('x\r\ny'), hash('x\r\ny'));

    assert.deepEqual(await updateProfileManifest(root, ['demo'], {}), [], 'sites without profile manifests are untouched');
    await fs.mkdir(path.join(root, 'profiles', 'manifests'), { recursive: true });
    const manifest = path.join(root, 'profiles', 'manifests', 'shared.json');
    await fs.writeFile(manifest, JSON.stringify({ files: [], skillFiles: ['.agents/skills/demo/SKILL.md'] }, null, 2).replaceAll('\n', '\r\n') + '\r\n');
    const added = await updateProfileManifest(root, ['demo', 'other'], { 'demo/SKILL.md': 'h', 'demo/references/added.md': 'h', 'other/SKILL.md': 'h' });
    assert.deepEqual(added, ['.agents/skills/demo/references/added.md'], 'only skills the manifest already ships gain files');
    const written = await fs.readFile(manifest, 'utf8');
    assert.ok(written.includes('\r\n'), 'manifest line endings are kept');
    assert.deepEqual(JSON.parse(written).skillFiles, ['.agents/skills/demo/SKILL.md', '.agents/skills/demo/references/added.md']);
  } finally { assert.ok(path.basename(root).startsWith('emdash-sync-test-')); await fs.rm(root, { recursive: true, force: true }); }
});

test('impeccable provenance records the launcher version from the synced snapshot', async () => {
  assert.equal(readLauncherVersion({ 'impeccable/scripts/VERSION': { bytes: Buffer.from('0.1.20\n') } }), '0.1.20');
  assert.equal(readLauncherVersion({ 'impeccable/scripts/VERSION': { bytes: Buffer.from('not-a-version') } }), null);
  assert.equal(readLauncherVersion({}), null, 'a snapshot without scripts/VERSION reports no launcher version');

  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-impeccable-test-'));
  try {
    await fs.mkdir(path.join(root, '.emdash'), { recursive: true });
    await fs.mkdir(path.join(root, '.agents', 'skills', 'impeccable'), { recursive: true });
    await fs.writeFile(path.join(root, '.emdash', 'impeccable-source.json'), JSON.stringify({ formatVersion: 1, declaredSkillVersion: '4.8.0', launcherVersion: '0.1.5', upstreamCommitSha: 'a'.repeat(40) }));
    const skillMd = '---\nname: impeccable\n---\n';
    const candidate = {
      commitSha: 'b'.repeat(40),
      files: {
        'impeccable/SKILL.md': { bytes: Buffer.from(skillMd), mode: '100644' },
        'impeccable/scripts/VERSION': { bytes: Buffer.from('0.1.20\n'), mode: '100644' },
        'impeccable/reference/new-file.md': { bytes: Buffer.from('new\n'), mode: '100644' }
      }
    };
    await fs.mkdir(path.join(root, 'profiles', 'manifests'), { recursive: true });
    await fs.writeFile(path.join(root, 'profiles', 'manifests', 'shared.json'), JSON.stringify({ skillFiles: ['.agents/skills/impeccable/SKILL.md', '.agents/skills/impeccable/scripts/VERSION'] }));
    const result = await syncImpeccable(root, { candidate, version: '4.8.1' });
    assert.deepEqual(result.profileManifestAdded, ['.agents/skills/impeccable/reference/new-file.md'], 'a file new in the release is listed for static profiles');
    const shared = JSON.parse(await fs.readFile(path.join(root, 'profiles', 'manifests', 'shared.json'), 'utf8'));
    assert.ok(shared.skillFiles.includes('.agents/skills/impeccable/reference/new-file.md'));
    const source = JSON.parse(await fs.readFile(path.join(root, '.emdash', 'impeccable-source.json'), 'utf8'));
    const provenance = JSON.parse(await fs.readFile(path.join(root, '.agents', 'skills', 'impeccable', 'PROVENANCE.json'), 'utf8'));
    assert.equal(source.launcherVersion, '0.1.20', 'a carried-over launcher version is replaced by the synced VERSION');
    assert.equal(source.declaredSkillVersion, '4.8.1');
    assert.equal(source.upstreamCommitSha, 'b'.repeat(40));
    assert.equal(source.skillSha256, createHash('sha256').update(skillMd).digest('hex'));
    assert.deepEqual(provenance, source, 'PROVENANCE.json mirrors the recorded source');
  } finally { assert.ok(path.basename(root).startsWith('emdash-impeccable-test-')); await fs.rm(root, { recursive: true, force: true }); }
});

test('in a site, Impeccable comes with the site skills and its record follows the applied provenance', async () => {
  const { recordImpeccableSource } = await import('../scripts/skill-sync.mjs');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'emdash-impeccable-site-'));
  try {
    await fs.mkdir(path.join(root, '.agents', 'skills', 'impeccable'), { recursive: true });
    await fs.mkdir(path.join(root, '.emdash'), { recursive: true });
    const record = { formatVersion: 1, declaredSkillVersion: '4.9.2', upstreamCommitSha: 'c'.repeat(40) };
    await fs.writeFile(path.join(root, '.agents', 'skills', 'impeccable', 'PROVENANCE.json'), JSON.stringify(record, null, 2).replaceAll('\n', '\r\n') + '\r\n');
    assert.equal(await recordImpeccableSource(root, ['new-site-workflow']), false, 'only when the site skills include Impeccable');
    assert.equal(await recordImpeccableSource(root, ['impeccable']), true);
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(root, '.emdash', 'impeccable-source.json'), 'utf8')), record);
    assert.doesNotMatch(await fs.readFile(path.join(root, '.emdash', 'impeccable-source.json'), 'utf8'), /\r/, 'the record is written with LF, like Baseline\'s');

    await fs.writeFile(path.join(root, '.emdash', 'site-skills.json'), JSON.stringify({ skills: ['impeccable'] }));
    const candidate = { commitSha: 'd'.repeat(40), files: { 'impeccable/SKILL.md': { bytes: Buffer.from('x'), mode: '100644' } } };
    await assert.rejects(syncImpeccable(root, { candidate, version: '4.9.3' }), /managed by this site's skill sync/);
    assert.equal((await syncImpeccable(root, { candidate, version: '4.9.3', check: true })).status, 'update-available', 'a read-only check still reports');
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
