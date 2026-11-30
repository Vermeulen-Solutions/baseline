import { cp, copyFile, mkdir, mkdtemp, readFile, readdir, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { availableLoopbackPort } from '../../scripts/loopback-port.mjs';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { assertReleaseArtifact } from '../../scripts/assert-release-artifact.mjs';
import { copyConfigImports, keepStageLinks, linkStageDependencies, stageNodeFlags } from '../../scripts/dev-tools-checks.mjs';
import { visualContract } from './contract.mjs';

export async function startVisualSite(root, reportDir, { signal, onDevReady, prepareStage, afterReleaseBuild, devOnly = false, releaseOnly = false, expectWelcome = true, fixedClock = true, dependencyRoot = root } = {}) {
  const stage = await mkdtemp(path.join(tmpdir(), 'emdash-visual-'));
  let child, cleaned = false, cancelled = false;
  const logs = [];
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|HOME|USERPROFILE|LOCALAPPDATA|APPDATA)$/i.test(key)));
  const port = await availableLoopbackPort();
  const origin = `http://127.0.0.1:${port}`;
  Object.assign(env, { HOST: '127.0.0.1', PORT: String(port), TZ: 'UTC', EMDASH_ENCRYPTION_KEY: 'emdash_enc_v1_' + randomBytes(32).toString('base64url') });
  const clock = pathToFileURL(path.join(root, 'tests/visual/fixed-clock.mjs')).href;
  const serverClock = fixedClock ? ['--import',clock] : [];
  const onSignal = () => { cancelled = true; child?.kill(); };
  process.once('SIGINT', onSignal); process.once('SIGTERM', onSignal);
  signal?.addEventListener('abort', onSignal, { once: true });
  const request = (url, options = {}) => fetch(origin + url, { ...options, signal: AbortSignal.timeout(30000) });
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const target = child, done = once(target, 'exit');
      const kill = setTimeout(() => target.kill('SIGKILL'), 5000); kill.unref(); target.kill();
      try { await done; } finally { clearTimeout(kill); }
    }
    child = undefined;
  }
  function launch(args, extra = {}) {
    if (cancelled) throw new Error('Visual bootstrap cancelled');
    assert.ok(!child, 'Stop the owned child before starting another');
    child = spawn(process.execPath, [...stageNodeFlags(), ...args], { cwd: stage, env: { ...env, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { logs.push(String(data)); if (logs.length > 300) logs.shift(); });
    return child;
  }
  async function ready(marker) {
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      if (cancelled) throw new Error('Visual bootstrap cancelled');
      if (child.exitCode !== null) throw new Error('Owned server exited: ' + logs.slice(-10).join(''));
      try { const r = await request('/_styleguide'); if (r.status === 200 && (await r.text()).includes(marker)) return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('Visual server readiness timed out: ' + logs.slice(-10).join(''));
  }
  async function build(fixtures) {
    const target = launch(['node_modules/astro/bin/astro.mjs', 'build'], fixtures ? { ASTRO_TEST_FIXTURES: '1' } : {});
    const timeout = setTimeout(() => target.kill('SIGKILL'), 180000); timeout.unref();
    try { const [code] = await once(target, 'exit'); assert.equal(code, 0, logs.slice(-15).join('')); } finally { clearTimeout(timeout); child = undefined; await mkdir(reportDir, {recursive:true}); await writeFile(path.join(reportDir, 'build.log'), logs.join('')); }
  }
  async function cleanup() {
    if (cleaned) return; cleaned = true;
    process.removeListener('SIGINT', onSignal); process.removeListener('SIGTERM', onSignal);
    signal?.removeEventListener('abort', onSignal);
    await stop();
    await mkdir(reportDir, { recursive: true });
    await writeFile(path.join(reportDir, 'server.log'), logs.join(''));
    assert.equal(path.dirname(stage), path.resolve(tmpdir()));
    assert.ok(path.basename(stage).startsWith('emdash-visual-'));
    try { await unlink(path.join(stage, 'node_modules')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await rm(stage, { recursive: true, force: true });
    await writeFile(path.join(reportDir, 'cleanup.json'), JSON.stringify({ serverStopped: true, dependencyJunctionUnlinked: true, temporaryTreeRemoved: true, workingDatabaseCopied: false }) + '\n');
  }
  async function startRelease() {
    await build(false);
    await afterReleaseBuild?.({ stage });
    await assertReleaseArtifact(path.join(stage, 'dist'));
    launch([...serverClock, 'dist/server/entry.mjs'], { NODE_ENV: 'production', ASTRO_TEST_FIXTURES: '1' });
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      if (cancelled) throw new Error('Visual bootstrap cancelled');
      if (child.exitCode !== null) throw new Error('Normal server exited before public readiness: ' + logs.slice(-10).join(''));
      try { const r = await request('/'); if (r.status === 200 && (await r.text()).includes('Welcome')) return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('Clean built public content must be healthy');
  }
  try {
    for (const name of ['src', 'public', 'seed']) {
      try { await cp(path.join(root, name), path.join(stage, name), { recursive: true }); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    for (const name of ['astro.config.mjs', 'package.json', 'tsconfig.json']) await copyFile(path.join(root, name), path.join(stage, name));
    await mkdir(path.join(stage, 'scripts'), { recursive: true });
    await copyFile(path.join(root, 'scripts/dev-tools-integration.mjs'), path.join(stage, 'scripts/dev-tools-integration.mjs'));
    await copyFile(path.join(root, 'scripts/dev-tools-middleware.mjs'), path.join(stage, 'scripts/dev-tools-middleware.mjs'));
    for (const name of ['client-bundles.mjs', 'process-runner.mjs', 'baseline-features-integration.mjs']) await copyFile(path.join(root, 'scripts', name), path.join(stage, 'scripts', name));
    // Copy every local module the config reaches (for example the static CSP writer the features integration imports).
    await copyConfigImports(root, stage, 'astro.config.mjs');
    await linkStageDependencies(dependencyRoot, stage);
    // Trusted local rehearsals can add synthetic source/seed fixtures only to this owned copy.
    await prepareStage?.({ stage, origin });
    await keepStageLinks(stage);
    // Seed is the checked-in public starter fixture; supported dev setup applies its sample content.
    launch([...serverClock, 'node_modules/astro/bin/astro.mjs', 'dev', '--host', '127.0.0.1', '--port', String(port)]);
    await ready('data-styleguide-ready');
    await onDevReady?.();
    if (cancelled) throw new Error('Visual bootstrap cancelled');
    assert.equal((await request('/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin')).status, 200);
    if(expectWelcome)assert.ok((await (await request('/posts/welcome')).text()).includes('What to do next'));
    if (devOnly) {
      await mkdir(reportDir, { recursive: true });
      await writeFile(path.join(reportDir, 'bootstrap.json'), JSON.stringify({ devOnly: true, freshSeed: true, workingDatabaseCopied: false, loopback: true }) + '\n');
      return { origin, cleanup };
    }
    await stop();
    await startRelease();
    for (const method of ['GET', 'HEAD']) assert.equal((await request('/_styleguide?fixtures=1', { method, headers: { cookie: 'fixtures=1' } })).status, 404);
    for (const method of ['GET', 'HEAD', 'POST']) assert.equal((await request('/_form-recovery?fixtures=1', { method, headers: { cookie: 'fixtures=1' } })).status, 404);
    for (const method of ['GET', 'HEAD']) assert.equal((await request('/_primitives-fixture?fixtures=1', { method, headers: { cookie: 'fixtures=1' } })).status, 404);
    for (const file of await readdir(path.join(stage, 'dist/server'), { recursive: true })) {
      if (/\.(?:m?js|html)$/.test(file)) {
        assert.ok(!(await readFile(path.join(stage, 'dist/server', file), 'utf8')).includes('data-form-recovery-fixture'), 'Form fixture must not be compiled into a release chunk');
        assert.ok(!(await readFile(path.join(stage, 'dist/server', file), 'utf8')).includes('data-primitives-fixture'), 'Primitives fixture must not be compiled into a release chunk');
      }
    }
    if (releaseOnly) {
      await mkdir(reportDir, { recursive: true });
      await writeFile(path.join(reportDir, 'bootstrap.json'), JSON.stringify({ releaseOnly: true, freshSeed: true, workingDatabaseCopied: false, normalStyleguide: 404, loopback: true }) + '\n');
      return { origin, cleanup, async rebuildRelease(prepare) { await stop(); await prepare?.({ stage }); await startRelease(); } };
    }
    await stop();
    await build(true);
    await assert.rejects(assertReleaseArtifact(path.join(stage, 'dist-fixtures')), /Refusing fixture-enabled/);
    launch([...serverClock, 'dist-fixtures/server/entry.mjs'], { NODE_ENV: 'production' });
    await ready(`data-fixture-version="${visualContract.fixtureVersion}"`);
    await mkdir(reportDir, { recursive: true });
    await writeFile(path.join(reportDir, 'bootstrap.json'), JSON.stringify({ isolation: 'Owned temporary source + fresh DB; no working DB/media/env/credentials copied', fixtureVersion: visualContract.fixtureVersion, seed: 'seed/seed.json via supported dev setup', date: visualContract.date, normalStyleguide: 404, fixtureStyleguide: 200, fixtureReleaseRejected: true }, null, 2) + '\n');
    return { origin, cleanup };
  } catch (error) { await cleanup(); throw error; }
}
