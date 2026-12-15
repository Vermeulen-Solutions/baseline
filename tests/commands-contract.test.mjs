import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { profileManifest } from '../profiles/contract.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8').replaceAll('\r\n', '\n');

function collectMarkdown(dir, results = []) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (rel.includes('/references/upstream') || rel === '.agents/skills/impeccable') continue;
      collectMarkdown(rel, results);
    } else if (entry.name.endsWith('.md')) {
      results.push(rel);
    }
  }
  return results;
}

function citedScripts(markdown) {
  const names = [];
  for (const match of markdown.matchAll(/\bnpm(?:\.cmd)?\s+run\s+(?:(?:--silent|-s)\s+)*([a-z0-9:_-]+)/gi)) {
    names.push(match[1]);
  }
  return names;
}

test('every npm run script cited in skills, AGENTS and docs exists in package.json and static AGENTS stays closed', () => {
  const pkg = JSON.parse(read('package.json'));
  const scripts = pkg.scripts ?? {};
  const docsAndSkills = [
    'AGENTS.md',
    'profiles/static/project/AGENTS.md',
    'docs/commands.md',
    'docs/prompt-library.md',
    ...collectMarkdown('.agents/skills'),
  ];
  const unknown = [];
  for (const file of docsAndSkills) {
    for (const name of citedScripts(read(file))) {
      if (!Object.hasOwn(scripts, name)) unknown.push(`${file}: ${name}`);
    }
  }
  assert.deepEqual(unknown, [], 'Cited npm scripts must exist in package.json');

  const staticAllowed = new Set([...profileManifest('static').scripts, 'install', 'test', 'lint', 'verify']);
  const staticViolations = citedScripts(read('profiles/static/project/AGENTS.md')).filter(name => !staticAllowed.has(name));
  assert.deepEqual(staticViolations, [], 'profiles/static/project/AGENTS.md must cite only scripts installed on the static profile');
});

test('every public package.json script is documented in docs/commands.md', () => {
  const pkg = JSON.parse(read('package.json'));
  const commandsDoc = read('docs/commands.md');
  const undocumented = Object.keys(pkg.scripts ?? {})
    .filter(name => !/^(?:pre|post)/.test(name))
    .filter(name => !commandsDoc.includes(name));
  assert.deepEqual(undocumented, [], 'Add every public package.json script to docs/commands.md');
});

test('CSS code fences inside maintained skills parse without syntax errors', () => {
  const files = collectMarkdown('.agents/skills');
  const errors = [];
  for (const file of files) {
    const text = read(file);
    for (const match of text.matchAll(/^```css[ \t]*\n([\s\S]*?)^```/gm)) {
      const body = match[1];
      // Skip fragmentary ellipses snippets (`...` / `/* ... */` placeholders) that aren't meant to parse standalone.
      if (/^\s*\.\.\./m.test(body) || /\/\*\s*…|\.\.\.\s*\*\//.test(body) || /<\w+/.test(body)) continue;
      try { postcss.parse(body, { from: file }); }
      catch (error) { errors.push(`${file}: ${error.reason || error.message}`); }
    }
  }
  assert.deepEqual(errors, []);
});

test('core runtime dependencies in package-lock.json resolve to stable non-prerelease versions', () => {
  const lock = JSON.parse(read('package-lock.json'));
  const core = [
    'astro',
    'emdash',
    '@astrojs/node',
    '@astrojs/react',
    '@cloudflare/kumo',
    'tailwindcss',
    '@tailwindcss/vite',
    'react',
    'react-dom',
    '@emdash-cms/auth',
  ];
  const prereleases = [];
  for (const name of core) {
    const entry = lock.packages?.[`node_modules/${name}`];
    if (!entry?.version) continue;
    if (!/^\d+\.\d+\.\d+$/.test(entry.version)) prereleases.push(`${name}@${entry.version}`);
  }
  assert.deepEqual(prereleases, [], 'Core runtime dependencies must resolve to stable semver releases');
});
