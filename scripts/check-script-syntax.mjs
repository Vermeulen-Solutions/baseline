import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { spawn } from 'node:child_process';
import path from 'node:path';

// Fast parser check, not a claim of TypeScript/ESLint semantic analysis.
async function loadTypeScript() {
  try {
    const mod = await import('typescript');
    return mod.default ?? mod;
  } catch {
    return null;
  }
}

async function checkWithNode(files) {
  let cursor = 0, failures = 0;
  await Promise.all(Array.from({ length: Math.min(12, Math.max(4, availableParallelism())) }, async () => {
    while (cursor < files.length) {
      const file = files[cursor++];
      await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ['--check', file], { stdio: ['ignore', 'ignore', 'pipe'] });
        let errors = ''; child.stderr.on('data', data => errors += data);
        child.once('error', reject);
        child.once('exit', code => { if (code !== 0) { failures++; console.error(`${file}\n${errors}`); } resolve(); });
      });
    }
  }));
  return failures;
}

async function checkWithTypeScript(ts, files) {
  let failures = 0;
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
    const diagnostics = sourceFile.parseDiagnostics ?? [];
    if (diagnostics.length) {
      failures++;
      const messages = diagnostics.map(diag => {
        const { line, character } = sourceFile.getLineAndCharacterOfPosition(diag.start ?? 0);
        return `  ${line + 1}:${character + 1} ${ts.flattenDiagnosticMessageText(diag.messageText, '\n')}`;
      }).join('\n');
      console.error(`${file}\n${messages}`);
    }
  }
  return failures;
}

async function main() {
  const explicit = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
  const files = [];
  if (explicit.length) {
    for (const file of explicit) {
      if (/\.(mjs|js)$/.test(file) && existsSync(file)) files.push(file);
    }
  } else {
    if (existsSync('playwright.config.mjs')) files.push('playwright.config.mjs');
    async function collect(directory) {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        if (entry.name === 'baselines') continue;
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) await collect(file);
        else if (/\.(mjs|js)$/.test(entry.name)) files.push(file);
      }
    }
    await collect('scripts'); await collect('tests');
    if (existsSync('profiles')) await collect('profiles');
  }
  const ts = await loadTypeScript();
  const failures = ts ? await checkWithTypeScript(ts, files) : await checkWithNode(files);
  console.log(`Syntax checked ${files.length} JavaScript modules.`);
  if (failures) process.exitCode = 1;
}

try { await main(); }
catch (error) { console.error(`Syntax check failed: ${error.message}`); process.exitCode = 1; }
