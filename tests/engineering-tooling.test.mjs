import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, rmSync, renameSync, symlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { noLinks } from '../scripts/infrastructure-io.mjs';
import { testFiles, testEnvironment, testInvocation, tierConcurrency } from '../scripts/run-tests.mjs';
import { availableLoopbackPort, listenLoopback, printedLoopbackOrigin } from '../scripts/loopback-port.mjs';
import { createServer } from 'node:http';
import { npmInvocation, execNpmSync, spawnNpmSync } from '../scripts/process-runner.mjs';
import { exportD1Database } from '../scripts/d1-export.mjs';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { diagnose, shellCheck, supportsNode } from '../scripts/doctor.mjs';

test('test tiers are a disjoint exhaustive partition and stale inventories fail closed', () => {
  const unit = testFiles('unit'), rehearsal = testFiles('rehearsal'), ops = testFiles('ops');
  const combined = [...unit, ...rehearsal, ...ops];
  assert.equal(new Set(combined).size, combined.length, 'Tiers must be disjoint');
  assert.deepEqual(combined.sort(), readdirSync('tests').filter(file => file.endsWith('.test.mjs')).map(file => `tests/${file}`).sort());
  assert.throws(() => testFiles('unknown'), /Use --tier/);
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline-tier-'));
  try {
    writeFileSync(path.join(directory, 'test-tiers.json'), '{}');
    writeFileSync(path.join(directory, 'new.test.mjs'), '');
    assert.throws(() => testFiles('unit', directory), /inventory is stale[\s\S]*Not classified: new\.test\.mjs/);
    // The message names both kinds of drift, so the fix does not need a manual diff.
    writeFileSync(path.join(directory, 'test-tiers.json'), JSON.stringify({ 'new.test.mjs': { tier: 'unit', reason: 'fixture' }, 'gone.test.mjs': { tier: 'unit', reason: 'fixture' } }));
    assert.throws(() => testFiles('unit', directory), /Classified but missing on disk: gone\.test\.mjs/);
    writeFileSync(path.join(directory, 'test-tiers.json'), JSON.stringify({ 'new.test.mjs': { tier: 'unit', reason: 'fixture' } }));
    assert.deepEqual(testInvocation('unit', directory), { files: [`${directory}/new.test.mjs`], concurrency: tierConcurrency('unit'), args: ['--test', `--test-concurrency=${tierConcurrency('unit')}`, `${directory}/new.test.mjs`] });
    assert.throws(() => testFiles('rehearsal', directory), /No tests in rehearsal tier/);
    assert.throws(() => testFiles('ops', directory), /No tests in ops tier/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('link checks reuse verified folders only within one operation and still refuse later swaps', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'no-links-'));
  const nested = path.join(directory, 'a', 'b'), file = path.join(nested, 'record.txt'), outside = path.join(directory, 'outside');
  try {
    mkdirSync(nested, { recursive: true }); mkdirSync(outside); writeFileSync(file, 'record'); writeFileSync(path.join(outside, 'record.txt'), 'outside');
    assert.equal(noLinks(file, new Set()), file);
    renameSync(nested, path.join(directory, 'a', 'b-real'));
    symlinkSync(outside, nested, process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(() => noLinks(file), /Linked paths are refused/);
    assert.throws(() => noLinks(file, new Set()), /Linked paths are refused/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('loopback fixtures bind Fetch-safe ports, retry collisions and release reservations', async () => {
  const first = createServer((_request, response) => response.end('ready'));
  const second = createServer();
  try {
    const port = await listenLoopback(first);
    assert.ok(port >= 49152 && port <= 65535);
    const response = await fetch(`http://127.0.0.1:${port}`);
    assert.equal(await response.text(), 'ready');
    const alternate = await availableLoopbackPort();
    let attempts = 0;
    assert.equal(await listenLoopback(second, { nextPort: () => ++attempts === 1 ? port : alternate }), alternate);
    assert.equal(attempts, 2);
    const collision = createServer();
    const listeners = { error: collision.listenerCount('error'), listening: collision.listenerCount('listening') };
    await assert.rejects(listenLoopback(collision, { nextPort: () => port, attempts: 2 }), /after 2 attempts/);
    assert.equal(collision.listening, false);
    assert.equal(collision.listenerCount('error'), listeners.error);
    assert.equal(collision.listenerCount('listening'), listeners.listening);
    await assert.rejects(listenLoopback(collision, { nextPort: () => 6000 }), /49152/);
    await assert.rejects(listenLoopback(collision, { attempts: 0 }), /attempts/);
    await assert.rejects(listenLoopback(first), /already listening/);
  } finally {
    first.closeAllConnections();
    for (const server of [first, second]) if (server.listening) await new Promise(resolve => server.close(resolve));
  }
  const sequential = new Set();
  for (let i = 0; i < 20; i++) {
    const probe = createServer();
    try {
      const bound = await listenLoopback(probe);
      assert.ok(!sequential.has(bound), `expected distinct loopback port in process, got duplicate ${bound}`);
      sequential.add(bound);
    } finally {
      if (probe.listening) await new Promise(resolve => probe.close(resolve));
    }
  }
});

test('printedLoopbackOrigin tracks Astro fallback ports and strips ANSI codes', () => {
  assert.equal(printedLoopbackOrigin('starting...'), undefined);
  assert.equal(printedLoopbackOrigin('┃ Local    http://127.0.0.1:56953/\nwatching'), 'http://127.0.0.1:56953');
  assert.equal(printedLoopbackOrigin('\u001b[2m┃\u001b[22m Local    \u001b[36mhttp://127.0.0.1:61234/\u001b[39m'), 'http://127.0.0.1:61234');
});

test('rehearse-importer tracks printed loopback origin and preload permits bounded fallback ports only', () => {
  const importerSrc = readFileSync(scriptPath('rehearse-importer.mjs'), 'utf8');
  assert.match(importerSrc, /printedLoopbackOrigin\(logs\.join\(''\)\)/);
  const preloadPath = fileURLToPath(new URL('../tests/fixtures/importer-fidelity/site/preload.mjs', import.meta.url));
  const preloadSrc = readFileSync(preloadPath, 'utf8');
  assert.match(preloadSrc, /port > cmsPort && port <= cmsPort \+ 16/);
  assert.match(preloadSrc, /Importer rehearsal refused undeclared network origin:/);
});

const scriptPath = name => fileURLToPath(new URL(`../scripts/${name}`, import.meta.url));
const runGate = (name, args = [], options = {}) => spawnSync(process.execPath, [scriptPath(name), ...args], { encoding: 'utf8', ...options });

test('test subprocesses strip inherited Git hook locations, index and config without changing the caller', () => {
  const environment = { PATH:'synthetic-path', CI:'true', GIT_DIR:'private-gitdir', GIT_COMMON_DIR:'private-common', GIT_INDEX_FILE:'private-index', GIT_WORK_TREE:'private-worktree', GIT_CONFIG_COUNT:'1', GIT_CONFIG_KEY_0:'core.bare', GIT_CONFIG_VALUE_0:'true', git_dir:'case-insensitive-location' };
  assert.deepEqual(testEnvironment(environment), {PATH:'synthetic-path',CI:'true'});
  assert.equal(environment.GIT_DIR,'private-gitdir');
});

test('a linked-worktree hook environment cannot redirect a foreign Git fixture into the source repository', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(),'baseline-hook-isolation-'));
  const git = (args,cwd) => execFileSync('git',args,{cwd,env:testEnvironment(),encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try {
    const main = path.join(directory,'main'), linked = path.join(directory,'linked'), foreign = path.join(directory,'foreign.git');
    mkdirSync(main); git(['init','--quiet'],main);
    writeFileSync(path.join(main,'tracked'),'original'); git(['add','tracked'],main); git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--quiet','-m','initial'],main);
    git(['worktree','add','--quiet','-b','isolated-hook',linked],main);
    mkdirSync(path.join(linked,'tests'));
    writeFileSync(path.join(linked,'tests/test-tiers.json'),JSON.stringify({'probe.test.mjs':{tier:'unit',reason:'synthetic isolation probe'}}));
    writeFileSync(path.join(linked,'tests/probe.test.mjs'),`import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';test('foreign init stays foreign',()=>{assert.equal(process.env.GIT_DIR,undefined);assert.equal(process.env.GIT_INDEX_FILE,undefined);execFileSync('git',['init','--bare','--quiet',${JSON.stringify(foreign)}],{stdio:'pipe'});});`);
    writeFileSync(path.join(linked,'tracked'),'staged edit'); git(['add','tracked'],linked);
    const metadata = git(['rev-parse','--absolute-git-dir'],linked), index = path.join(metadata,'index'), before = readFileSync(index), head = git(['rev-parse','HEAD'],linked);
    const nestedEnvironment = {...process.env,GIT_DIR:metadata,GIT_COMMON_DIR:path.join(main,'.git'),GIT_WORK_TREE:linked,GIT_INDEX_FILE:index};
    delete nestedEnvironment.NODE_TEST_CONTEXT;
    const result = runGate('run-tests.mjs',['--tier','unit'],{cwd:linked,env:nestedEnvironment});
    assert.equal(result.status,0,result.stdout+result.stderr);
    assert.ok(existsSync(foreign),result.stdout+result.stderr);
    assert.deepEqual(readFileSync(index),before); assert.equal(git(['rev-parse','HEAD'],linked),head);
    assert.equal(git(['config','--get','core.bare'],main),'false'); assert.equal(git(['rev-parse','--is-bare-repository'],foreign),'true');
    assert.equal(git(['diff','--cached','--name-only'],linked),'tracked');
  } finally {
    assert.equal(path.dirname(path.resolve(directory)),path.resolve(os.tmpdir()));
    assert.match(path.basename(directory),/^baseline-hook-isolation-/);
    rmSync(directory,{recursive:true,force:true});
  }
});

test('doctor evaluates the declared Node alternatives without semver dependencies', () => {
  const range = JSON.parse(readFileSync('package.json', 'utf8')).engines.node;
  for (const version of ['22.23.4', '22.24.0', '24.22.1', '24.22.3', '26.12.1', '27.0.0']) assert.equal(supportsNode(version, range), true, version);
  for (const version of ['20.20.0', '22.23.3', '23.99.0', '24.22.0', '25.0.0', '26.12.0', '26.12.1-rc.1']) assert.equal(supportsNode(version, range), false, version);
  assert.equal(supportsNode('24.21.0', '>=24'), null);
  assert.equal(supportsNode('24.21.0', undefined), null);
  assert.equal(supportsNode('0.2.9', '^0.2.3'), true);
  assert.equal(supportsNode('0.3.0', '^0.2.3'), false);
  assert.equal(supportsNode('0.0.4', '^0.0.3'), false);
});

test('doctor distinguishes known Windows launchers from unobservable outer launchers', () => {
  assert.equal(shellCheck('linux', {}).status, 'pass');
  assert.equal(shellCheck('win32', { npm_execpath: 'C:\\npm.cmd' }).status, 'pass');
  assert.match(shellCheck('win32', { npm_execpath: 'C:\\npm.ps1' }).message, /execution policy/);
  assert.equal(shellCheck('win32', { npm_config_script_shell: 'pwsh.exe' }).status, 'warn');
  const unknown = shellCheck('win32', { npm_execpath: 'C:\\npm-cli.js', ComSpec: 'C:\\cmd.exe' });
  assert.equal(unknown.status, 'warn');
  assert.match(unknown.message, /not observable/);
});

test('doctor probes SQLite and workspace without residue, bounds Git and reports critical failures', async () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline-doctor-'));
  try {
    writeFileSync(path.join(directory, 'package.json'), JSON.stringify({ engines: { node: '^24.16.0' } }));
    writeFileSync(path.join(directory, 'astro.config.mjs'), '');
    const options = { cwd: directory, version: '24.21.0', platform: 'linux', gitStatus: (command, args, options) => {
      assert.equal(command, 'git'); assert.ok(args.includes('--no-optional-locks'));
      assert.ok(options.timeout > 0 && options.timeout <= 200);
      assert.equal(options.windowsHide, true); assert.equal(options.shell, undefined);
      return { status: 0, stdout: '' };
    } };
    const report = await diagnose(options);
    assert.equal(report.status, 'pass');
    assert.ok(report.checks.every(check => check.status === 'pass'));
    assert.deepEqual(readdirSync(path.join(directory, '.emdash')), []);
    const dirty = await diagnose({ ...options, gitStatus: () => ({ status: 0, stdout: ' M example.txt\n' }) });
    assert.equal(dirty.status, 'warn'); assert.match(dirty.checks.find(check => check.id === 'git').message, /dirty/);
    const winGit = await diagnose({ ...options, platform: 'win32', gitStatus: (_cmd, _args, gitOpts) => {
      assert.ok(gitOpts.timeout > 200 && gitOpts.timeout <= 1200);
      return { status: 0, stdout: '' };
    } });
    assert.equal(winGit.checks.find(check => check.id === 'git').status, 'pass');
    const missingGit = await diagnose({ ...options, gitStatus: () => ({ status: null, error: { code: 'ENOENT' } }) });
    assert.equal(missingGit.status, 'warn');
    const failed = await diagnose({ ...options, version: '25.0.0', loadSQLite: () => { throw Error('Unavailable SQLite'); } });
    assert.equal(failed.status, 'fail');
    assert.equal(failed.checks.filter(check => check.status === 'fail').length, 2);
    const probeDirectory = path.join(directory, '.emdash');
    assert.equal(path.dirname(path.resolve(probeDirectory)), directory);
    rmSync(probeDirectory, { recursive: true }); writeFileSync(probeDirectory, 'blocked');
    assert.equal((await diagnose(options)).checks.find(check => check.id === 'workspace').status, 'fail');
  } finally { assert.equal(path.dirname(directory), path.resolve(os.tmpdir())); rmSync(directory, { recursive: true, force: true }); }
});

test('doctor CLI emits parseable JSON, honors NO_COLOR and uses exit 0 for warnings and 1 for failures', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline-doctor-cli-'));
  try {
    const invalid = runGate('doctor.mjs', ['--json', '--unknown'], { cwd: directory });
    assert.equal(invalid.status, 1); assert.equal(JSON.parse(invalid.stdout).checks[0].id, 'arguments');
    assert.deepEqual(readdirSync(directory), []);
    const missing = runGate('doctor.mjs', ['--json'], { cwd: directory });
    assert.equal(missing.status, 1); assert.equal(JSON.parse(missing.stdout).status, 'fail');
    writeFileSync(path.join(directory, 'package.json'), JSON.stringify({ engines: { node: JSON.parse(readFileSync('package.json', 'utf8')).engines.node } }));
    writeFileSync(path.join(directory, 'astro.config.mjs'), '');
    const json = runGate('doctor.mjs', ['--json'], { cwd: directory });
    assert.equal(json.status, 0, json.stdout + json.stderr);
    const report = JSON.parse(json.stdout);
    assert.equal(report.schemaVersion, 1); assert.ok(Number.isFinite(report.durationMs));
    assert.ok(report.checks.some(check => check.id === 'sqlite' && check.status === 'pass'));
    const plain = runGate('doctor.mjs', [], { cwd: directory, env: { ...process.env, NO_COLOR: '' } });
    assert.equal(plain.status, 0); assert.match(plain.stdout, /\[PASS\] sqlite/); assert.doesNotMatch(plain.stdout, /\x1b\[/);
    assert.deepEqual(readdirSync(path.join(directory, '.emdash')), []);
  } finally { assert.equal(path.dirname(directory), path.resolve(os.tmpdir())); rmSync(directory, { recursive: true, force: true }); }
});

test('schema gate reports physical overflow names/counts and closes a read-only failing database', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline-schema-diagnostics-'));
  try {
    const file = path.join(directory, 'wide.sqlite'), db = new DatabaseSync(file);
    const columns = Array.from({ length: 50 }, (_, i) => `c${i} TEXT`).join(',');
    db.exec(`CREATE TABLE ec_wide(${columns}, legacy_extra TEXT, generated_extra TEXT AS(c0) VIRTUAL); CREATE TABLE ec_valid(${columns});`);
    db.close();
    const before = readFileSync(file), result = runGate('check-schema-budget.mjs', [file]);
    assert.equal(result.status, 1, result.stderr);
    for (const expected of ['Expected vs Received', 'ec_wide', 'Expected: <= 50', 'Received: 52', '"legacy_extra"', '"generated_extra"', 'Recheck: npm run check:schema-budget']) assert.ok(result.stderr.includes(expected), result.stderr);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
    assert.deepEqual(readFileSync(file), before);
    const malformed = runGate('check-schema-budget.mjs', ['file:%broken']);
    assert.equal(malformed.status, 1); assert.match(malformed.stderr, /Remediation:/); assert.doesNotMatch(malformed.stderr, /\n\s+at /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('art gate shows invalid fields and required-structure diff with source lines', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline-record-diagnostics-'));
  try {
    const missing = runGate('check-art-direction.mjs', ['--require-record'], { cwd: directory });
    assert.equal(missing.status, 1); assert.match(missing.stderr, /no real Art Direction Record found/);
    assert.match(missing.stderr, /Recheck:/);
    writeFileSync(path.join(directory, 'AGENTS.md'), '# Project\n## Art Direction Record\n- **Aesthetic Lane:** TBD\n');
    const result = runGate('check-art-direction.mjs', ['--require-record'], { cwd: directory });
    assert.equal(result.status, 1);
    for (const expected of ['Expected vs Received', '- AGENTS.md:3:', '+ - **Typography Pairing:**', 'Narrative Metaphor must', 'Token Physics needs a concrete Canvas', 'Recheck: npm run check:art-direction']) assert.ok(result.stderr.includes(expected), result.stderr);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('token gate reports failing scoped pairs, actual/minimum contrast and keeps JSON machine-readable', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline-token-diagnostics-'));
  try {
    const file = path.join(directory, 'tokens.css');
    const css = readFileSync('src/styles/global.css', 'utf8').replace(/--color-text:\s*[^;]+;/, '--color-text: #ffffff;');
    writeFileSync(file, css);
    const result = runGate('design-system.mjs', ['--css', file]);
    assert.equal(result.status, 1);
    for (const expected of ['Expected vs Received', 'default:text-on-page', '--color-text on --color-page', 'Expected: >= 4.5:1', 'Received:', file + ':', 'Remediation:']) assert.ok(result.stderr.includes(expected), result.stderr);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
    const json = runGate('design-system.mjs', ['--css', file, '--json']);
    const report = JSON.parse(json.stdout);
    assert.equal(json.status, 1); assert.equal(report.valid, false);
    assert.equal(report.contrast.find(pair => pair.id === 'default:focus-on-page').minimum, 3);
    assert.equal(report.contrast.find(pair => pair.id === 'default:text-on-page').status, 'fail');
    assert.equal(json.stderr, '');
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('npm launcher preserves argv bytes, spaces and failure status without a shell', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline npm argv '));
  try {
    const cli = path.join(directory, 'npm-cli.js');
    writeFileSync(cli, 'if(process.argv.includes("--fail"))process.exitCode=7;else console.log(JSON.stringify(process.argv.slice(2)));');
    const env = { ...process.env, npm_execpath: cli };
    const args = ['exec', '--', 'spaces and "quotes"', 'a&b|c', '$(literal)', '%PATH%', ';echo untouched'];
    assert.equal(npmInvocation(args, { env }).command, process.execPath);
    assert.deepEqual(JSON.parse(execNpmSync(args, { env, encoding: 'utf8' })), args);
    const failed = spawnNpmSync(['--fail'], { env, encoding: 'utf8' });
    assert.equal(failed.status, 7);
    assert.throws(() => execNpmSync(['--fail'], { env, stdio: 'pipe' }), error => error.status === 7);
    // Official Unix prefix layout, exercised without a machine-specific executable.
    const bin = path.join(directory, 'bin'); mkdirSync(bin);
    const executable = path.join(bin, 'node'); writeFileSync(executable, '');
    assert.throws(() => npmInvocation([], { env: {}, execPath: executable }), /npm CLI unavailable/);
    const unixCLI = path.join(directory, 'lib/node_modules/npm/bin'); mkdirSync(unixCLI, { recursive: true });
    writeFileSync(path.join(unixCLI, 'npm-cli.js'), '');
    assert.equal(npmInvocation([], { env: {}, execPath: executable }).args[0], path.join(unixCLI, 'npm-cli.js'));
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('D1 export passes database/table names and SQL as argv without shell interpretation', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline D1 argv '));
  try {
    const database = 'db with spaces & punctuation', table = 'odd "table"; $literal', out = path.join(directory, 'export output.sql');
    const calls = [];
    exportD1Database({ database, out, remote: false }, args => {
      calls.push(args);
      assert.deepEqual(args.slice(0, 3), ['exec', '--', 'wrangler']);
      assert.equal(args[5], database);
      if (args[4] === 'execute' && /sqlite_master/.test(args.at(-1))) return JSON.stringify([{ results: [{ type: 'table', name: table, sql: `CREATE TABLE "odd ""table""; $literal"(id TEXT)` }] }]);
      if (args[4] === 'execute') return JSON.stringify([{ results: [{ t: table, n: 0 }] }]);
      assert.equal(args[args.indexOf('--table') + 1], table);
      writeFileSync(args[args.indexOf('--output') + 1], `CREATE TABLE "odd ""table""; $literal"(id TEXT);`);
    });
    // sqlite_master, the table export and one count call, each with its arguments intact.
    assert.equal(calls.length, 3);
    assert.ok(calls.every(args => args.includes('--local')));
    assert.match(calls[0].at(-1), /^SELECT type, name/);
    assert.match(calls[2].at(-1), /FROM "odd ""table""; \$literal"/);
    assert.match(readFileSync(out, 'utf8'), /^PRAGMA defer_foreign_keys = TRUE;/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('D1 partial export is cleaned after failure and JSONC autodetection preserves URL strings', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline-D1-cleanup-'));
  try {
    let temporary;
    const out = path.join(directory, 'output.sql');
    assert.throws(() => exportD1Database({ database: 'synthetic', out }, args => {
      if (args[4] === 'execute') return JSON.stringify([{ results: [{ type: 'table', name: 'posts', sql: 'CREATE TABLE posts(id TEXT)' }] }]);
      temporary = args[args.indexOf('--output') + 1]; writeFileSync(temporary, 'partial');
      throw Error('simulated export failure');
    }), /simulated export failure/);
    assert.equal(existsSync(temporary), false); assert.equal(existsSync(out), false);
    writeFileSync(path.join(directory, 'wrangler.jsonc'), '// synthetic config\n{"docs":"https://example.invalid/", "d1_databases":[{"database_name":"fixture-db"}],}\n');
    const harness = path.join(directory, 'probe.mjs');
    writeFileSync(harness, `import assert from 'node:assert/strict';\nimport fs from 'node:fs';\nimport {exportD1Database} from ${JSON.stringify(new URL('../scripts/d1-export.mjs', import.meta.url).href)};\nexportD1Database({out:'fixture.sql'}, args => {assert.equal(args[5],'fixture-db'); if(args[4]==='execute')return JSON.stringify([{results:[]}]); fs.writeFileSync(args[args.indexOf('--output')+1],'-- synthetic export');});\nassert.ok(fs.existsSync('fixture.sql.manifest.json'));\n`);
    const detected = spawnSync(process.execPath, [harness], { cwd: directory, encoding: 'utf8' });
    assert.equal(detected.status, 0, detected.stdout + detected.stderr);
    assert.equal(readdirSync(directory).some(file => file.startsWith('.temp-d1-export-')), false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('D1 export keeps FTS5 search rows, creates tables before rows and refuses an export that does not match', () => {
  // Two problems found exporting a live EmDash database: `wrangler d1 export` refuses FTS5 tables, and
  // its table-filtered output inserts into `media` before `media_folders` (its foreign-key target) exists.
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline-D1-fts-'));
  try {
    const master = [
      { type: 'table', name: 'media', sql: 'CREATE TABLE "media" ("id" text primary key, "folder_id" text references "media_folders"("id"))' },
      { type: 'table', name: 'media_folders', sql: 'CREATE TABLE "media_folders" ("id" text primary key)' },
      { type: 'table', name: 'posts', sql: 'CREATE TABLE "posts" ("id" text primary key, "title" text)' },
      { type: 'table', name: '_emdash_fts_posts', sql: 'CREATE VIRTUAL TABLE "_emdash_fts_posts" USING fts5(id UNINDEXED, title)' },
      ...['config', 'content', 'data', 'docsize', 'idx'].map(suffix => ({ type: 'table', name: `_emdash_fts_posts_${suffix}`, sql: `CREATE TABLE '_emdash_fts_posts_${suffix}'(x)` })),
      { type: 'index', name: 'idx_media_folder', sql: 'CREATE INDEX "idx_media_folder" ON "media" ("folder_id")' },
      { type: 'trigger', name: '_emdash_fts_posts_insert', sql: 'CREATE TRIGGER "_emdash_fts_posts_insert" AFTER INSERT ON "posts" BEGIN INSERT INTO "_emdash_fts_posts"(id, title) VALUES (NEW.id, NEW.title); END' },
    ];
    const wranglerExport = [
      'PRAGMA defer_foreign_keys=TRUE;',
      'CREATE TABLE IF NOT EXISTS "media" ("id" text primary key, "folder_id" text references "media_folders"("id"));',
      `INSERT INTO "media" ("id","folder_id") VALUES('m1','f1');`,
      'CREATE TABLE IF NOT EXISTS "media_folders" ("id" text primary key);',
      `INSERT INTO "media_folders" ("id") VALUES('f1');`,
      'CREATE TABLE IF NOT EXISTS "posts" ("id" text primary key, "title" text);',
      `INSERT INTO "posts" ("id","title") VALUES('p1','It''s; a title');`,
    ].join('\n');
    const counts = { media: 1, media_folders: 1, posts: 1 };
    const fake = (overrides = {}) => args => {
      const command = args.at(-1);
      if (args[4] === 'export') {
        assert.deepEqual(args.filter((_, i) => args[i - 1] === '--table'), ['media', 'media_folders', 'posts'], 'virtual and shadow tables are not passed to wrangler d1 export');
        return writeFileSync(args[args.indexOf('--output') + 1], wranglerExport);
      }
      if (/sqlite_master/.test(command)) return JSON.stringify([{ results: master }]);
      if (/FROM "_emdash_fts_posts"/.test(command)) return JSON.stringify([{ results: /OFFSET 0$/.test(command) ? [{ id: 'p1', title: "It's; a title" }] : [] }]);
      // One statement per table, answered as one result per statement, like D1.
      return JSON.stringify([...command.matchAll(/SELECT '([^']+)' AS t/g)].map(([, t]) => ({ results: [{ t, n: overrides[t] ?? counts[t] }] })));
    };
    const out = path.join(directory, 'site.sql');
    const result = exportD1Database({ database: 'site', out }, fake());
    const sql = readFileSync(out, 'utf8');
    const lastCreate = Math.max(...[...sql.matchAll(/^CREATE TABLE/gm)].map(m => m.index)), firstInsert = sql.search(/^INSERT INTO "media"/m);
    assert.ok(lastCreate < firstInsert, 'every ordinary table exists before the first row');
    assert.ok(sql.indexOf('INSERT INTO "_emdash_fts_posts"') < sql.indexOf('CREATE TRIGGER'), 'search rows load before the triggers exist');
    assert.equal((sql.match(/CREATE INDEX "idx_media_folder"/g) ?? []).length, 1);
    assert.deepEqual(result.rows, { _emdash_fts_posts: 1, media: 1, media_folders: 1, posts: 1 });
    const manifest = JSON.parse(readFileSync(`${out}.manifest.json`, 'utf8'));
    assert.deepEqual(manifest.objects, { table: 9, index: 1, trigger: 1 });
    assert.deepEqual([manifest.verification.integrity, manifest.verification.foreignKeyViolations], ['ok', 0]);
    // The file loads into SQLite with foreign keys enforced, applied as one transaction the way D1
    // applies a file, so the deferred check runs at commit.
    const db = new DatabaseSync(':memory:');
    db.exec(`BEGIN;\n${sql}COMMIT;`);
    assert.equal(db.prepare('SELECT title FROM "_emdash_fts_posts" WHERE "_emdash_fts_posts" MATCH ?').get('title').title, "It's; a title");
    db.close();
    // A count that disagrees with the export stops the export and writes nothing.
    const refused = path.join(directory, 'refused.sql');
    assert.throws(() => exportD1Database({ database: 'site', out: refused }, fake({ posts: 2 })), /posts: 2 in D1, 1 in export/);
    assert.equal(existsSync(refused), false); assert.equal(existsSync(`${refused}.manifest.json`), false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('operational CLI failures are stack-free, exit 1 and do not create output before validation', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'baseline-cli-hygiene-'));
  try {
    for (const [script, args] of [
      ['d1-export.mjs', ['--unknown']], ['register-site.mjs', ['--input']],
      ['verify-profiles.mjs', ['--profile', 'unknown']], ['styleguide-fixtures.mjs', ['unknown']],
      ['check-script-syntax.mjs', []], ['check-ci-fast.mjs', []],
    ]) {
      const result = runGate(script, args, { cwd: directory });
      assert.equal(result.status, 1, script + ': ' + result.stderr);
      assert.doesNotMatch(result.stderr, /\n\s+at /, script);
      assert.ok(result.stderr.trim(), script);
      assert.deepEqual(readdirSync(directory), [], script + ' must validate before writing');
    }
    const database = path.join(directory, 'users.sqlite'), db = new DatabaseSync(database);
    db.exec('CREATE TABLE users(id TEXT, email TEXT, role TEXT)'); db.close();
    const before = readFileSync(database);
    const token = runGate('create-mcp-token.mjs', ['--db=' + database, '--user=missing']);
    assert.equal(token.status, 1, token.stderr); assert.match(token.stderr, /User "missing" not found/);
    assert.doesNotMatch(token.stderr, /\n\s+at /); assert.doesNotMatch(token.stdout, /ec_pat_/);
    assert.deepEqual(readFileSync(database), before);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('all GitHub Actions workflows pin actions to full 40-character commit SHAs', () => {
  const dirs = ['.github/workflows', 'profiles/static/project/.github/workflows'];
  const uses = [];
  for (const dir of dirs) {
    for (const file of readdirSync(dir).filter(name => /\.ya?ml$/i.test(name)).sort()) {
      const full = path.join(dir, file);
      const lines = readFileSync(full, 'utf8').split(/\r?\n/);
      lines.forEach((line, index) => {
        const match = line.match(/^\s*-?\s*uses:\s*([^\s#]+)/);
        if (!match) return;
        uses.push({ file: `${dir}/${file}:${index + 1}`, ref: match[1] });
        assert.match(match[1], /^[^@]+@[0-9a-f]{40}$/, `${dir}/${file}:${index + 1} must pin ${match[1]} to a 40-char commit SHA`);
      });
    }
  }
  assert.ok(uses.length >= 10);
});
