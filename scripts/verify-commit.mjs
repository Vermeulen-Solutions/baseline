// Fast pre-commit gate: staged-file syntax/template lint plus parallel repo-wide static checks.
// Full unit/rehearsal tests run in `npm run verify:fast`, `npm run verify`, and PR CI.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function stagedFiles() {
  try {
    const out = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return out.split(/\r?\n/).map(line => line.trim()).filter(Boolean).filter(file => existsSync(file));
  } catch {
    return [];
  }
}

function runNode(name, args) {
  return new Promise(resolve => {
    const started = performance.now();
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.once('error', error => {
      resolve({ name, code: 1, ms: Math.round(performance.now() - started), output: error.message });
    });
    child.once('exit', code => {
      resolve({ name, code: code ?? 1, ms: Math.round(performance.now() - started), output });
    });
  });
}

export async function runCommitChecks() {
  const started = performance.now();
  const staged = stagedFiles();
  const stagedScripts = staged.filter(file =>
    /\.(?:mjs|js)$/.test(file) &&
    (file === 'playwright.config.mjs' || /^(?:scripts|tests|profiles)\//.test(file)) &&
    !file.includes('/baselines/')
  );
  const stagedTemplates = staged.filter(file =>
    /^(?:src|profiles\/static\/project\/src)\//.test(file) && /\.(?:astro|ts|tsx|js|jsx|mjs)$/.test(file)
  );

  const tasks = [
    ['docs', ['scripts/check-docs-format.mjs']],
    ['skills', ['scripts/check-skill-wording.mjs']],
    ['standards', ['scripts/standards-changes.mjs', 'check']],
    ['css', ['scripts/check-css-contracts.mjs']],
    ['art-direction', ['scripts/check-art-direction.mjs', '--changed']],
    ['i18n-facts', ['scripts/check-i18n-facts.mjs']],
    ['design-tokens', ['scripts/design-system.mjs']],
  ];
  if (stagedScripts.length) {
    tasks.push(['lint:scripts', ['scripts/check-script-syntax.mjs', ...stagedScripts]]);
  }
  if (stagedTemplates.length) {
    tasks.push(['lint:templates', [path.join('node_modules', 'eslint', 'bin', 'eslint.js'), '--no-warn-ignored', '--max-warnings', '0', ...stagedTemplates]]);
  }

  const results = await Promise.all(tasks.map(([name, args]) => runNode(name, args)));
  const failed = results.filter(r => r.code !== 0);
  const totalSec = ((performance.now() - started) / 1000).toFixed(2);
  if (failed.length) {
    for (const item of failed) {
      console.error(`\n[FAIL] ${item.name} (${item.ms}ms)\n${item.output.trimEnd()}`);
    }
    console.error(`\nverify:commit failed (${failed.map(f => f.name).join(', ')}) in ${totalSec}s.`);
    return 1;
  }
  const summary = results.map(r => `${r.name} ${r.ms}ms`).join(', ');
  console.log(`verify:commit passed in ${totalSec}s (${summary}).`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await runCommitChecks();
}
