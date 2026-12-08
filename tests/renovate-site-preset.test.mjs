import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'jsonc-parser';

// The fleet Renovate job (.github/workflows/renovate.yml, job "sites") and its shared site preset.
// Source-only: reads the checked-in files; no network, no Renovate.
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const jsonc = file => {
  const errors = [];
  const value = parse(read(file), errors, { allowTrailingComma: true });
  assert.deepEqual(errors, [], `${file} parses as JSON with comments`);
  return value;
};
const preset = jsonc('.github/renovate/site.json5');
const fleet = jsonc('.github/renovate/fleet.json5');
const manifest = JSON.parse(read('standards/manifest.json'));

// Renovate's matchPackageNames: exact names and globs, where a leading ! excludes. Every positive
// pattern list must match and no negative pattern may.
const glob = pattern => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`, 'i');
const matches = (name, patterns) => {
  const positive = patterns.filter(pattern => !pattern.startsWith('!'));
  const negative = patterns.filter(pattern => pattern.startsWith('!')).map(pattern => pattern.slice(1));
  return (!positive.length || positive.some(pattern => pattern === '*' || glob(pattern).test(name))) && !negative.some(pattern => glob(pattern).test(name));
};
const heldRule = preset.packageRules.find(rule => rule.enabled === false && rule.matchPackageNames?.includes('astro'));
const held = name => matches(name, heldRule.matchPackageNames);

test('the site preset holds back every runtime version a standards release certifies', () => {
  assert.ok(heldRule, 'one rule disables the certified runtime packages');
  const runtime = manifest.runtimeProfiles['node-sqlite'].dependencies;
  // Exact versions are certified one by one; a range (Tailwind) is certified as a range, so in-range
  // lockfile moves are allowed and the major rule keeps the site inside it.
  for (const [name, version] of Object.entries(runtime)) {
    if (/^\d/.test(version)) assert.ok(held(name), `${name} ${version} is certified, so the site preset must hold it`);
    else assert.ok(!held(name), `${name} ${version} is a certified range: in-range updates stay allowed`);
  }
  // The runtime packages Baseline's own config names, and the families that move with them.
  const baselineConfig = read('.github/renovate.json5');
  const certifiedLine = baselineConfig.match(/Certified runtime packages[^\n]*\n\s*matchPackageNames: \[([^\]]*)\]/);
  assert.ok(certifiedLine, 'Baseline config names its certified runtime packages');
  for (const name of certifiedLine[1].match(/'([^']+)'/g).map(quoted => quoted.slice(1, -1))) assert.ok(held(name), `${name} is held`);
  for (const name of ['@astrojs/cloudflare', '@astrojs/sitemap', '@emdash-cms/cloudflare', '@emdash-cms/plugin-forms', '@emdash-cms/auth', '@cloudflare/kumo']) assert.ok(held(name), `${name} moves with the runtime`);
  for (const name of ['@astrojs/check', 'eslint', 'wrangler', 'typescript', '@playwright/test', 'tailwindcss', '@tailwindcss/vite', '@types/react']) assert.ok(!held(name), `${name} is tooling and stays proposable`);
  assert.ok(preset.packageRules.some(rule => rule.enabled === false && rule.matchDepNames?.includes('node')), 'Node versions are held');
});

test('the site preset keeps site CI to one weekly pull request and lets security fixes through', () => {
  const [group] = preset.packageRules;
  assert.deepEqual(group.matchPackageNames, ['*'], 'the first rule groups everything');
  assert.ok(group.groupName && !preset.packageRules.slice(1).some(rule => rule.groupName), 'no later rule splits the group');
  assert.deepEqual(preset.schedule, ['* * * * 1']);
  assert.equal(preset.updateNotScheduled, false, 'no pushes to an open branch outside the schedule');
  assert.equal(preset.rebaseWhen, 'conflicted');
  assert.ok(preset.packageRules.some(rule => rule.enabled === false && rule.matchUpdateTypes?.includes('major')), 'majors wait for a release');
  assert.ok(preset.extends.includes(':disableDependencyDashboard'));
  assert.equal(preset.osvVulnerabilityAlerts, true);
  // Renovate skips a disabled package for a vulnerability only when vulnerabilityAlerts forces enabled.
  assert.equal(preset.vulnerabilityAlerts?.enabled, true);
  assert.equal(preset.postUpgradeTasks, undefined, 'sites have no change notes to write');
});

test('the site preset reads only the site\'s own manifests', () => {
  // Records under audit/ and .emdash/ hold copies of package files (trials, staged checks, backups).
  for (const path of ['audit/**', '.emdash/**']) assert.ok(preset.ignorePaths?.includes(path), `${path} is ignored`);
  // Setting ignorePaths replaces config:recommended's list, so it must still skip dependencies and tests.
  for (const path of ['**/node_modules/**', '**/tests/**', '**/__fixtures__/**']) assert.ok(preset.ignorePaths.includes(path), `${path} stays ignored`);
});

test('the fleet job names no site repository', () => {
  assert.equal(fleet.autodiscover, true);
  assert.equal(fleet.repositories, undefined, 'the list comes from the App installation');
  assert.deepEqual(fleet.autodiscoverFilter, ['!Vermeulen-Solutions/baseline'], 'Baseline keeps its own job');
  assert.equal(fleet.onboarding, false);
  assert.deepEqual(fleet.configFileNames, ['.github/renovate-site.json5'], 'a copy of Baseline\'s own config in a site is not read');
  assert.deepEqual(fleet.allowedCommands, []);
  const [extend] = fleet.extends;
  const presetPath = extend.match(/^github>Vermeulen-Solutions\/baseline\/\/(.+)$/)?.[1];
  assert.ok(presetPath && existsSync(presetPath), `the fleet config extends the checked-in preset (${extend})`);

  const workflow = read('.github/workflows/renovate.yml');
  const sites = workflow.slice(workflow.indexOf('\n  sites:'));
  assert.match(sites, /configurationFile: \.github\/renovate\/fleet\.json5/);
  assert.match(sites, /github\.repository == 'Vermeulen-Solutions\/baseline'/, 'sites created from the template never run it');
  assert.match(sites, /vars\.RENOVATE_SITES == 'on' \|\| vars\.RENOVATE_SITES == 'dry-run'/, 'off until switched on');
  assert.match(sites, /owner: \$\{\{ matrix\.owner \}\}/, 'one installation token per account');
  assert.doesNotMatch(sites, /RENOVATE_REPOSITORIES/);
});
